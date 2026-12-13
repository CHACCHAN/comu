# api の全体（`apps/api/`）

> comu のサーバー。Hono + Bun のモジュラモノリスで、HTTP の api と WebSocket の合図を 1 つのプロセスで出す。
> このページは、起動・`app.ts` の組み立て・送り主の決定・道（URL）の一覧・試験の道具を書く。

## 役目

- 画面（`apps/web`）とタブレットから来る HTTP と WebSocket に答える。
- 「誰からのリクエストか」（送り主＝principal）を決め、モジュールに渡す。
- モジュールどうしをつなぐ（ports の中身を渡す・モジュールをまたぐ知らせをつなぐ）。つなぐ所は `src/app.ts` だけ。
- 本番のイメージでは、ビルド済みの画面（`apps/web/dist`）も配る（`WEB_DIST` がある時だけ）。

受け持たない事:

- 映像・音声そのもの（LiveKit と、Home Assistant の WebRTC が運ぶ。api は、トークンと合図だけ）。
- 画面の見た目（`apps/web`）。api と画面の約束は `packages/shared` にある（[shared](../packages/shared.md)）。

## 中身

| 場所 | すること |
| --- | --- |
| `package.json` | パッケージ `@comu/api`。`exports` は `./src/app.ts`（web が、型 `AppType` を `import type { AppType } from "@comu/api"` で使う）。スクリプトは下の表 |
| `bunfig.toml` | `bun test` の前に `test/setup.ts` を読み込ませる（`[test] preload`） |
| `tsconfig.json` | 直下の `tsconfig.base.json` を継ぐ。`src`・`test`・`scripts`・`prisma7.config.ts` を型の検査に入れる |
| `prisma7.config.ts` | Prisma の CLI だけが読む設定（schema の場所・migration の場所・`DATABASE_URL`）。→ [データ](data.md) |
| `prisma/` | `schema.prisma` と `migrations/`。→ [データ](data.md) |
| `scripts/` | 手で走らせる道具。`vision-model.ts`（絵の特徴を取るモデルを、開発の置き場へ取ってくる）と `vision-check.ts`（`VISION_MODEL_PATH` のモデルで、1 枚の特徴を取れるかを確かめる。CI がイメージの中で走らせる）。→ [vision](modules/vision.md) |
| `src/index.ts` | 起動の入口。裏の仕事を始め、Bun のサーバーの設定を `export default` で返す |
| `src/app.ts` | ルートの組み立て・送り主の決定・ports の受け渡し・失敗の返事の形。型 `AppType` を出す |
| `src/platform/` | 土台（env・db・redis・http・principal・events・upload・web-dist）。→ [土台](platform.md) |
| `src/modules/` | 機能のモジュール。1 ディレクトリに 1 ページ（下の「つながり」） |
| `src/generated/prisma/` | Prisma が作る client。**手で直さない**。git には入れない（`.gitignore` の `**/generated/prisma/`）。`bun install` の postinstall（直下の `package.json`）が `db:generate` で作る |
| `src/app.test.ts` | `GET /api/health` と、origin の扱い（CORS・CSRF）の試験 |
| `src/acceptance.test.ts`・`src/realtime.acceptance.test.ts`・`src/calls.acceptance.test.ts`・`src/switches.acceptance.test.ts`・`src/car.acceptance.test.ts` | `app.ts` を通した受け入れ試験（下の「試験」） |
| `test/` | 試験の準備（`setup.ts`）・道具（`helpers.ts`・`acceptance.ts`・`home-assistant.ts`）・モジュールの決まりの検査（`module-boundaries.ts`） |

### `package.json` のスクリプト

`apps/api` の中で `bun run <名前>`、直下からは `bun run --filter '@comu/api' <名前>`。

