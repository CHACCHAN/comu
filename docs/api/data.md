# データ（`apps/api/prisma/` と Redis）

> api が持つデータの全部。PostgreSQL の表（`schema.prisma` と migration）と、Redis の鍵。
> 残す物は PostgreSQL、消えてよい物は Redis に置く。どの表・どの鍵にも、持ち主のモジュールがある。

## 役目

- **PostgreSQL**: 残す物。利用者・部屋・端末・カメラ・通話の記録・管理者が入れたファイル（画像・音・写真）・ホームの画面の設定。
- **Redis**: 消えてよい物。ログインのセッション・ログインの途中の状態・ペアリングの番号・WebSocket の切符・在席・複数の api の間の合図・地震の知らせの「もう送った」の印。Redis を空にしても、ログインとペアリングをやり直せば、元に戻る。

受け持たない事:

- カメラそのもの（IP・アカウント・映像）は Home Assistant が持つ。comu には、HA のエンティティの名前（`camera.*`）だけを置く。
- 映像・音声は、どこにも残さない（録画・録音は無い）。

## 中身

| 場所 | すること |
| --- | --- |
| `apps/api/prisma/schema.prisma` | 表の形（モデル）。モデルの上の `///` に、持ち主のモジュールを書く |
| `apps/api/prisma/migrations/<時刻>_<名前>/migration.sql` | DB を変える SQL（Prisma が作る。手で直さない）。下の一覧 |
| `apps/api/prisma/migrations/migration_lock.toml` | Prisma が書く（provider は `postgresql`）。手で直さない |
| `apps/api/prisma7.config.ts` | Prisma の CLI の設定。schema は `prisma/schema.prisma`、migration は `prisma/migrations`、接続先は `process.env.DATABASE_URL` |
| `apps/api/src/generated/prisma/` | `prisma generate` が作る client（`schema.prisma` の `generator client` の `output`）。git には入れない |
| `apps/api/src/platform/db.ts`・`redis.ts` | つながり（`db`・`redis`）。→ [土台](platform.md) |

設定ファイルの名前は `prisma.config.ts` ではなく **`prisma7.config.ts`**。Prisma 7 の CLI は、`apps/api` の中で走らせると、この名前を自分で見つける（スクリプトは `--config` を付けていない）。`generator client` は `provider = "prisma-client"`・`runtime = "bun"`。

## 外との約束

### 表（`schema.prisma`）

共通の形: `id` は UUID v7（`@default(uuid(7))`。作った順に並ぶ）。時刻は `timestamptz(3)`。表の名前は `@@map` で、複数形のスネークケースにしてある（列の名前は、モデルのまま＝`createdAt` など）。

| モデル（表） | 持ち主 | 何か |
| --- | --- | --- |
| `User`（`users`） | `auth` | OIDC でログインした利用者 |
| `Room`（`rooms`） | `rooms` | 端末とカメラを置く部屋 |
| `RoomImage`（`room_images`） | `rooms` | 部屋のカードに出す画像（1 部屋に 1 枚） |
| `Sound`（`sounds`） | `sounds` | 管理者が入れた、家の音（呼び出し音など） |
| `SoundEffect`（`sound_effects`） | `sounds` | サウンドパネルの効果音のうち、管理者が入れた物 |
| `HomeBoard`（`home_board`） | `home` | ホームの画面の配置と設定（行は 1 つだけ） |
| `HomePhoto`（`home_photos`） | `home` | ホームの写真立てに出す写真 |
| `Device`（`devices`） | `devices` | ペアリング済みの端末（タブレット） |
| `Camera`（`cameras`） | `cameras` | 部屋に置いたカメラ（HA のエンティティ） |
| `Switch`（`switches`） | `switches` | 部屋に置いた照明とスイッチ（HA のエンティティ） |
| `CarWatch`（`car_watch`） | `car` | 「車が家にあるか」を、どのカメラの、どの範囲で見るかと、いまの様子（行は 1 つだけ） |
| `CarReference`（`car_references`） | `car` | 覚えた見本（「車がある時」「ない時」の絵の、特徴ベクトルと小さな絵） |
| `Call`（`calls`） | `calls` | 通話 1 回 |
| `CallParticipant`（`call_participants`） | `calls` | 通話の中の 1 人（1 台） |

