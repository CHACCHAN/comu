# shared（`packages/shared/`）

> api と web の「約束」を置く所。HTTP の本文と返事・合図（WebSocket）の形を、Zod のスキーマと型で書く。
> どちらか片方だけが知っている形を作らないための、ただ 1 つの置き場所。

## 役目

受け持つ事:

- **api の道（URL）の、本文と返事の形**（Zod のスキーマと、そこから作る型）。
- **合図（`/api/realtime/ws`）のメッセージの形**と、閉じる時のコード。
- **api と画面で、同じでないと困る値**（秒数・大きさの上限・選べる物の一覧・初めの値）。
- **両方で同じ答えを出したい、小さい関数**（ホームの配置の検査・カメラの合図の行の読み書き・アプリの名乗りの読み方）。

受け持たない事:

- DB の表の形（`apps/api/prisma/schema.prisma` → [データ](../api/data.md)）。
- 道（URL）そのもの。道は api の `routes.ts` にあり、画面は Hono の RPC クライアント（`apps/web/src/api.ts`）で、型ごともらう。ここに書くのは、本文と返事の「形」だけ。
- 画面の言葉（エラーの文言など）。画面は、`code` を見て、自分の言葉で出す。
- 環境に寄った API（`Bun.*`・`window.*`）。api（Bun）・画面（ブラウザ）・e2e（Node）・APK を作る道具の、どこからでも読めるようにしておく。

## 中身

`package.json` の名前は `@comu/shared`。入口は `src/index.ts`（`exports` の `.`）で、ビルドはしない（TypeScript のまま読む）。依存は `zod` だけ。使うのは `apps/api`・`apps/web`・`apps/tablet`（どれも `"@comu/shared": "workspace:*"`）。

| ファイル | すること |
| --- | --- |
| `src/index.ts` | 下の全部を、そのまま出し直す（`export *`） |
| `src/principal.ts` | 送り主（利用者か端末）と `GET /api/me` |
| `src/error.ts` | 失敗した時の返事の形 |
| `src/health.ts` | `GET /api/health` |
| `src/users.ts` | 人の一覧（`GET /api/users`） |
| `src/rooms.ts` | 部屋と、部屋の画像 |
| `src/devices.ts` | 端末（タブレット）と、端末ごとの設定 |
| `src/pairing.ts` | タブレットの登録（ペアリング） |
| `src/realtime.ts` | 合図（WebSocket）の切符・メッセージ・閉じるコード |
| `src/calls.ts` | 通話・放送・不在着信 |
| `src/sounds.ts` | 家の音と、サウンドパネルの効果音 |
| `src/cameras.ts` | 部屋に置くカメラ・HA のカメラの一覧・映像のつなぎ（WebRTC）の合図・首振り |
| `src/switches.ts` | 部屋に置く照明とスイッチ・HA の照明とスイッチの一覧・点ける・消す |
| `src/car.ts` | 車が家にあるか（いまの様子・見るカメラと範囲・覚えた見本・確かめた 1 回の答え） |
| `src/home.ts` | ホームの画面（配置・設定・写真）・天気・ニュース・地震の知らせの形 |
| `src/quake.ts` | 地震の知らせの読み方（P2P地震情報から届いた物を、家の設定で絞る）と、タブレットが api に渡す口 |
| `src/llm.ts` | LLM（部屋の絵の候補） |
| `src/tablet.ts` | タブレットのアプリ（APK）と、サーバーの間の決まり |
| `tsconfig.json` | 型の検査（`bun run typecheck`） |

## 外との約束

`src/index.ts` が出している物の全部。スキーマ（`…Schema`）には、同じ名前の型（`z.infer`）が付いている（表では、型の名前を「型」に書く）。

### `principal.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `userPrincipalSchema` | `UserPrincipal` | OIDC でログインした利用者（`kind: "user"`・`userId`・`name`・`email`・`isAdmin`） |
| `devicePrincipalSchema` | `DevicePrincipal` | 端末トークンで来たタブレット（`kind: "device"`・`deviceId`・`name`・`roomId`） |
| `principalSchema` | `Principal` | 上の 2 つのどちらか（`kind` で見分ける）。api の `platform/principal.ts` が、リクエストに付ける |
| `meResponseSchema` | `MeResponse` | `GET /api/me` の返事。ログインも登録もしていなければ `principal` は `null` |

### `error.ts`・`health.ts`・`users.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `errorResponseSchema` | `ErrorResponse` | 4xx・5xx の返事の全部（`{ error: { code, message } }`）。画面は `code` で出し分ける。`message` は開発者向け |
| `healthResponseSchema` | `HealthResponse` | `GET /api/health`（`status` は `ok` か `degraded`。`checks.db`・`checks.redis`） |
| `personSchema` | `Person` | 家の人 1 人（`id`・`name` だけ。メールアドレスと、管理者かどうかは入れない。タブレットの画面にも出るため） |
| `listPeopleResponseSchema` | `ListPeopleResponse` | `GET /api/users`（名前の順。利用者にも端末にも返す） |