| 名前 | 中身 | すること |
| --- | --- | --- |
| `dev` | `bun --env-file=../../.env --watch src/index.ts` | 開発の起動（3000）。直下の `.env` を読む（`HOME_ASSISTANT_TOKEN` などは、ここから来る）。ファイルを変えると起こし直す |
| `start` | `bun src/index.ts` | 本番の起動（環境変数は、外から渡す） |
| `typecheck` | `tsc --noEmit` | 型の検査 |
| `test` | `bun test` | 試験（`test/setup.ts` が先に走る） |
| `db:generate` | `prisma generate` | Prisma の client（`src/generated/prisma/`）を作る |
| `db:migrate` | `prisma migrate dev` | schema を変えた後、migration を作って、開発の DB に当てる |
| `db:deploy` | `prisma migrate deploy` | ある migration を、DB に当てるだけ（試験・e2e・post-create・本番が使う） |
| `vision:model` | `bun scripts/vision-model.ts` | 絵の特徴を取るモデル（DINOv3 ViT-S/16 の ONNX）を、`.devcontainer/data/models/` へ取ってくる（SHA-256 を確かめる）。終わりに、`.env` に書く `VISION_MODEL_PATH` の行を出す。→ [vision](modules/vision.md) |

依存の置き方: api が実行の時に使う物は `dependencies`（本番のイメージは `bun install --production` で入れる。Prisma の CLI も、migration を同じイメージで流すので `dependencies`）。`@comu/fake-oidc`・`@comu/fake-home-assistant` は試験だけなので `devDependencies`。`prisma`・`@prisma/client`・`@prisma/adapter-pg` は、同じ版（7.10.1）に固定する。`onnxruntime-node`（1.31.1）と `sharp`（0.35.6）は、`vision` だけが使う（版を固定。どちらも、OS と CPU ごとの出来合いの物を持つので、上げる時は、イメージの中で `scripts/vision-check.ts` を通す）。

## 外との約束

### `src/app.ts` が出す物

| 名前 | 何か |
| --- | --- |
| `app` | 全部を載せた Hono。`/api` の下に api、`WEB_DIST` があれば、その後ろに画面 |
| `AppType` | `typeof app`。web の `apps/web/src/api.ts` が Hono の RPC クライアント（`hc<AppType>`）に渡す |
| `startApp()` | 裏の仕事を始める（`homeAssistant.start()` → `cameras.start()` → `switches.start()` → `startRealtime()` → `calls.start()` → `home.start()` → `car.start()` の順。初めの 3 つは、`stopApp()` の後に、また始める時だけ働く＝試験） |
| `stopApp()` | 裏の仕事を止める（`car.stop()` → `cameras.stop()` → `switches.stop()` → `homeAssistant.stop()` → `home.stop()` → `calls.stop()` → `stopRealtime()` の順） |

### 道（URL）の一覧

全部 `/api` の下。**載せる順は `app.ts` に書いた順**で、上から当たる。

| 道の頭 | 載せている物 | モジュール | 書いてあるページ |
| --- | --- | --- | --- |
| `GET /api/health` | `app.ts` に直に書く | （土台） | このページ |
| `GET /api/me` | `app.ts` に直に書く | （土台） | このページ |
| `/api/auth` | `authRoutes` | `auth` | [auth](modules/auth.md) |
| `/api/users` | `userRoutes` | `auth` | [auth](modules/auth.md) |
| `/api/rooms` | `roomRoutes` | `rooms` | [rooms](modules/rooms.md) |
| `/api/sounds/effects` | `createSoundEffects(ports)` | `sounds` | [sounds](modules/sounds.md) |
| `/api/sounds` | `soundRoutes` | `sounds` | [sounds](modules/sounds.md) |
| `/api/home` | `createHome(…).routes` | `home` | [home](modules/home.md) |
| `/api/devices` | `deviceRoutes` | `devices` | [devices](modules/devices.md) |
| `/api/cameras` | `createCameras(…).routes` | `cameras` | [cameras](modules/cameras.md) |
| `/api/switches` | `createSwitches(…).routes` | `switches` | [switches](modules/switches.md) |
| `/api/car` | `createCar(…).routes` | `car` | [car](modules/car.md) |
| `/api/llm` | `createLlm(…).routes` | `llm` | [llm](modules/llm.md) |
| `/api/pairing` | `pairingRoutes` | `devices` | [devices](modules/devices.md) |
| `/api/realtime` | `realtimeRoutes` | `realtime` | [realtime](modules/realtime.md) |
| `/api/calls` | `createCalls(ports).routes` | `calls` | [calls](modules/calls.md) |

`/api/sounds/effects` は、`/api/sounds` より**先に**載せる（`app.ts` のコメント: 効果音の道は、家の音の所 `/sounds/:slot` より先に置く。`effects` が、`:slot` の形と重なるため）。

道の全部（メソッドと道。誰が呼べるか・形は、それぞれのページ）:

