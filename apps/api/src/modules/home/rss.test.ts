import { expect, test } from "bun:test";
import { parseFeed } from "./rss";

const RSS = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel>
  <title>出どころの名前</title>
  <item>
    <title>きょうの見出し &amp; もう 1 つ</title>
    <link>https://example.test/1</link>
    <pubDate>Sat, 28 Nov 2026 12:15:29 GMT</pubDate>
    <description>中身は読まない</description>
  </item>
  <item>
    <title><![CDATA[ <b>囲み</b>の中の
      見出し ]]></title>
    <pubDate>壊れた日付</pubDate>
  </item>
  <item><title>   </title></item>
  <item><description>見出しの無い記事</description></item>
  <item><title>&#12354;&#x3044;う</title></item>
</channel></rss>`;

test("RSS の記事から、見出しと時刻を、書いてある順に取り出す", () => {
  expect(parseFeed(RSS, 10)).toEqual([
    {
      title: "きょうの見出し & もう 1 つ",
      source: null,
      publishedAt: "2026-11-28T12:15:29.000Z",
      related: [],
    },
    { title: "囲みの中の 見出し", source: null, publishedAt: null, related: [] },
    { title: "あいう", source: null, publishedAt: null, related: [] },
  ]);
});

test("出どころ（channel）の題は、見出しにしない。数は、上限まで", () => {
  expect(parseFeed(RSS, 1)).toEqual([
    {
      title: "きょうの見出し & もう 1 つ",
      source: null,
      publishedAt: "2026-11-28T12:15:29.000Z",
      related: [],
    },
  ]);
});

test("Atom の記事（entry）も読める", () => {
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>題</title>
    <entry><title type="html">Atom の見出し</title><updated>2026-11-28T09:00:00+09:00</updated></entry></feed>`;
  expect(parseFeed(atom, 10)).toEqual([
    { title: "Atom の見出し", source: null, publishedAt: "2026-11-28T00:00:00.000Z", related: [] },
  ]);
});

test("長すぎる見出しは、切る。XML でない物からは、何も出ない", () => {
  const [long] = parseFeed(`<item><title>${"あ".repeat(300)}</title></item>`, 10);
  expect(long?.title).toHaveLength(120);
  expect(long?.title.endsWith("…")).toBe(true);
  expect(parseFeed("<html><body>止まっています</body></html>", 10)).toEqual([]);
});

test("Google ニュースの記事: 書いた所（source）を別に取り出し、見出しの後ろの「 - 書いた所」は外す", () => {
  const google = `<rss><channel><title>主なニュース - Google ニュース</title>
    <item><title>選挙の見出し - まる新聞</title><pubDate>Sat, 28 Nov 2026 05:47:48 GMT</pubDate>
      <description>&lt;ol&gt;&lt;li&gt;中身は読まない&lt;/li&gt;&lt;/ol&gt;</description>
      <source url="https://example.test">まる新聞</source></item>
    <item><title>A - B の試合 - さんかく放送</title><source url="https://example.test">さんかく放送</source></item>
    <item><title>書いた所と合わない見出し - よそ</title><source>しかく通信</source></item>
  </channel></rss>`;
  expect(parseFeed(google, 10)).toEqual([
    {
      title: "選挙の見出し",
      source: "まる新聞",
      publishedAt: "2026-11-28T05:47:48.000Z",
      related: [],
    },
    { title: "A - B の試合", source: "さんかく放送", publishedAt: null, related: [] },
    {
      title: "書いた所と合わない見出し - よそ",
      source: "しかく通信",
      publishedAt: null,
      related: [],
    },
  ]);
});

test("Google ニュースの記事: 同じ出来事を、ほかの所が伝えた見出しも取り出す（その記事そのものは、入れない）", () => {
  const li = (title: string, source: string) =>
    `&lt;li&gt;&lt;a href="https://news.example.test/rss/articles/x?oc=5" target="_blank"&gt;${title}&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;${source}&lt;/font&gt;&lt;/li&gt;`;
  const google = `<rss><channel>
    <item><title>市長選、現職が再選 - まる新聞</title>
      <description>&lt;ol&gt;${li("市長選、現職が再選", "まる新聞")}${li("市長選 現職が 3 選 &amp;amp; 投票率は最低", "さんかく放送")}${li("市長選、現職が再選", "しかく通信")}${li("開票の結果 - ほし日報", "ほし日報")}&lt;/ol&gt;</description>
      <source url="https://example.test">まる新聞</source></item>
    <item><title>ひとつだけの記事 - まる新聞</title>
      <description>&lt;a href="https://news.example.test/y"&gt;ひとつだけの記事&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;まる新聞&lt;/font&gt;</description>
      <source>まる新聞</source></item>
    <item><title>たくさんの記事</title>
      <description>&lt;ol&gt;${[1, 2, 3, 4, 5, 6, 7].map((n) => li(`続き ${n}`, "よそ")).join("")}&lt;/ol&gt;</description></item>
  </channel></rss>`;
  const [first, alone, many] = parseFeed(google, 10);
  expect(first?.related).toEqual([
    { title: "市長選 現職が 3 選 & 投票率は最低", source: "さんかく放送" },
    { title: "開票の結果", source: "ほし日報" },
  ]);
  expect(alone?.related).toEqual([]);
  expect(many?.related).toHaveLength(5);
  // リンクは、どこにも持たない
  expect(JSON.stringify([first, alone, many])).not.toContain("http");
});
