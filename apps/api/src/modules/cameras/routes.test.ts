import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  type CameraSignal,
  CameraSignalReader,
  cameraListResponseSchema,
  cameraResponseSchema,
  cameraSourcesResponseSchema,
  errorResponseSchema,
  type HomeAssistantStatus,
  type Principal,
} from "@comu/shared";
import {
  adminUser,
  appAs,
  devicePrincipal,
  eventsDuring,
  memberUser,
  resetDb,
} from "../../../test/helpers";
import { db } from "../../platform/db";
import { createCameras } from "./index";
import type { CameraPorts, SourceCamera, SourceDevice, SourceSignal } from "./ports";

/** 手で書いた、HA の代わり（ports）。つながり・カメラ・WebRTC のつなぎを、試験から動かす。 */
function fakeHomeAssistant() {
  const listeners = new Set<() => void>();
  const sessions: Array<{
    entityId: string;
    offer: string;
    send: (signal: SourceSignal) => void;
    closed: boolean;
  }> = [];
  const state = {
    status: "connected" as HomeAssistantStatus,
    cameras: [
      {
        entityId: "camera.living_room",
        name: "Living",
        available: true,
        panTilt: true,
        panTiltHome: true,
      },
      {
        entityId: "camera.entrance",
        name: "Entrance",
        available: true,
        panTilt: false,
        panTiltHome: false,
      },
    ] as SourceCamera[],
    devices: [] as SourceDevice[],
    /** 次の startWebRtc を、この訳で断る */
    refuse: null as string | null,
    /** 次の panTilt を、この訳で断る */
    refusePanTilt: null as string | null,
    /** 頼まれた首振り */
    moves: [] as Array<{ entityId: string; direction: string }>,
  };
  const ports: CameraPorts["homeAssistant"] = {
    get status() {
      return state.status;
    },
    cameras: () => state.cameras,
    devices: () => state.devices,
    async panTilt(entityId, direction) {
      if (state.refusePanTilt !== null) {
        throw Object.assign(new Error("断った"), { code: state.refusePanTilt });
      }
      state.moves.push({ entityId, direction });
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async startWebRtc(entityId, offer, onEvent) {
      if (state.refuse !== null) {
        throw Object.assign(new Error("断った"), { code: state.refuse });
      }
      const session = { entityId, offer, send: onEvent, closed: false };
      sessions.push(session);
      // HA は、answer と候補を、始めた後に送る
      queueMicrotask(() => {
        onEvent({ type: "answer", answer: `answer-for:${offer}` });
        onEvent({
          type: "candidate",
          candidate: { candidate: "candidate:1 1 udp 1 192.168.1.2 8555 typ host", sdpMid: "0" },
        });
      });
      return {
        close: async () => {
          session.closed = true;
        },
      };
    },
  };
  return {
    ports,
    state,
    sessions,
    change: () => {
      for (const listener of listeners) listener();
    },
  };
}

let ha = fakeHomeAssistant();
let cameras = createCameras({ homeAssistant: ha.ports, keepAliveMs: 30 });

beforeEach(async () => {
  await resetDb();
  ha = fakeHomeAssistant();
  cameras = createCameras({ homeAssistant: ha.ports, keepAliveMs: 30, maxSessions: 3 });
});
afterEach(() => cameras.stop());

function routesAs(principal: Principal | null) {
  return appAs(principal, cameras.routes);
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

async function seedRoom(name = "リビング"): Promise<string> {
  return (await db.room.create({ data: { name } })).id;
}

function send(principal: Principal, method: string, path: string, json: unknown) {
  return routesAs(principal).request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(json),
  });
}

async function addCamera(
  roomId: string,
  entityId = "camera.living_room",
  name = "リビングのカメラ",
) {
  const res = await send(adminUser, "POST", "/", { name, roomId, entityId });
  expect(res.status).toBe(201);
  return cameraResponseSchema.parse(await res.json()).camera;
}