| モジュール | 道 |
| --- | --- |
| （`app.ts`） | `GET /health`・`GET /me` |
| `auth` | `GET /auth/login`・`GET /auth/callback`・`POST /auth/logout`・`GET /users` |
| `rooms` | `GET /rooms`・`POST /rooms`・`PATCH /rooms/:id`・`DELETE /rooms/:id`・`GET /rooms/:id/image`・`PUT /rooms/:id/image`・`DELETE /rooms/:id/image` |
| `sounds` | `GET /sounds`・`GET /sounds/:slot/file`・`PUT /sounds/:slot`・`DELETE /sounds/:slot`・`GET /sounds/effects`・`GET /sounds/effects/:id/file`・`POST /sounds/effects`・`DELETE /sounds/effects/:id`・`POST /sounds/effects/:id/play` |
| `home` | `GET /home`・`PUT /home/layout`・`PATCH /home/settings`・`GET /home/weather`・`GET /home/weather/sources`・`GET /home/news`・`GET /home/news/sources`・`GET /home/photos/:id`・`POST /home/photos`・`DELETE /home/photos/:id` |
| `devices` | `GET /devices`・`PATCH /devices/:id`・`DELETE /devices/:id`・`POST /pairing`・`POST /pairing/approve`・`POST /pairing/claim` |
| `cameras` | `GET /cameras`・`GET /cameras/sources`・`POST /cameras`・`PATCH /cameras/:id`・`DELETE /cameras/:id`・`POST /cameras/:id/pan-tilt`・`POST /cameras/:id/webrtc` |
| `switches` | `GET /switches`・`GET /switches/sources`・`POST /switches`・`PATCH /switches/:id`・`DELETE /switches/:id`・`POST /switches/:id/state` |
| `car` | `GET /car`・`GET /car/watch`・`PUT /car/watch`・`GET /car/snapshot`・`POST /car/references`・`GET /car/references/:id/picture`・`DELETE /car/references/:id`・`POST /car/check` |
| `llm` | `GET /llm`・`POST /llm/room-pictures` |
| `realtime` | `POST /realtime/ticket`・`GET /realtime/ws`（WebSocket） |
| `calls` | `POST /calls/livekit/webhook`・`GET /calls/current`・`GET /calls/ongoing`・`GET /calls/missed`・`POST /calls/missed/dismiss`・`POST /calls`・`POST /calls/:id/answer`・`POST /calls/:id/join`・`POST /calls/:id/decline`・`POST /calls/:id/leave` |

### `app.ts` に直に書いてある 2 つの道

| 道 | 誰が呼べるか | 返事 | 訳 |
| --- | --- | --- | --- |
| `GET /api/health` | 誰でも（送り主を見ない） | `healthResponseSchema`。DB と Redis の両方に届けば 200 `{ status: "ok" }`、片方でも届かなければ 503 `{ status: "degraded" }`。`checks.db`・`checks.redis` に、どちらが駄目かが入る | 送り主を決める所（Redis を読む）より**前**に置く。Redis が止まっていても、「止まっている」と答えられるようにするため |
| `GET /api/me` | 誰でも | `meResponseSchema`。`{ principal }`。ログインもペアリングもしていなければ `principal` は `null`（401 にはしない） | 画面が、最初に「自分は誰か」を知るため |

`GET /api/health` だけは、`TABLET_APP_ORIGIN`（`https://localhost`。`packages/shared/src/tablet.ts`）からの CORS を許す（`GET` だけ・Cookie は通さない）。タブレットのアプリの中の「つながりません」のページ（別の origin）が、サーバーが戻ったかを確かめるのに使う。ほかの api は、同じ origin からしか呼べない。

### 失敗の返事の形

失敗（4xx・5xx）は、全部 `{ error: { code, message } }`（`errorResponseSchema`）。画面は `code` で出し分ける。`message` は開発者向け。

| どこで | `code` |
| --- | --- |
| ルートが自分で返す（`jsonError`） | そのルートが決めた物（`room_not_found` など。各モジュールのページ） |
| スキーマに合わない（`validate`） | 400 `invalid_request` |
| 送り主が足りない（`require*`） | 401 `unauthenticated`・403 `forbidden` |
| 無い道（`app.notFound`） | 404 `not_found` |
| Hono の `HTTPException`（壊れた JSON・CSRF など。`app.onError`） | 400 → `invalid_request`、401 → `unauthenticated`、403 → `forbidden`、404 → `not_found`、ほかは `http_error` |
| 思わぬ失敗（`app.onError`） | 500 `internal_error`（中身は `console.error` に出し、返事には入れない） |

