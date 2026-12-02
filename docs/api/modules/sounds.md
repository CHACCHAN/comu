# sounds（`apps/api/src/modules/sounds/`）

> 音。2 つの物を持つ: **家の音**（呼び出し音などを、管理者がファイルを入れて差し替える）と、**サウンドパネルの効果音**（部屋のタブレットで、ピンポンなどを鳴らす）。
> 表は `sounds` と `sound_effects`。音を**鳴らす**のは画面で、api は、ファイルを預かり、「鳴らして」の合図を取り次ぐ。

## 役目

- **家の音**（`/api/sounds`）: 決まった「所」（`SOUND_SLOTS`: `ring`・`ringback`・`auto-answer`・`broadcast`・`end`・`alarm`）ごとに、管理者が入れた音を預かる。入れていない所は、画面が、初めから入っている音を鳴らす。
- **効果音**（`/api/sounds/effects`）: 初めから入っている 4 つ（`pinpon`・`chime`・`fanfare`・`boo`）と、管理者が入れた物（30 個まで）の一覧を返す。入れた物のファイルを預かる。
- **鳴らす**（`POST /api/sounds/effects/:id/play`）: 部屋の（か、選んだ 1 台の）、いまつながっているタブレットへ、「この効果音を鳴らして」の合図（`soundEffect`）を送る。

受け持たない事:

