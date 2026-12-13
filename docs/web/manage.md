# 管理の操作（`apps/web/src/client/manage/`）

> 管理者が、部屋・端末（タブレット・カメラ・照明・スイッチ）・キオスクのホーム・地震の知らせ・家の音を、足す・変える・削除するダイアログの置き場。
> 画面の「管理」（`apps/web/src/client/Manage.tsx`）の行やボタンを押すと、ここのダイアログが 1 つ開く。
> クライアント（ログインした人の側。[クライアント](client.md)）の中にある。キオスク（壁のタブレット）からは、開けない。

## 役目

受け持つ事:

- 管理者だけができる変更の、入力・確かめ・保存（ダイアログ 12 個と、共通の欄 `HomeAssistantForm`）。
- 画面に触らない決まり 2 つ: ホームの配置の動かし方（`home-layout.ts`）と、送る前の画像の縮め方（`room-image.ts`）。

受け持たない事:

- 「管理」の面そのもの（部屋ごとの組・設定の行）は `apps/web/src/client/Manage.tsx`。どのダイアログを開いているかを持つのは `apps/web/src/client/ClientApp.tsx`（どちらも [クライアント](client.md)）。
- api の呼び出しは `apps/web/src/queries.ts` のフック。ここには `fetch` を書かない（[web の全体](README.md)）。
- 見た目の型（`Dialog`・`Field`・`ChoiceRow`・`LineList`・`Button`・`Notice`…）は `apps/web/src/ui/`（[部品](ui.md)）。
- 音を鳴らす中身（`decodeSound`・`previewSound`・`previewAlarm`・`previewSoundEffect`・`putCustomSound`・`dropCustomSound`）は `apps/web/src/calls/sounds.ts`（[通話](calls.md)）。
- 地震の知らせを試しに出す中身（`useAlertPreview`）は `apps/web/src/alerts/AlertProvider.tsx`（[地震の知らせ](alerts.md)）。
- 入力の約束（長さ・数の上限・選べる値）は `packages/shared/src/`（[shared](../packages/shared.md)）。ここでは、その Zod のスキーマで確かめるだけ。

開けるのは、ログインした管理者（`user.isAdmin`）だけ。`client/manage/` を import しているのは `client/ClientApp.tsx` だけで、キオスク（タブレットの画面。`kiosk/KioskApp.tsx`）からは開けない。

## 中身

| ファイル | 見出し（画面に出る字） | すること |
| --- | --- | --- |
| `AddDeviceDialog.tsx` | 「端末を追加」→「タブレットを追加」／「Home Assistant の機器を追加」 | 足す物を選ぶ → タブレットは 6 桁の番号で登録、HA の機器（カメラ・照明・スイッチ）は選んで部屋に置く |
| `HomeAssistantForm.tsx` | （ダイアログではない） | HA の物（カメラ・照明・スイッチ）を置く・変える時の欄（HA の機器の一覧・置く部屋・名前）。`AddDeviceDialog`・`CameraDialog`・`SwitchDialog` が使う。`SuggestButton`（名前の候補の札）もここ。2026-12-02 に `CameraForm.tsx` から名前を変えた（照明・スイッチも置くため。作った側が決めた） |
| `CameraDialog.tsx` | 「カメラの変更」／「カメラ「…」を削除しますか？」 | 置いたカメラの名前・部屋・HA のカメラを変える・削除する |
| `SwitchDialog.tsx` | 「照明の変更」「スイッチの変更」／「照明「…」を削除しますか？」 | 置いた照明・スイッチの名前・部屋を変える・削除する（2026-12-02） |
| `CarDialog.tsx` | 「車を見るカメラ」 | 車が家にあるかを見張る、カメラと、絵の中の見る範囲を決め、「車がある時」「ない時」の絵を見本として覚えさせる・外す・いまの絵で確かめる（2026-12-13） |
| `DeviceDialog.tsx` | 「端末の変更」／「端末「…」を削除しますか？」 | タブレットの名前・部屋・設定（自動で出る・暗くする・押した時の音・通話の音量）を変える・削除する。アプリ（APK）が古ければ、上に、その知らせ（版と、要る版） |
| `RoomDialog.tsx` | 「部屋を追加」／「部屋の変更」／「部屋「…」を削除しますか？」／「部屋の絵を作る」 | 部屋を足す・名前と画像を変える・削除する。LLM が使える時は、絵を作る所（下）へ進める |
| `RoomPictureStep.tsx` | （`RoomDialog` の中身。見出しは「部屋の絵を作る」） | LLM が作った絵の候補を、格子に並べて 1 つ選ぶ・希望を書いて作り直す |
| `HomeLayoutDialog.tsx` | 「キオスクのホームの配置」／「配置の案を作る」 | ホームに置く物を、ます目の盤の上で、動かす・大きさを変える・外す・置き直す。LLM が使える時は、配置の案を作る所（下）へ進める |
| `LayoutProposalStep.tsx` | （`HomeLayoutDialog` の中身。見出しは「配置の案を作る」） | LLM が作ったホームの配置の案を、盤の見本にして並べて 1 つ選ぶ・希望を書いて作り直す |
| `HomeSettingsDialog.tsx` | 「天気・ニュース」 | 天気予報の出どころ（Home Assistant にある天気）と、ニュースのフィード（Home Assistant にあるフィード）を選ぶ |
| `HomePhotosDialog.tsx` | 「写真を入れる」 | 写真立ての写真を入れる・選んで削除する・替える間隔を決める |
| `QuakeSettingsDialog.tsx` | 「地震の知らせを決める」 | 緊急地震速報を受けるか・都道府県・地震情報の震度・速報の音。音と画面を、試せる |
| `SoundsDialog.tsx` | 「音を変える」 | 家の音（呼び出し音など 5 つ）を、ファイルで差し替える・初めの音に戻す |
| `SoundEffectsDialog.tsx` | 「効果音」 | サウンドパネルの効果音を、足す・外す |
| `home-layout.ts` | — | ホームの配置を変える時の決まり（動かす・大きさ・足す・外す・比べる・言葉にする） |
| `home-layout.test.ts` | — | 上の決まりの試験（9 件） |
| `room-image.ts` | — | 選んだ画像を、送れる形（縮めた WebP か JPEG）にする。部屋の画像と、写真立ての写真 |
| `room-image.test.ts` | — | `fitWithin`（縮める大きさの計算）の試験（3 件） |
| `room-picture.ts` | — | LLM が作った絵（SVG）の、周りの余白を切り詰める（`trimPicture`。中の決め方は `viewBoxOf`・`inkBounds`・`fitViewBox`・`withViewBox`）・クリームの地（4:3）のまん中に置いた 1 枚にする（`framePicture`）・`<img>` に渡す URL にする（`pictureUrl`） |
| `room-picture.test.ts` | — | 上の 2 つの試験（3 件） |

## 外との約束

### 出している物

| 物 | 場所 | 形 |
| --- | --- | --- |
| `AddDeviceDialog` | `AddDeviceDialog.tsx` | `{ rooms: Room[]; onClose }` |
| `CameraDialog` | `CameraDialog.tsx` | `{ camera: Camera; rooms: Room[]; onClose }` |
| `SwitchDialog` | `SwitchDialog.tsx` | `{ item: Switch; rooms: Room[]; onClose }` |
| `CarDialog` | `CarDialog.tsx` | `{ cameras: Camera[]; rooms: Room[]; onClose }`（`cameras` は、部屋に置いたカメラ。見るカメラの選択肢になる） |
| `HomeAssistantForm` | `HomeAssistantForm.tsx` | `{ rooms; mode; busy; failure; submitLabel; onSubmit(fields); onCancel; cancelLabel? }`。`mode`（型 `HomeAssistantFormMode`）は `{ kind: "add" }`（置く）・`{ kind: "camera"; camera }`（カメラを変える）・`{ kind: "switch"; item }`（照明・スイッチを変える）。`cancelLabel` の初めは「やめる」 |
| `HomeAssistantFields` | `HomeAssistantForm.tsx` | `{ kind: PlaceKind; name: string; roomId: string; entityId: string }`（確かめた後の値。`kind` は `"camera" \| "light" \| "switch"`。`name` は前後の空白を落としてある） |
| `SuggestButton` | `HomeAssistantForm.tsx` | `{ onClick; children }`。作った名前を、押すだけで入れる札（`Button` の `quiet`） |
| `DeviceDialog` | `DeviceDialog.tsx` | `{ device: Device; rooms: Room[]; onClose }` |
| `RoomDialog` | `RoomDialog.tsx` | `{ room?: Room; deviceCount: number; onClose }`。`room` が無ければ、新しく作る。`deviceCount` は、その部屋のタブレット・カメラ・照明・スイッチの数（0 でないと削除できない） |
| `HomeLayoutDialog`・`HomeSettingsDialog`・`HomePhotosDialog`・`QuakeSettingsDialog` | 各ファイル | `{ home: Home; onClose }` |
| `SoundsDialog`・`SoundEffectsDialog` | 各ファイル | `{ onClose }` |
| `moveWidget`・`resizeWidget`・`removeWidget`・`addWidget`・`sameLayout`・`placeText` | `home-layout.ts` | 下の「`home-layout.ts`」 |
| `prepareRoomImage`・`prepareHomePhoto`・`fitWithin`・`UnreadableImageError` | `room-image.ts` | 下の「`room-image.ts`」 |

開け閉めは、親（`ClientApp`）が決める。ダイアログは、終わった時・やめた時に `onClose` を呼ぶだけ。
親は `<Presence>`（`ui/motion.tsx`）の中に、`key` を付けて置く（閉じる時にも動きが付く）。

### 開く所

どれも `client/ClientApp.tsx` の `open`（`Open` 型）で出し分ける。

| ダイアログ | 押す所 |
| --- | --- |
| `RoomDialog`（追加） | 「管理」の上の「部屋を追加」。部屋がまだ無い管理者には、ホームと部屋の一覧（`client/ClientHome.tsx`・`ClientRooms.tsx`）の「まず、部屋を追加しましょう」の中の「部屋を追加」も |
| `RoomDialog`（変更） | 「管理」の部屋の組の「変更」（読み上げの名前は「部屋「…」を変更」） |
| `AddDeviceDialog` | 「管理」の上の「端末を追加」（部屋が 1 つ以上ある時だけ出る） |
| `DeviceDialog` | 「管理」のタブレットの行（「端末「…」を変更」） |
| `CameraDialog` | 「管理」のカメラの行（「カメラ「…」を変更」） |
| `SwitchDialog` | 「管理」の照明・スイッチの行（「照明「…」を変更」「スイッチ「…」を変更」） |
| `CarDialog` | 「管理」の「車」の段の行「車を見るカメラ」（車の働きが使える時だけ、段ごと出る） |
| `HomeLayoutDialog` | 「キオスクのホーム」の「配置を変える」（見出しは「キオスクのホームの配置」） |
| `HomeSettingsDialog` | 「キオスクのホーム」の「天気・ニュース」（見出しは「キオスクの天気・ニュース」） |
| `HomePhotosDialog` | 「キオスクのホーム」の「写真を入れる」（見出しは「キオスクのホームの写真」） |
| `QuakeSettingsDialog` | 「地震の知らせ」の「地震の知らせを決める」 |
| `SoundsDialog` | 「家の音」の「音を変える」 |
| `SoundEffectsDialog` | 「家の音」の「効果音を入れる」（開いた先の見出しは「効果音」） |

ホームの 4 つ（配置・天気とニュース・写真・地震）は、`useHome()` の答え（`home`）が取れている時だけ開く
（`open?.kind === "home-layout" && home`）。取れる前に行を押した時は、その場では何も出ず、取れた所で開く（`open` は、押した時に入っている）。

### 使うフックと、api の道

フックは `apps/web/src/queries.ts`。変える道は、どれも api が管理者だけに許す（`requireAdmin`）。

