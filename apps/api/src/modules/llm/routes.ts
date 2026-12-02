// LLM の働きの入口。管理者だけが使う（頼むたびに、LLM の費用がかかる）。
import type {
  HomeLayoutProposalsResponse,
  LlmStatusResponse,
  RoomPicturesResponse,
} from "@comu/shared";
import {
  homeLayoutProposalsRequestSchema,
  LLM_REQUESTS_PER_HOUR,
  roomPicturesRequestSchema,
} from "@comu/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import { allowSlowReply, jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin } from "../../platform/principal";
import { type ChatMessage, chat, LlmError } from "./chat";
import { proposeHomeLayouts } from "./home-layouts";
import { takeTurn } from "./limit";
import { drawRoomPictures } from "./room-pictures";

export type LlmOptions = {
  /** LiteLLM の URL。無ければ、LLM は使えない */
  baseUrl?: string;
  /** LiteLLM の鍵（無くてもよい） */
  apiKey?: string;
  /** モデルの名前。無ければ、LLM は使えない */
  model?: string;
  /** どれだけ考えさせるか（`reasoning_effort` として送る）。無ければ、送らない（モデルの既定） */
  effort?: string;
  /** 1 回の頼みを待つ長さ（ミリ秒）。省けば 90 秒（考える時間の長いモデルもある） */
  timeoutMs?: number;
  /** 1 時間に頼める回数（家じゅうで）。省けば `LLM_REQUESTS_PER_HOUR` */
  hourlyLimit?: number;
};

const STATUS = {
  llm_unavailable: 503,
  llm_failed: 502,
  llm_timeout: 504,
  llm_no_picture: 502,
  llm_no_layout: 502,
} as const;

type Ask = (messages: ChatMessage[]) => Promise<string>;

/** LLM の働き。URL とモデルの名前の両方が入れてある時だけ、使える。 */
export function createLlm(options: LlmOptions) {
  const { baseUrl, model, apiKey, effort } = options;
  const timeoutMs = options.timeoutMs ?? 90_000;
  const hourlyLimit = options.hourlyLimit ?? LLM_REQUESTS_PER_HOUR;
  const ask: Ask | null =
    baseUrl !== undefined && model !== undefined
      ? (messages: ChatMessage[]) => chat({ baseUrl, model, apiKey, effort, timeoutMs }, messages)
      : null;

  /**
   * LLM に頼む道の、共通の所: 接続先が無ければ 503、頼みすぎなら 429、サーバーに切らせない、`LlmError` を status に直す。
   * 本文のおかしな頼み（400）は、ここまで来ないので、回数に数えない。
   */
  async function answer<T>(c: Context, work: (ask: Ask) => Promise<T>) {
    if (ask === null) {
      return jsonError(c, 503, "llm_unavailable", "LLM の接続先が、入れてない");
    }
    // 頼むたびに費用がかかるので、押しすぎを止める
    if (!(await takeTurn(hourlyLimit))) {
      return jsonError(c, 429, "llm_too_many", "LLM に頼む回数が、1 時間の上限を越えた");
    }
    // LLM の返事は、10 秒を越えることがある。待ちきれなくなる（`timeoutMs`）まで、サーバーに切らせない
    allowSlowReply(c, Math.ceil(timeoutMs / 1000) + 15);
    try {
      return c.json(await work(ask), 200);
    } catch (error) {
      if (error instanceof LlmError) {
        return jsonError(c, STATUS[error.code], error.code, error.message);
      }
      throw error;
    }
  }

  const routes = new Hono<AppEnv>()
    // 使えるか（接続先が入れてあるか）。画面は、これで「絵を作る」を出すかを決める
    .get("/", requireAdmin, (c) => {
      return c.json({ llm: { available: ask !== null } } satisfies LlmStatusResponse);
    })
    // 部屋の絵の候補を作る。何も保存しない（選んだ絵は、画面が、部屋の画像として送る）
    .post("/room-pictures", requireAdmin, validate("json", roomPicturesRequestSchema), (c) =>
      answer(c, async (ask) => {
        const pictures = await drawRoomPictures(ask, c.req.valid("json"));
        return { pictures } satisfies RoomPicturesResponse;
      }),
    )
    // ホームの配置の案を作る。何も保存しない（選んだ案は、画面が、配置として送る）
    .post("/home-layouts", requireAdmin, validate("json", homeLayoutProposalsRequestSchema), (c) =>
      answer(c, async (ask) => {
        const layouts = await proposeHomeLayouts(ask, c.req.valid("json"));
        return { layouts } satisfies HomeLayoutProposalsResponse;
      }),
    );

  return { routes };
}