`homeassistant`・`realtime`・`llm`・`vision` は、表を持たない。

#### `User`（持ち主: `auth`）

| 列 | 何か |
| --- | --- |
| `oidcSubject`（一意） | IdP が決める利用者の ID（ID トークンの `sub`）。同じ人かどうかは、これで決める |
| `name`・`email` | IdP から来た名前とメール（メールは無くてよい） |
| `isAdmin` | 最後のログインの時に、IdP のグループ（`OIDC_ADMIN_GROUP`）から決めた値 |
| `lastLoginAt` | 最後にログインした時 |

ログインのたびに、IdP のいまの値で書き直す（upsert）。パスワードやトークンは、持たない。

#### `Room`・`RoomImage`（持ち主: `rooms`）

| 列 | 何か |
| --- | --- |
| `Room.name`（一意） | 部屋の名前。同じ名前は作れない（DB の制約が断る → 409 `room_name_taken`） |
| `RoomImage.roomId`（主キー） | 部屋の id。1 部屋に 1 枚なので、これが主キー |
| `RoomImage.contentType`・`bytes` | 中身の先頭のバイトから見分けた形式と、画像そのもの |
| `RoomImage.updatedAt` | 画像の「版」の元（入れ替えると変わる） |

- `RoomImage` → `Room` は `onDelete: Cascade`（部屋を消すと、画像も消える）。
- `Room` には `devices`・`cameras`・`switches`・`image` の関連が書いてあるが、**`devices`・`cameras`・`switches` は外部キーのためだけ**。`rooms` のコードからは辿らない（辿ると、ほかのモジュールの表を読むことになる）。

#### `Sound`・`SoundEffect`（持ち主: `sounds`）

| 列 | 何か |
| --- | --- |
| `Sound.slot`（主キー） | どの音か（`packages/shared` の `SOUND_SLOTS`: `ring`・`ringback`・`auto-answer`・`broadcast`・`end`・`alarm`） |
| `Sound.contentType`・`bytes`・`updatedAt` | 形式・音そのもの・版の元 |
| `SoundEffect.name` | 画面に出る名前（管理者が付ける） |
| `SoundEffect.contentType`・`bytes`・`updatedAt` | 形式・音そのもの・版の元 |
| `SoundEffect.createdAt` | 一覧の並び（入れた順） |

行の無い `slot` は、画面が、初めから入っている音を鳴らす（初めの音は、DB には無い）。初めから入っている効果音（`pinpon`・`chime`・`fanfare`・`boo`）も、画面がその場で作るので、行は無い。

#### `HomeBoard`・`HomePhoto`（持ち主: `home`）

| 列 | 何か |
| --- | --- |
| `HomeBoard.id` | いつも `1`（家じゅうで同じ配置なので、行は 1 つ） |
| `layout`（JSON） | 置いてある物の並び（`packages/shared` の `homeLayoutSchema`） |
| `weatherSource` | 天気予報の出どころ（Home Assistant の天気のエンティティの id。`weather.…`）。`NULL` は、選んでいない（天気予報を出さない） |
| `newsSources` | ニュースのフィード（HA の feedreader の `event.*` のエンティティの id の並び。選んだ順）。空は、出さない |
| `photoSeconds` | 写真立ての、1 枚を出しておく秒数（初めは 20） |
| `quakeScope` | 地震の知らせを、どこの物まで受けるか（`QUAKE_SCOPES`）。`off` は、受けない（家の外へ、つながない） |
| `quakeInfoMinScale` | 地震情報を知らせる、いちばん小さい震度。`NULL` は、知らせない |
| `quakePlace` | 地震の知らせを絞る都道府県（`WEATHER_PLACES` の id）。`NULL` は、決めていない（前の版の `weatherPlace` は、migration `20261202140000_home_weather_source` が、`NULL` の家に写してから消した） |
| `quakeAlarmSound` | 緊急地震速報の音（`QUAKE_ALARM_SOUNDS` の id か、`custom`＝家の音の `alarm`）。初めは `two-tone` |
| `HomePhoto.contentType`・`bytes`・`createdAt` | 形式・写真そのもの・入れた時 |

