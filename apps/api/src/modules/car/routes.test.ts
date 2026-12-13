import { afterEach, beforeEach, expect, type Mock, spyOn, test } from "bun:test";
import {
  CAR_REFERENCE_LIMIT,
  type CarLabel,
  type CarRegion,
  carCheckResponseSchema,
  carReferenceResponseSchema,
  carResponseSchema,
  carWatchResponseSchema,
  errorResponseSchema,
  type Principal,
} from "@comu/shared";
import {
  adminUser,
  appAs,
  devicePrincipal,
  eventsDuring,
  memberUser,
  resetDb,
  resetRedis,
} from "../../../test/helpers";
import { db } from "../../platform/db";
import { createCar } from "./index";
import type { CarCamera, CarPorts } from "./ports";

const MODEL = "testdata/fake.onnx";
const JPEG = [0xff, 0xd8, 0xff];

/** 作り物の「カメラの 1 枚」。4 つ目のバイトが、絵の中身（角度。度）。 */
function picture(degrees: number): Uint8Array {
  return new Uint8Array([...JPEG, degrees]);
}
/** 車がある時の絵・ない時の絵（特徴は、20 度離れている）。 */
const HOME = picture(0);
const AWAY = picture(20);

/** 手で書いた ports。絵の特徴は、絵の 4 つ目のバイト（角度）の向きの、長さ 1 のベクトル。 */
function fakePorts() {
  const state = {
    enabled: true,
    modelName: MODEL as string | null,
    cameras: [] as CarCamera[],
    /** いまのカメラの絵 */
    picture: HOME,
    /** 次からの cameraSnapshot・embed を、この訳で断る */
    refuseSnapshot: null as string | null,
    refuseEmbed: null as string | null,
    snapshots: [] as string[],
    embeds: [] as (CarRegion | null)[],
  };
  const refuse = (code: string) => Object.assign(new Error("断った"), { code });
  const ports: CarPorts = {
    vision: {
      get enabled() {
        return state.enabled;
      },
      get modelName() {
        return state.modelName;
      },
      async embed(image, region) {
        if (state.refuseEmbed !== null) throw refuse(state.refuseEmbed);
        state.embeds.push(region ?? null);
        const radians = ((image[3] ?? 0) * Math.PI) / 180;
        return new Float32Array([Math.cos(radians), Math.sin(radians)]);
      },
      async thumbnail(image) {
        return new Uint8Array([...JPEG, 0xee, image[3] ?? 0]);
      },
    },
    cameras: { list: async () => state.cameras },
    homeAssistant: {
      async cameraSnapshot(entityId) {
        state.snapshots.push(entityId);
        if (state.refuseSnapshot !== null) throw refuse(state.refuseSnapshot);
        return state.picture;
      },
    },
  };
  return { ports, state };
}

let fake = fakePorts();
let car = createCar(fake.ports);
let logs: Mock<(...args: unknown[]) => void>[] = [];

beforeEach(async () => {
  await resetDb();
  await resetRedis();
  fake = fakePorts();
  car = createCar(fake.ports);
  logs = [spyOn(console, "warn").mockImplementation(() => {})];
});
afterEach(async () => {
  await car.stop();
  for (const log of logs) log.mockRestore();
});

function send(principal: Principal | null, method: string, path: string, json?: unknown) {
  return appAs(principal, car.routes).request(path, {
    method,
    ...(json === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) }),
  });
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

/** 部屋とカメラを置く（car_watch の外部キーのため、本物の行を作る）。ports の一覧にも足す。 */
async function seedCamera(name = "車庫のカメラ", entityId = "camera.garage"): Promise<CarCamera> {
  const room = (await db.room.findFirst()) ?? (await db.room.create({ data: { name: "車庫" } }));
  const row = await db.camera.create({ data: { name, roomId: room.id, entityId } });
  const camera = { id: row.id, name, entityId, available: true };
  fake.state.cameras.push(camera);
  return camera;
}

