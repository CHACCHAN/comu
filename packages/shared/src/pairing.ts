import { z } from "zod";
import { deviceNameSchema, deviceSchema } from "./devices";

/** ペアリングの番号が使える秒数。 */
export const PAIRING_TTL_SECONDS = 600;

/** タブレットの画面に出す番号（数字 6 桁）。 */
export const pairingCodeSchema = z.string().regex(/^\d{6}$/);

/**
 * `POST /api/pairing` の返事（タブレットが呼ぶ）。
 * `code` は人が読んで管理者の画面に入れる。`pairingSecret` はタブレットだけが持ち、結果を受け取る時に使う。
 */
export const startPairingResponseSchema = z.object({
  code: pairingCodeSchema,
  pairingSecret: z.string().min(1),
  expiresAt: z.iso.datetime(),
});

/** `POST /api/pairing/approve` の本文（管理者が呼ぶ）。 */
export const approvePairingRequestSchema = z.object({
  code: pairingCodeSchema,
  name: deviceNameSchema,
  roomId: z.uuid(),
});

/** `POST /api/pairing/approve` の返事。 */
export const approvePairingResponseSchema = z.object({
  device: deviceSchema,
});

/** `POST /api/pairing/claim` の本文（タブレットが、承認されるまで繰り返し呼ぶ）。 */
export const claimPairingRequestSchema = z.object({
  pairingSecret: z.string().min(1),
});

/**
 * `POST /api/pairing/claim` の返事。
 * `approved` は 1 度しか返らない。`deviceToken` はこの時にだけ手に入るので、タブレットが保存する。
 */
export const claimPairingResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending") }),
  z.object({
    status: z.literal("approved"),
    deviceToken: z.string().min(1),
    device: deviceSchema,
  }),
]);

export type StartPairingResponse = z.infer<typeof startPairingResponseSchema>;
export type ApprovePairingRequest = z.infer<typeof approvePairingRequestSchema>;
export type ApprovePairingResponse = z.infer<typeof approvePairingResponseSchema>;
export type ClaimPairingRequest = z.infer<typeof claimPairingRequestSchema>;
export type ClaimPairingResponse = z.infer<typeof claimPairingResponseSchema>;
