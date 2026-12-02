import { beforeEach, expect, test } from "bun:test";
import { deviceListResponseSchema, deviceResponseSchema, type Principal } from "@comu/shared";
import {
  adminUser,
  devicePrincipal,
  eventsDuring,
  memberUser,
  resetDb,
  resetRedis,
} from "../../../test/helpers";
import { Prisma } from "../../generated/prisma/client";
import { db } from "../../platform/db";
import { recordDeviceSeen } from "./index";
import { createRoom, devices, errorCode, pairDevice, UNKNOWN_ID, whoami } from "./test-support";

beforeEach(async () => {
  await resetDb();
  await resetRedis();
});

async function list(principal: Principal | null = adminUser) {
  const res = await devices(principal, "GET", "/");
  expect(res.status).toBe(200);
  return deviceListResponseSchema.parse(await res.json()).devices;
}

async function patch(id: string, body: unknown) {
  const res = await devices(adminUser, "PATCH", `/${id}`, body);
  expect(res.status).toBe(200);
  return deviceResponseSchema.parse(await res.json()).device;
}

test("一覧は作った順で、家族の利用者にも端末にも見える。送り主なしは 401", async () => {
  const room = await createRoom();
  expect(await list()).toEqual([]);

  // 入れる順と作った時刻の順を変えて、時刻で並ぶことを見る
  const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));
  for (const [name, minute] of [
    ["2 番目", 2],
    ["3 番目", 3],
    ["1 番目", 1],
  ] as const) {
    await db.device.create({
      data: { name, roomId: room.id, tokenHash: `hash-${minute}`, createdAt: at(minute) },
    });
  }
  const { device: paired } = await pairDevice(room.id, "4 番目");

  const names = ["1 番目", "2 番目", "3 番目", "4 番目"];
  const asAdmin = await list(adminUser);
  expect(asAdmin.map((d) => d.name)).toEqual(names);
  expect(asAdmin[0]).toEqual({
    id: expect.any(String),
    name: "1 番目",
    roomId: room.id,
    autoAnswer: false,
    dimAfterSeconds: 180,
    dimBrightness: 1,
    tapSound: true,
    callVolume: 80,
    lastSeenAt: null,
    appVersion: null,
    createdAt: at(1).toISOString(),
  });
  expect(asAdmin[3]).toEqual(paired);
  expect(await list(memberUser)).toEqual(asAdmin);
  expect(await list(devicePrincipal())).toEqual(asAdmin);

  const anonymous = await devices(null, "GET", "/");
  expect(anonymous.status).toBe(401);
  const body = await anonymous.clone().text();
  expect(await errorCode(anonymous)).toBe("unauthenticated");
  expect(body).not.toContain("1 番目");
});

test("一覧も変更の返事も、トークンのハッシュを出さない。lastSeenAt は使った後に入る", async () => {
  const room = await createRoom();
  const { device, deviceToken } = await pairDevice(room.id);
  const { tokenHash } = await db.device.findUniqueOrThrow({ where: { id: device.id } });
  expect(await whoami(`Bearer ${deviceToken}`)).not.toBeNull();

  const listed = await devices(adminUser, "GET", "/");
  const patched = await devices(adminUser, "PATCH", `/${device.id}`, { name: "書斎の端末" });
  for (const res of [listed, patched]) {
    const text = await res.text();
    expect(text).not.toContain(tokenHash);
    expect(text).not.toContain("tokenHash");
    expect(text).not.toContain(deviceToken);
  }
  const [seen] = await list();
  expect(seen?.lastSeenAt).not.toBeNull();
});

test("変更: 自動応答は、ほかを変えずに入り切りできる。登録した時は切", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);
  expect(device.autoAnswer).toBe(false);

  expect(await patch(device.id, { autoAnswer: true })).toEqual({ ...device, autoAnswer: true });
  expect(await patch(device.id, { name: "書斎の端末" })).toEqual({
    ...device,
    name: "書斎の端末",
    autoAnswer: true,
  });
  expect(await patch(device.id, { autoAnswer: false })).toMatchObject({ autoAnswer: false });

  const bad = await devices(adminUser, "PATCH", `/${device.id}`, { autoAnswer: "yes" });
  expect(bad.status).toBe(400);
});

