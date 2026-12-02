import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  errorResponseSchema,
  type HomeAssistantStatus,
  type Principal,
  switchListResponseSchema,
  switchResponseSchema,
  switchSourcesResponseSchema,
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
import { createSwitches } from "./index";
import type { SourceSwitch, SwitchPorts } from "./ports";

/** 手で書いた、HA の代わり（ports）。つながり・照明とスイッチを、試験から動かす。 */
function fakeHomeAssistant() {
  const listeners = new Set<() => void>();
  const state = {
    status: "connected" as HomeAssistantStatus,
    switches: [
      { entityId: "light.living_room", name: "Living light", available: true, on: false },
      { entityId: "switch.fan", name: "Fan", available: true, on: true },
      { entityId: "light.porch", name: "Porch", available: false, on: false },
    ] as SourceSwitch[],
    /** 次の turn を、この訳で断る */
    refuse: null as string | null,
    /** 頼まれた操作 */
    turns: [] as Array<{ entityId: string; on: boolean }>,
  };
  const ports: SwitchPorts["homeAssistant"] = {
    get status() {
      return state.status;
    },
    switches: () => state.switches,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async turn(entityId, on) {
      if (state.refuse !== null) {
        throw Object.assign(new Error("断った"), { code: state.refuse });
      }
      state.turns.push({ entityId, on });
      // HA は、受け取った後に、様子を変える
      state.switches = state.switches.map((item) =>
        item.entityId === entityId ? { ...item, on } : item,
      );
    },
  };
  return {
    ports,
    state,
    change: () => {
      for (const listener of listeners) listener();
    },
  };
}

let ha = fakeHomeAssistant();
let switches = createSwitches({ homeAssistant: ha.ports });

beforeEach(async () => {
  await resetDb();
  ha = fakeHomeAssistant();
  switches = createSwitches({ homeAssistant: ha.ports });
});
afterEach(() => switches.stop());

function routesAs(principal: Principal | null) {
  return appAs(principal, switches.routes);
}

async function errorCode(res: Response): Promise<string> {
  return errorResponseSchema.parse(await res.json()).error.code;
}

async function seedRoom(name = "リビング"): Promise<string> {
  return (await db.room.create({ data: { name } })).id;
}

function send(principal: Principal | null, method: string, path: string, json?: unknown) {
  return routesAs(principal).request(path, {
    method,
    ...(json === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) }),
  });
}

async function addSwitch(roomId: string, entityId = "light.living_room", name = "天井の照明") {
  const res = await send(adminUser, "POST", "/", { name, roomId, entityId });
  expect(res.status).toBe(201);
  return switchResponseSchema.parse(await res.json()).switch;
}

async function list(principal: Principal = memberUser) {
  const res = await routesAs(principal).request("/");
  expect(res.status).toBe(200);
  return switchListResponseSchema.parse(await res.json()).switches;
}

test("管理者が、HA の照明とスイッチを部屋に置く。誰でも一覧を見られる。知らせが出る", async () => {
  const roomId = await seedRoom();
  const emitted = await eventsDuring(async () => {
    const light = await addSwitch(roomId);
    expect(light).toMatchObject({
      name: "天井の照明",
      roomId,
      entityId: "light.living_room",
      kind: "light",
      available: true,
      on: false,
    });
  });
  expect(emitted).toEqual([{ name: "switches.changed", payload: {} }]);
  await addSwitch(roomId, "switch.fan", "扇風機");

  for (const principal of [adminUser, memberUser, devicePrincipal()]) {
    expect((await list(principal)).map((item) => [item.name, item.kind, item.on])).toEqual([
      ["天井の照明", "light", false],
      ["扇風機", "switch", true],
    ]);
  }
  expect((await routesAs(null).request("/")).status).toBe(401);
});

test("置けるのは管理者だけ。HA に無い物・つながっていない時・置いてある物・無い部屋は、断る", async () => {
  const roomId = await seedRoom();
  const body = { name: "照明", roomId, entityId: "light.living_room" };
  expect((await send(memberUser, "POST", "/", body)).status).toBe(403);
  expect((await send(devicePrincipal(), "POST", "/", body)).status).toBe(403);

  const missing = await send(adminUser, "POST", "/", { ...body, entityId: "light.kitchen" });
  expect(missing.status).toBe(422);
  expect(await errorCode(missing)).toBe("switch_not_in_home_assistant");
  // カメラなど、照明とスイッチでない物は、形で断る
  expect((await send(adminUser, "POST", "/", { ...body, entityId: "camera.x" })).status).toBe(400);

  ha.state.status = "unreachable";
  const offline = await send(adminUser, "POST", "/", body);
  expect(offline.status).toBe(503);
  expect(await errorCode(offline)).toBe("home_assistant_unavailable");
  ha.state.status = "connected";

  await addSwitch(roomId);
  const twice = await send(adminUser, "POST", "/", body);
  expect(twice.status).toBe(409);
  expect(await errorCode(twice)).toBe("switch_already_placed");

  const noRoom = await send(adminUser, "POST", "/", {
    ...body,
    entityId: "switch.fan",
    roomId: crypto.randomUUID(),
  });
  expect(noRoom.status).toBe(400);
  expect(await errorCode(noRoom)).toBe("room_not_found");
});

