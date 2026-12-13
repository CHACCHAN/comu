# 環境変数（`.env.example`・`apps/api/src/platform/env.ts`）

> 接続先と鍵は、コードに書かず、環境変数から読む。このページは、全部の環境変数の名前・意味・どこで読むか・値がどこから来るかの表。
> 秘密の値は、ここには書かない（名前と、置き場所だけ）。

## 役目

受け持つ事:

- api が起きるのに要る環境変数（`apps/api/src/platform/env.ts`）。
- 開発・試験・e2e・APK 作り・作り物のパッケージが読む環境変数。
- それぞれの値が、開発では何から来て、本番ではチャートのどこで入るか。
- 環境変数を足す時の順番。

受け持たない事:

- 画面（`apps/web`）の設定。画面は、ビルドの時にも動く時にも、comu の環境変数を読まない（読むのは、Vite が持つ `import.meta.env.DEV` だけ。`apps/web/src/calls/media.ts`）。画面に要る値（LiveKit の URL など）は、api の返事で渡す。
- 管理者が、管理の画面で決める設定（天気の出どころ・ニュースの分野・端末ごとの設定など）。それは DB にある → [データ](../api/data.md)。

## 中身

| ファイル | すること |
| --- | --- |
| `apps/api/src/platform/env.ts` | api の環境変数を、Zod で 1 度だけ確かめて、`env` として出す。足りない・形が違う時は、起動の時に、ここで止まる |
| `.env.example` | 開発の、このマシンだけの値の元。`.devcontainer/init-host.sh` が、`.env` に写す（git に入る） |
| `.env` | 開発の、このマシンだけの値（git に入れない。**秘密を含むので、開かない・貼らない**） |
| `.devcontainer/compose.yaml` | 開発の、決まっている値（`app` の `environment`）と、`.env` を渡す先（`env_file`） |
| `Dockerfile` | 本番のイメージに焼いてある値（`ENV`） |
| `helm/comu/values.yaml`・`templates/deployment.yaml`・`templates/secret.yaml` | 本番の値の入り口 |
| `.github/workflows/ci.yml`・`release.yml` | CI とリリースで渡す値 |

## 外との約束

### api が読む物（`platform/env.ts`）

「要る」が「必ず」の物は、無いと api が起きない。「秘密」は、値を人に見せない・git に入れない物。