`home_board` に行が無い間は、初めの配置（`packages/shared` の `DEFAULT_HOME_LAYOUT`）。詳しくは [home](modules/home.md)。

#### `Device`（持ち主: `devices`）

| 列 | 何か |
| --- | --- |
| `name` | 端末の名前（管理者が、承認の時に付ける） |
| `roomId` → `Room`（`onDelete: Restrict`） | 置いてある部屋。**端末が残っている部屋は消せない** |
| `tokenHash`（一意） | 端末トークンの SHA-256（16 進）。トークンそのものは置かない |
| `autoAnswer` | 呼び出しに、人が出るのを待たずに出る（初めは `false`） |
| `dimAfterSeconds` | 誰も触らないまま、ディスプレイを暗くするまでの秒数（初めは 180）。`NULL` は、暗くしない |
| `dimBrightness` | 暗くした時の明るさ（%。初めは 1） |
| `tapSound` | 画面のボタンを押した時に、音を鳴らす（初めは `true`） |
| `callVolume` | 通話の音量（%。初めは 80）。アプリ（APK）が、通話が始まった時に合わせる |
| `appVersion` | 端末のアプリ（APK）が名乗った版（User-Agent の `ComuTablet/<版>`）。`NULL` は、まだ名乗っていない（ブラウザで開いている・古いアプリ）。違う版で来た時に書き直し、消さない |
| `lastSeenAt` | 最後につながった時（端末トークンで api を呼んだ時に、60 秒に 1 度まで書く。最後の WebSocket が切れた時にも書く） |

`room` の関連は、外部キーのためだけ（`devices` のコードからは辿らない。「その部屋があるか」は、外部キーが断った時のエラー `P2003` で知る）。

#### `Camera`（持ち主: `cameras`）

| 列 | 何か |
| --- | --- |
| `name` | 画面に出る名前 |
| `roomId` → `Room`（`onDelete: Restrict`） | 置いてある部屋。**カメラが残っている部屋は消せない** |
| `entityId`（一意） | Home Assistant のカメラのエンティティ（`camera.living_room` など）。一意なので、1 台のカメラは 1 つの部屋にだけ置ける |

カメラのパスワード・IP は、ここには無い（HA が持つ）。`carWatch` の関連は、`car_watch.cameraId` の外部キーのためだけ（`cameras` のコードからは辿らない）。

#### `CarWatch`（持ち主: `car`）

家に 1 つなので、行は 1 つだけ（`id` は `1` に決め打ち）。行が無い間は、カメラを選んでいない。

| 列 | 何か |
| --- | --- |
| `cameraId` → `Camera`（`onDelete: SetNull`） | 見るカメラ。**カメラを消すと `NULL` になる**（`car` は、`cameras.changed` か、次に確かめる時に気づいて、見本を消し、様子を `unknown` に戻す） |
| `regionX`・`regionY`・`regionWidth`・`regionHeight` | 見る範囲（絵の幅・高さに対する割合 0〜1）。4 つとも `NULL` なら、絵の全部 |
| `state`・`stateSince` | いまの様子（`home`・`away`・`unknown`）と、そうなった時（`unknown` の間は `NULL`） |
| `pendingState`・`pendingCount` | いまの様子と違う答えが続いている数と、その答え（2 回続いたら、様子を変える） |
| `failCount` | 絵か特徴を取れなかったのが続いている数（3 回続いたら `unknown`） |
| `lastState`・`lastHomeScore`・`lastAwayScore`・`lastCheckedAt` | 最後に確かめた 1 回の答え（その 1 枚だけで決めた物）と、見本との近さ（コサイン）・その時 |

#### `CarReference`（持ち主: `car`）

| 列 | 何か |
| --- | --- |
| `label` | `home`（車がある時）か `away`（ない時）。索引がある |
| `embedding` | 絵の特徴ベクトル（`real[]`。長さ 1 に直した物。DINOv3 ViT-S/16 なら 384 個） |
| `modelName` | 特徴を取ったモデルの名前。いまのモデルと違う見本は、比べられないので、`car` が消す |
| `thumbnail` | 見た範囲の小さな絵（JPEG。長い辺が 320px まで）。管理者が、何を覚えたかを確かめる |