| フック | 道 | 終わった後に取り直す物 | 使う所 |
| --- | --- | --- | --- |
| `useApprovePairing` | `POST /api/pairing/approve` | 端末・部屋 | `AddDeviceDialog` |
| `useCameraSources` | `GET /api/cameras/sources` | （10 秒ごとに取り直す。失敗しても、やり直さない） | `HomeAssistantForm`（照明・スイッチを変える時は、取らない） |
| `useSwitchSources` | `GET /api/switches/sources` | （10 秒ごとに取り直す。失敗しても、やり直さない） | `HomeAssistantForm`（置く時だけ） |
| `useAddCamera` | `POST /api/cameras` | カメラ（`sources` も、鍵の先が同じなので一緒に） | `AddDeviceDialog` |
| `useUpdateCamera` | `PATCH /api/cameras/:id` | カメラ | `CameraDialog` |
| `useDeleteCamera` | `DELETE /api/cameras/:id` | カメラ | `CameraDialog` |
| `useAddSwitch` | `POST /api/switches` | 照明・スイッチ（`sources` も一緒に） | `AddDeviceDialog` |
| `useUpdateSwitch` | `PATCH /api/switches/:id` | 照明・スイッチ | `SwitchDialog` |
| `useDeleteSwitch` | `DELETE /api/switches/:id` | 照明・スイッチ | `SwitchDialog` |
| `useCar` | `GET /api/car` | （60 秒ごと。合図 `car` でも） | `CarDialog`（いまの様子。見張っているか） |
| `useCarWatch` | `GET /api/car/watch` | （合図 `car` で取り直す） | `CarDialog`（見るカメラ・範囲・見本・最後に確かめた結果） |
| `useUpdateCarWatch` | `PUT /api/car/watch`（`{ cameraId, region }`。`cameraId` が null なら、見るのをやめる） | 車（様子と設定） | `CarDialog`（「決める」） |
| `useAddCarReference` | `POST /api/car/references`（`{ label }`＝`home`｜`away`） | 車 | `CarDialog`（「いまの絵を覚える」） |
| `useDeleteCarReference` | `DELETE /api/car/references/:id` | 車 | `CarDialog`（選んだ見本の削除） |
| `useCheckCar` | `POST /api/car/check` | 車 | `CarDialog`（「いま確かめる」） |
| `carSnapshotUrl`・`carReferencePictureUrl` | `GET /api/car/snapshot?cameraId=&t=`・`GET /api/car/references/:id/picture` | — | `CarDialog`（`<img>` に渡す道。フックではない） |
| `useUpdateDevice` | `PATCH /api/devices/:id` | 端末・部屋 | `DeviceDialog` |
| `useDeleteDevice` | `DELETE /api/devices/:id` | 端末 | `DeviceDialog` |
| `useRooms` | `GET /api/rooms` | — | `RoomDialog`（もうある名前を知る） |
| `useSaveRoom` | `POST /api/rooms`（`id` なし）／`PATCH /api/rooms/:id` | 部屋 | `RoomDialog` |
| `useSaveRoomImage` | `PUT /api/rooms/:id/image`（本文は画像）／`DELETE /api/rooms/:id/image` | 部屋 | `RoomDialog` |
| `useRoomImage` | `GET /api/rooms/:id/image?v=<版>` | — | `RoomDialog`（いまの画像） |
| `useDeleteRoom` | `DELETE /api/rooms/:id` | 部屋・端末 | `RoomDialog` |
| `useLlmAvailable` | `GET /api/llm` | （5 分は取り直さない。失敗しても、やり直さない。分からない間は `undefined`） | `RoomDialog`（「絵を作る」を出すか）・`HomeLayoutDialog`（「配置の案を作る」を出すか） |
| `useRoomPictures(fit?)` | `POST /api/llm/room-pictures`（`{ name, hint? }`）。`fit` を渡すと、返ってきた絵を、1 枚ずつ `fit` に通してから渡す（`RoomDialog` は `trimPicture`。待っている印は、切り詰め終わるまで出たまま） | （何も取り直さない。何も保存しない） | `RoomDialog`（頼む）・`RoomPictureStep`（結果・作り直す） |
| `useHomeLayoutProposals` | `POST /api/llm/home-layouts`（`{ hint? }`）。返事の `layouts`（1〜3 つ。どれも、api が配置の決まりで確かめた物）を渡す | （何も取り直さない。何も保存しない） | `HomeLayoutDialog`（頼む）・`LayoutProposalStep`（結果・作り直す） |
| `useHome` | `GET /api/home` | — | `HomePhotosDialog` |
| `useSaveHomeLayout` | `PUT /api/home/layout`（`{ layout }`） | ホーム | `HomeLayoutDialog` |
| `useUpdateHomeSettings` | `PATCH /api/home/settings` | ホーム・天気・ニュース | `HomeSettingsDialog`・`HomePhotosDialog`・`QuakeSettingsDialog` |
| `useAddHomePhoto` | `POST /api/home/photos`（本文は写真） | ホーム | `HomePhotosDialog` |
| `useDeleteHomePhoto` | `DELETE /api/home/photos/:id` | ホーム | `HomePhotosDialog` |
| `useHomePhoto` | `GET /api/home/photos/:id` | — | `HomePhotosDialog` |
| `useSounds` | `GET /api/sounds` | — | `SoundsDialog`・`QuakeSettingsDialog` |
| `useSaveSound` | `PUT /api/sounds/:slot`（本文は音）／`DELETE /api/sounds/:slot` | 家の音 | `SoundsDialog`・`QuakeSettingsDialog`（`alarm`） |
| `useSoundEffects` | `GET /api/sounds/effects` | — | `SoundEffectsDialog` |
| `useAddSoundEffect` | `POST /api/sounds/effects?name=<名前>`（本文は音） | 効果音 | `SoundEffectsDialog` |
| `useDeleteSoundEffect` | `DELETE /api/sounds/effects/:id` | 効果音 | `SoundEffectsDialog` |
| `fetchSoundEffectFile` | `GET /api/sounds/effects/:id/file?v=<版>` | — | `SoundEffectsDialog`（「聞く」） |

api の失敗は `ApiError` の `code` で届き、`apps/web/src/messages.ts` の `errorMessage` が言葉にする。
LLM の失敗（`llm_*`）の言葉は、部屋の絵の言葉（「絵を作れませんでした」）なので、`LayoutProposalStep` は、`errorMessage(error, "home-layout")` で、配置の案の言葉（「配置の案を作れませんでした」）にする（`messages.ts` の `IN_CONTEXT`。作った側が決めた。2026-12-02）。
ダイアログが `code` を見て出し分けるのは、3 つだけ: `pairing_not_found`・`pairing_already_approved`（番号の欄の下に出す）と、`room_name_taken`（名前の欄の下に出す）。

## 動き

### 共通の形

- **形は 2 つ**（「車を見るカメラ」だけは、両方が混じる。下の節）**。**「保存する」を押すまで何も変わらない物（端末・カメラ・照明・部屋・ホームの配置・天気とニュース・地震）と、
  「保存する」が無く、選んだ時にすぐ変わる物（家の音・効果音・写真）。後の方は、下のボタンが「閉じる」だけ。
  （地震の「自分で入れた音」のファイルだけは、前の方のダイアログの中にあるのに、入れた時にサーバーに置かれる。下の「地震の知らせを決める」）
- **変えたものだけを送る。** 変える形のダイアログは、初めの値と比べて、変わった欄だけを本文に入れる。
  何も変えずに「保存する」を押した時は、api を呼ばずに閉じる。
- **サーバーに頼む主なボタン（「保存する」「追加する」「登録する」「決める」）は、`ActionButton`**（Liquid Glass UI のアクションボタン。待つ間は「保存しています」、できたら ✓ と「保存しました」。`busy` に mutation の `isPending`、`failed` に、できなかった事を渡す。[部品](ui.md) の `ActionButton`）。削除の確かめと、ファイルを選ぶ所から始まるボタンは、ふつうの `Button`。
- **できた時は、`useToast()` の知らせを出す。**「保存する」のある物は、そこで閉じる。すぐ変わる物は、開いたまま。
  失敗は、ダイアログの中に `Notice`（`tone="danger"`）で出し、閉じない。
- **削除は、確かめる。** 部屋・端末・カメラ・照明は、下の「この…を削除する」（`danger-quiet`）で、短い確かめの板
  （`Dialog tone="danger"`。まん中の狭い板。iOS の alert の形で、「やめる」が左、赤い「削除する」が右）に入れ替わり、「削除する」で消える。「やめる」で、変える形に戻る。
- **待っている間**は、押したボタンが `busy` になる。
- **見た目は、iOS に寄せた、Liquid Glass の形**（2026-12-13。利用者が頼んだ。このダイアログは、クライアントの「設定」からだけ開く）: スマホでは、下に寄せた、浮かぶガラスの板（シート）、広い画面では、まん中の板。中は、iOS の「設定」のフォーム（丸い面の中の行）。
  組むのは `ui/` の部品だけで、ダイアログのファイルには、見た目の class を書かない:
  - 頭は `DialogLead`（丸い面に、絵の窓と言葉。削除の確かめの板の中では、うすい字の 1〜2 行だけ）。
  - 選ぶ並びは `ChoiceList`（丸い面に、`ChoiceRow` の行。選んだ行の右の端に ✓）。一覧は `LineList`・`LineRow`（「端末を追加」の初めの面・音・効果音）。
  - 欄は `Field.tsx`（名前が外の左上の、丸い面）、組は `FieldGroup`（丸い面 1 つに、中の欄が 1 行ずつ。入・切は、ライブラリの `Switch`）。
  - 中の道具の段は `DialogBar`、添え書きは `DialogNote`、横の並びは `DialogRow`（[部品](ui.md) の「ダイアログ」）。
  - 部屋の名前は `RoomName`（クライアントでは、表札にせず、ふつうの太い字）。

### 「端末を追加」（`AddDeviceDialog.tsx`）

```mermaid
flowchart TD
  A["管理の「端末を追加」"] --> B{"端末を追加<br/>何を足すか"}
  B -->|"タブレット<br/>（6 桁の番号を入れます）"| C["タブレットを追加<br/>番号・置く部屋・端末の名前"]
  B -->|"Home Assistant の機器<br/>（カメラ・照明・スイッチを置けます）"| D["Home Assistant の機器を追加<br/>機器の一覧・置く部屋・〈物〉の名前"]
  B -->|やめる| X[閉じる]
  C -->|もどる| B
  D -->|もどる| B
  C -->|登録する| E{"approvePairingRequestSchema"}
  E -->|足りない| C
  E -->|よい| F["POST /api/pairing/approve"]
  F -->|"pairing_not_found<br/>pairing_already_approved"| C
  F -->|できた| G["知らせ: 端末「…」を登録しました"] --> X
  D -->|登録する| H{"HomeAssistantForm の確かめ"}
  H -->|足りない| D
  H -->|"よい（カメラ）"| I["POST /api/cameras"]
  H -->|"よい（照明・スイッチ）"| K["POST /api/switches"]
  I -->|失敗| D
  K -->|失敗| D
  I -->|できた| J["知らせ: カメラ「…」を登録しました"] --> X
  K -->|できた| L["知らせ: 照明「…」を登録しました<br/>（スイッチ「…」を登録しました）"] --> X
```

- 初めの面は、`LineList`（名前は「追加する物」）に、押して進む `LineRow` が 2 行（「タブレット」「Home Assistant の機器」）。行を押すと、見出しが変わり、中身が入れ替わる。
- 「もどる」で選ぶ所に戻ると、入れかけの値は消える（中の部品ごと外れるため）。

**タブレット（`AddTablet`）**