async function getCar(principal: Principal = memberUser) {
  const res = await send(principal, "GET", "/");
  expect(res.status).toBe(200);
  return carResponseSchema.parse(await res.json()).car;
}

async function getWatch() {
  const res = await send(adminUser, "GET", "/watch");
  expect(res.status).toBe(200);
  return carWatchResponseSchema.parse(await res.json()).watch;
}

async function choose(cameraId: string | null, region: CarRegion | null = null) {
  const res = await send(adminUser, "PUT", "/watch", { cameraId, region });
  expect(res.status).toBe(200);
  return carWatchResponseSchema.parse(await res.json()).watch;
}

/** いまの絵を `shown` にして、見本として覚える。 */
async function learn(label: CarLabel, shown: Uint8Array) {
  fake.state.picture = shown;
  const res = await send(adminUser, "POST", "/references", { label });
  expect(res.status).toBe(201);
  return carReferenceResponseSchema.parse(await res.json()).reference;
}

/** カメラを選び、「ある時」「ない時」の見本を 1 枚ずつ覚える。 */
async function watching() {
  const camera = await seedCamera();
  await choose(camera.id);
  const home = await learn("home", HOME);
  const away = await learn("away", AWAY);
  return { camera, home, away };
}

async function check() {
  const res = await send(adminUser, "POST", "/check");
  expect(res.status).toBe(200);
  return carCheckResponseSchema.parse(await res.json()).check;
}

test("誰でも（端末も）様子を見られる。変えるのは管理者だけ。初めは、見張っていない", async () => {
  expect((await send(null, "GET", "/")).status).toBe(401);
  const initial = {
    enabled: true,
    watching: false,
    state: "unknown",
    since: null,
    checkedAt: null,
  } as const;
  expect(await getCar(memberUser)).toEqual(initial);
  expect(await getCar(devicePrincipal())).toEqual(initial);

  for (const principal of [memberUser, devicePrincipal()]) {
    expect((await send(principal, "GET", "/watch")).status).toBe(403);
    expect((await send(principal, "PUT", "/watch", { cameraId: null, region: null })).status).toBe(
      403,
    );
    expect((await send(principal, "GET", "/snapshot")).status).toBe(403);
    expect((await send(principal, "POST", "/references", { label: "home" })).status).toBe(403);
    expect((await send(principal, "POST", "/check")).status).toBe(403);
  }
  expect(await getWatch()).toEqual({
    cameraId: null,
    region: null,
    references: [],
    lastCheck: null,
    modelName: MODEL,
  });
});

test("絵のモデルが無ければ、使えないと答え、覚えるのも確かめるのも断る", async () => {
  fake.state.enabled = false;
  fake.state.modelName = null;
  const camera = await seedCamera();
  await choose(camera.id);
  expect(await getCar()).toMatchObject({ enabled: false, watching: false, state: "unknown" });
  expect((await getWatch()).modelName).toBeNull();

  const learnRes = await send(adminUser, "POST", "/references", { label: "home" });
  expect(learnRes.status).toBe(503);
  expect(await errorCode(learnRes)).toBe("vision_unavailable");
  const checkRes = await send(adminUser, "POST", "/check");
  expect(checkRes.status).toBe(503);
  expect(await errorCode(checkRes)).toBe("vision_unavailable");
  // 見張りの 1 回も、カメラに触らない
  await car.tick();
  expect(fake.state.snapshots).toEqual([]);
});