合わせて 20 枚まで（`packages/shared` の `CAR_REFERENCE_LIMIT`）。カメラか範囲を変えると、全部消す。詳しくは [car](modules/car.md)。

#### `Switch`（持ち主: `switches`）

| 列 | 何か |
| --- | --- |
| `name` | 画面に出る名前 |
| `roomId` → `Room`（`onDelete: Restrict`） | 置いてある部屋。**照明やスイッチが残っている部屋は消せない** |
| `entityId`（一意） | Home Assistant の照明かスイッチのエンティティ（`light.living_room`・`switch.fan` など）。1 つの物は、1 つの部屋にだけ置ける |

点いているか・使えるかは、ここには置かない（HA に尋ねる）。詳しくは [switches](modules/switches.md)。

#### `Call`・`CallParticipant`（持ち主: `calls`）

| 列 | 何か |
| --- | --- |
| `Call.id` | 通話の id。**LiveKit の部屋の名前は、この id** |
| `kind` | `call`（双方向）か `broadcast`（放送） |
| `status` | `ringing` → `active` → `ended` |
| `endReason` | `hung_up`・`cancelled`・`declined`・`no_answer`・`failed`（終わるまでは `NULL`） |
| `ringUntil` | この時刻までに誰も出なければ、出なかった通話として終える |
| `answeredAt`・`endedAt` | 誰かが出た時・終わった時 |
| `CallParticipant.id` | **LiveKit の中での名乗り（identity）は、この id** |
| `callId` → `Call`（`onDelete: Cascade`） | どの通話か |
| `role` | `caller`（かけた側）か `callee`（呼ばれた側） |
| `deviceId`・`userId` | 端末か利用者の、どちらか一方。**外部キーにはしない**（端末や利用者が消されても、通話の記録は残す） |
| `name`・`roomId`・`roomName` | 通話を始めた時の**写し**（後で名前や部屋が変わっても、記録は変えない） |
| `state` | `ringing`・`joined`・`declined`・`missed`・`left` |
| `autoJoin` | 人が出るのを待たずに入る（放送、または自動応答の端末） |
| `joinedAt`・`leftAt` | 入った時・外れた時 |
| `dismissedAt` | 出られなかった呼び出し（`missed`）を、受けた側が「見ました」で片付けた時 |

索引: `calls(status)`、`call_participants(callId)`・`(deviceId, state)`・`(userId, state)`。詳しくは [calls](modules/calls.md)。

#### 表どうしのつながり

```mermaid
erDiagram
  rooms ||--o| room_images : "1 部屋に 1 枚（Cascade）"
  rooms ||--o{ devices : "roomId（Restrict）"
  rooms ||--o{ cameras : "roomId（Restrict）"
  rooms ||--o{ switches : "roomId（Restrict）"
  cameras ||--o| car_watch : "cameraId（SetNull）"
  calls ||--o{ call_participants : "callId（Cascade）"
  users
  sounds
  sound_effects
  home_board
  home_photos
  car_references
```

- `call_participants.deviceId`・`userId`・`roomId` は、ただの UUID（外部キーではない）。
- モジュールをまたぐ外部キーは `devices.roomId`・`cameras.roomId`・`switches.roomId` と、`car_watch.cameraId` の 4 つだけ。初めの 3 つは `Restrict` で、`rooms` は「消せなかった」（`P2003`）を 409 `room_in_use` にして返す。`car_watch.cameraId` だけは `SetNull`（車を見ているカメラも、消せる。`car` が後から片付ける）。

### migration の一覧