| 名前 | 意味 | 要る | 無い時の値 | 秘密 | 開発の値の元 | チャートでの入り口 |
| --- | --- | --- | --- | --- | --- | --- |
| `DATABASE_URL` | PostgreSQL の接続先（URL） | 必ず | — | はい（合言葉が入る） | `compose.yaml`（開発専用の値） | Secret の `DATABASE_URL`（`secret.values.databaseUrl`） |
| `REDIS_URL` | Redis の接続先（URL） | 必ず | — | いいえ | `compose.yaml`（`redis://redis:6379`） | `redis.enabled` が true なら、チャートの Redis の Service（`redis://<名前>-redis:6379`）。false なら `redis.url` |
| `PORT` | api が待つポート | — | `3000` | いいえ | 入れない（3000） | 入れない。イメージの `ENV PORT=3000` と、テンプレートの `containerPort: 3000` |
| `PUBLIC_ORIGIN` | 利用者のブラウザから見た comu の origin（例: `https://comu.example.com`）。URL を入れると、origin に直す。ログインの戻り先（`<PUBLIC_ORIGIN>/api/auth/callback`）と、別のサイトからの書き込みを断る所（CSRF）に使う | 必ず | — | いいえ | `.env`（`https://<COMU_DEV_HOST_IP>:8443`） | `publicOrigin`（`https://` で始まらないと、チャートが止まる） |
| `OIDC_ISSUER` | IdP（Authentik）の issuer の URL | 必ず | — | いいえ | `.env`（初めは、試験用の IdP の `http://localhost:3001/dev-oidc`） | `oidc.issuer` |
| `OIDC_CLIENT_ID` | OIDC のクライアントの id | 必ず | — | いいえ | `.env`（初めは `comu-dev`） | `oidc.clientId`（初めは `comu`） |
| `OIDC_CLIENT_SECRET` | OIDC のクライアントの秘密 | 必ず | — | はい | `.env`（初めは、試験用の IdP のための、作り物の値。本物の Authentik にしたら、本物の秘密） | Secret の `OIDC_CLIENT_SECRET`（`secret.values.oidcClientSecret`） |
| `OIDC_ADMIN_GROUP` | このグループの利用者を、管理者にする（ID トークンの `groups`） | — | `comu-admins` | いいえ | `.env`（`comu-admins`） | `oidc.adminGroup`（初めは `comu-admins`） |
| `LIVEKIT_URL` | **api から見た** LiveKit（部屋の操作に使う。例: `http://livekit:7880`） | 必ず | — | いいえ | `compose.yaml`（`http://livekit:7880`） | `livekit.url` |
| `LIVEKIT_PUBLIC_URL` | **端末（画面）から見た** LiveKit（例: `wss://comu.example.com`）。通話に入る時に、画面へ渡す | 必ず | — | いいえ | `.env`（`wss://<COMU_DEV_HOST_IP>:8443`。入口の Caddy が LiveKit へ回す） | `livekit.publicUrl` |
| `LIVEKIT_API_KEY` | LiveKit の鍵の名前 | 必ず | — | はい（チャートでは Secret に置く） | `compose.yaml`（開発専用。`.devcontainer/livekit.yaml` の `keys` と同じ） | Secret の `LIVEKIT_API_KEY`（`secret.values.livekitApiKey`） |
| `LIVEKIT_API_SECRET` | LiveKit の鍵の秘密。32 文字以上 | 必ず | — | はい | `compose.yaml`（開発専用。`livekit.yaml` と同じ） | Secret の `LIVEKIT_API_SECRET`（`secret.values.livekitApiSecret`） |
| `HOME_ASSISTANT_URL` | api から見た Home Assistant（例: `http://homeassistant:8123`） | ○ | — | いいえ | `compose.yaml`（`http://homeassistant:8123`） | `homeAssistant.url`（必須） |
| `HOME_ASSISTANT_TOKEN` | HA の「長期間有効なアクセストークン」（管理者の物）。api だけが持ち、画面には渡さない | ○ | — | はい | `.env`（`.devcontainer/homeassistant/setup.ts` が作って入れる） | Secret の `HOME_ASSISTANT_TOKEN`（`secret.values.homeAssistantToken`。必須） |
| `LLM_BASE_URL` | api から見た LLM の窓口（LiteLLM。OpenAI と同じ形の API。例: `http://litellm:4000`。`…/v1` まで書いてもよい）。部屋の絵の候補を作るのに使う | — | 無し（LLM を使わない。画面に「絵を作る」が出ない） | いいえ | `.env`（利用者が入れる。初めは無い） | `llm.url` |
| `LLM_MODEL` | LiteLLM に登録してある、モデルの名前 | — | 無し（LLM を使わない） | いいえ | `.env`（同じ） | `llm.model` |
| `LLM_EFFORT` | モデルに、どれだけ考えさせるか。頼みに `reasoning_effort` として、そのまま付ける（例: `low`・`medium`・`high`・`max`。使える値は、モデルと LiteLLM が決める） | — | 無し（付けない。モデルの既定） | いいえ | `.env`（同じ） | `llm.effort`（空なら、入れない） |
| `LLM_API_KEY` | LiteLLM の鍵。api だけが持ち、画面には渡さない。鍵の要らない LiteLLM なら、無くてよい | — | 無し（`Authorization` を付けない） | はい | `.env`（同じ） | Secret の `LLM_API_KEY`（`secret.values.llmApiKey`）。`llm.url` と `llm.model` を入れた時だけ |
| `VISION_MODEL_PATH` | 絵の特徴を取るモデル（ONNX のファイル。DINOv3 ViT-S/16 など）の場所。**あれば、「車が家にあるか」が働く**（`vision`・`car`）。モデルは、git にもイメージにも入っていない（`model.onnx_data` のように、重みが別のファイルなら、同じ場所に置く）。秘密ではない | — | 無し（働かない。画面にも出さない） | いいえ | `.env`（開発では、`bun run --filter '@comu/api' vision:model` で取ってきて、出た 1 行を、利用者が足す。`.env.example` に、コメントで書いてある） | `vision.modelPath`（ファイルは `vision.volume` で渡す） |
| `CAR_CHECK_SECONDS` | 車が家にあるかを確かめる間（秒）。様子は、同じ答えが 2 回続いた時に変わるので、変わるまでは、この 2 倍ほど | — | `60` | いいえ | 入れない（変える時だけ `.env`） | `car.checkSeconds`（`vision.modelPath` を入れた時だけ渡る） |
| `CALL_RING_SECONDS` | 呼び出してから、誰も出ないまま通話を終えるまでの秒数。試験で短くする時だけ変える | — | `45`（`packages/shared` の `CALL_RING_SECONDS`） | いいえ | 入れない | 入れない（要るなら `extraEnv`） |
| `QUAKE_WS_URL` | 地震の知らせを受ける口（P2P地震情報の WebSocket）。つなぐのはタブレットで、api は、管理者が「地震の知らせ」を入れている間だけ、この URL をタブレットに教える | — | `wss://api.p2pquake.net/v2/ws` | いいえ | 入れない | 入れない（要るなら `extraEnv`） |
| `WEB_DIST` | ビルド済みの画面（`apps/web/dist`）の場所。**あれば、api が画面も配る**（`platform/web-dist.ts`）。合図の `hello` に入れる「配っている画面の版」も、ここから読む | — | 無し（画面は配らない。開発では Vite が配る） | いいえ | 入れない | 入れない。イメージの `ENV WEB_DIST=/comu/apps/web/dist` |