| 欄 | 部品 | 決まり |
| --- | --- | --- |
| タブレットに出ている番号 | `CodeField` | `digitsOf` が、入れた字を NFKC でそろえ、数字だけを 6 桁まで残す（全角の数字・間の空白も受ける）。`data-autofocus` が付いているが、コードを読む限り、いまは効かない（下の「踏みやすい穴」） |
| 置く部屋 | `SelectField` | 部屋が 1 つだけなら、初めから選んである。そうでなければ「選んでください」 |
| 端末の名前 | `TextField` | `maxLength` 40。部屋を選んでいて、名前が空の間は、「「〈部屋〉のタブレット」にする」の札（`SuggestButton`）が出る |

- 確かめは `approvePairingRequestSchema`（番号は数字 6 桁、名前は前後の空白を落として 1〜40 字、部屋は uuid）。
  足りない欄ごとに、下に訳が出る:「タブレットに出ている 6 桁の数字を入れてください。」「端末の名前を、40 文字までで入れてください。」「端末を置く部屋を選んでください。」
- 番号の誤り（`pairing_not_found`・`pairing_already_approved`）は、番号の欄の下に出す。ほかの失敗は、まとめて `Notice` に出す。
- タブレットの側の流れ（番号を出す・承認を待つ）は [キオスク](kiosk.md) の「タブレットの登録」（`kiosk/Pair.tsx`）と [devices](../api/modules/devices.md)。

**Home Assistant の機器（`AddFromHomeAssistant`）**

- 上に「機器は、先に Home Assistant の画面で足しておきます。」。その下は `HomeAssistantForm`（`mode` は `add`。「登録する」「もどる」）。選んだ物がカメラなら `useAddCamera`、照明・スイッチなら `useAddSwitch` で置く（2026-12-02）。

### HA の物の欄（`HomeAssistantForm.tsx`）

カメラ・照明・スイッチを置く・変える時の、共通の欄（2026-12-02 に、`CameraForm.tsx` から名前を変え、照明・スイッチも置けるようにした）。使い方は `mode` で 3 つ:

| `mode` | 使う所 | 機器の一覧 | 選べる物 |
| --- | --- | --- | --- |
| `add` | 「Home Assistant の機器を追加」 | 出す（添える 1 言「いま部屋に置けるのは、カメラ・照明・スイッチです。」） | カメラ・照明・スイッチ |
| `camera` | 「カメラの変更」 | 出す（添える 1 言「ここで選べるのは、カメラだけです。」） | カメラだけ（いまのカメラは選べる。照明・スイッチは出さない。作った側が決めた） |
| `switch` | 「照明の変更」「スイッチの変更」 | 出さない（置く物そのものは替えられない。替えたい時は、削除して置き直す。作った側が決めた） | — |

1. `useCameraSources()`（`switch` のほか）と `useSwitchSources()`（`add` だけ）で、HA のカメラ（`sources`）・照明とスイッチ（`sources`）・置ける物の無い機器（`otherDevices`）・api と HA のつながり（`status`）を取る。開いている間は、10 秒ごとに取り直す（HA で足した物が、開いたまま出る）。
2. 取れるまでは「Home Assistant の機器を読んでいます…」。取れなければ、失敗の `Notice`。
3. 取れたら、機器の一覧（`DevicePicker`。ラジオの `ChoiceRow`。組の名前は「Home Assistant の機器」）。

一覧の並びと、選べない訳:

| 行 | 名前の下 | 選べるか |
| --- | --- | --- |
| カメラ（名前の順） | エンティティ（`camera.…`） | 選べる。HA で使えない間は「いまは使えません」と添える（選べはする） |
| 照明・スイッチ（名前の順。カメラの後。`add` だけ） | エンティティ（`light.…`・`switch.…`） | カメラと同じ |
| ほかの部屋に置いた物（カメラは、いま変えている物でない時） | エンティティと「ほかの部屋に置いてあります」 | 選べない |
| HA につながっていない間の全部 | エンティティと「Home Assistant につながっていません」 | 選べない |
| 置ける物の無い機器（名前の順。いちばん後） | メーカーと型番（HA が知っていれば）と「カメラ・照明・スイッチが無いので、置けません」 | 選べない（照明かスイッチのある機器は、api が、ここに入れない） |
| 変えているカメラが、HA から消えている時 | 名前の所にエンティティ。「Home Assistant にありません」 | いちばん上に足して、選んだままにする |

- つながりが `connected` でない時は、一覧の下に訳を出す（`STATUS_TEXT`。`unconfigured`・`connecting`・`auth_failed`・`unreachable` の 4 つ）。
  つながっていて置ける物が 1 つも無い時は「Home Assistant に、部屋に置ける物（カメラ・照明・スイッチ）が、まだありません。…」（`camera` では「Home Assistant に、カメラがまだありません。…」）。
- 欄の名前と言葉は、選んだ物の種類に合わせる（`NOUN`・`ROOM_HINT`）。まだ何も選んでいない間は「名前」。
  - 「置く部屋」（`SelectField`）。添える 1 言: カメラ「カメラの映像は、この部屋を開いた所に出ます。」、照明「この部屋を開いた所で、点ける・消すことができます。」、スイッチ「…入れる・切ることができます。」。部屋が 1 つだけなら、初めから選んである。
  - 「カメラの名前」「照明の名前」「スイッチの名前」（`TextField`。`maxLength` 40）。名前が空の間は、候補の札が出る: 選んだ物の HA での名前と、「〈部屋〉の〈物〉」（同じ物は 1 つに。40 字で切る）。
- 確かめ: 部屋が空 →「〈物〉を置く部屋を選んでください。」（選ぶ前は「置く部屋を選んでください。」）、物が空 →「置く物を、一覧から選んでください。」（`camera` は「置くカメラを、一覧から選んでください。」）、
  名前が `cameraNameSchema`・`switchNameSchema`（1〜40 字）に合わない →「〈物〉の名前を、40 文字までで入れてください。」。よければ `onSubmit({ kind, name, roomId, entityId })`。
- エンティティの形（`camera.`・`light.`・`switch.` で始まる）と、HA にあるかは、api が確かめる。

### 「カメラの変更」（`CameraDialog.tsx`）

- 上に「Home Assistant のカメラ」と、いまのエンティティ。その下は `HomeAssistantForm`（`mode` は `camera`。いまの値から始まる。「保存する」「やめる」）。
- 送るのは、変えた物だけ（`name`・`roomId`・`entityId`）。できたら「カメラの変更を保存しました」。
- 「このカメラを削除する」→「カメラ「…」を削除しますか？」→「削除する」で `useDeleteCamera`。できたら「カメラ「…」を削除しました」。
  確かめの面には「削除すると、部屋を開いても、このカメラの映像は出なくなります。カメラそのものの設定は、変わりません。」と出る（HA のカメラは消さない）。
- 穴: 削除の確かめに入ると `HomeAssistantForm` が外れるので、「やめる」で戻った時、入れかけの値は、元の値に戻っている。

### 「照明の変更」「スイッチの変更」（`SwitchDialog.tsx`）

- 2026-12-02 に足した。開くのは、「管理」の部屋の升の、照明・スイッチの行（読み上げは「照明「…」を変更」）。
- 上に `DialogLead`: 照明か壁のスイッチの絵と、「Home Assistant の照明」（スイッチは「…のスイッチ」）と、いまのエンティティ。その下は `HomeAssistantForm`（`mode` は `switch`。機器の一覧は出ない。「保存する」「やめる」）。
- 送るのは、変えた物だけ（`name`・`roomId`）。できたら「照明の変更を保存しました」（スイッチは「スイッチの…」）。
- 「この照明を削除する」→「照明「…」を削除しますか？」→「削除する」で `useDeleteSwitch`。できたら「照明「…」を削除しました」。
  確かめの面には「削除すると、部屋を開いても、この照明は出なくなります。照明そのものと、Home Assistant の設定は、変わりません。」と出る（HA の照明は消さない。点いていれば、点いたまま）。
- 穴は、カメラと同じ（確かめから戻ると、入れかけの値は元に戻る）。

### 「車を見るカメラ」（`CarDialog.tsx`）

車が家にあるかを見張る、カメラ・見る範囲・見本を決める（利用者が頼んだ。2026-12-13。「カメラ映像から自家用車を特定し、現在家に車があるかないかを判断する」「使えるカメラを選択して、選択したカメラ映像の特徴ベクトルから評価する」）。決め方そのもの（絵の特徴ベクトルを、見本と比べる）は、api の [car](../api/modules/car.md)。ここは、管理者が、材料を渡す所。

開く所は、「管理」の「車」の段の行「車を見るカメラ」（`client/Manage.tsx`）。**段ごと、車の働きが使える時だけ出る**（`GET /api/car` の `enabled`＝api に `VISION_MODEL_PATH` がある時。`ClientApp` が、`car.enabled` の時だけ `Manage` に `car` を渡す）。行の様子は、見張っている時は、灯りと「車は、ある」「車は、ない」「車は、分からない」と、いつからか（「18:40 から」）。まだの時は、うすい字で「まだ見張っていません」。

上から:

1. **頭**（`DialogLead`）: 「選んだカメラの絵を、覚えた見本と比べて、車があるかを決めます。」。設定（`useCarWatch`）を取っている間は、待つ印だけ。取れなければ、訳。
2. **「見るカメラ」**（`SelectField`。本物の `<select>`）: 「見ない」と、部屋に置いたカメラ（「〈部屋〉・〈カメラの名前〉」）。選んであるカメラが、もう削除されている時は、「削除されたカメラ」として、選んだまま見せる。カメラが 1 台も無い時は、下に「部屋に置いたカメラが、まだありません。先に「端末を追加」から置きます。」。選び直すと、範囲は、絵の全部に戻る。
3. **「見る範囲」**（カメラを選んである時だけ）: 添え書き「車が停まる所を、絵の上でなぞって囲みます。」。カメラのいまの 1 枚（`carSnapshotUrl`。読み上げの名前は「カメラ「〈名前〉」のいまの絵」）の上を、指かマウスでなぞって、四角く囲む（`ui/RegionPicker.tsx`）。その下の段（`DialogBar`）に、「絵の全部を見ます」か「囲んだ所だけを見ます」と、ボタン「全体を見る」（囲みを外す。キーボードでは範囲を描けないので、これが代わり）・「絵を取り直す」。絵を読めない時は「カメラの絵を取れません。カメラがつながっているかを確かめてください。」。
4. **カメラか範囲を、保存してある物から変えた時だけ**、下に付いたままの段（`DialogFooter`）に、「決める」（主役）と「元に戻す」が出る。見本を覚えてある時は、その上に「カメラか範囲を変えると、覚えた見本（N 枚）は、全部消えます。」（見本は、そのカメラの、その範囲の絵なので。消すのは api）。決めると、知らせ「車を見るカメラを決めました」（「見ない」にした時は「車を見るのを、やめました」）。**変えている間は、下の 5〜7 は出ない**（決めるか、元に戻すまで）。
5. **「車がある時の見本」**（添え書き「車が停まっている時に、覚えさせます。」）と **「車がない時の見本」**（「車が出ている時に、覚えさせます。ほかの車が停まっている時も、こちらに。」）: それぞれ、「N 枚」「（20 枚まで）」（`CAR_REFERENCE_LIMIT`）と、ボタン「いまの絵を覚える」（読み上げの名前は「車がある時の見本に、いまの絵を覚える」「車がない時の見本に、いまの絵を覚える」）。押すと、api が、いまのカメラの 1 枚を撮って、特徴を取り、見本にする（少しかかる。その間、押したボタンは待つ形で、もう片方も押せない）。できると、知らせ「車がある時の見本を、1 枚覚えました」「車がない時の見本を、1 枚覚えました」。20 枚あると、押せない。見本は、小さな絵の並び（`PhotoGrid`・`PhotoTile`。`list`「車がある時の見本」。絵の名前は「車がある時の見本 1」…）。まだ無ければ、点線の枠に「まだありません」。
6. **見本を外す**: 小さな絵を押して選ぶ（何枚でも）。選んでいる間、段「N 枚を選んでいます」に、「N 枚を削除」（赤）と「やめる」。1 枚ずつ外し、途中で失敗したら、残りは選んだまま。終わると「見本を N 枚、削除しました」。
7. **「いまの様子」**: 見張っていない間（見本がそろっていない）は「ある時とない時の見本が、1 枚ずつ以上そろうと、見張りを始めます。」。見張っている間は、灯りと「車は、ある」「車は、ない」「車は、分からない」と、ボタン「いま確かめる」（api が、いまの 1 枚で確かめる）。最後に確かめた結果があれば、その下に「18:40 の 1 枚は「ある」。見本との近さは、ある時 0.83・ない時 0.52。同じ答えが 2 回続くと、様子が変わります。」（近さは、小数 2 けた。その種類の見本が無ければ「–」）。

