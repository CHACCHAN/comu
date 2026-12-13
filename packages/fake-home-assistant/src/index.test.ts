// 作り物の HA が、本物の HA の WebSocket の API のように振る舞うか、公式のライブラリをつないで確かめる。
import { afterEach, expect, test } from "bun:test";
import {
  type Connection,
  callService,
  createConnection,
  createLongLivedTokenAuth,
  ERR_INVALID_AUTH,
  getConfig,
  type HassEntities,
  subscribeEntities,
} from "home-assistant-js-websocket";
import {
  CANNED_ANSWER,
  CANNED_CANDIDATE,
  DEFAULT_SWITCHES,
  FAKE_HA_VERSION,
  FAKE_PROFILE_TOKEN,
  type FakeDevice,
  type FakeFeed,
  type FakeHomeAssistant,
  type FakeHomeAssistantOptions,
  type FakeSwitchEntity,
  type FakeWeatherEntity,
  fakeCameraPicture,
  startFakeHomeAssistant,
} from "./index";

const TOKEN = "fake-ha-test-token";
const LIVING = { entityId: "camera.living_room", name: "居間のカメラ" };
const GATE = { entityId: "camera.gate", name: "門のカメラ" };

const opened: { ha: FakeHomeAssistant; connections: Connection[] }[] = [];

afterEach(async () => {
  for (const { ha, connections } of opened.splice(0)) {
    for (const conn of connections) conn.close();
    await ha.stop();
  }
});

async function start(options: Partial<FakeHomeAssistantOptions> = {}) {
  const ha = await startFakeHomeAssistant({ token: TOKEN, cameras: [LIVING, GATE], ...options });
  const entry = { ha, connections: [] as Connection[] };
  opened.push(entry);
  const connect = async (token = TOKEN) => {
    const conn = await createConnection({
      auth: createLongLivedTokenAuth(ha.url, token),
      setupRetry: 0,
    });
    entry.connections.push(conn);
    return conn;
  };
  return { ha, connect };
}

async function until(check: () => boolean, what: string, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`待っても ${what} にならない`);
    await Bun.sleep(5);
  }
}

/** エンティティを購読し、届いた最新の状態を見られるようにする。 */
function watchEntities(conn: Connection) {
  let latest: HassEntities | undefined;
  subscribeEntities(conn, (entities) => {
    latest = entities;
  });
  return () => latest;
}

/** HA の知らせ（subscribe_events）を購読し、届いた物を集める。 */
async function watchEvents(conn: Connection, eventType?: string) {
  const events: Record<string, unknown>[] = [];
  const unsubscribe = await conn.subscribeEvents<Record<string, unknown>>(
    (event) => events.push(event),
    eventType,
  );
  return { events, unsubscribe };
}

/** WebRTC のつなぎを始め、届いた物を集める。 */
async function startOffer(conn: Connection, entityId: string, offer = "v=0\r\n") {
  const events: Record<string, unknown>[] = [];
  const unsubscribe = await conn.subscribeMessage<Record<string, unknown>>(
    (event) => events.push(event),
    { type: "camera/webrtc/offer", entity_id: entityId, offer },
    { resubscribe: false },
  );
  return { events, unsubscribe };
}

// --- 認証 ---

test("正しいトークンなら通り、HA の版を名乗る。間違ったトークンは断る", async () => {
  const { ha, connect } = await start();
  const conn = await connect();
  expect(conn.haVersion).toBe(FAKE_HA_VERSION);
  await until(() => ha.connections === 1, "つながりが 1 つ");
  expect(await conn.ping()).toBeUndefined();

  await expect(connect("wrong-token")).rejects.toBe(ERR_INVALID_AUTH);
  await Bun.sleep(20);
  expect(ha.connections).toBe(1);
});

test("知らない命令には unknown_command で断る", async () => {
  const { connect } = await start();
  const conn = await connect();
  await expect(conn.sendMessagePromise({ type: "get_states_of_mind" })).rejects.toMatchObject({
    code: "unknown_command",
  });
});

// --- エンティティ ---

test("エンティティを購読すると、全部が届き、後は違いだけが届く", async () => {
  const { ha, connect } = await start();
  const entities = watchEntities(await connect());
  await until(() => entities() !== undefined, "初めの一覧が届く");

  const first = entities() ?? {};
  expect(Object.keys(first).sort()).toEqual([
    "camera.gate",
    "camera.living_room",
    "light.fake_lamp",
    "sensor.fake_temperature",
  ]);
  const living = first["camera.living_room"];
  expect(living?.state).toBe("idle");
  // 本物の HA と同じく、属性にトークンが入っている（comu の api が、外へ出さないことを確かめるため）
  expect(living?.attributes).toMatchObject({
    friendly_name: "居間のカメラ",
    supported_features: 2,
    frontend_stream_type: "web_rtc",
    access_token: expect.any(String),
    entity_picture: expect.stringContaining("/api/camera_proxy/camera.living_room?token="),
  });

  ha.setState("camera.living_room", "streaming");
  await until(() => entities()?.["camera.living_room"]?.state === "streaming", "streaming");

  const token = entities()?.["camera.gate"]?.attributes.access_token;
  ha.rotateAccessTokens();
  await until(
    () => entities()?.["camera.gate"]?.attributes.access_token !== token,
    "トークンが新しくなる",
  );
  expect(entities()?.["camera.gate"]?.attributes.friendly_name).toBe("門のカメラ");

  ha.setCameras([
    { ...LIVING, name: "リビング" },
    { entityId: "camera.garden", name: "庭のカメラ", webrtc: false },
  ]);
  await until(() => entities()?.["camera.garden"] !== undefined, "庭のカメラが増える");
  const after = entities() ?? {};
  expect(after["camera.gate"]).toBeUndefined();
  expect(after["camera.living_room"]?.attributes.friendly_name).toBe("リビング");
  // 名前を変えただけなら、状態は前のまま
  expect(after["camera.living_room"]?.state).toBe("idle");
  expect(after["camera.garden"]?.attributes.frontend_stream_type).toBe("hls");
});

