# リポジトリの地図（`/`）

> リポジトリの直下に何があるか。どのディレクトリが何を受け持ち、どのページに詳しい事が書いてあるか。

## 役目

comu は、1 つのリポジトリ（Bun の workspaces）に、サーバー・画面・タブレットのアプリ・試験のための作り物・動かす設定の全部を置く。
このページは、その入口。ここから、ディレクトリごとのページへ進む。

## 中身

### ディレクトリ

| 場所 | 中身 | ページ |
| --- | --- | --- |
| `apps/api/` | サーバー（Hono + Bun）。モジュラモノリス。本番では、ビルド済みの画面も配る | [api の全体](api/README.md) |
| `apps/api/src/platform/` | 土台（env・db・redis・http・principal・events）。どのモジュールからも使える | [土台](api/platform.md) |
| `apps/api/src/modules/` | 機能のモジュール（`auth`・`devices`・`rooms`・`sounds`・`realtime`・`calls`・`cameras`・`homeassistant`・`llm`・`home`） | [目次の「api」](README.md#apiappsapi) |
| `apps/api/prisma/` | schema と migration | [データ](api/data.md) |
| `apps/api/test/` | 試験の準備と、モジュールの決まりの検査 | [api の全体](api/README.md) |
| `apps/web/` | 画面（React + Vite）。タブレットも、スマホ・パソコンも、同じアプリを開き、道で側が分かれる（`/kiosk`＝キオスク、`/ui`＝クライアント。`/` は振り分けるだけ） | [web の全体](web/README.md) |
| `apps/web/src/entry/` | 送り主が、まだ分からない時（確かめている間・api に届かない時） | [入口](web/entry.md) |
| `apps/web/src/kiosk/` | キオスク（壁のタブレット）の側。道は `/kiosk`。タブレットの登録と、キオスクの面（ホーム・部屋・カメラ・人・いまの様子）も、ここ | [キオスク](web/kiosk.md) |
| `apps/web/src/client/` | クライアント（スマホ・パソコン）の側。道は `/ui`。ログインと管理も、ここ | [クライアント](web/client.md) |
| `apps/web/src/ui/` | 共通の部品（型）と、色・大きさの値 | [部品](web/ui.md) |
| `apps/web/src/client/manage/` | 管理のダイアログ | [管理の操作](web/manage.md) |
| `apps/web/src/screens/` | 両方の側が使う物（様子の決め方・カメラの面の働き・人の一覧・続いている通話・出られなかった呼び出し）。キオスクの面は、2026-12-02 に `kiosk/` へ移した | [両方が使う面](web/screens.md) |
| `apps/web/src/calls/` | 通話 | [通話](web/calls.md) |
| `apps/web/src/cameras/` | カメラの映像 | [カメラの映像](web/cameras.md) |
| `apps/web/src/alerts/` | 地震の知らせ | [地震の知らせ](web/alerts.md) |
| `apps/web/src/realtime/` | サーバーからの合図 | [合図の受け取り](web/realtime.md) |
| `apps/web/src/sound-panel/` | サウンドパネル | [サウンドパネル](web/sound-panel.md) |
| `apps/web/e2e/` | 画面を通した試験（Playwright）と、写真・検査の道具 | [画面を通した試験](web/e2e.md) |
| `apps/tablet/` | タブレットのアプリ（Capacitor 8 の APK。中身は殻で、WebView がサーバーの画面を開く） | [タブレットのアプリ](tablet/README.md) |
| `packages/shared/` | api と web の約束（Zod のスキーマと型） | [shared](packages/shared.md) |
| `packages/fake-oidc/` | 開発と試験のための、作り物の IdP | [fake-oidc](packages/fake-oidc.md) |
| `packages/fake-home-assistant/` | 試験と e2e のための、作り物の Home Assistant | [fake-home-assistant](packages/fake-home-assistant.md) |
| `packages/fake-onvif-camera/` | 開発の Home Assistant に入れる、作り物の ONVIF カメラ | [fake-onvif-camera](packages/fake-onvif-camera.md) |
| `packages/fake-llm/` | 試験と e2e のための、作り物の LLM の口（LiteLLM の代わり） | [fake-llm](packages/fake-llm.md) |
| `.devcontainer/` | 開発コンテナと、一緒に上がるサービス（PostgreSQL・Redis・LiveKit・Home Assistant・カメラ・go2rtc・Caddy） | [開発環境](operations/devcontainer.md) |
| `helm/comu/` | Helm のチャート（comu と Redis） | [Helm のチャート](operations/helm.md) |
| `.github/workflows/` | CI（`ci.yml`）とリリース（`release.yml`） | [CI とリリースの仕事](operations/ci.md) |
| `docs/` | この wiki | [wiki の入口](README.md) |

### 直下のファイル

| ファイル | すること |
| --- | --- |
| `README.md` | 開発の始め方（開発コンテナ → `bun dev` → 入口の URL）と、コマンドの短い表 |
| `CLAUDE.md` | エージェント（Claude）が毎回読む決まり。技術・配置・コマンド・決まり・進め方。短く保ち、詳しい事はこの wiki に書く → [エージェントの道具](operations/agents.md) |
| `package.json` | workspaces（`apps/*`・`packages/*`）と、直下で使うコマンド。`postinstall` で Prisma の client を作る |
| `bun.lock` | 依存の版の固定。パッケージの操作は `bun` だけで行う（`npm`・`yarn`・`pnpm` は使わない） |
| `biome.json` | 整形と lint（Biome）の設定 → [開発環境](operations/devcontainer.md) の「直下の設定ファイル」 |
| `tsconfig.base.json` | 全部のパッケージが元にする TypeScript の設定 |
| `.editorconfig` | エディタの字下げと改行 |
| `Dockerfile`・`.dockerignore` | 本番のイメージ（1 つ） → [本番のイメージ](operations/docker.md) |
| `.env.example` | 開発の環境変数のひな形（秘密は入っていない） → [環境変数](operations/env.md) |
| `.gitignore` | git に入れない物（下の「git に入れない物」） |
| `LICENSE` | MIT |

### git に入れない物

| 物 | 訳 |
| --- | --- |
| `.env`・`.env.*`（`.env.example` は入れる） | 秘密（鍵・トークン）と、マシンごとの値（LAN の IP）が入る |
| `.devcontainer/data/` | 開発のサービスが書くデータ（DB・Home Assistant・go2rtc）。秘密を含む |
| `.devcontainer/caddy/data/` | Caddy の内部の CA（秘密鍵を含む）。マシンごとに作られる |
| `comu-release.keystore` | APK に署名する鍵 → [リリース](release.md) |
| `**/generated/prisma/` | Prisma が作る client（`bun install` の後に作られる） |
| `node_modules/`・`dist/`・`coverage/`・`*.tsbuildinfo`・`*.log` | 作られる物 |
| `test-results/`・`playwright-report/` | Playwright の結果 |
| `apps/web/e2e/design-preview/shots/` | 見た目を確かめる写真（`apps/web/.gitignore`） |

## 外との約束

直下で使うコマンド（`package.json` の `scripts`）。どれも、リポジトリの直下で、開発コンテナの中で実行する。

| コマンド | すること | 中身 |
| --- | --- | --- |
| `bun dev` | api（3000）・web（5173）・試験用の IdP（3001）を起動 | `@comu/api`・`@comu/web`・`@comu/fake-oidc` の `dev` を並べて動かす |
| `bun run lint`／`bun run format` | Biome の検査／直し | `biome check .`／`biome check --write .` |
| `bun run typecheck` | 全部の型の検査 | 全部のパッケージの `typecheck` |
| `bun run test` | 全部の試験（api と、web の `src/**/*.test.ts`） | 全部のパッケージの `test`。PostgreSQL と Redis は、compose の本物 |
| `bun run e2e` | 画面を通した試験（Playwright） | `@comu/web` の `e2e` → [画面を通した試験](web/e2e.md) |
| `bun run build` | web のビルド | `@comu/web` の `build` |
| `bun run apk`／`bun run apk:install` | タブレットの APK を作る／入れる | `@comu/tablet` → [タブレットのアプリ](tablet/README.md) |
| `bun run --filter '@comu/api' db:migrate` | schema を変えた後、migration を作って当てる | → [データ](api/data.md) |
| `docker build -t comu .` | 本番のイメージを作る | → [本番のイメージ](operations/docker.md) |
| `helm lint --strict helm/comu -f helm/comu/ci/test-values.yaml` | チャートを確かめる | → [Helm のチャート](operations/helm.md) |

## 動き

物どうしのつながり（詳しい図は [開発計画](plan.md) の 2 章）。

```mermaid
flowchart LR
  tablet["apps/tablet<br>APK（殻）"] -- WebView が開く --> web
  browser["ブラウザ・PWA"] --> web["apps/web<br>画面"]
  web -- "Hono の RPC・WebSocket" --> api["apps/api<br>サーバー"]
  web -. 型とスキーマ .- shared["packages/shared"]
  api -. 型とスキーマ .- shared
  api --> pg[(PostgreSQL)]
  api --> redis[(Redis)]
  api --> livekit[LiveKit]
  api --> ha[Home Assistant]
  api -- OIDC --> idp["Authentik<br>（開発と試験は packages/fake-oidc）"]
```

- **画面は 1 つ。** タブレットの APK は殻で、WebView がサーバーの画面（`apps/web`）を開く。機能を直しても、APK は入れ直さない。
- **api と web の約束は `packages/shared`。** 道（URL）の型は、api の `AppType` を web が Hono の RPC クライアントで使う。
- **本番のイメージは 1 つ。** api が、ビルド済みの画面も配る。開発では、Vite（5173）と api（3000）を別に動かし、Caddy が 1 つの入口にまとめる。

## 決まりと、その訳

- **モジュラモノリス。** api の機能は `apps/api/src/modules/<名前>/` に分け、外からは `index.ts` が出している物だけを使う。モジュールどうしは import しない。
  1 つのイメージで動かす手軽さを保ったまま、機能どうしが絡まないようにするため。検査は `apps/api/test/module-boundaries.test.ts` → [api の全体](api/README.md)
- **パッケージの操作は `bun` だけ。** 鍵のファイル（`bun.lock`）を 1 つに保つため。
- **Prisma は 7 系に固定。** npm の `latest` が 8 の RC を指すので、版を書かずに `bun add prisma` しない → [データ](api/data.md)
- **接続先と鍵は、環境変数から読む。** コードに直接書かない → [環境変数](operations/env.md)
- **秘密は git に入れない。** 上の「git に入れない物」。開発のデータは、名前付きボリュームにせず、`.devcontainer/data/` の下に置く → [開発環境](operations/devcontainer.md)
- **commit と push は、利用者に頼まれた時だけ。**

## 逆引き（したい事 → 見る所）

| したい事 | 見るページ |
| --- | --- |
| 道（URL）を足す・変える | そのモジュールのページ → [shared](packages/shared.md)（約束）→ [web の全体](web/README.md)（`queries.ts`） |
| 表を足す・変える | [データ](api/data.md) |
| 画面を作る・直す | [エージェントの道具](operations/agents.md)（画面を作る時の手順）→ [部品](web/ui.md) → [両方が使う面](web/screens.md)・[キオスク](web/kiosk.md)・[クライアント](web/client.md) |
| 画面に出ている一覧を、ほかの画面にもすぐ出す | [realtime](api/modules/realtime.md) と [合図の受け取り](web/realtime.md) |
| 通話の動きを変える | [calls](api/modules/calls.md) と [通話](web/calls.md) |
| LLM（部屋の絵の候補） | [llm](api/modules/llm.md)・[管理の操作](web/manage.md)・[fake-llm](packages/fake-llm.md) |
| カメラ・Home Assistant | [cameras](api/modules/cameras.md)・[homeassistant](api/modules/homeassistant.md)・[カメラの映像](web/cameras.md) |
| 環境変数を足す | [環境変数](operations/env.md) |
| タブレットにしか無い働き（音量・明るさ） | [タブレットのアプリ](tablet/README.md) |
| 試験を書く | api は各モジュールのページの「試験」と [api の全体](api/README.md)、画面は [画面を通した試験](web/e2e.md) |
| リリースを出す | [リリース](release.md) |

## つながり

- [wiki の入口](README.md) ／ [開発計画](plan.md)

## まだの事

- 画面は、キオスク（壁のタブレット。`/kiosk`）と、クライアント（スマホ・パソコン。`/ui`）の、別のコンポーネントに分けてある（2026-12-01 に決まり、側だけの物を `entry/`・`kiosk/`・`client/` に分けた。`/` は振り分けるだけ）。キオスクは、壁のタブレットの大きさだけに合わせ、部屋の面・カメラの面・人は、両方の側が `apps/web/src/screens/` の同じ面を置く（2026-12-02。部品は共通で、側で違うのは、並べ方と項目の数と大きさ）。見た目は、2026-12-13 に、前の「ふつうの Web」の形（平ら・四角・細い線）から、Liquid Glass（iOS・iPadOS に寄せた形）へ移した（[部品](web/ui.md) の「見た目」）。残っている事（クライアントの「設定」に、キオスクの画面の編集をまとめる事など）は、[開発計画](plan.md) の 9 章と、[クライアント](web/client.md)・[キオスク](web/kiosk.md) の「まだの事」。
- 家の外・家の中の物は、Home Assistant を窓口にして取る（2026-12-01 に決まった）。カメラ・天気・ニュース・照明とスイッチは載せ、HA は、必ず要る物になった（2026-12-02）。地震の知らせだけは、タブレットが、P2P地震情報へ直につなぐ（利用者が決めた）。これから載せる物は → [開発計画](plan.md) の 9 章