/** 映像のつなぎを始め、答えの流れから、合図を `count` 個読む。 */
async function watch(principal: Principal, id: string, count: number) {
  const res = await send(principal, "POST", `/${id}/webrtc`, { offer: "v=0 offer" });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toStartWith("application/x-ndjson");
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const lines = new CameraSignalReader();
  const decoder = new TextDecoder();
  const signals: CameraSignal[] = [];
  /** `until` 個まで読む。流れが終わったら true */
  const more = async (until: number) => {
    while (signals.length < until) {
      const { done, value } = await reader.read();
      if (done) return true;
      signals.push(...lines.push(decoder.decode(value, { stream: true })));
    }
    return false;
  };
  await more(count);
  return { signals, reader, more };
}

test("管理者が、HA にあるカメラを部屋に置く。1 台のカメラは、1 つの部屋にだけ置ける", async () => {
  const living = await seedRoom();
  const kitchen = await seedRoom("キッチン");
  let created: Awaited<ReturnType<typeof addCamera>> | undefined;
  const seen = await eventsDuring(async () => {
    created = await addCamera(living);
  });
  expect(seen).toEqual([{ name: "cameras.changed", payload: {} }]);
  expect(created).toMatchObject({
    name: "リビングのカメラ",
    roomId: living,
    entityId: "camera.living_room",
    available: true,
    panTilt: true,
    panTiltHome: true,
  });

  const twice = await send(adminUser, "POST", "/", {
    name: "台所のカメラ",
    roomId: kitchen,
    entityId: "camera.living_room",
  });
  expect(twice.status).toBe(409);
  expect(await errorCode(twice)).toBe("camera_already_placed");
});

test("置けない時は、訳を返し、何も置かない", async () => {
  const roomId = await seedRoom();
  const body = { name: "カメラ", roomId, entityId: "camera.living_room" };

  const missing = await send(adminUser, "POST", "/", { ...body, entityId: "camera.nothing" });
  expect(missing.status).toBe(422);
  expect(await errorCode(missing)).toBe("camera_not_in_home_assistant");

  const noRoom = await send(adminUser, "POST", "/", {
    ...body,
    roomId: "01900000-0000-7000-8000-0000000000ff",
  });
  expect(await errorCode(noRoom)).toBe("room_not_found");

  const notCamera = await send(adminUser, "POST", "/", { ...body, entityId: "light.kitchen" });
  expect(notCamera.status).toBe(400);
  expect((await send(memberUser, "POST", "/", body)).status).toBe(403);

  for (const status of ["unconfigured", "unreachable", "auth_failed"] as const) {
    ha.state.status = status;
    const offline = await send(adminUser, "POST", "/", body);
    expect(offline.status).toBe(503);
    expect(await errorCode(offline)).toBe("home_assistant_unavailable");
  }
  expect(await db.camera.count()).toBe(0);
});

test("HA のカメラと機器の一覧は、管理者だけが読める。置いてあるカメラには、その id が付き、カメラも照明もスイッチも無い機器は別に出る", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  ha.state.devices = [
    // カメラのある機器は、カメラの行で出るので、機器としては出ない
    {
      id: "dev-living",
      name: "Living Cam",
      manufacturer: "ONVIF",
      model: "IPC",
      cameraEntityIds: ["camera.living_room"],
      switchEntityIds: [],
    },
    {
      id: "dev-sensor",
      name: "Sensor",
      manufacturer: "Signify",
      model: " Hue motion ",
      cameraEntityIds: [],
      switchEntityIds: [],
    },
    {
      id: "dev-thermo",
      name: "Thermo",
      manufacturer: null,
      model: null,
      cameraEntityIds: [],
      switchEntityIds: [],
    },
    // 照明かスイッチのある機器は、置ける物（switches の一覧に出る）なので、置けない機器としては出ない
    {
      id: "dev-lamp",
      name: "Lamp",
      manufacturer: "Signify",
      model: "Hue",
      cameraEntityIds: [],
      switchEntityIds: ["light.lamp"],
    },
    {
      id: "dev-plug",
      name: "Plug",
      manufacturer: null,
      model: null,
      cameraEntityIds: [],
      switchEntityIds: ["switch.plug"],
    },
    // カメラはあるが、HA の状態に出ていない（読み込まれていない）機器は、置けない機器として出る
    {
      id: "dev-gone",
      name: "Gone Cam",
      manufacturer: null,
      model: "X1",
      cameraEntityIds: ["camera.gone"],
      switchEntityIds: [],
    },
  ];
  const res = await routesAs(adminUser).request("/sources");
  expect(res.status).toBe(200);
  expect(cameraSourcesResponseSchema.parse(await res.json())).toEqual({
    status: "connected",
    sources: [
      { entityId: "camera.living_room", name: "Living", available: true, cameraId: added.id },
      { entityId: "camera.entrance", name: "Entrance", available: true, cameraId: null },
    ],
    otherDevices: [
      { id: "dev-sensor", name: "Sensor", detail: "Signify Hue motion" },
      { id: "dev-thermo", name: "Thermo", detail: null },
      { id: "dev-gone", name: "Gone Cam", detail: "X1" },
    ],
  });
  expect((await routesAs(memberUser).request("/sources")).status).toBe(403);
  expect((await routesAs(devicePrincipal()).request("/sources")).status).toBe(403);
});