- 音を鳴らす事そのもの（画面の仕事。初めから入っている音は、画面がその場で作る。ファイルも持たない）。
- 「本当に鳴らせるファイルか」を確かめる事（先頭のバイトで形式を見るだけ。画面が、送る前に開いて確かめる）。
- 端末・部屋・在席を知る事。`ports.ts` に書いて、`src/app.ts` から渡してもらう。
- 通話の音量（`devices.callVolume`。[devices](devices.md)）と、押した時の音を鳴らすか（`devices.tapSound`）。
- 緊急地震速報で、どの音を選ぶか（`home_board.quakeAlarmSound`。[home](home.md)）。ここが預かるのは、「自分で入れた音」を選んだ時に鳴る `alarm` のファイルだけ。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createSoundEffects`・型 `SoundPorts`・`soundRoutes` |
| `routes.ts` | 家の音（`soundRoutes`）。読み書きするのは `sounds` の表だけ |
| `effects.ts` | 効果音（`createSoundEffects(ports)`）。一覧・入れる・外す・鳴らす。読み書きするのは `sound_effects` の表だけ |
| `ports.ts` | 効果音を鳴らす時に、ほかのモジュールに頼む事の型（`SoundPorts`） |
| `routes.test.ts`・`effects.test.ts` | 試験 |

## 外との約束

### `index.ts` が出す物

| 名前 | 何か | 使う所 |
| --- | --- | --- |
| `soundRoutes` | `/api/sounds` に載せる Hono（家の音） | `src/app.ts` |
| `createSoundEffects(ports)` | `/api/sounds/effects` に載せる Hono を作る（効果音） | `src/app.ts`（**`/sounds` より先に載せる**） |
| `SoundPorts`（型） | `createSoundEffects` に渡す物の形 | `src/app.ts`・試験 |

### HTTP の道 — 家の音

| 道 | 誰が呼べるか | 受ける物 | 返す物 |
| --- | --- | --- | --- |
| `GET /api/sounds` | `requirePrincipal`（利用者も端末も） | — | 200 `soundListResponseSchema`（`{ sounds: [{ slot, version }] }`。**管理者が音を入れた所だけ**が並ぶ） |
| `GET /api/sounds/:slot/file` | `requirePrincipal` | 問い `v`（無くてよい。一覧の `version`） | 200 音そのもの |
| `PUT /api/sounds/:slot` | `requireAdmin` | 本文は、音そのもの（MP3・WAV・Ogg・M4A。`SOUND_MAX_BYTES`＝2 MB まで） | 200 `soundResponseSchema`（`{ sound: { slot, version } }`） |
| `DELETE /api/sounds/:slot` | `requireAdmin` | — | 204（初めからの音に戻る。もう無くても 204） |

`:slot` は `soundSlotSchema`（`SOUND_SLOTS` のどれか）。

| 所（`slot`） | いつ鳴る音か |
| --- | --- |
| `ring` | 呼び出し音（呼ばれている側で、出るまで繰り返す） |
| `ringback` | 呼び出し中の音（かけた側で、相手が出るまで繰り返す） |
| `auto-answer` | 呼び出しに、ひとりでに出た（自動応答） |
| `broadcast` | 放送が始まる |
| `end` | 通話・放送が終わった |
| `alarm` | 緊急地震速報（管理者が「自分で入れた音」を選んでいる時に鳴る） |

失敗の `code`（家の音）:

| status と `code` | いつ |
| --- | --- |
| 400 `invalid_request` | `:slot` が、無い所の名前 |
| 401 `unauthenticated`・403 `forbidden` | 送り主が無い・変える操作を、管理者でない人か端末が呼んだ |
| 404 `sound_not_found` | その所に、入れた音は無い（`GET …/file`。画面は、初めからの音を鳴らす） |
| 413 `file_too_large` | `SOUND_MAX_BYTES` を越える（ちょうどは通る） |
| 415 `unsupported_sound` | 本文が、MP3・WAV・Ogg・M4A ではない（前の音は残る） |

### HTTP の道 — 効果音

| 道 | 誰が呼べるか | 受ける物 | 返す物 |
| --- | --- | --- | --- |
| `GET /api/sounds/effects` | `requirePrincipal` | — | 200 `soundEffectListResponseSchema`（`{ effects }`。初めから入っている物が先、入れた物は入れた順） |
| `GET /api/sounds/effects/:id/file` | `requirePrincipal` | `:id` は UUID（入れた物だけ）。問い `v` | 200 音そのもの |
| `POST /api/sounds/effects?name=<名前>` | `requireAdmin` | 問い `addSoundEffectQuerySchema`（`name`。前後の空白を落として 1〜20 文字）。本文は、音そのもの（2 MB まで） | 201 `soundEffectResponseSchema`（`{ effect }`） |
| `DELETE /api/sounds/effects/:id` | `requireAdmin` | `:id` は UUID | 204（もう無くても 204） |
| `POST /api/sounds/effects/:id/play` | `requirePrincipal`（利用者も端末も） | `:id` は `soundEffectIdSchema`（初めからの物の id か、UUID）。本文は `playSoundEffectRequestSchema`（`{ roomId }` か `{ deviceId }`） | 200 `playSoundEffectResponseSchema`（`{ played }`＝鳴らしたタブレットの数。1 以上） |

効果音 1 つの形（`soundEffectSchema`）:

- `{ kind: "built-in", id, name }` — 初めから入っている物。`id` は `pinpon`・`chime`・`fanfare`・`boo`、`name` は `BUILT_IN_SOUND_EFFECT_NAMES`（ピンポン・チャイム・ファンファーレ・ブッブー）。
- `{ kind: "file", id, name, version }` — 管理者が入れた物。`id` は UUID。

失敗の `code`（効果音）:

| status と `code` | いつ |
| --- | --- |
| 400 `invalid_request` | 名前が無い・空・20 文字より長い。`:id` の形が違う（`…/file` と `DELETE` に、初めからの物の id を渡した時も、これ＝初めからの物は、取れない・外せない）。`play` の本文が、`roomId` も `deviceId` も持たない |
| 401・403 | 送り主が無い・入れる／外すを、管理者でない人か端末が呼んだ |
| 404 `sound_effect_not_found` | その効果音は無い（`…/file`・`play`） |
| 404 `room_not_found` | `play` の宛先の部屋が無い |
| 404 `device_not_found` | `play` の宛先の端末が無い |
| 409 `too_many_sound_effects` | 入れた効果音が、もう `SOUND_EFFECT_MAX_COUNT`（30）ある |
| 409 `nobody_reachable` | 鳴らせるタブレットが、つながっていない（宛先が、鳴らした端末自身だけの時も、これ） |
| 413 `file_too_large`・415 `unsupported_sound` | 家の音と同じ |

### 合図（WebSocket）

`play` が通ると、宛先のタブレットにだけ、次の合図が届く（運ぶのは `realtime`。形は `packages/shared/src/realtime.ts`）。

```json
{ "type": "soundEffect", "effect": { "kind": "built-in", "id": "pinpon", "name": "ピンポン" }, "from": { "kind": "user", "name": "…" } }
```

`from`（`soundEffectSenderSchema`）は、鳴らした人・端末の `kind`（`user` か `device`）と名前。鳴ったタブレットが、「誰から」を出すのに使う。

### イベント

| 向き | 名前 | いつ |
| --- | --- | --- |
| 出す | `sounds.changed` | 家の音を、入れた・入れ替えた・戻した（本当に消えた時だけ）。効果音を、入れた・外した（本当に消えた時だけ） |
| 聞く | （無い） | |

`realtime` が、全部の画面へ `{ type: "changed", topic: "sounds" }` を送る。家の音も効果音も、**同じ `sounds.changed`**（画面は、両方の一覧を取り直す）。

### ports（`ports.ts` の `SoundPorts`）

| 名前 | 頼む事 | `src/app.ts` が渡す中身 |
| --- | --- | --- |
| `roomDeviceIds(roomId)` | その部屋の端末の id。部屋が無ければ `null` | `rooms` の `listRooms()` で部屋があるかを見て、`devices` の `listDevices()` を `roomId` で絞る |
| `deviceExists(deviceId)` | その端末があるか | `devices` の `listDevices()` |
| `onlineDeviceIds()` | いまつながっている端末の id | `realtime` の `listOnlineDeviceIds` |
| `notify(audience, message)` | 選んだ端末の画面へ、合図を送る（つながっていない端末には、届かないだけ） | `realtime` の `sendRealtime` |

家の音（`soundRoutes`）は、ports を使わない。

### 持っているデータ

| 物 | 何か |
| --- | --- |
| 表 `sounds`（モデル `Sound`） | `slot`（主キー）・`contentType`・`bytes`・`updatedAt` |
| 表 `sound_effects`（モデル `SoundEffect`） | `id`・`name`・`contentType`・`bytes`・`createdAt`・`updatedAt` |

Redis は使わない。→ [データ](../data.md)

## 動き

### 家の音を差し替える

1. 管理者の画面が `PUT /api/sounds/:slot` に、音のファイルそのものを送る。
2. `requireAdmin` → `:slot` の確かめ → `uploadLimit(SOUND_MAX_BYTES)`。
3. `audioTypeOf` で形式を決める（先頭のバイト）。決まらなければ 415。
4. `sounds` を upsert（前の音があれば、入れ替える）。
5. `sounds.changed` を出し、`{ slot, version }` を返す。`version` は、`updatedAt` を 36 進にした文字列。
6. 全部の画面が、`GET /api/sounds` を取り直す。次にその音を鳴らす時、`GET /api/sounds/:slot/file?v=<版>` で取る（版が合っていれば、ブラウザが長く覚える）。

`GET /api/sounds` は、`sounds` の行のうち、**いまの `SOUND_SLOTS` にある所だけ**を返す。前の版で使っていた所の行が残っていても、出さない。

### 効果音を鳴らす（サウンドパネル）

```mermaid
sequenceDiagram
  participant S as 鳴らす側の画面（人かタブレット）
  participant A as api（sounds）
  participant P as ports（app.ts が渡した中身）
  participant R as realtime
  participant T as 宛先のタブレット
  S->>A: POST /api/sounds/effects/:id/play { roomId } か { deviceId }
  Note over A: 効果音を探す（初めからの物は id、入れた物は DB）
  A->>P: roomDeviceIds(roomId) か deviceExists(deviceId)
  A->>P: onlineDeviceIds()
  Note over A: 宛先 ＝ その部屋の端末（か、その 1 台）のうち、<br>つながっていて、鳴らした端末自身でない物
  A->>P: notify({ deviceIds, userIds: [] }, { type: "soundEffect", effect, from })
  P->>R: sendRealtime
  R-->>T: { type: "soundEffect", effect, from }
  A-->>S: 200 { played: 台数 }
  Note over T: 効果音を鳴らし、誰からかを出す