## 動き

### 起動（`src/index.ts`）

1. `src/app.ts` を import する。この時に、モジュールが組み立てられる（下の「組み立て」）。`platform/env.ts` が環境変数を確かめ、足りなければ、ここで止まる。Home Assistant の URL とトークンがあれば、`createHomeAssistant` が、この時から HA へつなぎ始める。
2. `await startApp()`。合図（`realtime`）→ 通話の裏の仕事（`calls`）→ ホームの裏の仕事（`home`。地震の知らせ）の順に始める。`realtime` が `platform/events` を聞き始めるのは `startRealtime()` の中なので、それより前に出た知らせ（`calls.changed`・`home.alert` など）は、画面へ届かない。HA とのつながり（`homeAssistant.start()`）と、カメラと照明とスイッチの見張り（`cameras.start()`・`switches.start()`）は、作った時に始まっているので、起動の時は何もしない（`stopApp()` の後に、また始める時＝試験だけ働く。HA は、初めのつなぎを試し終えるまで待ってから、合図を始める。つなぎ直した知らせが、画面とつながった後に紛れ込まないように）。
3. `SIGINT`・`SIGTERM` を受けたら `stopApp()` を待ってから終わる。つながっている端末を在席から外してから終わるため（残すと、しばらく「つながっている」に見える）。
4. `export default { port: env.PORT, hostname: "0.0.0.0", fetch: app.fetch, websocket }`。Bun が、これを見てサーバーを立てる。`websocket` は `modules/realtime` の `index.ts` が出す（`hono/bun` の物）。これを渡さないと、WebSocket がつながらない。

### 組み立て（`src/app.ts`）

`app.ts` は、上から順に、次の事をする。

1. **送り主を決めるミドルウェア**（`principal`）を作る。
2. **モジュールをまたぐ知らせ**をつなぐ: `events.on("device.offline", …)` → `devices` の `recordDeviceSeen(deviceId, at)`（端末の最後の接続が切れた時刻を、`devices.lastSeenAt` に残す）。
3. **ports を渡して、モジュールを作る**（下の表）。
4. **ルートを載せる**（上の表の順）。`/health` → `csrf` → `principal` → `/me` → 各モジュール。
5. `/api` の外に、`notFound` と `onError`（失敗の返事の形）を付ける。
6. `env.WEB_DIST` がある時だけ、`serveWebDist` を最後に付ける（api の道でない物だけが、ここへ来る）。

### 送り主（principal）の決め方

```mermaid
flowchart TD
  R[リクエスト] --> H{Authorization ヘッダが<br>付いているか}
  H -- 付いている --> D[devices の resolveDevicePrincipal]
  D -- 端末が見つかった --> PD[principal = 端末]
  D -- 見つからない --> N[principal = null]
  H -- 付いていない --> S[auth の resolveSessionPrincipal]
  S -- セッションが生きている --> PU[principal = 利用者]
  S -- 無い --> N
```

- 見るのは「ヘッダが**付いているか**」だけ。**ヘッダが付いているのに通らなかった時、Cookie には戻らない**（その時の `principal` は `null`）。`src/acceptance.test.ts` の「端末トークンのヘッダが付いていたら、Cookie があっても利用者としては扱わない」が確かめている。
- 決めた結果は `c.set("principal", …)` に入る。形は `packages/shared` の `principalSchema`（`kind: "user"` か `kind: "device"`）。
- ここでは**断らない**。断るのは、ルートの入口の `requirePrincipal`・`requireUser`・`requireAdmin`・`requireDevice`（[土台](platform.md)）。
- 端末の決め方は [devices](modules/devices.md)、利用者の決め方は [auth](modules/auth.md)。
- WebSocket（`GET /api/realtime/ws`）だけは、この送り主を使わず、切符で決める（[realtime](modules/realtime.md)）。

### ports の受け渡し

モジュールどうしは import しない。ほかのモジュールの持ち物が要るモジュールは、要る物を自分の `ports.ts` に型で書き、`app.ts` が中身を渡す。

