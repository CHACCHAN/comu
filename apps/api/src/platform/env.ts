import { CALL_RING_SECONDS } from "@comu/shared";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  PORT: z.coerce.number().int().positive().default(3000),
  /** 利用者のブラウザから見た comu の origin（例: https://comu.example.com）。 */
  PUBLIC_ORIGIN: z.url().transform((url) => new URL(url).origin),
  OIDC_ISSUER: z.url(),
  OIDC_CLIENT_ID: z.string().min(1),
  OIDC_CLIENT_SECRET: z.string().min(1),
  /** このグループに入っている利用者を管理者にする（ID トークンの groups）。 */
  OIDC_ADMIN_GROUP: z.string().min(1).default("comu-admins"),
  /** api から見た LiveKit（部屋の操作に使う。例: http://livekit:7880）。 */
  LIVEKIT_URL: z.url(),
  /** 端末（画面）から見た LiveKit（例: wss://comu.example.com）。通話に入る時に、画面へ渡す。 */
  LIVEKIT_PUBLIC_URL: z.url(),
  LIVEKIT_API_KEY: z.string().min(1),
  LIVEKIT_API_SECRET: z.string().min(32),
  /** 呼び出してから、誰も出ないまま通話を終えるまでの秒数（試験で短くする時だけ変える）。 */
  CALL_RING_SECONDS: z.coerce.number().int().positive().default(CALL_RING_SECONDS),
  /** ビルド済みの画面（apps/web/dist）の場所。本番のイメージが入れる。あれば、api が画面も配る（開発では Vite が配る）。 */
  WEB_DIST: z.string().min(1).optional(),
});

/** 起動の時に 1 度だけ確かめた環境変数。足りなければここで止まる。 */
export const env = schema.parse(process.env);
