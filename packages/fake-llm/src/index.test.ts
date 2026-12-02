// 作り物の LLM の口が、OpenAI と同じ形で応えるかを確かめる。
import { afterEach, expect, test } from "bun:test";
import {
  BAD_LAYOUT,
  type FakeLlm,
  fakeLayout,
  fakePicture,
  startFakeLlm,
  UNSAFE_PICTURE,
} from "./index";

const started: FakeLlm[] = [];
afterEach(async () => {
  for (const fake of started.splice(0)) await fake.stop();
});

function start(options: Parameters<typeof startFakeLlm>[0] = {}) {
  const fake = startFakeLlm(options);
  started.push(fake);
  const ask = (path = "/v1/chat/completions", key?: string) =>
    fetch(`${fake.url}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(key ? { authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify({ model: "m", messages: [{ role: "user", content: "絵を" }] }),
    });
  const contentOf = async (response: Response) =>
    ((await response.json()) as { choices: [{ message: { content: string } }] }).choices[0].message
      .content;
  return { fake, ask, contentOf };
}

test("頼まれるたびに、違う絵を順に返す。受けた頼みを覚える", async () => {
  const { fake, ask, contentOf } = start();
  expect(await contentOf(await ask())).toBe(fakePicture(0));
  expect(await contentOf(await ask("/chat/completions"))).toBe(fakePicture(1));
  expect(fake.requests()).toEqual([
    {
      authorization: null,
      model: "m",
      messages: [{ role: "user", content: "絵を" }],
      effort: null,
    },
    {
      authorization: null,
      model: "m",
      messages: [{ role: "user", content: "絵を" }],
      effort: null,
    },
  ]);
  fake.reset();
  expect(fake.requests()).toEqual([]);
  expect(await contentOf(await ask())).toBe(fakePicture(0));
});

test("どれだけ考えさせるか（reasoning_effort）を、受けた頼みに覚える", async () => {
  const { fake } = start();
  await fetch(`${fake.url}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: "m", messages: [], reasoning_effort: "max" }),
  });
  expect(fake.requests().map((request) => request.effort)).toEqual(["max"]);
});

test("返事の仕方を変えられる", async () => {
  const { fake, ask, contentOf } = start();
  fake.reply("wrapped");
  expect(await contentOf(await ask())).toContain(`\`\`\`svg\n${fakePicture(0)}\n\`\`\``);
  fake.reply("unsafe");
  expect(await contentOf(await ask())).toBe(UNSAFE_PICTURE);
  fake.reply("words");
  expect(await contentOf(await ask())).not.toContain("<svg");
  fake.reply("error");
  expect((await ask()).status).toBe(500);
});

test("「返事をしない」は、頼んだ側がやめるまで、返さない", async () => {
  const { fake } = start();
  fake.reply("hang");
  const waiting = fetch(`${fake.url}/v1/chat/completions`, {
    method: "POST",
    body: JSON.stringify({ model: "m", messages: [] }),
    signal: AbortSignal.timeout(100),
  });
  expect(waiting).rejects.toThrow();
  await waiting.catch(() => {});
});

test("鍵を決めると、鍵の違う頼みを断る", async () => {
  const { fake, ask } = start({ apiKey: "sk-fake" });
  expect((await ask("/v1/chat/completions", "wrong")).status).toBe(401);
  expect((await ask()).status).toBe(401);
  expect((await ask("/v1/chat/completions", "sk-fake")).status).toBe(200);
  expect(fake.requests()).toHaveLength(1);
});

test("ほかの道には、応えない", async () => {
  const { fake } = start();
  expect((await fetch(`${fake.url}/v1/models`)).status).toBe(404);
});

test("配置を頼まれた時の返事（決まった配置を順に・決まりに合わない配置）", async () => {
  const { fake, ask, contentOf } = start();
  fake.reply("layouts");
  expect(JSON.parse(await contentOf(await ask()))).toEqual(fakeLayout(0));
  expect(JSON.parse(await contentOf(await ask()))).toEqual(fakeLayout(1));
  fake.reply("bad-layouts");
  expect(await contentOf(await ask())).toContain(JSON.stringify(BAD_LAYOUT));
});
