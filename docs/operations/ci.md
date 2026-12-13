# CI とリリースの仕事（`.github/workflows/`）

> GitHub Actions の workflow は 2 つ。`ci.yml` は、push とプルリクエストのたびに、lint・型・試験・e2e・チャート・イメージを確かめる。
> `release.yml` は、リリースを出した時に、同じ確かめを通してから、イメージ・チャート・APK を作って出す。

## 役目

受け持つ事:

- **`main` に入る物を確かめる**（`ci.yml`）。手元の `bun run lint`・`typecheck`・`test`・`build`・`e2e` と同じ物を、本物の PostgreSQL・Redis・LiveKit を相手に回す。チャートが描けるか・本番のイメージが、絞った設定で起きるかも見る。
- **リリースの物を作る**（`release.yml`）。イメージ（`ghcr.io/<owner>/comu:<版>`）・チャート（`oci://ghcr.io/<owner>/charts/comu`）・タブレットの APK。版は、どれもリリースのタグと同じ。

受け持たない事:

- **k3s へ入れる事**。infrastructure リポジトリのロールが、出たチャートを入れる。
- **リリースの出し方・初めの 1 回の設定（署名の鍵・リポジトリの Secret と Variable・ghcr の見え方）** → [リリース](../release.md)（ここでは、くり返さない）。
- 整形の直し（`bun run format`）。CI は、検査（`bun run lint`）だけ。

## 中身

| ファイル | いつ走る | 仕事（job） |
| --- | --- | --- |
| `ci.yml`（名前は `CI`） | `main` への push・プルリクエスト・ほかの workflow から呼ばれた時（`workflow_call`） | `check`・`chart`・`image` |
| `release.yml`（名前は `Release`） | GitHub でリリースを出した時（`release` の `published`） | `version`・`check`・`image`・`chart`・`apk` |

走る所は、どの仕事も `ubuntu-latest`。

### `ci.yml`

3 つの仕事は、互いを待たずに走る。

#### `check` — lint・型・試験・ビルド・e2e

一緒に上げるサービス（開発の compose と同じ版）:

| サービス | イメージ | 出すポート | 中身 |
| --- | --- | --- | --- |
| `postgres` | `postgres:17` | 5432 | 利用者・DB とも `comu`（試験専用）。`pg_isready` で、起きるのを待つ |
| `redis` | `redis:8-alpine` | 6379 | `redis-cli ping` で、起きるのを待つ |
| `livekit` | `livekit/livekit-server:v1.13` | 7880・7881・7882/udp | 設定は、環境変数 `LIVEKIT_CONFIG` に直に書く（鍵は試験専用）。参加・退出の webhook を、e2e の api（ホストの 3100。`host.docker.internal`）へ向ける |

仕事の環境変数: `DATABASE_URL`・`REDIS_URL`・`LIVEKIT_URL`・`LIVEKIT_PUBLIC_URL`・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`（どれも `localhost` 向け・試験専用の値）と、`COMU_E2E_LIVEKIT_URL=ws://localhost:7880`（e2e のブラウザがつなぐ LiveKit。開発コンテナの中ではサービス名 `livekit` だが、ここでは `localhost`）。

`PUBLIC_ORIGIN`・`OIDC_*` は、渡さない。試験（`apps/api/test/setup.ts`）と e2e（`apps/web/e2e/stack/`）が、作り物の IdP を起こして、自分で入れる。Home Assistant も、作り物を使う。

| 順 | 手順 | すること |
| --- | --- | --- |
| 1 | `actions/checkout@v4` | ソースを取る |
| 2 | `oven-sh/setup-bun@v2`（`bun-version-file: package.json`） | Bun を入れる。版は、直下の `package.json` の `packageManager`（`bun@1.4.5`）から読む |
| 3 | `bun install --frozen-lockfile` | 依存を入れる（`bun.lock` と合わなければ止まる）。直下の `postinstall` が、Prisma の client を作る |
| 4 | `bun run lint` | Biome の検査（`biome check .`） |
| 5 | `bun run typecheck` | 全部のワークスペースの型の検査 |
| 6 | `bun run test` | 全部の試験（api と、web の `src/**/*.test.ts`）。DB は `comu_test`、Redis は 1 番 |
| 7 | `bun run build` | web のビルド |
| 8 | `bunx playwright install --with-deps chromium`（`apps/web` で） | e2e のブラウザ（Chromium）と、要る OS の部品を入れる |
| 9 | `bun run e2e` | 画面を通した試験。同じ PostgreSQL・Redis を、別の DB（`comu_e2e`）と番号（15 番）で使う |
| 10 | `actions/upload-artifact@v4`（失敗した時だけ） | `apps/web/playwright-report` と `apps/web/test-results` を、`playwright-report` の名前で 7 日残す |

