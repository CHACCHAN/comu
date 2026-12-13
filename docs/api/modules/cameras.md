# cameras（`apps/api/src/modules/cameras/`）

> 部屋に置いたカメラ（Home Assistant にあるカメラのエンティティ）の一覧と、映像のつなぎ（WebRTC）の取り次ぎ・首振りを受け持つモジュール。
> 持つテーブルは `cameras`。Home Assistant（HA）とは、`ports.ts` を通して話す。

## 役目

受け持つ事:

- 管理者が、HA にあるカメラ（`camera.*` のエンティティ）を選んで、部屋に置く・名前や部屋を変える・外す。
- 部屋に置いたカメラの一覧を返す。「いま映せるか」（`available`）と、首振りできるか（`panTilt`・`panTiltHome`）を、HA のいまの様子から付ける。
- 管理者が選ぶための、HA のカメラと機器の一覧を返す。
- 画面の offer を HA へ渡し、HA の answer と候補を、行ごとの流れ（NDJSON）で画面へ返す。
- 首振り（上下左右に 1 歩・元の向き）を、HA へ頼む。
- HA のつながりか、HA のカメラが変わったら、`cameras.changed` を知らせる。

受け持たない事:

- HA とつなぐ事そのもの（WebSocket・トークン・つなぎ直し）。これは [homeassistant](homeassistant.md)。cameras は、HA のライブラリを import しない。
- カメラそのものを足す事（ONVIF の IP・カメラのアカウント）。HA の画面でする。LAN の中を探す働きは、comu には作らない。
- 映像そのもの。HA（go2rtc）から画面へ、直に流れる（api は通らない）。
- 部屋があるかを確かめる事。`rooms` には聞かず、`roomId` の外部キーが断った時のエラーで知る（`devices` と同じ形）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createCameras`・型 `CamerasOptions` と、ports の型（`CameraPorts`・`SourceCamera`・`SourceDevice`・`SourceSignal`）を出す。 |
| `routes.ts` | 全部の中身。`createCameras(options)` が、ルート（`/api/cameras`）と、開いている映像のつなぎの台帳を作る。`cameras` テーブルを読み書きするのは、ここだけ。 |
| `ports.ts` | HA に頼む事の型（`CameraPorts`）と、HA が断る時の訳（`SOURCE_ERROR_CODES`）。 |
| `routes.test.ts` | 試験。HA は、手で書いた代わり（ports）。 |

## 外との約束

### `index.ts` が出す物

- `createCameras(options: CamerasOptions)` — 返る物は `{ routes, list(), start(), stop(), openSessions }`。
  - `routes`: Hono のルート。`app.ts` が `/api/cameras` に載せる。
  - `list()`: 部屋に置いたカメラの全部（`GET /api/cameras` と同じ形＝`Camera[]`。`available`・`panTilt` つき。作った順）。ほかのモジュールが、`app.ts` を通して使う（いまは `car` が、見るカメラを確かめるのに使う）。
  - `start()`: `stop()` の後に、また HA の変化を聞き始める（作った時は、もう聞いている）。`startApp` が呼ぶ（働くのは、`stopApp()` の後＝試験だけ）。
  - `stop()`: HA の変化を聞くのをやめ、開いている映像のつなぎを全部閉じる（訳は `home_assistant_disconnected`）。`stopApp` が呼ぶ。
  - `openSessions`: いま開いている映像のつなぎの数（試験で見る）。
- `CamerasOptions` は、`CameraPorts` に、試験で変える `maxSessions`（同時に開ける数）と `keepAliveMs`（空の行を送る間）を足した物。

### ports（`ports.ts`）と、渡す所

`CameraPorts` は `{ homeAssistant }` の 1 つ。`apps/api/src/app.ts` が、`createHomeAssistant(…)` の返した物を、そのまま渡す（`createCameras({ homeAssistant })`）。

| port | すること |
| --- | --- |
| `status` | api と HA のつながり（`HomeAssistantStatus`: `unconfigured`・`connecting`・`connected`・`auth_failed`・`unreachable`） |
| `cameras()` | HA にあるカメラ（`SourceCamera`: `entityId`・`name`・`available`・`panTilt`・`panTiltHome`） |
| `devices()` | HA にある機器（`SourceDevice`: `id`・`name`・`manufacturer`・`model`・`cameraEntityIds`・`switchEntityIds`）。読めない時は空。`switchEntityIds` は、その機器の照明とスイッチ（`light.*`・`switch.*`）で、置けない機器を選ぶのにだけ使う |
| `onChange(listener)` | つながりか、カメラか機器の一覧が変わった時に呼ばれる。返る関数で、やめる |
| `panTilt(entityId, direction)` | 首振り。断る時は、`code` を持つ Error |
| `startWebRtc(entityId, offer, onEvent)` | HA の WebRTC のつなぎを始める。`onEvent` に `SourceSignal`（`answer`・`candidate`・`error`）が届く。返る物の `close()` で閉じる |

ports が断る時の `code` は、`SOURCE_ERROR_CODES` の 5 つ。`routes.ts` の `SOURCE_ERRORS` が、status に直す。

| code | status | いつ |
| --- | --- | --- |
| `home_assistant_unavailable` | 503 | HA につながっていない（入れていない・届かない・トークンを断られた） |
| `camera_not_in_home_assistant` | 422 | HA に、そのカメラ（エンティティ）が無い |
| `camera_stream_failed` | 502 | HA が、そのカメラの WebRTC を始められない |
| `camera_cannot_pan_tilt` | 422 | そのカメラは首振りできない・元の向きに戻せない |
| `camera_pan_tilt_failed` | 502 | HA が、首振りを断った・しくじった・答えない |

### HTTP の道（`/api/cameras` の下）

送り主がいなければ 401 `unauthenticated`。管理者だけの道に、管理者でない人・端末が来たら 403 `forbidden`。本文か `:id`（UUID）の形が違えば 400 `invalid_request`。
スキーマは `packages/shared/src/cameras.ts`（[shared](../../packages/shared.md)）。

| 道 | 誰が | 本文 → 返事 | 断る時 |
| --- | --- | --- | --- |
| `GET /` | `requirePrincipal`（ログインした人と、登録済みの端末） | → 200 `cameraListResponseSchema`（置いた順） | — |
| `GET /sources` | `requireAdmin` | → 200 `cameraSourcesResponseSchema`（`status`・`sources`・`otherDevices`） | — |
| `POST /` | `requireAdmin` | `createCameraRequestSchema`（`name`・`roomId`・`entityId`）→ 201 `cameraResponseSchema` | 503 `home_assistant_unavailable`／422 `camera_not_in_home_assistant`／400 `room_not_found`（その部屋が無い）／409 `camera_already_placed`（そのカメラは、もう置いてある） |
| `PATCH /:id` | `requireAdmin` | `updateCameraRequestSchema`（変えるものだけ。どれか 1 つは要る）→ 200 `cameraResponseSchema` | 404 `camera_not_found`／カメラを替える時だけ 503・422（上と同じ）／400 `room_not_found`／409 `camera_already_placed` |
| `DELETE /:id` | `requireAdmin` | → 204 | 404 `camera_not_found` |
| `POST /:id/pan-tilt` | `requirePrincipal` | `cameraPanTiltRequestSchema`（`direction`: `left`・`right`・`up`・`down`・`home`）→ 204 | 404 `camera_not_found`／422 `camera_cannot_pan_tilt`・`camera_not_in_home_assistant`／502 `camera_pan_tilt_failed`／503 `home_assistant_unavailable` |
| `POST /:id/webrtc` | `requirePrincipal` | `cameraOfferRequestSchema`（`offer`: SDP。64 × 1024 字まで）→ 200 行ごとの流れ（`cameraSignalSchema`） | 404 `camera_not_found`／503 `camera_busy`（開いているつなぎが多すぎる）／503 `home_assistant_unavailable`／422 `camera_not_in_home_assistant`／502 `camera_stream_failed` |

- `entityId` は `cameraEntityIdSchema`（`camera.` で始まり、小文字・数字・`_` だけ。255 字まで）。名前は 1〜40 字。
- `GET /` の 1 台は `cameraSchema`: `id`・`name`・`roomId`・`entityId`・`available`・`panTilt`・`panTiltHome`・`createdAt`。
- `GET /sources` の中身:
  - `sources`: HA のカメラ（`entityId`・`name`・`available`・`cameraId`）。`cameraId` は、もう comu に置いてあるカメラの id（無ければ `null`）。画面は、これで「ほかの部屋に置いたカメラ」を見分ける。
  - `otherDevices`: HA の機器のうち、置けない物（`id`・`name`・`detail`）。`detail` は、メーカーと型番をつないだ物（どちらも無ければ `null`）。カメラのある機器は、カメラの行で出ているので、入れない。照明かスイッチ（`switchEntityIds`）のある機器も、置ける物（[switches](switches.md) の `GET /api/switches/sources`）なので、入れない（2026-12-02。前は、カメラの無い機器を全部入れていた）。

### 知らせ

- 出す: `cameras.changed`（`platform/events`）。置いた・変えた・外した時と、HA のつながりか一覧が変わった時（`homeAssistant.onChange`）。`realtime` が、全部の画面へ `{ type: "changed", topic: "cameras" }` を送り、画面が `GET /api/cameras` を取り直す。
- 聞く知らせは、無い（HA の変化は、ports の `onChange` で聞く）。

### テーブル

`cameras`（`id`・`name`・`roomId`・`entityId`・`createdAt`・`updatedAt`）。詳しくは [データ](../data.md)。

- `entityId` は一意（`@unique`）。**1 台のカメラは、1 つの部屋にだけ置ける。**
- `roomId` は `rooms` への外部キー（`onDelete: Restrict`）。カメラが残っている部屋は、消せない。
- カメラのパスワード・IP アドレス・映像の URL は、置かない（HA が持つ）。Redis の鍵も、持たない。
- `car_watch.cameraId`（持ち主は `car`）が、この表を指す（`onDelete: SetNull`）。車を見ているカメラも、ふつうに消せる。消すと、その列が `NULL` になり、`car` が `cameras.changed` で気づいて、見本を片付ける。`Camera.carWatch` の関連は、外部キーのためだけで、ここのコードからは辿らない。

## 動き

### カメラを部屋に置く

1. 管理者の画面が `GET /sources` で、HA のカメラと機器の一覧を取る。
2. 管理者が、カメラ・名前・部屋を選び、`POST /` を送る。
3. `requireSource(entityId)` が確かめる: HA につながっているか（でなければ 503）、HA にそのカメラがあるか（無ければ 422）。
4. `cameras` に行を作る。部屋が無ければ、外部キーが断って 400 `room_not_found`。同じ `entityId` がもうあれば、一意の決まりが断って 409 `camera_already_placed`。
5. `cameras.changed` を知らせ、201 で返す。

変える時（`PATCH /:id`）:

- 名前と部屋だけを変える時は、HA に聞かない（HA が止まっていても、変えられる）。
- カメラ（`entityId`）を替える時だけ、`requireSource` で確かめる。替えたら、そのカメラを見ている流れを、訳 `camera_changed` で終える（画面は、新しいカメラでつなぎ直す）。

外す時（`DELETE /:id`）も、見ている流れを `camera_changed` で終える。

### `available`・`panTilt`・`panTiltHome`

DB には置かない。返すたびに、HA のいまの様子から付ける（`toCamera`）。

| 項目 | true になる時 |
| --- | --- |
| `available` | HA につながっていて（`status` が `connected`）、HA の一覧に、そのエンティティがあり、その `available` が true |
| `panTilt` | HA につながっていて、HA が、そのカメラは首振りできると言っている |
| `panTiltHome` | `panTilt` が true で、HA が、元の向きへ戻せると言っている |

- HA につながっていない間は、3 つとも false。カメラは、一覧からは消さない（部屋には出す。画面は「いまは映せません」と言う）。
- 首振りできるかを、どう見分けるか（ONVIF の連携の診断）は、[homeassistant](homeassistant.md) の仕事。cameras は、貰った印を出すだけ。

### 映像のつなぎ（`POST /:id/webrtc`）

```mermaid
sequenceDiagram
    participant S as 画面
    participant API as api（cameras）
    participant HA as Home Assistant

    S->>API: POST /api/cameras/:id/webrtc（offer）
    API->>HA: startWebRtc（camera/webrtc/offer）
    API-->>S: 200 application/x-ndjson（流れを開いたまま）
    HA-->>API: answer
    API-->>S: 1 行（type answer）
    HA-->>API: candidate
    API-->>S: 1 行（type candidate）
    Note over S,HA: 映像は、HA（go2rtc）から画面へ直に流れる
    API-->>S: 空の行（8 秒ごと）
    S->>API: 流れを閉じる
    API->>HA: close（HA の側のつなぎも閉じる）
