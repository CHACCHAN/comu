// フェーズ 2 の受け入れ試験。本物のサーバーを立て、app.ts を通して、
// 「タブレットがつながる・切れる・消される」が、ほかの画面へ届くことを確かめる。
// 細かい場合分けは、realtime モジュールの試験にある。
import { expect, test } from "bun:test";
import {
  deviceListResponseSchema,
  listPeopleResponseSchema,
  meResponseSchema,
  REALTIME_CLOSE,
  type RealtimeServerMessage,
} from "@comu/shared";
import { connect, createRoom, login, pairTablet, send, track, useServer } from "../test/acceptance";
import { app } from "./app";

const wsUrl = useServer();

async function listDevices(cookie: string) {
  const res = await app.request("/api/devices", { headers: { cookie } });
  return deviceListResponseSchema.parse(await res.json()).devices;
}

/** ログインした利用者の id。 */
async function userIdOf(cookie: string): Promise<string> {
  const res = await app.request("/api/me", { headers: { cookie } });
  const { principal } = meResponseSchema.parse(await res.json());
  if (principal?.kind !== "user") throw new Error("利用者としてログインしていない");
  return principal.userId;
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

test("タブレットと人がつながる・切れるが、ほかの画面に届き、切れた時刻が一覧に残る。一覧の変更も全員に届く", async () => {
  const cookie = await login("admin");
  const adminId = await userIdOf(cookie);
  const room = await createRoom(cookie, "リビング");
  const tablet = await pairTablet(cookie, room.id, "リビングのタブレット");

  // 人（利用者）も、画面を開いている間は在席に入る。自分がつながったことは、自分にも届く
  const admin = await connect({ cookie });
  expect(await admin.next()).toEqual({
    type: "hello",
    onlineDeviceIds: [],
    onlineUserIds: [adminId],
  });
  expect(await admin.next()).toEqual({ type: "userPresence", userId: adminId, online: true });

  const wall = await connect(tablet.headers);
  expect(await wall.next()).toEqual({
    type: "hello",
    onlineDeviceIds: [tablet.device.id],
    onlineUserIds: [adminId],
  });
  expect(await admin.next()).toEqual({
    type: "presence",
    deviceId: tablet.device.id,
    online: true,
  });
  // 自分がつながったことは、タブレット自身にも届く
  expect(await wall.next()).toEqual({ type: "presence", deviceId: tablet.device.id, online: true });

  // 家族が初めてログインすると、人の一覧が変わったことが届く。画面を開くと、つながったことが届く
  const memberCookie = await login("member");
  const memberId = await userIdOf(memberCookie);
  for (const client of [admin, wall]) {
    expect(await client.next()).toEqual({ type: "changed", topic: "users" });
  }
  // 人の一覧（名前だけ）は、タブレットも読める
  const people = await app.request("/api/users", { headers: tablet.headers });
  expect(listPeopleResponseSchema.parse(await people.json()).users).toEqual(
    expect.arrayContaining([{ id: memberId, name: "家族（試験用）" }]),
  );
  expect((await app.request("/api/users")).status).toBe(401);

  // 後から来た家族にも、いまの在席が分かる
  const member = await connect({ cookie: memberCookie });
  const hello = await member.next();
  expect(hello).toMatchObject({ type: "hello", onlineDeviceIds: [tablet.device.id] });
  expect(hello.type === "hello" && [...(hello.onlineUserIds ?? [])].sort()).toEqual(
    [adminId, memberId].sort(),
  );
  for (const client of [member, admin, wall]) {
    expect(await client.next()).toEqual({ type: "userPresence", userId: memberId, online: true });
  }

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

  // 家族が画面を閉じると、いなくなったことが届く
  member.socket.close();
  expect(await admin.next()).toEqual({ type: "userPresence", userId: memberId, online: false });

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
  expect(await admin.next()).toMatchObject({ type: "hello", onlineDeviceIds: [tablet.device.id] });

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
  expect(await fresh.next()).toMatchObject({ type: "hello", onlineDeviceIds: [] });
});
