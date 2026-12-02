// 試験と e2e のための、作り物の LLM の口（LiteLLM の代わり）。本番では使わない。
// OpenAI と同じ形の API のうち、comu の api が使う所（`POST /v1/chat/completions`。`/chat/completions` も同じ）にだけ応える。
// 返事は、決まった絵（SVG）。頼まれるたびに、違う絵を順に返す（候補を見分けられるように）。
// 試験から、返事の仕方を変えられる（`reply`）: 絵でない字・失敗・返事をしない・危ない物の混じった絵。
import type { Server } from "bun";

/** 返事の仕方。 */
export type FakeLlmReply =
  /** 絵（SVG だけ） */
  | "pictures"
  /** 絵を、説明の字と Markdown の囲みで包んで返す（言葉のモデルが、よくやる） */
  | "wrapped"
  /** 絵を、部品の並び（`content: [{ type: "text", text }]`）で返す */
  | "parts"
  /** 通してはいけない物（script・イベントの属性・外へのリンク）を混ぜた絵 */
  | "unsafe"
  /** ホームの配置の案（JSON だけ。頼まれるたびに、違う配置を順に） */
  | "layouts"
  /** 決まりに合わない配置（重なっている） */
  | "bad-layouts"
  /** 絵でない字だけ */
  | "words"
  /** 500 で失敗する */
  | "error"
  /** 返事をしない（止めるまで） */
  | "hang";

/** 受けた頼み（chat/completions の 1 回）。 */
export type FakeLlmRequest = {
  /** `Authorization` のヘッダ（無ければ null） */
  authorization: string | null;
  model: string;
  messages: Array<{ role: string; content: string }>;
  /** `reasoning_effort`（どれだけ考えさせるか）。送られなければ null */
  effort: string | null;
};

export type FakeLlm = {
  /** api の `LLM_BASE_URL` に入れる URL */
  url: string;
  /** これからの返事の仕方を変える */
  reply(mode: FakeLlmReply): void;
  /** これからの返事を、`ms` ミリ秒、遅らせる（考える時間の長いモデル） */
  delay(ms: number): void;
  /** 受けた頼み（古い順） */
  requests(): FakeLlmRequest[];
  /** 受けた頼みを忘れ、返事の仕方を「絵」に戻す（遅れも無くす） */
  reset(): void;
  stop(): Promise<void>;
};

/** 決まった絵の中身（96×96）。頼まれるたびに、順に使う。 */
const SHAPES = [
  '<rect x="20" y="30" width="56" height="36" rx="10" fill="#d9774a"/><rect x="28" y="52" width="40" height="16" rx="6" fill="#fff8ec"/>',
  '<circle cx="48" cy="48" r="26" fill="#d9774a"/><circle cx="48" cy="48" r="9" fill="#f5b83d"/>',
  '<path d="M18 70h60M30 70V34h36v36" fill="#fff8ec"/><rect x="40" y="22" width="16" height="12" rx="3" fill="#f5b83d"/>',
  '<ellipse cx="48" cy="56" rx="30" ry="14" fill="#d9774a"/><path d="M34 40c0-10 28-10 28 0" fill="none"/>',
];

