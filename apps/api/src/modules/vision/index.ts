// vision: 絵（カメラの 1 枚）から、特徴ベクトルを取る。持つテーブルは無い。
// ONNX Runtime（onnxruntime-node）と、絵の読み取り（sharp）に触るのは、このモジュールだけ。
// モデルは、環境変数 `VISION_MODEL_PATH` の ONNX のファイル（イメージには入れない）。無ければ、使わない。
// ほかのモジュールは、自分の ports から使う（中身は app.ts が渡す。いまは car）。
export {
  createVision,
  type Vision,
  VisionError,
  type VisionErrorCode,
  type VisionOptions,
  type VisionRegion,
} from "./vision";