- `HOME_ASSISTANT_URL` と `HOME_ASSISTANT_TOKEN` は、**必ず要る**（2026-12-02 から。片方でも無ければ、api は起きない）。HA が止まっている・届かない・トークンを断る間は、api は起きたまま、つなぎ直し続ける（画面は、天気・ニュース・カメラの所で、その訳を言う）。
- `LLM_BASE_URL` と `LLM_MODEL` は、**片方でも無ければ、LLM を使わない**（api は止まらない）。入れた後は、api を起こし直す（開発は `bun dev`）。モデルと、考えさせる量（`LLM_MODEL`・`LLM_EFFORT`）を変える時も、値を書き換えて、起こし直すだけ（コードは変えない）。
- `VISION_MODEL_PATH` は、**無ければ、車を見る働きを使わない**（api は止まらない）。ファイルを読むのは、初めて特徴を取る時（起きる時には読まない。場所が違っていれば、その時に 503 `vision_unavailable`）。モデルを替える時は、値を書き換えて、起こし直す（前のモデルで覚えた見本は、比べられないので、`car` が消す。覚え直しが要る）。
- `DATABASE_URL` は、Prisma の CLI も読む（`apps/api/prisma7.config.ts`。migration を流す時）。

### 本番のイメージとチャートが、決めて入れる物

| 名前 | 入れる所 | 意味 |
| --- | --- | --- |
| `NODE_ENV=production` | `Dockerfile` の `ENV` | 本番の印 |
| `PORT=3000` | 同じ | 上の表 |
| `WEB_DIST=/comu/apps/web/dist` | 同じ | 上の表 |
| `CHECKPOINT_DISABLE=1` | 同じ | Prisma の CLI（migration）が、外へ版を問い合わせないようにする |
| `HOME=/tmp` | チャートの `migrate`（initContainer）と、CI の `image` の仕事 | ファイルを書けない設定で、Prisma の CLI が、書ける所（`/tmp`）を使うように |

### 開発の、このマシンだけの値（`.env`）

| 名前 | 意味 | 読む所 |
| --- | --- | --- |
| `COMU_DEV_HOST_IP` | このマシンの LAN の IP（名前でなく IP）。別の端末は `https://<この IP>:8443` で開く。LiveKit と go2rtc が、映像・音声の宛先として、端末に知らせる IP でもある | compose の `livekit`（`--node-ip`）・`go2rtc`（`go2rtc.yaml` の `candidates`）・`caddy`（`Caddyfile`）。`.env` の中で、`PUBLIC_ORIGIN` と `LIVEKIT_PUBLIC_URL` を作るのにも使う |

`.env` には、ほかに、上の表の `PUBLIC_ORIGIN`・`LIVEKIT_PUBLIC_URL`・`OIDC_*`・`HOME_ASSISTANT_TOKEN` が入る。LLM を使う時は、`LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`（と、要れば `LLM_EFFORT`）を、利用者が、ここに足す（`.env.example` に、コメントで書いてある）。`init-host.sh` は、`.env` が無い時にだけ作る（IP を自分で調べて入れる）。もうある `.env` には触らない。

### 試験と e2e

