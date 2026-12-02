// 開発の Home Assistant（HA）を、手を使わずに使える所まで整える（開発専用。本番と k3s では使わない）。
// devcontainer の postCreateCommand（post-create.sh）が走らせる。何度走らせてもよい（済んでいる事は、しない）。
//
//   1. HA の初めの設定（持ち主のアカウント・地域・分析・連携）。持ち主のパスワードは、ここでランダムに作り、
//      .devcontainer/data/comu-dev/homeassistant-owner.json に置く（git には入らない。画面には出さない）。
//   2. comu の api が使う「長期間有効なアクセストークン」を作り、.env の HOME_ASSISTANT_TOKEN に入れる
//      （もう入っていて、HA が受け付ける時は、作らない）。
//   3. 仮想のカメラ（compose の camera。作り物の ONVIF のカメラで、首を振れる）を、HA の ONVIF の連携で足す
//      （camera.comu_dev_camera。名前は「テスト用 カメラ」）。前の形（generic カメラ）は、消して足し直す。
//   4. 天気（鍵の要らない Met.no の連携）を足す。HA の家の場所が入っていなければ（緯度・経度が 0）、東京にする
//      （日の出・日の入りが、HA の家の場所から決まるため）。Met.no の連携が、もうあれば、足さない。
//   5. ニュースのフィード（HA の feedreader の連携。Google ニュースの主なニュース）を足す。feedreader の連携が、
//      1 つでもあれば、足さない。
//
// 使い方: bun .devcontainer/homeassistant/setup.ts [.env の場所]
// トークン・パスワードは、出力にも出さない。
import { chmod, mkdir } from "node:fs/promises";

const HA_URL = (process.env.HOME_ASSISTANT_URL ?? "http://homeassistant:8123").replace(/\/$/, "");
const ENV_FILE = process.argv[2] ?? "/comu/.env";
const STATE_DIR = "/comu/.devcontainer/data/comu-dev";
const OWNER_FILE = `${STATE_DIR}/homeassistant-owner.json`;
/** HA の認証で名乗る、クライアント（URL であれば良い。HA と同じ所にする） */
const CLIENT_ID = `${HA_URL}/`;
const OWNER_USERNAME = "comu-dev";
/** api 用に作るトークンの名前の頭（後に時刻が付く） */
const API_TOKEN_NAME = "comu の api（開発 ";
const CAMERA_ENTITY_ID = "camera.comu_dev_camera";
/** HA の名前は「機器の名前 エンティティの名前」（→「テスト用 カメラ」） */
const CAMERA_DEVICE_NAME = "テスト用";
const CAMERA_NAME = "カメラ";
/** 仮想のカメラ（compose の camera）の、ONVIF のつなぐ先 */
const CAMERA_HOST = process.env.COMU_DEV_CAMERA_HOST ?? "camera";
const CAMERA_PORT = Number(process.env.COMU_DEV_CAMERA_PORT ?? 8080);
/** HA の ONVIF の機器は、つなぐ先を、この形の configuration_url で持つ */
const CAMERA_URL = `http://${CAMERA_HOST}:${CAMERA_PORT}`;
/** compose の camera の ONVIF_USERNAME・ONVIF_PASSWORD と同じ（開発専用） */
const CAMERA_USERNAME = "comu-dev";
const CAMERA_PASSWORD = "comu-dev-camera-not-for-production";
/** HA の WebSocket の 1 つの問いを待つ長さ */
const CALL_TIMEOUT_MS = 30_000;
/** HA が立ち上がるのを待つ長さ（初めての起動は遅い） */
const WAIT_MS = 10 * 60_000;

type Owner = { username: string; password: string };
type Json = Record<string, unknown>;

function log(message: string) {
  console.log(`[homeassistant] ${message}`);
}

// ---------- HTTP と WebSocket ----------

async function request(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.token) headers.set("Authorization", `Bearer ${init.token}`);
  return fetch(`${HA_URL}${path}`, { ...init, headers });
}

