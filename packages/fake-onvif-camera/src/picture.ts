// カメラの絵。大きな「部屋の見晴らし」（縦横 3 倍）を 1 度だけ描いておき、毎こま、向きに合わせて、その一部を切り出す。
// 見晴らしは 3×3 の区画（色が違い、真ん中に「^ UP」「< LEFT」などの大きな字）と、方眼（細い線は 0.1、太い線は 0.5 ごと）。
// こまの上には、動かない物を重ねる: 真ん中の十字・下の帯（向きの数字、動いている印、時刻、動き続ける点）。
// 絵は YUV 4:2:0（BT.601 の狭い幅）。y4m（YUV4MPEG2）でそのまま流せる。
import { eachPixel, GLYPH_HEIGHT, textWidth } from "./font";
import type { Vector } from "./pan-tilt";

type Rgb = readonly [number, number, number];

/** 3×3 の区画の色（上の段から）。 */
const CELL_COLORS: Rgb[][] = [
  [
    [214, 76, 76],
    [232, 150, 58],
    [214, 196, 64],
  ],
  [
    [78, 176, 92],
    [170, 172, 180],
    [64, 178, 190],
  ],
  [
    [70, 104, 204],
    [138, 88, 192],
    [204, 88, 160],
  ],
];
const ROW_LABELS = ["^ UP", "", "DOWN v"];
const COLUMN_LABELS = ["< LEFT", "", "RIGHT >"];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const YELLOW: Rgb = [255, 214, 0];

export function rgbToYuv([r, g, b]: Rgb): [number, number, number] {
  const y = 16 + (65.481 * r + 128.553 * g + 24.966 * b) / 255;
  const u = 128 + (-37.797 * r - 74.203 * g + 112 * b) / 255;
  const v = 128 + (112 * r - 93.786 * g - 18.214 * b) / 255;
  return [Math.round(y), Math.round(u), Math.round(v)];
}

/** y4m の頭の行。 */
export function y4mHeader(width: number, height: number, fps: number): string {
  return `YUV4MPEG2 W${width} H${height} F${fps}:1 Ip A1:1 C420jpeg\n`;
}

export const Y4M_FRAME_HEADER = "FRAME\n";

/** 向きを、数字の字にする（+0.10・-1.00）。 */
function signed(value: number): string {
  const fixed = Math.abs(value).toFixed(2);
  return `${value < 0 && fixed !== "0.00" ? "-" : "+"}${fixed}`;
}

/** YUV 4:2:0 の 1 枚に、四角と字を描く道具。 */
class Planes {
  readonly y: Uint8Array;
  readonly u: Uint8Array;
  readonly v: Uint8Array;

  constructor(
    readonly bytes: Uint8Array,
    readonly width: number,
    readonly height: number,
  ) {
    const luma = width * height;
    const chroma = (width / 2) * (height / 2);
    this.y = bytes.subarray(0, luma);
    this.u = bytes.subarray(luma, luma + chroma);
    this.v = bytes.subarray(luma + chroma, luma + chroma * 2);
  }

  fill(x0: number, y0: number, w: number, h: number, color: Rgb): void {
    const [cy, cu, cv] = rgbToYuv(color);
    const x1 = Math.min(this.width, x0 + w);
    const y1 = Math.min(this.height, y0 + h);
    const xs = Math.max(0, Math.floor(x0));
    const ys = Math.max(0, Math.floor(y0));
    for (let y = ys; y < y1; y++) this.y.fill(cy, y * this.width + xs, y * this.width + x1);
    const half = this.width / 2;
    for (let y = ys >> 1; y < (y1 + 1) >> 1; y++) {
      this.u.fill(cu, y * half + (xs >> 1), y * half + ((x1 + 1) >> 1));
      this.v.fill(cv, y * half + (xs >> 1), y * half + ((x1 + 1) >> 1));
    }
  }

  /** 字を書く（outline を渡せば、その色で縁取る）。 */
  text(text: string, x: number, y: number, scale: number, color: Rgb, outline?: Rgb): void {
    if (outline) {
      const o = Math.max(1, Math.round(scale / 2));
      eachPixel(text, (column, row) =>
        this.fill(
          x + column * scale - o,
          y + row * scale - o,
          scale + o * 2,
          scale + o * 2,
          outline,
        ),
      );
    }
    eachPixel(text, (column, row) =>
      this.fill(x + column * scale, y + row * scale, scale, scale, color),
    );
  }
}

export type PictureOptions = { width: number; height: number };

export class Picture {
  readonly width: number;
  readonly height: number;
  /** 見晴らしの大きさ（こまの 3 倍） */
  readonly panoramaWidth: number;
  readonly panoramaHeight: number;
  /** 1 こまのバイト数 */
  readonly frameSize: number;
  private readonly panorama: Planes;