test("変更: ディスプレイを暗くするまでの時間と、暗い時の明るさ。登録した時は 3 分・1%", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);
  expect(device).toMatchObject({ dimAfterSeconds: 180, dimBrightness: 1 });

  expect(await patch(device.id, { dimAfterSeconds: 30 })).toEqual({
    ...device,
    dimAfterSeconds: 30,
  });
  expect(await patch(device.id, { dimBrightness: 25 })).toEqual({
    ...device,
    dimAfterSeconds: 30,
    dimBrightness: 25,
  });
  // null は「暗くしない」。明るさは残る
  expect(await patch(device.id, { dimAfterSeconds: null })).toEqual({
    ...device,
    dimAfterSeconds: null,
    dimBrightness: 25,
  });
  expect(await patch(device.id, { dimAfterSeconds: 600, dimBrightness: 0 })).toMatchObject({
    dimAfterSeconds: 600,
    dimBrightness: 0,
  });

  for (const body of [
    { dimAfterSeconds: 5 },
    { dimAfterSeconds: 1.5 },
    { dimAfterSeconds: "180" },
    { dimBrightness: -1 },
    { dimBrightness: 101 },
    { dimBrightness: null },
  ]) {
    const bad = await devices(adminUser, "PATCH", `/${device.id}`, body);
    expect(bad.status).toBe(400);
  }
  expect(await list()).toEqual([{ ...device, dimAfterSeconds: 600, dimBrightness: 0 }]);
});

test("変更: 押した時の音。登録した時は、鳴らす", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);
  expect(device.tapSound).toBe(true);

  expect(await patch(device.id, { tapSound: false })).toEqual({ ...device, tapSound: false });
  expect(await list()).toEqual([{ ...device, tapSound: false }]);
  expect(await patch(device.id, { tapSound: true })).toEqual(device);

  const bad = await devices(adminUser, "PATCH", `/${device.id}`, { tapSound: "off" });
  expect(bad.status).toBe(400);
});

test("変更: 通話の音量。登録した時は 80%。0〜100 の整数だけ", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);
  expect(device.callVolume).toBe(80);

  expect(await patch(device.id, { callVolume: 100 })).toEqual({ ...device, callVolume: 100 });
  expect(await patch(device.id, { callVolume: 0 })).toEqual({ ...device, callVolume: 0 });
  for (const body of [{ callVolume: 101 }, { callVolume: -1 }, { callVolume: 50.5 }]) {
    const bad = await devices(adminUser, "PATCH", `/${device.id}`, body);
    expect(bad.status).toBe(400);
  }
  expect(await list()).toEqual([{ ...device, callVolume: 0 }]);
});

test("変更: 名前だけ・部屋だけ・両方", async () => {
  const living = await createRoom("リビング");
  const kitchen = await createRoom("台所");
  const { device } = await pairDevice(living.id, "リビングのタブレット");
  const { device: other } = await pairDevice(living.id, "ほかの端末");

  expect(await patch(device.id, { name: "  新しい名前  " })).toEqual({
    ...device,
    name: "新しい名前",
  });
  expect(await patch(device.id, { roomId: kitchen.id })).toEqual({
    ...device,
    name: "新しい名前",
    roomId: kitchen.id,
  });
  expect(await patch(device.id, { name: "書斎の端末", roomId: living.id })).toEqual({
    ...device,
    name: "書斎の端末",
  });
  // 同じ名前の端末があってもよい
  expect((await patch(device.id, { name: "ほかの端末" })).name).toBe("ほかの端末");

  expect(await list()).toEqual([{ ...device, name: "ほかの端末" }, other]);
});

test("変更: 空の本文・形の違う本文・UUID でない id は 400", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);

  for (const body of [
    {},
    { name: "" },
    { name: "   " },
    { name: "あ".repeat(41) },
    { roomId: "living" },
    { name: 1 },
    { lastSeenAt: null },
  ]) {
    const res = await devices(adminUser, "PATCH", `/${device.id}`, body);
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_request");
  }
  const noBody = await devices(adminUser, "PATCH", `/${device.id}`);
  expect(noBody.status).toBe(400);
  expect(await errorCode(noBody)).toBe("invalid_request");

  for (const [method, body] of [
    ["PATCH", { name: "書斎の端末" }],
    ["DELETE", undefined],
  ] as const) {
    const res = await devices(adminUser, method, "/not-a-uuid", body);
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_request");
  }
  expect(await list()).toEqual([device]);
});

test("変更: 無い端末は 404、無い部屋は 400 で何も変えない", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);

  for (const body of [{ name: "書斎の端末" }, { roomId: room.id }, { roomId: UNKNOWN_ID }]) {
    const res = await devices(adminUser, "PATCH", `/${UNKNOWN_ID}`, body);
    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe("device_not_found");
  }

  for (const body of [{ roomId: UNKNOWN_ID }, { name: "書斎の端末", roomId: UNKNOWN_ID }]) {
    const res = await devices(adminUser, "PATCH", `/${device.id}`, body);
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("room_not_found");
  }
  expect(await list()).toEqual([device]);
});

