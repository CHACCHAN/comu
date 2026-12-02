// 家の外のサービスに尋ねる所（ニュースの見出し）。天気予報は、Home Assistant から取る（`weather.ts`）。
// - 尋ねるのは、管理者が出どころを選んでから（選ぶまでは、どこにも尋ねない）
// - 家や人の事は、何も送らない
// - 画面がいくつ開いていても、外へは、時々しか尋ねない（答えを覚えておく）。取れない時は、少し前の答えを出す
import { NEWS_SOURCES, type News, type NewsSourceId } from "@comu/shared";
import { createKeeper, type KeepTimes } from "./keep";
import { parseFeed } from "./rss";

/** ニュースの一覧（Google ニュースの RSS。鍵は要らない）。日本語・日本の版。 */
const NEWS_BASE = "https://news.google.com/rss";
const NEWS_EDITION = "hl=ja&gl=JP&ceid=JP:ja";
const NEWS_TOPICS: Record<NewsSourceId, string | null> = {
  "google-top": null,
  "google-nation": "NATION",
  "google-world": "WORLD",
  "google-business": "BUSINESS",
  "google-technology": "TECHNOLOGY",
  "google-entertainment": "ENTERTAINMENT",
  "google-sports": "SPORTS",
  "google-science": "SCIENCE",
  "google-health": "HEALTH",
};

function newsUrl(source: NewsSourceId): string {
  const topic = NEWS_TOPICS[source];
  const path = topic === null ? "" : `/headlines/section/topic/${topic}`;
  return `${NEWS_BASE}${path}?${NEWS_EDITION}`;
}

const MINUTE = 60_000;
/** 覚えておく長さ（そのまま出す・取れない時に前の答えで代える・取れなかった後に空ける）。 */
const TIMES: KeepTimes = {
  freshMs: 10 * MINUTE,
  staleMs: 3 * 60 * MINUTE,
  retryAfterMs: MINUTE,
};
/** 返事を待つ長さ。 */
const TIMEOUT_MS = 6_000;
/** 読む返事の大きさの上限（字）。Google ニュースの一覧は、10 万字ほど。 */
const MAX_BODY = 2_000_000;
/** 見出しの数（1 つの分野から取る数・全部で出す数）。 */
const HEADLINES = { perTopic: 12, total: 24 } as const;
/** ニュースの一覧を、続けて尋ねる時に空ける長さ（続けて尋ねると、断られる）。 */
const NEWS_GAP_MS = 600;

export type OutsideFetch = (url: string, init: RequestInit) => Promise<Response>;

export type Outside = {
  /** 選んだ分野の見出し（分野を、順に混ぜて並べる）。1 つも取れなければ null。 */
  news: (topics: NewsSourceId[]) => Promise<News | null>;
};

/**
 * 家の外に尋ねる口を作る。`fetch`・`now`・`newsGapMs` は、試験で代える。
 * 同じ物を同時に頼まれても、外へ尋ねるのは 1 度だけ。
 */
export function createOutside(
  options: { fetch?: OutsideFetch; now?: () => number; newsGapMs?: number } = {},
): Outside {
  const send = options.fetch ?? ((url, init) => fetch(url, init));
  const now = options.now ?? Date.now;
  const newsGapMs = options.newsGapMs ?? NEWS_GAP_MS;
  /** ニュースの一覧を尋ねる順番（前の人が済んで、少し空けてから、次が尋ねる）。 */
  let newsQueue: Promise<unknown> = Promise.resolve();
  const cached = createKeeper(now);

  async function text(url: string): Promise<string> {
    const reply = await send(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "comu (home display)", Accept: "*/*" },
      redirect: "follow",
    });
    if (!reply.ok) throw new Error(`${reply.status}`);
    const body = await reply.text();
    if (body.length > MAX_BODY) throw new Error("返事が大きすぎる");
    return body;
  }

  return {
    news: async (topics) => {
      const lists = await Promise.all(
        topics.map((topicId) =>
          cached(`news:${topicId}`, TIMES, async () => {
            const topic = NEWS_SOURCES.find((candidate) => candidate.id === topicId);
            if (topic === undefined) throw new Error("知らない分野");
            // 1 つずつ、間を空けて尋ねる
            const turn = newsQueue.then(() => text(newsUrl(topicId)));
            newsQueue = turn
              .catch(() => {})
              .then(() => new Promise((done) => setTimeout(done, newsGapMs)));
            const items = parseFeed(await turn, HEADLINES.perTopic);
            if (items.length === 0) throw new Error("見出しが無い");
            return { topic: topic.name, items, at: now() };
          }),
        ),
      );
      const got = lists.filter((list) => list !== null);
      if (got.length === 0) return null;
      // 分野を、順に 1 つずつ混ぜる。同じ見出しは、1 度だけ
      const items: News["items"] = [];
      const seen = new Set<string>();
      for (let row = 0; row < HEADLINES.perTopic && items.length < HEADLINES.total; row++) {
        for (const list of got) {
          const item = list.items[row];
          if (item === undefined || seen.has(item.title) || items.length >= HEADLINES.total)
            continue;
          seen.add(item.title);
          items.push({ ...item, topic: list.topic });
        }
      }
      const newest = Math.max(...got.map((list) => list.at));
      return { sourceName: "Google ニュース", items, fetchedAt: new Date(newest).toISOString() };
    },
  };
}