### `rooms.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `roomNameSchema` | — | 部屋の名前（前後の空白を落として 1〜40 字） |
| `ROOM_IMAGE_TYPES` | `RoomImageType` | 部屋の画像に使える形式（PNG・JPEG・WebP。SVG は、中にスクリプトを書けるので受けない） |
| `ROOM_IMAGE_MAX_BYTES` | — | 部屋の画像の上限（2 MB）。画面は、送る前に縮める |
| `roomSchema` | `Room` | 部屋（`id`・`name`・`imageVersion`・`createdAt`）。`imageVersion` は画像の版で、無ければ `null`。`GET /api/rooms/:id/image?v=<版>` で取ると、ブラウザが長く覚える |
| `saveRoomRequestSchema` | `SaveRoomRequest` | `POST /api/rooms`・`PATCH /api/rooms/:id` の本文 |
| `roomListResponseSchema` | `RoomListResponse` | `GET /api/rooms`（名前の順） |
| `roomResponseSchema` | `RoomResponse` | `POST /api/rooms`・`PATCH /api/rooms/:id`・`PUT /api/rooms/:id/image` の返事 |

### `devices.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `deviceNameSchema` | — | 端末の名前（1〜40 字） |
| `dimAfterSecondsSchema` | — | 誰も触らないまま、ディスプレイを暗くするまでの秒数（10〜86400。`null` は「暗くしない」）。効くのは APK の中だけ |
| `dimBrightnessSchema` | — | 暗くした時の明るさ（0〜100 %。0 は、その端末のいちばん暗い明るさ） |
| `callVolumeSchema` | — | 通話の音量（0〜100 %）。APK が、通話が始まった時に、この大きさにする |
| `DEFAULT_CALL_VOLUME` | — | 通話の音量の、初めの値（80）。古い api が返さない時も、これ |
| `deviceSchema` | `Device` | 端末（`id`・`name`・`roomId`・`autoAnswer`・`dimAfterSeconds`・`dimBrightness`・`tapSound`・`callVolume`・`lastSeenAt`・`createdAt`）。`tapSound`・`callVolume` は、後から足したので `optional` |
| `updateDeviceRequestSchema` | `UpdateDeviceRequest` | `PATCH /api/devices/:id` の本文（変える物だけ。どれか 1 つは要る） |
| `deviceListResponseSchema` | `DeviceListResponse` | `GET /api/devices`（作った順） |
| `deviceResponseSchema` | `DeviceResponse` | `PATCH /api/devices/:id` の返事 |

### `pairing.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `PAIRING_TTL_SECONDS` | — | 登録の番号が使える秒数（600） |
| `pairingCodeSchema` | — | タブレットの画面に出す番号（数字 6 桁） |
| `startPairingResponseSchema` | `StartPairingResponse` | `POST /api/pairing` の返事（タブレットが呼ぶ）。`code` は人が読む番号、`pairingSecret` はタブレットだけが持つ |
| `approvePairingRequestSchema` | `ApprovePairingRequest` | `POST /api/pairing/approve` の本文（管理者が呼ぶ。`code`・`name`・`roomId`） |
| `approvePairingResponseSchema` | `ApprovePairingResponse` | その返事（`device`） |
| `claimPairingRequestSchema` | `ClaimPairingRequest` | `POST /api/pairing/claim` の本文（タブレットが、承認されるまで繰り返し呼ぶ） |
| `claimPairingResponseSchema` | `ClaimPairingResponse` | その返事。`pending` か `approved`。`approved` は 1 度しか返らず、`deviceToken` は、この時にだけ手に入る |

### `realtime.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `realtimeTicketResponseSchema` | `RealtimeTicketResponse` | `POST /api/realtime/ticket` の返事（`ticket`・`expiresAt`）。ブラウザの WebSocket はヘッダを付けられないので、切符をもらって `GET /api/realtime/ws?ticket=<切符>` でつなぐ |
| `REALTIME_TICKET_TTL_SECONDS` | — | 切符が使える秒数（30） |
| `REALTIME_PING_INTERVAL_SECONDS` | — | 画面が `ping` を送る間隔（20 秒） |
| `REALTIME_CLOSE` | — | サーバーが閉じる時のコード。`badTicket`＝4401（切符が駄目。新しい切符でつなぎ直す）、`revoked`＝4403（端末が消された。つなぎ直さず、`GET /api/me` からやり直す） |
| `realtimeServerMessageSchema` | `RealtimeServerMessage` | サーバー → 画面。`type` で見分ける（下の表）。画面は `apps/web/src/realtime/client.ts` で、届いた物をこれで確かめる |
| `realtimeClientMessageSchema` | `RealtimeClientMessage` | 画面 → サーバー。`{ type: "ping" }` だけ |

サーバー → 画面のメッセージ:

