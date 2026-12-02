import { expect, test } from "bun:test";
import { createOutside } from "./outside";

/** 家の外の代わり。尋ねられた URL を覚え、決めた返事を返す。 */
function fakeOutside(reply: (url: string) => Response | Promise<Response>) {
  const asked: string[] = [];
  let time = Date.parse("2026-11-28T12:00:00Z");
  const outside = createOutside({
    fetch: async (url) => {
      asked.push(url);
      return reply(url);
    },
    now: () => time,
    newsGapMs: 0,
  });
  return {
    outside,
    asked,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

const feed = (...titles: string[]) =>
  new Response(
    `<rss><channel>${titles
      .map((title) => `<item><title>${title} - まる新聞</title><source>まる新聞</source></item>`)
      .join("")}</channel></rss>`,
  );

test("ニュース: 選んだ分野の一覧を、Google ニュースから取り、分野を順に混ぜて並べる", async () => {
  const { outside, asked } = fakeOutside((url) =>
    url.includes("SPORTS") ? feed("試合 1", "試合 2", "同じ見出し") : feed("主な 1", "同じ見出し"),
  );
  expect(await outside.news(["google-top", "google-sports"])).toEqual({
    sourceName: "Google ニュース",
    items: [
      {
        title: "主な 1",
        topic: "主なニュース",
        source: "まる新聞",
        publishedAt: null,
        related: [],
      },
      { title: "試合 1", topic: "スポーツ", source: "まる新聞", publishedAt: null, related: [] },
      {
        title: "同じ見出し",
        topic: "主なニュース",
        source: "まる新聞",
        publishedAt: null,
        related: [],
      },
      { title: "試合 2", topic: "スポーツ", source: "まる新聞", publishedAt: null, related: [] },
    ],
    fetchedAt: "2026-11-28T12:00:00.000Z",
  });
  expect(asked).toEqual([
    "https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja",
    "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=ja&gl=JP&ceid=JP:ja",
  ]);
  // 覚えている分野は、尋ね直さない。足した分野だけを尋ねる
  await outside.news(["google-sports", "google-world"]);
  expect(asked).toHaveLength(3);
});

test("ニュース: 取れない分野があっても、取れた分野を出す。1 つも取れなければ null", async () => {
  const { outside } = fakeOutside((url) =>
    url.includes("WORLD") ? new Response("止まっています", { status: 429 }) : feed("主な 1"),
  );
  expect((await outside.news(["google-world", "google-top"]))?.items).toEqual([
    { title: "主な 1", topic: "主なニュース", source: "まる新聞", publishedAt: null, related: [] },
  ]);
  expect(await outside.news(["google-world"])).toBeNull();
  expect(
    await fakeOutside(() => new Response("<html></html>")).outside.news(["google-top"]),
  ).toBeNull();
});

test("ニュース: 答えは覚えておき、しばらくは、外へ尋ね直さない。取れない時は、少し前の答えで代える", async () => {
  let ok = true;
  const { outside, asked, advance } = fakeOutside(() =>
    ok ? feed("主な 1") : new Response("止まっています", { status: 503 }),
  );
  const first = await outside.news(["google-top"]);
  advance(9 * 60_000);
  await outside.news(["google-top"]);
  expect(asked).toHaveLength(1);
  ok = false;
  advance(2 * 60_000);
  expect(await outside.news(["google-top"])).toEqual(first);
  expect(asked).toHaveLength(2);
  // 古すぎる答えは、出さない
  advance(4 * 60 * 60_000);
  expect(await outside.news(["google-top"])).toBeNull();
});
