// ニュースの見出し。Home Assistant（HA）の feedreader が届けた記事を、Redis に覚えておき、画面に渡す。
// - HA は、新しい記事を、届いた時に 1 度だけ知らせる（古い記事を、あとから尋ねる口は無い）。なので、届いた物を覚えておく。
//   選んでいないフィードの物も覚える（選んだ時に、すぐ出せるように）
// - 覚える所は、フィードごとの Redis のハッシュ（`home:news:<エンティティ>`。鍵は見出しの字なので、同じ見出しは 1 つ）。
//   覚えてから 3 日を過ぎた物と、フィードごとに 40 を越えた古い物は、捨てる
// - 画面には、選んだフィードを順に 1 つずつ混ぜて（1 つのフィードばかりにならないように）、新しい物から渡す
// - 新しい見出しを覚えたら、`home.changed` を出す（画面が、ニュースを取り直す。フィードは、1 時間に 1 度ほど読まれる）
// - レプリカが いくつあっても、どれも同じ知らせを受けて、同じ所に書く（同じ見出しは、重ならない）
import type { News, NewsSourcesResponse } from "@comu/shared";
import { events } from "../../platform/events";
import { redis } from "../../platform/redis";
import { type Headline, toHeadline } from "./headlines";
import type { HomePorts, SourceHeadline } from "./ports";

const DAY_MS = 24 * 60 * 60 * 1000;
/** 覚えておく長さ。 */
const KEEP_MS = 3 * DAY_MS;
/** フィードごとに覚えておく数と、画面に渡す数。画面に渡す数の全部。 */
const PER_FEED_KEPT = 40;
const PER_FEED_SHOWN = 12;
const MAX_ITEMS = 24;

const keyOf = (feedEntityId: string) => `home:news:${feedEntityId}`;

/** 覚えた見出し（Redis のハッシュの値。JSON）。 */
type Kept = Headline & {
  /** 覚えた時のフィードの名前（HA から名前が分からなくなった時に使う） */
  topic: string;
  /** 初めて届いた時（ミリ秒） */
  at: number;
};

function keptOf(raw: unknown): Kept | null {
  if (typeof raw !== "string") return null;
  try {
    const value = JSON.parse(raw) as Partial<Kept>;
    if (
      typeof value.title !== "string" ||
      typeof value.topic !== "string" ||
      typeof value.at !== "number" ||
      !Array.isArray(value.related)
    ) {
      return null;
    }
    return {
      title: value.title,
      topic: value.topic,
      at: value.at,
      source: typeof value.source === "string" ? value.source : null,
      publishedAt: typeof value.publishedAt === "string" ? value.publishedAt : null,
      related: value.related.filter(
        (item): item is Headline["related"][number] =>
          typeof item?.title === "string" &&
          (item.source === null || typeof item.source === "string"),
      ),
    };
  } catch {
    return null;
  }
}

/** Redis のハッシュの全部（RESP3 では物、RESP2 では並び）。 */
function entriesOf(reply: unknown): Array<[string, unknown]> {
  if (Array.isArray(reply)) {
    const entries: Array<[string, unknown]> = [];
    for (let index = 0; index + 1 < reply.length; index += 2) {
      entries.push([String(reply[index]), reply[index + 1]]);
    }
    return entries;
  }
  return typeof reply === "object" && reply !== null ? Object.entries(reply) : [];
}

/** 並べる時の新しさ（記事の時。分からなければ、届いた時）。 */
function timeOf(kept: Kept): number {
  const published = kept.publishedAt === null ? Number.NaN : Date.parse(kept.publishedAt);
  return Number.isNaN(published) ? kept.at : published;
}

const newestFirst = (a: Kept, b: Kept) => timeOf(b) - timeOf(a) || b.at - a.at;

async function readFeed(feedEntityId: string): Promise<Kept[]> {
  return entriesOf(await redis.send("HGETALL", [keyOf(feedEntityId)]))
    .map(([, raw]) => keptOf(raw))
    .filter((kept) => kept !== null);
}

export type HomeNews = {
  /** 選んだフィードの見出し（まだ届いていなければ、空） */
  read(feedEntityIds: string[]): Promise<News>;
  /** HA にあるフィードの一覧（管理者が選ぶ） */
  sources(): NewsSourcesResponse;
  /** HA から届く記事を、覚え始める・やめる。何度呼んでもよい */
  start(): void;
  stop(): Promise<void>;
  /** 届いた記事を、覚え終わるまで待つ（試験のため） */
  settled(): Promise<void>;
};