| `type` | 中身 | 届く相手 |
| --- | --- | --- |
| `hello` | `onlineDeviceIds`・`onlineUserIds`（いまつながっている端末と人）・`webBuild`（サーバーが配っている画面の版。開発では `null`） | つながった直後に 1 度 |
| `presence` | `deviceId`・`online` | 端末がつながった・切れた |
| `userPresence` | `userId`・`online` | 人が画面を開いた・全部閉じた（最初の 1 つと、最後の 1 つの時だけ） |
| `changed` | `topic`（`rooms`・`devices`・`sounds`・`users`・`calls`・`home`・`cameras`・`switches`・`car`） | 一覧が変わった。画面は、それを取り直す |
| `call` | `call`（通話のいまの全部） | その通話にいる端末と利用者にだけ |
| `alert` | `alert`（`homeAlertSchema`） | 地震の知らせ。タブレット（端末トークンでつないだ画面）にだけ |
| `soundEffect` | `effect`・`from` | サウンドパネルで鳴らされた、宛先のタブレットにだけ |
| `pong` | — | `ping` の返事 |

### `calls.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `CALL_RING_SECONDS` | — | 誰も出ないまま通話を終えるまでの秒数（45）。api の環境変数 `CALL_RING_SECONDS` の既定の値 |
| `callKindSchema` | `CallKind` | `call`（双方向）か `broadcast`（一方向の放送） |
| `callTargetSchema` | `CallTarget` | 宛先。`device`（1 台）・`rooms`（部屋の端末の全部。1〜50 部屋）・`all`・`user`（人。通話だけ） |
| `startCallRequestSchema` | `StartCallRequest` | `POST /api/calls` の本文（`kind`・`target`）。人への放送は、ここで断る |
| `callParticipantStateSchema` | `CallParticipantState` | `ringing`・`joined`・`declined`・`missed`・`left` |
| `callParticipantSchema` | `CallParticipant` | 通話の中の 1 人（1 台）。`id` は、LiveKit の中での名乗り（identity）でもある |
| `callStatusSchema` | `CallStatus` | `ringing`・`active`・`ended` |
| `callEndReasonSchema` | `CallEndReason` | `hung_up`・`cancelled`・`declined`・`no_answer`・`failed` |
| `callSchema` | `Call` | 通話（`id` は LiveKit の部屋の名前でもある）。合図 `call` にも入る |
| `callMediaSchema` | `CallMedia` | LiveKit に入るための物（`url`・`token`・`canPublish`） |
| `joinCallResponseSchema` | `JoinCallResponse` | `POST /api/calls`・`POST /api/calls/:id/answer`・`POST /api/calls/:id/join` の返事（`call` と `media`） |
| `callResponseSchema` | `CallResponse` | `POST /api/calls/:id/decline`・`POST /api/calls/:id/leave` の返事 |
| `currentCallResponseSchema` | `CurrentCallResponse` | `GET /api/calls/current`（自分が `ringing` か `joined` の通話。無ければ `null`） |
| `ongoingCallsResponseSchema` | `OngoingCallsResponse` | `GET /api/calls/ongoing`（家の中で続いている通話と放送の全部） |
| `missedCallSchema` | `MissedCall` | 不在着信の 1 件（`callId`・`from`・`at`） |
| `missedCallsResponseSchema` | `MissedCallsResponse` | `GET /api/calls/missed`（新しい順。7 日より前は入らない。多くても 20 件） |
| `dismissMissedCallsRequestSchema` | `DismissMissedCallsRequest` | `POST /api/calls/missed/dismiss` の本文（`until` までの物を「見た」にする） |

断る時のコード（`already_in_call`・`nobody_reachable`・`not_joinable` など）は、`calls.ts` の中の、それぞれのスキーマの上の説明に書いてある。