test("カメラの、できること・WebRTC の設定を答える", async () => {
  const { connect } = await start({ cameras: [LIVING, { ...GATE, webrtc: false }] });
  const conn = await connect();
  expect(
    await conn.sendMessagePromise({ type: "camera/capabilities", entity_id: "camera.living_room" }),
  ).toEqual({ frontend_stream_types: ["web_rtc"], two_way_audio: false });
  expect(
    await conn.sendMessagePromise({ type: "camera/capabilities", entity_id: "camera.gate" }),
  ).toEqual({ frontend_stream_types: ["hls"], two_way_audio: false });
  expect(
    await conn.sendMessagePromise({
      type: "camera/webrtc/get_client_config",
      entity_id: "camera.living_room",
    }),
  ).toMatchObject({ configuration: { iceServers: [] } });
});

// --- 登録簿 ---

const CAMERA_DEVICE: FakeDevice = {
  id: "dev-living",
  name: "Living Cam",
  nameByUser: "居間",
  manufacturer: "Acme",
  model: "C-1",
  entityIds: ["camera.living_room", "sensor.living_motion"],
  disabledEntityIds: ["camera.living_sub"],
};

test("登録簿: 機器が無ければ、機器は空。エンティティは、カメラといつもあるエンティティだけ（機器無し）", async () => {
  const { connect } = await start();
  const conn = await connect();
  expect(await conn.sendMessagePromise({ type: "config/device_registry/list" })).toEqual([]);
  const entities = await conn.sendMessagePromise<Record<string, unknown>[]>({
    type: "config/entity_registry/list",
  });
  expect(entities.map((entity) => [entity.entity_id, entity.device_id]).sort()).toEqual([
    ["camera.gate", null],
    ["camera.living_room", null],
    ["light.fake_lamp", null],
    ["sensor.fake_temperature", null],
  ]);
  for (const entity of entities) {
    expect(entity).toMatchObject({
      id: expect.any(String),
      disabled_by: null,
      hidden_by: null,
      platform: "fake",
      name: null,
      original_name: null,
    });
  }
});

test("登録簿: 機器とエンティティを、本物の HA の形で答える", async () => {
  const { connect } = await start({
    devices: [
      CAMERA_DEVICE,
      { id: "dev-sun", name: "Sun", entryType: "service", entityIds: ["sensor.sun"] },
      { id: "dev-old", name: "Old", disabled: true, entityIds: ["camera.old"] },
    ],
  });
  const conn = await connect();
  const devices = await conn.sendMessagePromise<Record<string, unknown>[]>({
    type: "config/device_registry/list",
  });
  expect(devices).toHaveLength(3);
  expect(devices[0]).toMatchObject({
    id: "dev-living",
    name: "Living Cam",
    name_by_user: "居間",
    manufacturer: "Acme",
    model: "C-1",
    entry_type: null,
    disabled_by: null,
    area_id: null,
    config_entries: [],
    identifiers: [],
    connections: [],
    via_device_id: null,
  });
  expect(devices[1]).toMatchObject({
    id: "dev-sun",
    name_by_user: null,
    manufacturer: null,
    model: null,
    entry_type: "service",
    disabled_by: null,
  });
  expect(devices[2]).toMatchObject({ id: "dev-old", entry_type: null, disabled_by: "user" });

  const entities = await conn.sendMessagePromise<Record<string, unknown>[]>({
    type: "config/entity_registry/list",
  });
  const byId = Object.fromEntries(
    entities.map((entity) => [entity.entity_id, [entity.device_id, entity.disabled_by]]),
  );
  expect(byId).toEqual({
    "camera.living_room": ["dev-living", null],
    "sensor.living_motion": ["dev-living", null],
    "camera.living_sub": ["dev-living", "user"],
    "sensor.sun": ["dev-sun", null],
    // 止めてある機器のエンティティも、止めてある
    "camera.old": ["dev-old", "device"],
    // 機器に入っていない物は、機器無し
    "camera.gate": [null, null],
    "light.fake_lamp": [null, null],
    "sensor.fake_temperature": [null, null],
  });
});

test("登録簿: denyRegistry なら、どちらの登録簿も unauthorized で断る（ほかの命令は答える）", async () => {
  const { connect } = await start({ devices: [CAMERA_DEVICE], denyRegistry: true });
  const conn = await connect();
  for (const type of ["config/device_registry/list", "config/entity_registry/list"]) {
    await expect(conn.sendMessagePromise({ type })).rejects.toEqual({
      code: "unauthorized",
      message: "Unauthorized",
    });
  }
  const entities = watchEntities(conn);
  await until(() => entities() !== undefined, "エンティティは届く");
});

test("登録簿: setDevices で、購読している相手へ、変わった 1 つごとに知らせる", async () => {
  const { ha, connect } = await start({ devices: [CAMERA_DEVICE] });
  const conn = await connect();
  const deviceEvents = await watchEvents(conn, "device_registry_updated");
  const entityEvents = await watchEvents(conn, "entity_registry_updated");
  const allEvents = await watchEvents(conn);
  const other = await watchEvents(conn, "state_changed");

  ha.setDevices([
    { ...CAMERA_DEVICE, nameByUser: "リビング", entityIds: ["camera.living_room"] },
    { id: "dev-gate", name: "Gate", entityIds: ["camera.gate"] },
  ]);
  await until(() => entityEvents.events.length === 2, "エンティティの知らせが届く");
  await until(() => deviceEvents.events.length === 2, "機器の知らせが届く");

  expect(deviceEvents.events[0]).toEqual({
    event_type: "device_registry_updated",
    data: { action: "update", device_id: "dev-living", changes: { name_by_user: "居間" } },
    origin: "LOCAL",
    time_fired: expect.any(String),
    context: { id: expect.any(String), parent_id: null, user_id: null },
  });
  expect(deviceEvents.events[1]).toMatchObject({
    data: { action: "create", device_id: "dev-gate" },
  });
  expect(entityEvents.events.map((event) => event.data)).toEqual([
    // 機器無しだったカメラが、機器に入った
    { action: "update", entity_id: "camera.gate", changes: { device_id: null } },
    { action: "remove", entity_id: "sensor.living_motion" },
  ]);
  await until(() => allEvents.events.length === 4, "event_type 無しの購読には、全部が届く");
  expect(other.events).toEqual([]);

  // 購読をやめた後は、届かない
  await deviceEvents.unsubscribe();
  ha.setDevices([]);
  await until(() => entityEvents.events.length === 5, "消えた知らせが届く");
  expect(entityEvents.events.slice(2).map((event) => event.data)).toEqual([
    { action: "update", entity_id: "camera.living_room", changes: { device_id: "dev-living" } },
    { action: "update", entity_id: "camera.gate", changes: { device_id: "dev-gate" } },
    { action: "remove", entity_id: "camera.living_sub" },
  ]);
  expect(deviceEvents.events).toHaveLength(2);

  // カメラが増えても、エンティティの登録簿が変わる
  ha.setCameras([GATE, { entityId: "camera.yard", name: "庭" }]);
  await until(() => entityEvents.events.length === 7, "カメラの増減が届く");
  expect(entityEvents.events.slice(5).map((event) => event.data)).toEqual([
    { action: "create", entity_id: "camera.yard" },
    { action: "remove", entity_id: "camera.living_room" },
  ]);
});

