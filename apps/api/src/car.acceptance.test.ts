// 「車が家にあるか」の受け入れ試験。本物のサーバーを立て、app.ts を通して、作り物の HA（試験の準備が起こした物）と、
// 本物の ONNX Runtime（色の平均を出すだけの小さいモデル）まで、
// 「管理者が、カメラを選んで『ある時』『ない時』を覚えさせる。見張りが様子を決め、変わった事が、壁のタブレットへ届く」を確かめる。
// 細かい場合分けは、car・vision・homeassistant の試験にある。
import { afterAll, expect, test } from "bun:test";
import { fakeCameraPicture } from "@comu/fake-home-assistant";
import {
  cameraResponseSchema,
  cameraSourcesResponseSchema,
  carCheckResponseSchema,
  carReferenceResponseSchema,
  carResponseSchema,
  carWatchResponseSchema,
  type RealtimeServerMessage,
} from "@comu/shared";
import { connect, createRoom, login, pairTablet, send, useServer } from "../test/acceptance";
import { testHomeAssistant } from "../test/home-assistant";

useServer();

const GARAGE = "camera.fake_garage";
const ha = testHomeAssistant();
afterAll(() => {
  ha.setCameras([]);
  ha.clearCameraSnapshots();
});

/** 車庫の絵。地面（灰色）の上に、車（赤い四角）があるか、無いか。 */
const WITH_CAR = fakeCameraPicture({
  color: [120, 120, 115],
  box: { x: 0.2, y: 0.3, width: 0.6, height: 0.5, color: [200, 30, 30] },
});
const EMPTY = fakeCameraPicture({ color: [120, 120, 115] });

/** api が HA につながり、カメラが見えるまで待つ。 */
async function cameraSourceOnceConnected(cookie: string) {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const res = await send("GET", "/api/cameras/sources", { cookie });
    expect(res.status).toBe(200);
    const body = cameraSourcesResponseSchema.parse(await res.json());
    const source = body.sources.find((candidate) => candidate.entityId === GARAGE);
    if (body.status === "connected" && source !== undefined) return source;
    if (Date.now() > deadline) throw new Error("api に、HA のカメラが見えない");
    await Bun.sleep(20);
  }
}

/** 次に届く、車の合図（ほかの合図は、読み飛ばす）。見張りは 1 秒ごとなので、少し長く待つ。 */
async function nextCarChanged(next: () => Promise<RealtimeServerMessage>) {
  const deadline = Date.now() + 8_000;
  for (;;) {
    try {
      const message = await next();
      if (message.type === "changed" && message.topic === "car") return message;
    } catch (error) {
      if (Date.now() > deadline) throw error;
    }
  }
}

async function carAs(headers: Record<string, string>) {
  const res = await send("GET", "/api/car", headers);
  expect(res.status).toBe(200);
  return carResponseSchema.parse(await res.json()).car;
}

test("管理者が、カメラを選んで「ある時」「ない時」を覚えさせる。見張りが様子を決め、壁のタブレットへ届く", async () => {
  ha.setCameras([{ entityId: GARAGE, name: "車庫（作り物）" }]);
  const admin = await login("admin");
  const room = await createRoom(admin, "車庫");
  const tablet = await pairTablet(admin, room.id, "玄関のタブレット");
  await cameraSourceOnceConnected(admin);

  // 初めは、使えるが、見張っていない
  expect(await carAs(tablet.headers)).toEqual({
    enabled: true,
    watching: false,
    state: "unknown",
    since: null,
    checkedAt: null,
  });

  const placed = await send(
    "POST",
    "/api/cameras",
    { cookie: admin },
    { name: "車庫のカメラ", roomId: room.id, entityId: GARAGE },
  );
  expect(placed.status).toBe(201);
  const camera = cameraResponseSchema.parse(await placed.json()).camera;

  // 家族は、変えられない
  const member = await login("member");
  const denied = await send(
    "PUT",
    "/api/car/watch",
    { cookie: member },
    { cameraId: camera.id, region: null },
  );
  expect(denied.status).toBe(403);

  const region = { x: 0.1, y: 0.2, width: 0.8, height: 0.7 };
  const chosen = await send(
    "PUT",
    "/api/car/watch",
    { cookie: admin },
    { cameraId: camera.id, region },
  );
  expect(chosen.status).toBe(200);
  expect(carWatchResponseSchema.parse(await chosen.json()).watch).toMatchObject({
    cameraId: camera.id,
    region,
    references: [],
    modelName: "testdata/tiny-cls.onnx",
  });

  // 範囲を決める画面が見る、いまの 1 枚
  ha.setCameraSnapshot(GARAGE, WITH_CAR);
  const snapshot = await send("GET", "/api/car/snapshot", { cookie: admin });
  expect(snapshot.status).toBe(200);
  expect(snapshot.headers.get("content-type")).toBe("image/png");
  expect(new Uint8Array(await snapshot.arrayBuffer())).toEqual(WITH_CAR);

  // 「ある時」と「ない時」を覚えさせる
  const learn = async (label: "home" | "away") => {
    const res = await send("POST", "/api/car/references", { cookie: admin }, { label });
    expect(res.status).toBe(201);
    return carReferenceResponseSchema.parse(await res.json()).reference;
  };
  const home = await learn("home");
  ha.setCameraSnapshot(GARAGE, EMPTY);
  await learn("away");

  // 見本の小さな絵は、JPEG
  const thumbnail = await send("GET", `/api/car/references/${home.id}/picture`, { cookie: admin });
  expect(thumbnail.status).toBe(200);
  expect(thumbnail.headers.get("content-type")).toBe("image/jpeg");
  expect([...new Uint8Array(await thumbnail.arrayBuffer()).slice(0, 3)]).toEqual([
    0xff, 0xd8, 0xff,
  ]);

  // 壁のタブレットが見ている間に、車が帰ってくる。見張りが 2 回続けて「ある」と決めると、合図が届く
  const wall = await connect(tablet.headers);
  ha.setCameraSnapshot(GARAGE, WITH_CAR);
  expect(await nextCarChanged(wall.next)).toEqual({ type: "changed", topic: "car" });
  const arrived = await carAs(tablet.headers);
  expect(arrived).toMatchObject({ enabled: true, watching: true, state: "home" });
  expect(arrived.since).not.toBeNull();

  // 管理者が、いま確かめる。その 1 枚の答えと、見本との近さが返る
  const checked = await send("POST", "/api/car/check", { cookie: admin });
  expect(checked.status).toBe(200);
  const { check } = carCheckResponseSchema.parse(await checked.json());
  expect(check.state).toBe("home");
  expect(check.homeScore ?? 0).toBeGreaterThan(check.awayScore ?? 1);

  // 出かけると、「ない」に変わる
  ha.setCameraSnapshot(GARAGE, EMPTY);
  expect(await nextCarChanged(wall.next)).toEqual({ type: "changed", topic: "car" });
  expect(await carAs({ cookie: member })).toMatchObject({ watching: true, state: "away" });

  // カメラを部屋から外すと、見張りをやめる
  const removed = await send("DELETE", `/api/cameras/${camera.id}`, { cookie: admin });
  expect(removed.status).toBe(204);
  expect(await carAs(tablet.headers)).toMatchObject({ watching: false, state: "unknown" });
  const watch = await send("GET", "/api/car/watch", { cookie: admin });
  expect(carWatchResponseSchema.parse(await watch.json()).watch).toMatchObject({
    cameraId: null,
    references: [],
    lastCheck: null,
  });
}, 30_000);
