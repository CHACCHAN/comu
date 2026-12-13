// vision の試験に使う、とても小さい ONNX のモデルを作る（本物の DINO は大きく、git に入れないので）。
//
//   bun apps/api/src/modules/vision/testdata/make-tiny-models.ts
//
// どちらも、入力は `pixel_values`（[1, 3, 224, 224] の float32）で、絵の色の平均（3 つの数）を出すだけ:
//   tiny-cls.onnx     出力は `last_hidden_state`（[1, 1, 3]）だけ。DINOv2 の形（先頭のトークンを使う）
//   tiny-pooled.onnx  `last_hidden_state`（[1, 1, 3]）と、符号を逆にした `pooler_output`（[1, 3]）。DINOv3 の形（pooler_output を使う）
// 色の違う絵は、違うベクトルになるので、car の試験と e2e でも、「ある時」「ない時」の絵を、色で分けられる。
// ONNX のファイルは protobuf。ここでは、要る所だけを、手で書き出す（道具を足さないため）。
import { join } from "node:path";

const FLOAT = 1;
const INT64 = 7;

function varint(value: number): number[] {
  const bytes: number[] = [];
  let rest = value;
  while (rest > 0x7f) {
    bytes.push((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128);
  }
  bytes.push(rest);
  return bytes;
}
const num = (field: number, value: number) => [...varint(field << 3), ...varint(value)];
const bytes = (field: number, value: number[]) => [
  ...varint((field << 3) | 2),
  ...varint(value.length),
  ...value,
];
const text = (field: number, value: string) => bytes(field, [...new TextEncoder().encode(value)]);

/** ValueInfoProto（名前と、float32 のテンソルの形）。 */
function valueInfo(name: string, dims: number[]): number[] {
  const shape = dims.flatMap((dim) => bytes(1, num(1, dim)));
  const tensor = [...num(1, FLOAT), ...bytes(2, shape)];
  return [...text(1, name), ...bytes(2, bytes(1, tensor))];
}

/** NodeProto。 */
function node(op: string, inputs: string[], outputs: string[]): number[] {
  return [
    ...inputs.flatMap((name) => text(1, name)),
    ...outputs.flatMap((name) => text(2, name)),
    ...text(4, op),
  ];
}

/** TensorProto（int64 の 1 次元。Reshape の形に使う）。 */
function shapeTensor(name: string, values: number[]): number[] {
  return [
    ...num(1, values.length),
    ...num(2, INT64),
    ...bytes(7, values.flatMap(varint)),
    ...text(8, name),
  ];
}

function model(pooled: boolean): Uint8Array {
  const nodes = [
    node("GlobalAveragePool", ["pixel_values"], ["mean"]),
    node("Reshape", ["mean", "token_shape"], ["last_hidden_state"]),
    ...(pooled
      ? [
          node("Neg", ["mean"], ["negative"]),
          node("Reshape", ["negative", "pooled_shape"], ["pooler_output"]),
        ]
      : []),
  ];
  const graph = [
    ...nodes.flatMap((item) => bytes(1, item)),
    ...text(2, pooled ? "tiny-pooled" : "tiny-cls"),
    ...bytes(5, shapeTensor("token_shape", [1, 1, 3])),
    ...(pooled ? bytes(5, shapeTensor("pooled_shape", [1, 3])) : []),
    ...bytes(11, valueInfo("pixel_values", [1, 3, 224, 224])),
    ...bytes(12, valueInfo("last_hidden_state", [1, 1, 3])),
    ...(pooled ? bytes(12, valueInfo("pooler_output", [1, 3])) : []),
  ];
  // ir_version 8、opset 13
  return new Uint8Array([
    ...num(1, 8),
    ...text(2, "comu"),
    ...bytes(7, graph),
    ...bytes(8, [...text(1, ""), ...num(2, 13)]),
  ]);
}

await Bun.write(join(import.meta.dir, "tiny-cls.onnx"), model(false));
await Bun.write(join(import.meta.dir, "tiny-pooled.onnx"), model(true));
console.log("作った: tiny-cls.onnx・tiny-pooled.onnx");