test("無い部屋は、Prisma の P2003（外部キー）で届く", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);

  const attempts = [
    db.device.create({ data: { name: "端末", roomId: UNKNOWN_ID, tokenHash: "hash" } }),
    db.device.update({ where: { id: device.id }, data: { roomId: UNKNOWN_ID } }),
  ];
  for (const attempt of attempts) {
    const error = await attempt.then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
    expect((error as Prisma.PrismaClientKnownRequestError).code).toBe("P2003");
  }
});

test("変更と削除: 管理者でない利用者と端末は 403、送り主なしは 401", async () => {
  const room = await createRoom();
  const { device, deviceToken } = await pairDevice(room.id);

  for (const [principal, status, code] of [
    [memberUser, 403, "forbidden"],
    [devicePrincipal({ deviceId: device.id, roomId: room.id }), 403, "forbidden"],
    [null, 401, "unauthenticated"],
  ] as const) {
    for (const [method, path, body] of [
      ["PATCH", `/${device.id}`, { name: "書斎の端末" }],
      ["DELETE", `/${device.id}`, undefined],
      // 形の確認より先に断る
      ["PATCH", "/not-a-uuid", {}],
      ["DELETE", "/not-a-uuid", undefined],
    ] as const) {
      const res = await devices(principal, method, path, body);
      expect(res.status).toBe(status);
      expect(await errorCode(res)).toBe(code);
    }
  }
  expect(await list()).toEqual([device]);
  expect(await whoami(`Bearer ${deviceToken}`)).not.toBeNull();
});

test("削除: 204 で消え、2 度目は 404。消した端末のトークンは通らない", async () => {
  const room = await createRoom();
  const { device, deviceToken } = await pairDevice(room.id, "消す端末");
  const kept = await pairDevice(room.id, "残す端末");
  expect(await whoami(`Bearer ${deviceToken}`)).toMatchObject({ deviceId: device.id });

  const res = await devices(adminUser, "DELETE", `/${device.id}`);
  expect(res.status).toBe(204);
  expect(await res.text()).toBe("");

  expect(await whoami(`Bearer ${deviceToken}`)).toBeNull();
  expect(await whoami(`Bearer ${kept.deviceToken}`)).toMatchObject({ deviceId: kept.device.id });
  expect((await list()).map((d) => d.id)).toEqual([kept.device.id]);

  for (const [method, body] of [
    ["DELETE", undefined],
    ["PATCH", { name: "書斎の端末" }],
  ] as const) {
    const again = await devices(adminUser, method, `/${device.id}`, body);
    expect(again.status).toBe(404);
    expect(await errorCode(again)).toBe("device_not_found");
  }
  const unknown = await devices(adminUser, "DELETE", `/${UNKNOWN_ID}`);
  expect(unknown.status).toBe(404);
  expect(await errorCode(unknown)).toBe("device_not_found");
});

test("承認・変更・削除を知らせる。削除は device.deleted が先。変わらなかった時は知らせない", async () => {
  const changed = { name: "devices.changed", payload: {} };
  const room = await createRoom();
  let deviceId = "";

  expect(
    await eventsDuring(async () => {
      deviceId = (await pairDevice(room.id)).device.id;
    }),
  ).toEqual([changed]);
  expect(await eventsDuring(() => patch(deviceId, { name: "書斎の端末" }))).toEqual([changed]);
  expect(await eventsDuring(() => devices(adminUser, "DELETE", `/${deviceId}`))).toEqual([
    { name: "device.deleted", payload: { deviceId } },
    changed,
  ]);

  expect(
    await eventsDuring(async () => {
      await list();
      await devices(memberUser, "DELETE", `/${deviceId}`);
      await devices(adminUser, "DELETE", `/${deviceId}`);
      await devices(adminUser, "PATCH", `/${UNKNOWN_ID}`, { name: "書斎の端末" });
    }),
  ).toEqual([]);
});

test("recordDeviceSeen は lastSeenAt を書く。消された端末なら何もしない", async () => {
  const room = await createRoom();
  const { device } = await pairDevice(room.id);
  const at = new Date("2026-11-26T09:00:00.000Z");

  await recordDeviceSeen(device.id, at);
  expect((await list())[0]?.lastSeenAt).toBe(at.toISOString());

  await recordDeviceSeen(UNKNOWN_ID, at);
  expect(await db.device.count()).toBe(1);
});
