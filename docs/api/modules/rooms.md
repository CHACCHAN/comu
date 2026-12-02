# rooms（`apps/api/src/modules/rooms/`）

> 部屋。端末（タブレット）とカメラを置く所。一覧と、管理者による追加・改名・削除、部屋のカードに出す画像（1 部屋に 1 枚）。
> 表は `rooms` と `room_images`。いちばん小さいモジュールで、ほかのモジュールを書く時の手本になる。

## 役目

- 部屋の一覧を返す（利用者にも、端末にも）。
- 管理者が、部屋を作る・名前を変える・消す。
- 管理者が、部屋の画像（写真や絵）を入れる・入れ替える・外す。画像を返す。
- ほかのモジュールへ、部屋の一覧を出す（`listRooms`。渡すのは `src/app.ts`）。

受け持たない事:

- 部屋の中の物（端末は [devices](devices.md)、カメラは [cameras](cameras.md)）。`rooms` は、それらの表を読まない。「端末かカメラが残っているか」は、外部キーが断った時のエラーで知る。
- 部屋の「いまの様子」（誰がつながっているか・通話中か）。それは、画面が [realtime](realtime.md) と [calls](calls.md) から組み立てる。
- 画像を縮める事。画面が、送る前に縮める（api は、形式と大きさだけを確かめる）。
- 画像が無い時の絵。画面が、部屋の名前から選ぶ（api は `imageVersion: null` を返すだけ）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`listRooms`・`roomRoutes` |
| `routes.ts` | 全部（ルート・`listRooms`・行を返事の形に直す `toRoom`・画像の版 `imageVersion`） |
| `routes.test.ts` | 試験 |

## 外との約束

### `index.ts` が出す物

| 名前 | 何か | 使う所 |
| --- | --- | --- |
| `roomRoutes` | `/api/rooms` に載せる Hono | `src/app.ts` |
| `listRooms()` | 全部の部屋（`Room[]`。名前の順） | `src/app.ts` が、`calls` の ports（`listDevices` の中で、部屋の名前を付ける）と、`sounds` の ports（`roomDeviceIds` の中で、部屋があるかを見る）の中身に使う |

### HTTP の道

| 道 | 誰が呼べるか | 受ける物 | 返す物 |
| --- | --- | --- | --- |
| `GET /api/rooms` | `requirePrincipal`（利用者も端末も） | — | 200 `roomListResponseSchema`（`{ rooms }`。名前の順） |
| `POST /api/rooms` | `requireAdmin` | `saveRoomRequestSchema`（`{ name }`。前後の空白を落として 1〜40 文字） | 201 `roomResponseSchema`（`{ room }`） |
| `PATCH /api/rooms/:id` | `requireAdmin` | `saveRoomRequestSchema` | 200 `roomResponseSchema` |
| `DELETE /api/rooms/:id` | `requireAdmin` | — | 204 |
| `GET /api/rooms/:id/image` | `requirePrincipal` | 問い `v`（無くてよい。一覧の `imageVersion`） | 200 画像そのもの（`Content-Type` は、置いた時に見分けた形式） |
| `PUT /api/rooms/:id/image` | `requireAdmin` | 本文は、画像そのもの（PNG・JPEG・WebP。`ROOM_IMAGE_MAX_BYTES`＝2 MB まで） | 200 `roomResponseSchema`（新しい `imageVersion` が入る） |
| `DELETE /api/rooms/:id/image` | `requireAdmin` | — | 204（画像が、もう無くても 204） |

部屋 1 つの形（`roomSchema`）: `id`・`name`・`imageVersion`（画像の版。画像が無ければ `null`）・`createdAt`。

失敗の `code`:

| status と `code` | いつ |
| --- | --- |
| 400 `invalid_request` | 名前が空・空白だけ・41 文字より長い・無い・文字列でない。`:id` が UUID でない |
| 401 `unauthenticated` | 送り主が無い |
| 403 `forbidden` | 変える操作を、管理者でない利用者か端末が呼んだ |
| 404 `room_not_found` | その部屋は無い（変える・消す・画像を入れる・画像を外す） |
| 404 `room_image_not_found` | その部屋に、画像は無い（`GET …/image`。部屋が無い時も、これ） |
| 409 `room_name_taken` | 同じ名前の部屋が、もうある（作る・変える）。いまと同じ名前に変えるのは、通る |
| 409 `room_in_use` | 端末かカメラが残っている部屋を、消そうとした |
| 413 `file_too_large` | 画像が `ROOM_IMAGE_MAX_BYTES` を越える（ちょうどは通る） |
| 415 `unsupported_image` | 本文が、PNG・JPEG・WebP ではない（SVG・HTML・空 など） |

