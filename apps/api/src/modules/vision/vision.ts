// 絵から特徴ベクトルを取る。モデルは、絵を 1 枚入れると、その絵を表す数の並び（特徴ベクトル）を出す、ViT の形の ONNX
// （DINOv3 ViT-S/16・DINOv2 small で確かめてある）。似た絵は、近いベクトルになる。
// onnxruntime-node と sharp は、初めて使う時に読み込む（使わない api の起動を遅くしない。読み込めなくても、api は落ちない）。
import { accessSync, constants } from "node:fs";
import { basename, dirname } from "node:path";
import type { InferenceSession } from "onnxruntime-node";

/** 絵の中の範囲（左上と、幅・高さ。どれも、絵の幅・高さに対する割合 0〜1）。 */
export type VisionRegion = { x: number; y: number; width: number; height: number };

/**
 * 断る時の訳。vision_unavailable＝モデルが無い・読み込めない・動かない、
 * vision_image_unreadable＝渡された物が、絵として読めない。
 */
export type VisionErrorCode = "vision_unavailable" | "vision_image_unreadable";

export class VisionError extends Error {
  readonly code: VisionErrorCode;

  constructor(code: VisionErrorCode, message: string) {
    super(message);
    this.name = "VisionError";
    this.code = code;
  }
}

export type VisionOptions = {
  /** ONNX のモデルのファイル。無ければ、使わない（`enabled` は false） */
  modelPath?: string;
};

export type Vision = {
  /** 特徴を取れるか（モデルのファイルがあり、まだ、読み込みにしくじっていない） */
  readonly enabled: boolean;
  /** モデルの名前（ファイルの場所の、後ろの 2 つ。`dinov3-vits16/model.onnx` など）。モデルが無ければ null */
  readonly modelName: string | null;
  /**
   * 絵（JPEG・PNG・WebP）の、その範囲（無ければ全部）の特徴ベクトル。長さを 1 に直してある（2 つの内積が、そのまま cos）。
   * 取れない時は `VisionError` で断る。
   */
  embed: (image: Uint8Array, region?: VisionRegion | null) => Promise<Float32Array>;
  /**
   * 絵の、その範囲（無ければ全部）を、長い辺が `maxSide`（省けば 320）px までの JPEG にする（モデルは使わない）。
   * 読めない時は `VisionError`（vision_image_unreadable）。
   */
  thumbnail: (
    image: Uint8Array,
    region?: VisionRegion | null,
    maxSide?: number,
  ) => Promise<Uint8Array>;
};

/** モデルに入れる絵の、1 辺の長さ（px）。ViT の切れ目（14・16）のどちらでも割り切れる */
const INPUT_SIZE = 224;
/** ImageNet の平均と散らばり（DINO の前処理） */
const MEAN = [0.485, 0.456, 0.406] as const;
const STD = [0.229, 0.224, 0.225] as const;
/** 推論に使うスレッドの数（api のほかの仕事を止めない） */
const THREADS = 2;
const DEFAULT_THUMBNAIL_SIDE = 320;

type Ort = typeof import("onnxruntime-node");
type Loaded = { ort: Ort; session: InferenceSession };

export function createVision(options: VisionOptions): Vision {
  const modelPath = (options.modelPath ?? "").trim();
  let enabled = false;
  if (modelPath !== "") {
    try {
      accessSync(modelPath, constants.R_OK);
      enabled = true;
    } catch {
      console.warn(`vision: モデルのファイル（${modelPath}）を読めない。絵の特徴は取らない`);
    }
  }
  const modelName = enabled ? `${basename(dirname(modelPath))}/${basename(modelPath)}` : null;

  let loading: Promise<Loaded> | null = null;
  /** 推論は 1 つずつ（同時に走らせて、CPU を取り合わない） */
  let queue: Promise<unknown> = Promise.resolve();

  function load(): Promise<Loaded> {
    if (!enabled) {
      return Promise.reject(new VisionError("vision_unavailable", "絵のモデルが入っていない"));
    }
    loading ??= (async () => {
      try {
        const ort = await import("onnxruntime-node");
        const session = await ort.InferenceSession.create(modelPath, {
          intraOpNumThreads: THREADS,
          interOpNumThreads: 1,
        });
        return { ort, session };
      } catch (error) {
        enabled = false;
        console.warn(
          `vision: モデル（${modelPath}）を読み込めない（${error instanceof Error ? error.message : "?"}）。絵の特徴は取らない`,
        );
        throw new VisionError("vision_unavailable", "絵のモデルを読み込めない");
      }
    })();
    return loading;
  }

  async function run(image: Uint8Array, region: VisionRegion | null): Promise<Float32Array> {
    const { ort, session } = await load();
    const pixels = await pixelsOf(image, region);
    const inputName = session.inputNames[0];
    if (inputName === undefined) {
      throw new VisionError("vision_unavailable", "絵のモデルに、入力が無い");
    }
    let outputs: InferenceSession.ReturnType;
    try {
      const input = new ort.Tensor("float32", pixels, [1, 3, INPUT_SIZE, INPUT_SIZE]);
      outputs = await session.run({ [inputName]: input });
    } catch (error) {
      throw new VisionError(
        "vision_unavailable",
        `絵のモデルが動かない（${error instanceof Error ? error.message : "?"}）`,
      );
    }
    return normalized(featureOf(outputs, session.outputNames));
  }

  return {
    get enabled() {
      return enabled;
    },
    modelName,
    embed(image, region) {
      const result = queue.then(() => run(image, region ?? null));
      queue = result.catch(() => undefined);
      return result;
    },
    async thumbnail(image, region, maxSide = DEFAULT_THUMBNAIL_SIDE) {
      try {
        const cropped = await cropOf(image, region ?? null);
        const jpeg = await cropped
          .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#000000" })
          .jpeg({ quality: 72 })
          .toBuffer();
        return new Uint8Array(jpeg);
      } catch (error) {
        throw asUnreadable(error);
      }
    },
  };
}