test("一覧は、ログインした人と端末が読める。映せるか（available）は、HA のつながりとカメラで決まる", async () => {
  const roomId = await seedRoom();
  await addCamera(roomId);
  const list = async (principal: Principal) => {
    const res = await routesAs(principal).request("/");
    expect(res.status).toBe(200);
    return cameraListResponseSchema.parse(await res.json()).cameras;
  };
  expect((await list(memberUser))[0]?.available).toBe(true);
  expect((await list(devicePrincipal()))[0]?.entityId).toBe("camera.living_room");

  ha.state.cameras = [
    {
      entityId: "camera.living_room",
      name: "Living",
      available: false,
      panTilt: true,
      panTiltHome: true,
    },
  ];
  expect((await list(memberUser))[0]).toMatchObject({
    available: false,
    panTilt: true,
    panTiltHome: true,
  });
  ha.state.cameras = [];
  expect((await list(memberUser))[0]).toMatchObject({
    available: false,
    panTilt: false,
    panTiltHome: false,
  });
  ha.state.cameras = [
    {
      entityId: "camera.living_room",
      name: "Living",
      available: true,
      panTilt: true,
      panTiltHome: true,
    },
  ];
  ha.state.status = "unreachable";
  expect((await list(memberUser))[0]).toMatchObject({ available: false, panTilt: false });
  expect((await routesAs(null).request("/")).status).toBe(401);
});

test("HA が変わると、画面に取り直してもらう", async () => {
  const seen = await eventsDuring(async () => {
    ha.change();
    await Bun.sleep(10);
  });
  expect(seen).toEqual([{ name: "cameras.changed", payload: {} }]);
});

test("名前と部屋だけを変える時は、HA に聞かない。カメラを替える時は、HA にあるかを確かめる", async () => {
  const living = await seedRoom();
  const kitchen = await seedRoom("キッチン");
  const added = await addCamera(living);
  await addCamera(kitchen, "camera.entrance", "玄関のカメラ");

  ha.state.status = "unreachable";
  const renamed = await send(adminUser, "PATCH", `/${added.id}`, {
    name: "居間のカメラ",
    roomId: kitchen,
  });
  expect(renamed.status).toBe(200);
  expect(cameraResponseSchema.parse(await renamed.json()).camera).toMatchObject({
    name: "居間のカメラ",
    roomId: kitchen,
  });
  const replace = await send(adminUser, "PATCH", `/${added.id}`, { entityId: "camera.other" });
  expect(await errorCode(replace)).toBe("home_assistant_unavailable");

  ha.state.status = "connected";
  const other = await send(adminUser, "PATCH", `/${added.id}`, { entityId: "camera.other" });
  expect(await errorCode(other)).toBe("camera_not_in_home_assistant");
  const taken = await send(adminUser, "PATCH", `/${added.id}`, { entityId: "camera.entrance" });
  expect(await errorCode(taken)).toBe("camera_already_placed");
  expect((await send(memberUser, "PATCH", `/${added.id}`, { name: "x" })).status).toBe(403);
  expect((await send(adminUser, "PATCH", `/${added.id}`, {})).status).toBe(400);
});

