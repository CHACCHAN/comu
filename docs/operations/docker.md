# 本番のイメージ（`Dockerfile`・`.dockerignore`）

> 本番のイメージは 1 つ。api（Hono + Bun）が、ビルド済みの画面（`apps/web`）も配る。
> DB の migration も、同じイメージで流す。root でなく、ファイルを書けない設定で動く。

## 役目

受け持つ事:

- **api を動かすのに要る物だけ**を入れたイメージを作る（api のソース・`packages/shared`・動かすのに要る依存・Prisma の client と CLI・ビルド済みの画面）。
- **migration を流せる**ようにする（`bun --bun prisma migrate deploy`）。

受け持たない事:

- PostgreSQL・Redis・LiveKit・Home Assistant・Authentik。イメージには入らない（Redis はチャートが、ほかは comu の外で入れる → [Helm のチャート](helm.md)）。
- タブレットの APK（リリースの workflow が、別に作る → [CI とリリースの仕事](ci.md)）。
- 開発コンテナのイメージ（`.devcontainer/Dockerfile` は別物 → [開発環境](devcontainer.md)）。
- イメージの版と、置き場所（`ghcr.io/chacchan/comu:<版>`）。リリースの workflow が、タグから決める → [リリース](../release.md)。

**1 つにしてある事で、成り立っている事**: 画面と api が、同じ origin になる（api は、`GET /api/health` のほかは、同じ origin からしか呼べない作り）。Ingress の道は、`/` の 1 本で済む（[Helm のチャート](helm.md)）。リリースで出すイメージも、版も、1 つ。

## 中身

| ファイル | すること |
| --- | --- |
| `Dockerfile` | 本番のイメージ。段（stage）は 5 つ |
| `.dockerignore` | イメージを作る時に、Docker へ渡さない物 |

### `Dockerfile` の段

元のイメージは `oven/bun:${BUN_VERSION}-slim`（`ARG BUN_VERSION=1.4.5`。直下の `package.json` の `packageManager` と同じ版）。作業の場所は `/comu`。

| 段 | 元 | すること | 訳 |
| --- | --- | --- | --- |
| `base` | `oven/bun:1.4.5-slim` | `WORKDIR /comu` だけ | ほかの段の土台 |
| `manifests` | `base` | 依存を入れるのに要るファイルだけを写す: 直下の `package.json`・`bun.lock`、`apps/api`・`apps/web`・`apps/tablet`・`packages/shared`・`packages/fake-oidc`・`packages/fake-home-assistant`・`packages/fake-llm` の `package.json`、`apps/api/prisma7.config.ts`、`apps/api/prisma/` | ソースを直しても、依存の層を作り直さないように。本番で使わないワークスペース（`apps/tablet`・作り物のパッケージ）も、`package.json` だけは写してある。Prisma の schema は、依存を入れた後に client を作る（直下の `postinstall`）のに要る |
| `build` | `manifests` | `bun install --frozen-lockfile`（開発用の依存も）→ `tsconfig.base.json`・`packages/shared`・`apps/api`・`apps/web` を写す → `bun run build`（Vite） | 画面をビルドする（`bun run build`＝`vite build`）。`apps/api` も写してある（画面は、`@comu/api` に頼り、型 `AppType` を `import type` で読む） |
| `runtime-deps` | `manifests` | `bun install --frozen-lockfile --production --filter '@comu/api'` → `cd apps/api && bun --bun prisma generate` | 動かすのに要る依存だけ（api と、api が使う shared）。絞って入れた時は、直下の `postinstall` が走らないので、Prisma の client（`apps/api/src/generated/prisma`）を、ここで作る。その後で、ONNX Runtime（`onnxruntime-node`）の、この CPU の Linux のほかの実行ファイル（macOS・Windows・別の CPU）を消す（下の「ONNX Runtime を絞る」） |
| `runtime` | `base` | 下の「できあがるイメージ」 | 本番のイメージ |

`bun install` の 2 か所は、`--mount=type=cache,target=/root/.bun/install/cache` で、落とした物を、作り直しの間で使い回す（1 行目の `# syntax=docker/dockerfile:1` が要る）。