### `sounds.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `SOUND_SLOTS`・`soundSlotSchema` | `SoundSlot` | 家の音の「所」: `ring`・`ringback`・`auto-answer`・`broadcast`・`end`・`alarm` |
| `SOUND_TYPES` | `SoundType` | 入れられる音の形式（MP3・WAV・Ogg・M4A） |
| `SOUND_MAX_BYTES` | — | 音のファイルの上限（2 MB） |
| `soundSchema` | `Sound` | 管理者が入れた音（`slot`・`version`）。中身は `GET /api/sounds/:slot/file?v=<版>` |
| `soundListResponseSchema` | `SoundListResponse` | `GET /api/sounds`（音を入れた所だけ） |
| `soundResponseSchema` | `SoundResponse` | `PUT /api/sounds/:slot` の返事 |
| `BUILT_IN_SOUND_EFFECT_IDS`・`builtInSoundEffectIdSchema` | `BuiltInSoundEffectId` | 初めから入っている効果音（`pinpon`・`chime`・`fanfare`・`boo`）。画面が、その場で作る |
| `BUILT_IN_SOUND_EFFECT_NAMES` | — | その名前（ピンポン・チャイム・ファンファーレ・ブッブー） |
| `soundEffectIdSchema` | — | 効果音の id（初めからの物は名前、入れた物は uuid） |
| `SOUND_EFFECT_NAME_MAX`・`soundEffectNameSchema` | — | 効果音の名前（1〜20 字） |
| `SOUND_EFFECT_MAX_COUNT` | — | 入れられる効果音の数の上限（30。初めからの物は数えない） |
| `soundEffectSchema` | `SoundEffect` | 効果音（`built-in` か `file`）。合図 `soundEffect` にも入る |
| `soundEffectListResponseSchema` | `SoundEffectListResponse` | `GET /api/sounds/effects` |
| `soundEffectResponseSchema` | `SoundEffectResponse` | `POST /api/sounds/effects?name=<名前>` の返事（本文は、音そのもの） |
| `addSoundEffectQuerySchema` | — | その問い（`name`） |
| `playSoundEffectRequestSchema` | `PlaySoundEffectRequest` | `POST /api/sounds/effects/:id/play` の本文（`roomId` か `deviceId`） |
| `playSoundEffectResponseSchema` | `PlaySoundEffectResponse` | その返事（`played`＝鳴らしたタブレットの数） |
| `soundEffectSenderSchema` | `SoundEffectSender` | 鳴らした人・端末（`kind`・`name`）。合図 `soundEffect` の `from` |

### `cameras.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `cameraNameSchema` | — | カメラの名前（1〜40 字） |
| `cameraEntityIdSchema` | — | HA のカメラのエンティティ（`camera.` で始まる、255 字まで） |
| `cameraSchema` | `Camera` | 部屋に置いたカメラ（`id`・`name`・`roomId`・`entityId`・`available`・`panTilt`・`panTiltHome`・`createdAt`） |
| `createCameraRequestSchema` | `CreateCameraRequest` | `POST /api/cameras` の本文 |
| `updateCameraRequestSchema` | `UpdateCameraRequest` | `PATCH /api/cameras/:id` の本文（変える物だけ） |
| `cameraListResponseSchema`・`cameraResponseSchema` | `CameraListResponse`・`CameraResponse` | `GET /api/cameras` と、作る・変える操作の返事 |
| `CAMERA_PAN_TILT_DIRECTIONS`・`cameraPanTiltDirectionSchema` | `CameraPanTiltDirection` | 首振りの向き（`left`・`right`・`up`・`down`） |
| `cameraPanTiltMoveSchema` | `CameraPanTiltMove` | 向きか、`home`（元の向きへ戻す。`panTiltHome` のカメラだけ） |
| `cameraPanTiltRequestSchema` | `CameraPanTiltRequest` | `POST /api/cameras/:id/pan-tilt` の本文（`direction`） |
| `HOME_ASSISTANT_STATUSES`・`homeAssistantStatusSchema` | `HomeAssistantStatus` | api と HA のつながり（`unconfigured`・`connecting`・`connected`・`auth_failed`・`unreachable`） |
| `cameraSourceSchema` | `CameraSource` | HA にあるカメラ（`entityId`・`name`・`available`・`cameraId`） |
| `homeAssistantDeviceSchema` | `HomeAssistantDevice` | HA にある、カメラも照明もスイッチも無い機器（`id`・`name`・`detail`）。一覧に、置けない物として出す（照明とスイッチは `GET /api/switches/sources` で出る） |
| `cameraSourcesResponseSchema` | `CameraSourcesResponse` | `GET /api/cameras/sources`（管理者だけ。`status`・`sources`・`otherDevices`） |
| `iceCandidateSchema` | `IceCandidate` | WebRTC の ICE の候補（ブラウザの `RTCIceCandidateInit` と同じ形） |
| `CAMERA_SDP_MAX_LENGTH` | — | SDP の長さの上限（64 KiB） |
| `cameraOfferRequestSchema` | — | `POST /api/cameras/:id/webrtc` の本文（`offer`＝候補を入れた SDP） |
| `cameraSignalSchema` | `CameraSignal` | その答えの流れ（NDJSON）の 1 行: `answer`・`candidate`・`error` |
| `encodeCameraSignal` | — | 流れの 1 行に直す（api が使う） |
| `CameraSignalReader` | — | 届いた字を、行ごとの合図に分ける（画面が使う）。ちぎれて届いた行は、次に届くまで持つ。読めない行・知らない種類の行・空の行は飛ばす |

