import { afterEach, beforeEach, expect, test } from "bun:test";
import { type FakeLlm, fakePicture, startFakeLlm } from "@comu/fake-llm";
import {
  errorResponseSchema,
  llmStatusResponseSchema,
  type Principal,
  ROOM_PICTURE_COUNT,
  roomPicturesResponseSchema,
} from "@comu/shared";
import { adminUser, appAs, devicePrincipal, memberUser, resetRedis } from "../../../test/helpers";
import { completionsUrl } from "./chat";
import { createLlm, type LlmOptions } from "./index";

const MODEL = "comu-test-model";
const started: FakeLlm[] = [];

// 頼んだ回数（Redis）を、試験ごとに忘れる
beforeEach(resetRedis);

afterEach(async () => {
  for (const fake of started.splice(0)) await fake.stop();
});

/** 作り物の LLM の口と、それにつないだ `llm` のルート。 */
function start(options: Partial<LlmOptions> & { fakeKey?: string } = {}) {
  const { fakeKey, ...llmOptions } = options;
  const fake = startFakeLlm({ apiKey: fakeKey });
  started.push(fake);
  const { routes } = createLlm({ baseUrl: fake.url, model: MODEL, ...llmOptions });
  const as = (principal: Principal | null) => appAs(principal, routes);
  const draw = (body: unknown, principal: Principal | null = adminUser) =>
    as(principal).request("/room-pictures", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { fake, as, draw };
}

async function codeOf(response: Response): Promise<string> {
  return errorResponseSchema.parse(await response.json()).error.code;
}

test("使えるかは、接続先（URL とモデルの名前）が入れてあるかで決まる", async () => {
  const { as } = start();
  const ready = await as(adminUser).request("/");
  expect(ready.status).toBe(200);
  expect(llmStatusResponseSchema.parse(await ready.json())).toEqual({ llm: { available: true } });

  for (const options of [{}, { baseUrl: "http://litellm:4000" }, { model: MODEL }]) {
    const response = await appAs(adminUser, createLlm(options).routes).request("/");
    expect(llmStatusResponseSchema.parse(await response.json())).toEqual({
      llm: { available: false },
    });
  }
});

test("管理者だけが使える", async () => {
  const { fake, as, draw } = start();
  for (const principal of [memberUser, devicePrincipal(), null]) {
    const expected = principal === null ? 401 : 403;
    expect((await as(principal).request("/")).status).toBe(expected);
    expect((await draw({ name: "リビング" }, principal)).status).toBe(expected);
  }
  expect(fake.requests()).toEqual([]);
});

test("部屋の絵の候補を、決まった数だけ作る", async () => {
  const { fake, draw } = start({ apiKey: "sk-test", fakeKey: "sk-test" });
  const response = await draw({ name: "リビング", hint: "  ソファを大きく " });
  expect(response.status).toBe(200);
  const { pictures } = roomPicturesResponseSchema.parse(await response.json());
  expect(pictures).toHaveLength(ROOM_PICTURE_COUNT);
  expect(pictures.map((picture) => picture.svg).sort()).toEqual(
    Array.from({ length: ROOM_PICTURE_COUNT }, (_, index) => fakePicture(index)).sort(),
  );

  // 候補ごとに 1 回ずつ頼む。鍵とモデルの名前を付け、部屋の名前と希望を伝える（案ごとに、頼み方を変える）
  const requests = fake.requests();
  expect(requests).toHaveLength(ROOM_PICTURE_COUNT);
  const asked = new Set<string>();
  for (const request of requests) {
    expect(request.authorization).toBe("Bearer sk-test");
    expect(request.model).toBe(MODEL);
    expect(request.messages.map((message) => message.role)).toEqual(["system", "user"]);
    const user = request.messages[1]?.content ?? "";
    expect(user).toContain("部屋の名前: リビング");
    expect(user).toContain("希望: ソファを大きく\n");
    asked.add(user);
  }
  expect(asked.size).toBe(ROOM_PICTURE_COUNT);
});

test("鍵が無ければ、Authorization を付けない。希望が無ければ、書かない", async () => {
  const { fake, draw } = start();
  expect((await draw({ name: "寝室" })).status).toBe(200);
  for (const request of fake.requests()) {
    expect(request.authorization).toBeNull();
    expect(request.messages[1]?.content).not.toContain("希望");
    expect(request.effort).toBeNull();
  }
});

test("1 時間に頼める回数を越えると、LLM に頼まずに断る", async () => {
  const { fake, draw } = start({ hourlyLimit: 2 });
  expect((await draw({ name: "寝室" })).status).toBe(200);
  // 本文のおかしな頼みは、数えない
  expect((await draw({})).status).toBe(400);
  expect((await draw({ name: "寝室" })).status).toBe(200);
  const refused = await draw({ name: "寝室" });
  expect(refused.status).toBe(429);
  expect(await codeOf(refused)).toBe("llm_too_many");
  expect(fake.requests()).toHaveLength(ROOM_PICTURE_COUNT * 2);
});

test("どれだけ考えさせるかを入れてあれば、頼みに付ける", async () => {
  const { fake, draw } = start({ effort: "max" });
  expect((await draw({ name: "寝室" })).status).toBe(200);
  const requests = fake.requests();
  expect(requests).toHaveLength(ROOM_PICTURE_COUNT);
  for (const request of requests) expect(request.effort).toBe("max");
});

test("説明の字に包まれた絵も、絵だけにして返す", async () => {
  const { fake, draw } = start();
  fake.reply("wrapped");
  const { pictures } = roomPicturesResponseSchema.parse(
    await (await draw({ name: "台所" })).json(),
  );
  expect(pictures).toHaveLength(ROOM_PICTURE_COUNT);
  for (const picture of pictures) expect(picture.svg).toStartWith("<svg xmlns=");
});

test("中身を、部品の並びで返すモデルの絵も、読める", async () => {
  const { fake, draw } = start();
  fake.reply("parts");
  const { pictures } = roomPicturesResponseSchema.parse(
    await (await draw({ name: "台所" })).json(),
  );
  expect(pictures).toHaveLength(ROOM_PICTURE_COUNT);
});

test("返事の遅い LLM でも、サーバーが、途中で切らない", async () => {
  // 本物のサーバー（Bun）を通す。何も流れない頼みを、すぐ切る設定にして、それより遅い LLM に頼む
  // （切らせない働きそのものは、`platform/http.test.ts` が確かめる）
  const { fake, as } = start();
  fake.delay(5000);
  const server = Bun.serve({ port: 0, idleTimeout: 1, fetch: as(adminUser).fetch });
  try {
    const response = await fetch(new URL("/room-pictures", server.url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "リビング" }),
    });
    expect(response.status).toBe(200);
    const { pictures } = roomPicturesResponseSchema.parse(await response.json());
    expect(pictures).toHaveLength(ROOM_PICTURE_COUNT);
  } finally {
    await server.stop(true);
  }
}, 20_000);

