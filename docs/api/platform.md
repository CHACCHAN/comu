# 土台（`apps/api/src/platform/`）

> どのモジュールからも使える、共通の道具。環境変数・DB と Redis のつながり・HTTP の返事の形・送り主の確かめ・モジュールの間の知らせ・ファイルの受け取り・ビルド済みの画面の配り。
> モジュールを知らない（`platform/` は `modules/` を import しない）。

## 役目

- つながり（PostgreSQL・Redis）と設定（環境変数）を、1 か所で作る。モジュールは、ここの `db`・`redis`・`env` を使う。
- どの api でも同じにしたい事（失敗の返事の形・スキーマの確かめ・送り主の確かめ・ファイルの形式の見分け）を、1 つずつ持つ。
- モジュールどうしが import しなくても「起きたこと」を伝えられる道（`events`）を持つ。

受け持たない事:

- 送り主を**決める**事（セッションや端末トークンを読む事）。それは `auth` と `devices` の仕事で、つなぐのは `src/app.ts`。ここにあるのは、決まった送り主を**確かめる**ミドルウェアだけ。
- 機能そのもの（テーブルの読み書き・ルート）。それはモジュール。
- ほかのレプリカ（api の別の 1 台）へ伝える事。`events` は同じプロセスの中だけ。レプリカの間は、`realtime` が Redis の pub/sub で運ぶ（[realtime](modules/realtime.md)）。

## 中身

| ファイル | すること |
| --- | --- |
| `env.ts` | 環境変数を、起動の時に 1 度だけ Zod で確かめて `env` にする。足りなければ、ここで止まる |
| `db.ts` | Prisma の client（`db`）。`isDbReachable()`・`prismaErrorCode()` |
| `redis.ts` | Bun の内蔵の Redis クライアント（`redis`）。`isRedisReachable()` |
| `http.ts` | 失敗の返事（`jsonError`）・リクエストをスキーマで確かめるミドルウェア（`validate`）・返事の遅い頼みを、サーバーに切らせない（`allowSlowReply`） |
| `principal.ts` | Hono の変数の型（`AppEnv`）と、ルートの入口で送り主を確かめるミドルウェア（`requirePrincipal`・`requireUser`・`requireAdmin`・`requireDevice`） |
| `events.ts` | モジュールの間の知らせ（`events.on`・`events.emit`）と、その名前と中身の型（`DomainEvents`） |
| `upload.ts` | 画面から送られるファイルの道具: 大きさの上限（`uploadLimit`）・形式の見分け（`imageTypeOf`・`audioTypeOf`）・返し方（`fileResponse`） |
| `web-dist.ts` | ビルド済みの画面を配るミドルウェア（`serveWebDist`）と、配っている画面の版を読む関数（`readWebBuild`） |
| `events.test.ts`・`http.test.ts`・`principal.test.ts`・`upload.test.ts`・`web-dist.test.ts` | それぞれの隣の試験（下の「試験」） |

## 外との約束

### `env.ts` — `env`

`schema.parse(process.env)` の結果。**import した時に 1 度だけ**読む。

| 名前 | 形 | 無い時 | 使う所 |
| --- | --- | --- | --- |
| `DATABASE_URL` | URL | 止まる | `platform/db.ts` |
| `REDIS_URL` | URL | 止まる | `platform/redis.ts`・`realtime`（pub/sub の接続と、チャンネルの名前） |
| `PORT` | 正の整数 | `3000` | `src/index.ts` |
| `PUBLIC_ORIGIN` | URL（origin だけに直す。道や末尾の `/` は落ちる） | 止まる | `src/app.ts`（CSRF）・`auth`（リダイレクト先・戻り先の確かめ） |
| `OIDC_ISSUER`・`OIDC_CLIENT_ID`・`OIDC_CLIENT_SECRET` | URL・文字列・文字列 | 止まる | `auth` |
| `OIDC_ADMIN_GROUP` | 文字列 | `comu-admins` | `auth`（このグループの人を管理者にする） |
| `LIVEKIT_URL` | URL | 止まる | `calls`（api から見た LiveKit） |
| `LIVEKIT_PUBLIC_URL` | URL | 止まる | `calls`（画面から見た LiveKit。通話に入る時に、画面へ渡す） |
| `LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET` | 文字列・32 文字以上 | 止まる | `calls` |
| `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` | URL・文字列 | 必ず要る（無ければ、api は起きない） | `src/app.ts` → `homeassistant` |
| `LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`・`LLM_EFFORT` | URL・文字列・文字列・文字列 | 無くてよい（URL かモデルの名前の片方でも無ければ、LLM は使わない。鍵は、要らない LiteLLM なら無くてよい。`LLM_EFFORT`＝どれだけ考えさせるかは、無ければ送らない） | `src/app.ts` → `llm` |
| `CALL_RING_SECONDS` | 正の整数 | `packages/shared` の `CALL_RING_SECONDS` | `calls`（試験で短くする時だけ変える） |
| `QUAKE_WS_URL` | URL | `wss://api.p2pquake.net/v2/ws` | `src/app.ts` → `home`（地震の知らせを受ける口） |
| `WEB_DIST` | 文字列 | 無くてよい（無ければ、画面は配らない） | `src/app.ts`（`serveWebDist`）・`realtime`（`hello` に入れる画面の版） |

