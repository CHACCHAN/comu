// 端末トークンと、ペアリングの秘密・番号。トークンと秘密は、そのままの値をどこにも置かない（置くのは SHA-256 だけ）。
// 番号（6 桁。画面に出す物・10 分で切れる）は、Redis の鍵の名前に、そのまま入る（`pairing-store.ts`）。
// 端末トークンはペアリングの秘密から一方向に作る。秘密を持つタブレットだけが、承認のあとでトークンを作り直して受け取れる。
import { randomInt } from "node:crypto";

const TOKEN_PREFIX = "comu_dt_";
/** 端末トークンの形: `comu_dt_` + 32 バイトの base64url（43 文字）。 */
const TOKEN_PATTERN = /^comu_dt_[A-Za-z0-9_-]{43}$/;
/** ペアリングの秘密の形: 32 バイトの乱数の base64url（43 文字）。 */
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
/** トークンを作る時に秘密の前へ付ける。Redis の鍵に使う SHA-256（秘密だけを入れたもの）と、同じ値にしない。 */
const TOKEN_DERIVATION_LABEL = "comu:device-token:";

function sha256(value: string): Buffer {
  return new Bun.CryptoHasher("sha256").update(value).digest();
}

export function newPairingSecret(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

export function isPairingSecret(value: string): boolean {
  return SECRET_PATTERN.test(value);
}

/** Redis の鍵に使う値。ここから秘密にもトークンにも戻れない。 */
export function hashPairingSecret(pairingSecret: string): string {
  return sha256(pairingSecret).toString("hex");
}

export function deviceTokenFromSecret(pairingSecret: string): string {
  return TOKEN_PREFIX + sha256(TOKEN_DERIVATION_LABEL + pairingSecret).toString("base64url");
}

export function isDeviceToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}

/** DB の `tokenHash` に置く値（16 進）。 */
export function hashDeviceToken(deviceToken: string): string {
  return sha256(deviceToken).toString("hex");
}

/** タブレットの画面に出す番号。数字 6 桁（頭の 0 も残す）。 */
export function newPairingCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}
