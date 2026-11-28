// ニュースの出どころ（Google ニュース）が配っている一覧（RSS 2.0・Atom）から、見出しを取り出す。
// 要るのは見出し・時刻・同じ出来事の、ほかの見出しだけなので、XML の全部は読まない（道具を足さない）。壊れた所は、飛ばす。
// Google ニュースの一覧には、記事の説明の文も、画像も入っていない（`<description>` は、同じ出来事を伝える見出しの並び）。

export type Headline = {
  title: string;
  /** その記事を書いた所（`<source>`。Google ニュースが付ける）。無ければ null。 */
  source: string | null;
  publishedAt: string | null;
  /** 同じ出来事を、ほかの所が伝えた見出し（Google ニュースが `<description>` に並べる）。無ければ空。 */
  related: Array<{ title: string; source: string | null }>;
};

/** 見出しの長さの上限（字）。越えた分は、切って「…」を付ける。 */
const MAX_TITLE = 120;
/** 書いた所の名前の長さの上限（字）と、1 つの記事に付ける「ほかの見出し」の数。 */
const MAX_SOURCE = 40;
const MAX_RELATED = 5;

const clip = (title: string) =>
  title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1)}…` : title;

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** `&amp;`・`&#12354;`・`&#x3042;` を、字に戻す。知らない物は、そのまま残す。 */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] !== "#") return NAMED[body.toLowerCase()] ?? whole;
    const code =
      body[1] === "x" || body[1] === "X"
        ? Number.parseInt(body.slice(2), 16)
        : Number(body.slice(1));
    try {
      return String.fromCodePoint(code);
    } catch {
      return whole;
    }
  });
}

/** 要素の中身を、ただの字にする（CDATA をほどき、中のタグを落とし、空白をまとめる）。 */
function textOf(inner: string): string {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(inner);
  const raw = cdata ? (cdata[1] ?? "") : decodeEntities(inner);
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 1 つの記事の中から、名前が `names` のどれかの要素の、最初の中身を返す。 */
function firstOf(item: string, names: string[]): string | null {
  for (const name of names) {
    const found = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(item);
    if (found?.[1] !== undefined) return found[1];
  }
  return null;
}

function dateOf(item: string): string | null {
  const raw = firstOf(item, ["pubDate", "dc:date", "published", "updated"]);
  if (raw === null) return null;
  const time = Date.parse(textOf(raw));
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/**
 * `<description>` の中の、同じ出来事の見出し（`<a>見出し</a>  <font>書いた所</font>` の並び）を取り出す。
 * その記事そのもの（`own`）と、同じ見出しのくり返しは、入れない。リンクは持たない（外のページは開かない）。
 */
function relatedOf(item: string, own: string): Headline["related"] {
  const raw = firstOf(item, ["description"]);
  if (raw === null) return [];
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw);
  const html = cdata ? (cdata[1] ?? "") : decodeEntities(raw);
  const related: Headline["related"] = [];
  const seen = new Set([own]);
  for (const [, rawTitle = "", rawSource = ""] of html.matchAll(
    /<a\b[^>]*>([\s\S]*?)<\/a>(?:\s|&nbsp;)*(?:<font\b[^>]*>([\s\S]*?)<\/font>)?/gi,
  )) {
    if (related.length >= MAX_RELATED) break;
    const source = textOf(rawSource);
    let title = textOf(rawTitle);
    if (source !== "" && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -` - ${source}`.length).trim();
    }
    if (title === "" || seen.has(title)) continue;
    seen.add(title);
    related.push({
      title: clip(title),
      source: source === "" ? null : source.slice(0, MAX_SOURCE),
    });
  }
  return related;
}

/** 一覧（RSS の `<item>`・Atom の `<entry>`）から、見出しを、書いてある順に `limit` 個まで取り出す。 */
export function parseFeed(xml: string, limit: number): Headline[] {
  const headlines: Headline[] = [];
  for (const [, , item = ""] of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    if (headlines.length >= limit) break;
    const rawTitle = firstOf(item, ["title"]);
    if (rawTitle === null) continue;
    const rawSource = firstOf(item, ["source"]);
    const source = rawSource === null ? "" : textOf(rawSource);
    let title = textOf(rawTitle);
    // Google ニュースは、見出しの後ろに「 - 書いた所」を付ける。書いた所は別に持つので、見出しからは外す
    if (source !== "" && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -` - ${source}`.length).trim();
    }
    if (title === "") continue;
    headlines.push({
      title: clip(title),
      source: source === "" ? null : source.slice(0, MAX_SOURCE),
      publishedAt: dateOf(item),
      related: relatedOf(item, title),
    });
  }
  return headlines;
}
