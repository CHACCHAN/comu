// フェーズ 5 の受け入れ試験。本物のサーバーを立て、app.ts を通して、作り物の HA（試験の準備が起こした物）まで、
// 「管理者が HA の照明を部屋に置き、ほかの人とタブレットが点ける・消す。変わった事が、ほかの画面へ届く」を確かめる。
// 細かい場合分けは、switches と homeassistant の試験にある。
import { expect, test } from "bun:test";
import {
  type RealtimeServerMessage,
  switchListResponseSchema,
  switchResponseSchema,
  switchSourcesResponseSchema,
} from "@comu/shared";
import { connect, createRoom, login, pairTablet, send, useServer } from "../test/acceptance";

useServer();

/** 試験の準備（test/setup.ts）の作り物の HA に、初めからある照明（点いている）。 */
const LAMP = "light.fake_lamp";

/** api が HA につながり、照明とスイッチの一覧が届くまで待つ。 */
async function sourcesOnceConnected(cookie: string) {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const res = await send("GET", "/api/switches/sources", { cookie });
    expect(res.status).toBe(200);
    const body = switchSourcesResponseSchema.parse(await res.json());
    if (body.status === "connected" && body.sources.length > 0) return body.sources;
    if (Date.now() > deadline) throw new Error("api が HA につながらない");
    await Bun.sleep(20);
  }
}

/** 次に届く、照明とスイッチの合図（ほかの合図は、読み飛ばす）。 */
async function nextSwitchesChanged(next: () => Promise<RealtimeServerMessage>) {
  for (;;) {
    const message = await next();
    if (message.type === "changed" && message.topic === "switches") return message;
  }
}

test("管理者が HA の照明を部屋に置き、ほかの人とタブレットが点ける・消す。変わった事は、ほかの画面へ届く", async () => {
  const admin = await login("admin");
  const room = await createRoom(admin, "リビング");
  const tablet = await pairTablet(admin, room.id, "リビングのタブレット");

  const sources = await sourcesOnceConnected(admin);
  expect(sources).toContainEqual({
    entityId: LAMP,
    name: "照明（作り物）",
    kind: "light",
    available: true,
    switchId: null,
  });

  const placed = await send(
    "POST",
    "/api/switches",
    { cookie: admin },
    { name: "天井の照明", roomId: room.id, entityId: LAMP },
  );
  expect(placed.status).toBe(201);
  const light = switchResponseSchema.parse(await placed.json()).switch;
  expect(light).toMatchObject({ kind: "light", available: true, on: true });

  // 家族が消すと、HA の照明が消え、タブレットの画面に「取り直して」が届く
  const wall = await connect(tablet.headers);
  const member = await login("member");
  const off = await send(
    "POST",
    `/api/switches/${light.id}/state`,
    { cookie: member },
    { on: false },
  );
  expect(off.status).toBe(200);
  expect(switchResponseSchema.parse(await off.json()).switch.on).toBe(false);
  expect(await nextSwitchesChanged(wall.next)).toEqual({ type: "changed", topic: "switches" });

  const listed = await send("GET", "/api/switches", tablet.headers);
  expect(switchListResponseSchema.parse(await listed.json()).switches).toEqual([
    expect.objectContaining({ id: light.id, name: "天井の照明", available: true, on: false }),
  ]);

  // タブレットが点け直す（作り物の HA は、ほかの試験と同じ物なので、初めの様子に戻す）
  const on = await send("POST", `/api/switches/${light.id}/state`, tablet.headers, { on: true });
  expect(on.status).toBe(200);
  expect(switchResponseSchema.parse(await on.json()).switch.on).toBe(true);

  // 置くのは、管理者だけ
  const refused = await send(
    "POST",
    "/api/switches",
    { cookie: member },
    { name: "x", roomId: room.id, entityId: LAMP },
  );
  expect(refused.status).toBe(403);
});