// --- 首振り（ONVIF の PTZ） ---

const PTZ_LIVING = { ...LIVING, ptz: "relative" as const };
const PTZ_GATE = { ...GATE, ptz: "continuous" as const };

/** エンティティの登録簿の、エンティティごとの、ONVIF の所。 */
async function onvifFields(conn: Connection) {
  const entities = await conn.sendMessagePromise<Record<string, unknown>[]>({
    type: "config/entity_registry/list",
  });
  return Object.fromEntries(
    entities.map((entity) => [
      entity.entity_id,
      {
        platform: entity.platform,
        config_entry_id: entity.config_entry_id,
        unique_id: entity.unique_id,
      },
    ]),
  );
}

/** 設定の診断を読む（REST）。 */
function diagnostics(ha: FakeHomeAssistant, configEntryId: string, token: string | null = TOKEN) {
  return fetch(`${ha.url}/api/diagnostics/config_entry/${encodeURIComponent(configEntryId)}`, {
    headers: token === null ? {} : { Authorization: `Bearer ${token}` },
  });
}

test("首振り: ptz のあるカメラは、登録簿で ONVIF の連携のカメラになる。無いカメラは、前のまま", async () => {
  const { connect } = await start({
    cameras: [PTZ_LIVING, PTZ_GATE, { entityId: "camera.yard", name: "庭" }],
    devices: [{ id: "dev-living", name: "Living", entityIds: ["camera.living_room"] }],
  });
  const fields = await onvifFields(await connect());
  const living = fields["camera.living_room"];
  const gate = fields["camera.gate"];
  // unique_id は、本物と同じく `<MAC>#<プロファイルの token>`
  expect(living).toEqual({
    platform: "onvif",
    config_entry_id: expect.stringMatching(/^onvif-/),
    unique_id: expect.stringMatching(
      new RegExp(`^([0-9a-f]{2}:){5}[0-9a-f]{2}#${FAKE_PROFILE_TOKEN}$`),
    ),
  });
  expect(gate).toMatchObject({
    platform: "onvif",
    config_entry_id: expect.stringMatching(/^onvif-/),
  });
  // カメラごとに、別の設定・別の MAC
  expect(gate?.config_entry_id).not.toBe(living?.config_entry_id);
  expect(gate?.unique_id).not.toBe(living?.unique_id);
  expect(fields["camera.yard"]).toEqual({
    platform: "fake",
    config_entry_id: null,
    unique_id: "camera.yard",
  });

  // 何度読んでも同じ（変わらない）
  const conn = await connect();
  expect(await onvifFields(conn)).toEqual(fields);
});

test("首振り: 設定の診断を、本物の HA の形で答える（RelativeMove のあるカメラと、ContinuousMove だけのカメラ）", async () => {
  const { ha, connect } = await start({ cameras: [PTZ_LIVING, PTZ_GATE] });
  const fields = await onvifFields(await connect());

  for (const [entityId, relative] of [
    ["camera.living_room", true],
    ["camera.gate", false],
  ] as const) {
    const entry = fields[entityId];
    const response = await diagnostics(ha, String(entry?.config_entry_id));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      home_assistant: { version: FAKE_HA_VERSION },
      integration_manifest: { domain: "onvif" },
      data: {
        config: { entry_id: entry?.config_entry_id, domain: "onvif" },
        device: {
          info: { mac: String(entry?.unique_id).split("#")[0] },
          capabilities: { snapshot: true, events: false, ptz: true, imaging: false },
          profiles: [
            {
              index: 0,
              token: FAKE_PROFILE_TOKEN,
              name: expect.any(String),
              video: { encoding: "H264", resolution: { width: 1920, height: 1080 } },
              ptz: { continuous: true, relative, absolute: relative, presets: [] },
              video_source_token: "vs_1",
            },
          ],
        },
      },
    });
    // 本物と同じく、カメラのアカウントは隠してある
    expect(JSON.stringify(body)).not.toContain(TOKEN);
    expect(body).toMatchObject({ data: { config: { data: { password: "**REDACTED**" } } } });
  }
});

test("首振り: 診断は、トークンが違えば 401、無い設定は 404、denyDiagnostics なら 403", async () => {
  const { ha, connect } = await start({ cameras: [PTZ_LIVING, GATE] });
  const living = (await onvifFields(await connect()))["camera.living_room"];
  const entryId = String(living?.config_entry_id);

  expect((await diagnostics(ha, entryId, "wrong-token")).status).toBe(401);
  expect((await diagnostics(ha, entryId, null)).status).toBe(401);
  expect((await diagnostics(ha, "onvif-camera_gate")).status).toBe(404);
  expect((await diagnostics(ha, "nowhere")).status).toBe(404);
  expect((await diagnostics(ha, entryId)).status).toBe(200);

  // 首振りをやめたカメラの設定は、無くなる
  ha.setCameras([LIVING, GATE]);
  expect((await diagnostics(ha, entryId)).status).toBe(404);

  const denied = await start({ cameras: [PTZ_LIVING], denyDiagnostics: true });
  expect((await diagnostics(denied.ha, entryId)).status).toBe(403);
  expect((await diagnostics(denied.ha, entryId, "wrong-token")).status).toBe(401);
});

