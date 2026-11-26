import { expect, test } from "bun:test";
import { db } from "../src/platform/db";
import { redis } from "../src/platform/redis";
import { resetDb, resetRedis } from "./helpers";

test("resetDb は全部のテーブルを空にし、resetRedis は Redis を空にする", async () => {
  const room = await db.room.create({ data: { name: "試験の部屋" } });
  await db.device.create({ data: { name: "試験の端末", roomId: room.id, tokenHash: "x" } });
  await redis.set("probe", "1");

  await resetDb();
  await resetRedis();

  expect(await db.room.count()).toBe(0);
  expect(await db.device.count()).toBe(0);
  expect(await redis.get("probe")).toBeNull();
});
