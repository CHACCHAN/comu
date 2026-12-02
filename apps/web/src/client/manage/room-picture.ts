// LLM が作った絵（api が、決まった要素だけに組み直した SVG）を、部屋の画像の形にする。
// 絵は、線が濃い茶で、地が無い。そのままでは、暗い画面で見えないので、クリームの地（4:3）のまん中に置く。
// 候補を見せる時も、選んで保存する時も、同じ 1 枚（見た物が、そのまま部屋の画像になる）。
// LLM は、頼んだより小さく描くことがあるので、先に、絵の周りの余白を切り詰める（`trimPicture`）。

/** api が返す SVG の頭（`apps/api/src/modules/llm/svg.ts` が、いつもこの形で始める）。 */
const HEAD = '<svg xmlns="http://www.w3.org/2000/svg"';
const HEAD_WITH_VIEW_BOX = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[-0-9., ]+"/;

/** 部屋の画像にする時の大きさ（4:3）。 */
const WIDTH = 1024;
const HEIGHT = 768;
/** 絵そのものの大きさ（正方形）。横長（16:9）・正方形のどちらに切り取られても、絵が欠けない大きさ。 */
const PICTURE = 560;
/** 地の色（明るい時の、くぼみのクリーム）。 */
const GROUND = "#f4e6d2";

/** 絵を、クリームの地のまん中に置いた 1 枚（SVG）にする。知らない形の SVG は、使わない（null）。 */
export function framePicture(svg: string): string | null {
  if (!HEAD_WITH_VIEW_BOX.test(svg) || !svg.endsWith("</svg>")) return null;
  const x = (WIDTH - PICTURE) / 2;
  const y = (HEIGHT - PICTURE) / 2;
  return (
    `${HEAD} width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${GROUND}"/>` +
    `<svg x="${x}" y="${y}" width="${PICTURE}" height="${PICTURE}"${svg.slice(HEAD.length)}` +
    "</svg>"
  );
}

/** 絵の中の、見える範囲（SVG の `viewBox`。左上と、幅・高さ）。 */
export type ViewBox = { x: number; y: number; width: number; height: number };

/** api が返す SVG の `viewBox`。読めなければ null。 */
export function viewBoxOf(svg: string): ViewBox | null {
  if (!HEAD_WITH_VIEW_BOX.test(svg)) return null;
  const numbers = svg
    .slice(svg.indexOf('viewBox="') + 9, svg.indexOf('"', svg.indexOf('viewBox="') + 9))
    .split(/[\s,]+/)
    .filter((part) => part !== "")
    .map(Number);
  const [x, y, width, height] = numbers;
  if (numbers.length !== 4 || numbers.some((number) => !Number.isFinite(number))) return null;
  if (x === undefined || y === undefined || width === undefined || height === undefined)
    return null;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** 点の並び（RGBA）の中で、何か描いてある範囲（左上を含み、右下を含まない）。何も描いてなければ null。 */
export function inkBounds(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): { left: number; top: number; right: number; bottom: number } | null {
  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // うっすら（縁のぼかし）は、数えない
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) <= INK_ALPHA) continue;
      if (x < left) left = x;
      if (x + 1 > right) right = x + 1;
      if (y < top) top = y;
      if (y + 1 > bottom) bottom = y + 1;
    }
  }
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

/** これより薄い点は、描いてある所に数えない（0〜255）。 */
const INK_ALPHA = 16;
/** 切り詰めた絵の、周りに残す余白（絵の長い辺に対する割合。片側）。 */
const MARGIN = 0.05;
/** 切り詰めても、これより小さい範囲にはしない（元の長い辺に対する割合）。点のような絵を、引き伸ばしすぎない。 */
const MIN_SIDE = 0.3;

/**
 * 描いてある範囲（`ink`。`width`×`height` の点に写した時の位置）に合わせた、正方形の `viewBox`。
 * 絵が、まん中に、升いっぱいに見える（LLM は、頼んだより小さく、片寄せて描くことがある）。
 */
export function fitViewBox(
  box: ViewBox,
  ink: { left: number; top: number; right: number; bottom: number },
  width: number,
  height: number,
): ViewBox {
  const inkWidth = ((ink.right - ink.left) / width) * box.width;
  const inkHeight = ((ink.bottom - ink.top) / height) * box.height;
  const side = Math.max(
    Math.max(inkWidth, inkHeight) * (1 + MARGIN * 2),
    Math.max(box.width, box.height) * MIN_SIDE,
  );
  const centerX = box.x + ((ink.left + ink.right) / 2 / width) * box.width;
  const centerY = box.y + ((ink.top + ink.bottom) / 2 / height) * box.height;
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    x: round(centerX - side / 2),
    y: round(centerY - side / 2),
    width: round(side),
    height: round(side),
  };
}

/** SVG の `viewBox` を、入れ替える。知らない形の SVG は、そのまま返す。 */
export function withViewBox(svg: string, box: ViewBox): string {
  if (!HEAD_WITH_VIEW_BOX.test(svg)) return svg;
  const end = svg.indexOf('"', svg.indexOf('viewBox="') + 9);
  return `${HEAD} viewBox="${box.x} ${box.y} ${box.width} ${box.height}"${svg.slice(end + 1)}`;
}

/** 描いてある範囲を調べる時に、絵を写す大きさ（長い辺。px）。 */
const PROBE = 192;

/**
 * 絵の周りの余白を、切り詰める（描いてある所が、まん中に、升いっぱいに見えるように、`viewBox` を入れ替える）。
 * 絵は、`<img>` に開いて、点に写してから調べる（ページの中に、SVG を直には置かない）。
 * 調べられなかった時（開けない・何も描いてない）は、元のまま返す。
 */
export async function trimPicture(svg: string): Promise<string> {
  const box = viewBoxOf(svg);
  if (box === null) return svg;
  const scale = PROBE / Math.max(box.width, box.height);
  const width = Math.max(1, Math.round(box.width * scale));
  const height = Math.max(1, Math.round(box.height * scale));
  try {
    const image = new Image();
    // 大きさを書いていない SVG を、canvas に写せないブラウザがあるので、大きさを付けて開く
    image.src = pictureUrl(`${HEAD} width="${width}" height="${height}"${svg.slice(HEAD.length)}`);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) return svg;
    context.drawImage(image, 0, 0, width, height);
    const ink = inkBounds(context.getImageData(0, 0, width, height).data, width, height);
    return ink === null ? svg : withViewBox(svg, fitViewBox(box, ink, width, height));
  } catch {
    return svg;
  }
}

/** SVG を、`<img>` に渡せる URL にする。 */
export function pictureUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