async function json<T>(path: string, body: unknown, token?: string): Promise<T> {
  const res = await request(path, {
    method: "POST",
    token,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await safeText(res)}`);
  return (await res.json()) as T;
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}

/** 認可コードを、アクセストークン（短い物）に換える。 */
async function exchange(code: string): Promise<string> {
  const res = await request("/auth/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: CLIENT_ID, code }),
  });
  if (!res.ok) throw new Error(`/auth/token: HTTP ${res.status}`);
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("/auth/token: access_token が無い");
  return body.access_token;
}

type Socket = { call: <T = unknown>(message: Json) => Promise<T>; close: () => void };

/** HA の WebSocket の API につなぐ。トークンが断られたら null。 */
function connect(token: string): Promise<Socket | null> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${HA_URL.replace(/^http/, "ws")}/api/websocket`);
    let nextId = 1;
    const pending = new Map<
      number,
      { resolve: (v: unknown) => void; reject: (e: Error) => void }
    >();
    const socket: Socket = {
      // HA が答えない時（同じ名前のトークンを作ろうとした時など）に、止まったままにならないように、待つ長さを切る
      call: (message) =>
        new Promise((ok, fail) => {
          const id = nextId++;
          const timer = setTimeout(() => {
            pending.delete(id);
            fail(new Error(`${String(message.type)}: HA が答えない`));
          }, CALL_TIMEOUT_MS);
          pending.set(id, {
            resolve: (value) => {
              clearTimeout(timer);
              (ok as (v: unknown) => void)(value);
            },
            reject: (error) => {
              clearTimeout(timer);
              fail(error);
            },
          });
          ws.send(JSON.stringify({ ...message, id }));
        }),
      close: () => ws.close(),
    };
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as Json;
      if (message.type === "auth_required") {
        ws.send(JSON.stringify({ type: "auth", access_token: token }));
      } else if (message.type === "auth_ok") {
        resolve(socket);
      } else if (message.type === "auth_invalid") {
        ws.close();
        resolve(null);
      } else if (message.type === "result" && typeof message.id === "number") {
        const waiter = pending.get(message.id);
        pending.delete(message.id);
        if (message.success) waiter?.resolve(message.result);
        else waiter?.reject(new Error(JSON.stringify(message.error)));
      }
    });
    ws.addEventListener("error", () => reject(new Error("HA の WebSocket につながらない")));
    // 認証の前に閉じられた時も、待ち続けない（認証の後なら、待っている問いを断る）
    ws.addEventListener("close", () => {
      reject(new Error("HA が WebSocket を閉じた"));
      for (const waiter of pending.values()) waiter.reject(new Error("HA が WebSocket を閉じた"));
      pending.clear();
    });
  });
}

// ---------- 持ち主・初めの設定 ----------

async function waitForHomeAssistant(): Promise<void> {
  const deadline = Date.now() + WAIT_MS;
  let said = false;
  while (Date.now() < deadline) {
    try {
      const res = await request("/api/onboarding");
      // 立ち上がると、初めの設定の一覧か、済んだ後なら 404 を返す
      if (res.ok || res.status === 404) return;
    } catch {
      // まだ立ち上がっていない
    }
    if (!said) log(`${HA_URL} が立ち上がるのを待っています…`);
    said = true;
    await Bun.sleep(3_000);
  }
  throw new Error(`${HA_URL} が立ち上がらない`);
}

async function onboardingSteps(): Promise<Map<string, boolean>> {
  const res = await request("/api/onboarding");
  // 済んだ後は、一覧が無いことがある
  if (res.status === 404) return new Map();
  const steps = (await res.json()) as Array<{ step: string; done: boolean }>;
  return new Map(steps.map((step) => [step.step, step.done]));
}

async function readOwner(): Promise<Owner | null> {
  const file = Bun.file(OWNER_FILE);
  if (!(await file.exists())) return null;
  return (await file.json()) as Owner;
}