test("見るカメラと範囲を決める。無いカメラは断る。変えると、見本が消えて、知らせが出る", async () => {
  const garage = await seedCamera();
  const gate = await seedCamera("門のカメラ", "camera.gate");

  const missing = await send(adminUser, "PUT", "/watch", {
    cameraId: "01900000-0000-7000-8000-00000000cafe",
    region: null,
  });
  expect(missing.status).toBe(422);
  expect(await errorCode(missing)).toBe("car_camera_not_found");
  const outside = await send(adminUser, "PUT", "/watch", {
    cameraId: garage.id,
    region: { x: 0.8, y: 0, width: 0.5, height: 1 },
  });
  expect(outside.status).toBe(400);

  const region = { x: 0.25, y: 0.5, width: 0.5, height: 0.5 };
  const first = await eventsDuring(async () => {
    expect(await choose(garage.id, region)).toMatchObject({ cameraId: garage.id, region });
  });
  expect(first).toEqual([{ name: "car.changed", payload: {} }]);
  await learn("home", HOME);
  await learn("away", AWAY);
  // 覚える時は、決めた範囲だけを見る
  expect(fake.state.embeds).toEqual([region, region]);
  expect((await getWatch()).references).toHaveLength(2);

  // 同じ物を送っても、何も変わらない（見本も残る）
  const same = await eventsDuring(async () => {
    expect((await choose(garage.id, region)).references).toHaveLength(2);
  });
  expect(same).toEqual([]);

  // 範囲を変えると、見本が消える
  expect((await choose(garage.id, null)).references).toEqual([]);
  expect(await getCar()).toMatchObject({ watching: false, state: "unknown" });
  await learn("home", HOME);
  // カメラを変えても、消える
  expect(await choose(gate.id)).toMatchObject({ cameraId: gate.id, references: [] });
  // 選ぶのをやめる
  expect(await choose(null)).toMatchObject({ cameraId: null, references: [] });
});

test("いまの絵を見本として覚える。小さな絵を返せる。「ある時」「ない時」がそろうと、見張り始める", async () => {
  const camera = await seedCamera();
  const notChosen = await send(adminUser, "POST", "/references", { label: "home" });
  expect(notChosen.status).toBe(409);
  expect(await errorCode(notChosen)).toBe("car_camera_not_chosen");

  await choose(camera.id);
  const emitted = await eventsDuring(async () => {
    const home = await learn("home", HOME);
    expect(home.label).toBe("home");
    expect(await getCar()).toMatchObject({ enabled: true, watching: false });
    const away = await learn("away", AWAY);
    expect((await getWatch()).references).toEqual([home, away]);

    const shown = await send(adminUser, "GET", `/references/${away.id}/picture`);
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/jpeg");
    expect([...new Uint8Array(await shown.arrayBuffer())]).toEqual([...JPEG, 0xee, 20]);
    expect((await send(memberUser, "GET", `/references/${away.id}/picture`)).status).toBe(403);
  });
  expect(emitted.map((event) => event.name)).toEqual(["car.changed", "car.changed"]);
  expect(fake.state.snapshots).toEqual(["camera.garage", "camera.garage"]);
  expect(await getCar()).toMatchObject({ watching: true, state: "unknown", since: null });

  const bad = await send(adminUser, "POST", "/references", { label: "maybe" });
  expect(bad.status).toBe(400);
});

test("見本は、1 つの種類に決めた数まで", async () => {
  const camera = await seedCamera();
  await choose(camera.id);
  await db.carReference.createMany({
    data: Array.from({ length: CAR_REFERENCE_LIMIT }, () => ({
      label: "home",
      embedding: [1, 0],
      modelName: MODEL,
      thumbnail: new Uint8Array(JPEG),
    })),
  });
  const full = await send(adminUser, "POST", "/references", { label: "home" });
  expect(full.status).toBe(409);
  expect(await errorCode(full)).toBe("car_reference_limit");
  // もう片方の種類は、まだ覚えられる
  await learn("away", AWAY);
});

