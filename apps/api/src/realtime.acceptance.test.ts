// フェーズ 2 の受け入れ試験。本物のサーバーを立て、app.ts を通して、
// 「タブレットがつながる・切れる・消される」が、ほかの画面へ届くことを確かめる。
// 細かい場合分けは、realtime モジュールの試験にある。
import { expect, test } from "bun:test";
import { deviceListResponseSchema, REALTIME_CLOSE, type RealtimeServerMessage } from "@comu/shared";
import { connect, createRoom, login, pairTablet, send, track, useServer } from "../test/acceptance";
import { app } from "./app";

const wsUrl = useServer();

async function listDevices(cookie: string) {
  const res = await app.request("/api/devices", { headers: { cookie } });
  return deviceListResponseSchema.parse(await res.json()).devices;
}

test("切符が無ければ、WebSocket は 4401 で閉じる。ログインしていなければ、切符はもらえない", async () => {
  const ticket = await send("POST", "/api/realtime/ticket", {});
  expect(ticket.status).toBe(401);

  const socket = track(new WebSocket(`${wsUrl()}?ticket=nope`));
  const code = await new Promise<number>((resolve) => {
    socket.addEventListener("close", (event) => resolve(event.code));
  });
  expect(code).toBe(REALTIME_CLOSE.badTicket);
});

test("タブレットがつながる・切れるが管理者に届き、切れた時刻が一覧に残る。一覧の変更も両方に届く", async () => {
  const cookie = await login("admin");
  const room = await createRoom(cookie, "リビング");
  const tablet = await pairTablet(cookie, room.id, "リビングのタブレット");

  const admin = await connect({ cookie });
  expect(await admin.next()).toEqual({ type: "hello", onlineDeviceIds: [] });

  const wall = await connect(tablet.headers);
  expect(await wall.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.device.id] });
  expect(await admin.next()).toEqual({
    type: "presence",
    deviceId: tablet.device.id,
    online: true,
  });
  // 自分がつながったことは、タブレット自身にも届く
  expect(await wall.next()).toEqual({ type: "presence", deviceId: tablet.device.id, online: true });

  // 後から来た家族にも、いまの在席が分かる
  const member = await connect({ cookie: await login("member") });
  expect(await member.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.device.id] });

  await send("PATCH", `/api/rooms/${room.id}`, { cookie }, { name: "居間" });
  for (const client of [admin, wall, member]) {
    expect(await client.next()).toEqual({ type: "changed", topic: "rooms" });
  }

  wall.socket.close();
  expect(await admin.next()).toEqual({
    type: "presence",
    deviceId: tablet.device.id,
    online: false,
  });
  expect(await member.next()).toEqual({
    type: "presence",
    deviceId: tablet.device.id,
    online: false,
  });

  // 切れた時刻が、devices の一覧（最後につながった時）に残る
  const before = Date.now();
  let lastSeenAt: string | null = null;
  for (let i = 0; i < 40 && lastSeenAt === null; i++) {
    lastSeenAt = (await listDevices(cookie))[0]?.lastSeenAt ?? null;
    if (lastSeenAt === null) await Bun.sleep(25);
  }
  expect(Math.abs(new Date(lastSeenAt ?? 0).getTime() - before)).toBeLessThan(5000);
});

test("管理者が端末を消すと、そのタブレットの WebSocket は 4403 で閉じ、ほかには一覧の変更が届く", async () => {
  const cookie = await login("admin");
  const room = await createRoom(cookie, "リビング");
  const tablet = await pairTablet(cookie, room.id, "リビングのタブレット");

  const wall = await connect(tablet.headers);
  await wall.next(); // hello
  const admin = await connect({ cookie });
  expect(await admin.next()).toEqual({ type: "hello", onlineDeviceIds: [tablet.device.id] });

  const removed = await send("DELETE", `/api/devices/${tablet.device.id}`, { cookie });
  expect(removed.status).toBe(204);

  expect(await wall.closed).toBe(REALTIME_CLOSE.revoked);

  // 管理者には、端末の一覧が変わったことが届く（在席が外れたことは、届いても届かなくてもよい）
  const seen: RealtimeServerMessage[] = [];
  while (!seen.some((m) => m.type === "changed" && m.topic === "devices")) {
    seen.push(await admin.next());
  }

  // 消した後で、同じトークンではもう切符をもらえない
  const again = await send("POST", "/api/realtime/ticket", tablet.headers);
  expect(again.status).toBe(401);

  // つなぎ直した画面には、もう在席として出ない
  const fresh = await connect({ cookie });
  expect(await fresh.next()).toEqual({ type: "hello", onlineDeviceIds: [] });
});
