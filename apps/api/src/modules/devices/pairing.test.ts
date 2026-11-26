import { beforeEach, expect, test } from "bun:test";
import {
  claimPairingResponseSchema,
  devicePrincipalSchema,
  PAIRING_TTL_SECONDS,
  pairingCodeSchema,
} from "@comu/shared";
import { adminUser, devicePrincipal, memberUser, resetDb, resetRedis } from "../../../test/helpers";
import { db } from "../../platform/db";
import { redis } from "../../platform/redis";
import { startPairing } from "./pairing";
import {
  beginApproval,
  cancelApproval,
  codeKey,
  finishApproval,
  MAX_PENDING_PAIRINGS,
  pairingKey,
  reservePairing,
} from "./pairing-store";
import {
  approve,
  claim,
  createRoom,
  devices,
  dumpRedis,
  errorCode,
  expireKeys,
  pairing,
  start,
  UNKNOWN_ID,
  whoami,
} from "./test-support";
import { hashPairingSecret } from "./token";

const NAME = "リビングのタブレット";

beforeEach(async () => {
  await resetDb();
  await resetRedis();
});

test("始める → 承認を待つ → 承認 → トークンを 1 度だけ受け取り、そのトークンで端末として通る", async () => {
  const room = await createRoom();

  const started = await start();
  expect(await claim(started.pairingSecret)).toEqual({ status: "pending" });
  expect(await claim(started.pairingSecret)).toEqual({ status: "pending" });

  const device = await approve(started.code, room.id, `  ${NAME}  `);
  expect(device).toMatchObject({ name: NAME, roomId: room.id, lastSeenAt: null });

  const claimed = await claim(started.pairingSecret);
  if (claimed.status !== "approved") throw new Error("承認したのに受け取れない");
  expect(claimed.device).toEqual(device);
  expect(claimed.deviceToken).toMatch(/^comu_dt_[A-Za-z0-9_-]{43}$/);

  const principal = devicePrincipalSchema.parse(await whoami(`Bearer ${claimed.deviceToken}`));
  expect(principal).toEqual({ kind: "device", deviceId: device.id, name: NAME, roomId: room.id });

  const again = await pairing(null, "/claim", { pairingSecret: started.pairingSecret });
  expect(again.status).toBe(404);
  expect(await errorCode(again)).toBe("pairing_not_found");
});

test("始めた時の返事: 番号は数字 6 桁、期限は PAIRING_TTL_SECONDS 後で、Redis の鍵も同じ期限で消える", async () => {
  const before = Date.now();
  const res = await pairing(null, "/");
  const after = Date.now();
  expect(res.status).toBe(201);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const started = (await res.json()) as { code: string; pairingSecret: string; expiresAt: string };

  expect(pairingCodeSchema.safeParse(started.code).success).toBe(true);
  expect(started.pairingSecret).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const expiresAt = new Date(started.expiresAt).getTime();
  expect(expiresAt).toBeGreaterThanOrEqual(before + PAIRING_TTL_SECONDS * 1000);
  expect(expiresAt).toBeLessThanOrEqual(after + PAIRING_TTL_SECONDS * 1000);

  const keys = await redis.keys("*");
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) {
    expect(key).toStartWith("devices:");
    const ttl = await redis.ttl(key);
    expect(ttl).toBeGreaterThan(PAIRING_TTL_SECONDS - 10);
    expect(ttl).toBeLessThanOrEqual(PAIRING_TTL_SECONDS);
  }
});

test("承認: 知らない番号は 404、形の違う本文は 400", async () => {
  const room = await createRoom();
  await start();

  const unknown = await pairing(adminUser, "/approve", {
    code: "000000",
    name: NAME,
    roomId: room.id,
  });
  // 始めた番号とたまたま同じになるのは 100 万分の 1
  expect(unknown.status).toBe(404);
  expect(await errorCode(unknown)).toBe("pairing_not_found");

  for (const body of [
    { code: "12345", name: NAME, roomId: room.id },
    { code: "1234567", name: NAME, roomId: room.id },
    { code: "12345a", name: NAME, roomId: room.id },
    { code: "123456", name: "   ", roomId: room.id },
    { code: "123456", name: NAME, roomId: "living" },
    { code: "123456", name: NAME },
    {},
  ]) {
    const res = await pairing(adminUser, "/approve", body);
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_request");
  }
  expect(await db.device.count()).toBe(0);
});

