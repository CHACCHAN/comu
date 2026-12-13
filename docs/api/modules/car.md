# car（車が家にあるか）

`apps/api/src/modules/car/`。管理者が選んだカメラの絵から、「自分の車が、いま家にあるか」を決める。持つテーブルは `car_watch`・`car_references`。

2026-12-13 に、利用者が頼んだ（「カメラ映像から自家用車を特定し、現在家に車があるかないかを判断する」「使えるカメラを選択して、選択したカメラ映像の特徴ベクトルから評価する」）。

## 役目

受け持つ事:

- 管理者が、見るカメラ（部屋に置いたカメラの 1 台）と、絵の中の見る範囲を決める。
- 管理者が、いまのカメラの絵を、見本として覚えさせる（「車がある時」＝`home`、「ない時」＝`away`。ほかの車が停まっている時の絵も `away` に入れる）。
- 時々（既定は 60 秒ごと）、カメラの 1 枚を取り、その特徴を、見本と比べて、様子（`home`・`away`・`unknown`）を決める。
- 様子が変わったら `car.changed` を出す（画面が取り直す）。

受け持たない事:

- 絵から特徴を取る事（[vision](vision.md)）。カメラの 1 枚を取る事（[homeassistant](homeassistant.md)）。カメラの一覧（[cameras](cameras.md)）。どれも `ports.ts` の形で頼む。
- 車を「探す」事（絵の中の、どこに車があるかは見ない。決めた範囲の絵が、どの見本に似ているかだけを見る）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createCar`・型 `CarOptions`・`CarPorts`・`CarCamera` |
| `ports.ts` | ほかのモジュールに頼む事（絵の特徴・カメラの一覧・カメラの 1 枚）と、断る時の訳 |
| `judge.ts` | 決め方（数の計算だけ）。`judge`（1 枚の絵の答え）・`advance`・`fail`（様子の進み具合）・`cosine` |
| `routes.ts` | `createCar(options)`。HTTP の道（下）と、見張り（`start()`・`stop()`・`tick()`・`runScheduled()`） |
| `judge.test.ts`・`routes.test.ts` | 試験 |

`apps/api/src/app.ts` が、`createCar({ vision, cameras, homeAssistant, checkSeconds })` で 1 つ作り、`/api/car` に載せる。`startApp()` で `car.start()`、`stopApp()` で `car.stop()`。

## 外との約束

### ports（`ports.ts`）

| 名前 | すること | `app.ts` が渡す物 |
| --- | --- | --- |
| `vision.enabled`・`modelName` | 絵の特徴を取れるか・モデルの名前 | [vision](vision.md) の同じ名前の物 |
| `vision.embed(image, region?)` | 特徴ベクトル（長さ 1） | 同上 |
| `vision.thumbnail(image, region?)` | 小さな JPEG（見本の絵） | 同上 |
| `cameras.list()` | 部屋に置いたカメラ（`{ id, name, entityId, available }`） | [cameras](cameras.md) の `list()` |
| `homeAssistant.cameraSnapshot(entityId)` | カメラの、いまの 1 枚 | [homeassistant](homeassistant.md) の同じ名前の物 |

ports は、断る時、`code` を持つ Error で断る（`vision_unavailable`・`vision_image_unreadable`・`home_assistant_unavailable`・`camera_not_in_home_assistant`・`camera_snapshot_failed`）。

### HTTP の道（`/api/car` の下）

形は `packages/shared/src/car.ts`。

| 道 | 誰が | すること |
| --- | --- | --- |
| `GET /` | 送り主のある全部（端末も） | `{ car: { enabled, watching, state, since, checkedAt } }`。`enabled`＝絵のモデルが入っている。`watching`＝カメラを選んであり、「ある時」「ない時」の見本が 1 枚ずつ以上ある。`watching` でない間、`state` は `unknown` |
| `GET /watch` | 管理者 | `{ watch: { cameraId, region, references, lastCheck, modelName } }`。`references` は `{ id, label, createdAt }`（古い順）。`lastCheck` は、最後に確かめた 1 回（`{ state, homeScore, awayScore, at }`） |
| `PUT /watch` | 管理者 | 見るカメラと範囲を決める（`{ cameraId, region }`。どちらも null にできる。`region` は割合 0〜1 の `{ x, y, width, height }`）。**変わったら、見本は全部消え、様子は `unknown` に戻る**。同じ物を送った時は、何も変えない |
| `GET /snapshot` | 管理者 | いま選んであるカメラの、いまの 1 枚（絵の中身。`Cache-Control: no-store`）。`?cameraId=` があれば、そのカメラ（選ぶ前に、絵を見て範囲を決めるため） |
| `POST /references` | 管理者 | いまの絵を、見本として覚える（`{ label }`。`home` か `away`）。返事は `{ reference }`（201） |
| `GET /references/:id/picture` | 管理者 | 見本の小さな絵（JPEG。見た範囲だけ。長い辺が 320px まで） |
| `DELETE /references/:id` | 管理者 | 見本を消す。片方の種類が無くなったら、様子を初めに戻す |
| `POST /check` | 管理者 | いま確かめる。返事は `{ check }`（その 1 枚の答えと、見本との近さ） |

失敗の `code`:

| code | status | いつ |
| --- | --- | --- |
| `vision_unavailable` | 503 | 絵のモデルが入っていない・動かない |
| `car_camera_not_chosen` | 409 | 見るカメラを選んでいない（選んだカメラが消された時も）。覚えている間に、カメラか範囲を変えられた時も |
| `car_camera_not_found` | 422 | `PUT /watch`・`GET /snapshot?cameraId=` に、無いカメラを言った |
| `car_camera_unavailable` | 503 | そのカメラが、いま映せない（HA につながっていない・HA で使えない） |
| `car_camera_unavailable` | 502 | HA が絵を出せない・出した物が、絵として読めない |
| `car_reference_limit` | 409 | その種類の見本が、もう 20 枚ある（`CAR_REFERENCE_LIMIT`） |
| `car_reference_not_found` | 404 | その見本は無い |

絵を取る道（`/snapshot`・`/references`・`/check`）は、HA を 10 秒まで待つので、`allowSlowReply` で 30 秒に延ばしてある。

### 知らせ

様子（`state`）が変わった時・見るカメラか範囲を変えた時・見本を足した・消した時・片付けた時に `car.changed`。`realtime` が、全部の画面へ `changed`（topic `car`）を送る。確かめただけ（`checkedAt` が進んだだけ）では、出さない。

### テーブル

- `car_watch`（モデル `CarWatch`。行は 1 つだけ。id は 1）: `cameraId`（`cameras` への外部キー・SetNull。カメラを消すと null になる）・`regionX`・`regionY`・`regionWidth`・`regionHeight`（4 つとも null なら、絵の全部）・`state`・`stateSince`・`pendingState`・`pendingCount`・`failCount`（進み具合）・`lastState`・`lastHomeScore`・`lastAwayScore`・`lastCheckedAt`（最後に確かめた 1 回）。行が無い間は、カメラを選んでいない。
- `car_references`（モデル `CarReference`）: `id`・`label`（`home`・`away`）・`embedding`（特徴ベクトル。`real[]`）・`modelName`（取ったモデルの名前）・`thumbnail`（JPEG）・`createdAt`。

Redis の鍵: `car:check`（見張りの 1 回を、api の 1 台だけが行うための鍵。`SET NX PX`。長さは、確かめる間より 0.5 秒短い）。

環境変数: `CAR_CHECK_SECONDS`（確かめる間。既定 60）。絵のモデルは `VISION_MODEL_PATH`（[vision](vision.md)）。

## 動き

### 決め方（`judge.ts`）

1 枚の絵の答え（`judge`）:

1. いまの絵の特徴と、見本の特徴の cos を取る。`homeScore`＝`home` の見本のうち、いちばん近い物、`awayScore`＝`away` のいちばん近い物。
2. どちらかの種類の見本が無ければ `unknown`。
3. `max(homeScore, awayScore)` が 0.5 より小さければ `unknown`（どの見本にも似ていない＝カメラが動いた・覆われた）。
4. 2 つの差が 0.01 より小さければ、前の様子のまま（決めない）。
5. それ以外は、近い方。

様子の進め方（`advance`・`fail`）:

- いまの様子と違う答えが、**2 回続いた時**に、様子を変える（1 枚だけの見間違い＝人が横切った・ライトが当たった、で変えない）。
- 絵を取れない・特徴を取れないのが、見張りで **3 回続いたら** `unknown`。

### 見張り

```mermaid
sequenceDiagram
  participant T as 時（CAR_CHECK_SECONDS ごと）
  participant C as car
  participant R as Redis
  participant H as homeassistant
  participant V as vision
  T->>C: runScheduled()
  C->>R: SET car:check NX PX
  R-->>C: 取れた（取れなければ、何もしない）
  C->>C: 片付け（消されたカメラ・違うモデルの見本）
  C->>H: cameraSnapshot(entityId)
  H-->>C: 絵
  C->>V: embed(絵, 範囲)
  V-->>C: 特徴
  C->>C: judge → advance → car_watch に書く
  C-->>C: 様子が変わったら events.emit("car.changed")