/** 持ち主を作る（初めの設定の 1 歩目）。パスワードは、先にファイルへ置いてから使う。 */
async function createOwner(): Promise<string> {
  const owner: Owner = {
    username: OWNER_USERNAME,
    password: Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url"),
  };
  await mkdir(STATE_DIR, { recursive: true });
  await Bun.write(OWNER_FILE, `${JSON.stringify(owner, null, 2)}\n`);
  await chmod(OWNER_FILE, 0o600);
  const { auth_code } = await json<{ auth_code: string }>("/api/onboarding/users", {
    client_id: CLIENT_ID,
    name: "comu の開発",
    username: owner.username,
    password: owner.password,
    language: "ja",
  });
  log(`持ち主 ${owner.username} を作りました（パスワードは ${OWNER_FILE}）`);
  return exchange(auth_code);
}

/** 置いてある持ち主のパスワードで、ログインする。 */
async function login(owner: Owner): Promise<string> {
  const flow = await json<{ flow_id: string }>("/auth/login_flow", {
    client_id: CLIENT_ID,
    handler: ["homeassistant", null],
    redirect_uri: `${CLIENT_ID}?auth_callback=1`,
  });
  const step = await json<{ type: string; result?: string }>(`/auth/login_flow/${flow.flow_id}`, {
    client_id: CLIENT_ID,
    username: owner.username,
    password: owner.password,
  });
  if (step.type !== "create_entry" || !step.result) {
    throw new Error(
      `持ち主 ${owner.username} で、ログインできない（${OWNER_FILE} のパスワードが違う）`,
    );
  }
  return exchange(step.result);
}

/** 初めの設定の残り（地域・分析・連携）。 */
async function finishOnboarding(token: string, steps: Map<string, boolean>): Promise<void> {
  if (steps.get("core_config") === false) {
    const socket = await connect(token);
    try {
      await socket?.call({
        type: "config/core/update",
        country: "JP",
        language: "ja",
        time_zone: "Asia/Tokyo",
        currency: "JPY",
        unit_system: "metric",
      });
    } catch (error) {
      // 地域が入らなくても、comu には困らない
      log(`地域の設定を入れられませんでした: ${error instanceof Error ? error.message : error}`);
    } finally {
      socket?.close();
    }
    await json("/api/onboarding/core_config", {}, token);
  }
  if (steps.get("analytics") === false) await json("/api/onboarding/analytics", {}, token);
  if (steps.get("integration") === false) {
    await json(
      "/api/onboarding/integration",
      { client_id: CLIENT_ID, redirect_uri: `${CLIENT_ID}?auth_callback=1` },
      token,
    );
  }
}

// ---------- .env のトークン ----------