### イベント

| 向き | 名前 | いつ |
| --- | --- | --- |
| 出す | `rooms.changed` | 作った・名前を変えた・消した・画像を入れた・画像を外した（本当に外れた時だけ）。失敗した時・変わらなかった時は出さない |
| 聞く | （無い） | |

`realtime` が、全部の画面へ `{ type: "changed", topic: "rooms" }` を送り、画面が `GET /api/rooms` を取り直す。

### ports

無い。

### 持っているデータ

| 物 | 何か |
| --- | --- |
| 表 `rooms`（モデル `Room`） | `name`（一意） |
| 表 `room_images`（モデル `RoomImage`） | `roomId`（主キー。`rooms` への外部キー・Cascade）・`contentType`・`bytes`・`updatedAt` |

Redis は使わない。→ [データ](../data.md)

## 動き

### 作る・変える・消す

どれも、**先に調べずに書き**、DB の制約が断った時のコード（`prismaErrorCode`）で、訳を決める。

| 操作 | DB の答え | 返事 |
| --- | --- | --- |
| 作る（`db.room.create`） | `P2002`（`name` の一意の違反） | 409 `room_name_taken` |
| 変える（`db.room.update`） | `P2025`（行が無い） | 404 `room_not_found` |
| | `P2002` | 409 `room_name_taken` |
| 消す（`db.room.delete`） | `P2025` | 404 `room_not_found` |
| | `P2003`（`devices.roomId`・`cameras.roomId` の外部キー。`onDelete: Restrict`） | 409 `room_in_use` |

通ったら `rooms.changed` を出してから、返事を返す。部屋を消すと、その部屋の画像（`room_images`）は、DB が一緒に消す（Cascade）。

### 画像を入れる（`PUT /api/rooms/:id/image`）

1. `requireAdmin` → `:id` の確かめ → `uploadLimit(ROOM_IMAGE_MAX_BYTES)`。この順なので、管理者でない人の本文は、読まない。
2. 本文をバイトで読み、`imageTypeOf` で形式を決める。PNG・JPEG・WebP でなければ 415（前の画像は残る）。
3. 部屋を読む。無ければ 404。
4. `room_images` を upsert（前の画像があれば、入れ替える）。確かめた後、入れる前に部屋が消された時は、外部キーが断る（`P2003`）ので 404。
5. `rooms.changed` を出し、新しい `imageVersion` の入った部屋を返す。

### 画像を取る（`GET /api/rooms/:id/image?v=<版>`）

1. `room_images` を `roomId` で読む。無ければ 404 `room_image_not_found`。
2. `fileResponse` で返す。`v` が、いまの版（`updatedAt` を 36 進にした文字列）と**同じ**なら `Cache-Control: private, max-age=31536000, immutable`、違う・無いなら `private, no-cache`。

画面は、一覧の `imageVersion` を `v` に付けて取る。入れ替えると版が変わるので、URL が変わり、古い絵は出ない。

### 一覧（`GET /api/rooms`・`listRooms`）

`rooms` を名前の順に読む。画像は、**中身（`bytes`）を読まず**、`updatedAt` だけを読んで、版にする（`withImageVersion`）。

## 決まりと、その訳

- **「名前が重なる」「端末が残っている」は、先に調べない。** DB の制約に断らせて、コードで知る。調べてから書くと、その間にほかの人が変える隙ができる。`rooms` は、端末やカメラの表を読まずに済む（持ち主でない表を読まない、という決まりも守れる）。
- **`Room` の `devices`・`cameras` の関連は、外部キーのためだけ。** `include` で辿らない。
- **端末かカメラが残っている部屋は、消せない（`Restrict`）。** 部屋を消しても、端末やカメラは、ひとりでには消えない。先に、別の部屋へ移すか、消す。
- **部屋の名前は、一意（`rooms.name` の一意の制約）。** 前後の空白は落としてから比べる（`roomNameSchema` の `trim`）。
- **画像の形式は、送り主の言う `Content-Type` を信じず、中身の先頭で決める。** SVG や HTML を、画像として置かせない（SVG は、中にスクリプトを書ける）。
- **画像は DB に置く。** 1 部屋に 1 枚・2 MB まで。置き場所を増やさない。
- **一覧で `bytes` を読まない。** 部屋が増えるたびに、何 MB も読むことになる。
- **画像の返事は `private`。** 送り主が要る物なので、途中の入れ物に覚えさせない。版の合った取り方だけ、ブラウザに長く覚えさせる。
- **画像を外すのは、もう無くても失敗にしない（204）。** ただし、`rooms.changed` を出すのは、本当に外れた時だけ。
- **変えたら `rooms.changed`。** 出さないと、ほかの画面（レールの部屋の並び・部屋の面）が、古いままになる。

