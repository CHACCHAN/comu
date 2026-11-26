// WebSocket の切符。ブラウザの WebSocket はヘッダを付けられないので、先に切符をもらって URL で渡す。
// 切符は秘密なので、Redis に置くのは SHA-256 だけ。1 度使うと消え、使わなくても期限で消える。
//
//   realtime:ticket:<切符の SHA-256> → 切符をもらった送り主（JSON）
import { type Principal, principalSchema, REALTIME_TICKET_TTL_SECONDS } from "@comu/shared";
import { redis } from "../../platform/redis";

const TICKET_KEY_PREFIX = "realtime:ticket:";
/** 切符の形: 32 バイトの乱数の base64url（43 文字）。 */
const TICKET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function ticketKey(ticket: string): string {
  return TICKET_KEY_PREFIX + new Bun.CryptoHasher("sha256").update(ticket).digest("hex");
}

/** 切符を作り、送り主を覚える。 */
export async function issueTicket(principal: Principal): Promise<{
  ticket: string;
  expiresAt: Date;
}> {
  const ticket = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const expiresAt = new Date(Date.now() + REALTIME_TICKET_TTL_SECONDS * 1000);
  await redis.set(
    ticketKey(ticket),
    JSON.stringify(principal),
    "PX",
    REALTIME_TICKET_TTL_SECONDS * 1000,
  );
  return { ticket, expiresAt };
}

/**
 * 切符を使う。送り主が返るのは、同時に来ても 1 回だけ（読むのと消すのを GETDEL で 1 度に行う）。
 * 無い・形が違う・期限切れ・使用済みなら null。
 */
export async function redeemTicket(ticket: string | undefined): Promise<Principal | null> {
  if (ticket === undefined || !TICKET_PATTERN.test(ticket)) return null;
  const stored = await redis.getdel(ticketKey(ticket));
  if (stored === null) return null;
  return principalSchema.parse(JSON.parse(stored));
}