/** 作り物が返す絵（`index` 番目）。 */
export function fakePicture(index: number): string {
  const shape = SHAPES[index % SHAPES.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><g stroke="#2b2119" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${shape}</g></svg>`;
}

/** 決まった配置（12×8 のます目。どれも、決まりに合う）。頼まれるたびに、順に使う。 */
const LAYOUTS = [
  [
    { kind: "photos", x: 0, y: 0, w: 8, h: 6 },
    { kind: "clock", x: 8, y: 0, w: 4, h: 2 },
    { kind: "weather", x: 8, y: 2, w: 4, h: 2 },
    { kind: "now", x: 8, y: 4, w: 4, h: 4 },
    { kind: "news", x: 0, y: 6, w: 8, h: 2 },
  ],
  [
    { kind: "clock", x: 0, y: 0, w: 6, h: 4 },
    { kind: "weather", x: 6, y: 0, w: 6, h: 4 },
    { kind: "photos", x: 0, y: 4, w: 4, h: 4 },
    { kind: "news", x: 4, y: 4, w: 4, h: 4 },
    { kind: "now", x: 8, y: 4, w: 4, h: 4 },
  ],
  [
    { kind: "now", x: 0, y: 0, w: 6, h: 8 },
    { kind: "news", x: 6, y: 0, w: 6, h: 4 },
    { kind: "clock", x: 6, y: 4, w: 3, h: 2 },
    { kind: "weather", x: 9, y: 4, w: 3, h: 2 },
    { kind: "photos", x: 6, y: 6, w: 6, h: 2 },
  ],
] as const;

/** 作り物が返す配置（`index` 番目）。 */
export function fakeLayout(index: number): Array<(typeof LAYOUTS)[number][number]> {
  return [...(LAYOUTS[index % LAYOUTS.length] ?? LAYOUTS[0])];
}

/** 決まりに合わない配置（時計と天気が、重なっている）。api は、使わない。 */
export const BAD_LAYOUT = [
  { kind: "clock", x: 0, y: 0, w: 6, h: 4 },
  { kind: "weather", x: 3, y: 2, w: 6, h: 4 },
];

/** 通してはいけない物を混ぜた絵。api は、これらを落として、残りの形だけを通す。 */
export const UNSAFE_PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" onload="alert(1)">' +
  "<script>alert(1)</script>" +
  "<style>rect{fill:url(https://example.com/x)}</style>" +
  '<a href="https://example.com/"><rect x="10" y="10" width="20" height="20" fill="#d9774a"/></a>' +
  '<image href="https://example.com/x.png" width="96" height="96"/>' +
  '<foreignObject width="96" height="96"><div>hello</div></foreignObject>' +
  '<rect x="40" y="40" width="30" height="30" fill="url(#g)" style="fill:red" onclick="alert(1)"/>' +
  '<circle cx="48" cy="48" r="20" fill="#f5b83d"/><text x="10" y="90">hello</text>' +
  "</svg>";

function content(mode: FakeLlmReply, index: number): string {
  switch (mode) {
    case "wrapped":
      return `はい、絵を作りました。\n\n\`\`\`svg\n${fakePicture(index)}\n\`\`\`\n\nいかがでしょうか。`;
    case "unsafe":
      return UNSAFE_PICTURE;
    case "layouts":
      return JSON.stringify(fakeLayout(index));
    case "bad-layouts":
      return `配置の案です。\n${JSON.stringify(BAD_LAYOUT)}`;
    case "words":
      return "すみません、絵は作れません。";
    default:
      return fakePicture(index);
  }
}

/** 作り物の LLM の口を起こす。`port` を省くと、空いている所。`apiKey` を入れると、鍵が違う頼みを 401 で断る。 */
export function startFakeLlm(options: { port?: number; apiKey?: string } = {}): FakeLlm {
  let mode: FakeLlmReply = "pictures";
  let delayMs = 0;
  let served = 0;
  const seen: FakeLlmRequest[] = [];
  const hanging = new Set<() => void>();

  const complete = async (request: Request): Promise<Response> => {
    const authorization = request.headers.get("authorization");
    if (options.apiKey !== undefined && authorization !== `Bearer ${options.apiKey}`) {
      return Response.json({ error: { message: "invalid api key" } }, { status: 401 });
    }
    const body = (await request.json()) as Pick<FakeLlmRequest, "model" | "messages"> & {
      reasoning_effort?: string;
    };
    seen.push({
      authorization,
      model: body.model,
      messages: body.messages,
      effort: body.reasoning_effort ?? null,
    });
    if (mode === "error") {
      return Response.json({ error: { message: "upstream failed" } }, { status: 500 });
    }
    if (mode === "hang") {
      await new Promise<void>((resolve) => {
        hanging.add(resolve);
        request.signal.addEventListener("abort", () => resolve());
      });
      return new Response(null, { status: 499 });
    }
    const index = served;
    served += 1;
    if (delayMs > 0) await Bun.sleep(delayMs);
    const text = content(mode, index);
    return Response.json({
      id: `chatcmpl-fake-${index}`,
      object: "chat.completion",
      model: body.model,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: mode === "parts" ? [{ type: "text", text }] : text,
          },
          finish_reason: "stop",
        },
      ],
    });
  };

  const server: Server<undefined> = Bun.serve({
    port: options.port ?? 0,
    hostname: "127.0.0.1",
    // 返事をしない頼みを、こちらからは切らない
    idleTimeout: 0,
    routes: {
      "/v1/chat/completions": { POST: complete },
      "/chat/completions": { POST: complete },
    },
    fetch: () => new Response("not found", { status: 404 }),
  });

  return {
    url: `http://127.0.0.1:${server.port}`,
    reply(next) {
      mode = next;
    },
    delay(ms) {
      delayMs = ms;
    },
    requests: () => [...seen],
    reset() {
      mode = "pictures";
      delayMs = 0;
      served = 0;
      seen.length = 0;
      for (const release of hanging) release();
      hanging.clear();
    },
    async stop() {
      for (const release of hanging) release();
      hanging.clear();
      await server.stop(true);
    },
  };
}
