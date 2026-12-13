// 開発で使う、絵の特徴を取るモデル（DINOv3 ViT-S/16 の ONNX）を取ってくる。
//
//   bun run --filter '@comu/api' vision:model
//
// 置き場は `.devcontainer/data/models/dinov3-vits16/`（git には入れない。約 86 MB）。取った後に、`.env` に書く 1 行を出す
// （`.env` には、書かない）。もうあって、中身が合っていれば、取り直さない。
// モデルは Meta の DINOv3（ライセンスは「DINOv3 License」。Apache ではない。使う前に読む:
// https://ai.meta.com/resources/models-and-libraries/dinov3-license ）。comu のイメージにも git にも、入れない。
// ほかのモデル（DINOv2 small など。ViT の形で、`pooler_output` か `last_hidden_state` を出す ONNX）を使う時は、
// 自分で置いて、`VISION_MODEL_PATH` を、そのファイルに向ける。
import { mkdir, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

const REPO = "onnx-community/dinov3-vits16-pretrain-lvd1689m-ONNX";
/** 取ってくる版（Hugging Face のコミット）。中身は、下の SHA-256 で確かめる */
const REVISION = "48988dfe73065df8d6f5ccc0edc7c8bcf307de41";
const FILES = [
  {
    name: "model.onnx",
    sha256: "bb75e9e30ff382ecdbd150266445ab41272be4acc85fd3563218dd89781e36da",
  },
  {
    // 重み。model.onnx が、同じ場所の、この名前のファイルを読む
    name: "model.onnx_data",
    sha256: "1eff0bb9f4fdef831ca61c8bc2b5c88d8cc21ef4756d3b483d9b9c15d8d5d27f",
  },
] as const;

const ROOT = resolve(import.meta.dir, "../../..");
const DIR = join(ROOT, ".devcontainer/data/models/dinov3-vits16");

async function sha256Of(path: string): Promise<string | null> {
  const file = Bun.file(path);
  if (!(await file.exists())) return null;
  const hasher = new Bun.CryptoHasher("sha256");
  for await (const chunk of file.stream()) hasher.update(chunk);
  return hasher.digest("hex");
}

await mkdir(DIR, { recursive: true });
for (const { name, sha256 } of FILES) {
  const path = join(DIR, name);
  if ((await sha256Of(path)) === sha256) {
    console.log(`${name}: もうある`);
    continue;
  }
  console.log(`${name}: 取ってくる…`);
  const response = await fetch(`https://huggingface.co/${REPO}/resolve/${REVISION}/onnx/${name}`);
  if (!response.ok) throw new Error(`${name} を取れない（${response.status}）`);
  const partial = `${path}.part`;
  await Bun.write(partial, response);
  const got = await sha256Of(partial);
  if (got !== sha256) {
    await rm(partial, { force: true });
    throw new Error(`${name} の中身が、決めた物と違う（SHA-256 が ${got}）`);
  }
  await rename(partial, path);
}

console.log(`\n置いた所: ${DIR}`);
console.log("`.env` に、次の 1 行を足す（足した後、`bun dev` を起こし直す）:\n");
console.log(`VISION_MODEL_PATH=${join(DIR, "model.onnx")}`);