test("カメラの絵を取れない時は、訳を付けて断る（覚えない）", async () => {
  const camera = await seedCamera();
  await choose(camera.id);

  type Trouble = {
    available?: boolean;
    refuseSnapshot?: string;
    refuseEmbed?: string;
    status: number;
    code: string;
  };
  const cases: Trouble[] = [
    { available: false, status: 503, code: "car_camera_unavailable" },
    { refuseSnapshot: "home_assistant_unavailable", status: 503, code: "car_camera_unavailable" },
    { refuseSnapshot: "camera_snapshot_failed", status: 502, code: "car_camera_unavailable" },
    { refuseEmbed: "vision_image_unreadable", status: 502, code: "car_camera_unavailable" },
    { refuseEmbed: "vision_unavailable", status: 503, code: "vision_unavailable" },
  ];
  for (const trouble of cases) {
    const { status, code } = trouble;
    camera.available = trouble.available ?? true;
    fake.state.refuseSnapshot = trouble.refuseSnapshot ?? null;
    fake.state.refuseEmbed = trouble.refuseEmbed ?? null;
    for (const path of ["/references", "/check"]) {
      const res = await send(adminUser, "POST", path, { label: "home" });
      expect(res.status).toBe(status);
      expect(await errorCode(res)).toBe(code);
    }
  }
  expect(await db.carReference.count()).toBe(0);
});

test("確かめると、近い方の見本の種類になる。様子は、同じ答えが 2 回続いてから変わり、知らせが出る", async () => {
  await watching();
  fake.state.picture = picture(3);

  const emitted = await eventsDuring(async () => {
    const first = await check();
    expect(first.state).toBe("home");
    expect(first.homeScore).toBeCloseTo(Math.cos((3 * Math.PI) / 180), 5);
    expect(first.awayScore).toBeCloseTo(Math.cos((17 * Math.PI) / 180), 5);
    // 1 回目では、まだ変わらない
    expect(await getCar()).toMatchObject({ state: "unknown", since: null, checkedAt: first.at });
    expect((await getWatch()).lastCheck).toEqual(first);

    const second = await check();
    const car = await getCar();
    expect(car).toMatchObject({ watching: true, state: "home", checkedAt: second.at });
    expect(car.since).toBe(second.at);
  });
  expect(emitted).toEqual([{ name: "car.changed", payload: {} }]);

  // 出かけた。見張りの 1 回目では変わらず、2 回目で変わる
  fake.state.picture = picture(19);
  const since = (await getCar()).since;
  await car.tick();
  expect(await getCar()).toMatchObject({ state: "home", since });
  const left = await eventsDuring(() => car.tick());
  expect(left).toEqual([{ name: "car.changed", payload: {} }]);
  expect(await getCar()).toMatchObject({ state: "away" });

  // どの見本にも似ていない絵（カメラが動いた）は、分からない
  fake.state.picture = picture(120);
  expect((await check()).state).toBe("unknown");
  await car.tick();
  expect(await getCar()).toMatchObject({ watching: true, state: "unknown", since: null });
});

test("見張りで、絵を取れないのが 3 回続いたら、分からないにする", async () => {
  await watching();
  fake.state.picture = HOME;
  await car.tick();
  await car.tick();
  expect(await getCar()).toMatchObject({ state: "home" });

  fake.state.refuseSnapshot = "camera_snapshot_failed";
  await car.tick();
  await car.tick();
  expect(await getCar()).toMatchObject({ state: "home" });
  const emitted = await eventsDuring(() => car.tick());
  expect(emitted).toEqual([{ name: "car.changed", payload: {} }]);
  expect(await getCar()).toMatchObject({ state: "unknown", since: null });

  // 取れるようになったら、また 2 回で決まる
  fake.state.refuseSnapshot = null;
  await car.tick();
  await car.tick();
  expect(await getCar()).toMatchObject({ state: "home" });
});

test("見張っていない間（見本が足りない）は、カメラに触らない", async () => {
  const camera = await seedCamera();
  await choose(camera.id);
  await learn("home", HOME);
  fake.state.snapshots.length = 0;
  await car.tick();
  expect(fake.state.snapshots).toEqual([]);
});

test("時が来た時に確かめるのは、鍵を取れた 1 台だけ", async () => {
  await watching();
  fake.state.snapshots.length = 0;
  const other = createCar(fake.ports);
  await Promise.all([car.runScheduled(), other.runScheduled(), car.runScheduled()]);
  expect(fake.state.snapshots).toHaveLength(1);
});