| ディレクトリ | した事 |
| --- | --- |
| `20261126053537_init` | `rooms` を作る（名前は一意） |
| `20261126054938_users_devices` | `users`（`oidcSubject` は一意）と `devices`（`tokenHash` は一意・`roomId` は `rooms` への外部キー・Restrict）を作る |
| `20261126080137_calls` | 通話の enum（`CallKind`・`CallStatus`・`CallEndReason`・`CallRole`・`CallParticipantState`）と、`calls`・`call_participants` を作る。`devices` に `autoAnswer` を足す |
| `20261126145456_device_display` | `devices` に `dimAfterSeconds`（初めは 180）・`dimBrightness`（初めは 1）を足す |
| `20261126154239_room_images` | `room_images` を作る（`rooms` への外部キー・Cascade） |
| `20261126160801_sounds` | `sounds` を作る（主キーは `slot`） |
| `20261128134436_home_board` | `home_board`・`home_photos` を作る。`devices` に `tapSound` を足す |
| `20261128135630_home_news_topics_quake` | `home_board` の `newsSource` を消し、`newsTopics`（並び）・`quakeInfoMinScale`・`quakeScope` を足す |
| `20261128151935_home_quake_place_alarm_sound` | `home_board` に `quakeAlarmSound`・`quakePlace` を足す |
| `20261130065344_sound_effects_call_volume` | `sound_effects` を作る。`devices` に `callVolume`（初めは 80）を足す |
| `20261130105903_home_assistant_cameras` | `cameras` を作る（`entityId` は一意・`roomId` は `rooms` への外部キー・Restrict） |
| `20261130161113_missed_call_dismissed` | `call_participants` に `dismissedAt` を足す |
| `20261202120000_device_app_version` | `devices` に `appVersion` を足す |
| `20261202130000_switches` | `switches` を作る（`entityId` は一意・`roomId` は `rooms` への外部キー・Restrict） |
| `20261202140000_home_weather_source` | `home_board` に `weatherSource` を足し、`weatherPlace` を消す（`quakePlace` が `NULL` の家には、先に写す） |
| `20261202140100_home_news_sources` | `home_board` に `newsSources`（並び）を足し、`newsTopics` を消す（Google ニュースの分野は、HA のフィードに写せないので、選び直し） |
| `20261213064743_car` | `car_watch`（`cameraId` は `cameras` への外部キー・SetNull）と `car_references`（`embedding` は `real[]`・`label` に索引）を作る |

### Redis の鍵

全部の鍵は、モジュールの名前で始まる（`auth:`・`devices:`・`realtime:`・`home:`・`llm:`・`car:`）。`calls`・`cameras`・`homeassistant`・`rooms`・`sounds`・`switches`・`vision` は、Redis を使わない。

| 鍵 | 型 | 中身 | 期限 | 持ち主（ファイル） |
| --- | --- | --- | --- | --- |
| `auth:session:<Cookie の値の SHA-256>` | 文字列 | 利用者（`userPrincipalSchema` の JSON） | 30 日。使うたびに延びる（`GETEX`） | `auth`（`session.ts`） |
| `auth:login:<state の SHA-256>` | 文字列 | ログインの途中の状態の JSON: `codeVerifier`・`nonce`・`returnTo`・`browserHash`（ブラウザの印 `comu_login` の SHA-256） | 10 分。コールバックで 1 度読んで消す（`GETDEL`） | `auth`（`routes.ts`） |
| `devices:pairing:code:<番号 6 桁>` | 文字列 | ペアリングの秘密の SHA-256（番号の予約） | 600 秒（`PAIRING_TTL_SECONDS`）。受け取った後も、期限まで残る（同じ番号を、すぐ別のペアリングに出さないため） | `devices`（`pairing-store.ts`） |
| `devices:pairing:secret:<秘密の SHA-256>` | ハッシュ | `code`・`tokenHash`（端末トークンの SHA-256）・`state`（`pending`／`approving`／`approved`）・`deviceId`（承認の後） | 600 秒。タブレットが受け取ったら消す | `devices`（`pairing-store.ts`） |
| `devices:pairing:pending` | 集合 | 承認を待っている番号（上限 20 を数えるため） | 600 秒（始めるたびに付け直す） | `devices`（`pairing-store.ts`） |
| `realtime:ticket:<切符の SHA-256>` | 文字列 | 切符をもらった送り主（`principalSchema` の JSON） | 30 秒（`REALTIME_TICKET_TTL_SECONDS`）。使うと消える（`GETDEL`） | `realtime`（`ticket.ts`） |
| `realtime:presence:online` | ハッシュ | 相手 → 開いている WebSocket の数（全部の api の合計）。相手は、端末なら端末の id、人なら `user:<利用者の id>` | 無い | `realtime`（`presence.ts`） |
| `realtime:presence:instances` | 整列集合 | api（インスタンス）の id → 最後に「生きている」と書いた時（Redis の時計・ms） | 無い（止まる時に抜ける。落ちた api の分は、ほかの api が掃く） | `realtime`（`presence.ts`） |
| `realtime:presence:instance:<api の id>` | ハッシュ | 相手 → その api で開いている数 | 無い（同上） | `realtime`（`presence.ts`） |
| `realtime:revoked:<端末の id>` | 文字列 | `1`（消された端末の印。消される前にもらった切符を断るため） | 60 秒（切符の期限の 2 倍と、在席を書く間隔の 4 倍の、長い方） | `realtime`（`presence.ts`） |
| `home:quake:<知らせの id>` | 文字列 | `1`（同じ地震の知らせを、もう送った印。`SET … NX`） | 15 分 | `home`（`home.ts`） |
| `home:news:<フィードの event.* の id>` | ハッシュ | 項目は見出しの字、値は JSON（`title`・`topic`・`source`・`publishedAt`・`related`・`at`）。HA から届いた記事。フィードごとに 40 まで | 3 日（新しい記事が届くたびに延びる。3 日を過ぎた項目も、その時に消す） | `home`（`news.ts`） |
| `car:check` | 文字列 | `1`（「いま、この回の見張りを受け持つ api がいる」の印。`SET … NX PX`。api が複数あっても、1 回の見張りは 1 つだけが行う） | 見張りの間隔より 0.5 秒短い（`CAR_CHECK_SECONDS` × 1000 − 500 ms） | `car`（`routes.ts`） |
| `llm:requests:<時（1 時間ごとの番号）>` | 文字列（数） | その 1 時間に LLM へ頼んだ回数（家じゅうで。`INCR`）。上限（`LLM_REQUESTS_PER_HOUR`）を越えたら断る | 2 時間 | `llm`（`limit.ts`） |