test("承認: 同じ番号を 2 度承認すると 409 で、端末は 1 つだけ（受け取った後でも同じ）", async () => {
  const room = await createRoom();
  const started = await start();
  const device = await approve(started.code, room.id);

  const second = await pairing(adminUser, "/approve", {
    code: started.code,
    name: "別の名前",
    roomId: room.id,
  });
  expect(second.status).toBe(409);
  expect(await errorCode(second)).toBe("pairing_already_approved");
  expect(await db.device.findMany()).toMatchObject([{ id: device.id, name: NAME }]);

  // 2 度目の承認は、1 度目の結果を壊さない
  expect(await claim(started.pairingSecret)).toMatchObject({ status: "approved", device });

  const afterClaim = await pairing(adminUser, "/approve", {
    code: started.code,
    name: NAME,
    roomId: room.id,
  });
  expect(afterClaim.status).toBe(409);
  expect(await errorCode(afterClaim)).toBe("pairing_already_approved");
  expect(await db.device.count()).toBe(1);
});

test("承認: 管理者でない利用者と端末は 403、送り主なしは 401（ペアリングは使えるまま）", async () => {
  const room = await createRoom();
  const started = await start();
  const body = { code: started.code, name: NAME, roomId: room.id };

  for (const [principal, status, code] of [
    [memberUser, 403, "forbidden"],
    [devicePrincipal(), 403, "forbidden"],
    [null, 401, "unauthenticated"],
  ] as const) {
    const res = await pairing(principal, "/approve", body);
    expect(res.status).toBe(status);
    expect(await errorCode(res)).toBe(code);
  }
  expect(await db.device.count()).toBe(0);
  expect(await claim(started.pairingSecret)).toEqual({ status: "pending" });

  await approve(started.code, room.id);
});

test("承認: 無い部屋は 400 で端末を作らず、続けて正しい部屋で承認できる", async () => {
  const room = await createRoom();
  const started = await start();

  const bad = await pairing(adminUser, "/approve", {
    code: started.code,
    name: NAME,
    roomId: UNKNOWN_ID,
  });
  expect(bad.status).toBe(400);
  expect(await errorCode(bad)).toBe("room_not_found");
  expect(await db.device.count()).toBe(0);
  expect(await claim(started.pairingSecret)).toEqual({ status: "pending" });

  const device = await approve(started.code, room.id);
  expect(await claim(started.pairingSecret)).toMatchObject({ status: "approved", device });
});

test("承認: 同時に来ても、端末は 1 つだけ（残りは 409）", async () => {
  const room = await createRoom();
  const started = await start();

  const responses = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      pairing(adminUser, "/approve", { code: started.code, name: `端末 ${i}`, roomId: room.id }),
    ),
  );
  const statuses = responses.map((res) => res.status).sort();
  expect(statuses).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
  for (const res of responses) {
    if (res.status === 409) expect(await errorCode(res)).toBe("pairing_already_approved");
  }

  const rows = await db.device.findMany();
  expect(rows).toHaveLength(1);
  const claimed = await claim(started.pairingSecret);
  expect(claimed).toMatchObject({ status: "approved", device: { id: rows[0]?.id } });
});

test("受け取り: 同時に来ても、トークンを受け取れるのは 1 つだけ", async () => {
  const room = await createRoom();
  const started = await start();
  await approve(started.code, room.id);

  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      pairing(null, "/claim", { pairingSecret: started.pairingSecret }),
    ),
  );
  expect(responses.map((res) => res.status).sort()).toEqual([
    200, 404, 404, 404, 404, 404, 404, 404,
  ]);
  for (const res of responses) {
    if (res.status === 200) {
      expect(claimPairingResponseSchema.parse(await res.json()).status).toBe("approved");
      expect(res.headers.get("cache-control")).toBe("no-store");
    } else {
      expect(await errorCode(res)).toBe("pairing_not_found");
    }
  }
});

test("受け取り: 知らない秘密・形の違う秘密は 404、秘密の無い本文は 400", async () => {
  const started = await start();

  for (const pairingSecret of [
    "A".repeat(43),
    "x",
    `${started.pairingSecret}x`,
    started.pairingSecret.slice(1),
    started.code,
  ]) {
    const res = await pairing(null, "/claim", { pairingSecret });
    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe("pairing_not_found");
  }
  for (const body of [{}, { pairingSecret: "" }, { pairingSecret: 1 }]) {
    const res = await pairing(null, "/claim", body);
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_request");
  }
  expect(await claim(started.pairingSecret)).toEqual({ status: "pending" });
});

