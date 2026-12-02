// LLM の働きの入口。管理者だけが使う（頼むたびに、LLM の費用がかかる）。
import type { LlmStatusResponse, RoomPicturesResponse } from "@comu/shared";
import { ROOM_PICTURE_REQUESTS_PER_HOUR, roomPicturesRequestSchema } from "@comu/shared";
import { Hono } from "hono";
import { allowSlowReply, jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin } from "../../platform/principal";
import { type ChatMessage, chat, LlmError } from "./chat";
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
  /** 1 時間に頼める回数（家じゅうで）。省けば `ROOM_PICTURE_REQUESTS_PER_HOUR` */
  hourlyLimit?: number;
};

const STATUS = {
  llm_unavailable: 503,
  llm_failed: 502,
  llm_timeout: 504,
  llm_no_picture: 502,
} as const;

/** LLM の働き。URL とモデルの名前の両方が入れてある時だけ、使える。 */
export function createLlm(options: LlmOptions) {
  const { baseUrl, model, apiKey, effort } = options;
  const timeoutMs = options.timeoutMs ?? 90_000;
  const hourlyLimit = options.hourlyLimit ?? ROOM_PICTURE_REQUESTS_PER_HOUR;
  const ask =
    baseUrl !== undefined && model !== undefined
      ? (messages: ChatMessage[]) => chat({ baseUrl, model, apiKey, effort, timeoutMs }, messages)
      : null;

  const routes = new Hono<AppEnv>()
    // 使えるか（接続先が入れてあるか）。画面は、これで「絵を作る」を出すかを決める
    .get("/", requireAdmin, (c) => {
      return c.json({ llm: { available: ask !== null } } satisfies LlmStatusResponse);
    })
    // 部屋の絵の候補を作る。何も保存しない（選んだ絵は、画面が、部屋の画像として送る）
    .post(
      "/room-pictures",
      requireAdmin,
      validate("json", roomPicturesRequestSchema),
      async (c) => {
        if (ask === null) {
          return jsonError(c, 503, "llm_unavailable", "LLM の接続先が、入れてない");
        }
        // 頼むたびに費用がかかるので、押しすぎを止める（本文のおかしな頼みは、ここまで来ないので、数えない）
        if (!(await takeTurn(hourlyLimit))) {
          return jsonError(c, 429, "llm_too_many", "絵を頼む回数が、1 時間の上限を越えた");
        }
        // LLM の返事は、10 秒を越えることがある。待ちきれなくなる（`timeoutMs`）まで、サーバーに切らせない
        allowSlowReply(c, Math.ceil(timeoutMs / 1000) + 15);
        try {
          const pictures = await drawRoomPictures(ask, c.req.valid("json"));
          return c.json({ pictures } satisfies RoomPicturesResponse);
        } catch (error) {
          if (error instanceof LlmError) {
            return jsonError(c, STATUS[error.code], error.code, error.message);
          }
          throw error;
        }
      },
    );

  return { routes };
}