- **保存の形は、ほかのダイアログと違う。** カメラと範囲だけが「決める」で保存され、見本を覚える・外す・確かめるは、押した時に、すぐ変わる（「保存する」「閉じる」のボタンは無い。閉じるのは、見出しの右の「閉じる」）。
- 覚える・外す・確かめるたびに、`["car", …]` の問い合わせを取り直す（様子と設定の両方）。api が様子を変えた時は、合図 `car` で、開いたままの画面も変わる（[合図の受け取り](realtime.md)）。
- **カメラの 1 枚と、見本の小さな絵は、管理者だけが見られる**（api が、管理者にだけ出す）。ほかの画面（ホームの「家の様子」・キオスクの「いまの様子」）に出るのは、決めた様子（ある・ない・分からない）だけ。絵は、`<img>` に、api の道を直に渡す（`carSnapshotUrl`・`carReferencePictureUrl`。管理者は、利用者のセッション＝Cookie で届くので、端末トークンのヘッダは要らない）。
- api が断った時の言葉（`messages.ts`）:

| `code` | 言葉 |
| --- | --- |
| `vision_unavailable` | 車を見る働きは、いま使えません。サーバーに、絵を見るモデルが入っていません。 |
| `car_camera_not_chosen` | 車を見るカメラを、先に選んでください。 |
| `car_camera_not_found` | そのカメラが見つかりません。もう削除されているかもしれません。 |
| `car_camera_unavailable` | カメラの絵を取れませんでした。カメラが映るかを確かめてから、もう一度試してください。 |
| `car_reference_limit` | 見本が、もういっぱいです。どれかを外してから、もう一度試してください。 |
| `car_reference_not_found` | その見本が見つかりません。ほかの人が外したかもしれません。 |

### 「端末の変更」（`DeviceDialog.tsx`）

| 組 | 欄 | 選べる値 | 送る物 |
| --- | --- | --- | --- |
| — | 端末の名前（`TextField`） | 1〜40 字（`deviceNameSchema`）。合わなければ「端末の名前を、40 文字までで入れてください。」 | `name` |
| — | 置いてある部屋（`SelectField`） | 部屋の全部 | `roomId` |
| 呼び出し | 呼び出しに、自動で出る（`SwitchField`） | 入・切 | `autoAnswer` |
| ディスプレイ | 使っていない時に、ディスプレイを暗くする | 暗くしない・30 秒・1 分・3 分・5 分・10 分・30 分・1 時間 | `dimAfterSeconds`（秒。「暗くしない」は `null`） |
| ディスプレイ | 暗い時の明るさ（暗くする時だけ出る） | いちばん暗く（1）・5%・10%・25%・50% | `dimBrightness`（%） |
| 音 | 押した時に、音を鳴らす（`SwitchField`） | 入・切 | `tapSound` |
| 音 | 通話の音量 | 40%・60%・80%・100%（いちばん大きく） | `callVolume`（%） |

- 「自動で出る」が入っている間は、その組が灯りの色（`FieldGroup tone="lamp"`）になる。カメラとマイクがひとりでに入る設定なので、気づけるようにしてある。
- 選択肢に無い値（api から直に入れた値）が入っている時は、`withCurrent` が、その値を選択肢に足す（選び直さない限り、勝手に変えない）。
- 古い api は `tapSound`・`callVolume` を返さない。その時は、「鳴らす」と `DEFAULT_CALL_VOLUME`（80）として出す。
- 暗くする・通話の音量は、タブレットのアプリ（APK）の中でだけ効く（欄の下に、そう書いてある。[タブレットのアプリ](../tablet/README.md)）。設定を読んで従う側は [キオスク](kiosk.md)。
- できたら「端末の変更を保存しました」。「この端末を削除する」→「端末「…」を削除しますか？」→「削除する」。できたら「端末「…」を削除しました」。
  削除されたタブレットは、ひとりでに登録の番号に戻る（[キオスク](kiosk.md)・[合図の受け取り](realtime.md)）。

### 「部屋を追加」「部屋の変更」（`RoomDialog.tsx`）

- いちばん上に、いまの入れ方でどう出るかの見本（`ui/RoomPreview.tsx`。絵か画像と、部屋の名前 `RoomName`。うすい輪の丸い枠に、絵の窓と名前の字）。名前に入っている言葉で、絵が変わる（`ui/room-picture.ts` の `roomPictureKind`）。読み上げには出さない（`aria-hidden`）。
- 「部屋の名前」（`TextField`。`maxLength` 40。足す時は、ここから始まる）。確かめは `saveRoomRequestSchema`（1〜40 字）。合わなければ「部屋の名前を、40 文字までで入れてください。」
- 足す時だけ、「名前の候補」が出る: `COMMON_NAMES`（リビング・キッチン・ダイニング・寝室・こども部屋・書斎・玄関）のうち、まだ無い名前。押すと、名前の欄に入る。
- 「部屋の画像」: 「画像を選ぶ」（画像がある時は「ほかの画像にする」）で、ファイルを選ぶ（`accept="image/*"`）。選んだ画像は、その場で `prepareRoomImage` が縮め、見本に出る。
  開けなければ「この画像は開けませんでした。写真（JPEG）か PNG の画像を選んでください。」。「画像を外す」は、画像がある時だけ出る。
- 「絵を作る」は、LLM が使える時だけ出る（`useLlmAvailable() === true`。api に、接続先が入れてある時）。押すと、部屋の名前で、絵の候補を頼み（`useRoomPictures`）、ダイアログの中身が、絵を作る所（下の「部屋の絵を作る」）に入れ替わる。名前が無い・長すぎる時は、頼まずに、名前の欄の下に「先に、部屋の名前を、40 文字までで入れてください。」。
- 画像は、保存するまで画面の中だけの話（`ImageChoice`）:
  - `keep` … 何もしない。
  - `new` … 選んで縮めた画像か、選んだ絵（画像に焼いた物）。「保存する」で送る。
  - `remove` … 保存してある画像を、「保存する」で外す。まだ保存していない画像を外した時は、`keep` に戻るだけ。
- 「追加する」／「保存する」の順番:
  1. 名前が変わっていれば、先に名前（`useSaveRoom`）。新しい部屋は、作ってからでないと、画像を入れられない。
  2. 画像が `keep` でなければ、画像（`useSaveRoomImage`）。
  3. 名前も画像も変わっていなければ、何も呼ばずに閉じる。
- 部屋はできたが、画像で失敗した時は、できた部屋を `added` に覚える。もう一度押した時は、部屋を作り直さず、画像だけを送る（名前の候補も、もう出さない）。
- 同じ名前（`room_name_taken`）は、名前の欄の下に出す。ほかの失敗は `Notice`。
- 知らせは 5 通り:「部屋「…」を追加しました」「部屋の名前を変えました」「部屋の名前と画像を変えました」「部屋の画像を変えました」「部屋の画像を外しました」。
- 削除: 端末・カメラ・照明・スイッチがある部屋（`deviceCount > 0`）は、ボタンの代わりに訳が出る（「この部屋には端末（タブレット・カメラ・照明など）が N 台あるので、削除できません。…」）。
  無ければ「この部屋を削除する」→「部屋「…」を削除しますか？」（「削除した部屋は、元に戻せません。」）→「削除する」。

### 「部屋の絵を作る」（`RoomPictureStep.tsx`・`room-picture.ts`）

「部屋の変更」（「部屋を追加」）の「絵を作る」で開く。同じダイアログのまま、見出しと中身だけが入れ替わる（閉じて開き直さない。入れかけの名前と画像は、`RoomDialog` が持ったまま）。見た目は、ほかのダイアログと同じ、Liquid Glass の形（候補は `ui/PictureChoices.tsx`、押す所は `Button`。前の「ふつうの Web」の形から、2026-12-13 に移した）。

- 上に、「絵の候補」（`ui/PictureChoices.tsx`。2 列の格子のラジオ。名前は「候補 1」…）。初めは、1 枚目が選んである。作っている間は、空の升と、まん中に「絵を作っています」（`role="status"`）。
- 候補の絵は、先に、周りの余白を切り詰める（`trimPicture`。利用者が「はい」と言った。2026-12-02。本物の LLM は、頼んだ「升の 7 割」より小さく、片寄せて描くことがある）: SVG を、`<img>` に開いて、192px の canvas に写し、描いてある点（透けていない点）の範囲を調べて、`viewBox` を、その範囲に合わせた正方形（長い辺の両側に 5% ずつの余白。描いてある所がまん中）に入れ替える。絵の中身は、変えない。点のような絵は、元の 3 割より小さい範囲にはしない。調べられなかった時（開けない・何も描いてない）は、元のまま使う。ページの中に SVG を直には置かない、という決まりは、ここでも同じ（`<img>` と canvas だけ）。
- 切り詰めた絵は、api が返した SVG と同じ形のまま、`framePicture` が、クリームの地（1024×768）のまん中（560px の正方形）に置いた 1 枚。`<img>` で見せる（`pictureUrl` の `data:` の URL）。**見た物が、そのまま部屋の画像になる。** api の決めた頭（`<svg xmlns="http://www.w3.org/2000/svg" viewBox="…"`）で始まらない SVG は、候補にしない。
- 「どんな絵にしますか」（`TextField`。60 字まで。空でもよい）。書いて「作り直す」を押す（か、Enter）と、その希望を付けて、もう一度頼む。Enter は、`RoomDialog` の「保存する」を動かさない。
- 「これにする」（主役。候補がある時だけ出る）: 選んだ絵を、`prepareRoomPicture`（`room-image.ts`）が、画像（WebP か JPEG）に焼き、`RoomDialog` の `ImageChoice` を `new` にして、元の中身に戻る。**ここでは保存しない**（「保存する」で、写真と同じ `PUT /api/rooms/:id/image` に送る）。
- 「作り直す」: 同じ名前（と、いまの希望）で、もう一度頼む。作っている間は、押せない（待っている印）。
- 「戻る」: 何も選ばずに、元の中身に戻る。
- うまくいかなかった時は、`Notice`（赤）で訳を言う: api の `llm_failed`・`llm_timeout`・`llm_no_picture`・`llm_unavailable`・`llm_too_many`（1 時間に頼める回数を越えた。`messages.ts`）、候補が 1 枚も使えなかった時、選んだ絵を画像にできなかった時。どれも、「作り直す」は押せる。
- 頼むのは、「絵を作る」と「作り直す」を押した時だけ（開いただけ・描き直しただけでは、頼まない。頼むたびに、LLM の費用がかかる）。最初の 1 回は、`RoomDialog` の `startDrawing` が頼む（`RoomPictureStep` の中の effect からは頼まない。開発の StrictMode で、2 度頼まないように）。

### 「キオスクのホームの配置」（`HomeLayoutDialog.tsx`）

