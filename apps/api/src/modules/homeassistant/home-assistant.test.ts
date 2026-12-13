// HA とのつながりを、作り物の HA（@comu/fake-home-assistant）を相手に確かめる。
import { afterEach, beforeEach, expect, type Mock, spyOn, test } from "bun:test";
import {
  CANNED_ANSWER,
  type FakeCameraEntity,
  type FakeDevice,
  type FakeForecast,
  type FakeHomeAssistant,
  type FakeHomeAssistantOptions,
  type FakeSwitchEntity,
  type FakeWeatherEntity,
  fakeCameraPicture,
  startFakeHomeAssistant,
} from "@comu/fake-home-assistant";
import { createHomeAssistant, HomeAssistantError } from "./home-assistant";
import type {
  HomeAssistant,
  HomeAssistantCamera,
  HomeAssistantDevice,
  HomeAssistantHeadline,
  HomeAssistantSwitch,
  WebRtcEvent,
} from "./types";

const TOKEN = "comu-test-home-assistant-token";
const RETRY_MS = 20;
const REGISTRY_DELAY_MS = 20;

const LIVING: FakeCameraEntity = { entityId: "camera.living_room", name: "居間" };
const GATE: FakeCameraEntity = { entityId: "camera.gate", name: "門" };
const GARAGE: FakeCameraEntity = { entityId: "camera.garage", name: "" };

const cleanups: (() => unknown)[] = [];
let logs: Mock<(...args: unknown[]) => void>[] = [];

beforeEach(() => {
  // つなげない時のログで、試験の出力を埋めない（中身は、トークンを書いていないかを確かめるのに使う）
  logs = [
    spyOn(console, "log").mockImplementation(() => {}),
    spyOn(console, "warn").mockImplementation(() => {}),
    spyOn(console, "error").mockImplementation(() => {}),
  ];
});

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  const written = JSON.stringify(logs.flatMap((log) => log.mock.calls.map(String)));
  for (const log of logs) log.mockRestore();
  expect(written).not.toContain(TOKEN);
});

async function startHa(
  options: Partial<FakeHomeAssistantOptions> = {},
): Promise<FakeHomeAssistant> {
  const ha = await startFakeHomeAssistant({ token: TOKEN, cameras: [LIVING, GATE], ...options });
  cleanups.push(() => ha.stop());
  return ha;
}

/** comu の側。知らせ（onChange）が来るたびに、その時の様子を残す。 */
function connect(url: string, token = TOKEN) {
  const home = createHomeAssistant({
    url,
    token,
    retryMs: RETRY_MS,
    registryDelayMs: REGISTRY_DELAY_MS,
  });
  cleanups.push(() => home.stop());
  const changes: {
    status: string;
    cameras: HomeAssistantCamera[];
    devices: HomeAssistantDevice[];
  }[] = [];
  home.onChange(() =>
    changes.push({ status: home.status, cameras: home.cameras(), devices: home.devices() }),
  );
  return { home, changes };
}

async function connected(ha: FakeHomeAssistant) {
  const side = connect(ha.url);
  await until(() => side.home.status === "connected" && side.home.cameras().length > 0, "つながる");
  return side;
}

/** WebRTC のつなぎを始め、届いた物を集める。 */
async function startWebRtc(home: HomeAssistant, entityId = LIVING.entityId) {
  const events: WebRtcEvent[] = [];
  let returned = false;
  const early: WebRtcEvent[] = [];
  const session = await home.startWebRtc(entityId, "v=0\r\ncomu-offer\r\n", (event) => {
    events.push(event);
    if (!returned) early.push(event);
  });
  returned = true;
  return { session, events, early };
}

async function until(check: () => boolean, what: string, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`待っても ${what} にならない`);
    await Bun.sleep(5);
  }
}

async function failureOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HomeAssistantError) return error.code;
    throw error;
  }
  throw new Error("断られなかった");
}

/** 空いているポート（作り物の HA を、一度立てて止める）。 */
async function freePort(): Promise<number> {
  const ha = await startFakeHomeAssistant({ token: TOKEN });
  await ha.stop();
  return ha.port;
}

// --- つながり ---

test("URL かトークンが無ければ、つながず、WebRTC も断る", async () => {
  const ha = await startHa();
  for (const options of [{}, { url: ha.url }, { token: TOKEN }, { url: " ", token: TOKEN }]) {
    const home = createHomeAssistant({ ...options, retryMs: RETRY_MS });
    cleanups.push(() => home.stop());
    expect(home.status).toBe("unconfigured");
    expect(home.cameras()).toEqual([]);
    expect(await failureOf(home.startWebRtc(LIVING.entityId, "v=0", () => {}))).toBe(
      "home_assistant_unavailable",
    );
  }
  await Bun.sleep(50);
  expect(ha.connections).toBe(0);
});

test("つながると、camera.* だけを、名前の順の一覧にする。属性（トークンなど）は出さない", async () => {
  const ha = await startHa({ cameras: [LIVING, { ...GATE, state: "unavailable" }, GARAGE] });
  const { home, changes } = connect(`${ha.url}/`);
  expect(home.status).toBe("connecting");
  await until(() => home.cameras().length === 3, "一覧が届く");

  expect(home.status).toBe("connected");
  expect(ha.connections).toBe(1);
  // friendly_name が無い（空の）カメラは、エンティティを名前にする
  expect(home.cameras()).toEqual([
    {
      entityId: "camera.garage",
      name: "camera.garage",
      available: true,
      panTilt: false,
      panTiltHome: false,
    },
    {
      entityId: "camera.living_room",
      name: "居間",
      available: true,
      panTilt: false,
      panTiltHome: false,
    },
    { entityId: "camera.gate", name: "門", available: false, panTilt: false, panTiltHome: false },
  ]);
  const exposed = JSON.stringify([home.cameras(), changes]);
  expect(exposed).not.toContain("token");
  expect(exposed).not.toContain("camera_proxy");
  expect(exposed).not.toContain("light.");
  expect(changes.map((change) => change.status)).toEqual(["connected", "connected"]);
});

test("一覧（名前・使えるか・増減）と、つながりが変わった時にだけ知らせる。状態や属性が変わっただけでは知らせない", async () => {
  const ha = await startHa();
  const { changes } = await connected(ha);
  const seen = changes.length;
  const cameras = () =>
    changes.at(-1)?.cameras.map((c) => `${c.entityId}:${c.name}:${c.available}`);

  // 知らせない変わり方の後に、知らせる変わり方を 1 つ（届く順は保たれる）
  ha.setState(LIVING.entityId, "streaming");
  ha.rotateAccessTokens();
  ha.setState(GATE.entityId, "unavailable");
  await until(() => changes.length === seen + 1, "unavailable を知らせる");
  expect(cameras()).toEqual(["camera.living_room:居間:true", "camera.gate:門:false"]);

  ha.setState(LIVING.entityId, "idle");
  ha.setState(GATE.entityId, "unknown");
  ha.setState(GATE.entityId, "idle");
  await until(() => changes.length === seen + 2, "使えるようになったことを知らせる");
  expect(cameras()).toEqual(["camera.living_room:居間:true", "camera.gate:門:true"]);

  ha.setCameras([{ ...LIVING, name: "リビング" }, GATE]);
  await until(() => changes.length === seen + 3, "名前が変わったことを知らせる");
  expect(cameras()).toEqual(["camera.living_room:リビング:true", "camera.gate:門:true"]);

  ha.setCameras([LIVING, GATE, { entityId: "camera.yard", name: "庭" }]);
  await until(() => changes.length === seen + 4, "増えたことを知らせる");
  ha.setCameras([GATE]);
  await until(() => changes.length === seen + 5, "減ったことを知らせる");
  expect(cameras()).toEqual(["camera.gate:門:true"]);
  expect(changes.slice(seen).every((change) => change.status === "connected")).toBe(true);
});

