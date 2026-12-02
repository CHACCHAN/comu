import { afterEach, beforeEach, expect, test } from "bun:test";
import { BAD_LAYOUT, type FakeLlm, fakeLayout, startFakeLlm } from "@comu/fake-llm";
import {
  errorResponseSchema,
  HOME_LAYOUT_PROPOSAL_COUNT,
  homeLayoutProposalsResponseSchema,
  type Principal,
} from "@comu/shared";
import { adminUser, appAs, devicePrincipal, memberUser, resetRedis } from "../../../test/helpers";
import { parseHomeLayout } from "./home-layouts";
import { createLlm, type LlmOptions } from "./index";

const started: FakeLlm[] = [];

// 頼んだ回数（Redis）を、試験ごとに忘れる
beforeEach(resetRedis);

afterEach(async () => {
  for (const fake of started.splice(0)) await fake.stop();
});

/** 作り物の LLM の口（配置を返す）と、それにつないだ `llm` のルート。 */
function start(options: Partial<LlmOptions> = {}) {
  const fake = startFakeLlm();
  fake.reply("layouts");
  started.push(fake);
  const { routes } = createLlm({ baseUrl: fake.url, model: "comu-test-model", ...options });
  const propose = (body: unknown, principal: Principal | null = adminUser) =>
    appAs(principal, routes).request("/home-layouts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { fake, propose };
}

async function codeOf(response: Response): Promise<string> {
  return errorResponseSchema.parse(await response.json()).error.code;
}

const byPlace = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.y - b.y || a.x - b.x;

test("ホームの配置の案を、決まった数だけ作る。希望を伝え、案ごとに、頼み方を変える", async () => {
  const { fake, propose } = start();
  const response = await propose({ hint: " 写真を大きく " });
  expect(response.status).toBe(200);
  const { layouts } = homeLayoutProposalsResponseSchema.parse(await response.json());
  expect(layouts).toHaveLength(HOME_LAYOUT_PROPOSAL_COUNT);
  // 返事の順は、頼みの届いた順で変わるので、中身で比べる
  const sorted = (list: unknown[]) => list.map((layout) => JSON.stringify(layout)).sort();
  expect(sorted(layouts)).toEqual(
    sorted(
      Array.from({ length: HOME_LAYOUT_PROPOSAL_COUNT }, (_, index) =>
        fakeLayout(index).sort(byPlace),
      ),
    ),
  );

  const requests = fake.requests();
  expect(requests).toHaveLength(HOME_LAYOUT_PROPOSAL_COUNT);
  const asked = new Set<string>();
  for (const request of requests) {
    expect(request.messages.map((message) => message.role)).toEqual(["system", "user"]);
    // ます目の決まりを、頼みに書いてある
    expect(request.messages[0]?.content).toContain("12 columns");
    expect(request.messages[0]?.content).toContain('"now"');
    const user = request.messages[1]?.content ?? "";
    expect(user).toContain("希望: 写真を大きく\n");
    asked.add(user);
  }
  expect(asked.size).toBe(HOME_LAYOUT_PROPOSAL_COUNT);
});

test("希望が無くても、作れる", async () => {
  const { fake, propose } = start();
  expect((await propose({})).status).toBe(200);
  for (const request of fake.requests()) {
    expect(request.messages[1]?.content).not.toContain("希望");
  }
});

test("管理者だけが、頼める", async () => {
  const { fake, propose } = start();
  for (const [principal, expected] of [
    [null, 401],
    [memberUser, 403],
    [devicePrincipal(), 403],
  ] as const) {
    expect((await propose({}, principal)).status).toBe(expected);
  }
  expect(fake.requests()).toEqual([]);
});

test("決まりに合わない配置・配置でない返事は、使わない", async () => {
  const { fake, propose } = start();
  for (const mode of ["bad-layouts", "words", "pictures"] as const) {
    fake.reply(mode);
    const response = await propose({});
    expect(response.status).toBe(502);
    expect(await codeOf(response)).toBe("llm_no_layout");
  }
});

test("LLM が失敗した時・長すぎる希望・頼みすぎは、訳を返す", async () => {
  const { fake, propose } = start({ hourlyLimit: 2 });
  expect((await propose({ hint: "あ".repeat(61) })).status).toBe(400);
  expect(fake.requests()).toEqual([]);
  fake.reply("error");
  const failed = await propose({});
  expect(failed.status).toBe(502);
  expect(await codeOf(failed)).toBe("llm_failed");
  fake.reply("layouts");
  expect((await propose({})).status).toBe(200);
  // 絵と同じ数え方（1 時間に、合わせて 2 回まで）
  const refused = await propose({});
  expect(refused.status).toBe(429);
  expect(await codeOf(refused)).toBe("llm_too_many");
});

test("返事の字から、配置を取り出す", () => {
  const layout = fakeLayout(0);
  const sorted = [...layout].sort(byPlace);
  expect(parseHomeLayout(JSON.stringify(layout))).toEqual(sorted);
  // 説明の字と、Markdown の囲みに包まれていても、読む
  expect(
    parseHomeLayout(`案です。\n\`\`\`json\n${JSON.stringify(layout)}\n\`\`\`\nどうでしょう。`),
  ).toEqual(sorted);
  // 知らない項目は、落とす
  expect(
    parseHomeLayout(JSON.stringify([{ kind: "clock", x: 0, y: 0, w: 4, h: 3, note: "hello" }])),
  ).toEqual([{ kind: "clock", x: 0, y: 0, w: 4, h: 3 }]);
  // 重なる・はみ出す・小さすぎる・同じ物が 2 つ・知らない物・何も無い・JSON でない
  expect(parseHomeLayout(JSON.stringify(BAD_LAYOUT))).toBeNull();
  expect(parseHomeLayout('[{"kind":"clock","x":10,"y":0,"w":4,"h":3}]')).toBeNull();
  expect(parseHomeLayout('[{"kind":"clock","x":0,"y":0,"w":1,"h":1}]')).toBeNull();
  expect(
    parseHomeLayout(
      '[{"kind":"clock","x":0,"y":0,"w":4,"h":3},{"kind":"clock","x":4,"y":0,"w":4,"h":3}]',
    ),
  ).toBeNull();
  expect(parseHomeLayout('[{"kind":"video","x":0,"y":0,"w":4,"h":3}]')).toBeNull();
  expect(parseHomeLayout("[]")).toBeNull();
  expect(parseHomeLayout("配置は作れません。")).toBeNull();
  expect(parseHomeLayout("[これは JSON ではない]")).toBeNull();
});