test("首振り: setCameras で ptz を変えると、登録簿の知らせ（entity_registry_updated）が届く", async () => {
  const { ha, connect } = await start();
  const conn = await connect();
  const entityEvents = await watchEvents(conn, "entity_registry_updated");

  ha.setCameras([PTZ_LIVING, GATE]);
  await until(() => entityEvents.events.length === 1, "知らせが届く");
  expect(entityEvents.events[0]?.data).toEqual({
    action: "update",
    entity_id: "camera.living_room",
    changes: { unique_id: "camera.living_room", platform: "fake", config_entry_id: null },
  });
  expect((await onvifFields(conn))["camera.living_room"]?.platform).toBe("onvif");

  // RelativeMove → ContinuousMove だけ、は登録簿が変わらない（診断だけが変わる）
  ha.setCameras([{ ...PTZ_LIVING, ptz: "continuous" }, GATE]);
  ha.setCameras([LIVING, GATE]);
  await until(() => entityEvents.events.length === 2, "戻した知らせが届く");
  expect(entityEvents.events[1]?.data).toMatchObject({
    action: "update",
    entity_id: "camera.living_room",
    changes: { platform: "onvif" },
  });
  expect((await onvifFields(conn))["camera.living_room"]?.platform).toBe("fake");
});

test("首振り: call_service に、本物の HA の形で答え、呼ばれた物を残す", async () => {
  const { ha, connect } = await start({ cameras: [PTZ_LIVING, GATE] });
  const conn = await connect();
  const data = { pan: "LEFT", move_mode: "RelativeMove", distance: 0.1, speed: 0.5 };

  expect(
    await callService(conn, "onvif", "ptz", data, { entity_id: "camera.living_room" }),
  ).toEqual({
    context: { id: expect.any(String), parent_id: null, user_id: null },
  });
  // 本物の HA と同じく、首振りできないカメラでも成功する（本物は、ログに書くだけ）
  await callService(
    conn,
    "onvif",
    "ptz",
    { tilt: "UP", move_mode: "ContinuousMove" },
    { entity_id: "camera.gate" },
  );
  expect(ha.serviceCalls()).toEqual([
    {
      domain: "onvif",
      service: "ptz",
      serviceData: data,
      target: { entity_id: "camera.living_room" },
    },
    {
      domain: "onvif",
      service: "ptz",
      serviceData: { tilt: "UP", move_mode: "ContinuousMove" },
      target: { entity_id: "camera.gate" },
    },
  ]);

  // 渡した記録を書き換えても、中は変わらない
  const calls = ha.serviceCalls();
  if (calls[0] !== undefined) calls[0].serviceData.pan = "RIGHT";
  calls.pop();
  expect(ha.serviceCalls()).toHaveLength(2);
  expect(ha.serviceCalls()[0]?.serviceData.pan).toBe("LEFT");

  ha.clearServiceCalls();
  expect(ha.serviceCalls()).toEqual([]);
});

test("首振り: 無いサービス・形の違う service_data・failServices の間は、断る（記録には残す）", async () => {
  const { ha, connect } = await start({ cameras: [PTZ_LIVING] });
  const conn = await connect();
  const target = { entity_id: "camera.living_room" };

  await expect(callService(conn, "vacuum", "start", {}, target)).rejects.toMatchObject({
    code: "not_found",
    message: "Service vacuum.start not found.",
    translation_key: "service_not_found",
  });
  await expect(callService(conn, "onvif", "goto", {}, target)).rejects.toMatchObject({
    code: "not_found",
  });
  for (const bad of [
    { pan: "UP" },
    { tilt: "LEFT" },
    { move_mode: "Teleport" },
    { distance: 2 },
    { continuous_duration: "0.3" },
    { direction: "left" },
  ]) {
    await expect(callService(conn, "onvif", "ptz", bad, target)).rejects.toMatchObject({
      code: "invalid_format",
    });
  }

  // 本物の HA と同じく、RelativeMove・AbsoluteMove は、speed が無いと、HA の中でしくじる
  for (const mode of [undefined, "RelativeMove", "AbsoluteMove"]) {
    const data = mode === undefined ? { pan: "LEFT" } : { pan: "LEFT", move_mode: mode };
    await expect(callService(conn, "onvif", "ptz", data, target)).rejects.toMatchObject({
      code: "unknown_error",
    });
  }

  ha.failServices(true);
  await expect(
    callService(conn, "onvif", "ptz", { pan: "RIGHT", move_mode: "ContinuousMove" }, target),
  ).rejects.toEqual({ code: "home_assistant_error", message: expect.any(String) });
  ha.failServices(false);
  await callService(conn, "onvif", "ptz", { pan: "RIGHT", move_mode: "ContinuousMove" }, target);

  expect(ha.serviceCalls().map((call) => `${call.domain}.${call.service}`)).toEqual([
    "vacuum.start",
    "onvif.goto",
    ...Array(9).fill("onvif.ptz"),
    "onvif.ptz",
    "onvif.ptz",
  ]);
});

// --- 照明とスイッチ ---

const LAMP: FakeSwitchEntity = { entityId: "light.living_room", name: "居間の照明" };
const FAN: FakeSwitchEntity = { entityId: "switch.fan", name: "扇風機", state: "on" };

test("照明とスイッチ: 省けば light.fake_lamp だけ（点いている）。渡した物が、本物の形で、エンティティと登録簿に出る", async () => {
  const plain = await start();
  const fallback = watchEntities(await plain.connect());
  await until(() => fallback() !== undefined, "全部が届く");
  expect(Object.keys(fallback() ?? {}).filter((id) => /^(light|switch)\./.test(id))).toEqual([
    "light.fake_lamp",
  ]);
  expect(fallback()?.["light.fake_lamp"]).toMatchObject({
    state: "on",
    attributes: { friendly_name: "照明（作り物）", color_mode: "onoff" },
  });
  expect(plain.ha.switches()).toEqual([
    { entityId: "light.fake_lamp", name: "照明（作り物）", state: "on" },
  ]);
  expect(DEFAULT_SWITCHES).toHaveLength(1);

  const { ha, connect } = await start({
    switches: [LAMP, FAN],
    devices: [{ id: "dev-lamp", name: "Lamp", entityIds: [LAMP.entityId] }],
  });
  const conn = await connect();
  const entities = watchEntities(conn);
  await until(() => entities()?.[FAN.entityId] !== undefined, "照明とスイッチが届く");
  expect(entities()?.["light.fake_lamp"]).toBeUndefined();
  // 照明は、点ける・消すだけの物（onoff）。消えている時は color_mode が無い
  expect(entities()?.[LAMP.entityId]).toMatchObject({
    state: "off",
    attributes: {
      friendly_name: "居間の照明",
      supported_color_modes: ["onoff"],
      color_mode: null,
      supported_features: 0,
    },
  });
  expect(entities()?.[FAN.entityId]).toMatchObject({
    state: "on",
    attributes: { friendly_name: "扇風機" },
  });
  const registry = await conn.sendMessagePromise<Record<string, unknown>[]>({
    type: "config/entity_registry/list",
  });
  const byId = Object.fromEntries(
    registry.map((entry) => [entry.entity_id, [entry.device_id, entry.platform]]),
  );
  expect(byId[LAMP.entityId]).toEqual(["dev-lamp", "fake"]);
  expect(byId[FAN.entityId]).toEqual([null, "fake"]);
  expect(byId["light.fake_lamp"]).toBeUndefined();
  expect(ha.switches()).toEqual([
    { entityId: "light.living_room", name: "居間の照明", state: "off" },
    { entityId: "switch.fan", name: "扇風機", state: "on" },
  ]);
});