値の意味・開発と本番での入れ方・足す時の順番は [環境変数](../operations/env.md)。

### `db.ts`

| 名前 | 何か |
| --- | --- |
| `db` | `PrismaClient`。つなぎ方は driver adapter（`@prisma/adapter-pg` の `PrismaPg`）。client は `src/generated/prisma/client` から |
| `isDbReachable()` | `SELECT 1` が通れば `true`。`GET /api/health` が使う |
| `prismaErrorCode(error)` | Prisma が知らせる失敗のコード（`P2002`＝一意の違反、`P2003`＝外部キーの違反、`P2025`＝対象の行が無い）。Prisma の「知っている失敗」でなければ `null` |

### `redis.ts`

| 名前 | 何か |
| --- | --- |
| `redis` | `new RedisClient(env.REDIS_URL)`（`import { RedisClient } from "bun"`）。ふつうのコマンド用の 1 本 |
| `isRedisReachable()` | `PING` に `PONG` が返れば `true`。`GET /api/health` が使う |

Redis の鍵の一覧は [データ](data.md)。

### `http.ts`

| 名前 | 何か |
| --- | --- |
| `jsonError(c, status, code, message)` | `{ error: { code, message } }`（`packages/shared` の `errorResponseSchema`）を、その status で返す。**失敗の返事は、全部これで作る** |
| `validate(target, schema)` | `@hono/zod-validator` を包んだ物。`target` は `"json"`・`"query"`・`"param"` など。合わなければ 400 `invalid_request`（`message` は `z.prettifyError` の文）。通れば、ルートの中で `c.req.valid(target)` が、型の付いた値になる |
| `allowSlowReply(c, seconds)` | この頼みは、返事までに時間がかかる（外の物を待つ）と、サーバーに伝える。Bun のサーバーは、何も流れない頼みを 10 秒で切る（`idleTimeout`）ので、その頼みだけ、`seconds` 秒まで待たせる（上限は 255 秒。`server.timeout`）。サーバーを通さない時（試験の `app.request`）は、何もしない。使っているのは、`llm` の `POST /api/llm/room-pictures` |

### `principal.ts`

| 名前 | 通す相手 | 通らない時 | 後ろで使える物 |
| --- | --- | --- | --- |
| `AppEnv` | （型）`Variables.principal: Principal \| null`。ルートは `new Hono<AppEnv>()` で作る | | |
| `requirePrincipal` | 利用者か端末 | 無ければ 401 `unauthenticated` | `c.get("principal")`（型の上では `null` でない） |
| `requireUser` | ログインした利用者 | 無ければ 401、端末なら 403 `forbidden`（「利用者のログインが要る」） | `c.get("user")` |
| `requireAdmin` | 管理者（`isAdmin` が `true` の利用者） | 無ければ 401、管理者でない利用者・端末なら 403（「管理者だけができる」） | `c.get("user")` |
| `requireDevice` | 端末トークンで来た端末 | 無ければ 401、利用者なら 403（「端末（タブレット）だけができる」） | `c.get("device")` |

`c.get("principal")` を入れるのは `src/app.ts` のミドルウェア（[api の全体](README.md) の「送り主の決め方」）。ここの `require*` は、入っている物を見るだけ。

### `events.ts` — `events` と `DomainEvents`

- `events.on(name, listener)`: 聞き始める。返る関数を呼ぶと、聞くのをやめる。
- `events.emit(name, payload)`: 知らせる。**聞いている側が全部終わるまで待つ**（`Promise.all`）。聞く側が失敗しても、知らせた側には返さない（`console.error` に書くだけ）。ほかの聞く側にも届く。

