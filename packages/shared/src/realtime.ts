import { z } from "zod";
import { callSchema } from "./calls";
import { homeAlertSchema } from "./home";
import { soundEffectSchema, soundEffectSenderSchema } from "./sounds";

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
   * `onlineUserIds` は、いま画面を開いている人（ログインした利用者。スマホ・パソコン）。
   * `webBuild` は、サーバーがいま配っている画面の版（開発では null）。開いている画面の版と違えば、
   * タブレットは自分で読み込み直す（`apps/web/src/web-build.ts`）。
   */
  z.object({
    type: z.literal("hello"),
    onlineDeviceIds: z.array(z.uuid()),
    onlineUserIds: z.array(z.uuid()).optional(),
    webBuild: z.string().nullable().optional(),
  }),
  /** 端末（タブレット）がつながった・切れた。 */
  z.object({ type: z.literal("presence"), deviceId: z.uuid(), online: z.boolean() }),
  /**
   * 人（ログインした利用者）が、画面を開いた・全部閉じた。
   * 同じ人が、いくつ画面を開いていても、届くのは、最初の 1 つが開いた時と、最後の 1 つが閉じた時だけ。
   */
  z.object({ type: z.literal("userPresence"), userId: z.uuid(), online: z.boolean() }),
  /**
   * 部屋・端末・人の一覧、家の音、家の中で続いている通話（`calls`）、ホームの画面（`home`。配置・設定・写真）、
   * カメラの一覧（`cameras`）、照明とスイッチの一覧と、点いているか（`switches`）、車が家にあるか（`car`）が変わった。
   * 画面は、それを取り直す（知らない topic の合図は、古い画面が捨てる）。
   */
  z.object({
    type: z.literal("changed"),
    topic: z.enum([
      "rooms",
      "devices",
      "sounds",
      "users",
      "calls",
      "home",
      "cameras",
      "switches",
      "car",
    ]),
  }),
  /**
   * 自分が入っている（呼び出されている）通話が、変わった。その通話にいる端末と利用者にだけ届く。
   * 通話のいまの全部が入っているので、画面は前の物と置き換える。`status` が `ended` なら、片付ける。
   */
  z.object({ type: z.literal("call"), call: callSchema }),
  /** 地震の知らせ（緊急地震速報・その取り消し・地震情報）。タブレット（端末トークンでつないだ画面）にだけ届く。 */
  z.object({ type: z.literal("alert"), alert: homeAlertSchema }),
  /**
   * サウンドパネルで、この端末（タブレット）に、効果音が鳴らされた。鳴らす先のタブレットにだけ届く。
   * 古い画面は、知らない合図として読み捨てる（鳴らないだけ）。
   */
  z.object({
    type: z.literal("soundEffect"),
    effect: soundEffectSchema,
    from: soundEffectSenderSchema,
  }),
  z.object({ type: z.literal("pong") }),
]);

/** 端末（画面）→ サーバーのメッセージ。 */
export const realtimeClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ping") }),
]);

export type RealtimeTicketResponse = z.infer<typeof realtimeTicketResponseSchema>;
export type RealtimeServerMessage = z.infer<typeof realtimeServerMessageSchema>;
export type RealtimeClientMessage = z.infer<typeof realtimeClientMessageSchema>;