test("照明とスイッチ: setSwitches・setState で、違いと、登録簿の知らせが届く", async () => {
  const { ha, connect } = await start({ switches: [LAMP] });
  const conn = await connect();
  const entities = watchEntities(conn);
  const entityEvents = await watchEvents(conn, "entity_registry_updated");
  await until(() => entities()?.[LAMP.entityId] !== undefined, "照明が届く");

  ha.setState(LAMP.entityId, "on");
  await until(() => entities()?.[LAMP.entityId]?.state === "on", "点く");
  expect(entities()?.[LAMP.entityId]?.attributes.color_mode).toBe("onoff");
  ha.setState(LAMP.entityId, "unavailable");
  await until(() => entities()?.[LAMP.entityId]?.state === "unavailable", "使えなくなる");

  // 入れ替えると、状態も、渡した物（省けば off）になる
  ha.setSwitches([{ ...LAMP, name: "リビングの照明" }, FAN]);
  await until(() => entities()?.[FAN.entityId] !== undefined, "足したスイッチが届く");
  expect(entities()?.[LAMP.entityId]).toMatchObject({
    state: "off",
    attributes: { friendly_name: "リビングの照明" },
  });
  await until(() => entityEvents.events.length === 1, "登録簿の知らせが届く");
  expect(entityEvents.events[0]?.data).toEqual({ action: "create", entity_id: FAN.entityId });

  ha.setSwitches([]);
  await until(() => entities()?.[LAMP.entityId] === undefined, "消える");
  expect(entities()?.[FAN.entityId]).toBeUndefined();
  expect(ha.switches()).toEqual([]);
  // カメラは、そのまま
  expect(entities()?.[LIVING.entityId]).toBeDefined();
});

test("照明とスイッチ: turn_on・turn_off・toggle で状態が変わる。状態の知らせは、結果より先に届く", async () => {
  const { ha, connect } = await start({ switches: [LAMP, FAN] });
  const conn = await connect();
  const entities = watchEntities(conn);
  await until(() => entities()?.[FAN.entityId] !== undefined, "照明とスイッチが届く");

  expect(
    await callService(conn, "light", "turn_on", undefined, { entity_id: LAMP.entityId }),
  ).toEqual({ context: { id: expect.any(String), parent_id: null, user_id: null } });
  // 結果を受けた時には、もう変わっている（本物の HA も、この順で届く）
  expect(entities()?.[LAMP.entityId]?.state).toBe("on");
  expect(entities()?.[LAMP.entityId]?.attributes.color_mode).toBe("onoff");

  await callService(conn, "switch", "turn_off", undefined, { entity_id: FAN.entityId });
  expect(entities()?.[FAN.entityId]?.state).toBe("off");
  await callService(conn, "switch", "toggle", { entity_id: FAN.entityId });
  expect(entities()?.[FAN.entityId]?.state).toBe("on");
  await callService(conn, "light", "turn_off", { transition: 1 }, { entity_id: [LAMP.entityId] });
  expect(entities()?.[LAMP.entityId]?.state).toBe("off");

  // 本物の HA と同じく、ほかのドメインの物・無い物・使えない物は、黙って飛ばし、成功を返す
  await callService(conn, "light", "turn_on", undefined, { entity_id: FAN.entityId });
  await callService(conn, "light", "turn_on", undefined, { entity_id: "light.nowhere" });
  ha.setState(LAMP.entityId, "unavailable");
  await until(() => entities()?.[LAMP.entityId]?.state === "unavailable", "使えなくなる");
  await callService(conn, "light", "turn_on", undefined, { entity_id: LAMP.entityId });
  await Bun.sleep(20);
  expect(entities()?.[LAMP.entityId]?.state).toBe("unavailable");
  expect(entities()?.[FAN.entityId]?.state).toBe("on");

  expect(ha.serviceCalls()).toEqual([
    { domain: "light", service: "turn_on", serviceData: {}, target: { entity_id: LAMP.entityId } },
    { domain: "switch", service: "turn_off", serviceData: {}, target: { entity_id: FAN.entityId } },
    {
      domain: "switch",
      service: "toggle",
      serviceData: { entity_id: FAN.entityId },
      target: null,
    },
    {
      domain: "light",
      service: "turn_off",
      serviceData: { transition: 1 },
      target: { entity_id: [LAMP.entityId] },
    },
    { domain: "light", service: "turn_on", serviceData: {}, target: { entity_id: FAN.entityId } },
    {
      domain: "light",
      service: "turn_on",
      serviceData: {},
      target: { entity_id: "light.nowhere" },
    },
    { domain: "light", service: "turn_on", serviceData: {}, target: { entity_id: LAMP.entityId } },
  ]);
});