test("受け取り: 承認の後、受け取る前に端末が消されたら 404", async () => {
  const room = await createRoom();
  const started = await start();
  const device = await approve(started.code, room.id);
  expect((await devices(adminUser, "DELETE", `/${device.id}`)).status).toBe(204);

  for (let i = 0; i < 2; i++) {
    const res = await pairing(null, "/claim", { pairingSecret: started.pairingSecret });
    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe("pairing_not_found");
  }
});

test("期限: 切れた後は承認も受け取りも 404 で、Redis に何も残らない", async () => {
  const room = await createRoom();
  const pending = await start();
  const approved = await start();
  await approve(approved.code, room.id);

  await expireKeys();
  expect(await redis.keys("*")).toEqual([]);

  const approveRes = await pairing(adminUser, "/approve", {
    code: pending.code,
    name: NAME,
    roomId: room.id,
  });
  expect(approveRes.status).toBe(404);
  expect(await errorCode(approveRes)).toBe("pairing_not_found");

  for (const { pairingSecret } of [pending, approved]) {
    const res = await pairing(null, "/claim", { pairingSecret });
    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe("pairing_not_found");
  }
  // 断った時に、期限の無い鍵を作り直していない
  expect(await redis.keys("*")).toEqual([]);
  expect(await db.device.count()).toBe(1);
});

test("上限: 承認待ちが 20 あると 21 個目は 429。番号は全部違う", async () => {
  const started = [];
  for (let i = 0; i < MAX_PENDING_PAIRINGS; i++) started.push(await start());
  expect(MAX_PENDING_PAIRINGS).toBe(20);

  for (const { code } of started) expect(code).toMatch(/^\d{6}$/);
  expect(new Set(started.map((s) => s.code)).size).toBe(20);
  expect(new Set(started.map((s) => s.pairingSecret)).size).toBe(20);

  for (let i = 0; i < 2; i++) {
    const res = await pairing(null, "/");
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe("too_many_pairings");
  }
  // 断られた分は何も残さず、待っている 20 個はそのまま使える
  expect(await claim(started[19]?.pairingSecret ?? "")).toEqual({ status: "pending" });
  expect(await redis.keys("devices:pairing:code:*")).toHaveLength(20);
});

test("上限: 同時に始めても 20 を超えない", async () => {
  const responses = await Promise.all(Array.from({ length: 30 }, () => pairing(null, "/")));
  const statuses = responses.map((res) => res.status);
  expect(statuses.filter((s) => s === 201)).toHaveLength(20);
  expect(statuses.filter((s) => s === 429)).toHaveLength(10);
});

test("上限: 期限が切れた分と承認した分は数えない", async () => {
  const room = await createRoom();
  const started = [];
  for (let i = 0; i < 20; i++) started.push(await start());
  expect((await pairing(null, "/")).status).toBe(429);

  // 3 個だけ期限切れにする（そのペアリングの鍵だけ。残りの 17 個は待ったまま）
  const expired = started.slice(0, 3);
  await expireKeys(
    expired.flatMap((s) => [codeKey(s.code), pairingKey(hashPairingSecret(s.pairingSecret))]),
  );
  for (const { pairingSecret } of expired) {
    expect((await pairing(null, "/claim", { pairingSecret })).status).toBe(404);
  }
  for (let i = 0; i < 3; i++) await start();
  expect((await pairing(null, "/")).status).toBe(429);

  // 2 個を承認する（まだ受け取っていなくても、承認待ちではない）
  for (const { code } of started.slice(3, 5)) await approve(code, room.id);
  for (let i = 0; i < 2; i++) await start();
  expect((await pairing(null, "/")).status).toBe(429);

  // 全部の期限が切れたら、また 20 個始められる
  await expireKeys();
  for (let i = 0; i < 20; i++) await start();
  expect((await pairing(null, "/")).status).toBe(429);
});

test("番号: たくさん始めても、数字 6 桁で、同時に生きている番号は重ならない", async () => {
  const seen = new Set<string>();
  for (let round = 0; round < 10; round++) {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) codes.add((await start()).code);
    expect(codes.size).toBe(20);
    for (const code of codes) {
      expect(code).toMatch(/^\d{6}$/);
      seen.add(code);
    }
    await expireKeys();
  }
  // 乱数で引いている（毎回同じ番号の並びではない）
  expect(seen.size).toBeGreaterThan(190);
});

