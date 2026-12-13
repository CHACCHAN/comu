// 絵の特徴を取る仕組み（ONNX Runtime・sharp・モデル）が、この場所で動くかを確かめる。
//
//   bun scripts/vision-check.ts [モデルの ONNX のファイル]
//
// ファイルを言わなければ、`VISION_MODEL_PATH`。それも無ければ、試験用の小さいモデル（色の平均を出すだけ）。
// 本番のイメージの中でも動く（CI が、書けない・root でない設定で、これを回す）。モデルを置いた後に、読めるかを確かめるのにも使う。
import { join } from "node:path";
import sharp from "sharp";
import { createVision } from "../src/modules/vision";

const modelPath =
  process.argv[2] ??
  process.env.VISION_MODEL_PATH ??
  join(import.meta.dir, "../src/modules/vision/testdata/tiny-cls.onnx");

const vision = createVision({ modelPath });
const picture = await sharp({
  create: { width: 320, height: 180, channels: 3, background: { r: 200, g: 40, b: 40 } },
})
  .jpeg()
  .toBuffer();

const started = performance.now();
const feature = await vision.embed(new Uint8Array(picture));
const first = performance.now() - started;
const again = performance.now();
await vision.embed(new Uint8Array(picture));
console.log(
  `vision: ${vision.modelName} は動く（特徴の長さ ${feature.length}、初めの 1 枚 ${Math.round(first)} ms、次の 1 枚 ${Math.round(performance.now() - again)} ms）`,
);
