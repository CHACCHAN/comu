// 絵に字を書くための、小さなビットマップの書体（5×7。英大文字・数字・記号と、矢印）。
// 1 字は 7 行。各行は 5 ビット（左の列がいちばん上のビット）を、16 進の 2 桁で書く。

const SOURCE: Record<string, string> = {
  " ": "00000000000000",
  "0": "0e11131519110e",
  "1": "040c040404040e",
  "2": "0e11010204081f",
  "3": "1f02040201110e",
  "4": "02060a121f0202",
  "5": "1f101e0101110e",
  "6": "0608101e11110e",
  "7": "1f010204080808",
  "8": "0e11110e11110e",
  "9": "0e11110f01020c",
  A: "0e1111111f1111",
  B: "1e11111e11111e",
  C: "0e11101010110e",
  D: "1c12111111121c",
  E: "1f10101e10101f",
  F: "1f10101e101010",
  G: "0e11101711110f",
  H: "1111111f111111",
  I: "0e04040404040e",
  J: "0702020202120c",
  K: "11121418141211",
  L: "1010101010101f",
  M: "111b1515111111",
  N: "11111915131111",
  O: "0e11111111110e",
  P: "1e11111e101010",
  Q: "0e11111115120d",
  R: "1e11111e141211",
  S: "0f10100e01011e",
  T: "1f040404040404",
  U: "1111111111110e",
  V: "11111111110a04",
  W: "1111111515150a",
  X: "11110a040a1111",
  Y: "1111110a040404",
  Z: "1f01020408101f",
  "-": "0000001f000000",
  "+": "0004041f040400",
  ".": "00000000000c0c",
  ":": "000c0c000c0c00",
  "=": "00001f001f0000",
  "/": "00010204081000",
  // 矢印（< > ^ v を、向きの印として描く）
  "<": "0004081f080400",
  ">": "0004021f020400",
  "^": "040e1504040404",
  v: "04040404150e04",
};

const GLYPHS = new Map<string, number[]>(
  Object.entries(SOURCE).map(([char, hex]) => [
    char,
    Array.from({ length: 7 }, (_, row) => Number.parseInt(hex.slice(row * 2, row * 2 + 2), 16)),
  ]),
);

export const GLYPH_WIDTH = 5;
export const GLYPH_HEIGHT = 7;

/** 字の形（7 行）。無い字は、空白。 */
export function glyph(char: string): number[] {
  return GLYPHS.get(char) ?? GLYPHS.get(char.toUpperCase()) ?? (GLYPHS.get(" ") as number[]);
}

/** scale 倍で書いた時の幅（字の間に 1 列あける）。 */
export function textWidth(text: string, scale: number): number {
  return text.length === 0 ? 0 : (text.length * (GLYPH_WIDTH + 1) - 1) * scale;
}

/** 字の点ごとに plot(x, y) を呼ぶ（scale 倍の四角を塗るのは、呼ぶ側）。 */
export function eachPixel(text: string, plot: (column: number, row: number) => void): void {
  [...text].forEach((char, index) => {
    const rows = glyph(char);
    for (let row = 0; row < GLYPH_HEIGHT; row++) {
      const bits = rows[row] ?? 0;
      for (let column = 0; column < GLYPH_WIDTH; column++) {
        if (bits & (1 << (GLYPH_WIDTH - 1 - column))) plot(index * (GLYPH_WIDTH + 1) + column, row);
      }
    }
  });
}
