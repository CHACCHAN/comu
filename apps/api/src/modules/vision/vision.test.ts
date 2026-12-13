import { expect, test } from "bun:test";
import { join } from "node:path";
import sharp from "sharp";
import { createVision, VisionError } from "./index";

// 本物の ONNX Runtime を、とても小さいモデル（testdata/。色の平均を出すだけ）で通す。
const TINY_CLS = join(import.meta.dir, "testdata/tiny-cls.onnx");
const TINY_POOLED = join(import.meta.dir, "testdata/tiny-pooled.onnx");

type Color = { r: number; g: number; b: number };
const RED: Color = { r: 220, g: 30, b: 30 };
const BLUE: Color = { r: 30, g: 30, b: 220 };

/** 1 色の絵（JPEG）。`right` があれば、右の半分を、その色にする。 */
async function picture(left: Color, right?: Color): Promise<Uint8Array> {
  const base = sharp({ create: { width: 64, height: 32, channels: 3, background: left } });
  const done =
    right === undefined
      ? base
      : base.composite([
          {
            input: await sharp({
              create: { width: 32, height: 32, channels: 3, background: right },
            })
              .png()
              .toBuffer(),
            left: 32,
            top: 0,
          },
        ]);
  return new Uint8Array(await done.jpeg({ quality: 95 }).toBuffer());
}

function cos(a: Float32Array, b: Float32Array): number {
  return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof VisionError) return error.code;
    throw error;
  }
  throw new Error("断らなかった");
}

test("モデルが無ければ、使えない。特徴を頼むと vision_unavailable で断る", async () => {
  const vision = createVision({});
  expect(vision.enabled).toBe(false);
  expect(vision.modelName).toBeNull();
  expect(await codeOf(vision.embed(await picture(RED)))).toBe("vision_unavailable");
});

test("モデルのファイルが無ければ、使えない（api は落ちない）", () => {
  const vision = createVision({ modelPath: "/nonexistent/model.onnx" });
  expect(vision.enabled).toBe(false);
  expect(vision.modelName).toBeNull();
});

test("モデルとして読めないファイルは、初めて使う時に分かり、その後は使えない", async () => {
  const vision = createVision({ modelPath: import.meta.path });
  expect(vision.enabled).toBe(true);
  expect(await codeOf(vision.embed(await picture(RED)))).toBe("vision_unavailable");
  expect(vision.enabled).toBe(false);
});

test("絵の特徴は、長さ 1 のベクトル。同じ絵は同じ、色の違う絵は違う", async () => {
  const vision = createVision({ modelPath: TINY_CLS });
  expect(vision.enabled).toBe(true);
  expect(vision.modelName).toBe("testdata/tiny-cls.onnx");
  const [red, again, blue] = await Promise.all([
    vision.embed(await picture(RED)),
    vision.embed(await picture(RED)),
    vision.embed(await picture(BLUE)),
  ]);
  expect(red).toHaveLength(3);
  expect(cos(red, red)).toBeCloseTo(1, 5);
  expect(cos(red, again)).toBeCloseTo(1, 5);
  expect(cos(red, blue)).toBeLessThan(0.5);
});

test("範囲を渡すと、その所だけを見る", async () => {
  const vision = createVision({ modelPath: TINY_CLS });
  const both = await picture(RED, BLUE);
  const red = await vision.embed(await picture(RED));
  const blue = await vision.embed(await picture(BLUE));
  const left = await vision.embed(both, { x: 0, y: 0, width: 0.4, height: 1 });
  const right = await vision.embed(both, { x: 0.6, y: 0, width: 0.4, height: 1 });
  expect(cos(left, red)).toBeGreaterThan(0.99);
  expect(cos(right, blue)).toBeGreaterThan(0.99);
  expect(cos(left, right)).toBeLessThan(0.5);
});

test("pooler_output のあるモデルでは、それを使う", async () => {
  const cls = createVision({ modelPath: TINY_CLS });
  const pooled = createVision({ modelPath: TINY_POOLED });
  const image = await picture(RED);
  // 小さいモデルの pooler_output は、last_hidden_state の符号を逆にした物
  expect(cos(await cls.embed(image), await pooled.embed(image))).toBeCloseTo(-1, 5);
});

test("白黒の絵（夜の赤外線）と PNG も読める", async () => {
  const vision = createVision({ modelPath: TINY_CLS });
  const grey = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#777" } })
    .greyscale()
    .jpeg()
    .toBuffer();
  const png = await sharp({ create: { width: 40, height: 40, channels: 4, background: "#c22" } })
    .png()
    .toBuffer();
  expect(await vision.embed(new Uint8Array(grey))).toHaveLength(3);
  expect(await vision.embed(new Uint8Array(png))).toHaveLength(3);
});

test("絵でない物は vision_image_unreadable で断る。その後も使える", async () => {
  const vision = createVision({ modelPath: TINY_CLS });
  expect(await codeOf(vision.embed(new TextEncoder().encode("絵ではない")))).toBe(
    "vision_image_unreadable",
  );
  expect(await codeOf(vision.thumbnail(new Uint8Array([1, 2, 3])))).toBe("vision_image_unreadable");
  expect(vision.enabled).toBe(true);
  expect(await vision.embed(await picture(RED))).toHaveLength(3);
});

test("小さな絵は、範囲を切り抜いた JPEG。長い辺は決めた長さまで", async () => {
  const vision = createVision({});
  const big = await sharp({ create: { width: 1280, height: 720, channels: 3, background: RED } })
    .jpeg()
    .toBuffer();
  const whole = await sharp(await vision.thumbnail(new Uint8Array(big))).metadata();
  expect(whole.format).toBe("jpeg");
  expect([whole.width, whole.height]).toEqual([320, 180]);
  const part = await sharp(
    await vision.thumbnail(new Uint8Array(big), { x: 0.5, y: 0, width: 0.25, height: 1 }),
  ).metadata();
  expect([part.width, part.height]).toEqual([142, 320]);
  // 小さい絵は、大きくしない
  const small = await sharp(await vision.thumbnail(await picture(RED))).metadata();
  expect([small.width, small.height]).toEqual([64, 32]);
});
