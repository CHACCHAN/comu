import { afterEach, beforeEach, expect, test } from "bun:test";
import { adminUser, appAs, eventsDuring, resetDb, resetRedis } from "../../../test/helpers";
import { createHome } from "./home";
import type { QuakeSocket } from "./quake";

// WebSocket から届く形（id は `_id`）
const EEW = {
  code: 556,
  _id: "eew-1",
  cancelled: false,
  issue: { eventId: "20261119022225", serial: "1", time: "2026/11/19 02:22:30" },
  earthquake: { hypocenter: { name: "千葉県東方沖" } },
  areas: [{ pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 50 }],
};

/** P2P地震情報の代わり。つないできた口に、こちらから物を送る。 */
let sockets: Array<QuakeSocket & { closed: boolean }> = [];
const connect = () => {
  const socket = {
    closed: false,
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    close() {
      this.closed = true;
    },
  } as QuakeSocket & { closed: boolean };
  sockets.push(socket);
  return socket;
};
const outside = { news: async () => null };
/** Home Assistant の代わり（天気は、ここでは確かめない）。 */
const homeAssistant = {
  status: "unconfigured" as const,
  weatherSources: () => [],
  weatherForecast: async () => {
    throw new Error("つながっていない");
  },
};

let home: ReturnType<typeof createHome>;

beforeEach(async () => {
  await resetDb();
  await resetRedis();
  sockets = [];
  home = createHome({ quakeUrl: "ws://quake.test/ws", connect, outside, homeAssistant });
});
afterEach(() => home.stop());

async function setSettings(body: unknown) {
  const res = await appAs(adminUser, home.routes).request("/settings", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(res.status).toBe(200);
}

const open = () => sockets.filter((socket) => !socket.closed);

async function deliver(raw: unknown) {
  open()[0]?.onmessage?.({ data: JSON.stringify(raw) });
  await home.settled();
}

test("地震の知らせを入れるまでは、家の外へ、つながない。入れると、つなぎ、切ると、やめる", async () => {
  await home.start();
  expect(sockets).toHaveLength(0);
  expect(home.quakeOpen).toBe(false);

  await setSettings({ quakeScope: "all" });
  expect(open()).toHaveLength(1);
  expect(home.quakeOpen).toBe(true);

  await setSettings({ quakeScope: "off" });
  expect(open()).toHaveLength(0);
  expect(home.quakeOpen).toBe(false);
});

test("入れてある設定で立ち上がると、すぐにつなぐ。止めると、閉じる", async () => {
  await setSettings({ quakeScope: "area", quakePlace: "chiba" });
  await home.stop();
  sockets = [];
  await home.start();
  expect(open()).toHaveLength(1);
  await home.stop();
  expect(open()).toHaveLength(0);
});

test("緊急地震速報が届くと、`home.alert` を、1 度だけ出す（同じ物が 2 度届いても）", async () => {
  await setSettings({ quakeScope: "area", quakePlace: "chiba" });
  const seen = await eventsDuring(async () => {
    await deliver({ code: 555, _id: "peers", areas: [] });
    await deliver(EEW);
    await deliver(EEW);
  });
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatchObject({
    name: "home.alert",
    payload: {
      alert: {
        kind: "eew",
        id: "eew-1",
        hypocenter: "千葉県東方沖",
        areas: [{ name: "千葉県北東部", scaleFrom: 45, scaleTo: 50, mine: true }],
      },
    },
  });

  // 続報は、別の物として送る
  const next = await eventsDuring(() => deliver({ ...EEW, _id: "eew-2" }));
  expect(next).toHaveLength(1);
});

test("家に関わらない速報は、送らない。設定を変えると、次に届いた物から効く", async () => {
  await setSettings({ quakeScope: "area", quakePlace: "osaka" });
  expect(await eventsDuring(() => deliver(EEW))).toEqual([]);

  await setSettings({ quakeScope: "all" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-3" }))).toHaveLength(1);
});

test("絞る都道府県を決めていない間は、「選んだ都道府県だけ」にしても、知らせない", async () => {
  await setSettings({ quakeScope: "area", quakePlace: "chiba" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-4" }))).toHaveLength(1);
  await setSettings({ quakePlace: "osaka" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-5" }))).toEqual([]);
  // 決めていない: 絞れないので、知らせない（天気予報の出どころは、関わらない）
  await setSettings({ quakePlace: null, weatherSource: "weather.home" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-6" }))).toEqual([]);
});