| 名前 | 意味 | 無い時 | 読む所 |
| --- | --- | --- | --- |
| `COMU_TEST_SLOT` | 試験を、同時に別の所でも回す時の番号（0〜13。Redis の 15 番は e2e が使うので、14 は使えない）。DB は `<元の名前>_test_<番号>`、Redis は `1 + 番号` 番になる | `0`（DB は `comu_test`、Redis は 1 番） | `apps/api/test/setup.ts` |
| `COMU_E2E_LIVEKIT_URL` | e2e のブラウザが、映像・音声でつなぐ LiveKit | `ws://livekit:7880`（開発コンテナの中の、サービス名）。CI は `ws://localhost:7880` を入れる | `apps/web/e2e/stack/env.ts` |
| `CI` | CI の中か。true なら、`test.only` が残っていると失敗にする | — | `apps/web/playwright.config.ts` |
| `COMU_WEB_PORT` | Vite が待つポート | `5173` | `apps/web/vite.config.ts` |
| `COMU_WEB_HMR_CLIENT_PORT` | HMR の WebSocket を、ブラウザがつなぐポート | `8443`（開発の入口） | 同じ |
| `COMU_WEB_API_TARGET` | Vite のプロキシが、`/api` を回す先 | `http://localhost:3000` | 同じ |
| `COMU_WEB_OIDC_TARGET` | Vite のプロキシが、`/dev-oidc` を回す先 | `http://localhost:3001` | 同じ |
| `SHOOT_SIZES`・`SHOOT_SCROLL`・`SHOOT_PORT`・`SHOOT_DIR`・`SHOOT_FRAMES` | 見た目を確かめる道具の、撮る大きさ・送った先も撮るか・ポート（無ければ 5199）・写真の置き場・続けて撮る枚数 | — | `apps/web/e2e/design-preview/shoot.ts` → [画面を通した試験](../web/e2e.md) |

試験と e2e は、開発の `DATABASE_URL`・`REDIS_URL` を元に、**自分の接続先を作り直す**（開発のデータに触らないため）:

- **api の試験**（`apps/api/test/setup.ts`）: `DATABASE_URL` を `…/comu_test`（無ければ作って、migration を当てる）、`REDIS_URL` を 1 番に入れ替える。`PUBLIC_ORIGIN`・`OIDC_*` は、試験専用の値と、その場で起こした試験用の IdP に入れ替える。`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` は、その場で起こした、何も無い作り物の HA に向ける（開発の HA には、つながない）。`LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY` も消す（LLM には、頼まない）。`VISION_MODEL_PATH` は、色の平均を出すだけの小さい ONNX（`apps/api/src/modules/vision/testdata/tiny-cls.onnx`）に、`CAR_CHECK_SECONDS` は `1` にする（開発の `.env` のモデルは使わない）。
- **e2e**（`apps/web/e2e/stack/env.ts` の `apiEnv`）: e2e の api に、`PORT=3100`・`PUBLIC_ORIGIN=http://localhost:5273`・`DATABASE_URL`（`…/comu_e2e`）・`REDIS_URL`（15 番）・`OIDC_*`（3101 番の試験用の IdP）・`HOME_ASSISTANT_URL`／`HOME_ASSISTANT_TOKEN`（3103 番の作り物の HA）・`LLM_BASE_URL`／`LLM_MODEL`／`LLM_API_KEY`（3104 番の作り物の LLM の口）・`LIVEKIT_PUBLIC_URL`（上の `COMU_E2E_LIVEKIT_URL`）・`CALL_RING_SECONDS=12`・`QUAKE_WS_URL`（作り物の配信）・`VISION_MODEL_PATH`（api の試験と同じ小さい ONNX。`apps/api` から見た道）・`CAR_CHECK_SECONDS=1` を渡す。`LIVEKIT_URL` と鍵は、コンテナの環境変数のまま。Vite には、上の `COMU_WEB_*` を渡す（`webEnv`）。

### APK を作る道具（`apps/tablet/scripts/`）

| 名前 | 意味 | 無い時 | 秘密 |
| --- | --- | --- | --- |
| `COMU_TABLET_SERVER` | APK の、初めのつなぐ先（`https://…`） | デバッグ用は `PUBLIC_ORIGIN`（開発の入口）。本番用は「決めない」 | いいえ |
| `COMU_TABLET_VERSION` | アプリの版の名前（例: `1.2.3`） | `apps/tablet/package.json` の `version` | いいえ |
| `COMU_TABLET_KEYSTORE` | 本番の署名の鍵のファイルの場所（本番用では必ず） | — | 場所は秘密でないが、ファイルは秘密 |
| `COMU_TABLET_KEYSTORE_PASSWORD`・`COMU_TABLET_KEY_ALIAS`・`COMU_TABLET_KEY_PASSWORD` | 鍵のファイルの合言葉・鍵の名前・鍵の合言葉（本番用では必ず） | — | はい |
| `ANDROID_HOME` | Android SDK の場所 | `/opt/android-sdk`（開発コンテナの `Dockerfile` が決める） | いいえ |