- 管理の「キオスクのホーム」の「配置を変える」で開く。ホームの画面は、キオスク（壁のタブレット）にだけある（クライアントのホームは、すぐ呼べる一覧）。取り違えないように、組とダイアログの名前に「キオスク」と書く（2026-12-02。利用者が「クライアントのホームの設定なのか、キオスクか分からない」と言った）。
- 幅の広いダイアログ（`size="wide"`）。中に、ホームと同じ形の盤（横 12・縦 8 のます目。`HOME_GRID`）。
  盤の形（ます目・置いた物・つまみ・点線の枠）は `ui/Board.tsx`（`Board`・`BoardPiece`・`BoardGhost`・`BoardLabel` など）。働き（つかむ・動かす・キー）は、このファイル。盤の下の 1 行は `DialogNote status`。
  初めの配置は、`knownHomeWidgets(home.layout)`（この画面が知っている物だけ）。
- 置いてある物 1 つに、押す所が 3 つ:
  - 面の全部 … つかんで動かす。読み上げの名前は「時計（左から 1・上から 1、幅 4・高さ 3）。矢印のキーで動かせます」。
  - 右上の × …「時計を外す」。
  - 右下のつまみ …「時計の大きさを変える（幅 4・高さ 3）。矢印のキーで変えられます」。
- つかんでいる間（`drag`）:
  1. 押した所を、ますの数に直す（`cellAt`）。つかんだ所から物の角までの隔たり（`grabX`・`grabY`）を覚える。指は `setPointerCapture` でつかむ。
  2. 動くたびに、離した時の配置（`preview`）を、`moveWidget` か `resizeWidget` で作る。ほかの物は、その配置で先に出す（入れ替わる相手・縮む相手が見える）。
  3. 動かしている物は、元の所に置いたまま、指の分だけずらす（`translate`）。離すと置かれる所には、点線の枠を出す。置けない所の上では、物が薄くなる。
  4. 離すと、`preview` を配置にする。置けない時は、盤の下の 1 行（`role="status"`）が「「時計」は、そこには置けません」と言い、配置は変わらない。
- キーボード: 物の上で矢印 → 1 ます動く。つまみの上で矢印 → 幅か高さが 1 ます変わる。
- 変わるたびに、盤の下の 1 行が言う:「「時計」: 左から 5・上から 1、幅 5・高さ 5」（`placeText`）。
- 外した物は、「置いていない物」に「いまの様子を置く」のように並ぶ。空きが無くて置けない時（`addWidget` が `null`）は、押せない。
- 狭い画面では、盤を横に送る（盤の幅は 44rem より狭くしない。ますが、指で押せる大きさを下回らないように）。
- 下のボタン:「保存する」（変わっていなければ、呼ばずに閉じる。できたら「キオスクのホームの配置を保存しました」）・「やめる」・「初めの配置に戻す」（`DEFAULT_HOME_LAYOUT` と同じ時は押せない）。
  「初めの配置に戻す」も、盤の上が戻るだけ。家の画面が変わるのは「保存する」から。
- 縦に置いたタブレットのホームは、この配置ではなく、上にある物から縦に並ぶ（ダイアログにも、そう書いてある。キオスクは、スマホの幅を持たない。並べ方は [キオスク](kiosk.md) の `home/HomeBoard.tsx`）。
- 「配置の案を作る」は、LLM が使える時だけ出る（`useLlmAvailable() === true`）。置き場は、頭の一言の右（`DialogLead` の `action`。スマホでは、一言の下の段）。盤の下に段を足すと、1280×800 で「保存する」が送らないと見えなくなる（盤の高さは、ダイアログの全部が見える所までに決めてある）ので、頭に置いた（作った側が決めた。2026-12-02）。押すと、案を頼み（`useHomeLayoutProposals`）、ダイアログの中身が、案を選ぶ所（下の「配置の案を作る」）に入れ替わる。盤の上の配置は、`HomeLayoutDialog` が持ったまま。
- 案を選んで戻ると、盤が、その案になる。盤の下の 1 行が「案 2 を、盤に置きました（保存するまで、家の画面は変わりません）」と言う。そのまま手で直せる。家の画面が変わるのは「保存する」から（いつもと同じ）。

### 「配置の案を作る」（`LayoutProposalStep.tsx`）

「キオスクのホームの配置」の「配置の案を作る」で開く。同じダイアログのまま、見出しと中身だけが入れ替わる（`size="wide"` のまま）。形は「部屋の絵を作る」と同じにそろえた（案の並び → 希望の欄 → 「これにする」「作り直す」「戻る」。作った側が決めた。2026-12-02）。

- 上に、「配置の案」（`ui/Board.tsx` の `BoardChoices`。盤の小さな見本のラジオ。名前は「案 1」…。見本の中は、物の印と名前。物の名前と場所は、読み上げの説明で言う: 「写真（左から 1・上から 1、幅 8・高さ 6）、時計（…）…」）。初めは、1 つ目が選んである。スマホは 1 列、`md` から 2 列、`lg` から 3 列。
- 作っている間は、1 段の空の升と、まん中に「配置の案を作っています」「10 秒ほどかかります」（`role="status"`）。
- 案に出すのは、この画面が知っている物だけ（`knownHomeWidgets`）。案に無い物（希望で外した物）は、選んで戻った後、盤の下の「置いていない物」に並ぶ。
- 「どんな配置にしますか」（`TextField`。`HOME_LAYOUT_HINT_MAX`＝60 字まで。空でもよい）。書いて「作り直す」を押す（か、Enter）と、その希望を付けて、もう一度頼む。
- 「これにする」（主役。案がある時だけ出る）: 選んだ案を、親の盤に置いて、元の中身に戻る。**ここでは保存しない**。
- 「作り直す」: いまの希望で、もう一度頼む。作っている間は、押せない（待っている印）。
- 「戻る」: 何も選ばずに、元の中身に戻る（盤は、そのまま）。
- うまくいかなかった時は、`Notice`（赤）で訳を言う（`errorMessage(error, "home-layout")`）: `llm_failed`「配置の案を作れませんでした。…」・`llm_timeout`・`llm_unavailable`・`llm_too_many`（絵と配置の案を合わせた、1 時間の上限）・`llm_no_layout`「使える配置の案が、できませんでした。…」。どれも、「作り直す」は押せる。
- 頼むのは、「配置の案を作る」と「作り直す」を押した時だけ（開いただけでは、頼まない。頼むたびに、LLM の費用がかかる）。最初の 1 回は、`HomeLayoutDialog` の `startProposing` が頼む（effect からは頼まない。開発の StrictMode で、2 度頼まないように）。

### `home-layout.ts`（配置を変える決まり）

配置（`HomeLayout`）は、物（`{ kind, x, y, w, h }`）の並び。`x`・`y` は左上のます（0 から）、`w`・`h` は幅と高さ。
よい配置の条件は、`packages/shared` の `homeLayoutProblem` が決める（同じ物は 1 つ・はみ出さない・`HOME_WIDGET_MIN` より小さくない・重ならない）。
どの関数も、元の配置は変えずに、新しい配置を返す。返す時は、`HOME_WIDGET_KINDS` の順（時計・天気予報・ニュース・写真・いまの様子）に並べ直す。

| 関数 | すること |
| --- | --- |
| `moveWidget(layout, kind, x, y)` | 左上を (x, y) に動かす。大きさは、そのまま。はみ出す分は、端で止める。空いていれば、そこへ置く。ほかの物に重なる時は、いちばん広く重なる 1 つと、**場所と大きさを入れ替える**。入れ替えた先が、どちらかの最小より小さければ `null` |
| `resizeWidget(layout, kind, w, h)` | 左上は、そのままで、幅と高さを変える。最小より小さく・ます目より大きくは、ならない（端で止める）。大きくして重なった物は、**その分だけ縮める**: 元から右にあった物は左の端を、下にあった物は上の端を押す（両方できる時は、広く残る方）。相手が最小より小さくなる時は `null` |
| `removeWidget(layout, kind)` | 外す |
| `addWidget(layout, kind)` | 上から・左から探して、最小の大きさが入る初めの所へ置く。そこから、幅を先に、次に高さを、初めの配置（`DEFAULT_HOME_LAYOUT`）の大きさまで広げる。もう置いてある・空きが無い時は `null` |
| `sameLayout(a, b)` | 2 つの配置が同じか（並びの順は関わらない） |
| `placeText(widget)` | 場所を言葉にする:「左から 1・上から 4、幅 4・高さ 5」 |

なぜ「入れ替える」「隣を縮める」か（ファイルの頭に書いてある）: 初めの配置は、ます目を使い切っている。動かす時は入れ替え、大きくする時は隣をその分だけ小さくして、手数を少なくする。

最小の大きさ（`HOME_WIDGET_MIN`。ます）: 時計 3×2・天気予報 3×2・ニュース 3×2・写真 2×2・いまの様子 3×3。

### 「天気・ニュース」（`HomeSettingsDialog.tsx`）

| 組 | 欄 | 選べる値 | 送る物 |
| --- | --- | --- | --- |
| 天気予報 | 天気の出どころ | 「選ばない（天気予報を出さない）」と、Home Assistant にある天気（`useWeatherSources` ＝ `GET /api/home/weather/sources`。HA の名前のまま。使えない物は「（いまは使えません）」を付ける）。選んである物が一覧に無ければ、その id のまま残す | `weatherSource`（HA のエンティティの id。選ばないは `null`） |
| ニュース | ニュースのフィード（`CheckChips`） | Home Assistant にあるフィード（`useNewsSources` ＝ `GET /api/home/news/sources`。feedreader の `event.*`。HA の名前のまま。使えない物は「（いまは使えません）」）。10 まで（`NEWS_SOURCES_MAX`）。選んであった物が一覧に無ければ、その id の札を残す（外せるように） | `newsSources`（id の並び。選んだ順。空なら、ニュースを出さない） |

- 上に「天気とニュースは、Home Assistant から取って来ます。選ばなければ、出しません。」。その下に、HA とのつながりの訳を 1 つだけ出す（`Notice`）: 一覧を取れない（`errorMessage`）／HA とつながっていない（`homeAssistant` の様子ごとの言葉。「comu は、まだ Home Assistant につながっていません。…」「Home Assistant が、comu のトークンを断りました。…」「Home Assistant に届きません。…」「Home Assistant につないでいます…」）。
- 天気の欄の下に、選べない訳を 1 つだけ出す（`Notice`。つながっている時だけ）: 天気が 1 つも無い（「Home Assistant に、天気がありません。Home Assistant の画面で、天気の連携（Met.no など）を足してください。」）／選んである天気が一覧に無い（「選んである天気（〈id〉）が、Home Assistant に見当たりません。ほかの天気を選んでください。」）。
- ニュースの欄の下にも、1 つだけ: 11 以上選んだ（「フィードは、10 まで選べます。」。保存しない）／フィードが 1 つも無い（「Home Assistant に、ニュースのフィードがありません。Home Assistant の画面で、フィードの連携（Feedreader）を足してください。」）／選んであるフィードが一覧に無い（「選んであるフィード（〈id〉）が、Home Assistant に見当たりません。外してください。」）。
- 天気とフィードの一覧は、開いている間、10 秒ごとに取り直す（HA の画面で足すと、閉じずに選べる）。天気の連携とフィードそのものは、comu では足さない（HA の画面で足す）。
- できたら「キオスクのホームに出す物を保存しました」。
- 地震の知らせは、この画面には無い（別の画面にする、と利用者が決めた）。

### 「写真を入れる」（`HomePhotosDialog.tsx`）

- 幅の広いダイアログ。「保存する」は無い。入れた時・削除した時に、すぐ家じゅうの写真立てが変わる。
- 一覧は、渡された `home` ではなく、`useHome()` の新しい答えを使う（入れる・削除するたびに変わるため）。
- ふつうの時: 「いま N 枚（30 枚まで）」と、「選んで削除」（写真が 1 枚以上ある時）・「写真を追加」（その面の主役。30 枚に届くと押せない）。この段は `DialogBar`。
- 「写真を追加」: ファイルをいくつでも選べる（`accept="image/*"`・`multiple`）。空きの数までを、1 枚ずつ、`prepareHomePhoto` で縮めてから送る。
  - 開けない写真は、飛ばして数える →「開けない写真が N 枚ありました。」
  - 空きより多く選んだ →「入れられるのは 30 枚までです。」
  - api の失敗は、そこで止めて、訳を出す。
  - 入った分は「写真を N 枚、入れました」と知らせる。