#### `chart` — チャートが描けるか

| 順 | 手順 |
| --- | --- |
| 1 | `actions/checkout@v4` |
| 2 | `helm lint --strict helm/comu -f helm/comu/ci/test-values.yaml` |
| 3 | `helm template comu helm/comu --namespace comu -f helm/comu/ci/test-values.yaml > /dev/null`（通るかだけを見る） |

Helm を入れる手順は、workflow に無い（ランナーに入っている物を使う）。

#### `image` — 本番のイメージが、絞った設定で起きるか

一緒に上げるサービスは、`postgres` と `redis`（`check` と同じ形）。LiveKit は上げない。

| 順 | 手順 | すること |
| --- | --- | --- |
| 1 | `actions/checkout@v4` | |
| 2 | `docker/setup-buildx-action@v3` | Buildx |
| 3 | `docker/build-push-action@v6`（`load: true`・`tags: comu:ci`） | [本番のイメージ](docker.md) を作り、手元の Docker に載せる。層は、GitHub Actions のキャッシュ（`type=gha`）に置く |
| 4 | 「migration を流し、起こして、api と画面が返るのを確かめる」 | 下の通り |
| 5 | `docker logs comu`（失敗した時だけ） | api の記録を出す |

手順 4 の中身:

1. 環境変数のファイル `image.env` を書く（`DATABASE_URL`・`REDIS_URL`・`PUBLIC_ORIGIN=http://localhost:3000`・`OIDC_*`・`LIVEKIT_*`・`HOME=/tmp`・`VISION_MODEL_PATH`＝イメージの中の、試験用の小さい ONNX `/comu/apps/api/src/modules/vision/testdata/tiny-cls.onnx`。試験専用の値）。**LiveKit と OIDC は、相手がいない**（OIDC の発行元は、誰も待っていない `http://localhost:9/`）。起こすだけなら、相手がいなくてよい（通話とログインの時に、初めてつなぐ）。
2. `docker run --network host --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges --env-file image.env` の形で、3 度動かす。**チャートと同じ絞り方**（ファイルを書けない・`/tmp` だけ書ける・権限を全部落とす。利用者は、イメージの `USER bun`）。
   - 1 度目: `bun --bun prisma migrate deploy`（migration）。
   - 2 度目: `bun scripts/vision-check.ts`（絵の特徴を取る仕組み＝ONNX Runtime と sharp が、このイメージで、ファイルを書かずに動くか。`VISION_MODEL_PATH` のモデルで、作った 1 枚の絵の特徴を取り、長さと、かかった時間を言う。取れなければ、0 でない値で終わる）。
   - 3 度目: 何も言わずに起こす（api。名前は `comu`）。
3. `GET /api/health` が通るまで、1 秒ごとに 30 回まで待つ。
4. 確かめる: `/api/health` が通る・`/` と `/manage` が `<title>comu</title>` を含む（api が、ビルド済みの画面を配り、画面の中の道を、入口へ戻している）・`/api/nothing` が 404（無い api の道に、画面を返さない）。

### `release.yml`

workflow 全体の権限は `contents: read`。書く権限は、要る仕事にだけ足す。

```mermaid
flowchart LR
  version --> check
  version --> image
  version --> chart
  version --> apk
  check --> image
  check --> chart
  check --> apk
```