| 作る物 | 渡す ports | 中身の出どころ |
| --- | --- | --- |
| `createCalls(ports)`（`CallPorts`） | `listDevices()` | `devices` の `listDevices()` と `rooms` の `listRooms()` を合わせて、部屋の名前つきの端末（`DirectoryDevice`）にする |
| | `onlineDeviceIds` | `realtime` の `listOnlineDeviceIds` |
| | `listUsers` | `auth` の `listUsers` |
| | `onlineUserIds` | `realtime` の `listOnlineUserIds` |
| | `notify` | `realtime` の `sendRealtime` |
| `createSoundEffects(ports)`（`SoundPorts`） | `roomDeviceIds(roomId)` | `devices` の `listDevices()` と `rooms` の `listRooms()`。部屋が無ければ `null` |
| | `deviceExists(deviceId)` | `devices` の `listDevices()` |
| | `onlineDeviceIds` | `realtime` の `listOnlineDeviceIds` |
| | `notify` | `realtime` の `sendRealtime` |
| `createHomeAssistant({ url, token })` | （ports は無い） | `env.HOME_ASSISTANT_URL`・`env.HOME_ASSISTANT_TOKEN` |
| `createCameras({ homeAssistant })`（`CameraPorts`） | `homeAssistant` | 上で作った `homeAssistant` をそのまま |
| `createSwitches({ homeAssistant })`（`SwitchPorts`） | `homeAssistant.status`・`switches()`・`turn(entityId, on)` | 上で作った `homeAssistant` の同じ名前の物 |
| | `homeAssistant.onChange(listener)` | `homeAssistant.onSwitchesChange(listener)`（照明とスイッチ・つながりが変わった時だけ。点ける・消すたびに、カメラやホームの `onChange` を呼ばないため） |
| `createVision({ modelPath })` | （ports は無い） | `env.VISION_MODEL_PATH`（無ければ、働かない＝`enabled` が `false`） |
| `createCar({ vision, cameras, homeAssistant, checkSeconds })`（`CarPorts`） | `vision` | 上で作った `vision` をそのまま（`enabled`・`modelName`・`embed`・`thumbnail`） |
| | `cameras.list()` | `cameras` の `list()`（部屋に置いたカメラの全部。`available` つき） |
| | `homeAssistant.cameraSnapshot(entityId)` | 上で作った `homeAssistant` の同じ名前の物（カメラの、いまの 1 枚） |
| | `checkSeconds`（ports ではない） | `env.CAR_CHECK_SECONDS` |
| `createHome({ quakeUrl })` | （ports は無い） | `env.QUAKE_WS_URL`（タブレットに教える口。api は、つながない） |
| `createLlm({ baseUrl, model, apiKey, effort })` | （ports は無い） | `env.LLM_BASE_URL`・`env.LLM_MODEL`・`env.LLM_API_KEY`・`env.LLM_EFFORT` |

`auth`・`devices`・`rooms`・`realtime`・`llm`・`vision` は、ports を持たない（ルートと関数を、そのまま出している）。

### CSRF（別のサイトからの送信）

`/health` の後ろの全部に `csrf({ origin: env.PUBLIC_ORIGIN })`（`hono/csrf`）を掛ける。

- 見るのは、`GET`・`HEAD`・`OPTIONS` のほかで、`Content-Type` がフォームの物（`application/x-www-form-urlencoded`・`multipart/form-data`・`text/plain`）。`Content-Type` の無い物（本文の無い `POST`）も、`text/plain` として、これに入る（`src/app.test.ts`「本文の無い POST は、同じ origin からだけ通る」）。
- 通すのは、`Origin` が `PUBLIC_ORIGIN` と同じ時か、ブラウザの付ける `Sec-Fetch-Site` が `same-origin` の時。どちらでもなければ 403 `forbidden`。
- JSON（`application/json`）や、画像・音そのものを本文にした送信は、この検査の相手ではない（別のサイトからは、ブラウザが先に下調べ＝preflight をし、api は health のほかに CORS を許していないので、届かない）。
- 試験や道具から本文の無い `POST` を送る時は、`origin` のヘッダを付ける（無いと断られる。`test/acceptance.ts` の `send` が付けている）。

## 決まりと、その訳