```

1. 画面は、offer（受けるだけ・映像と音）を作り、自分の ICE の候補を集め終えてから、候補の入った SDP を送る（後から候補は送らない）。
2. api は、`cameras` の行を引く（無ければ 404）。開いているつなぎが上限（`DEFAULT_MAX_SESSIONS` = 32。カメラごとでなく、api の 1 台の中の全部で数える）に達していれば 503 `camera_busy`。
3. `homeAssistant.startWebRtc(entityId, offer, onEvent)` を呼ぶ。始められなければ、訳の status で返す（流れは開かない）。
4. 始まったら、200 で流れを返す。届いた `answer`・`candidate` を、1 行に 1 つ（`encodeCameraSignal`）で書く。
5. 黙っている間は、8 秒（`DEFAULT_KEEPALIVE_MS`）ごとに、空の行（`\n`）を書く。Bun のサーバーは、何も流れない頼みを 10 秒で切るので、この道は `allowSlowReply` で 30 秒（`SIGNAL_IDLE_SECONDS`）に延ばし、空の行の間は、それより十分に短くする（切られると、画面は「映像が止まりました」になる。2026-12-02 に、映して 10 秒で止まっていたのを直した）。
6. 終わり方は 4 つ。どれも、HA の側のつなぎ（`source.close()`）を閉じ、台帳から外す。

| 終わり方 | 画面に届く物 |
| --- | --- |
| 画面が、流れを閉じた（`ReadableStream` の `cancel`） | 何も届かない |
| HA が、途中で終えた・HA とのつながりが切れた（`onEvent` に `error`） | `{ type: "error", code, message }` の 1 行の後で、流れが終わる。`code` は、HA の言った code か、`home_assistant_disconnected` |
| 管理者が、カメラを替えた・外した | `{ type: "error", code: "camera_changed" }` の後で、終わる |
| api が止まる（`stop()`） | `{ type: "error", code: "home_assistant_disconnected" }` の後で、終わる |

流れの形:

- `Content-Type: application/x-ndjson; charset=utf-8`。`Cache-Control: no-store`・`X-Content-Type-Options: nosniff`・`X-Accel-Buffering: no`（間の取り次ぎに、溜めずに流してもらう）。
- 1 行は `cameraSignalSchema` のどれか: `{ type: "answer", answer }`・`{ type: "candidate", candidate }`（`iceCandidateSchema`）・`{ type: "error", code, message? }`。
- 画面は `CameraSignalReader`（`packages/shared`）で読む。ちぎれて届いた行は、次に届くまで持つ。空の行・読めない行・知らない `type` の行は、飛ばす。
- 始めている間に、画面が閉じた・カメラが消された時は、HA の側を閉じて 204 を返す。

### 首振り（`POST /:id/pan-tilt`）

1. `cameras` の行を引く（無ければ 404）。
2. `homeAssistant.panTilt(entityId, direction)` を呼び、HA の答えを待つ。
3. 断られたら、訳の status で返す。通れば 204。

- `direction` が `left`・`right`・`up`・`down` の時は、その向きへ 1 歩（決まった幅）だけ動く。押し続けて動かす形ではない。
- `direction: "home"` は、元の向き（真ん中）へ戻す。`panTiltHome` が false のカメラでは、422 `camera_cannot_pan_tilt`。
- 動かせるのは、見られる人と端末の全部（`requirePrincipal`）。管理者に限らない。見ているのと同じ人たちが、向きを変えられる、という決まり。
- 動かす幅・速さ・HA のどのサービスを呼ぶかは、[homeassistant](homeassistant.md)。

## 決まりと、その訳

- **HA に触るのは `homeassistant` だけ。** cameras は、ports の型しか知らない。だから、試験では、HA を手で書いた代わりにできる。
- **HA のトークンも、HA の URL も、画面には渡さない。** 画面が知るのは、エンティティの名前（`entityId`）と、映せるか・首振りできるかだけ。HA のエンティティの属性（`access_token`・`entity_picture` など）は、ports を通ってこない。
- **`GET /sources` は、管理者だけ。** 部屋に置く物を選ぶための一覧なので、置く役目の人（管理者）だけが読む。部屋に置いたカメラの一覧と映像は、部屋を見られる人と端末の全部が見られる。誰が見ているかは、記録も表示もしない。
- **1 台のカメラは、1 つの部屋にだけ。** 守っているのは、DB の一意の決まり（`entityId`）。先に調べてから作る形にしていないので、同時に 2 つ来ても、片方が 409 になる。
- **空の行を送って、流れを保つ。** 間の取り次ぎ（Traefik・Caddy）は、長く黙った流れを切ることがある。切れると、api は「画面が閉じた」と見て、HA の側も閉じてしまい、映像が止まる。
- **流れを閉じる事が、「見るのをやめた」の合図。** 閉じる道を、別には作っていない。画面は、開いている間だけ流れを持ち、閉じる・裏に回すと閉じる（[web のカメラの映像](../../web/cameras.md)）。
- **同時に開けるつなぎに、上限がある**（32。api の 1 台ごと）。1 つごとに、HA の側にも、つなぎが 1 つ出来る。上限を 32 にした訳は、コードには書いていない（未確認）。
- 踏みやすい穴:
  - 流れの `error` の `code` は、道の失敗の code とは別の集まり。HA の言った code（作り物の HA は `webrtc_offer_failed`）が、そのまま通る事がある。画面は、知らない code も受けられるようにしてある（`cameraSignalSchema` の `code` は、ただの字）。
  - 台帳（`sessions`）は、api のプロセスの中だけにある。api が何台もある時、カメラを替えた・外した api でない方が持つ流れは、`camera_changed` では終わらない。いまは 1 台なので、困らない。
  - `available` は、「いま映せそうか」でしかない。HA でカメラが使える（状態が `unavailable`・`unknown` でない）事しか見ていない。HA が WebRTC で出せないカメラ（HLS だけの物）は、`available` でも、HA が offer を断り、502 `camera_stream_failed` になる。
  - 首振りの道は、HA の答えを待ってから 204 を返す（待つのは 10 秒まで。過ぎると 502 `camera_pan_tilt_failed`）。待たないのは、カメラが動き終わる事。

## 試験

`routes.test.ts`。DB は本物（`cameras` と、部屋を作るための `rooms` の行）。HA は、手で書いた代わり（`fakeHomeAssistant()`: つながり・カメラ・機器・首振り・WebRTC のつなぎを、試験から動かせる）。
回し方は、リポジトリの直下で `bun run test`。

| 確かめている事 |
| --- |
| 管理者が、HA にあるカメラを部屋に置く。同じカメラを 2 度は置けない（409） |
| 置けない時（HA につながっていない・HA に無い・部屋が無い・形が違う・管理者でない）は、訳を返し、何も置かない |
| `GET /sources` は、管理者だけ。置いてあるカメラには id が付き、カメラも照明もスイッチも無い機器は `otherDevices` に出る |
| `GET /` は、人と端末が読める。`available` は、HA のつながりとカメラで決まる |
| HA が変わると、`cameras.changed` を知らせる |
| 名前と部屋だけを変える時は、HA に聞かない。カメラを替える時は、HA にあるかを確かめる |
| 外すと、一覧から消える。カメラが残っている部屋は、消せない（外部キー） |
| 映像のつなぎ: offer を HA へ渡し、answer と候補を流す。画面が閉じると、HA の側も閉じる |
| 映像のつなぎ: 黙っている間は、空の行を送る（`keepAliveMs: 30` にして確かめる） |
| 映像のつなぎ: 本物の Bun のサーバー（黙った頼みを 1 秒で切る設定）でも、流れは切られない |
| 映像のつなぎ: HA が途中で終えると、訳を送って終える。カメラを替える・外すと、`camera_changed` で終える |
| 映像のつなぎ: 始められない時の訳（503・422・502）と、開きすぎ（`maxSessions: 3` にして `camera_busy`） |
| 首振り: 人も端末も動かせる。`home` も通る。HA が断った訳は、そのまま返す |

- 知らせた事は、`test/helpers.ts` の `eventsDuring` で見る。
- 本物に近い HA（作り物の HA `packages/fake-home-assistant`）を相手にするのは、[homeassistant](homeassistant.md) の試験と、e2e（`apps/web/e2e/cameras.spec.ts`。映像は、試験が開く「作り物のカメラ」のページが WebRTC で送る）。

## つながり

- [homeassistant](homeassistant.md) — HA とのつながり・首振りの見分け方・`camera/webrtc/offer`
- [switches](switches.md) — 同じ形で部屋に置く、HA の照明とスイッチ
- [car](car.md) — 部屋に置いたカメラの 1 枚で、車が家にあるかを見る（`list()` を使う）
- [api の全体](../README.md) — `app.ts` で ports を渡す所
- [データ](../data.md) — `cameras` テーブル
- [rooms](rooms.md) — 部屋（カメラが残っている部屋は消せない）
- [realtime](realtime.md) — `cameras.changed` を画面へ届ける
- [shared](../../packages/shared.md) — `cameras.ts`（スキーマ・`CameraSignalReader`）
- [web のカメラの映像](../../web/cameras.md)・[管理の操作](../../web/manage.md)（「端末を追加」→「Home Assistant の機器」）
- [fake-home-assistant](../../packages/fake-home-assistant.md)
- [開発計画](../../plan.md) の 7 章「カメラ」

## まだの事

- HA から置けるのは、カメラと、照明・スイッチ（[switches](switches.md)）だけ。ほかの機器（センサーなど）は、`otherDevices` に「置けない物」として出すだけ。
- 音は、画面が受けるだけ（取り次ぐのは、つなぎだけで、音も映像と同じく HA から画面へ直に流れる）。ズーム・プリセット・録画・動きの知らせは、無い。
- HA が WebRTC で出せないカメラ（HLS だけの物）は、映らない。HA の go2rtc が、端末の画面で絵にできない形（H.265 など）で送るカメラも、映らないことがある。
- 本物の HA とカメラでは、まだ試していない（[開発計画](../../plan.md) の 7 章「カメラ」）。
- HA は、comu に必ず要る物にした（2026-12-02。URL とトークンが無ければ、api は起きない）。`status` の `unconfigured` は、`homeassistant` を、URL 無しで直に作った時（試験）だけの物になった。決まった中身は [開発計画](../../plan.md#9-決まったこと決めてほしいこと) の 9 章。