| 仕事 | 待つ仕事 | 足す権限 | すること | 出る物 |
| --- | --- | --- | --- | --- |
| `version` | — | — | リリースのタグが `v数.数.数` の形（`^v[0-9]+\.[0-9]+\.[0-9]+$`）かを確かめる。違えば、訳を出して止まる | `version`（タグから `v` を取った物）と、`registry`（`ghcr.io/<owner を小文字にした物>`。ghcr の名前は、小文字だけ） |
| `check` | `version` | — | `ci.yml` を、そのまま呼ぶ（`uses: ./.github/workflows/ci.yml`）。**出すのは、試験が通った物だけ** | — |
| `image` | `version`・`check` | `packages: write` | ghcr にログイン（`docker/login-action@v3`。`GITHUB_TOKEN`）→ `docker/build-push-action@v6` で作って push | `<registry>/comu:<版>`。ラベルは `org.opencontainers.image.title`・`source`・`version`・`revision` |
| `chart` | `version`・`check` | `contents: write`・`packages: write` | `helm package helm/comu --version <版> --app-version <版> --destination out` → `helm registry login ghcr.io` → `helm push out/comu-<版>.tgz oci://<registry>/charts` → `gh release upload <タグ> out/comu-<版>.tgz --clobber` | `oci://<registry>/charts/comu`（版つき）と、リリースに付く `comu-<版>.tgz` |
| `apk` | `version`・`check` | `contents: write` | 下の通り | リリースに付く `comu-<版>.apk` |

`apk` の手順:

| 順 | 手順 | すること |
| --- | --- | --- |
| 1 | `actions/checkout@v4` | |
| 2 | `oven-sh/setup-bun@v2`（`bun-version-file: package.json`） | Bun |
| 3 | `actions/setup-java@v4`（`temurin`・`21`） | JDK 21（開発コンテナと同じ版） |
| 4 | `bun install --frozen-lockfile` | 依存 |
| 5 | 「署名の鍵を置く」 | Secret `ANDROID_KEYSTORE_BASE64` を戻して、`$RUNNER_TEMP/release.keystore` に置く。**Secret が無ければ、訳を出して止まる** |
| 6 | `bun run --filter '@comu/tablet' apk:release` | `apps/tablet/scripts/apk.ts --release`。渡す環境変数は、下の表 |
| 7 | `gh release upload <タグ> apps/tablet/out/comu-<版>.apk --clobber` | リリースに付ける |

`apk` の仕事の環境変数 `TZ: Asia/Tokyo` は、アプリに出る「作った時」（`apk.ts` の `builtAt()`。ブラウザの名乗りの `ComuTablet/<版> (<作った時>)` に入る）を、日本の時刻にするため。

手順 6 に渡す物:

| 環境変数 | 元 | 中身 |
| --- | --- | --- |
| `COMU_TABLET_SERVER` | リポジトリの Variable `COMU_TABLET_SERVER` | タブレットの、初めのつなぐ先。無くてもよい（無い時は、アプリを初めて起こした時に、タブレットで入れる。後からも変えられる） |
| `COMU_TABLET_VERSION` | `version` の `version` | APK の版の名前。版の番号（versionCode）は、`apk.ts` が、ここから作る |
| `COMU_TABLET_KEYSTORE` | 手順 5 で置いたファイル | 署名の鍵 |
| `COMU_TABLET_KEYSTORE_PASSWORD`・`COMU_TABLET_KEY_ALIAS`・`COMU_TABLET_KEY_PASSWORD` | Secret `ANDROID_KEYSTORE_PASSWORD`・`ANDROID_KEY_ALIAS`・`ANDROID_KEY_PASSWORD` | 鍵の合言葉と名前 |

`apk.ts` が、これらをどう使うかは [タブレットのアプリ](../tablet/README.md)。

## 外との約束

- **リリースのタグ**: `v1.2.3` の形だけ。ほかの形（`v1.2`・`1.2.3`・`v1.2.3-rc1`）は、`version` の仕事で止まる。
- **出る物の名前**（版は、タグから `v` を取った物）:
  - イメージ: `ghcr.io/<owner>/comu:<版>`
  - チャート: `oci://ghcr.io/<owner>/charts/comu`（版は `<版>`。`appVersion` も同じなので、既定で、同じ版のイメージを使う）と、リリースの `comu-<版>.tgz`
  - APK: リリースの `comu-<版>.apk`
- **要るリポジトリの設定**（Settings → Secrets and variables → Actions）: Variable `COMU_TABLET_SERVER`（無くてもよい）、Secret `ANDROID_KEYSTORE_BASE64`・`ANDROID_KEYSTORE_PASSWORD`・`ANDROID_KEY_ALIAS`・`ANDROID_KEY_PASSWORD`。作り方と入れ方は [リリース](../release.md)。
- **`ci.yml` は、呼ばれる側にもなる**（`workflow_call`）。入力も、出す値も無い。

## 決まりと、その訳