- **モジュールをまたぐ組み立ては `app.ts` だけ。** モジュールは、ほかのモジュールを import しない（`index.ts` が出している物でも、モジュールからは import しない。`app.ts` が渡す）。こうすると、モジュールを 1 つだけ取り出して、ports を手で書いた代わりで試せる。
- **`/health` は `csrf` と `principal` より前。** 送り主を決めるのに Redis（セッション）と DB（端末）を読む。止まっている時に、health まで失敗させないため。
- **`Authorization` ヘッダが付くと、必ず「端末」の道に入る。** LiveKit の webhook（`POST /api/calls/livekit/webhook`）にも `Authorization` が付くが、端末トークンの形ではないので `principal` は `null` になるだけ（webhook は、送り主を見ず、LiveKit の署名で確かめる。[calls](modules/calls.md)）。
- **`app.ts` を import すると、裏の物が動き出す。** HA へのつなぎ（設定がある時）と、`events.on("device.offline")` は、import した時に始まる。試験で `app` を使う時は、止める所（`stopApp()`）も呼ぶ（`test/acceptance.ts` の `useServer` がしている）。試験は、ファイルをまたいで同じ `app` を使う（`bun test` は、ファイルごとに作り直さない）ので、`stopApp()` の後の `startApp()` で、HA とのつながりと、カメラと照明とスイッチの見張りも、また始める。
- **環境変数は `platform/env.ts` だけが読む。** `app.ts` もモジュールも、`process.env` を直に読まない（[環境変数](../operations/env.md)）。
- **`src/generated/` は直さない。** schema を変えたら `db:migrate`（か `db:generate`）で作り直す。git が無視するので、Biome も見ない（`biome.json` の `useIgnoreFile`）。モジュールの決まりの検査も、`generated/` で始まる物は飛ばす。

## 試験

`bun run test`（直下。全部のパッケージ）か、`apps/api` の中で `bun test`（1 つだけなら `bun test src/modules/rooms`）。DB と Redis は、compose の本物を使う（モックにしない）。

### `test/setup.ts`（どの試験の前にも、1 度走る）

1. `COMU_TEST_SLOT`（0〜13。無ければ 0）を読む。
2. 開発の `DATABASE_URL` から、試験の DB の名前を作る: `<元の名前>_test`（スロットが 1 以上なら `_test_<番号>`）。無ければ `CREATE DATABASE` する。
3. `DATABASE_URL` を試験の DB に、`REDIS_URL` を Redis の `1 + スロット` 番に、書き換える（開発は 0 番、e2e は 15 番。スロットを 13 までにしているのは、15 番を e2e に空けておくため）。
4. `bun run db:deploy` で、試験の DB に migration を当てる。
5. 作り物の IdP（`@comu/fake-oidc`）を立て、`OIDC_*`・`PUBLIC_ORIGIN`（`https://comu.test`）を、それに合わせる。
6. `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` を、その場で起こした作り物の HA（`@comu/fake-home-assistant`。カメラも機器も無く、照明は、初めからある `light.fake_lamp` だけ）に向ける（HA は必ず要るので。開発の HA には、つながない。`homeassistant` の試験は、作り物の HA を自分で立て、`cameras`・`switches`・`home` の試験は、手で書いた ports を使う。`switches.acceptance.test.ts` は、この HA の照明を使う）。
7. 起こした作り物の HA を、`test/home-assistant.ts` に置く（`setTestHomeAssistant`）。全体の試験は、`testHomeAssistant()` で受け取って、HA の側（カメラ・カメラの 1 枚）を動かす（変えた物は、試験の終わりに戻す。`car.acceptance.test.ts` がその形）。
8. `VISION_MODEL_PATH` を、色の平均を出すだけの小さい ONNX（`src/modules/vision/testdata/tiny-cls.onnx`）に、`CAR_CHECK_SECONDS` を `1` にする（本物のモデルは使わない。開発の `.env` の値も使わない。見張りは 1 秒ごと）。
9. `LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`・`LLM_EFFORT` を消す（LLM には頼まない。`llm` の試験は、作り物の口＝`@comu/fake-llm` を自分で起こして、引数で渡す）。

環境変数は、`platform/env.ts` が import された時に 1 度だけ読む。だから、この書き換えは preload（どの試験のファイルよりも前）で行う。**試験の中で環境変数を変えても、効かない**（変えたい時は、別のプロセスで動かす。`src/app.test.ts` の health の 503、`modules/auth/idp-down.test.ts` がその形）。

同時に別の所でも試験を回す時は、`COMU_TEST_SLOT=1`〜`13` を付けて、DB と Redis を分ける。