test("知らせた先が失敗しても、ほかの先には知らせ、やめた先には知らせない", async () => {
  const ha = await startHa();
  const { home, changes } = await connected(ha);
  const before = changes.length;
  home.onChange(() => {
    throw new Error("知らせた先の失敗");
  });
  let stopped = 0;
  const stop = home.onChange(() => stopped++);
  stop();

  ha.setState(GATE.entityId, "unavailable");
  await until(() => changes.length === before + 1, "ほかの先に知らせる");
  expect(stopped).toBe(0);
});

test("トークンを断られたら auth_failed。試し続け、HA でトークンが変われば、つながる", async () => {
  const port = await freePort();
  const wrong = await startHa({ port, token: "another-token" });
  const { home, changes } = connect(wrong.url);
  await until(() => home.status === "auth_failed", "auth_failed");
  expect(wrong.connections).toBe(0);
  expect(home.cameras()).toEqual([]);
  expect(await failureOf(home.startWebRtc(LIVING.entityId, "v=0", () => {}))).toBe(
    "home_assistant_unavailable",
  );

  await wrong.stop();
  await startHa({ port });
  await until(() => home.status === "connected" && home.cameras().length === 2, "つながる");
  expect(changes.map((change) => change.status)).toContain("auth_failed");
});

test("HA がまだ起きていなければ unreachable。起きたら、つながる", async () => {
  const port = await freePort();
  const { home } = connect(`http://127.0.0.1:${port}`);
  await until(() => home.status === "unreachable", "unreachable");
  expect(await failureOf(home.startWebRtc(LIVING.entityId, "v=0", () => {}))).toBe(
    "home_assistant_unavailable",
  );

  const ha = await startHa({ port });
  await until(() => home.status === "connected" && home.cameras().length === 2, "つながる");
  expect(ha.connections).toBe(1);
});

test("つながりが切れると unreachable を知らせ、一覧を残したまま、つなぎ直す", async () => {
  const ha = await startHa();
  const { home, changes } = await connected(ha);
  const list = home.cameras();
  const before = changes.length;

  ha.dropConnections();
  await until(() => changes.length >= before + 2 && home.status === "connected", "つなぎ直す");
  const after = changes.slice(before);
  expect(after.map((change) => change.status)).toEqual(["unreachable", "connected"]);
  expect(after[0]?.cameras).toEqual(list);
  expect(home.cameras()).toEqual(list);
  expect(ha.connections).toBe(1);

  // つなぎ直した後も、一覧の変わりが届く
  ha.setState(GATE.entityId, "unavailable");
  await until(() => home.cameras().some((camera) => !camera.available), "unavailable が届く");
});

test("HA が止まっても、最後の一覧を持ち、HA が戻れば、つなぎ直す", async () => {
  const ha = await startHa();
  const { home } = await connected(ha);
  const list = home.cameras();

  await ha.stop();
  await until(() => home.status === "unreachable", "unreachable");
  expect(home.cameras()).toEqual(list);

  await startHa({ port: ha.port, cameras: [LIVING] });
  await until(() => home.status === "connected", "つなぎ直す", 4_000);
  // 戻った HA の一覧に、入れ替わる
  await until(() => home.cameras().length === 1, "新しい一覧が届く");
});

test("stop の後に start で、また、つなぎ始める。止めていない時の start は、何もしない", async () => {
  const ha = await startHa({ switches: [{ entityId: "light.porch", name: "玄関" }] });
  const { home, changes } = await connected(ha);
  await home.start();
  await Bun.sleep(50);
  expect(ha.connections).toBe(1);

  home.stop();
  await until(() => ha.connections === 0, "切れる");
  const before = changes.length;
  // 初めのつなぎを試し終えるまで待つ
  await home.start();
  expect(home.status).toBe("connected");
  expect(ha.connections).toBe(1);
  expect(changes.slice(before).map((change) => change.status)).toContain("connected");
  // また始めた後も、一覧の変わりが届き、頼み事もできる
  ha.setState(GATE.entityId, "unavailable");
  await until(() => home.cameras().some((camera) => !camera.available), "unavailable が届く");
  await home.turn("light.porch", true);
  expect(ha.switches()[0]?.state).toBe("on");

  // URL の無い物は、また始めても、つながない
  const unconfigured = createHomeAssistant({ retryMs: RETRY_MS });
  cleanups.push(() => unconfigured.stop());
  unconfigured.stop();
  await unconfigured.start();
  expect(unconfigured.status).toBe("unconfigured");
});

// --- 機器 ---

const LIVING_DEVICE: FakeDevice = {
  id: "dev-living",
  name: "Living Cam",
  nameByUser: " 居間のカメラ ",
  manufacturer: "Acme",
  model: "C-1",
  entityIds: ["camera.living_wide", "sensor.living_motion", "camera.living_room"],
  // 止めてあるカメラのエンティティは、入れない
  disabledEntityIds: ["camera.living_sub"],
};
const GATE_DEVICE: FakeDevice = {
  id: "dev-gate",
  name: "",
  manufacturer: "",
  model: "G-200",
  entityIds: ["camera.gate"],
};

/** 機器がある HA につなぎ、機器の一覧が届くまで待つ。 */
async function withDevices(devices: FakeDevice[], count = devices.length) {
  const ha = await startHa({ devices });
  const side = connect(ha.url);
  await until(
    () => side.home.status === "connected" && side.home.devices().length === count,
    "機器の一覧が届く",
  );
  return { ha, ...side };
}

test("機器: 登録簿から作る。サービス・止めてある機器・止めてあるカメラと照明は入れず、名前を選ぶ", async () => {
  const { home, changes } = await withDevices(
    [
      LIVING_DEVICE,
      GATE_DEVICE,
      {
        id: "dev-lamp",
        name: "照明",
        entityIds: ["light.fake_lamp", "switch.lamp_power", "sensor.lamp_power"],
        // 止めてある照明のエンティティは、入れない
        disabledEntityIds: ["light.lamp_night"],
      },
      { id: "dev-sun", name: "Sun", entryType: "service", entityIds: ["sensor.sun"] },
      { id: "dev-old", name: "Old Cam", disabled: true, entityIds: ["camera.old"] },
      { id: "dev-blank", name: " ", entityIds: [] },
    ],
    4,
  );

  // 名前は name_by_user → name → 型番 → id の順（空白だけの物は、無いとする）。名前の順に並べる
  expect(home.devices()).toEqual([
    {
      id: "dev-blank",
      name: "dev-blank",
      manufacturer: null,
      model: null,
      cameraEntityIds: [],
      switchEntityIds: [],
    },
    {
      id: "dev-gate",
      name: "G-200",
      manufacturer: null,
      model: "G-200",
      cameraEntityIds: ["camera.gate"],
      switchEntityIds: [],
    },
    {
      id: "dev-living",
      name: "居間のカメラ",
      manufacturer: "Acme",
      model: "C-1",
      cameraEntityIds: ["camera.living_room", "camera.living_wide"],
      switchEntityIds: [],
    },
    {
      id: "dev-lamp",
      name: "照明",
      manufacturer: null,
      model: null,
      cameraEntityIds: [],
      switchEntityIds: ["light.fake_lamp", "switch.lamp_power"],
    },
  ]);
  // カメラは、機器とは別に、いつもどおり届く
  expect(home.cameras().map((camera) => camera.entityId)).toEqual([
    "camera.living_room",
    "camera.gate",
  ]);
  // 登録簿のほかの所は出さない
  expect(JSON.stringify(changes)).not.toContain("config_entries");
  // 渡した一覧を書き換えても、中は変わらない
  home.devices()[0]?.cameraEntityIds.push("camera.nowhere");
  home.devices()[0]?.switchEntityIds.push("light.nowhere");
  expect(home.devices()[0]?.cameraEntityIds).toEqual([]);
  expect(home.devices()[0]?.switchEntityIds).toEqual([]);
});