読むのは `scripts/apk.ts`・`scripts/install.ts` と、`android/app/build.gradle`（`signingConfigs.release`）→ [タブレットのアプリ](../tablet/README.md)。

### 開発の道具・作り物のパッケージ

| 名前 | 意味 | 無い時 | 読む所 |
| --- | --- | --- | --- |
| `OIDC_ISSUER`・`OIDC_CLIENT_ID`・`OIDC_CLIENT_SECRET`・`PUBLIC_ORIGIN` | 試験用の IdP の起動。`OIDC_ISSUER` が `http://localhost:3001/dev-oidc` の時だけ起きる | — | `packages/fake-oidc/src/dev.ts` |
| `PORT` | 作り物のカメラが待つ所 | `8080` | `packages/fake-onvif-camera/src/main.ts` |
| `ONVIF_USERNAME`・`ONVIF_PASSWORD` | 作り物のカメラの、ONVIF のアカウント（開発専用） | `main.ts` に書いてある、開発専用の値 | 同じ（compose の `camera` が入れる） |
| `STREAM_URI` | 作り物のカメラが、「映像の URL」として答える物 | そのカメラの `/video.y4m` | 同じ（compose は、go2rtc の RTSP を入れる） |
| `HOME_ASSISTANT_URL` | 開発の HA を整えるスクリプトが、つなぐ先 | `http://homeassistant:8123` | `.devcontainer/homeassistant/setup.ts` |
| `COMU_DEV_CAMERA_HOST`・`COMU_DEV_CAMERA_PORT` | そのスクリプトが、HA に足すカメラのつなぐ先 | `camera`・`8080` | 同じ |

compose のサービスそのものの設定（`postgres` の `POSTGRES_USER`・`POSTGRES_PASSWORD`・`POSTGRES_DB`、`homeassistant` の `TZ`）は、[開発環境](devcontainer.md)。

### GitHub Actions に入れる物

リポジトリの設定（Settings → Secrets and variables → Actions）に入れる。作り方と中身は [リリース](../release.md)。

| 種類 | 名前 | 使う所 |
| --- | --- | --- |
| Variable | `COMU_TABLET_SERVER` | `release.yml` の `apk`（→ `COMU_TABLET_SERVER`）。無くてもよい |
| Secret | `ANDROID_KEYSTORE_BASE64` | `apk`。鍵のファイルに戻して、`COMU_TABLET_KEYSTORE` で渡す |
| Secret | `ANDROID_KEYSTORE_PASSWORD`・`ANDROID_KEY_ALIAS`・`ANDROID_KEY_PASSWORD` | `apk`（→ `COMU_TABLET_KEYSTORE_PASSWORD`・`COMU_TABLET_KEY_ALIAS`・`COMU_TABLET_KEY_PASSWORD`） |
| GitHub が出す | `GITHUB_TOKEN` | `image`（ghcr へ push）・`chart`（ghcr へ push・リリースに付ける）・`apk`（リリースに付ける） |

`ci.yml` が渡す値（`check` の `DATABASE_URL`・`REDIS_URL`・`LIVEKIT_*`・`COMU_E2E_LIVEKIT_URL`、`image` の `image.env`）は、どれも試験専用の、作り物の値。workflow のファイルに、そのまま書いてある → [CI とリリースの仕事](ci.md)。

## 動き

- **api**: 起動の時に、`env.ts` が `process.env` を 1 度だけ確かめる（`schema.parse`）。足りなければ、そこで止まる。ほかのコードは、`process.env` を直に読まず、`platform/env.ts` の `env` を使う。
- **開発**: コンテナを作る時に、compose が、`environment` と `.env`（`env_file`）を `app` に入れる。`bun dev` の api は、さらに `bun --env-file=../../.env` で、いまの `.env` も読む（`setup.ts` が、コンテナを作った後に `HOME_ASSISTANT_TOKEN` を入れるため）。
- **本番**: チャートの `templates/deployment.yaml` が、values と Secret から、api のコンテナの `env` を作る。秘密は、`secretKeyRef` で Secret から入れる。

## 決まりと、その訳

