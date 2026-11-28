import { expect, test } from "bun:test";
import type { HomeAlert } from "@comu/shared";
import { homeAlertSchema } from "@comu/shared";
import {
  createQuakeFeed,
  parseJst,
  type QuakeSettings,
  type QuakeSocket,
  quakeIdOf,
  toAlert,
} from "./quake";

// P2P地震情報から、実際に届く形（2026-11 に取った物を、短くした）
const EEW = {
  code: 556,
  id: "6afdded67197390691254604",
  cancelled: false,
  issue: { eventId: "20261119022225", serial: "1", time: "2026/11/19 02:22:30" },
  earthquake: {
    arrivalTime: "2026/11/19 02:22:25",
    originTime: "2026/11/19 02:22:24",
    hypocenter: { name: "熊本県天草・芦北地方", reduceName: "熊本県", magnitude: 1, depth: 10 },
  },
  areas: [
    { pref: "鹿児島", name: "鹿児島県薩摩", scaleFrom: 45, scaleTo: 99, kindCode: "19" },
    { pref: "熊本", name: "熊本県熊本", scaleFrom: 40, scaleTo: 99, kindCode: "19" },
  ],
  time: "2026/11/19 02:22:30.208",
};

const QUAKE = {
  code: 551,
  id: "6b0ac98871973906912546b5",
  issue: { correct: "None", source: "気象庁", time: "2026/11/28 21:31:03", type: "DetailScale" },
  earthquake: {
    domesticTsunami: "None",
    foreignTsunami: "Unknown",
    hypocenter: {
      depth: 10,
      latitude: 34.2,
      longitude: 135.2,
      magnitude: 4.3,
      name: "和歌山県北部",
    },
    maxScale: 40,
    time: "2026/11/28 21:28:00",
  },
  points: [
    { addr: "海南市下津", isArea: false, pref: "和歌山県", scale: 40 },
    { addr: "大阪市", isArea: false, pref: "大阪府", scale: 20 },
    { addr: "岬町", isArea: false, pref: "大阪府", scale: 30 },
  ],
};

const settings = (changes: Partial<QuakeSettings> = {}): QuakeSettings => ({
  scope: "all",
  place: null,
  infoMinScale: 30,
  ...changes,
});

const valid = (alert: HomeAlert | null) => homeAlertSchema.parse(alert);

test("日本の時刻を、ISO 8601 にする", () => {
  expect(parseJst("2026/11/19 02:22:30")).toBe("2026-11-18T17:22:30.000Z");
  expect(parseJst("2026/11/19 02:22:30.208")).toBe("2026-11-18T17:22:30.000Z");
  expect(parseJst("きのう")).toBeNull();
});

test("緊急地震速報: 全国を受ける時は、そのまま知らせにする。選んだ場所の地域は、先に並べて印を付ける", () => {
  expect(valid(toAlert(EEW, settings({ place: "kumamoto" })))).toEqual({
    kind: "eew",
    id: "6afdded67197390691254604",
    eventId: "20261119022225",
    cancelled: false,
    issuedAt: "2026-11-18T17:22:30.000Z",
    hypocenter: "熊本県天草・芦北地方",
    areas: [
      { name: "熊本県熊本", scaleFrom: 40, scaleTo: 99, mine: true },
      { name: "鹿児島県薩摩", scaleFrom: 45, scaleTo: 99, mine: false },
    ],
  });
  // 場所を選んでいなくても、全国の速報は出る
  expect(toAlert(EEW, settings())?.kind).toBe("eew");
});

test("緊急地震速報: 選んだ場所だけを受ける時は、その都道府県が入っている速報だけ", () => {
  expect(toAlert(EEW, settings({ scope: "area", place: "kagoshima" }))?.kind).toBe("eew");
  expect(toAlert(EEW, settings({ scope: "area", place: "chiba" }))).toBeNull();
  // 場所を選んでいなければ、何も出ない
  expect(toAlert(EEW, settings({ scope: "area", place: null }))).toBeNull();
  // 「京都」は「東京都」に当たらない・「北海道」は「北海道道央」に当たる
  const elsewhere = (pref: string, name: string) => ({
    ...EEW,
    areas: [{ ...EEW.areas[0], pref, name }],
  });
  expect(
    toAlert(elsewhere("東京", "東京都23区"), settings({ scope: "area", place: "kyoto" })),
  ).toBeNull();
  expect(
    toAlert(elsewhere("北海道道央", "石狩地方北部"), settings({ scope: "area", place: "sapporo" })),
  ).not.toBeNull();
});

test("緊急地震速報: 受けない設定・訓練の速報は、出さない。取り消しは、いつも通す", () => {
  expect(toAlert(EEW, settings({ scope: "off" }))).toBeNull();
  expect(toAlert({ ...EEW, test: true }, settings())).toBeNull();
  // 地震情報を知らせない設定でも、速報は出る
  expect(toAlert(EEW, settings({ infoMinScale: null }))?.kind).toBe("eew");

  const cancel = {
    code: 556,
    id: "c1",
    cancelled: true,
    issue: { eventId: "20261119022225", serial: "2", time: "2026/11/19 02:23:00" },
  };
  expect(valid(toAlert(cancel, settings({ scope: "area", place: "chiba" })))).toEqual({
    kind: "eew",
    id: "c1",
    eventId: "20261119022225",
    cancelled: true,
    issuedAt: "2026-11-18T17:23:00.000Z",
    hypocenter: null,
    areas: [],
  });
});