test("照明とスイッチ: 無いサービス・形の違う service_data・failServices の間は、断り、状態を変えない", async () => {
  const { ha, connect } = await start({ switches: [LAMP, FAN] });
  const conn = await connect();
  const entities = watchEntities(conn);
  await until(() => entities()?.[FAN.entityId] !== undefined, "照明とスイッチが届く");

  await expect(
    callService(conn, "light", "blink", undefined, { entity_id: LAMP.entityId }),
  ).rejects.toMatchObject({ code: "not_found", message: "Service light.blink not found." });
  // スイッチは、target のほかに何も取らない。照明の消す時に、明るさは渡せない
  for (const [domain, service, data] of [
    ["switch", "turn_on", { brightness: 255 }],
    ["light", "turn_off", { brightness: 0 }],
    ["light", "turn_on", { on: true }],
  ] as const) {
    await expect(
      callService(conn, domain, service, data, { entity_id: `${domain}.x` }),
    ).rejects.toMatchObject({ code: "invalid_format" });
  }

  ha.failServices(true);
  await expect(
    callService(conn, "light", "turn_on", undefined, { entity_id: LAMP.entityId }),
  ).rejects.toEqual({ code: "home_assistant_error", message: expect.any(String) });
  await Bun.sleep(20);
  expect(entities()?.[LAMP.entityId]?.state).toBe("off");
  ha.failServices(false);
  await callService(conn, "light", "turn_on", undefined, { entity_id: LAMP.entityId });
  expect(entities()?.[LAMP.entityId]?.state).toBe("on");
  expect(ha.serviceCalls()).toHaveLength(6);
});

// --- WebRTC ---

test("映す側のページが無ければ、決まった answer と候補を返す。購読をやめると、つなぎを閉じる", async () => {
  const { ha, connect } = await start();
  const conn = await connect();
  const { events, unsubscribe } = await startOffer(conn, "camera.living_room", "v=0\r\noffer\r\n");
  await until(() => events.length === 3, "session・answer・候補が届く");

  const [session, answer, candidate] = events;
  expect(session).toEqual({ type: "session", session_id: expect.any(String) });
  expect(answer).toEqual({ type: "answer", answer: CANNED_ANSWER });
  expect(candidate).toEqual({ type: "candidate", candidate: CANNED_CANDIDATE });
  const sessionId = String(session?.session_id);
  expect(ha.sessions()).toEqual([
    {
      sessionId,
      entityId: "camera.living_room",
      offer: "v=0\r\noffer\r\n",
      closed: false,
      candidates: [],
    },
  ]);
  expect(ha.openSessions).toBe(1);

  await conn.sendMessagePromise({
    type: "camera/webrtc/candidate",
    entity_id: "camera.living_room",
    session_id: sessionId,
    candidate: { candidate: "candidate:9 1 udp 1 10.0.0.9 9 typ host", sdpMLineIndex: 0 },
  });
  expect(ha.sessions()[0]?.candidates).toEqual([
    { candidate: "candidate:9 1 udp 1 10.0.0.9 9 typ host", sdpMid: null, sdpMLineIndex: 0 },
  ]);

  await unsubscribe();
  expect(ha.sessions()[0]?.closed).toBe(true);
  expect(ha.openSessions).toBe(0);
  // 閉じたつなぎには、候補を足せない
  await expect(
    conn.sendMessagePromise({
      type: "camera/webrtc/candidate",
      entity_id: "camera.living_room",
      session_id: sessionId,
      candidate: { candidate: "candidate:9 1 udp 1 10.0.0.9 9 typ host", sdpMLineIndex: 0 },
    }),
  ).rejects.toMatchObject({ code: "not_found" });
});

test("無いカメラ・WebRTC に対応していないカメラの offer は、結果で断る", async () => {
  const { ha, connect } = await start({ cameras: [{ ...GATE, webrtc: false }] });
  const conn = await connect();
  await expect(startOffer(conn, "camera.nowhere")).rejects.toMatchObject({ code: "not_found" });
  await expect(startOffer(conn, "camera.gate")).rejects.toMatchObject({
    code: "webrtc_offer_failed",
    message: expect.stringContaining("does not support WebRTC"),
  });
  await Bun.sleep(20);
  expect(ha.sessions()).toEqual([]);
});

test("failSession で、つなぎの途中に error が届く", async () => {
  const { ha, connect } = await start();
  const { events } = await startOffer(await connect(), "camera.living_room");
  await until(() => events.length === 3, "answer まで届く");
  const sessionId = String(events[0]?.session_id);

  ha.failSession(sessionId, "camera went away");
  await until(() => events.length === 4, "error が届く");
  expect(events[3]).toEqual({
    type: "error",
    code: "webrtc_offer_failed",
    message: "camera went away",
  });
});

test("映す側のページがあれば、offer をそこへ渡し、answer と候補を取り次ぐ", async () => {
  const { ha, connect } = await start();
  const page = await fetch(ha.peerUrl);
  expect(page.headers.get("content-type")).toContain("text/html");
  expect(await page.text()).toContain("captureStream");

  // ブラウザの代わりに、WebSocket で、映す側のページのふりをする
  const peer = new WebSocket(`${ha.url.replace("http", "ws")}/peer/ws`);
  const toPeer: Record<string, unknown>[] = [];
  peer.onmessage = (event) => toPeer.push(JSON.parse(String(event.data)));
  await new Promise((resolve) => {
    peer.onopen = resolve;
  });
  await until(() => ha.peers === 1, "ページがつながる");

  const conn = await connect();
  const { events, unsubscribe } = await startOffer(conn, "camera.living_room", "v=0\r\npeer\r\n");
  await until(() => toPeer.length === 1, "offer がページへ届く");
  const sessionId = String(toPeer[0]?.sessionId);
  expect(toPeer[0]).toEqual({ type: "offer", sessionId, sdp: "v=0\r\npeer\r\n" });

  const fromPage = { candidate: "candidate:2 1 udp 5 192.0.2.1 6000 typ host", sdpMid: "0" };
  peer.send(JSON.stringify({ type: "answer", sessionId, sdp: "v=0\r\nanswer\r\n" }));
  peer.send(JSON.stringify({ type: "candidate", sessionId, candidate: fromPage }));
  await until(() => events.length === 3, "answer と候補が届く");
  expect(events).toEqual([
    { type: "session", session_id: sessionId },
    { type: "answer", answer: "v=0\r\nanswer\r\n" },
    { type: "candidate", candidate: { ...fromPage, sdpMLineIndex: null } },
  ]);

  await conn.sendMessagePromise({
    type: "camera/webrtc/candidate",
    entity_id: "camera.living_room",
    session_id: sessionId,
    candidate: { candidate: "candidate:3 1 udp 7 192.0.2.2 7000 typ host", sdpMid: "0" },
  });
  await until(() => toPeer.length === 2, "api の候補がページへ届く");
  expect(toPeer[1]).toMatchObject({ type: "candidate", sessionId });

  await unsubscribe();
  await until(() => toPeer.length === 3, "閉じたことがページへ届く");
  expect(toPeer[2]).toEqual({ type: "close", sessionId });
  peer.close();
  await until(() => ha.peers === 0, "ページが離れる");
});

