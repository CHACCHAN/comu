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
const outside = { weather: async () => null, news: async () => null };

let home: ReturnType<typeof createHome>;

beforeEach(async () => {
  await resetDb();
  await resetRedis();
  sockets = [];
  home = createHome({ quakeUrl: "ws://quake.test/ws", connect, outside });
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
  await setSettings({ quakeScope: "area", weatherPlace: "chiba" });
  await home.stop();
  sockets = [];
  await home.start();
  expect(open()).toHaveLength(1);
  await home.stop();
  expect(open()).toHaveLength(0);
});

test("緊急地震速報が届くと、`home.alert` を、1 度だけ出す（同じ物が 2 度届いても）", async () => {
  await setSettings({ quakeScope: "area", weatherPlace: "chiba" });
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
  await setSettings({ quakeScope: "area", weatherPlace: "osaka" });
  expect(await eventsDuring(() => deliver(EEW))).toEqual([]);

  await setSettings({ quakeScope: "all" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-3" }))).toHaveLength(1);
});

test("絞る都道府県は、天気予報の場所とは別に決められる。決めていない間は、天気予報の場所の都道府県", async () => {
  // 天気予報は大阪、地震は千葉
  await setSettings({ quakeScope: "area", weatherPlace: "osaka", quakePlace: "chiba" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-4" }))).toHaveLength(1);
  // 天気予報は千葉、地震は大阪
  await setSettings({ weatherPlace: "chiba", quakePlace: "osaka" });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-5" }))).toEqual([]);
  // 地震の都道府県を決めていない（前の版の設定）: 天気予報の場所で絞る
  await setSettings({ quakePlace: null });
  expect(await eventsDuring(() => deliver({ ...EEW, _id: "eew-6" }))).toHaveLength(1);
});
