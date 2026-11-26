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
});

/** 起動の時に 1 度だけ確かめた環境変数。足りなければここで止まる。 */
export const env = schema.parse(process.env);
