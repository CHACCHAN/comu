import { expect, test } from "bun:test";
import { toHeadline } from "./headlines";

const article = (fields: Partial<Parameters<typeof toHeadline>[0]>) => ({
  title: "",
  description: null,
  source: null,
  publishedAt: null,
  ...fields,
});

test("見出しを、ただの字にする（タグを落とし、字に戻す）。空になる物は null。長すぎる物は切る", () => {
  expect(toHeadline(article({ title: " <b>きょうの</b>見出し &amp; &#12354;&#x3044; " }))).toEqual({
    title: "きょうの見出し & あい",
    source: null,
    publishedAt: null,
    related: [],
  });
  expect(toHeadline(article({ title: "  <br>  " }))).toBeNull();
  const long = toHeadline(article({ title: "あ".repeat(300) }));
  expect(long?.title).toHaveLength(120);
  expect(long?.title.endsWith("…")).toBe(true);
});

test("書いた所が付いていれば、見出しの後ろの「 - 書いた所」を外す。合わなければ、そのまま", () => {
  expect(
    toHeadline(
      article({
        title: "選挙の見出し - まる新聞",
        source: "まる新聞",
        publishedAt: "2026-11-28T05:47:48.000Z",
      }),
    ),
  ).toEqual({
    title: "選挙の見出し",
    source: "まる新聞",
    publishedAt: "2026-11-28T05:47:48.000Z",
    related: [],
  });
  expect(
    toHeadline(article({ title: "A - B の試合 - さんかく放送", source: "さんかく放送" }))?.title,
  ).toBe("A - B の試合");
  expect(toHeadline(article({ title: "合わない見出し - よそ", source: "しかく通信" }))?.title).toBe(
    "合わない見出し - よそ",
  );
  // 書いた所が無く、説明にも無ければ、「A - B」を切らない
  expect(toHeadline(article({ title: "台風 - 最新の情報" }))).toMatchObject({
    title: "台風 - 最新の情報",
    source: null,
  });
});

const li = (title: string, source: string) =>
  `<li><a href="https://news.example.test/rss/articles/x?oc=5" target="_blank">${title}</a>&nbsp;&nbsp;<font color="#6f6f6f">${source}</font></li>`;

test("Google ニュースの説明から、同じ出来事を、ほかの所が伝えた見出しを取り出す（その記事そのものは、入れない）", () => {
  const first = toHeadline(
    article({
      title: "市長選、現職が再選 - まる新聞",
      source: "まる新聞",
      description: `<ol>${li("市長選、現職が再選", "まる新聞")}${li("市長選 現職が 3 選 &amp; 投票率は最低", "さんかく放送")}${li("市長選、現職が再選", "しかく通信")}${li("開票の結果 - ほし日報", "ほし日報")}</ol>`,
    }),
  );
  expect(first?.related).toEqual([
    { title: "市長選 現職が 3 選 & 投票率は最低", source: "さんかく放送" },
    { title: "開票の結果", source: "ほし日報" },
  ]);
  const many = toHeadline(
    article({
      title: "たくさんの記事",
      description: `<ol>${[1, 2, 3, 4, 5, 6, 7].map((n) => li(`続き ${n}`, "よそ")).join("")}</ol>`,
    }),
  );
  expect(many?.related).toHaveLength(5);
  // リンクは、どこにも持たない
  expect(JSON.stringify([first, many])).not.toContain("http");
});

test("書いた所の無い記事（HA のエンティティから）: 説明の並びにある書いた所なら、見出しから外して、書いた所にする", () => {
  expect(
    toHeadline(
      article({
        title: "市長選、現職が再選 - まる新聞",
        description: `<ol>${li("市長選、現職が再選", "まる新聞")}${li("別の見出し", "さんかく放送")}</ol>`,
      }),
    ),
  ).toEqual({
    title: "市長選、現職が再選",
    source: "まる新聞",
    publishedAt: null,
    related: [{ title: "別の見出し", source: "さんかく放送" }],
  });
});