function asUnreadable(error: unknown): VisionError {
  if (error instanceof VisionError) return error;
  return new VisionError(
    "vision_image_unreadable",
    `絵として読めない（${error instanceof Error ? error.message : "?"}）`,
  );
}

/** 絵を開き、その範囲を切り抜く（まだ、縮めていない）。 */
async function cropOf(image: Uint8Array, region: VisionRegion | null) {
  const { default: sharp } = await import("sharp");
  // 向き（EXIF）を直してから切り抜く。少し欠けた絵（カメラの 1 枚は、時々そうなる）も、読める所まで読む
  const picture = sharp(image, { failOn: "none" }).rotate();
  if (region === null) return picture;
  const { width, height } = await picture.metadata();
  if (!width || !height) throw new VisionError("vision_image_unreadable", "絵の大きさが分からない");
  const left = Math.min(width - 1, Math.max(0, Math.round(region.x * width)));
  const top = Math.min(height - 1, Math.max(0, Math.round(region.y * height)));
  return picture.extract({
    left,
    top,
    width: Math.min(width - left, Math.max(1, Math.round(region.width * width))),
    height: Math.min(height - top, Math.max(1, Math.round(region.height * height))),
  });
}

/** モデルに入れる数の並び（[1, 3, 224, 224]。色ごとに、平均を引いて、散らばりで割る）。 */
async function pixelsOf(image: Uint8Array, region: VisionRegion | null): Promise<Float32Array> {
  let data: Uint8Array;
  let channels: number;
  try {
    const cropped = await cropOf(image, region);
    const raw = await cropped
      .resize(INPUT_SIZE, INPUT_SIZE, { fit: "fill" })
      .flatten({ background: "#000000" })
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    data = raw.data;
    channels = raw.info.channels;
  } catch (error) {
    throw asUnreadable(error);
  }
  const area = INPUT_SIZE * INPUT_SIZE;
  if (channels < 1 || data.length < area * channels) {
    throw new VisionError("vision_image_unreadable", "絵の中身が足りない");
  }
  const pixels = new Float32Array(3 * area);
  for (let color = 0; color < 3; color++) {
    // 白黒の絵（夜の赤外線）は、1 つの色を 3 つに写す
    const from = channels >= 3 ? color : 0;
    const mean = MEAN[color] ?? 0;
    const std = STD[color] ?? 1;
    for (let i = 0; i < area; i++) {
      pixels[color * area + i] = ((data[i * channels + from] ?? 0) / 255 - mean) / std;
    }
  }
  return pixels;
}

/**
 * モデルの出力から、絵 1 枚ぶんの特徴を取り出す。`pooler_output`（[1, D]）があればそれ、
 * 無ければ `last_hidden_state`（[1, 切れ目の数, D]）の先頭（CLS のトークン）。名前の違うモデルは、初めの出力を、形で見分ける。
 */
function featureOf(
  outputs: InferenceSession.ReturnType,
  outputNames: readonly string[],
): Float32Array {
  const output =
    outputs.pooler_output ?? outputs.last_hidden_state ?? outputs[outputNames[0] ?? ""];
  const data = output?.data;
  if (output === undefined || !(data instanceof Float32Array)) {
    throw new VisionError("vision_unavailable", "絵のモデルの出力が、float32 でない");
  }
  const size = output.dims.at(-1);
  if (size === undefined || size < 1 || data.length < size) {
    throw new VisionError("vision_unavailable", "絵のモデルの出力の形が、分からない");
  }
  return data.slice(0, size);
}

/** 長さを 1 に直す。 */
function normalized(feature: Float32Array): Float32Array {
  let sum = 0;
  for (const value of feature) sum += value * value;
  const length = Math.sqrt(sum);
  if (!Number.isFinite(length) || length === 0) {
    throw new VisionError("vision_unavailable", "絵の特徴が、数にならない");
  }
  return feature.map((value) => value / length);
}
