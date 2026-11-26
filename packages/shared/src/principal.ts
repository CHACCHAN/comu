import { z } from "zod";

/** OIDC でログインした利用者。 */
export const userPrincipalSchema = z.object({
  kind: z.literal("user"),
  userId: z.uuid(),
  name: z.string(),
  email: z.string().nullable(),
  isAdmin: z.boolean(),
});

/** 端末トークンで来た端末（タブレット）。 */
export const devicePrincipalSchema = z.object({
  kind: z.literal("device"),
  deviceId: z.uuid(),
  name: z.string(),
  roomId: z.uuid(),
});

/** リクエストの送り主。 */
export const principalSchema = z.discriminatedUnion("kind", [
  userPrincipalSchema,
  devicePrincipalSchema,
]);

/** `GET /api/me` の返事。ログインもペアリングもしていなければ `principal` は null。 */
export const meResponseSchema = z.object({
  principal: principalSchema.nullable(),
});

export type UserPrincipal = z.infer<typeof userPrincipalSchema>;
export type DevicePrincipal = z.infer<typeof devicePrincipalSchema>;
export type Principal = z.infer<typeof principalSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
