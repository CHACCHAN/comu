import { expect, test } from "bun:test";
import { fakePicture, UNSAFE_PICTURE } from "@comu/fake-llm";
import { ROOM_PICTURE_SVG_MAX } from "@comu/shared";
import { sanitizeSvg } from "./svg";

const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">';

test("決まりどおりの絵は、そのまま通る", () => {
  for (let index = 0; index < 4; index += 1) {
    expect(sanitizeSvg(fakePicture(index))).toBe(fakePicture(index));
  }
});

test("説明の字と Markdown の囲みに包まれていても、絵だけを取り出す", () => {
  const reply = `はい、どうぞ。\n\n\`\`\`svg\n${fakePicture(1)}\n\`\`\`\n\n以上です。`;
  expect(sanitizeSvg(reply)).toBe(fakePicture(1));
});

test("script・style・リンク・画像・字・イベントの属性・外を指す値は、落とす", () => {
  const svg = sanitizeSvg(UNSAFE_PICTURE);
  expect(svg).toBe(
    `${HEAD}<rect x="40" y="40" width="30" height="30"/><circle cx="48" cy="48" r="20" fill="#f5b83d"/></svg>`,
  );
});

test("通さない要素の中の形も、通さない", () => {
  const svg = sanitizeSvg(
    '<svg viewBox="0 0 10 10"><defs><clipPath id="c"><rect width="5" height="5"/></clipPath></defs>' +
      '<mask><circle r="3"/></mask><g><g><path d="M1 1h8"/></g></g></svg>',
  );
  expect(svg).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g><g><path d="M1 1h8"/></g></g></svg>',
  );
});

test("属性の値に、引用符・山かっこ・スクリプトの道を入れても、その属性ごと落ちる", () => {
  const svg = sanitizeSvg(
    `<svg viewBox="0 0 96 96"><rect x="1" fill="javascript:alert(1)" stroke='"><script>' width="9" height="9"/>` +
      '<circle r="4" fill="&quot;onload=alert(1)" transform="rotate(45 48 48)"/></svg>',
  );
  expect(svg).toBe(
    `${HEAD}<rect x="1" width="9" height="9"/><circle r="4" transform="rotate(45 48 48)"/></svg>`,
  );
});

test("根の大きさと、おかしな viewBox は、決まった物に直す", () => {
  expect(
    sanitizeSvg('<svg width="9999" height="9999" viewBox="javascript:1"><circle r="4"/></svg>'),
  ).toBe(`${HEAD}<circle r="4"/></svg>`);
  expect(sanitizeSvg('<SVG viewBox="0,0,24,24"><CIRCLE R="4"/></SVG>')).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0,0,24,24"><circle r="4"/></svg>',
  );
});

test("閉じ忘れた要素は、閉じて返す。途中で切れた返事も、残った形で絵にする", () => {
  expect(
    sanitizeSvg('<svg viewBox="0 0 96 96"><g fill="#d9774a"><rect width="9" height="9">'),
  ).toBe(`${HEAD}<g fill="#d9774a"><rect width="9" height="9"/></g></svg>`);
});

test("絵が無い・形が 1 つも残らない・多すぎる・長すぎる返事は、使わない", () => {
  expect(sanitizeSvg("すみません、絵は作れません。")).toBeNull();
  expect(sanitizeSvg("<div><svg-like/></div>")).toBeNull();
  expect(sanitizeSvg('<svg viewBox="0 0 96 96"><text>hello</text></svg>')).toBeNull();
  expect(sanitizeSvg('<svg viewBox="0 0 96 96"><g></g></svg>')).toBeNull();
  expect(sanitizeSvg(`<svg>${'<circle r="1"/>'.repeat(81)}</svg>`)).toBeNull();
  // 形の 1 つずつは通るが、合わせると長すぎる
  const paths = `<path d="${"M1 1h8".repeat(500)}"/>`.repeat(10);
  expect(paths.length).toBeGreaterThan(ROOM_PICTURE_SVG_MAX);
  expect(sanitizeSvg(`<svg>${paths}</svg>`)).toBeNull();
});
