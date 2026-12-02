// LLM が返した字から、絵（SVG）を取り出し、決まった要素と属性だけで組み直す。
// 返ってきた字は、そのままでは通さない: 通すのは、下の表にある物だけ（script・style・リンク・画像・字・
// イベントの属性・外を指す値は、ここで落ちる）。画面は、さらに `<img>` で見せ、選んだ物を画像に焼いて保存する。
import { ROOM_PICTURE_SVG_MAX } from "@comu/shared";

/** 通す要素（形だけ）。 */
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const GROUP = "g";
const ROOT = "svg";

/** 通す属性（形・色・線・置き方）。 */
const ATTRIBUTES = new Set([
  "d",
  "x",
  "y",
  "width",
  "height",
  "rx",
  "ry",
  "cx",
  "cy",
  "r",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "fill-rule",
  "clip-rule",
  "transform",
]);
/** 根（svg）に付いていても、通さない属性（大きさは、画面が決める）。 */
const NOT_ON_ROOT = new Set(["x", "y", "width", "height"]);

/** 属性の値に使える字（数・色・`rotate(…)` のような置き方）。引用符・山かっこ・`:`・`/`・`&` は、入らない。 */
const SAFE_VALUE = /^[#0-9A-Za-z .,()%+-]*$/;
const VALUE_MAX = 4000;
const VIEW_BOX = /^-?\d+(\.\d+)?([ ,]+-?\d+(\.\d+)?){3}$/;
const DEFAULT_VIEW_BOX = "0 0 96 96";
/** 形の数の上限（絵 1 枚）。 */
const SHAPE_MAX = 80;

const TAG =
  /<(\/?)([A-Za-z][A-Za-z0-9:-]*)((?:\s+[A-Za-z_:][A-Za-z0-9_:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
const ATTRIBUTE = /([A-Za-z_:][A-Za-z0-9_:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function attributesOf(source: string, root: boolean): { text: string; viewBox?: string } {
  let text = "";
  let viewBox: string | undefined;
  for (const [, rawName = "", double, single] of source.matchAll(ATTRIBUTE)) {
    const value = (double ?? single ?? "").trim();
    if (root && rawName === "viewBox") {
      if (VIEW_BOX.test(value)) viewBox = value;
      continue;
    }
    const name = rawName.toLowerCase();
    if (!ATTRIBUTES.has(name) || (root && NOT_ON_ROOT.has(name))) continue;
    if (value.length > VALUE_MAX || !SAFE_VALUE.test(value) || /url/i.test(value)) continue;
    text += ` ${name}="${value}"`;
  }
  return { text, viewBox };
}

/**
 * LLM の返事の字から、絵を 1 枚取り出す。使える絵が無ければ null
 * （SVG が無い・形が 1 つも残らない・長すぎる）。
 * 返す SVG は、いつも `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…">` で始まる。
 */
export function sanitizeSvg(reply: string): string | null {
  const start = reply.search(/<svg[\s>]/i);
  if (start === -1) return null;
  const end = reply.toLowerCase().lastIndexOf("</svg>");
  const source = end === -1 ? reply.slice(start) : reply.slice(start, end + "</svg>".length);

  let body = "";
  let head: string | null = null;
  let shapes = 0;
  // 開いている要素。`kept` でない物（と、その中）は、通さない
  const open: Array<{ name: string; kept: boolean }> = [];
  const inKept = () => open.every((element) => element.kept);

  for (const [, closing, rawName = "", rawAttributes = "", selfClosing] of source.matchAll(TAG)) {
    const name = rawName.toLowerCase();
    if (closing) {
      const index = open.findLastIndex((element) => element.name === name);
      if (index === -1) continue;
      // 閉じ忘れた子も、一緒に閉じる
      while (open.length > index) {
        const element = open.pop();
        if (element?.kept && inKept() && element.name !== ROOT) body += `</${element.name}>`;
      }
      if (open.length === 0) break;
      continue;
    }
    if (head === null) {
      // 最初は、根の svg
      if (name !== ROOT) return null;
      const { text, viewBox } = attributesOf(rawAttributes, true);
      head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox ?? DEFAULT_VIEW_BOX}"${text}>`;
      if (selfClosing) break;
      open.push({ name, kept: true });
      continue;
    }
    const shape = SHAPES.has(name);
    const kept = (shape || name === GROUP) && inKept();
    if (kept) {
      if (shape) shapes += 1;
      if (shapes > SHAPE_MAX) return null;
      const { text } = attributesOf(rawAttributes, false);
      // 形は、中身を持たない（中に何か書いてあっても、通さない）
      body += shape ? `<${name}${text}/>` : `<${name}${text}>`;
    }
    if (!selfClosing) open.push({ name, kept: kept && !shape });
  }
  if (head === null || shapes === 0) return null;
  // 閉じ忘れた g を閉じる
  while (open.length > 0) {
    const element = open.pop();
    if (element?.kept && inKept() && element.name !== ROOT) body += `</${element.name}>`;
  }
  const svg = `${head}${body}</svg>`;
  return svg.length > ROOM_PICTURE_SVG_MAX ? null : svg;
}