- 「選んで削除」: 写真が、押して選ぶボタンになる（`aria-pressed`。選んだ写真は、枠と印が付く）。「追加」は引っ込み、する事が 1 つになる。
  上の 1 行は「削除する写真を、押して選んでください」→「N 枚を選んでいます」。ボタンは「削除」（選ぶまで押せない）→「N 枚を削除」と「やめる」。
  削除は 1 枚ずつ呼ぶ。途中で失敗したら、残りは選んだままにして、訳を出す。消えた分は「写真を N 枚、削除しました」。
- 写真が無い時:「まだ写真がありません。「写真を追加」から、いくつでも選べます。」（`DialogNote boxed`。点線の枠）
- 「写真を替える間隔」（`SelectField`。組 `FieldGroup`「写真の替わり方」の中）: 10 秒・20 秒・30 秒・1 分・5 分・10 分・1 時間。選ぶと、すぐ `PATCH /api/home/settings`（`photoSeconds`）を呼び、「写真を替える間隔を変えました」。
  api の約束は 5〜3600 秒（`homePhotoSecondsSchema`）。選択肢に無い値が入っている時は、その値も選択肢に足す。
- 写真は、小さく、すき間なく並べる（3 列。広くなると 4 列・6 列。`ui/PhotoGrid.tsx` の `PhotoGrid`・`PhotoTile`）。1 枚ごとの削除のボタンは置かない（置くと、送る量が増えるため）。

### `room-image.ts`（送る前に、画像を縮める）

なぜ画面で縮めるか（ファイルの頭に書いてある）: カードに出す大きさで足りる・撮った場所などの付いた情報（EXIF）が落ちる・ブラウザが開ける形式（HEIC・GIF など）なら何でも受けられる。

| 物 | 値・すること |
| --- | --- |
| `fitWithin(width, height, maxEdge)` | 縦横の比を保ち、長い辺を `maxEdge` に合わせた大きさを返す。小さい画像は、引き伸ばさない。辺は 1px より小さくしない |
| `prepareRoomImage(file)` | 部屋の画像にする。長い辺は 1280px まで、大きさは `ROOM_IMAGE_MAX_BYTES`（2 MB）まで |
| `prepareRoomPicture(url)` | 絵（`room-picture.ts` の `pictureUrl` が作った、SVG の URL）を、部屋の画像にする。`Image` で開き、あとは `prepareRoomImage` と同じ（1024×768 の絵なので、縮まない） |
| `prepareHomePhoto(file)` | 写真立ての写真にする。長い辺は 1600px まで、大きさは `HOME_PHOTO_MAX_BYTES`（2 MB）まで |
| `UnreadableImageError` | 画像として開けなかった（壊れている・ブラウザの知らない形式）・縮めても上限に収まらなかった |

順番（`prepare`）:

1. `createImageBitmap(file)` で開く（`file` は、選んだファイルか、開いてある絵 `Image`）。開けなければ `UnreadableImageError`。
2. `<canvas>` に、`fitWithin` の大きさで描く。
3. WebP で書き出す（質 0.86）。WebP を書けないブラウザ（PNG で返してくる）では、白い地を敷いて、JPEG にする。
4. 上限のバイト数に収まれば、それを返す。収まらなければ、長い辺を半分にして、もう一度（試すのは、辺の上限・その 1/2・1/4 の 3 回）。それでも収まらなければ `UnreadableImageError`。
5. 終わったら、開いた絵を手放す（`picture.close()`）。

### 「地震の知らせを決める」（`QuakeSettingsDialog.tsx`）

上に、何が起きるか（タブレットの画面が赤くなって音が鳴る・出るのはタブレットだけ・受けなければ外につながない）と、
出どころの断り（気象庁の発表を「P2P地震情報」から受けている。警報の代わりにはしない）が出る。

| 組 | 欄 | 選べる値 | 送る物 |
| --- | --- | --- | --- |
| 受ける知らせ | 緊急地震速報 | 受けない・選んだ都道府県の物だけ、受ける・全国の物を、受ける | `quakeScope`（`off`・`area`・`all`） |
| 受ける知らせ | 都道府県（「選んだ都道府県の物だけ」の時だけ出る） | `WEATHER_PLACES` の 47 か所を、都道府県の名前で（「千葉県」） | `quakePlace`（`WEATHER_PLACES` の id） |
| 受ける知らせ | 地震情報（起きた地震の震度）（「受けない」の時は出ない） | 知らせない・震度 1 から〜震度 7 から（`QUAKE_SCALES` の 9 つ） | `quakeInfoMinScale`（数。知らせないは `null`） |
| 緊急地震速報の音 | ラジオ（`ChoiceRow`） | `QUAKE_ALARM_SOUNDS` の 4 つ（ピポッ・ピーポー・ブザー・鐘）と「自分で入れた音」 | `quakeAlarmSound`（id か `custom`） |

- 初めの値: 都道府県は `settings.quakePlace`（決めていなければ、選んでいない）。音は、保存してある物か、`DEFAULT_QUAKE_ALARM_SOUND`（`two-tone`）。
- 絞る時に、ここで選んだ都道府県を `quakePlace` として送る（前の版の「天気の場所」は、migration で `quakePlace` に写してある）。
- 音の行の右の「聞く」（鳴っている間は「止める」）: `previewAlarm` が、この画面だけで、本番と同じ音を少しの間鳴らす。ほかの音を鳴らす時・閉じる時・保存する時は、止める。
  「自分で入れた音」の行の「聞く」は、ファイルが入っている時だけ出る。
- 「自分で入れた音のファイル」: 「音のファイルを入れる」（入っていれば「ほかのファイルにする」）と「入れた音を外す」。
  - 2 MB（`SOUND_MAX_BYTES`）より大きい →「この音は大きすぎます。2 MB までの音を選んでください。」
  - このブラウザで開けない（`decodeSound` が失敗）→「この音は開けませんでした。MP3 か WAV の音を選んでください。」
  - よければ、家の音の `alarm` として、**その場で**サーバーに置く（`useSaveSound`）。ラジオは「自分で入れた音」になる。鳴らすようになるのは「保存する」を押してから。
  - 外すと、ラジオは、前に保存してあった comu の音（無ければ初めの音）に戻る。
- 「地震が来た時の画面を、試しに出す」: 「緊急地震速報を試す」「地震情報を試す」が、`useAlertPreview().preview(…)` で、作り物の知らせを、この画面だけに出す。
  音は、まだ保存していない、選びかけの物で鳴る。地震情報の帯は、後ろの画面に出るので、試している間は、ダイアログを引っ込める（`Dialog` の `away`。入れかけの値は、そのまま）。
- 「保存する」の前の確かめ:
  - 「選んだ都道府県の物だけ」なのに、都道府県を選んでいない →「都道府県を選んでください。」
  - 「自分で入れた音」なのに、ファイルが無い →「「自分で入れた音」を選ぶ時は、音のファイルを入れてください。」
- できたら「地震の知らせを保存しました」。

### 「音を変える」（`SoundsDialog.tsx`）

変えられるのは 5 つ（`SLOTS`。上から、よく耳にする順）。速報の音（`alarm`）は、ここには無い（「地震の知らせを決める」の中）。

| 所（`slot`） | 名前 | 添える 1 行 |
| --- | --- | --- |
| `ring` | 呼び出し音 | 呼び出された時に、出るまで繰り返し鳴ります。 |
| `ringback` | 呼び出し中の音 | 呼び出している側で、相手が出るまで繰り返し鳴ります。 |
| `broadcast` | 放送の始まりの音 | 放送が流れ始める時に、1 度鳴ります。 |
| `auto-answer` | 自動で出た時の音 | 自動応答のタブレットが、呼び出しに出た時に、1 度鳴ります。 |
| `end` | 終わりの音 | 通話や放送が終わった時に、1 度鳴ります。 |

- 行は `LineList`（名前は「家の音」）の `LineRow`（`stack="always"`。名前が行の名前、添える 1 行は `hint`。ボタンは、どの幅でも、下の段）。
  行には、いまどの音か（「入れた音」の札か、「初めの音」）と、ボタン:「聞く」／「止める」・「音を選ぶ」（入れてあれば「ほかの音にする」）・「初めの音に戻す」（入れてある時だけ）。
  読み上げの名前は、行ごとに違う（「「呼び出し音」を聞く」「「呼び出し音」の音を選ぶ」「「呼び出し音」を初めの音に戻す」）。
- 「保存する」は無い。選んだ時・戻した時に、すぐ家じゅうで変わる（1 つずつ、聞いて確かめながら変えるため）。
- ファイルを選んだ時の確かめは、地震の音と同じ（2 MB まで・このブラウザで開けること）。失敗は、その行の下に出る。
- 入れた時は、開いた音を `putCustomSound` で、その所の音にする（取り直さずに、すぐ鳴らせる）。戻した時は `dropCustomSound`。
- できたら「「呼び出し音」を変えました」／「「呼び出し音」を、初めの音に戻しました」。
- 1 つを送っている間は、ほかの行のボタンも押せない（`busy`）。ファイルを選ぶ画面は 1 つを使い回す（どの行のためかは `picking` に覚える）。

### 「効果音」（`SoundEffectsDialog.tsx`）

- 上に、いまの効果音の一覧（`useSoundEffects`。読めるまでは `Spinner`、読めなければ失敗の `Notice`）。行は `LineRow`（入れた音は `stack`。初めからの音は、薄い字＝`off`）。
  初めから入っている音（「初めからの音」）と、入れた音（「入れた音」の札）。どの行にも「聞く」／「止める」。入れた音にだけ「外す」。
- 下に「効果音を足す」: 「足す音の名前」（`TextField`。`SOUND_EFFECT_NAME_MAX` = 20 字まで）と「音のファイルを選んで足す」。
  1. 押すと、先に名前を確かめる（`soundEffectNameSchema`。1〜20 字）。合わなければ「音の名前を、20 文字までで入れてください。」で、ファイルを選ぶ画面は開かない。
  2. ファイルを選ぶと、大きさ（2 MB まで）と、開けるかを確かめてから、`useAddSoundEffect` で送る。
  3. できたら「「ごはんだよ」を足しました」。名前の欄は空に戻る。
- 入れた音が `SOUND_EFFECT_MAX_COUNT`（30 個）に届くと、名前の欄は押せなくなり、ボタンの代わりに「効果音が、もういっぱいです（30 個）。足す時は、どれかを外してください。」
- 「外す」は、確かめずに、すぐ外す（できたら「「…」を外しました」）。失敗は、その行の下に出る。
- 「保存する」は無い。足した時・外した時に、すぐ家じゅうのサウンドパネルが変わる（[サウンドパネル](sound-panel.md)）。

## 決まりと、その訳

- **管理者だけ。** 画面は、管理者でない人に「管理」を出さない。api も断る（`forbidden`）。画面で隠すだけにしない。
- **変えたものだけを送り、何も変えていなければ呼ばない。** api の `PATCH` は、変える物が 1 つも無い本文を断る（`updateDeviceRequestSchema`・`updateCameraRequestSchema`・`updateSwitchRequestSchema`・`updateHomeSettingsRequestSchema` の `refine`）。
- **確かめは、共有のスキーマで。** 長さや形を、画面で書き直さない（`approvePairingRequestSchema`・`deviceNameSchema`・`cameraNameSchema`・`switchNameSchema`・`saveRoomRequestSchema`・`soundEffectNameSchema`）。
  訳の言葉は、欄ごとに、ここで付ける。欄の `maxLength` は、スキーマと同じ数にしてある（名前は 40、効果音の名前は `SOUND_EFFECT_NAME_MAX`）。