// --- つながり ---

test("dropConnections で切ると、開いていたつなぎは閉じ、ライブラリはつなぎ直す", async () => {
  const { ha, connect } = await start();
  const conn = await connect();
  const entities = watchEntities(conn);
  await until(() => entities() !== undefined, "初めの一覧が届く");
  await startOffer(conn, "camera.living_room");
  await until(() => ha.openSessions === 1, "つなぎが開く");

  let disconnected = 0;
  let ready = 0;
  conn.addEventListener("disconnected", () => disconnected++);
  conn.addEventListener("ready", () => ready++);
  ha.dropConnections();
  // HA の側は、すぐ相手を忘れる
  expect(ha.connections).toBe(0);
  expect(ha.openSessions).toBe(0);
  await until(() => ready === 1 && ha.connections === 1, "つなぎ直す");
  expect(disconnected).toBe(1);

  // つなぎ直した後も、エンティティの違いが届く（ライブラリが購読し直す）
  ha.setState("camera.gate", "unavailable");
  await until(() => entities()?.["camera.gate"]?.state === "unavailable", "unavailable");
});

test("stop で、つながりを全部切る", async () => {
  const { ha, connect } = await start();
  const conn = await connect();
  let disconnected = 0;
  conn.addEventListener("disconnected", () => disconnected++);
  await ha.stop();
  await until(() => disconnected === 1, "切れる");
  conn.close();
});

// --- 天気 ---

const HOME_WEATHER: FakeWeatherEntity = {
  entityId: "weather.home",
  name: "家の天気",
  condition: "rainy",
  temperature: 11.5,
  daily: [
    { datetime: "2026-12-02T03:00:00+00:00", condition: "rainy", temperature: 14, templow: 6 },
  ],
  hourly: null,
};

/** weather.get_forecasts を、本物の HA のように、答え付きで呼ぶ。 */
function getForecasts(conn: Connection, entityId: string, type: string, returnResponse = true) {
  return conn.sendMessagePromise<{ response: Record<string, { forecast: unknown[] }> }>({
    type: "call_service",
    domain: "weather",
    service: "get_forecasts",
    service_data: { type },
    target: { entity_id: entityId },
    ...(returnResponse ? { return_response: true } : {}),
  });
}

test("天気: 渡した時だけ、weather.* と sun.sun がエンティティに出る。変えると、違いが届く", async () => {
  const plain = await start();
  const none = watchEntities(await plain.connect());
  await until(() => none() !== undefined, "全部が届く");
  expect(Object.keys(none() ?? {}).filter((id) => /^(weather|sun)\./.test(id))).toEqual([]);

  const { ha, connect } = await start({
    weathers: [HOME_WEATHER],
    sun: { nextRising: "2026-12-02T21:33:00+00:00", nextSetting: "2026-12-02T07:28:00+00:00" },
  });
  const conn = await connect();
  const entities = watchEntities(conn);
  await until(() => entities()?.["weather.home"] !== undefined, "天気が届く");
  expect(entities()?.["weather.home"]).toMatchObject({
    state: "rainy",
    attributes: {
      friendly_name: "家の天気",
      temperature: 11.5,
      temperature_unit: "°C",
      wind_speed_unit: "km/h",
      precipitation_unit: "mm",
      // 日ごとの予報だけ
      supported_features: 1,
    },
  });
  expect(entities()?.["sun.sun"]).toMatchObject({
    state: "above_horizon",
    attributes: { next_rising: "2026-12-02T21:33:00+00:00" },
  });
  // エンティティの登録簿にも、ある
  const registry = await conn.sendMessagePromise<{ entity_id: string }[]>({
    type: "config/entity_registry/list",
  });
  expect(registry.map((entry) => entry.entity_id)).toContain("weather.home");

  ha.setState("weather.home", "unavailable");
  await until(() => entities()?.["weather.home"]?.state === "unavailable", "状態が変わる");
  ha.setWeathers([
    { ...HOME_WEATHER, name: "うちの天気", hourly: [] },
    { entityId: "weather.away", name: "いなか" },
  ]);
  await until(() => entities()?.["weather.away"] !== undefined, "足した天気が届く");
  expect(entities()?.["weather.home"]).toMatchObject({
    state: "rainy",
    attributes: { friendly_name: "うちの天気", supported_features: 3 },
  });
  // 省いた天気は、晴れ・15 ℃ で、日ごとと時間ごとの予報を出す
  expect(entities()?.["weather.away"]).toMatchObject({
    state: "sunny",
    attributes: { temperature: 15, supported_features: 3 },
  });
  ha.setWeathers([]);
  ha.setSun(null);
  await until(
    () => entities()?.["weather.home"] === undefined && entities()?.["sun.sun"] === undefined,
    "無くなる",
  );
  // カメラは、そのまま
  expect(entities()?.[LIVING.entityId]).toBeDefined();
});

test("天気: weather.get_forecasts に、本物の HA の形で答える（return_response が要る）", async () => {
  const { ha, connect } = await start({
    weathers: [HOME_WEATHER, { entityId: "weather.away", name: "いなか" }],
  });
  const conn = await connect();
  const daily = await getForecasts(conn, "weather.home", "daily");
  expect(daily).toMatchObject({
    context: { parent_id: null },
    response: { "weather.home": { forecast: HOME_WEATHER.daily } },
  });
  expect(ha.serviceCalls()).toEqual([
    {
      domain: "weather",
      service: "get_forecasts",
      serviceData: { type: "daily" },
      target: { entity_id: "weather.home" },
    },
  ]);

  // 省いた予報は、きょうから 5 日・いまの時から 48 時間
  const away = await getForecasts(conn, "weather.away", "daily");
  const days = away.response["weather.away"]?.forecast as { datetime: string }[];
  expect(days).toHaveLength(5);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date());
  expect(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(
      new Date(days[0]?.datetime ?? ""),
    ),
  ).toBe(today);
  const hours = (await getForecasts(conn, "weather.away", "hourly")).response["weather.away"]
    ?.forecast as { datetime: string }[];
  expect(hours).toHaveLength(48);
  expect(Date.parse(hours[0]?.datetime ?? "")).toBeLessThanOrEqual(Date.now());

  await expect(getForecasts(conn, "weather.home", "daily", false)).rejects.toMatchObject({
    code: "service_validation_error",
  });
  // 出せない予報・無い天気・形の違う type・failServices の間は、断る
  await expect(getForecasts(conn, "weather.home", "hourly")).rejects.toMatchObject({
    code: "home_assistant_error",
  });
  await expect(getForecasts(conn, "weather.nowhere", "daily")).rejects.toMatchObject({
    code: "home_assistant_error",
  });
  await expect(getForecasts(conn, "weather.home", "weekly")).rejects.toMatchObject({
    code: "invalid_format",
  });
  ha.failServices(true);
  await expect(getForecasts(conn, "weather.home", "daily")).rejects.toMatchObject({
    code: "home_assistant_error",
  });
});