test("番号: ほかのペアリングと重なったら引き直す。承認済みで期限前の番号とも重ねない", async () => {
  const room = await createRoom();
  const first = await start();
  const second = await start();
  await approve(second.code, room.id);

  const fresh = ["000001", "000002", "000003"].find(
    (code) => code !== first.code && code !== second.code,
  );
  if (!fresh) throw new Error("空いている番号が無い");
  const draws = [first.code, second.code, fresh];
  const started = await startPairing(() => draws.shift() ?? "");
  expect(started?.code).toBe(fresh);
  expect(draws).toEqual([]);

  // 先のペアリングは、番号も秘密もそのまま
  expect(await claim(first.pairingSecret)).toEqual({ status: "pending" });
  expect(await claim(second.pairingSecret)).toMatchObject({ status: "approved" });
  expect(await claim(started?.pairingSecret ?? "")).toEqual({ status: "pending" });

  // 重なり続けたら、あきらめる（ほかのペアリングを上書きしない）
  await expect(startPairing(() => first.code)).rejects.toThrow();
  expect(
    await reservePairing({ code: first.code, secretHash: "s".repeat(64), tokenHash: "t" }),
  ).toBe("taken");
  await approve(first.code, room.id);
  expect(await claim(first.pairingSecret)).toMatchObject({ status: "approved" });
});

test("置き方: 端末トークンもペアリングの秘密も、Redis と devices テーブルのどこにも無い", async () => {
  const room = await createRoom();

  async function everything(): Promise<string> {
    const rows = await db.$queryRaw`SELECT row_to_json(d)::text AS row FROM devices d`;
    return JSON.stringify({ redis: await dumpRedis(), rows });
  }

  const started = await start();
  const other = await start();
  const snapshots = [await everything()];
  await approve(started.code, room.id);
  snapshots.push(await everything());
  const claimed = await claim(started.pairingSecret);
  if (claimed.status !== "approved") throw new Error("承認したのに受け取れない");
  expect(await whoami(`Bearer ${claimed.deviceToken}`)).not.toBeNull();
  snapshots.push(await everything());

  const tokenBody = claimed.deviceToken.slice("comu_dt_".length);
  const forbidden = [
    started.pairingSecret,
    other.pairingSecret,
    claimed.deviceToken,
    tokenBody,
    // 同じ値を別の書き方で置いていないか
    Buffer.from(tokenBody, "base64url").toString("hex"),
    Buffer.from(tokenBody, "base64url").toString("base64"),
    Buffer.from(started.pairingSecret, "base64url").toString("hex"),
    Buffer.from(started.pairingSecret, "base64url").toString("base64"),
  ];
  for (const snapshot of snapshots) {
    // 見ている場所が空でないこと（番号は置いてある）
    expect(snapshot).toContain(other.code);
    for (const value of forbidden) expect(snapshot).not.toContain(value);
  }
  expect(snapshots[2]).toContain(claimed.device.id);

  // DB にあるのはトークンの SHA-256（16 進）だけ
  const row = await db.device.findUniqueOrThrow({ where: { id: claimed.device.id } });
  expect(row.tokenHash).toBe(
    new Bun.CryptoHasher("sha256").update(claimed.deviceToken).digest("hex"),
  );
  // トークンは、秘密から決めた作り方どおりにできている
  expect(claimed.deviceToken).toBe(
    `comu_dt_${new Bun.CryptoHasher("sha256")
      .update(`comu:device-token:${started.pairingSecret}`)
      .digest("base64url")}`,
  );
  for (const key of await redis.keys("*")) expect(key).toStartWith("devices:");
});

test("承認の途中で期限が切れたら、鍵を作り直さず、承認は成り立たない", async () => {
  const started = await start();
  const begun = await beginApproval(started.code);
  if (begun.status !== "ok") throw new Error("承認を始められない");
  // 処理中の承認があるうちは、ほかの承認は進めない
  expect(await beginApproval(started.code)).toEqual({ status: "already_approved" });

  await cancelApproval(begun.secretHash);
  expect(await claim(started.pairingSecret)).toEqual({ status: "pending" });
  const retried = await beginApproval(started.code);
  expect(retried).toEqual(begun);

  await expireKeys();
  expect(await finishApproval(begun.secretHash, UNKNOWN_ID)).toBe(false);
  await cancelApproval(begun.secretHash);
  expect(await beginApproval(started.code)).toEqual({ status: "not_found" });
  expect(await redis.keys("*")).toEqual([]);
});
