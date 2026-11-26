// ペアリングの入口。始める・受け取るのは、まだトークンを持たないタブレットなので認証なし。承認は管理者だけ。
import type {
  ApprovePairingResponse,
  ClaimPairingResponse,
  StartPairingResponse,
} from "@comu/shared";
import { approvePairingRequestSchema, claimPairingRequestSchema } from "@comu/shared";
import { Hono } from "hono";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin } from "../../platform/principal";
import { approvePairing, claimPairing, startPairing } from "./pairing";

export const pairingRoutes = new Hono<AppEnv>()
  .post("/", async (c) => {
    const started = await startPairing();
    if (!started) {
      return jsonError(c, 429, "too_many_pairings", "承認待ちのペアリングが多すぎる");
    }
    // 秘密やトークンが入る返事は、途中で覚えさせない
    c.header("Cache-Control", "no-store");
    return c.json(
      {
        code: started.code,
        pairingSecret: started.pairingSecret,
        expiresAt: started.expiresAt.toISOString(),
      } satisfies StartPairingResponse,
      201,
    );
  })
  .post("/approve", requireAdmin, validate("json", approvePairingRequestSchema), async (c) => {
    const result = await approvePairing(c.req.valid("json"));
    switch (result.status) {
      case "approved":
        return c.json({ device: result.device } satisfies ApprovePairingResponse, 201);
      case "pairing_not_found":
        return pairingNotFound(c);
      case "pairing_already_approved":
        return jsonError(c, 409, result.status, "その番号はもう承認した");
      case "room_not_found":
        return jsonError(c, 400, result.status, "その部屋は無い");
    }
  })
  .post("/claim", validate("json", claimPairingRequestSchema), async (c) => {
    const result = await claimPairing(c.req.valid("json").pairingSecret);
    if (!result) return pairingNotFound(c);
    c.header("Cache-Control", "no-store");
    return c.json(result satisfies ClaimPairingResponse, 200);
  });

function pairingNotFound(c: Parameters<typeof jsonError>[0]) {
  return jsonError(
    c,
    404,
    "pairing_not_found",
    "その番号のペアリングは無い（期限切れか、受け取り済み）",
  );
}