test("名前と部屋を変え、消せる。照明やスイッチが残っている部屋は、消せない", async () => {
  const living = await seedRoom("リビング");
  const kitchen = await seedRoom("台所");
  const light = await addSwitch(living);

  expect((await send(memberUser, "PATCH", `/${light.id}`, { name: "x" })).status).toBe(403);
  const moved = await send(adminUser, "PATCH", `/${light.id}`, {
    name: "台所の照明",
    roomId: kitchen,
  });
  expect(moved.status).toBe(200);
  expect(switchResponseSchema.parse(await moved.json()).switch).toMatchObject({
    name: "台所の照明",
    roomId: kitchen,
  });
  expect((await send(adminUser, "PATCH", `/${light.id}`, {})).status).toBe(400);
  const gone = await send(adminUser, "PATCH", `/${crypto.randomUUID()}`, { name: "x" });
  expect(gone.status).toBe(404);
  expect(await errorCode(gone)).toBe("switch_not_found");

  // 部屋の外部キーは Restrict
  await expect((async () => db.room.delete({ where: { id: kitchen } }))()).rejects.toThrow();

  expect((await send(memberUser, "DELETE", `/${light.id}`)).status).toBe(403);
  const emitted = await eventsDuring(async () => {
    expect((await send(adminUser, "DELETE", `/${light.id}`)).status).toBe(204);
  });
  expect(emitted).toEqual([{ name: "switches.changed", payload: {} }]);
  expect(await list()).toEqual([]);
  expect((await send(adminUser, "DELETE", `/${light.id}`)).status).toBe(404);
});

test("部屋を見られる人と端末の全部が、点ける・消すことができる。HA に頼み、いまの様子を返す", async () => {
  const roomId = await seedRoom();
  const light = await addSwitch(roomId);

  for (const [principal, on] of [
    [memberUser, true],
    [devicePrincipal(), false],
    [adminUser, true],
  ] as const) {
    const res = await send(principal, "POST", `/${light.id}/state`, { on });
    expect(res.status).toBe(200);
    expect(switchResponseSchema.parse(await res.json()).switch.on).toBe(on);
  }
  expect(ha.state.turns).toEqual([
    { entityId: "light.living_room", on: true },
    { entityId: "light.living_room", on: false },
    { entityId: "light.living_room", on: true },
  ]);
  expect((await send(null, "POST", `/${light.id}/state`, { on: true })).status).toBe(401);
  expect((await send(memberUser, "POST", `/${light.id}/state`, {})).status).toBe(400);
  const missing = await send(memberUser, "POST", `/${crypto.randomUUID()}/state`, { on: true });
  expect(missing.status).toBe(404);
});

test("HA が断った時は、訳を返す", async () => {
  const roomId = await seedRoom();
  const light = await addSwitch(roomId);
  for (const [code, status] of [
    ["home_assistant_unavailable", 503],
    ["switch_not_in_home_assistant", 422],
    ["switch_failed", 502],
  ] as const) {
    ha.state.refuse = code;
    const res = await send(memberUser, "POST", `/${light.id}/state`, { on: true });
    expect(res.status).toBe(status);
    expect(await errorCode(res)).toBe(code);
  }
});

test("HA につながっていない・HA が使えないと言う物は、操作できない（消えている）と出す", async () => {
  const roomId = await seedRoom();
  await addSwitch(roomId, "switch.fan", "扇風機");
  await addSwitch(roomId, "light.porch", "玄関の照明");
  // 押せない訳（画面が言葉で言う）: HA が使えないと言う物は `entity`、HA につながっていない時は `home_assistant`
  expect((await list()).map((item) => [item.available, item.on, item.unavailableReason])).toEqual([
    [true, true, null],
    [false, false, "entity"],
  ]);
  ha.state.status = "unreachable";
  expect((await list()).map((item) => [item.available, item.on, item.unavailableReason])).toEqual([
    [false, false, "home_assistant"],
    [false, false, "home_assistant"],
  ]);
  // HA から、置いていた物が無くなった
  ha.state.status = "connected";
  ha.state.switches = [];
  expect((await list()).map((item) => [item.available, item.unavailableReason])).toEqual([
    [false, "entity"],
    [false, "entity"],
  ]);
});

test("HA の様子が変わると、画面に取り直してもらう。止めた後は知らせず、また始めると知らせる", async () => {
  const changed = () =>
    eventsDuring(async () => {
      ha.change();
      await Bun.sleep(0);
    });
  expect(await changed()).toEqual([{ name: "switches.changed", payload: {} }]);
  switches.stop();
  expect(await changed()).toEqual([]);
  switches.start();
  switches.start();
  expect(await changed()).toEqual([{ name: "switches.changed", payload: {} }]);
});

test("HA にある照明とスイッチの一覧（管理者だけ）。置いてある物には、その id が付く", async () => {
  const roomId = await seedRoom();
  const light = await addSwitch(roomId);
  expect((await routesAs(memberUser).request("/sources")).status).toBe(403);
  const res = await routesAs(adminUser).request("/sources");
  expect(res.status).toBe(200);
  expect(switchSourcesResponseSchema.parse(await res.json())).toEqual({
    status: "connected",
    sources: [
      {
        entityId: "light.living_room",
        name: "Living light",
        kind: "light",
        available: true,
        switchId: light.id,
      },
      { entityId: "switch.fan", name: "Fan", kind: "switch", available: true, switchId: null },
      { entityId: "light.porch", name: "Porch", kind: "light", available: false, switchId: null },
    ],
  });
});