test("HA の設定（get_config）: 時計の名前を答える", async () => {
  const tokyo = await start();
  expect(await getConfig(await tokyo.connect())).toMatchObject({
    time_zone: "Asia/Tokyo",
    version: FAKE_HA_VERSION,
  });
  const berlin = await start({ timeZone: "Europe/Berlin" });
  expect((await getConfig(await berlin.connect())).time_zone).toBe("Europe/Berlin");
});

// --- ニュースのフィード（feedreader） ---

const TOP_FEED: FakeFeed = {
  entityId: "event.top_news",
  name: "主なニュース",
  url: "https://news.example/top.xml",
  entries: [{ title: "前からある記事", summary: "<p>説明</p>" }],
};

test("フィード: feedreader の event.* と、URL を持つ機器が出る。記事が届くと、知らせとエンティティが変わる", async () => {
  const { ha, connect } = await start({ feeds: [TOP_FEED] });
  const conn = await connect();
  const entities = watchEntities(conn);
  await until(() => entities()?.["event.top_news"] !== undefined, "フィードが届く");
  expect(entities()?.["event.top_news"]).toMatchObject({
    attributes: {
      friendly_name: "主なニュース",
      event_types: ["feedreader"],
      title: "前からある記事",
      description: "<p>説明</p>",
    },
  });
  // 登録簿: エンティティは feedreader の物で、機器（サービス）は configuration_url にフィードの URL を持つ
  const devices = await conn.sendMessagePromise<
    { id: string; configuration_url: string | null; entry_type: string | null }[]
  >({ type: "config/device_registry/list" });
  const entries = await conn.sendMessagePromise<
    { entity_id: string; platform: string; device_id: string | null }[]
  >({ type: "config/entity_registry/list" });
  const entry = entries.find((candidate) => candidate.entity_id === "event.top_news");
  expect(entry?.platform).toBe("feedreader");
  expect(devices.find((device) => device.id === entry?.device_id)).toMatchObject({
    configuration_url: "https://news.example/top.xml",
    entry_type: "service",
  });

  const { events } = await watchEvents(conn, "feedreader");
  const before = entities()?.["event.top_news"]?.state;
  ha.publishFeed("event.top_news", [
    { title: "新しい記事", source: "作り物新聞", published: "2026-12-02T01:00:00Z" },
    { title: "その前の記事" },
  ]);
  await until(() => events.length === 2, "記事ごとに知らせが届く");
  expect(events.map((event) => event.data)).toEqual([
    expect.objectContaining({
      title: "新しい記事",
      source: { href: "", title: "作り物新聞" },
      published: "2026-12-02T01:00:00Z",
      feed_url: "https://news.example/top.xml",
    }),
    expect.objectContaining({ title: "その前の記事", feed_url: "https://news.example/top.xml" }),
  ]);
  await until(
    () => entities()?.["event.top_news"]?.attributes.title === "新しい記事",
    "エンティティが、いちばん新しい記事になる",
  );
  expect(entities()?.["event.top_news"]?.state).not.toBe(before);

  ha.setFeeds([]);
  await until(() => entities()?.["event.top_news"] === undefined, "無くなる");
});

test("フィード: denyFeedreaderEvents なら、feedreader の知らせの購読を断る（ほかの知らせは、受けられる）", async () => {
  const { connect } = await start({ feeds: [TOP_FEED], denyFeedreaderEvents: true });
  const conn = await connect();
  expect(watchEvents(conn, "feedreader")).rejects.toMatchObject({ code: "unauthorized" });
  await watchEvents(conn, "device_registry_updated");
});

test("カメラの 1 枚: camera_proxy が、決めた絵を返す。トークンが無ければ 401、無いカメラは 404、出せない時は 500", async () => {
  const { ha } = await start();
  const auth = { authorization: `Bearer ${TOKEN}` };
  const proxy = (entityId: string) => `${ha.url}/api/camera_proxy/${entityId}`;

  expect((await fetch(proxy(LIVING.entityId))).status).toBe(401);
  expect((await fetch(proxy("camera.nowhere"), { headers: auth })).status).toBe(404);

  // 決めていないカメラは、灰色の PNG
  const first = await fetch(proxy(LIVING.entityId), { headers: auth });
  expect(first.status).toBe(200);
  expect(first.headers.get("content-type")).toBe("image/png");
  const png = new Uint8Array(await first.arrayBuffer());
  expect([...png.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);

  const picture = fakeCameraPicture({
    color: [90, 90, 90],
    box: { x: 0.25, y: 0.25, width: 0.5, height: 0.5, color: [200, 30, 30] },
  });
  ha.setCameraSnapshot(LIVING.entityId, picture);
  const second = await fetch(proxy(LIVING.entityId), { headers: auth });
  expect(new Uint8Array(await second.arrayBuffer())).toEqual(picture);

  ha.setCameraSnapshot(LIVING.entityId, null);
  expect((await fetch(proxy(LIVING.entityId), { headers: auth })).status).toBe(500);
  ha.setState(GATE.entityId, "unavailable");
  expect((await fetch(proxy(GATE.entityId), { headers: auth })).status).toBe(503);

  expect(ha.snapshotRequests()).toEqual([
    "camera.nowhere",
    LIVING.entityId,
    LIVING.entityId,
    LIVING.entityId,
    GATE.entityId,
  ]);
});
