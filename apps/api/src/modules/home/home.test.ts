import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  adminUser,
  appAs,
  devicePrincipal,
  eventsDuring,
  resetDb,
  resetRedis,
} from "../../../test/helpers";
import { createHome } from "./home";
import type { SourceHeadline } from "./ports";

// タブレットが P2P地震情報の WebSocket から受けて、渡してくる形（id は `_id`）
const EEW = {
  code: 556,
  _id: "eew-1",
  cancelled: false,
  issue: { eventId: "20261119022225", serial: "1", time: "2026/11/19 02:22:30" },
  earthquake: { hypocenter: { name: "千葉県東方沖" } },
  areas: [{ pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 50 }],
};

/** Home Assistant の代わり（天気は、ここでは確かめない）。記事を届ける相手を覚える。 */
let headlineListeners: Array<(headlines: SourceHeadline[]) => void> = [];
const homeAssistant = {
  status: "connected" as const,
  weatherSources: () => [],
  weatherForecast: async () => {
    throw new Error("つながっていない");
  },
  newsFeeds: () => [{ entityId: "event.top", name: "主なニュース", available: true }],
  onHeadlines(listener: (headlines: SourceHeadline[]) => void) {
    headlineListeners.push(listener);
    return () => {
      headlineListeners = headlineListeners.filter((other) => other !== listener);
    };
  },
};

let home: ReturnType<typeof createHome>;

beforeEach(async () => {
  await resetDb();
  await resetRedis();
  headlineListeners = [];
  home = createHome({ quakeUrl: "ws://quake.test/ws", homeAssistant });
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

/** タブレット（`deviceId`）が、受けた物を渡す。 */
async function deliver(raw: unknown, deviceId = "01900000-0000-7000-8000-0000000000d1") {
  const res = await appAs(devicePrincipal({ deviceId }), home.routes).request("/quake", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: raw }),
  });
  expect(res.status).toBe(204);
  await home.settled();
}

test("タブレットが渡した緊急地震速報を、`home.alert` に 1 度だけ出す（何台から、何度届いても）", async () => {
  await setSettings({ quakeScope: "area", quakePlace: "chiba" });
  const seen = await eventsDuring(async () => {
    await deliver({ code: 555, _id: "peers", areas: [] });
    await deliver(EEW);
    await deliver(EEW);
    await deliver(EEW, "01900000-0000-7000-8000-0000000000d2");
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

test("動いている間は、Home Assistant から届いたニュースの記事を覚え、選んだフィードの見出しとして出す。止めると、受けない", async () => {
  const news = () => appAs(adminUser, home.routes).request("/news");
  await setSettings({ newsSources: ["event.top"] });
  await home.start();
  expect(headlineListeners).toHaveLength(1);
  for (const listener of headlineListeners) {
    listener([
      {
        feedEntityId: "event.top",
        title: "きょうの見出し",
        description: null,
        source: "まる新聞",
        publishedAt: "2026-12-02T01:00:00.000Z",
      },
    ]);
  }
  await home.settled();
  const res = await news();
  expect(res.status).toBe(200);
  expect(((await res.json()) as { news: { items: unknown[] } }).news.items).toEqual([
    {
      title: "きょうの見出し",
      topic: "主なニュース",
      source: "まる新聞",
      publishedAt: "2026-12-02T01:00:00.000Z",
      related: [],
    },
  ]);

  await home.stop();
  expect(headlineListeners).toHaveLength(0);
  // 何度始めても、受けるのは 1 つ
  await home.start();
  await home.start();
  expect(headlineListeners).toHaveLength(1);
});