- **試験は、本物の PostgreSQL・Redis・LiveKit を使う。** モックにしない、というリポジトリの決まりを、CI でも守る。版は、開発の compose と同じにする（`.devcontainer/compose.yaml` を上げたら、ここも上げる）。
- **Bun の版は、`package.json` の `packageManager` から読む。** workflow には、版を書かない（`Dockerfile` の `BUN_VERSION` は、別に書いてあるので、一緒に上げる）。
- **依存は `--frozen-lockfile`。** `bun.lock` と合わない物は、入れずに止める。
- **イメージは、チャートと同じ絞り方で動かして確かめる。** api が、`/tmp` のほかに書いていないか・root でなくても動くかを、クラスタへ入れる前に見つける。
- **リリースは、CI と同じ確かめを通してから作る**（`check` が `ci.yml` を呼ぶ）。`image`・`chart`・`apk` は、`check` を待つ。
- **版は、リリースのタグが元。** イメージ・チャート・APK の版は、ここで入れる。リポジトリの中の版（`Chart.yaml`・`apps/tablet/package.json` の `version`）は、開発の時の仮の物。
- **権限は、仕事ごとに、要る分だけ**（全体は `contents: read`。push する仕事にだけ `packages: write`、リリースに付ける仕事にだけ `contents: write`）。
- **署名の鍵は、Secret からだけ取り、リポジトリには置かない。** 鍵が変わると、タブレットの APK は上書きできず、入れ直しと登録のやり直しになる（`release.yml` の頭の注意）。
- **リリースに付ける時は `--clobber`。** 同じリリースで workflow をやり直しても、上書きして通る。
- **環境変数を足したら、`image` の仕事の `image.env` にも足す**（「必ず」の物を足して、ここに足さないと、api が起きずに落ちる）。順番の全体は [環境変数](env.md)。
- **試験専用の値（DB の合言葉・LiveKit の鍵・OIDC の秘密）は、workflow に直に書いてある。** 本番では使わない物（LiveKit の鍵と OIDC の秘密は、名前で `not-for-production` と名乗らせてある）。本番の秘密は、書かない。

## 試験

workflow そのものの試験は、無い。確かめ方:

- プルリクエストを出すと、`ci.yml` が走る。
- 手元では、同じ命令を回す: `bun run lint`・`bun run typecheck`・`bun run test`・`bun run build`・`bun run e2e`、`helm lint --strict helm/comu -f helm/comu/ci/test-values.yaml`、`docker build -t comu .`（[リリース](../release.md) の「手元で確かめる」）。
- `release.yml` は、リリースを出さないと走らない。

このページを書く時に、GitHub の側の結果（通ったか）は、見ていない（**未確認**。開発コンテナに `gh` が無い）。

## つながり

- [リリース](../release.md) — リリースの出し方と、初めの 1 回の設定
- [本番のイメージ](docker.md)・[Helm のチャート](helm.md) — 作る物・確かめる物
- [タブレットのアプリ](../tablet/README.md) — `apk.ts`（署名・版の番号・出る場所）
- [環境変数](env.md) — `image.env` に書く物
- [api の全体](../api/README.md) — 試験の準備（`test/setup.ts`）
- [画面を通した試験](../web/e2e.md) — e2e の土台（ポート・DB・LiveKit のつなぎ先）
- [開発環境](devcontainer.md) — サービスの版の元（compose）

## まだの事

- **イメージは amd64 だけ。** `release.yml` の `image` は、CPU の形を指定していない（ランナーの形で作る）。[開発計画](../plan.md#6-技術) は「amd64 だけ（k3s のノードが、Proxmox の上の VM なので）」としている。
- **Android SDK を入れる手順は、`release.yml` に無い。** `apk.ts` は、`ANDROID_HOME`（無ければ `/opt/android-sdk`）を使う。ランナーに入っている SDK に頼っている形で、リリースの `apk` が、実際に通ったかは **未確認**。
- **`Dockerfile` の `manifests` が、`packages/fake-onvif-camera/package.json` を写していない**事で、`image` の仕事が止まらないかも **未確認**（[本番のイメージ](docker.md) の「まだの事」）。
- Home Assistant は、必ず要る物にした（2026-12-02）。`image` の仕事の `image.env` は、届かない HA（`http://localhost:9`）と、作り物のトークンを渡す（api は、起きて、つなぎ直し続けるだけ。`/api/health` は HA を見ない）。