test("地震情報: 決めた震度から上を知らせる。同じ地震の続きの情報は、同じ id になる", () => {
  const alert = valid(toAlert(QUAKE, settings({ place: "osaka" })));
  expect(alert).toEqual({
    kind: "quake",
    id: "quake:2026/11/28 21:28:00",
    occurredAt: "2026-11-28T12:28:00.000Z",
    hypocenter: "和歌山県北部",
    magnitude: 4.3,
    maxScale: 40,
    localScale: 30,
    localName: "大阪",
    tsunami: "none",
  });
  const prompt = { ...QUAKE, id: "other", issue: { ...QUAKE.issue, type: "ScalePrompt" } };
  expect(toAlert(prompt, settings())?.id).toBe(alert.id);

  expect(toAlert(QUAKE, settings({ infoMinScale: 45 }))).toBeNull();
  expect(toAlert(QUAKE, settings({ infoMinScale: 40 }))).not.toBeNull();
  expect(toAlert(QUAKE, settings({ infoMinScale: null }))).toBeNull();
  expect(toAlert(QUAKE, settings({ scope: "off" }))).toBeNull();
});

test("地震情報: 選んだ場所だけを受ける時は、その都道府県の震度で決める", () => {
  const area = (place: QuakeSettings["place"], infoMinScale = 30) =>
    toAlert(QUAKE, settings({ scope: "area", place, infoMinScale }));
  expect(area("osaka")).toMatchObject({ localScale: 30, localName: "大阪" });
  expect(area("osaka", 40)).toBeNull();
  expect(area("wakayama", 40)).toMatchObject({ localScale: 40 });
  // 揺れていない所・場所を選んでいない時は、出ない
  expect(area("chiba", 10)).toBeNull();
  expect(area(null, 10)).toBeNull();
  // 全国を受ける時は、揺れていない所でも出る（その所の震度は、無い）
  expect(toAlert(QUAKE, settings({ place: "chiba" }))).toMatchObject({
    localScale: null,
    localName: null,
  });
});

test("地震情報: 震度の無い情報（震源だけ・遠地の地震）と、分からない値", () => {
  for (const type of ["Destination", "Foreign", "Other"]) {
    expect(toAlert({ ...QUAKE, issue: { ...QUAKE.issue, type } }, settings())).toBeNull();
  }
  const vague = {
    ...QUAKE,
    earthquake: {
      time: QUAKE.earthquake.time,
      maxScale: 30,
      domesticTsunami: "Checking",
      hypocenter: { name: "", magnitude: -1 },
    },
    points: undefined,
  };
  expect(valid(toAlert(vague, settings()))).toMatchObject({
    hypocenter: null,
    magnitude: null,
    tsunami: "checking",
    localScale: null,
  });
});

test("関わりのない物（各地域のピア数など）・形の違う物は、知らせにしない", () => {
  expect(quakeIdOf({ code: 555, id: "x" })).toBeNull();
  expect(quakeIdOf({ code: 556 })).toBeNull();
  expect(quakeIdOf("556")).toBeNull();
  expect(quakeIdOf(EEW)).toBe(EEW.id);
  expect(quakeIdOf(QUAKE)).toBe(QUAKE.id);
  expect(toAlert({ code: 555, id: "x", areas: [] }, settings())).toBeNull();
  expect(toAlert({ code: 556, id: "x" }, settings())).toBeNull();
  expect(toAlert(null, settings())).toBeNull();
});

test("WebSocket から届く物は、id が `_id` に入っている", () => {
  const { id, ...rest } = EEW;
  const live = { _id: id, ...rest };
  expect(quakeIdOf(live)).toBe(id);
  expect(toAlert(live, settings())).toMatchObject({ kind: "eew", id });
});

// --- つなぎ続ける ---

function fakeSockets() {
  const made: Array<QuakeSocket & { url: string; closed: boolean }> = [];
  const connect = (url: string) => {
    const socket = {
      url,
      closed: false,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      close() {
        this.closed = true;
      },
    } as QuakeSocket & { url: string; closed: boolean };
    made.push(socket);
    return socket;
  };
  return { made, connect };
}

test("つなぐと、届いた JSON を渡す。JSON でない物は、捨てる。やめると、閉じる", () => {
  const { made, connect } = fakeSockets();
  const got: unknown[] = [];
  const feed = createQuakeFeed({
    url: "ws://quake.test/ws",
    connect,
    onMessage: (raw) => got.push(raw),
  });
  expect(made).toHaveLength(0);

  feed.open();
  feed.open();
  expect(made.map((socket) => socket.url)).toEqual(["ws://quake.test/ws"]);
  expect(feed.isOpen).toBe(true);

  made[0]?.onmessage?.({ data: JSON.stringify({ code: 555 }) });
  made[0]?.onmessage?.({ data: "こわれた" });
  made[0]?.onmessage?.({ data: new Uint8Array([1]) });
  expect(got).toEqual([{ code: 555 }]);

  feed.close();
  expect(made[0]?.closed).toBe(true);
  expect(feed.isOpen).toBe(false);
  // やめた後に届いた物は、渡さない
  expect(made[0]?.onmessage).toBeNull();
});

test("切れたら、少し空けて、つなぎ直す。やめた後は、つなぎ直さない", async () => {
  const { made, connect } = fakeSockets();
  const feed = createQuakeFeed({ url: "ws://quake.test/ws", connect, onMessage: () => {} });
  feed.open();
  made[0]?.onclose?.({});
  expect(made).toHaveLength(1);
  await Bun.sleep(1_100);
  expect(made).toHaveLength(2);

  made[1]?.onerror?.({});
  feed.close();
  await Bun.sleep(2_200);
  expect(made).toHaveLength(2);
});