### `test/helpers.ts`

| 名前 | すること |
| --- | --- |
| `appAs(principal, routes)` | 送り主を決め打ちにして、モジュールのルートだけを載せた Hono を返す。`app.ts` を通さずに、モジュールを試す |
| `adminUser`・`memberUser` | 決め打ちの利用者（管理者・管理者でない人）。DB に行は作らない |
| `devicePrincipal(overrides?)` | 決め打ちの端末の送り主。DB に行は作らない（要る時は、試験の中で作って id を渡す） |
| `resetDb()` | `_prisma_migrations` のほかの全部のテーブルを `TRUNCATE … CASCADE` する。各試験の前に呼ぶ |
| `resetRedis()` | 試験の Redis（いまの番号だけ）を `FLUSHDB` する。各試験の前に呼ぶ |
| `eventsDuring(fn)` | `fn` の間に `platform/events` へ知らされた物を、順に返す。聞く側を載せずに、「知らせたこと」だけを確かめる |

`eventsDuring` が聞くのは `rooms.changed`・`devices.changed`・`sounds.changed`・`users.changed`・`calls.changed`・`home.changed`・`cameras.changed`・`switches.changed`・`car.changed`・`home.alert`・`device.deleted`・`device.offline`。`DomainEvents` に名前を足したら、ここ（`names`）にも足す（足さないと、その知らせは「出ていない」に見える）。

### `test/acceptance.ts`（受け入れ試験の道具）

本物のサーバー（`Bun.serve`。WebSocket つき）を立て、`app.ts` を通して、人の代わりに操作する。

| 名前 | すること |
| --- | --- |
| `useServer()` | ファイルの頭で 1 度呼ぶ。`startApp()` してサーバーを立て、試験ごとに WebSocket を閉じて DB と Redis を空にし、終わりに `stopApp()` する。返る関数は、WebSocket の URL を返す |
| `login("admin" \| "member")` | 作り物の IdP でログインを最後まで通し、セッションの Cookie（`comu_session=…`）を返す |
| `send(method, path, headers, body?)` | `app.request`。`origin` を付ける（CSRF を通すため） |
| `createRoom(cookie, name)` | 部屋を作る |
| `pairTablet(cookie, roomId, name)` | ペアリングを最後まで通し、端末と、端末が名乗るヘッダ（`authorization: Bearer …`）を返す |
| `connect(headers)` | 切符をもらって WebSocket でつなぐ。届いた物は `next()` で順に受け取る（2 秒待っても来なければ失敗） |
| `track(socket)` | 切符なしで開いた WebSocket も、試験の後で閉じてもらう |

### モジュールの決まりの検査（`test/module-boundaries.ts`・`.test.ts`）

`src/` の全部の `.ts`・`.tsx`（`generated/` のほか）の import を読み、次の 2 つに反する物が 1 つでもあれば落ちる。

- `platform/` は、`modules/` を import できない。
- モジュールの外からは、`modules/<名前>/index.ts` だけを import できる（同じモジュールの中は自由）。

型だけの import・再 export・動的 import も拾う（正規表現で読む）。相対の道（`.` で始まる物）だけを見るので、パッケージの import は関わらない。

### `src/` の直下の試験