export function createNews(ports: HomePorts, options: { now?: () => number } = {}): HomeNews {
  const now = options.now ?? Date.now;
  const homeAssistant = ports.homeAssistant;
  let unsubscribe: (() => void) | null = null;
  /** 届いた記事を、順に覚える（同じ見出しを、2 つの所で同時に書かない）。 */
  let keeping: Promise<void> = Promise.resolve();

  const nameOf = (feedEntityId: string): string | undefined =>
    homeAssistant.newsFeeds().find((feed) => feed.entityId === feedEntityId)?.name;

  /** 1 つのフィードに届いた記事を覚え、古い物を捨てる。新しい見出しがあったかを返す。 */
  async function keepFeed(feedEntityId: string, articles: SourceHeadline[]): Promise<boolean> {
    const key = keyOf(feedEntityId);
    const at = now();
    const topic = nameOf(feedEntityId) ?? feedEntityId;
    const before = new Map((await readFeed(feedEntityId)).map((kept) => [kept.title, kept]));
    /** 書いた所の分からない記事の見出し（「見出し - 書いた所」）が、覚えた物のどれかと同じか */
    const sameWithSource = (title: string) =>
      [...before.values()].find(
        (kept) => kept.source !== null && `${kept.title} - ${kept.source}` === title,
      );
    const fields: string[] = [];
    let added = false;
    /** 同じ記事の、書いた所の分からない形で覚えていた物（知らせで届いた形に、入れ替える） */
    const replaced: string[] = [];
    for (const article of articles) {
      const headline = toHeadline(article);
      if (headline === null) continue;
      // 同じ記事が、HA のエンティティ（書いた所・時が無い）と、知らせ（有る）の両方から届く。知らせの形に寄せ、薄くしない
      const plain =
        headline.source === null ? undefined : before.get(`${headline.title} - ${headline.source}`);
      if (plain !== undefined) {
        before.delete(plain.title);
        replaced.push(plain.title);
      }
      const known =
        before.get(headline.title) ??
        plain ??
        (headline.source === null ? sameWithSource(headline.title) : undefined);
      const kept: Kept = {
        title: known?.source != null && headline.source === null ? known.title : headline.title,
        topic,
        source: headline.source ?? known?.source ?? null,
        publishedAt: headline.publishedAt ?? known?.publishedAt ?? null,
        related: headline.related.length > 0 ? headline.related : (known?.related ?? []),
        at: known?.at ?? at,
      };
      if (known === undefined) added = true;
      before.set(kept.title, kept);
      fields.push(kept.title, JSON.stringify(kept));
    }
    if (fields.length === 0) return false;
    await redis.send("HSET", [key, ...fields]);
    // 古い物を捨てる（3 日を過ぎた物と、数を越えた分）
    const all = [...before.values()].sort(newestFirst);
    const drop = all
      .filter((kept, index) => index >= PER_FEED_KEPT || kept.at < at - KEEP_MS)
      .map((kept) => kept.title)
      .concat(replaced);
    if (drop.length > 0) await redis.send("HDEL", [key, ...drop]);
    // 新しい記事が 3 日届かなければ、フィードごと消える
    await redis.send("PEXPIRE", [key, String(KEEP_MS)]);
    return added;
  }

  async function keep(headlines: SourceHeadline[]): Promise<void> {
    const byFeed = new Map<string, SourceHeadline[]>();
    for (const headline of headlines) {
      byFeed.set(headline.feedEntityId, [...(byFeed.get(headline.feedEntityId) ?? []), headline]);
    }
    let added = false;
    for (const [feedEntityId, articles] of byFeed) {
      try {
        if (await keepFeed(feedEntityId, articles)) added = true;
      } catch (error) {
        console.error(`home: ニュースの見出し（${feedEntityId}）を、覚えられなかった`, error);
      }
    }
    // 選んでいないフィードの物でも知らせる（どれを選んでいるかは、ここでは読まない。取り直すのは、ホームを開いている画面だけ）
    if (added) await events.emit("home.changed", {});
  }

  return {
    async read(feedEntityIds) {
      const since = now() - KEEP_MS;
      const lists = await Promise.all(
        feedEntityIds.map(async (feedEntityId) => {
          const items = (await readFeed(feedEntityId))
            .filter((kept) => kept.at >= since)
            .sort(newestFirst)
            .slice(0, PER_FEED_SHOWN);
          return { topic: nameOf(feedEntityId), items };
        }),
      );
      // フィードを、順に 1 つずつ混ぜる。同じ見出しは、1 度だけ
      const items: News["items"] = [];
      const seen = new Set<string>();
      for (let row = 0; row < PER_FEED_SHOWN && items.length < MAX_ITEMS; row++) {
        for (const list of lists) {
          const kept = list.items[row];
          if (kept === undefined || seen.has(kept.title) || items.length >= MAX_ITEMS) continue;
          seen.add(kept.title);
          items.push({
            title: kept.title,
            topic: list.topic ?? kept.topic,
            source: kept.source,
            publishedAt: kept.publishedAt,
            related: kept.related,
          });
        }
      }
      const newest = Math.max(...lists.flatMap((list) => list.items.map((kept) => kept.at)));
      return {
        sourceName: "Home Assistant",
        items,
        fetchedAt: new Date(Number.isFinite(newest) ? newest : now()).toISOString(),
      };
    },

    sources() {
      return {
        homeAssistant: homeAssistant.status,
        sources: homeAssistant.newsFeeds().map((feed) => ({
          id: feed.entityId,
          name: feed.name,
          available: feed.available,
        })),
      };
    },

    start() {
      if (unsubscribe !== null) return;
      unsubscribe = homeAssistant.onHeadlines((headlines) => {
        keeping = keeping.then(() => keep(headlines));
      });
    },

    async stop() {
      unsubscribe?.();
      unsubscribe = null;
      await keeping;
    },

    settled: () => keeping,
  };
}
