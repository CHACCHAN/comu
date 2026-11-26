import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  REALTIME_CLOSE,
  REALTIME_TICKET_TTL_SECONDS,
  realtimeTicketResponseSchema,
} from "@comu/shared";
import { adminUser, appAs, devicePrincipal, memberUser, resetRedis } from "../../../test/helpers";
import { redis } from "../../platform/redis";
import { realtimeRoutes } from "./index";
import { cleanup, dumpRedis, openSocket, startInstance } from "./test-support";
import { issueTicket, redeemTicket, ticketKey } from "./ticket";

beforeEach(resetRedis);
afterEach(cleanup);

test("切符は、利用者と端末だけがもらえる。返事は約束の形で、期限は REALTIME_TICKET_TTL_SECONDS 後", async () => {
  const nobody = await appAs(null, realtimeRoutes).request("/ticket", { method: "POST" });
  expect(nobody.status).toBe(401);
  expect(await redis.keys("*")).toEqual([]);

  for (const principal of [adminUser, memberUser, devicePrincipal()]) {
    const before = Date.now();
    const res = await appAs(principal, realtimeRoutes).request("/ticket", { method: "POST" });
    const after = Date.now();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = realtimeTicketResponseSchema.parse(await res.json());
    expect(body.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expiresAt = new Date(body.expiresAt).getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(before + REALTIME_TICKET_TTL_SECONDS * 1000);
    expect(expiresAt).toBeLessThanOrEqual(after + REALTIME_TICKET_TTL_SECONDS * 1000);
  }
});

test("Redis に置くのは切符の SHA-256 だけで、期限が来れば消える", async () => {
  const { ticket } = await issueTicket(adminUser);

  const dump = await dumpRedis();
  const key = `realtime:ticket:${new Bun.CryptoHasher("sha256").update(ticket).digest("hex")}`;
  expect(Object.keys(dump)).toEqual([key]);
  expect(key).toBe(ticketKey(ticket));
  expect(JSON.stringify(dump)).not.toContain(ticket);
  expect(JSON.parse(String(dump[key]))).toEqual(adminUser);

  const ttl = await redis.pttl(key);
  expect(ttl).toBeGreaterThan((REALTIME_TICKET_TTL_SECONDS - 10) * 1000);
  expect(ttl).toBeLessThanOrEqual(REALTIME_TICKET_TTL_SECONDS * 1000);
});

test("切符は 1 度だけ使える。同時に使っても、通るのは 1 つ", async () => {
  const first = await issueTicket(devicePrincipal());
  expect(await redeemTicket(first.ticket)).toEqual(devicePrincipal());
  expect(await redeemTicket(first.ticket)).toBeNull();
  expect(await redis.keys("*")).toEqual([]);

  const second = await issueTicket(memberUser);
  const results = await Promise.all(Array.from({ length: 8 }, () => redeemTicket(second.ticket)));
  expect(results.filter((principal) => principal !== null)).toEqual([memberUser]);
});

test("切符が無い・形が違う・知らない・期限切れ・使用済みなら、WebSocket は 4401 で閉じる", async () => {
  const api = await startInstance();
  const unknown = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const expired = await api.ticket(adminUser);
  await redis.pexpire(ticketKey(expired), 1);
  await Bun.sleep(20);

  const urls = [
    api.wsUrl,
    `${api.wsUrl}?ticket=`,
    `${api.wsUrl}?ticket=nope`,
    `${api.wsUrl}?ticket=${encodeURIComponent("x".repeat(5000))}`,
    `${api.wsUrl}?ticket=${unknown}`,
    `${api.wsUrl}?ticket=${expired}`,
  ];
  for (const url of urls) {
    const client = openSocket(url);
    expect(await client.closed).toBe(REALTIME_CLOSE.badTicket);
    expect(client.inbox).toEqual([]);
  }

  const ticket = await api.ticket(adminUser);
  const first = openSocket(`${api.wsUrl}?ticket=${ticket}`);
  expect(await first.next()).toEqual({ type: "hello", onlineDeviceIds: [] });
  const again = openSocket(`${api.wsUrl}?ticket=${ticket}`);
  expect(await again.closed).toBe(REALTIME_CLOSE.badTicket);
  expect(first.socket.readyState).toBe(WebSocket.OPEN);
});

test("WebSocket の入口は、送り主（Cookie・ヘッダ）ではなく切符で決まる。ふつうの GET は 426 で、切符を使わない", async () => {
  const api = await startInstance();
  const ticket = await api.ticket(devicePrincipal());

  const plain = await fetch(`${api.wsUrl.replace("ws:", "http:")}?ticket=${ticket}`);
  expect(plain.status).toBe(426);
  expect(await plain.json()).toMatchObject({ error: { code: "upgrade_required" } });

  // サーバーは送り主なし（appAs(null)）で動いている。それでも、切符の持ち主（端末）としてつながる
  const client = openSocket(`${api.wsUrl}?ticket=${ticket}`);
  expect(await client.next()).toEqual({
    type: "hello",
    onlineDeviceIds: [devicePrincipal().deviceId],
  });
});
