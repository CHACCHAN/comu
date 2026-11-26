// 進行中のペアリングを Redis に置く。期限（PAIRING_TTL_SECONDS）が来たら Redis が消す。
// 置くのは SHA-256 だけ: ペアリングの秘密も端末トークンも、ここを読んでも分からない。
//
//   devices:pairing:code:<番号>            → 秘密の SHA-256（番号の予約。承認を受け取った後も、期限まで残る）
//   devices:pairing:secret:<秘密の SHA-256> → ハッシュ { code, tokenHash, state, deviceId }（受け取ったら消す）
//   devices:pairing:pending                → 承認を待っている番号の集合（上限を数えるため）
//
// state は pending →（承認の処理中だけ approving）→ approved。状態を変えるところは Lua で 1 回にまとめ、
// 同時に来ても 1 つだけが進むようにする。
import { PAIRING_TTL_SECONDS } from "@comu/shared";
import { redis } from "../../platform/redis";

/** 承認を待つペアリングの上限。認証なしで始められるので、際限なく作らせない。 */
export const MAX_PENDING_PAIRINGS = 20;

const PENDING_KEY = "devices:pairing:pending";
const CODE_KEY_PREFIX = "devices:pairing:code:";
const PAIRING_KEY_PREFIX = "devices:pairing:secret:";

export function codeKey(code: string): string {
  return CODE_KEY_PREFIX + code;
}

export function pairingKey(secretHash: string): string {
  return PAIRING_KEY_PREFIX + secretHash;
}

// 集合に残った期限切れの番号は、番号の鍵が消えていることで見分けて外す（数えるのは生きている番号だけ）。
// 鍵を名前から組み立てて読むので、Redis Cluster では使えない（comu の Redis は 1 台）。
const RESERVE_SCRIPT = `
for _, code in ipairs(redis.call('SMEMBERS', KEYS[1])) do
  if redis.call('EXISTS', ARGV[1] .. code) == 0 then redis.call('SREM', KEYS[1], code) end
end
if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 'full' end
if redis.call('EXISTS', KEYS[2]) == 1 then return 'taken' end
redis.call('SET', KEYS[2], ARGV[4], 'PX', ARGV[3])
redis.call('HSET', KEYS[3], 'code', ARGV[5], 'tokenHash', ARGV[6], 'state', 'pending')
redis.call('PEXPIRE', KEYS[3], ARGV[3])
redis.call('SADD', KEYS[1], ARGV[5])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 'ok'
`;

// 番号の鍵はあるのにペアリングが無い = 承認されて、もう受け取られた
const BEGIN_APPROVAL_SCRIPT = `
local secretHash = redis.call('GET', KEYS[1])
if not secretHash then return {'not_found'} end
local key = ARGV[1] .. secretHash
if redis.call('HGET', key, 'state') ~= 'pending' then return {'already_approved'} end
redis.call('HSET', key, 'state', 'approving')
return {'ok', secretHash, redis.call('HGET', key, 'tokenHash')}
`;

// 期限で消えた鍵を、書き込みで作り直さない（期限の無い鍵が残ってしまう）ように、state を確かめてから書く
const FINISH_APPROVAL_SCRIPT = `
if redis.call('HGET', KEYS[1], 'state') ~= 'approving' then return 0 end
redis.call('HSET', KEYS[1], 'state', 'approved', 'deviceId', ARGV[1])
redis.call('SREM', KEYS[2], redis.call('HGET', KEYS[1], 'code'))
return 1
`;

const CANCEL_APPROVAL_SCRIPT = `
if redis.call('HGET', KEYS[1], 'state') ~= 'approving' then return 0 end
redis.call('HSET', KEYS[1], 'state', 'pending')
return 1
`;

/**
 * 番号を予約し、ペアリングを置く。上限の確認・番号の予約・書き込みは 1 回で行う。
 * `taken` は番号がほかのペアリングと重なった（別の番号でやり直す）、`full` は上限に達している。
 */
export async function reservePairing(pairing: {
  code: string;
  secretHash: string;
  tokenHash: string;
}): Promise<"ok" | "taken" | "full"> {
  return await redis.send("EVAL", [
    RESERVE_SCRIPT,
    "3",
    PENDING_KEY,
    codeKey(pairing.code),
    pairingKey(pairing.secretHash),
    CODE_KEY_PREFIX,
    String(MAX_PENDING_PAIRINGS),
    String(PAIRING_TTL_SECONDS * 1000),
    pairing.secretHash,
    pairing.code,
    pairing.tokenHash,
  ]);
}

export type BeginApprovalResult =
  | { status: "not_found" }
  | { status: "already_approved" }
  | { status: "ok"; secretHash: string; tokenHash: string };

/**
 * 番号の承認を始める。`ok` を受け取れるのは、同時に来ても 1 つだけ。
 * `ok` の後は、必ず `finishApproval` か `cancelApproval` を呼ぶ。
 */
export async function beginApproval(code: string): Promise<BeginApprovalResult> {
  const [status, secretHash, tokenHash]: [BeginApprovalResult["status"], string?, string?] =
    await redis.send("EVAL", [BEGIN_APPROVAL_SCRIPT, "1", codeKey(code), PAIRING_KEY_PREFIX]);
  if (status !== "ok") return { status };
  if (!secretHash || !tokenHash) throw new Error("ペアリングの中身が欠けている");
  return { status, secretHash, tokenHash };
}

/** 承認を終え、作った端末を覚える。途中で期限が切れていたら false（端末は受け取られない）。 */
export async function finishApproval(secretHash: string, deviceId: string): Promise<boolean> {
  const done: number = await redis.send("EVAL", [
    FINISH_APPROVAL_SCRIPT,
    "2",
    pairingKey(secretHash),
    PENDING_KEY,
    deviceId,
  ]);
  return done === 1;
}

/** 承認をやめて、もう一度承認できる状態に戻す（端末を作れなかった時）。 */
export async function cancelApproval(secretHash: string): Promise<void> {
  await redis.send("EVAL", [CANCEL_APPROVAL_SCRIPT, "1", pairingKey(secretHash)]);
}

export type PairingState = { state: "pending" } | { state: "approved"; deviceId: string };

/** タブレットの秘密（の SHA-256）からペアリングを見る。無い・期限切れ・受け取り済みなら null。 */
export async function findPairing(secretHash: string): Promise<PairingState | null> {
  const [state, deviceId] = await redis.hmget(pairingKey(secretHash), ["state", "deviceId"]);
  if (!state) return null;
  if (state === "approved" && deviceId) return { state: "approved", deviceId };
  return { state: "pending" };
}

/** ペアリングを消す。消せた 1 回だけ true（承認の結果を渡してよいのは、その 1 回だけ）。 */
export async function consumePairing(secretHash: string): Promise<boolean> {
  return (await redis.del(pairingKey(secretHash))) === 1;
}