test("機器: 一覧が変わった時にだけ、1 度知らせる。登録簿の知らせが続いても、まとめて読む", async () => {
  const { ha, home, changes } = await withDevices([LIVING_DEVICE, GATE_DEVICE]);
  const seen = changes.length;

  // 一覧に出ない所だけが変わった（カメラでも照明でもスイッチでもないエンティティ・止めてあるカメラ・機器に入っていないカメラ）
  ha.setDevices([
    { ...LIVING_DEVICE, entityIds: [...LIVING_DEVICE.entityIds, "binary_sensor.living_door"] },
    { ...GATE_DEVICE, disabledEntityIds: ["camera.gate_sub"] },
  ]);
  ha.setCameras([LIVING, GATE, { entityId: "camera.yard", name: "庭" }]);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(changes.length).toBe(seen + 1);
  // （1 つ目は、カメラの一覧が変わった知らせ）
  expect(changes.at(-1)?.cameras).toHaveLength(3);

  // 続けて変える。最後の形を、1 度だけ知らせる
  ha.setDevices([{ ...LIVING_DEVICE, nameByUser: "リビング" }, GATE_DEVICE]);
  ha.setDevices([
    { ...LIVING_DEVICE, nameByUser: "リビング" },
    { ...GATE_DEVICE, entityIds: ["camera.gate", "camera.yard"] },
  ]);
  ha.setDevices([
    { ...LIVING_DEVICE, nameByUser: "リビング" },
    { ...GATE_DEVICE, entityIds: ["camera.gate", "camera.yard"] },
    { id: "dev-new", name: "New", entityIds: [] },
  ]);
  await until(() => home.devices().length === 3, "増えた機器が届く");
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(changes.length).toBe(seen + 2);
  expect(
    changes.at(-1)?.devices.map((device) => `${device.name}:${device.cameraEntityIds.join(",")}`),
  ).toEqual([
    "G-200:camera.gate,camera.yard",
    "New:",
    "リビング:camera.living_room,camera.living_wide",
  ]);

  ha.setDevices([]);
  await until(() => changes.length === seen + 3, "機器が無くなったことを知らせる");
  expect(home.devices()).toEqual([]);
  expect(changes.every((change) => change.status === "connected")).toBe(true);
});

test("機器: 登録簿を読めないトークンでも、カメラは使え、つながりは connected。機器は空のまま", async () => {
  const ha = await startHa({ devices: [LIVING_DEVICE], denyRegistry: true });
  const { home } = await connected(ha);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(home.status).toBe("connected");
  expect(home.devices()).toEqual([]);
  expect(home.cameras()).toHaveLength(2);

  // 登録簿の知らせが来て読み直しても、ログは 1 行だけ
  ha.setDevices([GATE_DEVICE]);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(home.devices()).toEqual([]);
  const warned = logs.flatMap((log) => log.mock.calls.map(String));
  expect(warned.filter((line) => line.includes("登録簿"))).toEqual([
    expect.stringContaining("unauthorized"),
  ]);

  const again = await startWebRtc(home);
  await until(() => again.events.length === 2, "WebRTC も使える");
  await again.session.close();
});

test("機器: つなぎ直すと、登録簿を読み直し、また購読する", async () => {
  const { ha, home, changes } = await withDevices([LIVING_DEVICE]);

  // 切った HA は、すぐ相手を忘れるので、この変わりは知らせでは届かない（読み直した時にだけ分かる）
  ha.dropConnections();
  ha.setDevices([{ ...LIVING_DEVICE, nameByUser: "玄関" }]);
  await until(() => home.devices()[0]?.name === "玄関", "つなぎ直して読み直す");
  expect(home.status).toBe("connected");

  // つなぎ直した後も、登録簿の知らせが届く
  const seen = changes.length;
  ha.setDevices([{ ...LIVING_DEVICE, nameByUser: "勝手口" }]);
  await until(() => home.devices()[0]?.name === "勝手口", "知らせで読み直す");
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(changes.length).toBe(seen + 1);
});

test("機器: HA が止まっても、最後の一覧を持ち、戻った HA の一覧に入れ替わる", async () => {
  const { ha, home } = await withDevices([LIVING_DEVICE, GATE_DEVICE]);
  const list = home.devices();

  await ha.stop();
  await until(() => home.status === "unreachable", "unreachable");
  expect(home.devices()).toEqual(list);

  await startHa({ port: ha.port, devices: [GATE_DEVICE] });
  await until(() => home.status === "connected", "つなぎ直す", 4_000);
  await until(() => home.devices().length === 1, "新しい一覧が届く");
  expect(home.devices()[0]?.id).toBe("dev-gate");
});

test("機器: stop の後は、登録簿の知らせが来ても読まず、知らせない", async () => {
  const { ha, home, changes } = await withDevices([LIVING_DEVICE]);
  ha.setDevices([GATE_DEVICE]);
  // 知らせが届き、読み直しを待っている間に止める
  await Bun.sleep(REGISTRY_DELAY_MS / 4);
  home.stop();
  const before = changes.length;
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(changes).toHaveLength(before);
  expect(home.devices()[0]?.id).toBe("dev-living");
});

// --- 照明とスイッチ ---

const LAMP: FakeSwitchEntity = { entityId: "light.living_room", name: "居間の照明" };
const FAN: FakeSwitchEntity = { entityId: "switch.fan", name: "扇風機", state: "on" };

/** 照明とスイッチの知らせ（onSwitchesChange）が来るたびに、その時の様子を残す。 */
function watchSwitches(home: HomeAssistant) {
  const seen: { status: string; switches: HomeAssistantSwitch[] }[] = [];
  home.onSwitchesChange(() => seen.push({ status: home.status, switches: home.switches() }));
  return seen;
}

/** 照明かスイッチの、いまの様子（`点いている`・`消えている`・`使えない`）。 */
function switchState(home: HomeAssistant, entityId: string): string | undefined {
  const item = home.switches().find((candidate) => candidate.entityId === entityId);
  if (item === undefined) return undefined;
  return item.available ? (item.on ? "点いている" : "消えている") : "使えない";
}

/** 照明とスイッチのある HA につなぎ、一覧が届くまで待つ。 */
async function withSwitches(switches: FakeSwitchEntity[]) {
  const ha = await startHa({ switches });
  const side = await connected(ha);
  await until(() => side.home.switches().length === switches.length, "照明とスイッチが届く");
  return { ha, ...side };
}