test("危ない物は落とし、同じ絵は 1 枚にする", async () => {
  const { fake, draw } = start();
  fake.reply("unsafe");
  const { pictures } = roomPicturesResponseSchema.parse(
    await (await draw({ name: "玄関" })).json(),
  );
  expect(pictures).toHaveLength(1);
  const svg = pictures[0]?.svg ?? "";
  for (const bad of ["script", "onload", "onclick", "href", "url", "style", "image", "text"]) {
    expect(svg).not.toContain(bad);
  }
  expect(svg).toContain("<circle");
});

test("絵にならない返事だけなら、llm_no_picture", async () => {
  const { fake, draw } = start();
  fake.reply("words");
  const response = await draw({ name: "リビング" });
  expect(response.status).toBe(502);
  expect(await codeOf(response)).toBe("llm_no_picture");
});

test("LLM が失敗した・鍵を断った時は、llm_failed（向こうの言い分は、返さない）", async () => {
  const { fake, draw } = start();
  fake.reply("error");
  const failed = await draw({ name: "リビング" });
  expect(failed.status).toBe(502);
  const body = await failed.text();
  expect(errorResponseSchema.parse(JSON.parse(body)).error.code).toBe("llm_failed");
  expect(body).not.toContain("upstream failed");

  const refused = start({ apiKey: "wrong", fakeKey: "right" });
  const response = await refused.draw({ name: "リビング" });
  expect(response.status).toBe(502);
  expect(await codeOf(response)).toBe("llm_failed");
});

test("つながらない時も、llm_failed", async () => {
  const { fake, draw } = start();
  await fake.stop();
  const response = await draw({ name: "リビング" });
  expect(response.status).toBe(502);
  expect(await codeOf(response)).toBe("llm_failed");
});

test("返事を待ちきれない時は、llm_timeout", async () => {
  const { fake, draw } = start({ timeoutMs: 150 });
  fake.reply("hang");
  const response = await draw({ name: "リビング" });
  expect(response.status).toBe(504);
  expect(await codeOf(response)).toBe("llm_timeout");
});

test("接続先が入れてなければ、llm_unavailable", async () => {
  const response = await appAs(adminUser, createLlm({}).routes).request("/room-pictures", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "リビング" }),
  });
  expect(response.status).toBe(503);
  expect(await codeOf(response)).toBe("llm_unavailable");
});

test("名前の無い頼み・長すぎる希望は、LLM に頼まずに断る", async () => {
  const { fake, draw } = start();
  expect((await draw({})).status).toBe(400);
  expect((await draw({ name: "" })).status).toBe(400);
  expect((await draw({ name: "リビング", hint: "あ".repeat(61) })).status).toBe(400);
  expect(fake.requests()).toEqual([]);
});

test("URL は、/v1 まで書いてあっても、無くても、同じ口になる", () => {
  for (const base of [
    "http://litellm:4000",
    "http://litellm:4000/",
    "http://litellm:4000/v1",
    "http://litellm:4000/v1/",
  ]) {
    expect(completionsUrl(base)).toBe("http://litellm:4000/v1/chat/completions");
  }
  expect(completionsUrl("https://llm.example/proxy")).toBe(
    "https://llm.example/proxy/v1/chat/completions",
  );
});