test("消すと、一覧から消える。カメラが残っている部屋は、消せない（外部キー）", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  const deleteRoom = () => db.room.delete({ where: { id: roomId } }).then(() => "deleted");
  await expect(deleteRoom()).rejects.toThrow();
  const seen = await eventsDuring(async () => {
    const res = await routesAs(adminUser).request(`/${added.id}`, { method: "DELETE" });
    expect(res.status).toBe(204);
  });
  expect(seen).toEqual([{ name: "cameras.changed", payload: {} }]);
  const again = await routesAs(adminUser).request(`/${added.id}`, { method: "DELETE" });
  expect(await errorCode(again)).toBe("camera_not_found");
  expect(await deleteRoom()).toBe("deleted");
});

test("映像のつなぎ: 画面の offer を HA へ渡し、answer と候補を流す。画面が閉じると、HA の側も閉じる", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  for (const principal of [memberUser, devicePrincipal()]) {
    const { signals, reader } = await watch(principal, added.id, 2);
    expect(signals).toEqual([
      { type: "answer", answer: "answer-for:v=0 offer" },
      {
        type: "candidate",
        candidate: { candidate: "candidate:1 1 udp 1 192.168.1.2 8555 typ host", sdpMid: "0" },
      },
    ]);
    expect(cameras.openSessions).toBe(1);
    await reader.cancel();
    expect(cameras.openSessions).toBe(0);
  }
  expect(ha.sessions.map((session) => [session.entityId, session.closed])).toEqual([
    ["camera.living_room", true],
    ["camera.living_room", true],
  ]);
});

test("映像のつなぎ: 黙っている間は、空の行を送って、流れを保つ", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  const res = await send(memberUser, "POST", `/${added.id}/webrtc`, { offer: "v=0 offer" });
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const text = new TextDecoder();
  let received = "";
  const until = Date.now() + 1_000;
  while (!received.includes("\n\n") && Date.now() < until) {
    received += text.decode((await reader.read()).value);
  }
  expect(received).toContain("\n\n");
  await reader.cancel();
});

test("映像のつなぎ: 本物の Bun のサーバーが、黙った頼みを切る長さより長く映しても、流れは切られない", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  // 空の行は、既定の間（8 秒に 1 度）。サーバーは、黙った頼みを 2 秒で切る（本当は 10 秒。試験を短くする。
  // Bun は、切るのが 2 秒ほど遅れる）
  cameras.stop();
  cameras = createCameras({ homeAssistant: ha.ports });
  const app = routesAs(memberUser);
  const server = Bun.serve({
    port: 0,
    idleTimeout: 2,
    fetch: (request, bun) => app.fetch(request, bun),
  });
  try {
    const res = await fetch(new URL(`/${added.id}/webrtc`, server.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offer: "v=0 offer" }),
    });
    expect(res.status).toBe(200);
    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    let ended = false;
    void (async () => {
      while (!(await reader.read()).done);
      ended = true;
    })().catch(() => {
      ended = true;
    });
    await Bun.sleep(6_000);
    expect(ended).toBe(false);
    expect(cameras.openSessions).toBe(1);
    await reader.cancel();
  } finally {
    await server.stop(true);
  }
}, 15_000);

test("映像のつなぎ: HA が途中で終えると、訳を送って、流れを終える", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  const { signals, more } = await watch(memberUser, added.id, 2);
  ha.sessions[0]?.send({ type: "error", code: "webrtc_offer_failed", message: "カメラが落ちた" });
  expect(await more(10)).toBe(true);
  expect(signals.at(-1)).toEqual({
    type: "error",
    code: "webrtc_offer_failed",
    message: "カメラが落ちた",
  });
  expect(ha.sessions[0]?.closed).toBe(true);
  expect(cameras.openSessions).toBe(0);
});