pub/sub のチャンネル（鍵ではない）:

| チャンネル | 流れる物 | 持ち主 |
| --- | --- | --- |
| `realtime:db<DB の番号>:fanout` | `{ kind: "send", message, to?, only? }`（画面へ送る合図）と `{ kind: "revoke", deviceId }`（その端末の WebSocket を閉じる） | `realtime`（`subscriber.ts` の `channelName`・`hub.ts`） |

チャンネルの名前に **Redis の DB の番号**を入れる。pub/sub は、DB の番号で分かれない（`SELECT` しても、同じチャンネルは全部の番号に聞こえる）。開発（0 番）・試験（1 番〜）・e2e（15 番）は同じ Redis を使うので、名前で分けないと、互いの合図が混ざる。

Redis ではない物: 通話の「かける」を 1 つずつにする鍵 `comu:calls:start` は、PostgreSQL の勧告ロック（`pg_advisory_xact_lock`。`modules/calls/service.ts`）。

## 動き

### schema を変える

1. `apps/api/prisma/schema.prisma` を直す。新しいモデルには、上に `/// 持ち主: <モジュール>。…` を書く。
2. 直下で `bun run --filter '@comu/api' db:migrate`（`prisma migrate dev`）。名前を聞かれるので、した事が分かる名前を付ける。`prisma/migrations/<時刻>_<名前>/migration.sql` ができ、開発の DB に当たり、client（`src/generated/prisma/`）も作り直される。
3. できた `migration.sql` を読んで、思った通りか確かめる（列を消す migration は、頭に警告のコメントが付く。`20261128135630_home_news_topics_quake` がその例）。
4. api と web で共有する形が変わるなら、`packages/shared` のスキーマも直す。
5. migration は、schema の変更と**同じ commit** に入れる。

### migration が当たる所

| 所 | いつ | 何で |
| --- | --- | --- |
| 開発の DB（`comu`） | 開発コンテナを作った時 | `.devcontainer/post-create.sh` が `bun run --filter '@comu/api' db:deploy` |
| 開発の DB | schema を変えた時 | `db:migrate`（上の手順） |
| 試験の DB（`comu_test`・`comu_test_<スロット>`） | `bun test` のたび（試験の前に 1 度） | `apps/api/test/setup.ts` が `bun run db:deploy` |
| e2e の DB（`comu_e2e`） | `bun run e2e` のたび | `apps/web/e2e/stack/support.ts` が `bun run db:deploy` |
| 本番 | Pod が起きる前 | チャートの initContainer `migrate` が `bun --bun prisma migrate deploy`（`migration.enabled` の時）。失敗すると、api は起きない（古い Pod が動き続ける） |
| CI | image の仕事 | 作ったイメージで `bun --bun prisma migrate deploy`（`.github/workflows/ci.yml`） |

