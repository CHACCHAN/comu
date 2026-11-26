// ペアリングの流れ: タブレットが始める → 管理者が番号を承認する（端末ができる）→ タブレットがトークンを受け取る。
import type { ApprovePairingRequest, ClaimPairingResponse, Device } from "@comu/shared";
import { PAIRING_TTL_SECONDS } from "@comu/shared";
import { db, prismaErrorCode } from "../../platform/db";
import { events } from "../../platform/events";
import { FOREIGN_KEY_VIOLATION, toDevice } from "./device";
import {
  beginApproval,
  cancelApproval,
  consumePairing,
  findPairing,
  finishApproval,
  reservePairing,
} from "./pairing-store";
import {
  deviceTokenFromSecret,
  hashDeviceToken,
  hashPairingSecret,
  isPairingSecret,
  newPairingCode,
  newPairingSecret,
} from "./token";

/** 番号がほかのペアリングと重なった時に、引き直す回数。 */
const CODE_ATTEMPTS = 10;

export type StartedPairing = { code: string; pairingSecret: string; expiresAt: Date };

/** ペアリングを始める。承認待ちが上限に達していれば null。 */
export async function startPairing(nextCode = newPairingCode): Promise<StartedPairing | null> {
  const pairingSecret = newPairingSecret();
  const secretHash = hashPairingSecret(pairingSecret);
  // 端末トークンは秘密から作れるので、置くのはその SHA-256（承認の時の tokenHash）だけ
  const tokenHash = hashDeviceToken(deviceTokenFromSecret(pairingSecret));

  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const code = nextCode();
    // Redis の期限より前の時刻になる（返事の時刻までは、必ず使える）
    const expiresAt = new Date(Date.now() + PAIRING_TTL_SECONDS * 1000);
    const result = await reservePairing({ code, secretHash, tokenHash });
    if (result === "full") return null;
    if (result === "ok") return { code, pairingSecret, expiresAt };
  }
  throw new Error("ペアリングの番号を予約できなかった");
}

export type ApprovePairingResult =
  | { status: "approved"; device: Device }
  | { status: "pairing_not_found" | "pairing_already_approved" | "room_not_found" };

/** 番号を承認し、端末を作る。同じ番号から作られる端末は 1 つだけ。 */
export async function approvePairing(input: ApprovePairingRequest): Promise<ApprovePairingResult> {
  const begun = await beginApproval(input.code);
  if (begun.status === "not_found") return { status: "pairing_not_found" };
  if (begun.status === "already_approved") return { status: "pairing_already_approved" };

  let row: Parameters<typeof toDevice>[0];
  try {
    row = await db.device.create({
      data: { name: input.name, roomId: input.roomId, tokenHash: begun.tokenHash },
    });
  } catch (error) {
    // 端末を作れなかったので、管理者がやり直せるように戻す
    await cancelApproval(begun.secretHash);
    if (prismaErrorCode(error) === FOREIGN_KEY_VIOLATION) return { status: "room_not_found" };
    throw error;
  }

  if (!(await finishApproval(begun.secretHash, row.id))) {
    // 承認の途中で期限が切れた。タブレットはもう受け取れないので、端末を残さない
    await db.device.deleteMany({ where: { id: row.id } });
    return { status: "pairing_not_found" };
  }
  await events.emit("devices.changed", {});
  return { status: "approved", device: toDevice(row) };
}

/** タブレットが結果を取りに来る。秘密が違う・期限切れ・受け取り済み・端末が消されたなら null。 */
export async function claimPairing(pairingSecret: string): Promise<ClaimPairingResponse | null> {
  if (!isPairingSecret(pairingSecret)) return null;
  const secretHash = hashPairingSecret(pairingSecret);

  const pairing = await findPairing(secretHash);
  if (!pairing) return null;
  if (pairing.state === "pending") return { status: "pending" };

  // 先に端末を読む（DB の失敗でペアリングを失わない）。渡すのは、その後でペアリングを消せた 1 回だけ
  const row = await db.device.findUnique({ where: { id: pairing.deviceId } });
  if (!(await consumePairing(secretHash))) return null;
  if (!row) return null;

  return {
    status: "approved",
    deviceToken: deviceTokenFromSecret(pairingSecret),
    device: toDevice(row),
  };
}