`DomainEvents` の全部（名前・中身・誰が出すか・誰が聞くか）:

| 名前 | 中身 | 意味 | 出す所 | 聞く所 |
| --- | --- | --- | --- | --- |
| `rooms.changed` | `{}` | 部屋が増えた・名前が変わった・消えた・画像が変わった | `rooms`（`routes.ts`。作る・変える・消す・画像を入れる・外す） | `realtime`（全部の接続へ `changed` の `rooms`） |
| `devices.changed` | `{}` | 端末が増えた・名前や部屋や設定が変わった・消えた | `devices`（`pairing.ts` の承認、`device-routes.ts` の変更・削除） | `realtime`（`changed` の `devices`） |
| `sounds.changed` | `{}` | 家の音・効果音を、入れた・入れ替えた・外した | `sounds`（`routes.ts`・`effects.ts`） | `realtime`（`changed` の `sounds`） |
| `users.changed` | `{}` | 人が増えた・名前が変わった（かもしれない） | `auth`（`routes.ts` の `upsertUser`。**ログインのたびに**出す） | `realtime`（`changed` の `users`） |
| `calls.changed` | `{}` | 続いている通話が、始まった・変わった・終わった | `calls`（`calls.ts` が `createCallService` に渡す `onChanged`） | `realtime`（`changed` の `calls`） |
| `home.changed` | `{}` | ホームの画面（配置・設定・写真）を、管理者が変えた | `home`（`routes.ts`） | `realtime`（`changed` の `home`） |
| `cameras.changed` | `{}` | カメラが増えた・名前や部屋が変わった・消えた。HA のつながりか、HA のカメラが変わった | `cameras`（`routes.ts`。作る・変える・消す・`homeAssistant.onChange`） | `realtime`（`changed` の `cameras`） |
| `home.alert` | `{ alert: HomeAlert }` | 地震の知らせ（緊急地震速報・その取り消し・地震情報）が届いた | `home`（`home.ts`） | `realtime`（`{ type: "alert", alert }` を、**端末＝タブレットにだけ**送る） |
| `device.deleted` | `{ deviceId }` | 端末が消された。その端末のトークンは、もう通らない | `devices`（`device-routes.ts` の `DELETE`。`devices.changed` より**先**に出す） | `realtime`（その端末の WebSocket を 4403 で閉じ、在席から外す）・`calls`（`service.deviceDeleted`） |
| `device.offline` | `{ deviceId, at: Date }` | 端末（タブレット）の最後の接続が切れた | `realtime`（`hub.ts` の `emitOffline`） | `src/app.ts` → `devices` の `recordDeviceSeen`（`lastSeenAt` に残す） |

`*.changed` の中身が空（`{}`）なのは、画面が「その一覧を取り直す」だけだから。何が変わったかは運ばない。

### `upload.ts`

| 名前 | 何か |
| --- | --- |
| `uploadLimit(maxBytes)` | `hono/body-limit`。越えたら 413 `file_too_large`（全部を読む前に断る） |
| `imageTypeOf(bytes)` | 先頭のバイトから、`image/png`・`image/jpeg`・`image/webp` を見分ける。どれでもなければ `null` |
| `audioTypeOf(bytes)` | 先頭のバイトから、`audio/wav`・`audio/ogg`・`audio/mp4`（M4A）・`audio/mpeg`（MP3。ID3 のタグつきと、タグの無い物の両方）を見分ける。どれでもなければ `null` |
| `fileResponse(c, file, pinned)` | 置いてあるファイルを返す。`pinned`（URL の `?v=` が、いまの版と合っている）なら `Cache-Control: private, max-age=31536000, immutable`、合っていなければ `private, no-cache`。どちらも `X-Content-Type-Options: nosniff` を付ける |

使っているのは、`rooms`（部屋の画像）・`sounds`（家の音・効果音）・`home`（写真）。

### `web-dist.ts`

| 名前 | 何か |
| --- | --- |
| `serveWebDist(dist)` | `dist`（`apps/web/dist`）の中のファイルを返すミドルウェア。`src/app.ts` が、`WEB_DIST` のある時だけ、いちばん後ろに付ける |
| `readWebBuild(dist)` | 入口の HTML の `<meta name="comu-build" content="…">` から、配っている画面の版を読む。配っていない（`dist` が `undefined`）・読めない・入っていない時は `null`。`realtime` が、`hello` に入れるのに使う |

`serveWebDist` の答え方:

