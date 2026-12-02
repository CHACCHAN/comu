import { expect, test } from "bun:test";
import {
  fitViewBox,
  framePicture,
  inkBounds,
  pictureUrl,
  viewBoxOf,
  withViewBox,
} from "./room-picture";

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="20" fill="#d9774a"/></svg>';

test("絵を、クリームの地（4:3）のまん中に置く", () => {
  expect(framePicture(PICTURE)).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768">' +
      '<rect width="1024" height="768" fill="#f4e6d2"/>' +
      '<svg x="232" y="104" width="560" height="560" viewBox="0 0 96 96">' +
      '<circle cx="48" cy="48" r="20" fill="#d9774a"/></svg></svg>',
  );
});

test("api の決めた形で始まらない SVG は、使わない", () => {
  expect(framePicture('<svg viewBox="0 0 96 96"><circle r="4"/></svg>')).toBeNull();
  expect(framePicture(`<p>hello</p>${PICTURE}`)).toBeNull();
  expect(framePicture(`${PICTURE}<script>alert(1)</script>`)).toBeNull();
  expect(
    framePicture('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" onload="x"'),
  ).toBeNull();
});

test("<img> に渡せる URL にする", () => {
  const url = pictureUrl(PICTURE);
  expect(url).toStartWith("data:image/svg+xml;charset=utf-8,%3Csvg");
  expect(decodeURIComponent(url.slice(url.indexOf(",") + 1))).toBe(PICTURE);
});

test("絵の viewBox を読む", () => {
  expect(viewBoxOf(PICTURE)).toEqual({ x: 0, y: 0, width: 96, height: 96 });
  expect(
    viewBoxOf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4,2.5 120 80"></svg>'),
  ).toEqual({ x: -4, y: 2.5, width: 120, height: 80 });
  // 数が足りない・大きさが無い・api の形でない物は、読まない
  expect(viewBoxOf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96"></svg>')).toBeNull();
  expect(viewBoxOf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 96"></svg>')).toBeNull();
  expect(viewBoxOf('<svg viewBox="0 0 96 96"></svg>')).toBeNull();
});

/** `width`×`height` の点（RGBA）。`ink` の範囲だけ、描いてある。 */
function pixels(
  width: number,
  height: number,
  ink: { left: number; top: number; right: number; bottom: number } | null,
  alpha = 255,
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  if (ink === null) return data;
  for (let y = ink.top; y < ink.bottom; y++) {
    for (let x = ink.left; x < ink.right; x++) data[(y * width + x) * 4 + 3] = alpha;
  }
  return data;
}

test("描いてある範囲を見つける。うっすらした点と、何も無い絵は、数えない", () => {
  const ink = { left: 3, top: 5, right: 9, bottom: 8 };
  expect(inkBounds(pixels(12, 10, ink), 12, 10)).toEqual(ink);
  expect(inkBounds(pixels(12, 10, ink, 10), 12, 10)).toBeNull();
  expect(inkBounds(pixels(12, 10, null), 12, 10)).toBeNull();
});

test("小さく、片寄せて描いた絵を、まん中に、升いっぱいにする", () => {
  // 96×96 の絵を 192×192 の点に写した。描いてあるのは、左上に寄った 96×48 の点（絵の単位で 48×24）
  const fitted = fitViewBox(
    { x: 0, y: 0, width: 96, height: 96 },
    { left: 20, top: 40, right: 116, bottom: 88 },
    192,
    192,
  );
  // 長い辺（48）に、両側 5% ずつの余白。正方形で、描いてある所がまん中
  expect(fitted).toEqual({ x: 7.6, y: 5.6, width: 52.8, height: 52.8 });
  expect(fitted.x + fitted.width / 2).toBeCloseTo(34);
  expect(fitted.y + fitted.height / 2).toBeCloseTo(32);
});

test("点のような絵は、引き伸ばしすぎない", () => {
  const fitted = fitViewBox(
    { x: 0, y: 0, width: 96, height: 96 },
    { left: 94, top: 94, right: 98, bottom: 98 },
    192,
    192,
  );
  expect(fitted).toEqual({ x: 33.6, y: 33.6, width: 28.8, height: 28.8 });
});

test("viewBox を入れ替えても、中身は変わらない", () => {
  const fitted = withViewBox(PICTURE, { x: 7.6, y: -5.6, width: 52.8, height: 52.8 });
  expect(fitted).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="7.6 -5.6 52.8 52.8"><circle cx="48" cy="48" r="20" fill="#d9774a"/></svg>',
  );
  // 入れ替えた後も、部屋の画像の形にできる
  expect(framePicture(fitted)).toContain(
    '<svg x="232" y="104" width="560" height="560" viewBox="7.6 -5.6 52.8 52.8">',
  );
  expect(withViewBox("<p>hello</p>", { x: 0, y: 0, width: 1, height: 1 })).toBe("<p>hello</p>");
});