踏みやすい穴:

- `listRooms` は**名前の順**、`listDevices` は**作った順**。並びを当てにする時は、気をつける。
- `GET /api/rooms/:id/image` は、部屋が無い時も `room_image_not_found`（部屋があるかは、見ていない）。
- `PATCH` で変えられるのは、名前だけ。画像は、別の道（`PUT`・`DELETE …/image`）。

## 試験

`apps/api` の中で `bun test src/modules/rooms`。`appAs` で送り主を決め打ちにして、`roomRoutes` だけを載せる。DB は本物。

`routes.test.ts` が確かめる事:

| まとまり | 確かめる事 |
| --- | --- |
| 一覧 | 名前の順で、利用者にも端末にも見える。部屋が無ければ空。送り主が無ければ 401 |
| 作る・変える・消す | 管理者はできる。管理者でない利用者と端末は 403、送り主なしは 401（何も変わらない） |
| 名前 | 前後の空白を落とす。40 文字まで通る。空・空白だけ・41 文字・無い・文字列でないなら 400。同じ名前は 409 `room_name_taken`（いまと同じ名前に変えるのは、通る） |
| 無い物 | 無い部屋を変える・消すのは 404。id が UUID でなければ 400 |
| 部屋に残っている物 | 端末が残っている部屋は消せない（409 `room_in_use`。部屋は残る） |
| 知らせ | 作る・変える・消すたびに `rooms.changed`。変わらなかった時は知らせない |
| 画像 | 新しい部屋に画像は無い（`imageVersion` は `null`・取りに行くと 404）。入れると、一覧に版が出て、利用者にも端末にも取れる。形式は中身の先頭で見分ける。画像でない物は 415（前の画像は残る）。上限ちょうどは通り、1 バイトでも越えると 413。入れ替えると版が変わり、版の合った取り方だけ、長く覚えさせる。外せる（もう無くても失敗にしない）。入れられるのは管理者だけ（本文は読まない）。無い部屋は 404。部屋を消すと、画像も消える。入れる・外すたびに `rooms.changed` |

試験の画像は、先頭のバイトだけが本物の、作り物（api は、絵としては開かない）。

カメラが残っている部屋を消せない事は、`modules/cameras/routes.test.ts`（「カメラが残っている部屋は、消せない（外部キー）」）が確かめている。`rooms` の試験は、端末で確かめている。

## つながり

- 組み立て・`listRooms` の渡し先: [api の全体](../README.md)
- `validate`・`requireAdmin`・`uploadLimit`・`imageTypeOf`・`fileResponse`・`prismaErrorCode`: [土台](../platform.md)
- `rooms`・`room_images` と、外部キー: [データ](../data.md)
- 部屋に置く物: [devices](devices.md)・[cameras](cameras.md)
- `rooms.changed` を画面へ運ぶ: [realtime](realtime.md)
- 形の約束（`roomSchema`・`saveRoomRequestSchema`・`ROOM_IMAGE_MAX_BYTES`・`ROOM_IMAGE_TYPES`）: [shared](../../packages/shared.md)
- 画面の側: 部屋の面とレールは [両方が使う面](../../web/screens.md)、部屋を作る・画像を入れるダイアログは [管理の操作](../../web/manage.md)
- 設計と訳: [開発計画](../../plan.md) の 2 章（モジュールの決まり）

## まだの事

- 部屋の並びは、名前の順だけ（好きな順に並べ替える道は無い）。
- 画面を、キオスクとクライアントに分けている途中（2026-12-01 に決まり、同じ日に、画面のファイルを分けた）。api は、変えていない。この先、部屋の api が変わるかは、まだ決まっていない。→ [開発計画](../../plan.md) の 9 章