test("照明とスイッチ: light.*・switch.* だけを、名前の順の一覧にする。属性は出さない", async () => {
  const { home, changes } = await withSwitches([
    LAMP,
    FAN,
    { entityId: "light.porch", name: "", state: "unavailable" },
    { entityId: "switch.heater", name: "ヒーター", state: "unknown" },
  ]);
  // friendly_name が無い（空の）物は、エンティティを名前にする。使えない物は、点いていない
  expect(home.switches()).toEqual([
    { entityId: "light.porch", name: "light.porch", available: false, on: false },
    { entityId: "switch.heater", name: "ヒーター", available: false, on: false },
    { entityId: "light.living_room", name: "居間の照明", available: true, on: false },
    { entityId: "switch.fan", name: "扇風機", available: true, on: true },
  ]);
  const exposed = JSON.stringify([home.switches(), home.cameras(), changes]);
  for (const hidden of ["color_mode", "supported", "sensor."]) {
    expect(exposed).not.toContain(hidden);
  }
  // カメラの一覧には入らない
  expect(home.cameras().map((camera) => camera.entityId)).toEqual([
    "camera.living_room",
    "camera.gate",
  ]);
  // 渡した一覧を書き換えても、中は変わらない
  const copy = home.switches();
  copy.pop();
  if (copy[0] !== undefined) copy[0].on = true;
  expect(home.switches()).toHaveLength(4);
  expect(home.switches()[0]?.on).toBe(false);
});

test("照明とスイッチ: 一覧（点いているか・使えるか・名前・増減）か、つながりが変わった時にだけ、onSwitchesChange で知らせる。onChange では知らせない", async () => {
  const { ha, home, changes } = await withSwitches([LAMP, FAN]);
  const seen = watchSwitches(home);
  const before = changes.length;

  ha.setState(LAMP.entityId, "on");
  await until(() => seen.length === 1, "点いたことを知らせる");
  expect(switchState(home, LAMP.entityId)).toBe("点いている");
  ha.setState(FAN.entityId, "unavailable");
  await until(() => seen.length === 2, "使えなくなったことを知らせる");
  expect(seen[1]?.switches.map((item) => `${item.entityId}:${item.available}:${item.on}`)).toEqual([
    "light.living_room:true:true",
    "switch.fan:false:false",
  ]);
  // 消えた物と、名前の変わった物（HA は、変わった物ごとに知らせることがある）
  ha.setSwitches([{ ...LAMP, name: "リビング", state: "on" }]);
  await until(
    () =>
      seen
        .at(-1)
        ?.switches.map((item) => item.name)
        .join() === "リビング",
    "名前と増減を知らせる",
  );
  expect(home.switches()).toEqual([
    { entityId: "light.living_room", name: "リビング", available: true, on: true },
  ]);
  const renamed = seen.length;

  // カメラが変わっても、照明とスイッチの知らせは来ない。照明とスイッチが変わっても、onChange は来ない
  ha.setState(GATE.entityId, "unavailable");
  await until(() => changes.length === before + 1, "カメラが変わったことを知らせる");
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(seen).toHaveLength(renamed);
  expect(changes).toHaveLength(before + 1);

  // つながりが変わった時は、両方に知らせる。つなぎ直しても、一覧が同じなら、それだけ
  ha.dropConnections();
  await until(() => seen.length === renamed + 2 && home.status === "connected", "つなぎ直す");
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(seen.slice(renamed).map((change) => change.status)).toEqual(["unreachable", "connected"]);
  expect(seen.at(-1)?.switches).toEqual(home.switches());

  // 知らせた先が失敗しても、ほかの先には知らせる。stop の後は、知らせない
  home.onSwitchesChange(() => {
    throw new Error("知らせた先の失敗");
  });
  ha.setState(LAMP.entityId, "off");
  await until(() => seen.length === renamed + 3, "ほかの先に知らせる");
  home.stop();
  ha.setState(LAMP.entityId, "on");
  await Bun.sleep(50);
  expect(seen).toHaveLength(renamed + 3);
});

test("照明とスイッチ: turn で、HA の light.turn_on・switch.turn_off を呼ぶ。返った時には、一覧も変わっている", async () => {
  const { ha, home } = await withSwitches([LAMP, FAN]);
  const seen = watchSwitches(home);

  await home.turn(LAMP.entityId, true);
  expect(switchState(home, LAMP.entityId)).toBe("点いている");
  await home.turn(FAN.entityId, false);
  expect(switchState(home, FAN.entityId)).toBe("消えている");
  // 同じ様子にしても、HA には頼む（HA の様子は変わらないので、知らせは来ない）
  await home.turn(FAN.entityId, false);
  const lamp = { entity_id: LAMP.entityId };
  const fan = { entity_id: FAN.entityId };
  expect(ha.serviceCalls()).toEqual([
    { domain: "light", service: "turn_on", serviceData: {}, target: lamp },
    { domain: "switch", service: "turn_off", serviceData: {}, target: fan },
    { domain: "switch", service: "turn_off", serviceData: {}, target: fan },
  ]);
  expect(ha.switches().map((item) => item.state)).toEqual(["on", "off"]);
  await Bun.sleep(20);
  expect(seen).toHaveLength(2);
});

test("照明とスイッチ: 無い物・使えない物・つながっていない HA は、HA に頼まずに断る。HA が断ったら switch_failed", async () => {
  const unconfigured = createHomeAssistant({ retryMs: RETRY_MS });
  cleanups.push(() => unconfigured.stop());
  expect(await failureOf(unconfigured.turn(LAMP.entityId, true))).toBe(
    "home_assistant_unavailable",
  );

  const { ha, home } = await withSwitches([LAMP, { ...FAN, state: "unavailable" }]);
  expect(await failureOf(home.turn("light.nowhere", true))).toBe("switch_not_in_home_assistant");
  // カメラは、照明でもスイッチでもない
  expect(await failureOf(home.turn(LIVING.entityId, true))).toBe("switch_not_in_home_assistant");
  // HA は、使えない物への呼び出しを、黙って飛ばす（成功を返す）ので、頼まずに断る
  expect(await failureOf(home.turn(FAN.entityId, true))).toBe("switch_failed");
  expect(ha.serviceCalls()).toEqual([]);

  ha.failServices(true);
  const refused = await home.turn(LAMP.entityId, true).catch((error) => error);
  expect(refused).toBeInstanceOf(HomeAssistantError);
  expect(refused.code).toBe("switch_failed");
  expect(refused.message).toContain("home_assistant_error");
  expect(switchState(home, LAMP.entityId)).toBe("消えている");
  // 断るのをやめれば、また点けられる
  ha.failServices(false);
  await home.turn(LAMP.entityId, true);
  expect(switchState(home, LAMP.entityId)).toBe("点いている");
  expect(ha.serviceCalls()).toHaveLength(2);

  await ha.stop();
  await until(() => home.status === "unreachable", "unreachable");
  // 最後の一覧は持つが、操作できない
  expect(home.switches()).toHaveLength(2);
  expect(await failureOf(home.turn(LAMP.entityId, false))).toBe("home_assistant_unavailable");
  home.stop();
  expect(await failureOf(home.turn(LAMP.entityId, false))).toBe("home_assistant_unavailable");
});