### できあがるイメージ（`runtime`）

| 物 | 元 | 訳 |
| --- | --- | --- |
| `/comu/node_modules` | `runtime-deps` | 動かすのに要る依存だけ（開発用の依存・Vite・Playwright・Biome は入らない）。絵の特徴を取る仕組み（`onnxruntime-node`・`sharp`）は入るが、**モデルは入らない**（動かす所で、ボリュームで渡す。`VISION_MODEL_PATH`） |
| `/comu/apps/api`（先に `runtime-deps` から、後にソースを重ねる） | `runtime-deps` と、ビルドの元 | `runtime-deps` の分は、作った Prisma の client（`src/generated/prisma`）と、ワークスペースの `node_modules`。その上に、api のソース・`prisma/`（schema と migration）・`prisma7.config.ts` を重ねる |
| `/comu/packages/shared`（同じく、2 度） | `runtime-deps` と、ビルドの元 | api が、TypeScript のまま読む |
| `/comu/package.json`・`/comu/tsconfig.base.json` | ビルドの元 | ワークスペースの根と、`apps/api/tsconfig.json` が `extends` する土台 |
| `/comu/apps/web/dist` | `build` | ビルド済みの画面 |

イメージに焼いてある環境変数:

| 名前 | 値 | 訳 |
| --- | --- | --- |
| `NODE_ENV` | `production` | 本番の印 |
| `PORT` | `3000` | api が待つポート（`EXPOSE 3000`） |
| `WEB_DIST` | `/comu/apps/web/dist` | あれば、api が画面も配る |
| `CHECKPOINT_DISABLE` | `1` | Prisma の CLI が、外へ版を問い合わせないようにする |

終わりに、`USER bun`（`oven/bun` のイメージにいる利用者。uid 1000）・`WORKDIR /comu/apps/api`・`CMD ["bun", "src/index.ts"]`。Bun が、TypeScript をそのまま動かす（api は、ビルドしない）。

### `.dockerignore`

| 渡さない物 | 訳 |
| --- | --- |
| `.git`・`.github`・`.devcontainer`・`docs`・`helm` | イメージに要らない |
| `.env`・`.env.*` | 秘密を、イメージを作る所へ渡さない |
| `**/node_modules`・`**/dist`・`**/out`・`**/coverage`・`**/*.tsbuildinfo`・`**/*.log`・`**/test-results`・`**/playwright-report` | 手元でできた物。イメージの中で、入れ直す・作り直す |
| `**/generated/prisma` | Prisma が作る client。イメージの中で作り直す |
| `**/*.test.ts`・`**/*.test.tsx`・`apps/api/test`・`apps/web/e2e` | 試験 |
| `apps/web/scripts` | 手で回す道具（PWA のアイコンを作る）。作った PNG は `public/` にあり、`dist` に入る |
| `apps/tablet/*`（`package.json` だけは渡す） | APK は、別に作る。依存を入れるのに、`package.json` だけ要る |

## 外との約束

- **待つ口**: 3000 番（HTTP と、合図の WebSocket）。
- **要る環境変数**: `apps/api/src/platform/env.ts` の「必ず」の物 → [環境変数](env.md)。
- **起こし方**: 何も言わなければ api（`bun src/index.ts`）。migration は、同じイメージで、コマンドを `bun --bun prisma migrate deploy` に替えて流す（作業の場所は `/comu/apps/api` のまま。`prisma7.config.ts` を、そこから読む）。
- **書く所**: `/tmp` だけ。ほかは、読むだけでよい。
- **確かめる口**: `GET /api/health`（DB と Redis に届けば 200、届かなければ 503）。

## 動き

### api が、画面を配る（`WEB_DIST`）

環境変数 `WEB_DIST` がある時だけ、api の道でない物が、`platform/web-dist.ts` の `serveWebDist` へ来る（`apps/api/src/app.ts`）。

