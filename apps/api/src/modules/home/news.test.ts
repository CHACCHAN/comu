import { beforeEach, expect, test } from "bun:test";
import type { HomeAssistantStatus } from "@comu/shared";
import { eventsDuring, resetRedis } from "../../../test/helpers";
import { redis } from "../../platform/redis";
import { createNews } from "./news";
import type { HomePorts, SourceFeed, SourceHeadline } from "./ports";

const HOUR = 60 * 60 * 1000;
const START = Date.parse("2026-12-02T00:00:00.000Z");

let clock = START;
let feeds: SourceFeed[] = [];
let status: HomeAssistantStatus = "connected";
let listener: ((headlines: SourceHeadline[]) => void) | null = null;

const ports: HomePorts = {
  homeAssistant: {
    get status() {
      return status;
    },
    weatherSources: () => [],
    weatherForecast: async () => {
      throw new Error("ここでは使わない");
    },
    newsFeeds: () => feeds,
    onHeadlines(next) {
      listener = next;
      return () => {
        listener = null;
      };
    },
  },
};

let news = createNews(ports, { now: () => clock });

beforeEach(async () => {
  await resetRedis();
  clock = START;
  status = "connected";
  feeds = [
    { entityId: "event.top", name: "主なニュース", available: true },
    { entityId: "event.sports", name: "スポーツ", available: true },
  ];
  listener = null;
  news = createNews(ports, { now: () => clock });
  news.start();
});

const article = (
  feedEntityId: string,
  title: string,
  fields: Partial<SourceHeadline> = {},
): SourceHeadline => ({
  feedEntityId,
  title,
  description: null,
  source: null,
  publishedAt: null,
  ...fields,
});

async function deliver(...headlines: SourceHeadline[]) {
  listener?.(headlines);
  await news.settled();
}

const titlesOf = async (feedIds: string[]) =>
  (await news.read(feedIds)).items.map((item) => item.title);

test("届く前は、空の一覧。届いた記事を覚えて、新しい物から出す", async () => {
  expect(await news.read(["event.top"])).toEqual({
    sourceName: "Home Assistant",
    items: [],
    fetchedAt: new Date(START).toISOString(),
  });

  await deliver(
    article("event.top", "古い見出し - まる新聞", {
      source: "まる新聞",
      publishedAt: "2026-12-01T20:00:00.000Z",
    }),
    article("event.top", "新しい見出し", { publishedAt: "2026-12-01T23:00:00.000Z" }),
  );
  clock += HOUR;
  // 時の分からない記事は、届いた時で並べる
  await deliver(article("event.top", "時の無い見出し"));

  expect(await news.read(["event.top"])).toEqual({
    sourceName: "Home Assistant",
    items: [
      {
        title: "時の無い見出し",
        topic: "主なニュース",
        source: null,
        publishedAt: null,
        related: [],
      },
      {
        title: "新しい見出し",
        topic: "主なニュース",
        source: null,
        publishedAt: "2026-12-01T23:00:00.000Z",
        related: [],
      },
      {
        title: "古い見出し",
        topic: "主なニュース",
        source: "まる新聞",
        publishedAt: "2026-12-01T20:00:00.000Z",
        related: [],
      },
    ],
    // いちばん新しく覚えた時
    fetchedAt: new Date(START + HOUR).toISOString(),
  });
});

test("同じ見出しは、1 つ。後から薄い物（HA のエンティティから）が届いても、書いた所と時を残す", async () => {
  await deliver(
    article("event.top", "同じ見出し - まる新聞", {
      source: "まる新聞",
      publishedAt: "2026-12-01T23:00:00.000Z",
    }),
  );
  clock += HOUR;
  await deliver(article("event.top", "同じ見出し - まる新聞"));
  expect((await news.read(["event.top"])).items).toEqual([
    {
      title: "同じ見出し",
      topic: "主なニュース",
      source: "まる新聞",
      publishedAt: "2026-12-01T23:00:00.000Z",
      related: [],
    },
  ]);
  // 初めて届いた時のまま
  expect((await news.read(["event.top"])).fetchedAt).toBe(new Date(START).toISOString());

  // 逆の順（エンティティの形が先）でも、1 つになる
  await deliver(article("event.top", "先の見出し - さんかく放送"));
  clock += HOUR;
  await deliver(
    article("event.top", "先の見出し - さんかく放送", {
      source: "さんかく放送",
      publishedAt: "2026-12-02T00:30:00.000Z",
    }),
  );
  expect((await news.read(["event.top"])).items.map((item) => [item.title, item.source])).toEqual([
    ["先の見出し", "さんかく放送"],
    ["同じ見出し", "まる新聞"],
  ]);
  expect(await redis.send("HLEN", ["home:news:event.top"])).toBe(2);
});