client（`src/generated/prisma/`）は、`bun install` の postinstall（直下の `package.json` の `db:generate`）が作る。本番のイメージは、依存を絞って入れるので postinstall が走らず、`Dockerfile` が `bun --bun prisma generate` を自分で走らせる。

### どの DB・どの Redis を使うか

| 場面 | PostgreSQL | Redis |
| --- | --- | --- |
| 開発（`bun dev`） | `DATABASE_URL` の DB（compose では `comu`） | `REDIS_URL` の番号（compose では 0 番） |
| 試験（`bun test`） | `<元の名前>_test`（`COMU_TEST_SLOT=n` なら `_test_n`） | `1 + スロット` 番（スロットは 0〜13 なので、1〜14 番） |
| e2e | `comu_e2e` | 15 番 |

Redis の 15 番は e2e が使うので、`COMU_TEST_SLOT` は 13 まで（`test/setup.ts` が、14 より上を断る。2026-12-01 に、14 を外した）。

## 決まりと、その訳

- **表は、持ち主のモジュールだけが読み書きする。** ほかのモジュールのデータは、持ち主が `index.ts` から出す関数（`listDevices`・`listRooms`・`listUsers`）を、`app.ts` を通して使う。import の向きは試験が確かめるが、**「どの表を読むか」は、試験では確かめていない**（Prisma の `db` は、どのモジュールからも全部の表に届く）。守るのは、書く人。
- **持ち主をまたぐ関連は、外部キーのためだけに書く。** `Room.devices`・`Room.cameras`・`Device.room`・`Camera.room` は、`include` や `select` で辿らない。「あるか・残っているか」は、制約が断った時のコード（`P2003`）で知る。先に調べてから書くと、調べた後に変わる隙ができる。
- **通話の記録は、端末や利用者が消えても残す。** だから `call_participants` は、外部キーを持たず、名前と部屋を写して持つ。
- **秘密は、そのままでは置かない（SHA-256 だけ）。** DB や Redis を読めても、なりすませないようにするため。置いている所:

  | 秘密 | 置く形 | 作る所 |
  | --- | --- | --- |
  | セッションの Cookie（`comu_session`）の値 | Redis の鍵 `auth:session:<SHA-256>` | `modules/auth/session.ts` の `sessionKey` |
  | ログインを始めたブラウザの印（`comu_login`）の値 | `auth:login:…` の中の `browserHash` | `modules/auth/routes.ts` の `sha256Hex` |
  | OIDC の `state`（外から来る文字列） | Redis の鍵 `auth:login:<SHA-256>` | `modules/auth/routes.ts` の `pendingLoginKey` |
  | 端末トークン | `devices.tokenHash`（16 進）と、ペアリングの間の `tokenHash` | `modules/devices/token.ts` の `hashDeviceToken` |
  | ペアリングの秘密 | Redis の鍵 `devices:pairing:secret:<SHA-256>` と、番号の鍵の値 | `modules/devices/token.ts` の `hashPairingSecret` |
  | WebSocket の切符 | Redis の鍵 `realtime:ticket:<SHA-256>` | `modules/realtime/ticket.ts` の `ticketKey` |

  端末トークンは、ペアリングの秘密から一方向に作る（`"comu:device-token:" + 秘密` の SHA-256）。Redis の鍵に使う SHA-256（秘密だけを入れた物）とは、**わざと違う値**にしてある。Redis を読んでも、鍵の名前からトークンは作れない。