- GET と HEAD だけ。`/api` で始まる道は、通り過ぎる。
- ファイルがあれば、そのファイル。
- 拡張子の無い道（画面の中の道。例: `/manage`）は、入口（`index.html`）。
- 拡張子があるのに無い物は、404（無いスクリプトに、入口の HTML を返さない）。
- `/assets/` の下（名前に、中身の印が入っている）は、ずっと覚えさせる（`immutable`）。ほか（入口の HTML など）は、毎回確かめさせる（`no-cache`）。新しい版を出した時に、古い画面が残らないように。

画面の版（ビルドのたびに変わる）は、Vite が、入口の HTML に `<meta name="comu-build">` で入れる。api は、起きている間、それを読んで、合図の `hello` で知らせる。壁のタブレットは、版が違えば、自分で読み込み直す。

### migration

チャートの initContainer（`migrate`）が、api を起こす前に、同じイメージで `bun --bun prisma migrate deploy` を流す（[Helm のチャート](helm.md)）。済んでいれば、何もしない。失敗すると、新しい Pod は起きず、古い Pod が動き続ける。`HOME=/tmp` を渡す（ファイルを書けない設定で、Prisma の CLI が、書ける所を使うように）。

### ONNX Runtime を絞る

`onnxruntime-node` は、全部の OS と CPU の実行ファイルを、1 つのパッケージに持って来る（約 300 MB）。`runtime-deps` の段が、作っている CPU（`uname -m` → `x64` か `arm64`）の Linux の分だけを残して、ほかを消す（約 47 MB になる）。

- 場所は `node_modules/.bun/onnxruntime-node@<版>/node_modules/onnxruntime-node/bin/napi-v<番号>/<OS>/<CPU>/`（Bun は、パッケージの本体を `node_modules/.bun/` の下に置く）。版と番号は `*` で受けるので、版を上げても、そのまま通る。
- 消す前に、残す側（`linux/<CPU>/onnxruntime_binding.node`）が**ある事を確かめる**。パッケージの中の形が変わったら、黙って全部残す・全部消すのではなく、ビルドが止まる。
- `sharp` は、OS と CPU ごとの別のパッケージ（`@img/sharp-linux-x64` など）を、Bun が、入れる所の分だけ入れる。絞らなくてよい。
- モデル（DINOv3 ViT-S/16 は 86 MB ほど。ライセンスは Meta の DINOv3 License）を、イメージに入れない訳: 替えられるようにするため（`VISION_MODEL_PATH` を変えるだけ）と、ライセンスの違う重みを、comu のイメージと一緒に配らないため。

### 手元で確かめる

```sh
docker build -t comu .
```

CI の `image` の仕事が、作ったイメージを、チャートと同じ絞り方（`--read-only`・`--tmpfs /tmp`・`--cap-drop ALL`・`no-new-privileges`）で起こして、migration・絵の特徴を取る仕組み（`bun scripts/vision-check.ts`）・`/api/health`・画面（`/` と `/manage`）・無い api の道が 404 になる事を、確かめる（[CI とリリースの仕事](ci.md)）。

2026-12-13 に、手元で作って確かめた: イメージは 913 MB（うち `/comu/node_modules` が 453 MB。`onnxruntime-node` は 294 MB → 47 MB）。同じ絞り方（`--read-only`・`--tmpfs /tmp`・`--cap-drop ALL`・uid 1000）で、`bun scripts/vision-check.ts` が、試験用の小さいモデルでも、読むだけのボリュームに置いた本物の DINOv3 ViT-S/16 でも通った（特徴の長さ 384・初めの 1 枚 451 ms・次の 1 枚 130 ms）。

## 決まりと、その訳