- **ファイルは、送る前に、画面で確かめる。** 音は、大きさと「このブラウザで鳴らせるか」（`decodeSound`）。画像は、縮めて書き直す（`room-image.ts`）。
  開けない物は、サーバーに送らずに、その場で断る。
- **LLM の作った絵は、`<img>` でだけ見せ、画像に焼いてから保存する。** api が、決まった要素だけに組み直した SVG でも、ページの中に、そのまま（`innerHTML` などで）は置かない。部屋の画像は、写真と同じ形式（WebP か JPEG）だけ（api の `PUT /api/rooms/:id/image` は、SVG を受けない）。LLM の鍵は、画面には来ない（[llm](../api/modules/llm.md)）。
- **絵を頼むのは、押した時だけ。** 頼むたびに、LLM の費用がかかる。開いた時・描き直した時に、ひとりでに頼まない。
- **カメラや照明そのものは、ここでは足さない。** IP アドレスやカメラのアカウント・照明のつなぎ方は、HA の画面で入れる。ここで選ぶのは、HA にある機器だけ。
  選ぶ所は、カメラに限った言い方にしない（「Home Assistant の機器」）。置けない物も、グレーにして訳を添えて出す（どちらも、利用者が決めた）。
- **HA のトークンは、画面には来ない。** 画面が受け取るのは、`cameraSourcesResponseSchema` の物だけ: つながり（`status`）、カメラ（エンティティ・名前・使えるか・置いてあるカメラの id）、ほかの機器（id・名前・メーカーと型番）と、`switchSourcesResponseSchema` の照明・スイッチ（エンティティ・名前・種類・使えるか・置いてある物の id）（[cameras](../api/modules/cameras.md)・[switches](../api/modules/switches.md)・[homeassistant](../api/modules/homeassistant.md)）。
- **押せない時は、訳を言葉で。** 選べない機器（3 通りの訳）・削除できない部屋（端末の数）・いっぱいの効果音・置けない配置（盤の下の 1 行）。
- **立ったまま字を打たなくて済むように。** 部屋の名前の候補（`COMMON_NAMES`）・「〈部屋〉のタブレット」・「〈部屋〉のカメラ」・「〈部屋〉の照明」・HA での名前を、押すだけで入れられる。
- **聞く・試すのは、この画面だけ。** 「聞く」も「試す」も、家じゅうには鳴らさない・出さない。
- **画像を `<img src>` に、api の URL で直に書かない。** `useRoomImage`・`useHomePhoto` が、画面の中の URL（`blob:`）にして渡す（`queries.ts` に訳がある: タブレットのアプリは、端末トークンのヘッダを付けないと取れない）。 例外は、車を見るカメラの絵と見本（管理者＝利用者のセッションだけが見るので、道を直に渡す）。
  その場で見せる URL（部屋の画像の見本）は、選び直した時・閉じた時に、`URL.revokeObjectURL` で手放す。
- **同じファイルを、続けて選び直せるように、選んだ後で `event.target.value = ""` にする。**（ファイルを選ぶ所の全部）
- **知らない値で壊れない。** 新しい api が知らない物を返しても、出さないだけにする（`knownHomeWidgets`・地震の `safeParse`・天気の出どころは、一覧に無くても、選んだまま見せる）。
  選択肢に無い数は、その数を選択肢に足す（`withCurrent`）。
- **言葉を変える時は、先に e2e を見る。** 欄のラベル・ボタンの名前・知らせの文言は、e2e がそのまま見ている（`grep -rn "その文言" apps/web/e2e/*.ts`）。
- **見た目は `ui/` に、ここは並べるだけ**（[部品](ui.md) の「物と型」）。ガラスの部品（`src/liquid-glass/`）も、ここから直に import しない。まだ、そうなっていない所は「まだの事」。
- **車の見本を消す操作は、先に言う。** カメラか範囲を変えると、見本が全部消えるので、「決める」の上に、消える枚数を出す。見本を外す時は、選んでから「N 枚を削除」。

踏みやすい穴:

- 「タブレットを追加」の番号の欄の `data-autofocus` は、いまは効かない（コードを読んで分かった事。動かしては確かめていない）。
  `ui/Dialog.tsx` が `[data-autofocus]` の欄へ行くのは、ダイアログを初めに前へ出した 1 度だけ。「端末を追加」は、その時、選ぶ所（欄が無い）を出している。
  「タブレット」を選んで中身が入れ替わっても、同じ `Dialog` のままなので、もう行かない。`RoomDialog` の「部屋を追加」は、初めから欄があるので効く。
- 「端末を追加」の「もどる」と、「カメラの変更」「照明の変更」の削除の確かめは、中の部品が外れるので、入れかけの値が消える。
  `DeviceDialog`・`RoomDialog` は、値をダイアログ自身が持つので、確かめから戻っても残る。
- `RoomDialog` の「画像を外す」は、まだ保存していない画像を外す時と、保存してある画像を外す時で、意味が違う（前の方は、選ぶ前に戻るだけ）。
- `QuakeSettingsDialog` の音のファイルは、「保存する」を押さなくても、入れた時にサーバーに置かれる。「やめる」で閉じても、ファイルは残る（鳴らす音の選び方が、変わらないだけ）。
- `HomeLayoutDialog` の盤は、割合（%）で物を置く。ますの大きさを px で決め打ちしない。
- `useCameraSources`・`useSwitchSources` は 10 秒ごとに取り直す。一覧の行は、開いている間に、選べる・選べないが変わりうる。

## 試験

### 単体（`bun run test`。web は `bun test src`）

| ファイル | 確かめている事 |
| --- | --- |
| `home-layout.test.ts` | 空いた所へは、そのまま動く・端で止まる／ほかの物の上では、場所と大きさが入れ替わる／入れ替えると小さすぎる時は動かせない／大きくすると、右や下の物が縮む／隣を縮められない時は大きくできない／小さすぎ・はみ出しは端で止まる／外した物は、空いた所へ、入るだけ大きく戻る／同じ配置かは、並びの順に関わらない／場所を言葉にする |
| `room-picture.test.ts` | `framePicture`: 絵を、クリームの地（4:3）のまん中に置く／api の決めた形で始まらない SVG は使わない。`pictureUrl`: `<img>` に渡せる URL にする。`viewBoxOf`: `viewBox` を読む（読めない物は null）。`inkBounds`: 描いてある範囲を見つける（うっすらした点・何も無い絵は数えない）。`fitViewBox`: 小さく片寄せて描いた絵を、まん中に、升いっぱいにする／点のような絵は、引き伸ばしすぎない。`withViewBox`: `viewBox` を入れ替えても、中身は変わらない。canvas を使う `trimPicture` そのものは、e2e（`rooms.spec.ts`。候補の絵の `viewBox` が、元の `0 0 96 96` でない）で確かめる |
| `room-image.test.ts` | `fitWithin`: 大きい画像は、比を保って上限に合わせる／小さい画像は、引き伸ばさない／細長い画像でも、辺は 1px より小さくならない |

`room-image.ts` の、開く・描く・書き出す所は、ブラウザが要るので、単体の試験は無い。e2e（部屋の画像・写真）が確かめる。

### 画面を通した試験（`bun run e2e`。[画面を通した試験](e2e.md)）

| ダイアログ | spec | 試験 |
| --- | --- | --- |
| `AddDeviceDialog`（タブレット） | `acceptance.spec.ts` | 「管理者（…）がタブレットを登録し、削除すると、タブレットは未登録に戻る」 |
| 〃 | `devices.spec.ts` | 「違う番号を入れると理由が出て、正しい番号に直せば登録できる」「番号・名前・部屋が足りないと、欄ごとに理由が出る」「期限が切れた番号は使えず、タブレットで取り直した番号なら登録できる」 |
| `CarDialog` | `car.spec.ts` | 「管理者が、車を見るカメラを決めて見本を覚えさせると、車があるかが、管理とホームに出て、絵が変わると変わる」「見本を選んで削除できる。「見ない」に決めると、見本が消え、ホームから「家の様子」が消える」「家族とタブレットには、決めた様子だけが出る（管理の「車を見るカメラ」は出ない）」。カメラの 1 枚は、作り物の HA の `setCameraSnapshot` で決め、絵の特徴は、色の平均を出すだけの小さいモデルで取る |
| `AddDeviceDialog`（HA の機器）・`HomeAssistantForm` | `cameras.spec.ts` | 「管理者が、HA にあるカメラを選んで部屋に置くと、部屋の面にカメラが出て、「映す」で映像が出る」（足りない欄の訳・機器の一覧（カメラ・照明・スイッチ・置けない機器）・選べない訳・名前の候補・置いたカメラは、もう選べない） |
| `CameraDialog` | `cameras.spec.ts` | 「カメラの名前と HA のカメラを変え、削除する。カメラが残っている部屋は、消せない」 |
| `AddDeviceDialog`（照明）・`SwitchDialog` | `switches.spec.ts` | 「管理者が、HA の照明を選んで部屋に置き、名前と部屋を変え、削除する。照明が残っている部屋は、消せない」（欄の名前が「照明の名前」になる・名前の候補・置いた照明は、もう選べない・変える時は機器の一覧が出ない・削除しても HA の照明はそのまま） |
| `DeviceDialog` | `devices.spec.ts` | 「端末の名前を変え、別の部屋へ移す」 |
| 〃（自動で出る） | `calls.spec.ts` | 「自動で出るタブレットは、呼び出されると、ひとりでに入り、そのことが画面に出る」 |
| 〃（通話の音量） | `tablet-app.spec.ts` | 「管理者が「通話の音量」を変えると、次の通話から、その音量になる」 |
| 〃（暗くする） | `tablet-app.spec.ts` | 「管理者が、暗くするまでの時間と明るさを変えると、タブレットはすぐに従う。「暗くしない」にすると、暗くならない」 |
| 〃（押した時の音） | `home.spec.ts` | 「キオスクでは、押した時に、小さな音が鳴る（端末の設定で切れる）。クライアントでは、鳴らない」 |
| 〃（削除） | `acceptance.spec.ts`・`realtime.spec.ts`・`tablet-app.spec.ts`・`calls.spec.ts` | 端末を削除すると、タブレットが入口・登録の番号に戻る事 |
| `RoomDialog` | `rooms.spec.ts` | 「部屋を追加し、名前を変える」「同じ名前の部屋は作れず、名前を変えれば続けられる」「名前が空のままでは追加できない」「端末がある部屋は、削除できない理由が出る」「端末が無い部屋は、確かめてから削除できる」「部屋に画像を入れると…」「部屋の画像は、入れ替えたり、外したりできる…」「新しい部屋を追加する時にも、画像を一緒に入れられる」「画像として開けないファイルは、その場で断る。前の画像は変わらない」 |
| `RoomDialog`・`RoomPictureStep`（絵を作る） | `rooms.spec.ts` | 「部屋の名前から、絵の候補を作り、選んだ絵を、部屋の画像にできる」（4 枚・余白を切り詰めて見せる・モデルと考えさせる量は api の環境変数のまま・希望を書いて作り直す・選んで保存・4:3 の画像になる）「絵ができなかった時は、訳を言い、作り直せる。戻れば、何も変わらない」（絵でない返事・失敗・危ない物の混じった絵）「新しい部屋でも、名前を入れれば、絵を作れる。名前が無ければ、先に名前を尋ねる」「LLM の接続先が無い時は、「絵を作る」を出さない」。相手は、作り物の LLM の口（`fakeLlmRequests`・`setFakeLlmReply`） |
| `RoomDialog`・`DeviceDialog`（ほかの画面に届く） | `realtime.spec.ts` | 「管理者が変えたことが、家族とタブレットの画面にも、読み込み直さずに出る」 |
| `HomeLayoutDialog` | `home.spec.ts` | 「管理者は、ホームの配置を、つかんで動かせる。大きさも変えられ、家じゅうの画面が、その配置になる」（つかんで入れ替える・つまみで広げる・キーボード・外して置き直す・保存するまで変わらない・初めの配置に戻す） |
| `HomeLayoutDialog`・`LayoutProposalStep`（配置の案） | `home.spec.ts` | 「管理者は、LLM に、ホームの配置の案を作らせ、選んだ案を盤に置いて保存できる。希望も伝えられる」（開いただけでは頼まない・案 3 つ・読み上げの説明・鍵とモデルは api・希望を書いて作り直す・選ぶと盤に置かれ、保存するまでタブレットは変わらない・保存すると、タブレットのホームが、その案の並びになる）「配置の案ができなかった時は、訳を言い、作り直せる。戻れば、盤は元のまま」（失敗・決まりに合わない配置）「LLM の接続先が無い時は、「配置の案を作る」を出さない」。相手は、作り物の LLM の口（`setFakeLlmReply("layouts")`・`"bad-layouts"`・`"error"`） |
| `HomeSettingsDialog` | `home.spec.ts` | 「管理者が、Home Assistant の天気とニュースのフィードを選ぶと、タブレットのホームに、天気予報とニュースが出る」（選べる天気とフィードは、作り物の HA の一覧。使えない天気には「（いまは使えません）」。見出しは、作り物の HA の feedreader から届ける）。写真は `shoot.ts` の `dialog-home-settings`・`dialog-home-settings-no-weather`・`dialog-home-settings-no-feeds`・`dialog-home-settings-missing`・`dialog-home-settings-unreachable` |
| `HomePhotosDialog` | `home.spec.ts` | 「管理者が写真を入れると、家じゅうのホームの写真立てに出る。削除すると、消える」（まとめて入れる・開けない写真・替える間隔・選んで削除） |
| `QuakeSettingsDialog` | `home.spec.ts` | 「緊急地震速報を受けると、タブレットの画面が赤くなって、音が鳴る。…」（設定を画面から入れる）・「管理者は、緊急地震速報の音を、聞き比べて選べる。自分で入れた音があれば、その音が鳴る」（聞く・試す・ファイルを入れる・外す） |
| `SoundsDialog` | `sounds.spec.ts` | 「管理者が呼び出し音を入れると、呼び出されたタブレットで、その音が繰り返し鳴る。初めの音に戻すと、元の音が鳴る」「入れた音は、読み込み直しても残る。「聞く」で、その場で確かめられる」「音として開けないファイル・大きすぎるファイルは、その場で断る。音は変わらない」 |
| `SoundEffectsDialog` | `sound-panel.spec.ts` | 「管理者が入れた効果音を、タブレットから、ほかの部屋で鳴らせる。外すと、並びから消える」 |
| 管理者でない人には出ない | `access.spec.ts`・`sounds.spec.ts`・`sound-panel.spec.ts`・`home.spec.ts` | 「家族（管理者でない人）は、一覧を見られるが、変える操作は出ない」「家族の利用者には、「音を変える」は出ない」「家族の利用者には、効果音を入れる所は出ない」「家族の利用者には、ホームの設定は出ない。api も断る」 |

