// 端末トークンで来たリクエストの送り主を決める。
import type { DevicePrincipal } from "@comu/shared";
import type { Context } from "hono";
import { db } from "../../platform/db";
import { hashDeviceToken, isDeviceToken } from "./token";

/** `lastSeenAt` を書き直す間隔。リクエストのたびには書かない。 */
const LAST_SEEN_INTERVAL_MS = 60_000;

/**
 * `Authorization: Bearer <端末トークン>` から端末を決める。
 * ヘッダが無い・形が違う・知らないトークン・消された端末なら null。
 */
export async function resolveDevicePrincipal(c: Context): Promise<DevicePrincipal | null> {
  const token = bearerToken(c.req.header("Authorization"));
  if (token === null || !isDeviceToken(token)) return null;

  const device = await db.device.findUnique({
    where: { tokenHash: hashDeviceToken(token) },
    select: { id: true, name: true, roomId: true, lastSeenAt: true },
  });
  if (!device) return null;

  const now = new Date();
  const staleBefore = new Date(now.getTime() - LAST_SEEN_INTERVAL_MS);
  if (!device.lastSeenAt || device.lastSeenAt <= staleBefore) {
    // 同時に来たリクエストのうち、書くのは 1 つだけ（条件を付けた更新）
    await db.device.updateMany({
      where: { id: device.id, OR: [{ lastSeenAt: null }, { lastSeenAt: { lte: staleBefore } }] },
      data: { lastSeenAt: now },
    });
  }

  return { kind: "device", deviceId: device.id, name: device.name, roomId: device.roomId };
}

function bearerToken(header: string | undefined): string | null {
  return header === undefined ? null : (/^Bearer +(\S+)$/i.exec(header)?.[1] ?? null);
}