- **api が、動く時に使うパッケージは、`dependencies` に置く。** イメージに入るのは、`bun install --production --filter '@comu/api'` の分だけ。`devDependencies` に置いた物は、本番で「無い」になる。**Prisma の CLI（`prisma`）も `dependencies`**。migration を、同じイメージで流すため。
- **試験と開発のためのパッケージ（`@comu/fake-oidc`・`@comu/fake-home-assistant`・`@comu/fake-llm`）は、`devDependencies`。** 本番のイメージには、中身が入らない（`manifests` に写すのは、`package.json` だけ）。
- **イメージに入れるファイルを足す時は、`Dockerfile` と `.dockerignore` の両方を見る。** api が、動く時に読むファイル（ソースのほかの物）を足したら、`runtime` に写っているか・`.dockerignore` で落としていないかを確かめる。**ワークスペースを足したら、`manifests` に、その `package.json` を足す**（`apps/tablet`・`fake-oidc`・`fake-home-assistant` は、そうしてある。足さなくても `bun install --frozen-lockfile` が通るかは、未確認 →「まだの事」）。
- **api は、`/tmp` のほかにファイルを書かない。** チャートが、根のファイルシステムを読むだけにする（`readOnlyRootFilesystem`）。アップロードされた画像・音・写真は、DB に置く。
- **root で動かさない**（`USER bun`。uid 1000）。チャートの `runAsUser: 1000` と合わせてある。
- **秘密を、イメージに焼かない。** `.env` は、Docker へ渡さない。鍵と接続先は、動かす時の環境変数でもらう。
- **`WEB_DIST` は、ここだけが入れる。** 開発では、Vite が画面を配る。
- **Bun の版は、3 か所でそろえる**: 直下の `package.json` の `packageManager`（CI が読む）・`Dockerfile` の `BUN_VERSION`・`.devcontainer/compose.yaml` の `camera` のイメージ（`oven/bun:1.4.5-alpine`）。
- **CPU は amd64 だけ**（リリースの `image` の仕事は、ほかの形を指定していない。k3s のノードが、Proxmox の上の VM なので。[開発計画](../plan.md#6-技術) の「本番」）。
- **版は、リリースのタグが元。** イメージのタグと、ラベル（`org.opencontainers.image.version` など）は、リリースの workflow が入れる。`Dockerfile` には、版を書かない。

## 試験

- **CI の `image` の仕事**（`.github/workflows/ci.yml`）: イメージを作り、ファイルを書けない・root でない・権限を全部落とした形で、migration を流し、絵の特徴を取る仕組みを 1 度動かし（`scripts/vision-check.ts`。モデルは、ソースと一緒に入っている試験用の小さい物）、api を起こして、`/api/health`・`/`・`/manage`・`/api/nothing`（404）を確かめる。プルリクエストと `main` への push のたびに走る。
- **`apps/api/src/platform/web-dist.test.ts`**: 画面の配り方（ファイル・入口へ戻す・`..` で外へ出さない、など）。
- 手元では `docker build -t comu .`。

## つながり

- [Helm のチャート](helm.md) — このイメージの動かし方（securityContext・migration・probe）
- [CI とリリースの仕事](ci.md) — イメージを作る・確かめる・push する
- [環境変数](env.md) — 要る環境変数
- [リリース](../release.md) — リリースの出し方
- [土台](../api/platform.md) — `web-dist.ts`・`env.ts`
- [データ](../api/data.md) — migration
- [web の全体](../web/README.md) — ビルドと、画面の版
- [開発計画](../plan.md#6-技術) の 6 章「本番（k3s）」

## まだの事

- **`manifests` に、`packages/fake-onvif-camera/package.json` を写していない。** `bun.lock` には、このワークスペースが載っている（依存は無い）。ほかの作り物（`fake-oidc`・`fake-home-assistant`・`fake-llm`）は写してある。このままでも `bun install --frozen-lockfile` は通る（2026-12-01 に、`build` と `runtime-deps` の段まで作って確かめた）。依存を持たせた時は、通らなくなるかもしれないので、その時に `COPY packages/fake-onvif-camera/package.json packages/fake-onvif-camera/` を足す。
- Home Assistant は、必ず要る物にした（2026-12-02）。イメージそのものは変わらないが、起こすのに `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` が要る（CI の `image` の仕事も渡している）。
- イメージの中に、健康を確かめる命令（`HEALTHCHECK`）は書いていない。確かめるのは、チャートの probe。