  constructor({ width, height }: PictureOptions) {
    if (width % 2 !== 0 || height % 2 !== 0 || width < 64 || height < 64) {
      throw new Error("絵の幅と高さは、64 以上の偶数にする");
    }
    this.width = width;
    this.height = height;
    this.panoramaWidth = width * 3;
    this.panoramaHeight = height * 3;
    this.frameSize = width * height * 1.5;
    this.panorama = drawPanorama(this.panoramaWidth, this.panoramaHeight, width, height);
  }

  /** 向きに合う、見晴らしの左上（YUV 4:2:0 なので偶数）。パン +1 が右、チルト +1 が上。 */
  viewport({ pan, tilt }: Vector): { left: number; top: number } {
    const even = (value: number) => Math.round(value / 2) * 2;
    const p = Math.min(1, Math.max(-1, pan));
    const t = Math.min(1, Math.max(-1, tilt));
    return {
      left: even(((p + 1) / 2) * (this.panoramaWidth - this.width)),
      top: even(((1 - t) / 2) * (this.panoramaHeight - this.height)),
    };
  }

  /** 1 こま（Y・U・V を続けた物）。timeMs は、帯の時刻と、動き続ける点に使う。 */
  frame(view: Vector & { moving: boolean }, timeMs: number): Uint8Array {
    const { width, height } = this;
    const bytes = new Uint8Array(this.frameSize);
    const out = new Planes(bytes, width, height);
    const source = this.panorama;
    const { left, top } = this.viewport(view);
    for (let y = 0; y < height; y++) {
      const from = (top + y) * this.panoramaWidth + left;
      out.y.set(source.y.subarray(from, from + width), y * width);
    }
    const half = width / 2;
    const sourceHalf = this.panoramaWidth / 2;
    for (let y = 0; y < height / 2; y++) {
      const from = (top / 2 + y) * sourceHalf + left / 2;
      out.u.set(source.u.subarray(from, from + half), y * half);
      out.v.set(source.v.subarray(from, from + half), y * half);
    }
    drawOverlay(out, view, timeMs);
    return bytes;
  }
}

/** 見晴らしを描く（RGB で描いてから、YUV にする）。cellWidth・cellHeight は、こまの大きさ。 */
function drawPanorama(
  width: number,
  height: number,
  cellWidth: number,
  cellHeight: number,
): Planes {
  const rgb = new Float32Array(width * height * 3);
  const set = (x: number, y: number, color: Rgb) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const at = (y * width + x) * 3;
    rgb[at] = color[0];
    rgb[at + 1] = color[1];
    rgb[at + 2] = color[2];
  };
  const shade = (x: number, y: number, factor: number) => {
    const at = (y * width + x) * 3;
    rgb[at] = (rgb[at] ?? 0) * factor;
    rgb[at + 1] = (rgb[at + 1] ?? 0) * factor;
    rgb[at + 2] = (rgb[at + 2] ?? 0) * factor;
  };

  // 区画の色。区画の中で、上ほど明るく、右ほど少し明るい（少し動いても、色が変わる）
  for (let y = 0; y < height; y++) {
    const row = Math.min(2, Math.floor(y / cellHeight));
    const down = (y % cellHeight) / cellHeight;
    for (let x = 0; x < width; x++) {
      const column = Math.min(2, Math.floor(x / cellWidth));
      const right = (x % cellWidth) / cellWidth;
      const base = CELL_COLORS[row]?.[column] ?? WHITE;
      const factor = 1.12 - 0.3 * down + 0.08 * right;
      set(x, y, [base[0] * factor, base[1] * factor, base[2] * factor]);
    }
  }

  // 方眼: パン・チルトの 0.1 ごとに細い線、0.5 ごとに太い白い線。
  // こまの真ん中が、パン p の時に見晴らしの x = (p + 1.5) × cellWidth に来るので、線は x = cellWidth / 10 ごと
  const stepX = cellWidth / 10;
  const stepY = cellHeight / 10;
  for (let k = 0; k * stepX < width; k++) {
    const x = Math.round(k * stepX);
    if (k % 5 === 0) {
      for (let y = 0; y < height; y++) for (let d = -1; d <= 1; d++) set(x + d, y, [235, 235, 235]);
    } else {
      for (let y = 0; y < height; y++) shade(x, y, 0.6);
    }
  }
  for (let k = 0; k * stepY < height; k++) {
    const y = Math.round(k * stepY);
    if (k % 5 === 0) {
      for (let x = 0; x < width; x++) for (let d = -1; d <= 1; d++) set(x, y + d, [235, 235, 235]);
    } else {
      for (let x = 0; x < width; x++) shade(x, y, 0.6);
    }
  }

  // 太い線の交わる所に、そこへ向けた時のパン・チルト（P-0.5 T+1.0）
  const small = Math.max(1, Math.round(cellHeight / 180));
  for (let i = 0; i <= 6; i++) {
    for (let j = 0; j <= 6; j++) {
      const pan = i * 0.5 - 1.5;
      const tilt = 1.5 - j * 0.5;
      const label = `P${signed(pan).slice(0, 4)} T${signed(tilt).slice(0, 4)}`;
      drawRgbText(set, label, Math.round(i * 5 * stepX) + 4, Math.round(j * 5 * stepY) + 4, small);
    }
  }

  // 区画の大きな字（2 行。真ん中は CENTER）。区画の真ん中（十字が来る所）の少し上に置く
  const big = Math.max(2, Math.round(cellHeight / 60));
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      const lines = [ROW_LABELS[row] ?? "", COLUMN_LABELS[column] ?? ""].filter((l) => l !== "");
      if (lines.length === 0) lines.push("CENTER");
      const lineHeight = (GLYPH_HEIGHT + 3) * big;
      const blockTop = row * cellHeight + cellHeight / 2 - lines.length * lineHeight;
      lines.forEach((line, index) => {
        const x = column * cellWidth + (cellWidth - textWidth(line, big)) / 2;
        drawRgbText(set, line, Math.round(x), Math.round(blockTop + index * lineHeight), big);
      });
    }
  }

  return toYuv(rgb, width, height);
}

