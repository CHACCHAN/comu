// 端末トークンで来たリクエストの送り主を決める。
import { type DevicePrincipal, tabletAppBuildOf } from "@comu/shared";
import type { Context } from "hono";
import { db } from "../../platform/db";
import { events } from "../../platform/events";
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
    select: { id: true, name: true, roomId: true, lastSeenAt: true, appVersion: true },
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

  // アプリ（APK）の版が変わっていたら、覚え直す（管理者が、古いアプリの入った端末を見つけられるように）。
  // 名乗りの無い頼み（ブラウザで開いた端末）では、前の版を消さない。
  // 変わった時は、端末の一覧を知らせる（管理の端末の行の「アプリが古い」が、読み込み直さずに出る）。
  // 同時に来たリクエストのうち、知らせるのは、書き換えた 1 つだけ（条件を付けた更新）
  const appVersion = tabletAppBuildOf(c.req.header("User-Agent") ?? "")?.version.slice(0, 32);
  if (appVersion && appVersion !== device.appVersion) {
    const { count } = await db.device.updateMany({
      where: { id: device.id, OR: [{ appVersion: null }, { appVersion: { not: appVersion } }] },
      data: { appVersion },
    });
    if (count > 0) await events.emit("devices.changed", {});
  }

  return { kind: "device", deviceId: device.id, name: device.name, roomId: device.roomId };
}

/** 端末の最後の接続が切れた時刻を残す（一覧の「最後につながった時」）。消された端末なら何もしない。 */
export async function recordDeviceSeen(deviceId: string, at: Date): Promise<void> {
  await db.device.updateMany({ where: { id: deviceId }, data: { lastSeenAt: at } });
}

function bearerToken(header: string | undefined): string | null {
  return header === undefined ? null : (/^Bearer +(\S+)$/i.exec(header)?.[1] ?? null);
}