### `switches.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `SWITCH_KINDS`・`switchKindSchema` | `SwitchKind` | 置ける物の種類（`light`・`switch`。HA のドメイン） |
| `switchNameSchema` | — | 照明・スイッチの名前（1〜40 字） |
| `switchEntityIdSchema` | — | HA の照明かスイッチのエンティティ（`light.`・`switch.` で始まる、255 字まで） |
| `switchKindOf` | — | エンティティから種類を出す |
| `switchSchema` | `Switch` | 部屋に置いた照明・スイッチ（`id`・`name`・`roomId`・`entityId`・`kind`・`available`・`on`・`unavailableReason`・`createdAt`）。`unavailableReason` は、操作できない訳（`home_assistant`＝api が HA につながっていない、`entity`＝HA が使えないと言っている。操作できる時は `null`。型は `SwitchUnavailableReason`）。画面が、押せない訳を言葉で言うため |
| `createSwitchRequestSchema` | `CreateSwitchRequest` | `POST /api/switches` の本文 |
| `updateSwitchRequestSchema` | `UpdateSwitchRequest` | `PATCH /api/switches/:id` の本文（名前・部屋。変える物だけ） |
| `switchStateRequestSchema` | `SwitchStateRequest` | `POST /api/switches/:id/state` の本文（`on`） |
| `switchListResponseSchema`・`switchResponseSchema` | `SwitchListResponse`・`SwitchResponse` | `GET /api/switches` と、作る・変える・点ける・消す操作の返事 |
| `switchSourceSchema` | `SwitchSource` | HA にある照明かスイッチ（`entityId`・`name`・`kind`・`available`・`switchId`） |
| `switchSourcesResponseSchema` | `SwitchSourcesResponse` | `GET /api/switches/sources`（管理者だけ。`status`・`sources`） |

### `car.ts`

api の `car` モジュール（[car](../api/modules/car.md)）と、その画面の約束。

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `CAR_STATES`・`carStateSchema` | `CarState` | 様子（`home`＝ある・`away`＝ない・`unknown`＝分からない） |
| `CAR_LABELS`・`carLabelSchema` | `CarLabel` | 見本の札（`home`＝車がある時・`away`＝ない時） |
| `CAR_REFERENCE_LIMIT` | — | 覚えられる見本の数（合わせて 20。越えると 409 `car_reference_limit`） |
| `carRegionSchema` | `CarRegion` | 見る範囲（`x`・`y`・`width`・`height`。絵の幅・高さに対する割合 0〜1。幅と高さは 0.05 から。絵からはみ出す物は断る） |
| `carSchema`・`carResponseSchema` | `Car`・`CarResponse` | `GET /api/car`（誰でも）。`enabled`（モデルが入れてあるか。`false` なら、画面に出さない）・`watching`（カメラを選び、「ある時」「ない時」の見本が 1 枚ずつはあるか）・`state`・`since`（その様子になった時。`unknown` の間は `null`）・`checkedAt`（最後に確かめた時） |
| `carReferenceSchema` | `CarReference` | 見本 1 枚（`id`・`label`・`createdAt`。絵は `GET /api/car/references/:id/picture`。特徴ベクトルは出さない） |
| `carCheckSchema` | `CarCheck` | 確かめた 1 回（`state`＝その 1 枚だけで決めた答え・`homeScore`・`awayScore`＝見本との近さ（コサイン。見本が無い側は `null`）・`at`） |
| `carWatchSchema`・`carWatchResponseSchema` | `CarWatch`・`CarWatchResponse` | `GET`・`PUT /api/car/watch`（管理者だけ）。`cameraId`・`region`（`null` は絵の全部）・`references`（古い順）・`lastCheck`・`modelName`（モデルが無ければ `null`） |
| `updateCarWatchRequestSchema` | `UpdateCarWatchRequest` | `PUT /api/car/watch` の本文（`cameraId`・`region`。どちらも `null` にできる。**変えると、見本は全部消える**） |
| `createCarReferenceRequestSchema`・`carReferenceResponseSchema` | `CreateCarReferenceRequest`・`CarReferenceResponse` | `POST /api/car/references` の本文（`label`。絵は、api が、その時のカメラの 1 枚を取る）と、その返事 |
| `carCheckResponseSchema` | `CarCheckResponse` | `POST /api/car/check`（管理者だけ。いま 1 度確かめて、その 1 枚の答えを返す。見張りの 1 回と同じに数えるので、同じ答えが 2 回続けば、様子も変わる） |