// --- カメラの 1 枚 ---

test("カメラの 1 枚: HA の camera_proxy から、絵の中身を取る。取れない時は、訳を付けて断る", async () => {
  const ha = await startHa();
  const { home } = await connected(ha);
  const picture = fakeCameraPicture({ color: [200, 30, 30] });
  ha.setCameraSnapshot(LIVING.entityId, picture);

  expect(await home.cameraSnapshot(LIVING.entityId)).toEqual(picture);
  expect(ha.snapshotRequests()).toEqual([LIVING.entityId]);

  // HA に無いカメラは、HA に尋ねる前に断る
  expect(await failureOf(home.cameraSnapshot("camera.nowhere"))).toBe(
    "camera_not_in_home_assistant",
  );
  expect(ha.snapshotRequests()).toEqual([LIVING.entityId]);

  // HA が絵を出せない（カメラに届かないなど）
  ha.setCameraSnapshot(LIVING.entityId, null);
  expect(await failureOf(home.cameraSnapshot(LIVING.entityId))).toBe("camera_snapshot_failed");

  home.stop();
  expect(await failureOf(home.cameraSnapshot(LIVING.entityId))).toBe("home_assistant_unavailable");
});

// --- 首振り ---

/** RelativeMove も ContinuousMove もできるカメラ・ContinuousMove だけのカメラ。 */
const PTZ_LIVING: FakeCameraEntity = { ...LIVING, ptz: "relative" };
const PTZ_GATE: FakeCameraEntity = { ...GATE, ptz: "continuous" };

/** 首振りできるカメラ（entityId）の一覧。 */
function panTilts(home: HomeAssistant): string[] {
  return home
    .cameras()
    .filter((camera) => camera.panTilt)
    .map((camera) => camera.entityId);
}

/** 診断のログ（1 行ごと）。 */
function diagnosticsLogs(): string[] {
  return logs.flatMap((log) => log.mock.calls.map(String)).filter((line) => line.includes("診断"));
}

test("首振り: ONVIF のカメラは、診断のプロファイルに PTZ があれば panTilt（AbsoluteMove もあれば panTiltHome）。動かし方に合わせて onvif.ptz を呼ぶ", async () => {
  const ha = await startHa({ cameras: [PTZ_LIVING, PTZ_GATE, GARAGE] });
  const { home, changes } = connect(ha.url);
  await until(() => panTilts(home).length === 2, "首振りできると分かる");

  expect(home.cameras()).toEqual([
    {
      entityId: "camera.garage",
      name: "camera.garage",
      available: true,
      panTilt: false,
      panTiltHome: false,
    },
    {
      entityId: "camera.living_room",
      name: "居間",
      available: true,
      panTilt: true,
      panTiltHome: true,
    },
    { entityId: "camera.gate", name: "門", available: true, panTilt: true, panTiltHome: false },
  ]);
  // 登録簿と診断の中身（設定の id・MAC・プロファイル）は、外へ出さない
  const exposed = JSON.stringify([home.cameras(), home.devices(), changes]);
  for (const hidden of ["onvif", "config_entry", "profile_1", "REDACTED", "#"]) {
    expect(exposed).not.toContain(hidden);
  }

  // RelativeMove のあるカメラは、RelativeMove で決まった幅だけ
  for (const direction of ["left", "right", "up", "down"] as const) {
    await home.panTilt(LIVING.entityId, direction);
  }
  // ContinuousMove だけのカメラは、少しの間だけ動かして止める（止めるのは HA）
  await home.panTilt(GATE.entityId, "right");
  await home.panTilt(GATE.entityId, "down");
  // 元の向きへは、AbsoluteMove に向きを渡さない（HA が真ん中へ動かす）
  await home.panTilt(LIVING.entityId, "home");
  const living = { entity_id: LIVING.entityId };
  const gate = { entity_id: GATE.entityId };
  const relative = { move_mode: "RelativeMove", distance: 0.1, speed: 0.5 };
  const continuous = { move_mode: "ContinuousMove", distance: 0.5, continuous_duration: 0.3 };
  expect(ha.serviceCalls()).toEqual([
    { domain: "onvif", service: "ptz", serviceData: { pan: "LEFT", ...relative }, target: living },
    { domain: "onvif", service: "ptz", serviceData: { pan: "RIGHT", ...relative }, target: living },
    { domain: "onvif", service: "ptz", serviceData: { tilt: "UP", ...relative }, target: living },
    { domain: "onvif", service: "ptz", serviceData: { tilt: "DOWN", ...relative }, target: living },
    { domain: "onvif", service: "ptz", serviceData: { pan: "RIGHT", ...continuous }, target: gate },
    { domain: "onvif", service: "ptz", serviceData: { tilt: "DOWN", ...continuous }, target: gate },
    {
      domain: "onvif",
      service: "ptz",
      serviceData: { move_mode: "AbsoluteMove", speed: 1 },
      target: living,
    },
  ]);

  // 首振りできないカメラと、AbsoluteMove の無いカメラの元の向きは、HA に頼まずに断る
  expect(await failureOf(home.panTilt(GARAGE.entityId, "left"))).toBe("camera_cannot_pan_tilt");
  expect(await failureOf(home.panTilt(GATE.entityId, "home"))).toBe("camera_cannot_pan_tilt");
  expect(ha.serviceCalls()).toHaveLength(7);
  expect(diagnosticsLogs()).toEqual([]);
});

test("首振り: 無いカメラ・つながっていない HA は断る", async () => {
  const unconfigured = createHomeAssistant({ retryMs: RETRY_MS });
  cleanups.push(() => unconfigured.stop());
  expect(await failureOf(unconfigured.panTilt(LIVING.entityId, "left"))).toBe(
    "home_assistant_unavailable",
  );

  const ha = await startHa({ cameras: [PTZ_LIVING] });
  const { home } = connect(ha.url);
  await until(() => panTilts(home).length === 1, "首振りできると分かる");
  expect(await failureOf(home.panTilt("camera.nowhere", "left"))).toBe(
    "camera_not_in_home_assistant",
  );

  await ha.stop();
  await until(() => home.status === "unreachable", "unreachable");
  // 最後の一覧は持つが、動かせない
  expect(panTilts(home)).toEqual([LIVING.entityId]);
  expect(await failureOf(home.panTilt(LIVING.entityId, "left"))).toBe("home_assistant_unavailable");
  home.stop();
  expect(await failureOf(home.panTilt(LIVING.entityId, "left"))).toBe("home_assistant_unavailable");
});

test("首振り: HA が断ったら camera_pan_tilt_failed（HA の言葉は、ログのために残す）", async () => {
  const ha = await startHa({ cameras: [PTZ_LIVING] });
  const { home } = connect(ha.url);
  await until(() => panTilts(home).length === 1, "首振りできると分かる");

  ha.failServices(true);
  const refused = await home.panTilt(LIVING.entityId, "up").catch((error) => error);
  expect(refused).toBeInstanceOf(HomeAssistantError);
  expect(refused.code).toBe("camera_pan_tilt_failed");
  expect(refused.message).toContain("home_assistant_error");

  // 断るのをやめれば、また動かせる
  ha.failServices(false);
  await home.panTilt(LIVING.entityId, "up");
  expect(ha.serviceCalls()).toHaveLength(2);
});