- **接続先と鍵を、コードに書かない。** 開発・試験・e2e・本番で、同じコードが、違う相手につながるため。
- **秘密は、git に入れない・表に出さない。** `.env`・`.devcontainer/data/`・署名の鍵のファイルは、開かない。チャートでは、秘密は Secret の側に足す（`values.yaml` の `secret.values` と `templates/secret.yaml`）。`secret.values` で渡した値は、Helm のリリース情報にも残る。先に作った Secret を使うなら `secret.existingSecret`。
- **リポジトリに書いてある鍵は、どれも「開発専用」「試験専用」の作り物。** `compose.yaml`・`livekit.yaml`・`.env.example`・`ci.yml`・`helm/comu/ci/test-values.yaml` にある値は、本物に使わない。
- **api から見た URL と、端末から見た URL を、分けて持つ**（`LIVEKIT_URL` と `LIVEKIT_PUBLIC_URL`）。api は、コンテナやクラスタの中の名前でつなぎ、端末は、LAN から届く名前でつなぐ。
- **`PUBLIC_ORIGIN` は、本番では https。** カメラとマイクが、https でしか使えない（チャートが確かめる）。試験と e2e では、作り物の origin を入れる。
- **`WEB_DIST` は、本番のイメージだけが入れる。** 開発では、Vite が画面を配る。
- **試験は、開発の DB と Redis に触らない。** 接続先は、試験の準備が作り直す。開発コンテナの外（CI）でも、同じ仕組みで動く。

### 環境変数を足す時の順番

1. **`apps/api/src/platform/env.ts`** に足す（形・無い時の値・説明）。無くても動く物は、`optional` か `default` にする（足したとたんに、ほかの人の開発と本番が起きなくなるのを避ける）。
2. **開発の値**: 決まっている値は `.devcontainer/compose.yaml` の `app` の `environment`、マシンごとの値や秘密は `.env.example`（説明つきで。秘密は、値を書かずに、入れ方を書く）。compose を変えたら、コンテナの作り直しが要る。
3. **チャート**: `helm/comu/values.yaml`（説明つきで）と `templates/deployment.yaml`。**秘密の値は、Secret の側**（`values.yaml` の `secret.values`・`templates/secret.yaml`・`deployment.yaml` の `secretKeyRef`）。`helm/comu/ci/test-values.yaml` にも、作り物の値を足す。
4. **CI の `image` の仕事**（`.github/workflows/ci.yml` の `image.env`）: 無いと起きない物は、ここにも足す。
5. 試験と e2e に要るなら、`apps/api/test/setup.ts` と `apps/web/e2e/stack/env.ts` の `apiEnv`。
6. このページの表と、[リリース](../release.md) の「チャートに渡す値」（要る物なら）。

## 試験

- `env.ts` そのものの試験は無い。形が合わなければ、api の試験も e2e も、起動の所で止まる。
- CI の `image` の仕事が、本番のイメージを、要る環境変数だけで起こして、`/api/health` と画面が返るのを確かめる（[CI とリリースの仕事](ci.md)）。
- チャートは、`helm lint --strict` と `helm template` が、要る値が無い時に止まるのを確かめる（[Helm のチャート](helm.md)）。

## つながり

- [土台](../api/platform.md) — `platform/env.ts`・`web-dist.ts`
- [開発環境](devcontainer.md) — compose・`.env` を作る所・HA のトークンを入れる所
- [本番のイメージ](docker.md) — `ENV`
- [Helm のチャート](helm.md) — 値と Secret
- [CI とリリースの仕事](ci.md) — CI が渡す値
- [リリース](../release.md) — GitHub に入れる Secret と Variable・チャートに渡す値
- [タブレットのアプリ](../tablet/README.md) — `COMU_TABLET_*`
- [画面を通した試験](../web/e2e.md) — e2e の一式の値

## まだの事

- **天気予報とニュースは、HA から取る**（2026-12-02。`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` の HA。天気の連携とフィード（feedreader）は、HA の画面で足す）。ニュースの記事の知らせ（`feedreader`）を受けるには、HA の管理者のトークンが要る（ほかのトークンでは、フィードごとに、いちばん新しい記事だけになる）。api は、家の外へ直にはつながない（地震の `QUAKE_WS_URL` へつなぐのは、タブレット）。
- **地震の知らせは、タブレットが直に受け取る**（2026-12-02 に作った）。`QUAKE_WS_URL` は、api がタブレットに教える URL になった（タブレットから届く所を書く）。
- `CALL_RING_SECONDS` と `QUAKE_WS_URL` は、チャートに専用の値が無い（本番で変える事を、考えていない。変えるなら `extraEnv`）。