### `home.ts`

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `HOME_WIDGET_KINDS`・`homeWidgetKindSchema` | `HomeWidgetKind` | ホームに置ける物（`clock`・`weather`・`news`・`photos`・`now`） |
| `HOME_GRID` | — | ます目の数（12 列 × 8 行） |
| `HOME_WIDGET_MIN` | — | 置く物ごとの、いちばん小さい大きさ（ます） |
| `homeWidgetSchema` | `HomeWidget` | 置いてある物 1 つ（`kind`・`x`・`y`・`w`・`h`） |
| `homeWidgetsOverlap`・`homeLayoutProblem` | `HomeLayoutProblem` | 配置の検査（同じ物は 1 つまで・はみ出さない・小さすぎない・重ならない）。画面（つかんで動かす時）と、下の `homeLayoutSchema` が、同じ検査を使う |
| `homeLayoutSchema` | `HomeLayout` | ホームの配置（検査を通った並び） |
| `DEFAULT_HOME_LAYOUT` | — | 初めの配置 |
| `saveHomeLayoutRequestSchema` | `SaveHomeLayoutRequest` | `PUT /api/home/layout` の本文 |
| `WEATHER_PLACES` | `WeatherPlaceId` | 都道府県庁のある市（`id`・`name`・`pref`・緯度・経度）。地震の知らせを絞る都道府県（`quakePlace`）に使う（天気予報には、もう使わない。名前は前の版のまま） |
| `weatherSourceIdSchema` | — | 天気予報の出どころ（HA の天気のエンティティの id。`weather.` で始まる・255 字まで） |
| `newsSourceIdSchema`・`newsSourcesSchema`・`NEWS_SOURCES_MAX` | — | ニュースのフィード（HA の feedreader の `event.*` のエンティティの id。255 字まで）の並び（10 まで・同じ物は 1 つ・選んだ順） |
| `QUAKE_SCOPES`・`quakeScopeSchema` | `QuakeScope` | 地震の知らせを、どこの物まで受けるか（`off`・`area`・`all`） |
| `QUAKE_SCALES`・`quakeScaleWord`・`quakeInfoMinScaleSchema` | — | 震度の数（P2P地震情報と同じ。10＝震度 1 … 70＝震度 7）と、言葉への直し方、地震情報を知らせる下限 |
| `QUAKE_ALARM_SOUNDS`・`quakeAlarmSoundSchema`・`DEFAULT_QUAKE_ALARM_SOUND`・`quakeAlarmChoiceSchema` | `QuakeAlarmSound`・`QuakeAlarmChoice` | 緊急地震速報の音（comu の音 4 つ。初めは `two-tone`）と、選び方（そのどれか、または `custom`＝家の音の `alarm` に入れたファイル） |
| `homePhotoSecondsSchema`・`DEFAULT_HOME_PHOTO_SECONDS` | — | 写真立ての、1 枚を出しておく秒数（5〜3600。初めは 20） |
| `HOME_PHOTO_TYPES`・`HOME_PHOTO_MAX_BYTES`・`HOME_PHOTO_MAX_COUNT` | — | 写真の形式（PNG・JPEG・WebP）・上限（2 MB）・枚数の上限（30） |
| `updateHomeSettingsRequestSchema` | `UpdateHomeSettingsRequest` | `PATCH /api/home/settings` の本文（変える物だけ。天気は `weatherSource`、ニュースは `newsSources`） |
| `homeSchema`・`homeResponseSchema` | `Home`・`HomeResponse` | `GET /api/home` と、変える操作の返事（`layout`・`settings`・`photos`）。種類や id は、ここでは字のまま受ける |
| `knownHomeWidgets` | — | 配置のうち、この画面が知っている物だけを返す（新しい api が、知らない物を足しても、古い画面が壊れない） |
| `weatherResponseSchema` | `WeatherResponse`・`Weather` | `GET /api/home/weather`。天気の種類は、WMO の番号（`code`。api が HA の言葉から直す。知らない物は -1）のまま（言葉と絵は、画面が決める） |
| `weatherSourcesResponseSchema` | `WeatherSourcesResponse` | `GET /api/home/weather/sources`（管理者だけ）。`homeAssistant`（HA とのつながり。`cameras.ts` の `homeAssistantStatusSchema`）と、HA にある天気（`id`・`name`・`available`） |
| `newsSourcesResponseSchema` | `NewsSourcesResponse` | `GET /api/home/news/sources`（管理者だけ）。形は `weatherSourcesResponseSchema` と同じ（HA にあるフィード） |
| `newsResponseSchema` | `NewsResponse`・`News` | `GET /api/home/news`。HA から届いて api が覚えた見出し（`sourceName` は「Home Assistant」・`topic` はフィードの名前・まだ届いていなければ `items` は空） |
| `homeAlertSchema` | `HomeAlert` | 地震の知らせ（`eew`＝緊急地震速報、`quake`＝地震情報）。合図 `alert` に入る |

### `quake.ts`

地震の知らせを、タブレット（`apps/web/src/alerts/useQuakeFeed.ts`）と api の `home`（[home](../api/modules/home.md)）が、同じ読み方で絞るための物（2026-12-02 に、api から移した）。

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `toAlert(raw, settings, now?)` | `HomeAlert \| null` | P2P地震情報から届いた 1 つを、画面に出す知らせにする。家に関わらない物・知らない物・訓練は `null` |
| `quakeIdOf(raw)` | `string \| null` | 知らせになりうる種類（緊急地震速報 556・地震情報 551）なら、その id（`_id` か `id`）。ほかは `null`（タブレットは、`null` の物を api に渡さない） |
| `parseJst(text)` | `string \| null` | P2P地震情報の日本の時刻を ISO 8601 に |
| `quakeScopeOf(value)`・`quakeSettingsOf(settings)` | `QuakeScope`・`QuakeSettings` | DB の値・ホームの設定（`GET /api/home` の `settings`）から、絞り込みに使う設定を作る。知らない値は、知らせない側に倒す |
| `QUAKE_MESSAGE_MAX_BYTES` | — | タブレットが渡す 1 つの大きさの上限（64 KB） |
| `quakeRelayRequestSchema` | `QuakeRelayRequest` | `POST /api/home/quake` の本文（`{ message }`。中身は信じず、api が絞り直す。端末だけ） |
| `quakeSourceResponseSchema` | `QuakeSourceResponse` | `GET /api/home/quake` の返事（`{ quake: { url } }`。受けない設定の間は `null`。端末だけ） |

