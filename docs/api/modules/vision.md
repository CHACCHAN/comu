# vision（絵の特徴）

`apps/api/src/modules/vision/`。絵（カメラの 1 枚）から、特徴ベクトルを取る。持つテーブルは無い。

2026-12-13 に、「車が家にあるか」（[car](car.md)）のために足した。モデルは、利用者と相談して、DINOv3 ViT-S/16（ONNX）を、api の中で CPU で動かす形にした（下の「決まりと、その訳」）。

## 役目

受け持つ事:

- 絵（JPEG・PNG・WebP）の、言われた範囲（無ければ全部）を、モデルに通して、特徴ベクトル（長さ 1）にする（`embed`）。似た絵は、近いベクトルになる。
- 絵の、言われた範囲の、小さな JPEG を作る（`thumbnail`。見本の絵を、管理者に見せるため）。
- ONNX Runtime（`onnxruntime-node`）と、絵の読み取り（`sharp`）に触るのは、ここだけ。

受け持たない事:

- 絵を取ってくる事（[homeassistant](homeassistant.md) の `cameraSnapshot`）。
- 特徴を比べて、何かを決める事（[car](car.md) の `judge.ts`）。
- モデルのファイルを用意する事（イメージには入れない。開発は `scripts/vision-model.ts`、本番はボリューム）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createVision`・`VisionError`・型 `Vision`・`VisionOptions`・`VisionRegion`・`VisionErrorCode` |
| `vision.ts` | `createVision({ modelPath })`。前処理（切り抜く・縮める・数にする）・推論・出力の取り出し |
| `vision.test.ts` | 試験（本物の ONNX Runtime と、小さいモデル） |
| `testdata/tiny-cls.onnx`・`tiny-pooled.onnx` | 試験用の、とても小さいモデル（数百バイト）。絵の色の平均（3 つの数）を出すだけ。`tiny-pooled` は `pooler_output` も出す |
| `testdata/make-tiny-models.ts` | 上の 2 つを作る台本（`bun apps/api/src/modules/vision/testdata/make-tiny-models.ts`。ONNX の protobuf を、手で書き出す） |

道具（`apps/api/scripts/`）:

| ファイル | すること |
| --- | --- |
| `vision-model.ts` | 開発用に、DINOv3 ViT-S/16 の ONNX を取ってくる（`bun run --filter '@comu/api' vision:model`）。`.devcontainer/data/models/dinov3-vits16/` に `model.onnx` と `model.onnx_data` を置き、`.env` に書く 1 行を出す（`.env` には書かない）。版（Hugging Face のコミット）と、中身の SHA-256 を決めてある |
| `vision-check.ts` | この場所で、仕組みが動くかを確かめる（`bun scripts/vision-check.ts [モデルのファイル]`。言わなければ `VISION_MODEL_PATH`、それも無ければ試験用の小さいモデル）。本番のイメージの中でも動く（CI が回す） |

## 外との約束

`apps/api/src/app.ts` が、`createVision({ modelPath: env.VISION_MODEL_PATH })` で 1 つ作り、[car](car.md) の ports（`vision`）に、そのまま渡す。HTTP の道は無い。

| 名前 | すること |
| --- | --- |
| `enabled` | 特徴を取れるか。モデルのファイルがあり、読め、まだ読み込みにしくじっていない時に true |
| `modelName` | モデルの名前（ファイルの場所の、後ろの 2 つ。`dinov3-vits16/model.onnx` など）。モデルが無ければ null。[car](car.md) が、見本に「どのモデルで取ったか」を残すのに使う |
| `embed(image, region?)` | 特徴ベクトル（`Float32Array`。長さ 1 に直してあるので、2 つの内積が、そのまま cos）。`region` は、絵の幅・高さに対する割合（`{ x, y, width, height }`。0〜1） |
| `thumbnail(image, region?, maxSide?)` | その範囲の JPEG（長い辺が `maxSide` px まで。省けば 320。小さい絵は、大きくしない）。モデルは使わない |

断る時は `VisionError`（`code` を持つ）: `vision_unavailable`＝モデルが無い・読み込めない・動かない、`vision_image_unreadable`＝渡された物が、絵として読めない。

環境変数: `VISION_MODEL_PATH`（[環境変数](../../operations/env.md)）。

## 動き

1. **作る時**: ファイルが読めるかだけを確かめる（読めなければ、ログに 1 行書いて `enabled: false`。api は落とさない）。モデルは、まだ読み込まない。
2. **初めて `embed` を呼ばれた時**: `onnxruntime-node` を読み込み、モデルを開く（DINOv3 ViT-S/16 で 0.3 秒ほど。メモリは 220 MB ほど）。しくじったら、ログに 1 行書いて、その後は `enabled: false`（`vision_unavailable` で断り続ける）。
3. **前処理**（`sharp`）: 向き（EXIF）を直す → `region` で切り抜く → 224×224 に縮める（縦横の比は、保たない）→ 透けている所は黒にする → 色ごとに、ImageNet の平均を引いて、散らばりで割る → `[1, 3, 224, 224]` の float32。白黒の絵（夜の赤外線）は、1 つの色を 3 つに写す。
4. **推論**: 入力の名前は、モデルの初めの入力（DINO は `pixel_values`）。スレッドは 2 つまで。同時に頼まれても、1 枚ずつ（CPU を取り合わない）。
5. **出力**: `pooler_output`（`[1, D]`）があれば、それ（DINOv3）。無ければ `last_hidden_state`（`[1, 切れ目の数, D]`）の先頭＝CLS のトークン（DINOv2）。長さを 1 に直して返す。

手元で測った速さ（開発コンテナ・CPU 2 スレッド・1 枚）: DINOv3 ViT-S/16 は約 80 ms、DINOv2 small は約 140 ms。どちらも、特徴の長さは 384。

## 決まりと、その訳

- **モデルは、イメージにも git にも入れない。** 大きく（約 86 MB）、ライセンスも comu と別（DINOv3 は Meta の「DINOv3 License」。Apache ではない）。ファイルの場所を環境変数で渡す形なので、別のモデル（DINOv2 small など。ViT の形で、`pooler_output` か `last_hidden_state` を出す ONNX）に、作り直さずに替えられる。
- **無ければ、使わない**（LLM と同じ形）。`VISION_MODEL_PATH` が無い・ファイルが無い時、api は、ふつうに動き、画面には、車の働きが出ない（[car](car.md) の `enabled`）。
- **推論は api の中で、CPU で。** 別のサービス（Python）を立てない。家の 1 台のカメラを、1 分に 1 枚見るだけなので、足りる。絵は、家の外へ出ない（LLM に絵を送る形にしなかった訳）。
- **`onnxruntime-node` と `sharp` は、初めて使う時に読み込む**（`await import`）。使わない家の api の起動を、遅くしない。読み込めなくても（イメージに、その CPU の実行ファイルが無いなど）、api は落ちない。
- **`onnxruntime-node` の postinstall は、走らせない**（Bun は、既定で止める）。あれは、GPU（CUDA）の実行ファイルを取ってくるだけで、CPU の実行ファイルは、パッケージに入っている。
- **モデルの名前（`modelName`）を、見本に残す。** モデルを替えると、ベクトルの意味が変わり、前の見本とは比べられない（[car](car.md) が、名前の違う見本を片付ける）。ファイルの中身ではなく、場所の後ろの 2 つなので、置き場所の名前を変えると、別のモデルと見なす。

### 踏みやすい穴

- DINOv3 の ONNX は、重みが別のファイル（`model.onnx_data`）。`model.onnx` と同じ場所に、同じ名前で置く（片方だけでは、読み込めない）。
- 試験用の小さいモデルは、色の平均しか見ない。形（車の形）は見分けないので、試験と e2e の「ある時」「ない時」の絵は、色で作り分ける。

## 試験

| ファイル | 確かめる事 |
| --- | --- |
| `vision.test.ts` | モデルが無い・ファイルが無い時は使えない（api は落ちない）／モデルでないファイルは、初めて使う時に分かり、その後は使えない／特徴は長さ 1・同じ絵は同じ・色の違う絵は違う／範囲を渡すと、その所だけを見る／`pooler_output` があれば、それを使う／白黒の絵と PNG も読める／絵でない物は `vision_image_unreadable`（その後も使える）／小さな絵は、範囲を切り抜いた JPEG で、長い辺は決めた長さまで |
| `src/car.acceptance.test.ts`（api の直下） | `app.ts` を通した通し。小さいモデルで、車の見張りまで（[car](car.md)） |

本物の DINO は、試験では使わない（git に無い）。置いた後に `bun scripts/vision-check.ts` で確かめる。

## つながり

- [car](car.md) — いま、ここを使う、ただ 1 つのモジュール
- [環境変数](../../operations/env.md)・[本番のイメージ](../../operations/docker.md)・[Helm のチャート](../../operations/helm.md) — モデルの渡し方
- [開発計画](../../plan.md)

## まだの事

- 本物のカメラの絵での、見分けの確かさは、まだ測っていない（描いた絵と、試験用の小さいモデルで、流れだけを確かめた）。
- GPU は使わない（CPU だけ）。
- 軽いモデル（量子化した `model_quantized.onnx` など）は、試していない。