| リクエスト | 答え |
| --- | --- |
| `GET`・`HEAD` のほか | 通り過ぎる（次へ） |
| `/api`・`/api/…` | 通り過ぎる（無い api は、画面ではなく 404 `not_found`） |
| 道が読めない（`%` の後ろが変）・`..` で `dist` の外へ出る | 通り過ぎる |
| 拡張子のある道で、ファイルがある | そのファイル |
| 拡張子のある道で、ファイルが無い | 通り過ぎる（404。無いスクリプトに、入口の HTML を返さない） |
| 拡張子の無い道（`/`・`/manage` など、画面の中の道） | 入口（`index.html`） |

付けるヘッダ: `/assets/` の下（名前に中身のハッシュが入る）は `Cache-Control: public, max-age=31536000, immutable`、ほかは `no-cache`。全部に `X-Content-Type-Options: nosniff`・`X-Frame-Options: DENY`・`Referrer-Policy: same-origin`。

## 動き

### モジュールの間の知らせ

```mermaid
sequenceDiagram
  participant M as 変えたモジュール（例: rooms）
  participant E as platform/events
  participant R as realtime（hub）
  participant P as Redis pub/sub
  participant W as 全部の WebSocket
  M->>E: events.emit("rooms.changed", {})
  E->>R: listener（start() で on してある）
  R->>P: PUBLISH { kind: "send", message: { type: "changed", topic: "rooms" } }
  R-->>E: 終わり
  E-->>M: emit が返る（ここまで待つ）
  P-->>R: どの api にも届く（購読の接続）
  R-->>W: { type: "changed", topic: "rooms" }
  Note over W: 画面は GET /api/rooms を取り直す
```

知らせる側は `emit` を `await` する。返った時には、Redis へ流す所（`PUBLISH`）まで終わっている。WebSocket へ配るのは、その後（pub/sub が戻って来てから）。

### ファイルを受ける・返す（部屋の画像・音・写真に共通）

1. ルートの入口で `uploadLimit(上限)`。大きすぎる物は、読む前に 413。
2. 本文をバイトで読み、`imageTypeOf`／`audioTypeOf` で形式を決める。決まらなければ 415（`code` は、モジュールが決める）。
3. 決まった形式（`contentType`）とバイトを、DB に置く（[データ](data.md)）。
4. 一覧には、中身ではなく**版**（`updatedAt` を 36 進にした文字列）を出す。
5. 画面は `?v=<版>` を付けて取る。版が合っていれば、`fileResponse` が「ずっと覚えてよい」と答える。入れ替えると版が変わるので、古い物は出ない。

## 決まりと、その訳

- **`platform/` は、モジュールを import しない。** 土台がモジュールを知ると、向きが輪になる。`test/module-boundaries.test.ts` が確かめる。
- **環境変数は、`env` からだけ読む。** `process.env` を直に読むと、足りない事に、使う時まで気づけない。`env.ts` は起動の時に全部確かめ、足りなければ止める。
- **環境変数は、プロセスの始めに 1 度しか読まない。** 試験の中で `process.env` を書き換えても効かない。変えるのは `test/setup.ts`（preload）か、別のプロセス。
- **`PUBLIC_ORIGIN` は origin だけに直す。** `https://comu.example.com/` と書いても `https://comu.example.com` になる。CSRF の比べ（`src/app.ts`）・OIDC のリダイレクト先（`${PUBLIC_ORIGIN}/api/auth/callback`）・ログインの後の戻り先の確かめ（`auth`）が、この値をそのまま使う。
- **失敗の返事は `jsonError` で作る。** 形（`{ error: { code, message } }`）がそろっていないと、画面が `code` で出し分けられない。
- **`events.emit` は、聞く側の失敗を返さない。** 知らせる側の処理（DB の書き込み）は、もう済んでいる。聞く側（画面への合図）の失敗で、済んだ操作を「失敗」と答えないため。
- **`events` は、同じプロセスの中だけ。** api が何台あっても合うようにするのは、聞いた側（`realtime`）の仕事。`events` に Redis を混ぜない。
- **`events` の名前と中身は、`DomainEvents` に足してから使う。** 型に無い名前は、`emit` も `on` も書けない。
- **形式は、送り主の言う `Content-Type` を信じない。** 中身の先頭のバイトで決める。SVG や HTML を「画像」として置かせないため（SVG は、中にスクリプトを書ける）。`audioTypeOf` は「本当に鳴らせるか」までは分からない（画面が、送る前に開いて確かめる）。
- **ファイルは DB に置く。** 家の中の小さな物だけなので、置き場所を増やさない。DB の控えを取れば、一緒に残る。api は、`/tmp` のほかにファイルを書かない（本番のイメージは、ファイルを書けない設定で動く）。
- **`fileResponse` は `private`。** ログインした人と端末にだけ見せる物なので、途中の入れ物（プロキシ）に覚えさせない。
- **`serveWebDist` は、入口の HTML を `no-cache` で返す。** 新しい版を出した時に、古い画面が残らないようにする。`/assets/` の下は、中身が変われば名前も変わるので、ずっと覚えさせてよい。
- **`redis`（`platform/redis.ts`）で `SUBSCRIBE` しない。** 聞いている間の接続は、ほかのコマンドを送れない。pub/sub を聞く接続は、`realtime` が別に 1 本持つ（`modules/realtime/subscriber.ts`）。
- **Prisma のエラーのコードは、driver adapter でも同じ（`P2002`・`P2003`・`P2025`）で届く。** `rooms` と `devices` の試験が、これを確かめている。「あるか」を先に調べず、DB の制約が断った時のコードで知る、という書き方は、これに頼っている。

