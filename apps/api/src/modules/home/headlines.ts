// Home Assistant の feedreader が届けた記事を、画面に渡す見出しの形に直す所（XML は読まない。HA が読んである）。
// - 見出しと説明は、字のまま（HTML のこともある）届く。タグを落とし、`&amp;` などを字に戻し、長さを切る
// - Google ニュースのフィードは、見出しの後ろに「 - 書いた所」を付け、説明に、同じ出来事を伝える見出しを並べる
//   （`<a>見出し</a>&nbsp;<font>書いた所</font>` の並び）。書いた所を別に持ち、その並びを「ほかの見出し」にする
// - リンクは持たない（壁のタブレットで、外のページは開かない）

/** 記事（HA から届いた物。決めた所だけ）。 */
export type Article = {
  title: string;
  description: string | null;
  source: string | null;
  publishedAt: string | null;
};

export type Headline = {
  title: string;
  /** その記事を書いた所。分からなければ null */
  source: string | null;
  publishedAt: string | null;
  /** 同じ出来事を、ほかの所が伝えた見出し（Google ニュースが説明に並べる）。無ければ空 */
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

/** HTML かもしれない字を、ただの字にする（タグを落とし、字に戻し、空白をまとめる）。 */
function textOf(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

/** 見出しの後ろの「 - 書いた所」を外す。 */
function withoutSource(title: string, source: string | null): string {
  return source !== null && title.endsWith(` - ${source}`)
    ? title.slice(0, -` - ${source}`.length).trim()
    : title;
}

/** 説明の中の、同じ出来事の見出し（`<a>見出し</a> <font>書いた所</font>` の並び）。 */
function listedOf(description: string | null): Headline["related"] {
  if (description === null) return [];
  const listed: Headline["related"] = [];
  for (const [, rawTitle = "", rawSource = ""] of description.matchAll(
    /<a\b[^>]*>([\s\S]*?)<\/a>(?:\s|&nbsp;)*(?:<font\b[^>]*>([\s\S]*?)<\/font>)?/gi,
  )) {
    const source = textOf(rawSource);
    const title = withoutSource(textOf(rawTitle), source === "" ? null : source);
    if (title !== "") listed.push({ title, source: source === "" ? null : source });
  }
  return listed;
}

/** 記事を、画面に渡す見出しにする。見出しが空になる物は null。 */
export function toHeadline(article: Article): Headline | null {
  const listed = listedOf(article.description);
  let title = textOf(article.title);
  let source = article.source === null ? null : textOf(article.source) || null;
  // 書いた所が付いていない時（HA のエンティティから来た記事）は、見出しの後ろの「 - 書いた所」が、
  // 説明の並びにある書いた所と同じ時だけ、書いた所とみなす（ほかのフィードの「A - B」という見出しを、切らないため）
  if (source === null) {
    source =
      listed.find((item) => item.source !== null && title.endsWith(` - ${item.source}`))?.source ??
      null;
  }
  title = withoutSource(title, source);
  if (title === "") return null;
  const seen = new Set([title]);
  const related: Headline["related"] = [];
  for (const item of listed) {
    if (related.length >= MAX_RELATED) break;
    if (seen.has(item.title)) continue;
    seen.add(item.title);
    related.push({
      title: clip(item.title),
      source: item.source === null ? null : item.source.slice(0, MAX_SOURCE),
    });
  }
  return {
    title: clip(title),
    source: source === null ? null : source.slice(0, MAX_SOURCE),
    publishedAt: article.publishedAt,
    related,
  };
}