| ファイル | 確かめる事 |
| --- | --- |
| `src/app.test.ts` | `GET /api/health` が 200／DB に届かなければ 503（別のプロセスで）。`TABLET_APP_ORIGIN` からは health だけ読める（Cookie は通さない）。ほかの origin には許さない。本文の無い `POST` は、同じ origin からだけ通る |
| `src/acceptance.test.ts` | フェーズ 1 の通し。ログインしていなければ `/api/me` は `null`・一覧は 401。管理者がログインし、番号でペアリングしたタブレットが、端末トークンで api を呼べる。管理者でない人は、見られるが変えられない。ヘッダがあれば Cookie には戻らない。ログアウト。壊れた JSON・無い api の返事の形。別のサイトからのフォームの送信は 403 |
| `src/realtime.acceptance.test.ts` | フェーズ 2 の通し。切符が無ければ 4401。タブレットと人の「つながる・切れる」が、ほかの画面に届き、切れた時刻が一覧に残る。一覧の変更が全員に届く。端末を消すと、その WebSocket は 4403 で閉じる |
| `src/calls.acceptance.test.ts` | フェーズ 3 の通し。**本物の LiveKit** を相手に、かける → 届く → 出る → 切る。途中から入る。人にかける。放送。つながっていない部屋・断る・自動応答 |
| `src/switches.acceptance.test.ts` | フェーズ 5 の通し。試験の準備が起こした作り物の HA（初めからある照明 `light.fake_lamp`）を、管理者が部屋に置き、家族とタブレットが消す・点ける。HA まで届き、タブレットの画面に `switches` の `changed` が届く。置くのは管理者だけ |
| `src/car.acceptance.test.ts` | 「車が家にあるか」の通し。作り物の HA のカメラ（カメラの 1 枚は、色を塗った PNG）と、**本物の ONNX Runtime**（小さいモデル）で、管理者がカメラを選び、「ある時」「ない時」を覚えさせる。見張りが 2 回続けて同じ答えを出すと、様子が変わり、タブレットの画面に `car` の `changed` が届く。変えられるのは管理者だけ |
| `test/helpers.test.ts` | `resetDb`・`resetRedis` が、本当に空にする |
| `test/fake-oidc.test.ts` | 作り物の IdP（`packages/fake-oidc`）が、本物と同じ流れで答える（discovery → authorize → token。コードは 1 度きり・PKCE・知らない `redirect_uri` は断る） |

モジュールごとの細かい場合分けは、モジュールの隣の `*.test.ts` にある（各ページの「試験」）。

## つながり

- 土台: [土台](platform.md)・[データ](data.md)
- モジュール: [auth](modules/auth.md)・[devices](modules/devices.md)・[rooms](modules/rooms.md)・[sounds](modules/sounds.md)・[realtime](modules/realtime.md)・[switches](modules/switches.md)・[calls](modules/calls.md)・[cameras](modules/cameras.md)・[homeassistant](modules/homeassistant.md)・[home](modules/home.md)・[vision](modules/vision.md)・[car](modules/car.md)
- 約束（スキーマと型）: [shared](../packages/shared.md)
- 呼ぶ側: [web の全体](../web/README.md)（`src/api.ts`）・[合図の受け取り](../web/realtime.md)
- 試験の相手: [fake-oidc](../packages/fake-oidc.md)・[fake-home-assistant](../packages/fake-home-assistant.md)
- 動かす所: [環境変数](../operations/env.md)・[本番のイメージ](../operations/docker.md)・[Helm のチャート](../operations/helm.md)・[開発環境](../operations/devcontainer.md)
- 設計と訳: [開発計画](../plan.md) の 2 章（全体の形）・3 章（認証）

## まだの事

- **地震の知らせは、HA を通さず、タブレットが直に受け取る**（2026-12-01 に決まり、2026-12-02 に作った）。api は、家の外へ直にはつながない。Home Assistant は、必ず要る物にした（2026-12-02。`HOME_ASSISTANT_URL` と `HOME_ASSISTANT_TOKEN` が無ければ、api は起きない。天気とニュースは HA から）。→ [開発計画](../plan.md) の 9 章
- **地震の知らせだけは、HA を通さない**（2026-12-01 に決まり、2026-12-02 に作った）。タブレットが P2P地震情報（`QUAKE_WS_URL`）へ直につなぎ、受けた物を `POST /api/home/quake` で api に渡す。api は、同じ物を 1 度だけにして `home.alert` に出し、`realtime` が端末（タブレット）にだけ送る（つなげなかったタブレットにも届く）。→ [home](modules/home.md) の「地震の知らせ」
- **画面を、キオスクとクライアントに分けている途中**（2026-12-01 に決まった。分ける鍵は、送り主＝端末トークンか、ログインした人か。画面のファイルを分ける所までは済んだ。[web の全体](../web/README.md)）。api は、変えていない。この先、api の道が変わるかは、まだ決まっていない。→ [開発計画](../plan.md) の 9 章
- `requireUser`・`requireDevice`（`platform/principal.ts`）を使っているルートは、いまは無い（どのルートも `requirePrincipal` か `requireAdmin`）。タブレット専用の道を足す時に `requireDevice` を使う。
- Hono の `hono/bun`（WebSocket）は、v5 で `@hono/bun` に移る予定。Hono を 5 に上げる時に、`src/index.ts` に渡す `websocket` の出どころ（`modules/realtime/index.ts`）を直す。→ [開発計画](../plan.md) の 7 章「分かっていて、まだ直していないこと」