test("首振り: 診断を読めない（管理者でないトークン）時は、首振りできないとし、ほかは使える。ログは 1 行だけ", async () => {
  const ha = await startHa({ cameras: [PTZ_LIVING, GATE], denyDiagnostics: true });
  const { home } = await connected(ha);
  await until(() => diagnosticsLogs().length === 1, "ログに書く");
  expect(home.status).toBe("connected");
  expect(panTilts(home)).toEqual([]);
  expect(await failureOf(home.panTilt(LIVING.entityId, "left"))).toBe("camera_cannot_pan_tilt");
  expect(ha.serviceCalls()).toEqual([]);

  // 登録簿の知らせで読み直しても、ログは増えない
  ha.setDevices([{ id: "dev-living", name: "Living", entityIds: [LIVING.entityId] }]);
  await until(() => home.devices().length === 1, "機器の一覧が届く");
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(diagnosticsLogs()).toEqual([expect.stringContaining("403")]);

  // カメラは、それでも映せる
  const again = await startWebRtc(home);
  await until(() => again.events.length === 2, "WebRTC も使える");
  await again.session.close();
});

test("首振り: 登録簿を読めない時も、首振りできないとする（ONVIF のカメラか分からない）", async () => {
  const ha = await startHa({ cameras: [PTZ_LIVING], denyRegistry: true });
  const { home } = await connected(ha);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(home.status).toBe("connected");
  expect(panTilts(home)).toEqual([]);
  expect(diagnosticsLogs()).toEqual([]);
});

test("首振り: HA で首振りできるようになった・できなくなった時に、知らせる", async () => {
  const ha = await startHa();
  const { home, changes } = await connected(ha);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  const seen = changes.length;

  ha.setCameras([PTZ_LIVING, GATE]);
  await until(() => changes.length === seen + 1, "首振りできるようになったことを知らせる");
  expect(changes.at(-1)?.cameras.map((camera) => `${camera.entityId}:${camera.panTilt}`)).toEqual([
    "camera.living_room:true",
    "camera.gate:false",
  ]);

  ha.setCameras([LIVING, GATE]);
  await until(() => changes.length === seen + 2, "首振りできなくなったことを知らせる");
  expect(panTilts(home)).toEqual([]);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(changes).toHaveLength(seen + 2);
  expect(changes.every((change) => change.status === "connected")).toBe(true);
});

test("首振り: つなぎ直すと、確かめ直す", async () => {
  const ha = await startHa({ cameras: [LIVING, GATE] });
  const { home } = await connected(ha);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(panTilts(home)).toEqual([]);

  // 切った HA は、すぐ相手を忘れるので、この変わりは知らせでは届かない（つなぎ直して読み直した時にだけ分かる）
  ha.dropConnections();
  ha.setCameras([PTZ_GATE, LIVING]);
  await until(() => panTilts(home).length === 1, "つなぎ直して確かめ直す");
  expect(home.status).toBe("connected");
  await home.panTilt(GATE.entityId, "left");
  expect(ha.serviceCalls()).toEqual([
    {
      domain: "onvif",
      service: "ptz",
      serviceData: {
        pan: "LEFT",
        move_mode: "ContinuousMove",
        distance: 0.5,
        continuous_duration: 0.3,
      },
      target: { entity_id: GATE.entityId },
    },
  ]);
});

test("首振り: ONVIF のカメラが使えるようになったら、確かめ直す（登録簿の知らせが来なくても）", async () => {
  const ha = await startHa({ cameras: [{ ...PTZ_LIVING, state: "unavailable" }] });
  const { home } = connect(ha.url);
  await until(() => panTilts(home).length === 1, "首振りできると分かる");

  // 動かし方だけが変わった（登録簿は変わらないので、知らせは来ない）。使えるようになった時に、読み直す
  ha.setCameras([{ ...PTZ_LIVING, ptz: "continuous", state: "unavailable" }]);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  await home.panTilt(LIVING.entityId, "up");
  ha.setState(LIVING.entityId, "idle");
  await until(() => home.cameras()[0]?.available === true, "使えるようになる");
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  await home.panTilt(LIVING.entityId, "up");
  expect(ha.serviceCalls().map((call) => call.serviceData.move_mode)).toEqual([
    "RelativeMove",
    "ContinuousMove",
  ]);
});

test("首振り: stop の後は、届いた診断を使わず、知らせない", async () => {
  const ha = await startHa({ cameras: [LIVING] });
  const { home, changes } = await connected(ha);
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  ha.setCameras([PTZ_LIVING]);
  // 知らせが届き、読み直しを待っている間に止める
  await Bun.sleep(REGISTRY_DELAY_MS / 4);
  home.stop();
  const before = changes.length;
  await Bun.sleep(REGISTRY_DELAY_MS * 5);
  expect(changes).toHaveLength(before);
  expect(panTilts(home)).toEqual([]);
});

// --- WebRTC ---

test("WebRTC: answer と候補を取り次ぎ（startWebRtc が返った後で）、close で HA の側も閉じる", async () => {
  const ha = await startHa();
  const { home } = await connected(ha);
  const { session, events, early } = await startWebRtc(home);
  await until(() => events.length === 2, "answer と候補が届く");

  expect(early).toEqual([]);
  expect(events).toEqual([
    { type: "answer", answer: CANNED_ANSWER },
    {
      type: "candidate",
      candidate: {
        candidate: "candidate:1 1 udp 2130706431 127.0.0.1 50000 typ host",
        sdpMid: "0",
        sdpMLineIndex: 0,
      },
    },
  ]);
  expect(ha.sessions()).toMatchObject([
    { entityId: LIVING.entityId, offer: "v=0\r\ncomu-offer\r\n", closed: false },
  ]);

  await session.close();
  expect(ha.openSessions).toBe(0);
  await session.close();
  // 閉じた後は、HA がつながりを切っても、何も届かない
  ha.dropConnections();
  await until(() => home.status === "connected" && ha.connections === 1, "つなぎ直す");
  expect(events).toHaveLength(2);
});

test("WebRTC: 始めてすぐ閉じれば、届いていた物も渡さない", async () => {
  const ha = await startHa();
  const { home } = await connected(ha);
  const events: WebRtcEvent[] = [];
  const session = await home.startWebRtc(LIVING.entityId, "v=0", (event) => events.push(event));
  await session.close();
  await Bun.sleep(30);
  expect(events).toEqual([]);
  expect(ha.openSessions).toBe(0);
});

test("WebRTC: 始められない時は、訳を付けて断る", async () => {
  const ha = await startHa({ cameras: [LIVING, { ...GATE, webrtc: false }] });
  const { home } = await connected(ha);

  expect(await failureOf(home.startWebRtc("camera.nowhere", "v=0", () => {}))).toBe(
    "camera_not_in_home_assistant",
  );
  const refused = await home.startWebRtc(GATE.entityId, "v=0", () => {}).catch((e) => e);
  expect(refused).toBeInstanceOf(HomeAssistantError);
  expect(refused.code).toBe("camera_stream_failed");
  // HA の言葉は、ログのために残す
  expect(refused.message).toContain("does not support WebRTC");

  // comu の一覧にはあるが、HA では、もう無い（消えた知らせが、まだ届いていない）
  ha.setCameras([{ ...GATE, webrtc: false }]);
  expect(await failureOf(home.startWebRtc(LIVING.entityId, "v=0", () => {}))).toBe(
    "camera_stream_failed",
  );
  expect(ha.sessions()).toEqual([]);

  await ha.stop();
  await until(() => home.status === "unreachable", "unreachable");
  expect(await failureOf(home.startWebRtc(LIVING.entityId, "v=0", () => {}))).toBe(
    "home_assistant_unavailable",
  );
});