test("映像のつなぎ: カメラを替える・消すと、見ている流れは終わる", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  const first = await watch(memberUser, added.id, 2);
  const replaced = await send(adminUser, "PATCH", `/${added.id}`, { entityId: "camera.entrance" });
  expect(replaced.status).toBe(200);
  expect(await first.more(10)).toBe(true);
  expect(first.signals.at(-1)).toMatchObject({ type: "error", code: "camera_changed" });

  const second = await watch(memberUser, added.id, 2);
  expect(ha.sessions.at(-1)?.entityId).toBe("camera.entrance");
  await routesAs(adminUser).request(`/${added.id}`, { method: "DELETE" });
  expect(await second.more(10)).toBe(true);
  expect(second.signals.at(-1)).toMatchObject({ type: "error", code: "camera_changed" });
  expect(ha.sessions.every((session) => session.closed)).toBe(true);
});

test("映像のつなぎ: 始められない時は、訳を返す。開きすぎは断る", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  const missing = await send(memberUser, "POST", "/01900000-0000-7000-8000-0000000000ff/webrtc", {
    offer: "v=0",
  });
  expect(missing.status).toBe(404);
  expect(await errorCode(missing)).toBe("camera_not_found");
  expect((await send(memberUser, "POST", `/${added.id}/webrtc`, { offer: "" })).status).toBe(400);
  expect((await routesAs(null).request(`/${added.id}/webrtc`, { method: "POST" })).status).toBe(
    401,
  );

  for (const [code, status] of [
    ["home_assistant_unavailable", 503],
    ["camera_not_in_home_assistant", 422],
    ["camera_stream_failed", 502],
  ] as const) {
    ha.state.refuse = code;
    const refused = await send(memberUser, "POST", `/${added.id}/webrtc`, { offer: "v=0" });
    expect(refused.status).toBe(status);
    expect(await errorCode(refused)).toBe(code);
  }
  expect(cameras.openSessions).toBe(0);

  ha.state.refuse = null;
  const open = [];
  for (let index = 0; index < 3; index += 1) open.push(await watch(memberUser, added.id, 1));
  const busy = await send(memberUser, "POST", `/${added.id}/webrtc`, { offer: "v=0" });
  expect(busy.status).toBe(503);
  expect(await errorCode(busy)).toBe("camera_busy");
  for (const watching of open) await watching.reader.cancel();
  expect(cameras.openSessions).toBe(0);
});

test("首振り: 見られる人と端末の全部が、1 歩ずつ動かせ、元の向きにも戻せる。HA が断った訳は、そのまま返す", async () => {
  const roomId = await seedRoom();
  const added = await addCamera(roomId);
  for (const principal of [memberUser, devicePrincipal()]) {
    const res = await send(principal, "POST", `/${added.id}/pan-tilt`, { direction: "left" });
    expect(res.status).toBe(204);
  }
  expect((await send(adminUser, "POST", `/${added.id}/pan-tilt`, { direction: "up" })).status).toBe(
    204,
  );
  const home = await send(memberUser, "POST", `/${added.id}/pan-tilt`, { direction: "home" });
  expect(home.status).toBe(204);
  expect(ha.state.moves).toEqual([
    { entityId: "camera.living_room", direction: "left" },
    { entityId: "camera.living_room", direction: "left" },
    { entityId: "camera.living_room", direction: "up" },
    { entityId: "camera.living_room", direction: "home" },
  ]);

  for (const [code, status] of [
    ["home_assistant_unavailable", 503],
    ["camera_not_in_home_assistant", 422],
    ["camera_cannot_pan_tilt", 422],
    ["camera_pan_tilt_failed", 502],
  ] as const) {
    ha.state.refusePanTilt = code;
    const refused = await send(memberUser, "POST", `/${added.id}/pan-tilt`, { direction: "down" });
    expect(refused.status).toBe(status);
    expect(await errorCode(refused)).toBe(code);
  }
  ha.state.refusePanTilt = null;

  const missing = await send(memberUser, "POST", "/01900000-0000-7000-8000-0000000000ff/pan-tilt", {
    direction: "left",
  });
  expect(missing.status).toBe(404);
  expect(await errorCode(missing)).toBe("camera_not_found");
  expect(
    (await send(memberUser, "POST", `/${added.id}/pan-tilt`, { direction: "zoom" })).status,
  ).toBe(400);
  const anonymous = await routesAs(null).request(`/${added.id}/pan-tilt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ direction: "left" }),
  });
  expect(anonymous.status).toBe(401);
  expect(ha.state.moves).toHaveLength(4);
});