```

- 見張っていない間（モデルが無い・カメラを選んでいない・見本が足りない）は、カメラに触らない。
- 確かめる・見本を足す・消す・設定を変えるのは、api の中で 1 つずつ（進み具合を、同時に書き換えない）。
- 絵を取っている間に、カメラか範囲を変えられたら、その結果は捨てる。

### 片付け

- **カメラが消された**（`cameras` が部屋から外した）: 外部キーが `cameraId` を null にする。car は、`cameras.changed` を聞いた時・見張りの 1 回・`GET /watch` で気づき、見本を全部消して、様子を初めに戻す。
- **モデルを替えた**（`VISION_MODEL_PATH` を、別の名前のモデルに向けた）: 前のモデルで取った見本は、比べられないので、消す（ログに 1 行）。管理者が、覚え直す。

## 決まりと、その訳

- **見本と比べるだけにした**（車を「探す」モデルは使わない）。カメラは動かず、車が停まる所も同じなので、「いまの絵が、ある時とない時の、どちらに似ているか」で足りる。利用者が「特徴ベクトルから評価する」と決めた形。
- **「ない時」に、ほかの車が停まっている絵も入れる。** 描いた絵で試した所、「車がある／ない」は、はっきり分かれるが、「自分の車／ほかの車」は、差が小さい。自分の車を見分けたい時は、範囲を、車が停まる所に絞り、昼・夜・雨の日の見本を、両方の種類に足す。
- **様子は、2 回続いてから変える。** 画面の「車がある」が、1 枚の絵で、ちらちら変わらないように。その分、変わるまでに、確かめる間の 2 倍（既定で 2 分）かかる。`POST /check` は、その 1 枚の答えを、すぐ返す（管理者が、見本の具合を見るため）。様子の変え方は、見張りと同じ決まり。
- **カメラか範囲を変えたら、見本は消す。** 見本は、「そのカメラの、その範囲の絵」の特徴なので、ほかの絵とは比べられない。
- **絵も見本も、外へ出さない。** 画面に渡すのは、決めた結果だけ。見本の小さな絵と、いまの 1 枚は、管理者だけが見られる。
- **見るだけは全員、変えるのは管理者**（ほかの設定と同じ）。
- **`cameraId` が null でも、行は残す。** 見るカメラを選び直した時に、範囲などを作り直すだけで済む。

### 踏みやすい穴

- 試験で `car.tick()` を呼ぶと、鍵（Redis）を通さずに 1 回確かめる。鍵を通すのは `runScheduled()`。
- `GET /` の `since` は、様子が変わった「2 回目の絵」の時。車が動いた時そのものではない（確かめる間の分、遅れる）。

## 試験

| ファイル | 確かめる事 |
| --- | --- |
| `judge.test.ts` | cos／近い方の種類になる（その種類の、いちばん近い見本）／片方の種類が無ければ分からない／どの見本にも似ていなければ分からない／差が小さければ前のまま／モデルの違う見本・長さの違う見本は使わない／2 回続いた時に変わる／取れないのが 3 回続いたら分からない |
| `routes.test.ts` | 手で書いた ports と、本物の DB・Redis。誰でも見られ、変えるのは管理者だけ／モデルが無ければ断る／カメラと範囲を決める・変えると見本が消える・知らせが出る／見本を覚える・小さな絵を返す／見本の数の上限／絵を取れない時の訳／確かめて、2 回で変わり、知らせが出る／3 回取れなければ分からない／見張っていない間はカメラに触らない／鍵を取れた 1 台だけが確かめる／見本を消す／カメラが消されたら片付ける／モデルを替えたら片付ける／いまの 1 枚を返す |
| `src/car.acceptance.test.ts`（api の直下） | `app.ts` を通した通し。試験の準備の作り物の HA にカメラを足し、本物の ONNX Runtime（小さいモデル）で、管理者が覚えさせ、見張りが決め、タブレットに `car` の `changed` が届く。カメラを外すと、見張りをやめる |

`COMU_TEST_SLOT` を付ければ、ほかと同時に回せる（[api の全体](../README.md)）。

## つながり

- [vision](vision.md) — 絵の特徴
- [homeassistant](homeassistant.md) — カメラの 1 枚（`cameraSnapshot`）
- [cameras](cameras.md) — 部屋に置いたカメラ（`list()`）
- [realtime](realtime.md) — `car.changed` を、画面へ `changed`（topic `car`）で送る
- [shared](../../packages/shared.md) — `car.ts`
- [fake-home-assistant](../../packages/fake-home-assistant.md) — 作り物の HA の、カメラの 1 枚

## まだの事

- **首振りできるカメラ**は、向きが変わると、見本と合わなくなる（どの見本にも似ていなければ `unknown`、少し動いただけなら、見間違う）。確かめる前に元の向きへ戻す・向きが違う間は確かめない、は作っていない。動かないカメラか、動かさないカメラを選ぶ。
- 本物のカメラ・本物の車では、まだ試していない（どれだけ見分けられるかは、覚えさせて `POST /check` の近さを見る）。
- 夜（赤外線の白黒の絵）は、昼の見本と似ない。夜の見本も、両方の種類に足す。足すように促す仕組み（「夜の見本が無い」）は無い。
- 車が 2 台以上ある家（どの車があるか）は、扱わない（1 か所・ある／ない、だけ）。
- 「出かけた」「帰ってきた」の知らせ（通知・記録）は無い。いまの様子だけ。
- 見本を足す時の絵は、その時のカメラの 1 枚だけ（前に撮った絵・ファイルからは、足せない）。