試験は、api の `apps/api/src/modules/home/quake.test.ts`（shared には、試験の道具が無い）。

### `llm.ts`

api の `llm` モジュール（[llm](../api/modules/llm.md)）と、管理の「部屋の絵を作る」（[管理の操作](../web/manage.md)）の約束。

| 出している物 | 型 | 使う所 |
| --- | --- | --- |
| `ROOM_PICTURE_COUNT` | — | 1 度に作る、絵の候補の数（4） |
| `LLM_REQUESTS_PER_HOUR` | — | 絵を頼める回数（家じゅうで、1 時間に 20 回。越えると 429 `llm_too_many`） |
| `ROOM_PICTURE_HINT_MAX` | — | 希望（どんな絵にするか）の長さの上限（60 字）。画面の欄の `maxLength` も、これ |
| `ROOM_PICTURE_SVG_MAX` | — | 絵 1 枚（SVG）の長さの上限（20,000 字） |
| `llmStatusResponseSchema` | `LlmStatusResponse` | `GET /api/llm`（`{ llm: { available } }`。接続先が入れてあるか） |
| `roomPicturesRequestSchema` | `RoomPicturesRequest` | `POST /api/llm/room-pictures` の本文（`name` は `roomNameSchema`、`hint` は、前後の空白を落として 60 字まで。無くてよい） |
| `roomPictureSchema` | `RoomPicture` | 絵 1 枚（`svg`。api が、決まった要素と属性だけで組み直した物。画面は、`<img>` でだけ見せる） |
| `roomPicturesResponseSchema` | `RoomPicturesResponse` | その返事（`pictures` は 1〜4 枚） |
| `homeLayoutProposalsRequestSchema` | `HomeLayoutProposalsRequest` | `POST /api/llm/home-layouts` の本文（`hint?`。`HOME_LAYOUT_HINT_MAX`＝60 字まで） |
| `homeLayoutProposalsResponseSchema` | `HomeLayoutProposalsResponse` | その返事（`layouts` は 1〜`HOME_LAYOUT_PROPOSAL_COUNT`＝3 つ。どれも `homeLayoutSchema` に合う） |

### `tablet.ts`

| 出している物 | 使う所 |
| --- | --- |
| `TABLET_APP_ORIGIN`（`https://localhost`） | APK の中の 1 枚のページの origin。api は、`GET /api/health` だけ、ここからの呼び出しを CORS で許す（`apps/api/src/app.ts`）。e2e も、同じ URL でそのページを開く |
| `TABLET_APP_USER_AGENT`（`ComuTablet`） | アプリが、ブラウザの名乗りの後ろに足す印の名前。`apps/tablet/scripts/apk.ts` が書く |
| `tabletAppBuildOf(userAgent)` | 名乗りから、アプリの版と作った時を読む（アプリでなければ `null`）。画面の `apps/web/src/tablet-app.ts` と、api の `devices`（端末の `appVersion` を覚える）が使う |
| `TABLET_APP_MIN_VERSION`（いまは `0.1.0`） | 画面が動くのに要る、アプリのいちばん古い版。画面が、新しいプラグイン（APK の中の物）を使い始めた時に上げる |
| `compareAppVersions(a, b)`・`isTabletAppOutdated(version, minimum?)` | 版（`1.2.3` の形）を比べる（比べられない版は `null`）。要る版より古いか（版が分からない時は、古いと言わない） |

## 動き

- **api の側**: 本文・問い・道の中の値は、ルートの入口で `validate("json", <スキーマ>)`（`apps/api/src/platform/http.ts`。中は `@hono/zod-validator`）に通す。返事は、`c.json({ … } satisfies <返事の型>)` と書いて、形がずれたら型の検査で止まるようにする。
- **画面の側**: api は、Hono の RPC クライアント（`apps/web/src/api.ts` の `hc<AppType>`）で呼ぶ。道と返事の型は、api の定義（`AppType`）から来る。ここの型は、部品の props や、送る本文を作る所で使う。失敗の返事は `errorResponseSchema` で読む。
- **合図**: 画面は、届いた JSON を `realtimeServerMessageSchema.safeParse` で確かめ、通らない物は捨てる（`apps/web/src/realtime/client.ts`）。
- **カメラの映像のつなぎ**: api が `encodeCameraSignal` で 1 行ずつ書き、画面が `CameraSignalReader` で読む。両方が同じファイルの関数を使うので、行の形がずれない。

