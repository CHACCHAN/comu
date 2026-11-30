// 小さな XML の読み書き（SOAP の要るだけ）。依存を持たないために、自分で書く。
// 読む方は、要素・属性・文字・名前空間だけを扱う（DOCTYPE は断る。実体の展開をしないため）。

export type XmlElement = {
  /** 接頭辞を除いた名前 */
  local: string;
  /** 名前空間の URI（宣言が無ければ ""） */
  ns: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  /** 中の文字（子の要素の中の文字は含まない） */
  text: string;
};

const TOKEN =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!([^>]*)>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (_, code: string) => {
    if (code === "lt") return "<";
    if (code === "gt") return ">";
    if (code === "amp") return "&";
    if (code === "quot") return '"';
    if (code === "apos") return "'";
    const value = code.startsWith("#x")
      ? Number.parseInt(code.slice(2), 16)
      : Number.parseInt(code.slice(1), 10);
    return String.fromCodePoint(value);
  });
}

function split(name: string): [prefix: string, local: string] {
  const at = name.indexOf(":");
  return at < 0 ? ["", name] : [name.slice(0, at), name.slice(at + 1)];
}

/** XML を読む。形が崩れていれば投げる。 */
export function parseXml(source: string): XmlElement {
  type Open = { element: XmlElement; name: string; scope: Map<string, string> };
  const stack: Open[] = [];
  let root: XmlElement | null = null;
  const top = () => stack[stack.length - 1];

  for (const match of source.matchAll(TOKEN)) {
    const [whole, cdata, bang, close, open, rawAttrs, selfClose, text] = match;
    if (whole.startsWith("<!--") || whole.startsWith("<?")) continue;
    if (cdata !== undefined) {
      const current = top();
      if (current) current.element.text += cdata;
      continue;
    }
    if (bang !== undefined) throw new Error("XML: DOCTYPE などは受けない");
    if (close !== undefined) {
      const current = stack.pop();
      if (!current || current.name !== close) throw new Error(`XML: 閉じ方が違う（${close}）`);
      continue;
    }
    if (open !== undefined) {
      const parent = top();
      const scope = new Map(parent?.scope ?? []);
      const attrs: Record<string, string> = {};
      for (const [, key = "", dq, sq] of (rawAttrs ?? "").matchAll(ATTR)) {
        const value = decode(dq ?? sq ?? "");
        if (key === "xmlns") scope.set("", value);
        else if (key.startsWith("xmlns:")) scope.set(key.slice(6), value);
        else attrs[split(key)[1]] = value;
      }
      const [prefix, local] = split(open);
      const element: XmlElement = {
        local,
        ns: scope.get(prefix) ?? "",
        attrs,
        children: [],
        text: "",
      };
      if (parent) parent.element.children.push(element);
      else if (root === null) root = element;
      else throw new Error("XML: 根が 2 つある");
      if (selfClose !== "/") stack.push({ element, name: open, scope });
      continue;
    }
    if (text !== undefined) {
      const current = top();
      if (current) current.element.text += decode(text);
      else if (text.trim() !== "") throw new Error("XML: 根の外に文字がある");
    }
  }
  if (root === null || stack.length > 0) throw new Error("XML: 終わっていない");
  return root;
}

/** 子の要素（名前で。名前空間は見ない）。 */
export function child(element: XmlElement | undefined, local: string): XmlElement | undefined {
  return element?.children.find((candidate) => candidate.local === local);
}

/** 子をたどる（`path(body, "Translation", "PanTilt")`）。 */
export function path(element: XmlElement | undefined, ...locals: string[]): XmlElement | undefined {
  let current = element;
  for (const local of locals) current = child(current, local);
  return current;
}

/** 子の要素の文字（無ければ undefined）。 */
export function textOf(element: XmlElement | undefined, local: string): string | undefined {
  const found = child(element, local);
  return found === undefined ? undefined : found.text.trim();
}

/** 文字・属性の値を、XML に書けるようにする。 */
export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

type AttrValue = string | number | boolean | undefined;

/**
 * 要素を書く。中身が配列なら、書き上げた XML の切れ（そのまま並べる）、それ以外は文字（エスケープする）。
 * 中身を省けば、空の要素。
 */
export function el(
  name: string,
  attrs: Record<string, AttrValue> | null,
  content?: string[] | string | number | boolean,
): string {
  const attributes = Object.entries(attrs ?? {})
    .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
    .map(([key, value]) => ` ${key}="${escapeXml(String(value))}"`)
    .join("");
  if (content === undefined) return `<${name}${attributes}/>`;
  const inner = Array.isArray(content) ? content.join("") : escapeXml(String(content));
  return `<${name}${attributes}>${inner}</${name}>`;
}