test("選んだフィードを、順に 1 つずつ混ぜる。選んでいない物・知らない物は、出さない。全部で 24 まで", async () => {
  const many = (feed: string, label: string, count: number) =>
    Array.from({ length: count }, (_, index) =>
      article(feed, `${label} ${index + 1}`, {
        publishedAt: new Date(START - (index + 1) * HOUR).toISOString(),
      }),
    );
  await deliver(...many("event.top", "主", 15), ...many("event.sports", "スポ", 15));
  await deliver(article("event.other", "選んでいない"));

  const items = (await news.read(["event.sports", "event.top"])).items;
  expect(items).toHaveLength(24);
  expect(items.slice(0, 4).map((item) => [item.topic, item.title])).toEqual([
    ["スポーツ", "スポ 1"],
    ["主なニュース", "主 1"],
    ["スポーツ", "スポ 2"],
    ["主なニュース", "主 2"],
  ]);
  // 1 つのフィードからは、12 まで
  expect(items.filter((item) => item.topic === "スポーツ")).toHaveLength(12);
  expect(await titlesOf(["event.top"])).toHaveLength(12);
  expect(await titlesOf(["event.unknown"])).toEqual([]);
});

test("同じ見出しが、2 つのフィードにあれば、1 度だけ出す", async () => {
  await deliver(article("event.top", "どちらにも"), article("event.sports", "どちらにも"));
  expect(await titlesOf(["event.top", "event.sports"])).toEqual(["どちらにも"]);
});

test("3 日を過ぎた物は、出さずに捨てる。フィードごとに、40 を越えた古い物も捨てる", async () => {
  await deliver(article("event.top", "3 日前に届いた"));
  clock += 3 * 24 * HOUR + 1;
  expect(await titlesOf(["event.top"])).toEqual([]);
  await deliver(
    ...Array.from({ length: 45 }, (_, index) =>
      article("event.top", `見出し ${index + 1}`, {
        publishedAt: new Date(clock - index * HOUR).toISOString(),
      }),
    ),
  );
  const kept = (await redis.send("HKEYS", ["home:news:event.top"])) as string[];
  expect(kept).toHaveLength(40);
  expect(kept).not.toContain("3 日前に届いた");
  expect(kept).not.toContain("見出し 41");
  expect(kept).toContain("見出し 40");
  // 新しい記事が届かなければ、フィードごと消える
  expect(Number(await redis.send("PTTL", ["home:news:event.top"]))).toBeGreaterThan(
    3 * 24 * HOUR - 60_000,
  );
});

test("HA から名前が分からなくなっても、覚えた時の名前で出す。壊れた物は、読み飛ばす", async () => {
  await deliver(article("event.top", "見出し"));
  feeds = [];
  await redis.send("HSET", ["home:news:event.top", "壊れた", "{not json"]);
  expect((await news.read(["event.top"])).items.map((item) => item.topic)).toEqual([
    "主なニュース",
  ]);
});

test("Google ニュースの記事は、書いた所と、ほかの見出しを分けて覚える。見出しが空の物は捨てる", async () => {
  await deliver(
    article("event.top", "市長選 - まる新聞", {
      description:
        '<ol><li><a href="https://news.example.test/a">市長選</a>&nbsp;&nbsp;<font color="#6f6f6f">まる新聞</font></li><li><a href="https://news.example.test/b">開票の結果</a>&nbsp;&nbsp;<font color="#6f6f6f">さんかく放送</font></li></ol>',
    }),
    article("event.top", "<br>"),
  );
  expect((await news.read(["event.top"])).items).toEqual([
    {
      title: "市長選",
      topic: "主なニュース",
      source: "まる新聞",
      publishedAt: null,
      related: [{ title: "開票の結果", source: "さんかく放送" }],
    },
  ]);
});

test("フィードの一覧は、HA のつながりと一緒に返す。止めると、記事を受けない", async () => {
  status = "unreachable";
  feeds = [{ entityId: "event.top", name: "主なニュース", available: false }];
  expect(news.sources()).toEqual({
    homeAssistant: "unreachable",
    sources: [{ id: "event.top", name: "主なニュース", available: false }],
  });
  await news.stop();
  expect(listener).toBeNull();
  // 何度止めてもよい
  await news.stop();
});

test("新しい見出しを覚えたら、家じゅうの画面に知らせる（同じ見出しが、もう 1 度届いただけなら、知らせない）", async () => {
  expect(await eventsDuring(() => deliver(article("event.top", "新しい見出し")))).toEqual([
    { name: "home.changed", payload: {} },
  ]);
  expect(await eventsDuring(() => deliver(article("event.top", "新しい見出し")))).toEqual([]);
  expect(await eventsDuring(() => deliver(article("event.top", "<br>")))).toEqual([]);
});
