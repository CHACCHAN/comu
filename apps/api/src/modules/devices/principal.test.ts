import { beforeEach, expect, test } from "bun:test";
import { devicePrincipalSchema } from "@comu/shared";
import { adminUser, eventsDuring, resetDb, resetRedis } from "../../../test/helpers";
import { db } from "../../platform/db";
import { createRoom, devices, pairDevice, whoami } from "./test-support";

beforeEach(async () => {
  await resetDb();
  await resetRedis();
});

async function lastSeenAt(deviceId: string): Promise<Date | null> {
  return (await db.device.findUniqueOrThrow({ where: { id: deviceId } })).lastSeenAt;
}

test("端末トークンのヘッダで、その端末が送り主になる", async () => {
  const living = await createRoom("リビング");
  const kitchen = await createRoom("台所");
  const a = await pairDevice(living.id, "リビングのタブレット");
  const b = await pairDevice(kitchen.id, "台所のタブレット");

  expect(devicePrincipalSchema.parse(await whoami(`Bearer ${a.deviceToken}`))).toEqual({
    kind: "device",
    deviceId: a.device.id,
    name: "リビングのタブレット",
    roomId: living.id,
  });
  expect(devicePrincipalSchema.parse(await whoami(`Bearer ${b.deviceToken}`))).toEqual({
    kind: "device",
    deviceId: b.device.id,
    name: "台所のタブレット",
    roomId: kitchen.id,
  });
  // 方式の名前は大文字・小文字を問わない（RFC 9110）
  expect(await whoami(`bearer ${a.deviceToken}`)).toMatchObject({ deviceId: a.device.id });

  // 名前や部屋を変えたら、次のリクエストから新しい値になる
  await devices(adminUser, "PATCH", `/${a.device.id}`, { name: "書斎の端末", roomId: kitchen.id });
  expect(await whoami(`Bearer ${a.deviceToken}`)).toMatchObject({
    name: "書斎の端末",
    roomId: kitchen.id,
  });
});

test("ヘッダが無い・方式が違う・形が違う・知らないトークンは null", async () => {
  const room = await createRoom();
  const { deviceToken, pairingSecret, device } = await pairDevice(room.id);
  const tokenHash = (await db.device.findUniqueOrThrow({ where: { id: device.id } })).tokenHash;
  const unknownToken = `comu_dt_${"A".repeat(43)}`;

  expect(await whoami()).toBeNull();
  for (const header of [
    "",
    "Bearer",
    "Bearer ",
    `Basic ${deviceToken}`,
    `Basic ${btoa(`device:${deviceToken}`)}`,
    deviceToken,
    `Token ${deviceToken}`,
    `Bearer ${deviceToken} extra`,
    `Bearer ${deviceToken}x`,
    `Bearer ${deviceToken.slice(0, -1)}`,
    `Bearer ${deviceToken.slice("comu_dt_".length)}`,
    `Bearer ${deviceToken.replace("comu_dt_", "comu_xx_")}`,
    `Bearer ${deviceToken.toUpperCase()}`,
    "Bearer not-a-token",
    `Bearer ${unknownToken}`,
    // トークンでないもの（DB のハッシュ・ペアリングの秘密・端末の ID）では通らない
    `Bearer ${tokenHash}`,
    `Bearer comu_dt_${tokenHash.slice(0, 43)}`,
    `Bearer ${pairingSecret}`,
    `Bearer comu_dt_${pairingSecret}`,
    `Bearer ${device.id}`,
  ]) {
    expect(await whoami(header)).toBeNull();
  }
  // 通らなかったリクエストは、端末を「見た」ことにしない
  expect(await lastSeenAt(device.id)).toBeNull();
  expect(await whoami(`Bearer ${deviceToken}`)).not.toBeNull();
});