## 決まりと、その訳

- **api と web で共有する型とスキーマは、ここに置く**（`CLAUDE.md` の決まり）。api の中だけ・画面の中だけで使う型は、ここに置かない。モジュールの境目（`index.ts` と、ここ）は、作業を分ける前に司令塔が決める。
- **古い画面と、新しい api が、同時に動く。** サーバーに新しい版を出しても、人のブラウザは、読み込み直すまで前の画面のまま（タブレットは、自分で読み込み直す）。だから:
  - **返事に足す物は `optional` にする**（`deviceSchema` の `tapSound`・`callVolume`、`hello` の `onlineUserIds`・`webBuild`、`homeSchema` の `quakePlace` など）。
  - **種類が増えそうな所は、返事では字のまま受ける**（`homeSchema` の `kind`・`quakeScope`）。知らない物は、画面が出さない（`knownHomeWidgets`）。
  - **知らない合図・知らない行は、捨てる**（`changed` の知らない `topic`、`cameraSignalSchema` の知らない `type`）。壊れずに、その働きが無いだけになる。
  - 本文（画面 → api）は、きびしく確かめてよい（古い画面が、新しい本文を送ることは無い）。
- **秒数・上限・選べる物の一覧は、ここの定数を使う。** api と画面で別々に書くと、片方だけ変えて、ずれる（例: 画面が 2 MB まで縮めたのに、api が断る）。
- **環境に寄った API を使わない。** Bun・ブラウザ・Node（Playwright）の全部から読む。依存は `zod` だけにする。
- **秘密を入れない。** ここは、画面にも配られる。トークンや鍵の値を、定数として書かない。
- **人の情報は、要る分だけ。** `personSchema` は `id` と `name` だけ（タブレットの画面にも出るため）。カメラは、HA のエンティティの属性（`access_token` など）を、形に入れない。
- **一覧を足す時は、`changed` の `topic` も足す**（`realtime.ts`）。api の `realtime` と、画面の `apps/web/src/realtime/` も、同じ変更で足す。

### 約束を足す・変える時の順番

1. `src/<分野>.ts` に、スキーマと型を足す（新しい分野なら、ファイルを作って `src/index.ts` に `export *` を足す）。スキーマの上に、どの道の本文か・返事か、断る時のコードは何かを、説明として書く。
2. api のルートで、本文は `validate(…)`、返事は `satisfies` で使う。
3. 画面で、型を使う。
4. 前からある返事に足す時は、`optional` にする（上の訳）。
5. `bun run typecheck`（api・web・shared の全部の型が合うか）と、`bun run test`。
6. このページの表に足す。

## 試験

- `packages/shared` には、試験のファイルは無い（`package.json` に `test` も無い）。`bun run typecheck` が、型を確かめる。
- 中の関数は、使う側の試験が通している: `tabletAppBuildOf`・`compareAppVersions`・`isTabletAppOutdated` は `apps/web/src/web-build.test.ts`。スキーマは、api の各モジュールの試験（本文を断る・返事の形）と、e2e が、通しで確かめる。

## つながり

- [api の全体](../api/README.md) — 道（URL）の一覧。本文と返事の形は、このページ
- [土台](../api/platform.md) — `validate`（`platform/http.ts`）・送り主（`platform/principal.ts`）
- api のモジュール: [auth](../api/modules/auth.md)・[devices](../api/modules/devices.md)・[rooms](../api/modules/rooms.md)・[sounds](../api/modules/sounds.md)・[realtime](../api/modules/realtime.md)・[calls](../api/modules/calls.md)・[cameras](../api/modules/cameras.md)・[home](../api/modules/home.md)・[car](../api/modules/car.md)
- [web の全体](../web/README.md) — `api.ts`（RPC クライアント）
- [合図の受け取り](../web/realtime.md) — 合図の読み方
- [タブレットのアプリ](../tablet/README.md) — `tablet.ts` の使い道

## まだの事

- **Home Assistant を窓口にする載せ替え**（2026-12-01 に決まった → [開発計画](../plan.md#9-決まったこと決めてほしいこと)）。天気は済んだ（`weatherSource`・`weatherSourcesResponseSchema`）。`NEWS_SOURCES`（Google ニュースの分野）は、api が Google ニュースへ直につなぐ前提の形で、ニュースを載せ替える時に変わる。
- 使われていない定数がある（2026-12-01 に、`apps/` の中を名前で探した限り）: `ROOM_IMAGE_TYPES`・`SOUND_TYPES`・`HOME_PHOTO_TYPES`・`QUAKE_SCOPES`・`CAMERA_PAN_TILT_DIRECTIONS`・`HOME_ASSISTANT_STATUSES`・`CAMERA_SDP_MAX_LENGTH` は、このパッケージの中（スキーマや型を作る所）でしか使っていない。形式の確かめを api がどこでしているかは、各モジュールのページを見る。