```

順に:

1. 効果音を探す（`findEffect`）。初めから入っている物は、id で決まる（DB は読まない）。入れた物は `sound_effects` から（中身は読まず、名前と版だけ）。無ければ 404 `sound_effect_not_found`。
2. 宛先の端末を集める。`{ roomId }` なら `ports.roomDeviceIds`（部屋が無ければ 404 `room_not_found`）、`{ deviceId }` なら `ports.deviceExists`（無ければ 404 `device_not_found`）。同時に `ports.onlineDeviceIds` も読む。
3. 宛先から、**つながっていない端末**と、**鳴らした端末自身**（送り主が端末の時）を外す。
4. 1 台も残らなければ 409 `nobody_reachable`（何も送らない）。
5. `ports.notify` で、残った端末にだけ `soundEffect` を送る。`from` は、送り主の `kind` と `name`。
6. `{ played: 台数 }` を返す。

音のファイルそのものは、合図には入らない。タブレットは、`effect.kind` が `file` なら `GET /api/sounds/effects/:id/file?v=<版>` で取り、`built-in` なら、その場で作る。

### 効果音を入れる（`POST /api/sounds/effects?name=…`）

1. `requireAdmin` → 問い `name` の確かめ → `uploadLimit`。
2. `audioTypeOf` で形式を決める。決まらなければ 415。
3. `sound_effects` の数を数える。30 以上なら 409 `too_many_sound_effects`。
4. 行を作り、`sounds.changed` を出し、`{ effect }` を返す（201）。

名前を、本文ではなく**問い**で渡すのは、本文が、音のファイルそのものだから。

## 決まりと、その訳

- **`/api/sounds/effects` は、`/api/sounds` より先に載せる**（`src/app.ts`）。`effects` が、家の音の `/:slot` の形と重なるため。
- **初めからの音は、api には置かない。** 家の音の初めの音も、初めから入っている効果音も、画面が、その場で作る。api にあるのは、管理者が入れた物だけ。だから、行が無い＝初めの音。
- **初めから入っている効果音の id と名前は、`packages/shared` にある**（`BUILT_IN_SOUND_EFFECT_IDS`・`BUILT_IN_SOUND_EFFECT_NAMES`）。画面と api で、同じ物を使う。
- **形式は、送り主の言う `Content-Type` を信じず、中身の先頭で決める**（`audioTypeOf`）。
- **入れた効果音は 30 個まで・1 つ 2 MB まで。** ファイルは DB に置くので、際限なく入れさせない。
- **一覧では `bytes` を読まない**（`select` で、版の元だけ）。
- **鳴らす相手は、タブレットだけ（`userIds: []`）。** サウンドパネルは、部屋のタブレットで鳴らす物。人の画面（スマホ・パソコン）には、送らない。
- **鳴らした端末自身では、鳴らさない。** タブレットから、自分の部屋へ鳴らした時に、手元で鳴らないようにする。
- **誰にも届かない時は、断る（409 `nobody_reachable`）。** 「鳴らした」と答えて、どこでも鳴らないのを避ける。画面は、訳を言葉で出せる。
- **鳴らせるのは、利用者も端末も（`requirePrincipal`）。** 管理者でなくてよい。入れる・外すは、管理者だけ。
- **`sounds` はほかのモジュールを import しない。** 端末・部屋・在席・合図は、`ports.ts` に型で書き、`src/app.ts` が渡す。試験では、手で書いた代わり（`fakePorts`）にする。
- **外す・戻すは、もう無くても失敗にしない（204）。** `sounds.changed` を出すのは、本当に消えた時だけ。

踏みやすい穴:

- **`play` の「つながっている」は、合図を送る直前に読んだ在席。** その直後に切れたタブレットには、届かない（`notify` は、届かない相手を、失敗にしない）。`played` は「送った台数」で、「鳴った台数」ではない。
- **`ports.roomDeviceIds` と `deviceExists` は、呼ぶたびに、端末と部屋の全部を読む**（`src/app.ts` の中身が `listDevices()`・`listRooms()` を呼ぶ）。家の中の台数なら、困らない。
- **家の音と効果音は、表も道も別**（`sounds`／`sound_effects`、`/api/sounds/:slot`／`/api/sounds/effects/:id`）。知らせ（`sounds.changed`）だけが同じ。
- **`alarm` の所は、入れただけでは鳴らない。** 管理者が、地震の知らせの設定で「自分で入れた音」（`quakeAlarmSound` の `custom`）を選んでいる時に鳴る（[home](home.md)）。

## 試験

`apps/api` の中で `bun test src/modules/sounds`。DB は本物。効果音の ports は、手で書いた代わり。

| ファイル | 確かめる事 |
| --- | --- |
| `routes.test.ts`（家の音） | 何も入れていなければ、一覧は空で、取りに行くと 404。管理者が入れると、一覧に出て、利用者にも端末にも取れる。どの所にも、別々の音を入れられる。形式は中身の先頭で見分ける。音でない物（HTML・画像・空）は 415（前の音は残る）。上限ちょうどは通り、1 バイトでも越えると 413。入れ替えると版が変わり、版の合った取り方だけ、長く覚えさせる。戻せる（もう無くても失敗にしない。ほかの所は残る）。変えられるのは管理者だけ（403／401）。無い所の名前は 400。入れる・戻すたびに `sounds.changed`（変わらなかった時は知らせない） |
| `effects.test.ts`（効果音） | 初めは、初めから入っている 4 つだけ。誰でも（人も端末も）読め、送り主なしは 401。管理者が入れると、初めからの物の後に、入れた順に並び、中身も取れ、知らせる。入れられるのは管理者だけで、名前・形式・大きさ・数を確かめる。外せるのは管理者だけで、外すと一覧から消えて知らせる（初めからの物は外せない）。**鳴らす**: その部屋の、つながっているタブレットにだけ、効果音と送り主を送る。入れた効果音も鳴らせる。タブレットから鳴らすと、自分では鳴らさない。1 台を選ぶと、同じ部屋のほかでは鳴らさない。鳴らせるタブレットが無い（409）・部屋が無い（404）・端末が無い（404）・効果音が無い（404）・知らない id（400）・送り主なし（401）は、断って、何も送らない |

試験の音は、先頭のバイトだけが本物の、作り物。画面を通した確かめは `apps/web/e2e/sounds.spec.ts`・`sound-panel.spec.ts`（[画面を通した試験](../../web/e2e.md)）。

## つながり

- 組み立て・ports の中身・載せる順: [api の全体](../README.md)
- `uploadLimit`・`audioTypeOf`・`fileResponse`・`requireAdmin`: [土台](../platform.md)
- `sounds`・`sound_effects`: [データ](../data.md)
- 合図（`soundEffect`・`changed`）を運ぶ・在席: [realtime](realtime.md)
- ports の中身の出どころ: [devices](devices.md)（`listDevices`）・[rooms](rooms.md)（`listRooms`）
- `alarm` の音を選ぶ設定: [home](home.md)
- 形の約束（`SOUND_SLOTS`・`soundEffectSchema`・`playSoundEffectRequestSchema` など）: [shared](../../packages/shared.md)
- 画面の側: 効果音を鳴らす・受ける所は [サウンドパネル](../../web/sound-panel.md)、音を入れるダイアログは [管理の操作](../../web/manage.md)、通話の音を鳴らす所は [通話](../../web/calls.md)
- 設計と訳: [開発計画](../../plan.md) の 7 章「見た目を、家に合わせて変える」

## まだの事

- 入れた効果音の、名前を変える・並べ替える道は無い（外して、入れ直す）。
- 鳴らした記録は、残さない（誰が、いつ鳴らしたかは、鳴った時に画面に出るだけ）。
- 画面を、キオスクとクライアントに分けている途中（2026-12-01 に決まり、同じ日に、画面のファイルを分けた。効果音を受ける側は `apps/web/src/kiosk/`、鳴らす並びは `apps/web/src/sound-panel/`）。api は、変えていない。この先、効果音の api の道が変わるかは、まだ決まっていない。→ [開発計画](../../plan.md) の 9 章