async function readEnvToken(): Promise<string | null> {
  const file = Bun.file(ENV_FILE);
  if (!(await file.exists())) return null;
  const line = (await file.text()).split("\n").find((l) => l.startsWith("HOME_ASSISTANT_TOKEN="));
  const value = line
    ?.slice("HOME_ASSISTANT_TOKEN=".length)
    .trim()
    .replace(/^["']|["']$/g, "");
  return value ? value : null;
}

/** .env の HOME_ASSISTANT_TOKEN を入れ替える（無ければ、説明の行の下か、終わりに足す）。ほかの行には触らない。 */
async function writeEnvToken(token: string): Promise<void> {
  const file = Bun.file(ENV_FILE);
  const lines = (await file.exists()) ? (await file.text()).split("\n") : [];
  const line = `HOME_ASSISTANT_TOKEN=${token}`;
  const at = lines.findIndex((l) => l.startsWith("HOME_ASSISTANT_TOKEN="));
  if (at >= 0) {
    lines[at] = line;
  } else {
    const hint = lines.findIndex((l) => /^#\s*HOME_ASSISTANT_TOKEN=/.test(l));
    if (hint >= 0) lines.splice(hint + 1, 0, line);
    else {
      if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
      lines.push(line, "");
    }
  }
  await Bun.write(ENV_FILE, lines.join("\n"));
}

/** comu の api に渡す、長く使えるトークンを作る。 */
async function createApiToken(socket: Socket): Promise<string> {
  // 名前は、持ち主ごとに重ねられない（重ねると HA が断る）ので、時刻と、短いランダムな印を入れる
  const stamp = `${new Date().toISOString().slice(0, 16).replace("T", " ")} ${crypto.randomUUID().slice(0, 4)}`;
  return socket.call<string>({
    type: "auth/long_lived_access_token",
    client_name: `${API_TOKEN_NAME}${stamp}）`,
    lifespan: 3650,
  });
}

/**
 * 前に、ここで作ったトークンを消す（.env に入っている物のほか）。作り直すたびに、使わないトークンが残らないように。
 * 消すのは、api 用に作った物（名前が API_TOKEN_NAME で始まる）と、ここのログインで出来た物（クライアントが CLIENT_ID）だけ。
 */
async function removeOldTokens(socket: Socket): Promise<void> {
  type RefreshToken = {
    id: string;
    type: string;
    client_id: string | null;
    client_name: string | null;
    is_current: boolean;
  };
  const tokens = await socket.call<RefreshToken[]>({ type: "auth/refresh_tokens" });
  const old = tokens.filter(
    (token) =>
      !token.is_current &&
      ((token.type === "long_lived_access_token" &&
        token.client_name?.startsWith(API_TOKEN_NAME)) ||
        (token.type === "normal" && token.client_id === CLIENT_ID)),
  );
  for (const token of old) {
    await socket.call({ type: "auth/delete_refresh_token", refresh_token_id: token.id });
  }
  if (old.length > 0) log(`前に作ったトークンを ${old.length} 個消しました`);
}

// ---------- 仮想のカメラ ----------

/** HA の設定の流れ（config flow）の欄。`expandable` は、欄をまとめた区切り（中の欄は schema）。 */
type FlowField = {
  name: string;
  type?: string;
  required?: boolean;
  default?: unknown;
  description?: { suggested_value?: unknown };
  schema?: FlowField[];
};

type FlowStep = {
  type: string;
  flow_id: string;
  step_id?: string;
  data_schema?: FlowField[];
  errors?: Json | null;
  description_placeholders?: Json | null;
  result?: { entry_id?: string } | string;
  reason?: string;
};

type EntityEntry = {
  entity_id: string;
  platform: string;
  config_entry_id: string | null;
  device_id: string | null;
  name: string | null;
};

type DeviceEntry = {
  id: string;
  name: string | null;
  name_by_user: string | null;
  configuration_url: string | null;
};

/**
 * 仮想のカメラを、ONVIF のカメラとして足し、名前をそろえる。何度走らせてもよい:
 * 前の形（generic カメラ）や、つなぐ先の違う ONVIF のカメラは、消してから足し直す。合っていれば、しない。
 */
async function ensureCamera(token: string, socket: Socket): Promise<void> {
  let entity = await cameraEntity(socket);
  if (entity?.platform === "generic" && entity.config_entry_id !== null) {
    await removeEntry(token, entity.config_entry_id);
    log(`前の仮想のカメラ（generic カメラ。${CAMERA_ENTITY_ID}）を消しました`);
    entity = null;
  }
  if (entity?.platform === "onvif" && entity.config_entry_id !== null) {
    const url = (await device(socket, entity.device_id))?.configuration_url ?? null;
    if (url !== CAMERA_URL) {
      await removeEntry(token, entity.config_entry_id);
      log(`つなぐ先の違う仮想のカメラ（${url ?? "不明"}）を消しました`);
      entity = null;
    }
  }
  if (entity === null) {
    await addCamera(token, socket);
  } else if (entity.platform !== "onvif") {
    throw new Error(
      `${CAMERA_ENTITY_ID} は、ほかの連携（${entity.platform}）の物です。HA の画面で消すか、エンティティ ID を変えてください`,
    );
  }
  await nameCamera(socket);
}

/** 決まった id のカメラ（無ければ null）。 */
async function cameraEntity(socket: Socket): Promise<EntityEntry | null> {
  try {
    return await socket.call<EntityEntry>({
      type: "config/entity_registry/get",
      entity_id: CAMERA_ENTITY_ID,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not_found")) return null;
    throw error;
  }
}

async function device(socket: Socket, deviceId: string | null): Promise<DeviceEntry | undefined> {
  if (deviceId === null) return undefined;
  const devices = await socket.call<DeviceEntry[]>({ type: "config/device_registry/list" });
  return devices.find((candidate) => candidate.id === deviceId);
}

async function removeEntry(token: string, entryId: string): Promise<void> {
  const res = await request(`/api/config/config_entries/entry/${entryId}`, {
    method: "DELETE",
    token,
  });
  if (!res.ok)
    throw new Error(`設定 ${entryId} を消せない: HTTP ${res.status} ${await safeText(res)}`);
}

/**
 * 仮想のカメラ（の ONVIF の機器）の、カメラのエンティティ。ONVIF の機器は、つなぐ先を configuration_url に持つので、
 * それで見分ける。entryId を渡せば、その設定の物だけ。
 */
async function findOnvifCamera(socket: Socket, entryId?: string): Promise<EntityEntry | undefined> {
  const entities = await socket.call<EntityEntry[]>({ type: "config/entity_registry/list" });
  const devices = await socket.call<DeviceEntry[]>({ type: "config/device_registry/list" });
  const ours = new Set(devices.filter((d) => d.configuration_url === CAMERA_URL).map((d) => d.id));
  return entities.find(
    (entity) =>
      entity.platform === "onvif" &&
      entity.entity_id.startsWith("camera.") &&
      (entryId === undefined || entity.config_entry_id === entryId) &&
      entity.device_id !== null &&
      ours.has(entity.device_id),
  );
}

/** 見つかるまで待つ（HA は、設定を足した後に、エンティティを作る）。 */
async function waitFor<T>(what: string, find: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + CALL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const found = await find();
    if (found !== undefined) return found;
    await Bun.sleep(500);
  }
  throw new Error(`${what}が見つからない`);
}

/**
 * 仮想のカメラの名前を「テスト用 カメラ」にする。HA は「機器の名前 エンティティの名前」を出す。機器の名前は、足す時の
 * 名前（テスト用）。エンティティの名前は、配信の設定の名前（mainStream）になるので、「カメラ」に変える。
 * HA の画面で名前を変えてあれば、触らない。
 */
async function nameCamera(socket: Socket): Promise<void> {
  const entity = await cameraEntity(socket);
  if (entity === null || entity.name !== null) return;
  await socket.call({
    type: "config/entity_registry/update",
    entity_id: CAMERA_ENTITY_ID,
    name: CAMERA_NAME,
  });
}

/** HA の ONVIF の連携で、仮想のカメラ（compose の camera）を足し、カメラのエンティティを決まった id にする。 */
async function addCamera(token: string, socket: Socket): Promise<void> {
  // 前に足して、id を変える前に止まった時は、足し直さずに、それを使う
  let added = await findOnvifCamera(socket);
  const reused = added !== undefined;
  if (added === undefined) {
    /** 欄の名前ごとに入れる値（user: 探さずに、手で入れる。configure: つなぐ先とアカウント） */
    const values: Json = {
      auto: false,
      name: CAMERA_DEVICE_NAME,
      host: CAMERA_HOST,
      port: CAMERA_PORT,
      username: CAMERA_USERNAME,
      password: CAMERA_PASSWORD,
    };
    /** 欄に入れる値: 決めた値、無ければ HA の決まった値、要る欄なら HA の勧める値 */
    const fill = (fields: FlowField[]): Json => {
      const input: Json = {};
      for (const field of fields) {
        if (field.type === "expandable") input[field.name] = fill(field.schema ?? []);
        else if (field.name in values) input[field.name] = values[field.name];
        else if (field.default !== undefined) input[field.name] = field.default;
        else if (field.required && field.description?.suggested_value !== undefined) {
          input[field.name] = field.description.suggested_value;
        }
      }
      return input;
    };
    let step = await json<FlowStep>("/api/config/config_entries/flow", { handler: "onvif" }, token);
    for (let turn = 0; turn < 5 && step.type === "form"; turn++) {
      if (step.errors && Object.keys(step.errors).length > 0) {
        const detail = step.description_placeholders?.error;
        throw new Error(
          `ONVIF のカメラ（${CAMERA_URL}）の ${step.step_id} が断った: ${JSON.stringify(step.errors)}${detail ? `（${String(detail)}）` : ""}`,
        );
      }
      const input = fill(step.data_schema ?? []);
      step = await json<FlowStep>(`/api/config/config_entries/flow/${step.flow_id}`, input, token);
    }
    if (step.type === "create_entry") {
      const entryId = typeof step.result === "object" ? step.result?.entry_id : undefined;
      added = await waitFor("足した ONVIF のカメラのエンティティ", () =>
        findOnvifCamera(socket, entryId),
      );
    } else if (step.type === "abort" && step.reason === "already_configured") {
      // 同じカメラ（MAC）が、もう足してある。HA が、つなぐ先を入れ替えて読み直すので、それを待つ
      added = await waitFor("足してある ONVIF のカメラのエンティティ", () =>
        findOnvifCamera(socket),
      );
    } else {
      throw new Error(`ONVIF のカメラを足せない: ${step.type} ${step.reason ?? ""}`);
    }
  }
  if (added.entity_id !== CAMERA_ENTITY_ID) {
    await socket.call({
      type: "config/entity_registry/update",
      entity_id: added.entity_id,
      new_entity_id: CAMERA_ENTITY_ID,
    });
  }
  log(
    reused
      ? `足してあった仮想のカメラ（${added.entity_id}）を ${CAMERA_ENTITY_ID} にしました`
      : `仮想のカメラ ${CAMERA_ENTITY_ID}（${CAMERA_DEVICE_NAME} ${CAMERA_NAME}。ONVIF の ${CAMERA_URL}）を足しました`,
  );
}

// ---------- 天気 ----------

/**
 * HA の家の場所が入っていない時（緯度・経度が 0）に入れる所。東京（都庁のあたり。だれでも知っている所で、
 * 使う人の家ではない）。本物の家の場所は、HA の画面で入れる。
 */
const DEFAULT_HOME = { latitude: 35.6895, longitude: 139.6917, elevation: 40 };

/**
 * 天気を、鍵の要らない Met.no の連携で足す（comu の api は、HA の weather.* から天気予報を取る）。何度走らせてもよい:
 * 家の場所が入っていなければ、東京を入れる。Met.no の連携が、もうあれば、足さない（場所も変えない）。
 */
async function ensureWeather(token: string, socket: Socket): Promise<void> {
  const config = await socket.call<{ latitude: number; longitude: number; elevation: number }>({
    type: "get_config",
  });
  let home = {
    latitude: config.latitude,
    longitude: config.longitude,
    elevation: config.elevation,
  };
  if (config.latitude === 0 && config.longitude === 0) {
    await socket.call({ type: "config/core/update", ...DEFAULT_HOME });
    home = DEFAULT_HOME;
    log("HA の家の場所が入っていなかったので、東京にしました（日の出・日の入りのため）");
  }
  const res = await request("/api/config/config_entries/entry", { token });
  if (!res.ok) throw new Error(`連携の一覧を読めない: HTTP ${res.status}`);
  const entries = (await res.json()) as Array<{ domain: string }>;
  if (entries.some((entry) => entry.domain === "met")) return;
  const form = await json<FlowStep>("/api/config/config_entries/flow", { handler: "met" }, token);
  if (form.type !== "form")
    throw new Error(`Met.no の連携を始められない: ${form.reason ?? form.type}`);
  const done = await json<FlowStep>(
    `/api/config/config_entries/flow/${form.flow_id}`,
    {
      location: { latitude: home.latitude, longitude: home.longitude },
      elevation: Math.round(home.elevation),
    },
    token,
  );
  if (done.type !== "create_entry") {
    throw new Error(`Met.no の連携を足せない: ${done.reason ?? JSON.stringify(done.errors ?? {})}`);
  }
  log("天気（Met.no の連携。鍵は要らない）を足しました");
}

/** 開発の HA に足すニュースのフィード（Google ニュースの主なニュース。日本語・日本の版。鍵は要らない）。 */
const DEV_FEED_URL = "https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja";

/**
 * ニュースのフィードを、HA の feedreader の連携で足す（comu の api は、HA が知らせた記事を、ホームのニュースに出す）。
 * 何度走らせてもよい: feedreader の連携が、もうあれば、足さない（HA の画面で足した・消した物に、触らない）。
 */
async function ensureNews(token: string): Promise<void> {
  const res = await request("/api/config/config_entries/entry", { token });
  if (!res.ok) throw new Error(`連携の一覧を読めない: HTTP ${res.status}`);
  const entries = (await res.json()) as Array<{ domain: string }>;
  if (entries.some((entry) => entry.domain === "feedreader")) return;
  const form = await json<FlowStep>(
    "/api/config/config_entries/flow",
    { handler: "feedreader" },
    token,
  );
  if (form.type !== "form") {
    throw new Error(`フィードの連携を始められない: ${form.reason ?? form.type}`);
  }
  const done = await json<FlowStep>(
    `/api/config/config_entries/flow/${form.flow_id}`,
    { url: DEV_FEED_URL },
    token,
  );
  if (done.type !== "create_entry") {
    throw new Error(`フィードを足せない: ${done.reason ?? JSON.stringify(done.errors ?? {})}`);
  }
  log("ニュースのフィード（feedreader の連携。Google ニュースの主なニュース）を足しました");
}

// ---------- 全体 ----------

async function main(): Promise<void> {
  await waitForHomeAssistant();
  const steps = await onboardingSteps();

  // 1. 持ち主（と、初めの設定の残りのための、短いトークン）
  let session: string | null = null;
  const ownerSession = async () => {
    if (session !== null) return session;
    if (steps.get("user") === false) {
      session = await createOwner();
    } else {
      const owner = await readOwner();
      if (owner === null) {
        throw new Error(
          `HA は、もうほかの人が初めの設定をしています（${OWNER_FILE} が無い）。` +
            "HA の画面で「長期間有効なアクセストークン」を作り、.env の HOME_ASSISTANT_TOKEN に入れてください。",
        );
      }
      session = await login(owner);
    }
    return session;
  };
  if ([...steps.values()].some((done) => !done))
    await finishOnboarding(await ownerSession(), steps);

  // 2. api のトークン
  let apiToken = await readEnvToken();
  let socket = apiToken === null ? null : await connect(apiToken);
  if (socket === null) {
    const admin = await connect(await ownerSession());
    if (admin === null) throw new Error("持ち主のトークンを、HA が断った");
    try {
      apiToken = await createApiToken(admin);
    } finally {
      admin.close();
    }
    await writeEnvToken(apiToken);
    log(`comu の api のトークンを作り、${ENV_FILE} の HOME_ASSISTANT_TOKEN に入れました`);
    socket = await connect(apiToken);
    if (socket === null) throw new Error("作ったトークンを、HA が断った");
  }

  // 3. 仮想のカメラ、4. 天気、5. ニュースと、片付け
  try {
    await ensureCamera(apiToken as string, socket);
    try {
      await ensureWeather(apiToken as string, socket);
    } catch (error) {
      // 天気が無くても、ほかの事（通話・カメラ）は使える。HA の画面で足せる
      log(`天気を足せませんでした: ${error instanceof Error ? error.message : error}`);
    }
    try {
      await ensureNews(apiToken as string);
    } catch (error) {
      // ニュースが無くても、ほかの事は使える。HA の画面で足せる
      log(
        `ニュースのフィードを足せませんでした: ${error instanceof Error ? error.message : error}`,
      );
    }
    await removeOldTokens(socket);
  } finally {
    socket.close();
  }
  log("整いました");
}

try {
  await main();
} catch (error) {
  // コンテナを作るのは止めない（HA が無くても、comu の開発はできる）
  console.error(
    `[homeassistant] 整えられませんでした: ${error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
}
// 開いたままの WebSocket が残っていても、ここで終える
process.exit();
