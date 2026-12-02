// LiteLLM（OpenAI と同じ形の API）へ、1 回、頼む。返事の字だけを返す。

/** LLM に頼めなかった・返事が使えなかった時。`code` は、api の失敗の `code` になる。 */
export class LlmError extends Error {
  constructor(
    readonly code:
      | "llm_unavailable"
      | "llm_failed"
      | "llm_timeout"
      | "llm_no_picture"
      | "llm_no_layout",
    message: string,
  ) {
    super(message);
  }
}

export type ChatMessage = { role: "system" | "user"; content: string };

export type ChatOptions = {
  /** LiteLLM の URL（`http://litellm:4000` でも、`…/v1` まで書いてあってもよい） */
  baseUrl: string;
  /** LiteLLM の鍵（要らない設定の LiteLLM なら、無くてよい） */
  apiKey?: string;
  /** LiteLLM に登録してある、モデルの名前 */
  model: string;
  /** どれだけ考えさせるか（`reasoning_effort`。使える値は、モデルと LiteLLM が決める）。無ければ、送らない */
  effort?: string;
  /** 1 回の頼みを待つ長さ（ミリ秒） */
  timeoutMs: number;
};

/** `baseUrl` から、chat/completions の URL を作る。 */
export function completionsUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  return base.endsWith("/v1") ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
}

/** 1 回、頼む。失敗は `LlmError`（つながらない・断られた＝`llm_failed`、待ちきれない＝`llm_timeout`）。 */
export async function chat(options: ChatOptions, messages: ChatMessage[]): Promise<string> {
  let response: Response;
  try {
    response = await fetch(completionsUrl(options.baseUrl), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: options.model,
        messages,
        ...(options.effort ? { reasoning_effort: options.effort } : {}),
      }),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new LlmError("llm_timeout", "LLM の返事を、待ちきれなかった");
    }
    throw new LlmError("llm_failed", "LLM に、つながらなかった");
  }
  if (!response.ok) {
    // 本文（向こうの言い分）は、鍵やモデルの名前を含むことがあるので、画面へは返さない。ログにだけ残す
    console.error(`LLM が断った: ${response.status} ${(await response.text()).slice(0, 300)}`);
    throw new LlmError("llm_failed", "LLM が、頼みを断った");
  }
  try {
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content === "string") return content;
    // 中身を、部品の並びで返すモデルもある（`[{ type: "text", text }]`）。字の部品だけをつなぐ
    if (Array.isArray(content)) {
      const text = content
        .map((part: { type?: unknown; text?: unknown }) =>
          part?.type === "text" && typeof part.text === "string" ? part.text : "",
        )
        .join("");
      if (text !== "") return text;
    }
  } catch {
    // 下で、まとめて失敗にする
  }
  throw new LlmError("llm_failed", "LLM の返事が、読めなかった");
}