test("WebRTC: 途中で HA が断ったら、error を 1 度だけ渡し、HA の側も閉じる", async () => {
  const ha = await startHa();
  const { home } = await connected(ha);
  const { session, events } = await startWebRtc(home);
  await until(() => events.length === 2, "answer と候補が届く");
  const [opened] = ha.sessions();

  ha.failSession(opened?.sessionId ?? "", "camera went away");
  await until(() => events.length === 3, "error が届く");
  expect(events[2]).toEqual({
    type: "error",
    code: "webrtc_offer_failed",
    message: "camera went away",
  });
  await until(() => ha.openSessions === 0, "HA の側も閉じる");

  ha.dropConnections();
  await until(() => home.status === "connected" && ha.connections === 1, "つなぎ直す");
  expect(events).toHaveLength(3);
  await session.close();
});

test("WebRTC: HA とのつながりが切れたら、開いていたつなぎに error を 1 度だけ渡す", async () => {
  const ha = await startHa();
  const { home } = await connected(ha);
  const first = await startWebRtc(home);
  const second = await startWebRtc(home, GATE.entityId);
  await until(() => first.events.length === 2 && second.events.length === 2, "answer まで届く");
  const throwing = await home.startWebRtc(LIVING.entityId, "v=0", () => {
    throw new Error("受けた先の失敗");
  });

  ha.dropConnections();
  await until(() => home.status === "connected" && ha.connections === 1, "つなぎ直す");
  for (const { events } of [first, second]) {
    expect(events.slice(2)).toEqual([
      { type: "error", code: "home_assistant_disconnected", message: expect.any(String) },
    ]);
  }
  expect(ha.openSessions).toBe(0);
  await first.session.close();
  await second.session.close();
  await throwing.close();

  // つなぎ直した後は、また始められる
  const again = await startWebRtc(home);
  await until(() => again.events.length === 2, "answer まで届く");
  await again.session.close();
});

test("stop で、つながりを閉じ、開いていたつなぎを error で終え、もう、つながない", async () => {
  const ha = await startHa();
  const { home, changes } = await connected(ha);
  const { events } = await startWebRtc(home);
  await until(() => events.length === 2, "answer まで届く");
  const before = changes.length;

  home.stop();
  expect(events.slice(2)).toEqual([
    { type: "error", code: "home_assistant_disconnected", message: expect.any(String) },
  ]);
  await until(() => ha.connections === 0, "切れる");
  await Bun.sleep(100);
  expect(ha.connections).toBe(0);
  expect(changes).toHaveLength(before);
  expect(await failureOf(home.startWebRtc(LIVING.entityId, "v=0", () => {}))).toBe(
    "home_assistant_unavailable",
  );
  home.stop();
});

// --- 天気 ---

const DAILY: FakeForecast[] = [
  {
    datetime: "2026-12-02T03:00:00+00:00",
    condition: "rainy",
    temperature: 14.5,
    templow: 6,
    precipitation: 3.2,
    wind_speed: 18,
    humidity: 70,
  },
  { datetime: "2026-12-03T03:00:00+00:00", condition: "sunny", temperature: 12, templow: 4 },
];
const HOURLY: FakeForecast[] = [
  {
    datetime: "2026-12-02T01:00:00+00:00",
    condition: "cloudy",
    temperature: 9.5,
    precipitation: 0,
    precipitation_probability: 20,
    wind_speed: 7.2,
  },
];
const HOME_WEATHER: FakeWeatherEntity = {
  entityId: "weather.home",
  name: "家の天気",
  condition: "partlycloudy",
  temperature: 11.5,
  daily: DAILY,
  hourly: HOURLY,
};
const SUN = {
  state: "below_horizon" as const,
  nextRising: "2026-12-02T21:33:00+00:00",
  nextSetting: "2026-12-03T07:28:00+00:00",
};

test("天気: weather.* を、名前の順の一覧にする。増減・名前・使えるかが変わった時にだけ知らせる", async () => {
  const ha = await startHa({
    weathers: [
      HOME_WEATHER,
      { entityId: "weather.away", name: "いなか", condition: "unavailable" },
    ],
  });
  const { home, changes } = connect(ha.url);
  await until(() => home.weatherSources().length === 2, "天気の一覧が届く");
  expect(home.weatherSources()).toEqual([
    { entityId: "weather.away", name: "いなか", available: false },
    { entityId: "weather.home", name: "家の天気", available: true },
  ]);
  // カメラの一覧には、入らない
  expect(home.cameras().map((camera) => camera.entityId)).toEqual([LIVING.entityId, GATE.entityId]);

  // 天気の言葉（状態）が変わっただけでは、知らせない。使えなくなったら、知らせる
  const seen = changes.length;
  ha.setState("weather.home", "rainy");
  ha.setState("weather.home", "unavailable");
  await until(() => changes.length === seen + 1, "使えなくなったことを知らせる");
  expect(home.weatherSources()[1]).toMatchObject({ available: false });

  ha.setWeathers([HOME_WEATHER]);
  await until(() => home.weatherSources().length === 1, "減ったことを知らせる");
  expect(home.weatherSources()).toEqual([
    { entityId: "weather.home", name: "家の天気", available: true },
  ]);
});

test("天気: 予報は、頼まれた時に HA に尋ね（日ごとと時間ごと）、単位をそろえて渡す。属性は出さない", async () => {
  const ha = await startHa({ weathers: [HOME_WEATHER], sun: SUN, timeZone: "Asia/Tokyo" });
  const { home } = connect(ha.url);
  await until(() => home.weatherSources().length === 1, "天気の一覧が届く");
  // 一覧を読むだけでは、予報を尋ねない
  expect(ha.serviceCalls()).toEqual([]);

  // 時計の名前は、つながった後に、別に読む（届くまでは null）
  let forecast = await home.weatherForecast("weather.home");
  for (let tries = 0; tries < 100 && forecast.timeZone === null; tries++) {
    await Bun.sleep(5);
    forecast = await home.weatherForecast("weather.home");
  }
  expect(forecast).toEqual({
    entityId: "weather.home",
    name: "家の天気",
    timeZone: "Asia/Tokyo",
    current: { condition: "partlycloudy", temperature: 11.5 },
    daily: [
      {
        datetime: "2026-12-02T03:00:00+00:00",
        condition: "rainy",
        temperature: 14.5,
        templow: 6,
        precipitationProbability: null,
        precipitation: 3.2,
        windSpeed: 5,
      },
      {
        datetime: "2026-12-03T03:00:00+00:00",
        condition: "sunny",
        temperature: 12,
        templow: 4,
        precipitationProbability: null,
        precipitation: null,
        windSpeed: null,
      },
    ],
    hourly: [
      {
        datetime: "2026-12-02T01:00:00+00:00",
        condition: "cloudy",
        temperature: 9.5,
        templow: null,
        precipitationProbability: 20,
        precipitation: 0,
        windSpeed: 2,
      },
    ],
    sun: {
      aboveHorizon: false,
      nextRising: "2026-12-02T21:33:00+00:00",
      nextSetting: "2026-12-03T07:28:00+00:00",
    },
  });
  expect(JSON.stringify(forecast)).not.toContain("attribution");
  const calls = ha.serviceCalls().slice(-2);
  expect(
    calls.map((call) => `${call.domain}.${call.service}:${call.serviceData.type}`).sort(),
  ).toEqual(["weather.get_forecasts:daily", "weather.get_forecasts:hourly"]);
  expect(calls[0]?.target).toEqual({ entity_id: "weather.home" });
});

