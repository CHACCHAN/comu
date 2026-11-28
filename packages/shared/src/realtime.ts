import { z } from "zod";
import { callSchema } from "./calls";

/**
 * `POST /api/realtime/ticket` の返事。
 * ブラウザの WebSocket はヘッダを付けられないので、先に切符をもらい、
 * `GET /api/realtime/ws?ticket=<切符>` でつなぐ。切符は 1 度しか使えず、すぐ切れる。
 */
export const realtimeTicketResponseSchema = z.object({
  ticket: z.string().min(1),
  expiresAt: z.iso.datetime(),
});

/** 切符が使える秒数。 */
export const REALTIME_TICKET_TTL_SECONDS = 30;

/** 端末（画面）が `ping` を送る間隔（秒）。`pong` が返らなければ、つなぎ直す。 */
export const REALTIME_PING_INTERVAL_SECONDS = 20;

/** サーバーが WebSocket を閉じる時のコード。 */
export const REALTIME_CLOSE = {
  /** 切符が無い・違う・切れている。新しい切符をもらって、つなぎ直す。 */
  badTicket: 4401,
  /** 送り主がいなくなった（端末が消された）。つなぎ直さず、`GET /api/me` からやり直す。 */
  revoked: 4403,
} as const;

/** サーバー → 端末（画面）のメッセージ。 */
export const realtimeServerMessageSchema = z.discriminatedUnion("type", [
  /**
   * つながった直後に 1 度だけ届く。いまつながっている端末（タブレット）の一覧。
   * `webBuild` は、サーバーがいま配っている画面の版（開発では null）。開いている画面の版と違えば、
   * タブレットは自分で読み込み直す（`apps/web/src/web-build.ts`）。
   */
  z.object({
    type: z.literal("hello"),
    onlineDeviceIds: z.array(z.uuid()),
    webBuild: z.string().nullable().optional(),
  }),
  /** 端末（タブレット）がつながった・切れた。 */
  z.object({ type: z.literal("presence"), deviceId: z.uuid(), online: z.boolean() }),
  /** 部屋・端末の一覧か、家の音が変わった。画面は、それを取り直す。 */
  z.object({ type: z.literal("changed"), topic: z.enum(["rooms", "devices", "sounds"]) }),
  /**
   * 自分が入っている（呼び出されている）通話が、変わった。その通話にいる端末と利用者にだけ届く。
   * 通話のいまの全部が入っているので、画面は前の物と置き換える。`status` が `ended` なら、片付ける。
   */
  z.object({ type: z.literal("call"), call: callSchema }),
  z.object({ type: z.literal("pong") }),
]);

/** 端末（画面）→ サーバーのメッセージ。 */
export const realtimeClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ping") }),
]);

export type RealtimeTicketResponse = z.infer<typeof realtimeTicketResponseSchema>;
export type RealtimeServerMessage = z.infer<typeof realtimeServerMessageSchema>;
export type RealtimeClientMessage = z.infer<typeof realtimeClientMessageSchema>;