test("見本を消せる。片方の種類が無くなると、見張りをやめて、様子を初めに戻す", async () => {
  const { home, away } = await watching();
  fake.state.picture = HOME;
  await car.tick();
  await car.tick();
  expect(await getCar()).toMatchObject({ watching: true, state: "home" });

  expect((await send(memberUser, "DELETE", `/references/${away.id}`)).status).toBe(403);
  const emitted = await eventsDuring(async () => {
    expect((await send(adminUser, "DELETE", `/references/${away.id}`)).status).toBe(204);
  });
  expect(emitted).toEqual([{ name: "car.changed", payload: {} }]);
  expect(await getCar()).toMatchObject({ watching: false, state: "unknown", since: null });
  expect((await getWatch()).references).toEqual([home]);
  expect((await getWatch()).lastCheck).toBeNull();

  const again = await send(adminUser, "DELETE", `/references/${away.id}`);
  expect(again.status).toBe(404);
  expect(await errorCode(again)).toBe("car_reference_not_found");
  expect((await send(adminUser, "GET", `/references/${away.id}/picture`)).status).toBe(404);

  // 覚え直すと、前の様子は残っていない（また 2 回で決まる）
  await learn("away", AWAY);
  expect(await getCar()).toMatchObject({ watching: true, state: "unknown" });
});

test("カメラが消されたら、見本と様子を片付ける", async () => {
  const { camera } = await watching();
  fake.state.picture = HOME;
  await car.tick();
  await car.tick();
  expect(await getCar()).toMatchObject({ state: "home" });

  // cameras がカメラを消すと、外部キーが car_watch の cameraId を null にする
  await db.camera.delete({ where: { id: camera.id } });
  fake.state.cameras.length = 0;
  expect(await getCar()).toMatchObject({ watching: false, state: "unknown" });
  const emitted = await eventsDuring(() => car.tick());
  expect(emitted).toEqual([{ name: "car.changed", payload: {} }]);
  expect(await db.carReference.count()).toBe(0);
  expect(await getWatch()).toMatchObject({ cameraId: null, references: [], lastCheck: null });
});

test("モデルを替えたら、前のモデルで取った見本は使わず、片付ける", async () => {
  await watching();
  fake.state.modelName = "other/model.onnx";
  // 片付ける前でも、前のモデルの見本は数えない
  expect(await getCar()).toMatchObject({ enabled: true, watching: false, state: "unknown" });
  expect(await getWatch()).toMatchObject({ references: [], modelName: "other/model.onnx" });
  expect(await db.carReference.count()).toBe(0);
});

test("カメラの、いまの 1 枚を返す（覚えさせない）。カメラを言えば、そのカメラ", async () => {
  const garage = await seedCamera();
  const gate = await seedCamera("門のカメラ", "camera.gate");

  const notChosen = await send(adminUser, "GET", "/snapshot");
  expect(notChosen.status).toBe(409);
  expect(await errorCode(notChosen)).toBe("car_camera_not_chosen");

  fake.state.picture = picture(7);
  const other = await send(adminUser, "GET", `/snapshot?cameraId=${gate.id}`);
  expect(other.status).toBe(200);
  expect(other.headers.get("content-type")).toBe("image/jpeg");
  expect(other.headers.get("cache-control")).toBe("no-store");
  expect([...new Uint8Array(await other.arrayBuffer())]).toEqual([...JPEG, 7]);

  await choose(garage.id);
  expect((await send(adminUser, "GET", "/snapshot")).status).toBe(200);
  expect(fake.state.snapshots).toEqual(["camera.gate", "camera.garage"]);

  const missing = await send(
    adminUser,
    "GET",
    "/snapshot?cameraId=01900000-0000-7000-8000-00000000cafe",
  );
  expect(missing.status).toBe(422);
  expect(await errorCode(missing)).toBe("car_camera_not_found");

  // 絵でない物は、渡さない
  fake.state.picture = new TextEncoder().encode("<html>");
  const notPicture = await send(adminUser, "GET", "/snapshot");
  expect(notPicture.status).toBe(502);
  expect(await errorCode(notPicture)).toBe("car_camera_unavailable");
});