test("天気: 出せる予報だけを尋ねる。日の出（sun.sun）が無ければ null", async () => {
  const ha = await startHa({ weathers: [{ ...HOME_WEATHER, hourly: null }] });
  const { home } = connect(ha.url);
  await until(() => home.weatherSources().length === 1, "天気の一覧が届く");
  const forecast = await home.weatherForecast("weather.home");
  expect(forecast.daily).toHaveLength(2);
  expect(forecast.hourly).toEqual([]);
  expect(forecast.sun).toBeNull();
  expect(ha.serviceCalls().map((call) => call.serviceData.type)).toEqual(["daily"]);
});

test("天気: 無い天気・天気でないエンティティ・つながっていない HA・HA が断った時は、訳を付けて断る", async () => {
  const unconfigured = createHomeAssistant({ retryMs: RETRY_MS });
  cleanups.push(() => unconfigured.stop());
  expect(unconfigured.weatherSources()).toEqual([]);
  expect(await failureOf(unconfigured.weatherForecast("weather.home"))).toBe(
    "home_assistant_unavailable",
  );

  const ha = await startHa({ weathers: [HOME_WEATHER] });
  const { home } = connect(ha.url);
  await until(() => home.weatherSources().length === 1, "天気の一覧が届く");
  expect(await failureOf(home.weatherForecast("weather.nowhere"))).toBe(
    "weather_not_in_home_assistant",
  );
  expect(await failureOf(home.weatherForecast(LIVING.entityId))).toBe(
    "weather_not_in_home_assistant",
  );
  expect(ha.serviceCalls()).toEqual([]);

  ha.failServices(true);
  const refused = await home.weatherForecast("weather.home").catch((error) => error);
  expect(refused).toBeInstanceOf(HomeAssistantError);
  expect(refused.code).toBe("weather_forecast_failed");
  expect(refused.message).toContain("home_assistant_error");
  ha.failServices(false);
  expect((await home.weatherForecast("weather.home")).daily).toHaveLength(2);

  // HA が止まっても、最後の一覧は持つ。予報は、断る
  await ha.stop();
  await until(() => home.status === "unreachable", "切れたことに気づく");
  expect(home.weatherSources()).toHaveLength(1);
  expect(await failureOf(home.weatherForecast("weather.home"))).toBe("home_assistant_unavailable");
});

// --- ニュースのフィード（feedreader） ---

const TOP_FEED = {
  entityId: "event.top_news",
  name: "主なニュース",
  url: "https://news.example/top.xml",
  entries: [{ title: "前からある記事", summary: "<p>説明</p>", link: "https://news.example/a" }],
};
const SPORTS_FEED = {
  entityId: "event.sports",
  name: "スポーツ",
  url: "https://news.example/sports.xml",
};

/** 届いた記事を集める。 */
function collectHeadlines(home: HomeAssistant) {
  const headlines: HomeAssistantHeadline[] = [];
  home.onHeadlines((batch) => headlines.push(...batch));
  return headlines;
}

test("ニュース: feedreader のフィードを、名前の順の一覧にし、つながると、いちばん新しい記事を渡す", async () => {
  const ha = await startHa({ feeds: [TOP_FEED, { ...SPORTS_FEED, state: "unavailable" }] });
  const { home, changes } = connect(ha.url);
  const headlines = collectHeadlines(home);
  await until(() => home.newsFeeds().length === 2, "フィードの一覧が届く");
  expect(home.newsFeeds()).toEqual([
    { entityId: "event.sports", name: "スポーツ", available: false },
    { entityId: "event.top_news", name: "主なニュース", available: true },
  ]);
  await until(() => headlines.length === 1, "いちばん新しい記事が届く");
  // 決めた所だけ（リンクは渡さない）。エンティティからは、書いた所と時は分からない
  expect(headlines).toEqual([
    {
      feedEntityId: "event.top_news",
      title: "前からある記事",
      description: "<p>説明</p>",
      source: null,
      publishedAt: null,
    },
  ]);
  // 使えるようになると、一覧が変わったことを知らせる
  const seen = changes.length;
  ha.setState("event.sports", "unknown");
  await until(() => changes.length > seen, "使えるようになったことを知らせる");
  expect(home.newsFeeds()[0]).toMatchObject({ available: true });
});

test("ニュース: 新しい記事は、HA の知らせから 1 つずつ届く（どのフィードかは、機器の URL で見分ける）", async () => {
  const ha = await startHa({ feeds: [TOP_FEED, SPORTS_FEED], devices: [LIVING_DEVICE] });
  const { home } = connect(ha.url);
  const headlines = collectHeadlines(home);
  await until(() => home.devices().length === 1, "登録簿を読む");
  await until(() => headlines.length === 1, "前からある記事が届く");
  headlines.length = 0;

  ha.publishFeed("event.sports", [
    {
      title: "新しい記事",
      summary: "<ol><li>関わりのある記事</li></ol>",
      source: "作り物新聞",
      published: "Tue, 02 Dec 2026 01:00:00 GMT",
      link: "https://news.example/b",
    },
    { title: "その前の記事" },
  ]);
  await until(() => headlines.length === 3, "知らせの 2 つと、エンティティの 1 つが届く");
  expect(headlines).toContainEqual({
    feedEntityId: "event.sports",
    title: "新しい記事",
    description: "<ol><li>関わりのある記事</li></ol>",
    source: "作り物新聞",
    publishedAt: "2026-12-02T01:00:00.000Z",
  });
  expect(headlines).toContainEqual({
    feedEntityId: "event.sports",
    title: "その前の記事",
    description: null,
    source: null,
    publishedAt: null,
  });
  expect(headlines.filter((headline) => headline.title === "新しい記事")).toHaveLength(2);
  expect(JSON.stringify(headlines)).not.toContain("https://news.example/b");
});

test("ニュース: 知らせを受けられないトークンでも、いちばん新しい記事は届く。ログは 1 行だけ", async () => {
  const ha = await startHa({ feeds: [TOP_FEED], denyFeedreaderEvents: true });
  const { home } = connect(ha.url);
  const headlines = collectHeadlines(home);
  await until(() => headlines.length === 1, "前からある記事が届く");
  await until(
    () => logs[1]?.mock.calls.some((call) => String(call[0]).includes("feedreader")) ?? false,
    "受けられないことをログに書く",
  );
  ha.publishFeed("event.top_news", [{ title: "新しい記事" }, { title: "その前の記事" }]);
  await until(() => headlines.length === 2, "エンティティから、いちばん新しい記事が届く");
  expect(headlines[1]).toMatchObject({ title: "新しい記事", feedEntityId: "event.top_news" });
  await Bun.sleep(50);
  expect(headlines).toHaveLength(2);
  const warned = logs[1]?.mock.calls.filter((call) => String(call[0]).includes("feedreader"));
  expect(warned).toHaveLength(1);
});