/** RGB の見晴らしに、黒い縁の白い字を書く。 */
function drawRgbText(
  set: (x: number, y: number, color: Rgb) => void,
  text: string,
  x: number,
  y: number,
  scale: number,
): void {
  const o = Math.max(1, Math.round(scale / 3));
  const square = (sx: number, sy: number, size: number, color: Rgb) => {
    for (let dy = 0; dy < size; dy++)
      for (let dx = 0; dx < size; dx++) set(sx + dx, sy + dy, color);
  };
  eachPixel(text, (column, row) =>
    square(x + column * scale - o, y + row * scale - o, scale + o * 2, BLACK),
  );
  eachPixel(text, (column, row) => square(x + column * scale, y + row * scale, scale, WHITE));
}

function toYuv(rgb: Float32Array, width: number, height: number): Planes {
  const planes = new Planes(new Uint8Array(width * height * 1.5), width, height);
  const at = (x: number, y: number, c: number) => rgb[(y * width + x) * 3 + c] ?? 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      planes.y[y * width + x] = rgbToYuv([at(x, y, 0), at(x, y, 1), at(x, y, 2)])[0];
    }
  }
  const half = width / 2;
  for (let y = 0; y < height / 2; y++) {
    for (let x = 0; x < half; x++) {
      const mean = (c: number) =>
        (at(2 * x, 2 * y, c) +
          at(2 * x + 1, 2 * y, c) +
          at(2 * x, 2 * y + 1, c) +
          at(2 * x + 1, 2 * y + 1, c)) /
        4;
      const [, u, v] = rgbToYuv([mean(0), mean(1), mean(2)]);
      planes.u[y * half + x] = u;
      planes.v[y * half + x] = v;
    }
  }
  return planes;
}

/** こまの上に重ねる物（見晴らしと一緒には動かない）。 */
function drawOverlay(out: Planes, view: Vector & { moving: boolean }, timeMs: number): void {
  const { width, height } = out;
  const scale = Math.max(1, Math.round(height / 180));

  // 真ん中の十字
  const arm = 12 * scale;
  const cx = width / 2;
  const cy = height / 2;
  out.fill(cx - arm - 1, cy - scale - 1, arm * 2 + 2, scale * 2 + 2, BLACK);
  out.fill(cx - scale - 1, cy - arm - 1, scale * 2 + 2, arm * 2 + 2, BLACK);
  out.fill(cx - arm, cy - scale, arm * 2, scale * 2, WHITE);
  out.fill(cx - scale, cy - arm, scale * 2, arm * 2, WHITE);

  // 下の帯: 向き・動いている印・時刻・動き続ける点
  const bar = (GLYPH_HEIGHT + 5) * scale;
  const textTop = height - bar + Math.round(2.5 * scale);
  out.fill(0, height - bar, width, bar, [16, 16, 16]);
  const position = `PAN ${signed(view.pan)} TILT ${signed(view.tilt)}`;
  out.text(position, 4 * scale, textTop, scale, WHITE);
  let x = 4 * scale + textWidth(position, scale) + 6 * scale;
  if (view.moving) {
    out.text("MOVING", x, textTop, scale, YELLOW);
  }
  x += textWidth("MOVING", scale) + 6 * scale;
  const date = new Date(timeMs);
  const pad = (n: number, size = 2) => String(n).padStart(size, "0");
  const clock = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}.${Math.floor(date.getUTCMilliseconds() / 100)}`;
  const clockLeft = width - 4 * scale - textWidth(clock, scale);
  out.text(clock, clockLeft, textTop, scale, WHITE);
  // 点は、時刻と向きの間を、2 秒で行って帰る
  const trackLeft = x;
  const trackRight = clockLeft - 6 * scale;
  if (trackRight - trackLeft > 8 * scale) {
    const phase = (timeMs % 2000) / 1000;
    const along = phase <= 1 ? phase : 2 - phase;
    const dot = 5 * scale;
    out.fill(
      Math.round(trackLeft + along * (trackRight - trackLeft - dot)),
      textTop + Math.round(scale),
      dot,
      dot,
      YELLOW,
    );
  }
}