e2e の道具（`apps/web/e2e/support.ts`）: `openManage`・`openAddDevice(page, "タブレット" | "Home Assistant の機器")`・`submitAddDevice`・`closeDialog`。ホームの 4 つは `home.spec.ts` の `openHomeDialog`。

### 見た目（`apps/web/e2e/design-preview/shoot.ts` の場面）

| ダイアログ | 場面 |
| --- | --- |
| `RoomDialog` | `dialog-add-room`・`dialog-add-room-taken`・`dialog-edit-room`・`dialog-edit-room-in-use`・`dialog-delete-room`・`toast-room-added`・`dialog-edit-room-llm`（「絵を作る」が出ている） |
| `RoomPictureStep` | `dialog-room-pictures`（候補の格子）・`dialog-room-pictures-waiting`（作っている途中）・`dialog-room-pictures-failed`（できなかった時）・`dialog-room-pictures-chosen`（選んで戻った所） |
| `AddDeviceDialog` | `dialog-add-device`（選ぶ所）・`dialog-add-tablet`・`dialog-add-device-wrong-code`・`dialog-add-device-invalid`・`dialog-add-ha`（カメラ・照明・スイッチ・置けない機器の一覧）・`dialog-add-ha-light`（照明を選んだ所。「照明の名前」と候補）・`dialog-add-ha-invalid`（何も選ばずに「登録する」） |
| `DeviceDialog` | `dialog-edit-device`・`dialog-delete-device` |
| `QuakeSettingsDialog` | `dialog-edit-quake` |
| `CameraDialog` | `dialog-edit-camera` |
| `SwitchDialog` | `dialog-edit-switch`・`dialog-delete-switch`。管理の行は `manage-switches` |
| `CarDialog` | `dialog-car`（見本があり、見張っている）・`dialog-car-new`（カメラを選んだ所。見本は、まだ）・`dialog-car-changed`（カメラを変えた所。「決める」と、見本が消える知らせ）。管理の行は `manage-car` |
| `HomeLayoutDialog` | `dialog-home-layout`・`dialog-home-layout-llm`（「配置の案を作る」が出ている）・`dialog-home-layout-proposals-chosen`（案を選んで、盤に戻った所） |
| `LayoutProposalStep` | `dialog-home-layout-proposals`（案の並び）・`dialog-home-layout-proposals-waiting`（作っている途中）・`dialog-home-layout-proposals-failed`（できなかった時） |
| `HomePhotosDialog` | `dialog-home-photos`・`dialog-home-photos-selecting`（「選んで削除」で 1 枚を選んだ所） |
| `SoundsDialog` | `dialog-sounds` |
| `SoundEffectsDialog` | `dialog-sound-effects` |
| `HomeSettingsDialog` | 場面が無い |

本物の api での写真（`apps/web/e2e/shots.spec.ts`。`e2e/real-shots/` に置く）には、ホームの 4 つ（`home-layout-dialog`・`home-settings-dialog`・`quake-settings-dialog`・`home-photos-dialog`。広い画面・明るい時）と、HA の機器を選ぶ所がある。

## つながり

- [クライアント](client.md) … 「管理」の面（`client/Manage.tsx`）と、ダイアログを開く `client/ClientApp.tsx`。
- [両方が使う面](screens.md) … ホームの面（`HomeBoard`・`home/widgets.tsx` の `WIDGETS`）。
- [キオスク](kiosk.md) … 登録の、タブレットの側（`kiosk/Pair.tsx`）。
- [キオスク](kiosk.md) … 端末ごとの設定（暗くする・押した時の音・通話の音量）を読んで従う側。
- [部品](ui.md) … `Dialog`・`DialogLead`・`DialogActions`・`DialogBar`・`DialogNote`・`DialogRow`・`Field.tsx`・`FieldGroup`・`ChoiceRow`・`ChoiceList`・`CheckChips`・`LineList`・`Board.tsx`（盤・案の見本 `BoardChoices`）・`PictureChoices.tsx`・`PhotoGrid.tsx`・`RegionPicker.tsx`・`RoomPreview.tsx`・`Button`・`Notice`・`Toast`・`Picture`・`Plate`（`RoomName`）・`motion.tsx`（`Stagger`・`Glide`）。
- [llm](../api/modules/llm.md) … 絵の候補と配置の案を作る api（`GET /api/llm`・`POST /api/llm/room-pictures`・`POST /api/llm/home-layouts`）と、返す SVG の形。
- [web の全体](README.md) … `queries.ts`（フックと鍵）・`api.ts`（`ApiError`）・`messages.ts`（失敗の言葉）。
- [通話](calls.md) … `calls/sounds.ts`（音を開く・試しに鳴らす）。
- [地震の知らせ](alerts.md) … 試しに出す知らせ（`useAlertPreview`）と、本物の出方。
- [サウンドパネル](sound-panel.md) … 足した効果音を鳴らす所。
- [カメラの映像](cameras.md) … 置いたカメラを映す所。
- [合図の受け取り](realtime.md) … 変えた事が、ほかの画面に届く道。
- [shared](../packages/shared.md) … スキーマと上限の数（`rooms.ts`・`devices.ts`・`pairing.ts`・`cameras.ts`・`switches.ts`・`car.ts`・`home.ts`・`sounds.ts`）。
- api: [rooms](../api/modules/rooms.md)・[devices](../api/modules/devices.md)・[cameras](../api/modules/cameras.md)・[switches](../api/modules/switches.md)・[car](../api/modules/car.md)（決め方・道・見本の上限）・[vision](../api/modules/vision.md)・[homeassistant](../api/modules/homeassistant.md)・[home](../api/modules/home.md)・[sounds](../api/modules/sounds.md)。
- [画面を通した試験](e2e.md) … spec と、写真を撮る道具。
- 型の表: [部品](ui.md) の「物と型」（スキル `comu-screen` の `patterns.md` は、2026-12-13 に廃止して、そこへ移した）。

## まだの事

- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。作る順は 4 つ。[開発計画の「9. 決まったこと・決めてほしいこと」](../plan.md#9-決まったこと決めてほしいこと)）。
  - 1 つ目は済んだ（2026-12-01）: このディレクトリを、`apps/web/src/` の直下から `apps/web/src/client/manage/` へ移した（管理は、クライアントの側の物）。中身と見た目は、変えていない。このページのファイル名（`manage.md`）は、そのまま。
  - 2 つ目は済んだ（2026-12-01〜02）: それぞれの側から、相手の側のための枝分かれを消した。`QuakeSettingsDialog.tsx` の「試す」は、`alerts/AlertProvider.tsx` が、キオスクの本物の知らせと一緒に受け持つので、`alerts/` は、両方の側の物として、いまの所に置いたまま（2026-12-02。作った側が決めた）。
  - 3 つ目（一部）: 側ごとに、その大きさに合わせて作り直す（クライアントは、スマホから）。ここのダイアログは、2026-12-02 に、クライアントの形にそろえ、2026-12-13 に、Liquid Glass の形（スマホでは、下に寄せた板）へ移した（上の「共通の形」）。
  - 4 つ目（一部）: クライアントの「設定」。面はでき、管理は、その中にある（`client/Settings.tsx`・`client/Manage.tsx`。[クライアント](client.md)）。細かい設定と、キオスクの画面の編集（ホームの配置・写真・天気とニュース・地震・音・端末ごとの設定）は、まだ、管理の行から、ここのダイアログで開く。
- **見た目の class が残る所。** `client/manage/` の中は、どのファイルも、`className` が 9 つ以下（2026-12-13。多い順に、`HomeLayoutDialog.tsx` 9・`RoomDialog.tsx` 7・`HomeAssistantForm.tsx` 7。盤と写真の形は、`ui/Board.tsx`・`ui/PhotoGrid.tsx` にある）。数える道具だった、スキルの `visual-classes.sh` は、スキルと一緒に消えた。
- **`Button` の中の絵の大きさ。** いまは、`Button` が、どの `size` でも、中の絵の大きさを決める（2026-12-13）。ここに、`className="size-5 shrink-0"` のように、大きさを書いた絵が、まだ残る（要らなくなった物。`DialogNote` の `icon` など、ボタンの外の絵は、要る）。
- **車を見るカメラの、本物のカメラでの当たり具合は、実機で確かめる**（e2e は、色の平均を出すだけの小さいモデルと、作り物の絵）。見る範囲は、キーボードでは描けない（「全体を見る」だけ）。
- **写真の無い様子。** `shoot.ts` に、天気とニュースのダイアログ（`HomeSettingsDialog`）の場面が無い。
- **効かない `data-autofocus`。** `AddDeviceDialog.tsx` の番号の欄（上の「踏みやすい穴」）。
- **古い注釈。** `home-layout.ts` の `moveWidget` の注釈は、置けない時として「3 つ以上に重なる」も挙げているが、コードは、いくつに重なっても、いちばん広く重なる 1 つと入れ替える（元がよい配置なら、`null` を返すのは、入れ替えた先が小さすぎる時だけ）。