- **そのまま置いている物**（知っておく）: ペアリングの番号（6 桁。画面に出して人が読む物で、番号だけではトークンは受け取れない）と、OIDC の `codeVerifier`・`nonce`（IdP に渡すので、元の値が要る。10 分で消え、1 度読むと消える）。
- **カメラのパスワードは、comu には置かない。** HA が持つ。HA のトークン（`HOME_ASSISTANT_TOKEN`）も、環境変数だけで、DB にも Redis にも置かない。
- **ファイル（画像・音・写真）は DB に置く（`bytes`）。** 置き場所を増やさない。DB の控えを取れば、一緒に残る。大きさは、モジュールが上限で限る（部屋の画像と音は 2 MB）。一覧を読む時は、`bytes` を `select` しない（版の元の `updatedAt` だけ読む）。
- **Redis の鍵は、モジュールの名前で始める。** 誰の物かが、名前で分かる。`auth` の試験は「全部 `auth:` で始まる」ことを確かめている。
- **Lua の中で、鍵を名前から組み立てて読んでいる**（`devices` のペアリング・`realtime` の在席）。Redis Cluster では使えない。comu の Redis は 1 台。
- **Redis に期限の無い鍵は、在席の 3 つだけ。** api が落ちて残った分は、ほかの api が掃く（45 秒「生きている」と書かなかった api の分）。ほかの鍵は、全部、期限で消える。
- **Prisma は 7 系に固定する。** `prisma`・`@prisma/client`・`@prisma/adapter-pg` を同じ版に。npm の `latest` は 8 の RC を指すので、版を書かずに `bun add prisma` しない。
- **`migration.sql` は、手で直さない。** 直したい時は、schema を直して、新しい migration を作る。

## 試験

データだけの試験は無い。持ち主のモジュールの試験が、本物の PostgreSQL と Redis を相手に確かめている。

| 確かめている事 | 試験 |
| --- | --- |
| `resetDb`・`resetRedis` が空にする | `apps/api/test/helpers.test.ts` |
| Redis には Cookie の値そのものを置かない（鍵は SHA-256・全部 `auth:` で始まる）。期限は 30 日で、使うたびに延びる | `modules/auth/auth.test.ts` |
| 端末トークンもペアリングの秘密も、Redis と `devices` の表のどこにも無い。期限が切れた後、Redis に何も残らない | `modules/devices/pairing.test.ts` |
| Redis に置くのは切符の SHA-256 だけで、期限が来れば消える | `modules/realtime/ticket.test.ts` |
| 在席の鍵の動き（落ちた api の分を掃く・Redis が空になっても戻る）・チャンネルを DB の番号で分ける | `modules/realtime/hub.test.ts` |
| 無い部屋は `P2003`、名前の重なりは `P2002` で届く（driver adapter でも） | `modules/devices/device-routes.test.ts`・`modules/rooms/routes.test.ts` |
| 部屋を消すと画像も消える・端末が残る部屋は消せない | `modules/rooms/routes.test.ts` |

試験は、開発のデータに触らない（DB は `_test`、Redis は 1 番〜）。

## つながり

- つながりを作る所: [土台](platform.md)（`db`・`redis`）
- 持ち主のページ: [auth](modules/auth.md)・[devices](modules/devices.md)・[rooms](modules/rooms.md)・[sounds](modules/sounds.md)・[realtime](modules/realtime.md)・[calls](modules/calls.md)・[cameras](modules/cameras.md)・[home](modules/home.md)・[car](modules/car.md)
- 形の約束（`SOUND_SLOTS`・`homeLayoutSchema` など）: [shared](../packages/shared.md)
- 開発の PostgreSQL・Redis（`.devcontainer/data/` にバインド）: [開発環境](../operations/devcontainer.md)
- 本番の migration（initContainer）と Redis: [Helm のチャート](../operations/helm.md)・[本番のイメージ](../operations/docker.md)
- e2e の DB と Redis: [画面を通した試験](../web/e2e.md)

## まだの事

- セッションの中の利用者（名前・管理者かどうか）は、ログインした時の写し。IdP でグループを外しても、`users.isAdmin` も Redis のセッションも、次のログインまで変わらない。→ [開発計画](../plan.md) の 7 章「分かっていて、まだ直していないこと」
- 地震の知らせは、HA を通さず、タブレットのアプリが直に受け取る形にすると決まった（2026-12-01。まだ作っていない）。いまは、api の `home` が受けて、`home:quake:<id>`（Redis）で「同じ知らせを 1 度だけ」にしている。作り替えた後に、この鍵と `home_board.quake*` がどうなるかは、まだ決まっていない。→ [開発計画](../plan.md) の 9 章