test("消された端末のトークンは null。ほかの端末のトークンは通るまま", async () => {
  const room = await createRoom();
  const gone = await pairDevice(room.id, "消す端末");
  const kept = await pairDevice(room.id, "残す端末");
  expect(await whoami(`Bearer ${gone.deviceToken}`)).not.toBeNull();

  expect((await devices(adminUser, "DELETE", `/${gone.device.id}`)).status).toBe(204);

  expect(await whoami(`Bearer ${gone.deviceToken}`)).toBeNull();
  expect(await whoami(`Bearer ${kept.deviceToken}`)).toMatchObject({ deviceId: kept.device.id });
});

test("lastSeenAt: 初めて使った時に入り、60 秒たつまでは書き直さない", async () => {
  const room = await createRoom();
  const { deviceToken, device } = await pairDevice(room.id);
  const other = await pairDevice(room.id, "ほかの端末");
  const header = `Bearer ${deviceToken}`;
  expect(await lastSeenAt(device.id)).toBeNull();

  const before = Date.now();
  expect(await whoami(header)).not.toBeNull();
  const first = await lastSeenAt(device.id);
  expect(first?.getTime()).toBeGreaterThanOrEqual(before);
  expect(first?.getTime()).toBeLessThanOrEqual(Date.now());

  await Bun.sleep(5);
  expect(await whoami(header)).not.toBeNull();
  expect(await lastSeenAt(device.id)).toEqual(first);

  // 59 秒前: まだ書き直さない
  const recent = new Date(Date.now() - 59_000);
  await db.device.update({ where: { id: device.id }, data: { lastSeenAt: recent } });
  expect(await whoami(header)).not.toBeNull();
  expect(await lastSeenAt(device.id)).toEqual(recent);

  // 61 秒前: 書き直す
  const stale = new Date(Date.now() - 61_000);
  await db.device.update({ where: { id: device.id }, data: { lastSeenAt: stale } });
  const beforeRefresh = Date.now();
  expect(await whoami(header)).not.toBeNull();
  const refreshed = await lastSeenAt(device.id);
  expect(refreshed?.getTime()).toBeGreaterThanOrEqual(beforeRefresh);

  // 同時に来ても壊れず、その後 60 秒は書き直さない
  await Promise.all(Array.from({ length: 5 }, () => whoami(header)));
  expect(await lastSeenAt(device.id)).toEqual(refreshed);

  // ほかの端末の時刻には触らない
  expect(await lastSeenAt(other.device.id)).toBeNull();
});

test("アプリ（APK）が名乗る版を覚える。名乗りの無い頼みでは、前の版を消さない", async () => {
  const living = await createRoom("リビング");
  const a = await pairDevice(living.id, "リビングのタブレット");
  const appVersion = async () =>
    (await db.device.findUniqueOrThrow({ where: { id: a.device.id } })).appVersion;
  const ask = (userAgent?: string) => whoami(`Bearer ${a.deviceToken}`, userAgent);
  const webView = "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/140.0 Mobile";

  const changed = async (fn: () => Promise<unknown>) =>
    (await eventsDuring(fn)).filter((event) => event.name === "devices.changed").length;

  expect(await appVersion()).toBeNull();
  // 覚え直した時だけ、端末の一覧を知らせる（同時に来ても 1 度）
  expect(
    await changed(() =>
      Promise.all(
        Array.from({ length: 3 }, () => ask(`${webView} ComuTablet/0.1.0 (11/28 12:30)`)),
      ),
    ),
  ).toBe(1);
  expect(await appVersion()).toBe("0.1.0");
  expect(await changed(() => ask(`${webView} ComuTablet/0.1.0 (11/28 12:30)`))).toBe(0);
  // ブラウザ（名乗りの無い頼み）
  expect(await changed(() => Promise.all([ask(webView), ask()]))).toBe(0);
  expect(await appVersion()).toBe("0.1.0");
  // 新しいアプリに入れ替えた
  await ask(`${webView} ComuTablet/1.2.3 (12/02 09:00)`);
  expect(await appVersion()).toBe("1.2.3");
  // 一覧にも出る
  const listed = (await (await devices(adminUser, "GET", "")).json()) as {
    devices: Array<{ id: string; appVersion?: string | null }>;
  };
  expect(listed.devices.find((device) => device.id === a.device.id)?.appVersion).toBe("1.2.3");
});