## 試験

`apps/api` の中で `bun test src/platform`。

| ファイル | 確かめる事 |
| --- | --- |
| `events.test.ts` | `emit` は、聞く側が終わるまで待つ。やめた側には届けない。聞く側が失敗しても、知らせた側は失敗せず、ほかの聞く側にも届く |
| `http.test.ts` | `allowSlowReply` を呼んだ頼みは、何も流れなくても、本物のサーバー（`Bun.serve`）に切られない（呼ばない頼みは、切られる）。サーバーを通さない時は、何もしない |
| `principal.test.ts` | 送り主が無ければ、どの入口も 401。利用者・管理者・端末で、通れる入口が変わる。`validate` は、合わない本文を 400 `invalid_request` で断る |
| `upload.test.ts` | 画像は PNG・JPEG・WebP を見分ける。SVG・HTML・GIF・音・空・途中で切れた頭は `null`。音は MP3・WAV・Ogg・M4A を見分ける。画像・HTML・空は `null` |
| `web-dist.test.ts` | `/` と、拡張子の無い道は入口（毎回確かめさせる）。`/assets/` はずっと覚えさせる。PWA の manifest は、manifest の形で返す。拡張子があるのに無い物には、入口を返さない。`HEAD` は中身なし。`/api` は通り過ぎる。`GET`・`HEAD` のほかは通り過ぎる。`dist` の外は返さない。壊れた道は 404。`readWebBuild` が版を読む・無ければ `null` |

`env.ts`・`db.ts`・`redis.ts` だけの試験と、`http.ts` の `jsonError`・`validate` だけの試験は無い。`src/app.test.ts`（health）と、各モジュールの試験が、通して確かめている。

## つながり

- 組み立てと、送り主を決める所: [api の全体](README.md)
- 表と Redis の鍵: [データ](data.md)
- 知らせを画面へ運ぶ所: [realtime](modules/realtime.md)
- 送り主を決める中身: [auth](modules/auth.md)（セッション）・[devices](modules/devices.md)（端末トークン）
- ファイルを受けるモジュール: [rooms](modules/rooms.md)・[sounds](modules/sounds.md)・[home](modules/home.md)
- 環境変数の全部と、足す時の順番: [環境変数](../operations/env.md)
- 画面をビルドして `WEB_DIST` に入れる所: [本番のイメージ](../operations/docker.md)・[web の全体](../web/README.md)
- 形の約束（`errorResponseSchema`・`principalSchema`）: [shared](../packages/shared.md)

## まだの事

- `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` は、必ず要る（2026-12-02 に `optional` を外した。Home Assistant を必ず要る物にすると、2026-12-01 に決まった → [開発計画](../plan.md) の 9 章）。HA が止まっている・届かない間は、api は起きたまま、つなぎ直し続ける。
- 地震の知らせは、HA を通さず、タブレットのアプリが直に受け取る形にすると決まった（2026-12-01。まだ作っていない）。いまは、api が `QUAKE_WS_URL` へつなぎ、`home.alert` を `events` に出している。作り替えた後に、`QUAKE_WS_URL` と `DomainEvents` の `home.alert` がどうなるかは、まだ決まっていない。→ [開発計画](../plan.md) の 9 章
- `requireUser`・`requireDevice` を使っているルートは、いまは無い（試験 `principal.test.ts` は、4 つとも確かめている）。
