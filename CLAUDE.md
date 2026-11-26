# comu

家の中の端末（Android タブレット・ブラウザ）どうしを、音声とカメラでつなぐスマートホーム端末システム。設計・作る順番・未決のことは [docs/plan.md](docs/plan.md)。作業の前に読み、決定が変わったら直す。

## 技術

TypeScript（Bun）／Hono／React + Vite／Prisma + PostgreSQL／Redis／LiveKit／Authentik（OIDC）。タブレットは Capacitor の APK。整形と lint は Biome。パッケージの操作は `bun`（`npm`・`yarn`・`pnpm` は使わない）。

- Prisma は 7 系に固定している（`prisma`・`@prisma/client`・`@prisma/adapter-pg` を同じ版に）。npm の `latest` が 8 の RC を指すので、版を書かずに `bun add prisma` しない。設定ファイルは `apps/api/prisma7.config.ts`。
- Redis は Bun の内蔵クライアント（`import { RedisClient } from "bun"`）を使う。
- OIDC の相手は、開発と試験では作り物の IdP（`packages/fake-oidc`）。`bun dev` が一緒に起動し、「管理者」か「家族」を選んでログインする。本物の Authentik にする時は `.env` の `OIDC_*` を差し替える。

## 配置とコマンド

```
apps/api/src/platform/   土台（env・db・redis・http・principal）。どのモジュールからも使える
apps/api/src/modules/    機能のモジュール（auth・devices・rooms・calls・realtime・integrations）
apps/api/src/app.ts      ルートの組み立てと、送り主（principal）の決定。型 AppType を web が使う
apps/api/prisma/         schema と migration
apps/api/test/           試験の準備（setup.ts）と、モジュールの決まりの検査
apps/web/src/            画面。api は src/api.ts（Hono の RPC クライアント）から呼ぶ。ui/ は共通の部品、screens/ は画面、manage/ は管理の操作
apps/web/e2e/            画面を通した試験（*.spec.ts）。design-preview/ は作り物のデータで見た目だけを確かめる道具
packages/shared/src/     api と web で共有する Zod のスキーマと型（api の約束はここ）
packages/fake-oidc/      開発と試験のための作り物の IdP
```

| コマンド（リポジトリの直下で） | すること |
| --- | --- |
| `bun dev` | api（3000）・web（5173）・試験用の IdP（3001）を起動 |
| `bun run lint`／`bun run format` | Biome の検査／直し |
| `bun run typecheck` | 全部の型の検査 |
| `bun run test` | 全部の試験（api） |
| `bun run e2e` | 画面を通した試験（Playwright）。自分で api・web・IdP を別のポートに立て、DB `comu_e2e` と Redis の 15 番を使う |
| `bun run build` | web のビルド |
| `bun run --filter '@comu/api' db:migrate` | schema を変えた後、migration を作って開発の DB に当てる |

## 開発環境

- 作業は devcontainer の中で行う（`/comu`）。`postgres`・`redis`・`livekit`・`caddy` は `.devcontainer/compose.yaml` が一緒に上げる。中からはサービス名で届く（`postgres:5432`・`redis:6379`・`livekit:7880`）。
- 画面を確かめる入口は `https://<COMU_DEV_HOST_IP>:8443`（Caddy・自己署名）。IP は `.env` にある。
- 接続先は環境変数（`DATABASE_URL`・`REDIS_URL`・`LIVEKIT_URL`・`LIVEKIT_PUBLIC_URL`・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`・`PUBLIC_ORIGIN`・`OIDC_*`）から読む。コードに直接書かない。
- `.devcontainer/` を変えたら、コンテナの作り直しが要る。作り直すと中のセッションは切れるので、先に利用者へ伝える。

## 決まり

- モジュラモノリス。`apps/api/src/modules/<名前>/` の外からは、そのモジュールの `index.ts` が出しているものだけを使う。`platform/` はモジュールを import しない。この 2 つは `apps/api/test/module-boundaries.test.ts` が確かめる。
- テーブルは持ち主のモジュールだけが読み書きする。`schema.prisma` のモデルの上に持ち主を書く。
- api と web で共有する型とスキーマは `packages/shared` に置く。
- 送り主は「利用者（OIDC のセッション）」か「端末（ヘッダの端末トークン）」。タブレット専用の機能は、端末トークンで来たリクエストにだけ出す。ルートの入口では `platform/principal.ts` の `requirePrincipal`・`requireUser`・`requireAdmin`・`requireDevice` を使う。
- モジュールどうしは import しない。2 つのモジュールにまたがる組み立て（送り主の決定など）は `app.ts` に置く。
- 失敗の返事は `jsonError`（`{ error: { code, message } }`）。リクエストは `validate` と `packages/shared` のスキーマで確かめる。DB の制約違反は `prismaErrorCode` で見分ける。
- 秘密（セッションの Cookie の値・端末トークン・ペアリングの秘密）は、そのままでは DB にも Redis にも置かない（SHA-256 だけ）。
- 試験は `bun test`。試験のファイルは、確かめるコードの隣に `*.test.ts` で置く。DB と Redis は compose の本物を使い、モックにしない（試験は DB `comu_test` と Redis の 1 番を使うので、開発のデータには触らない。同時に別の所でも回す時は `COMU_TEST_SLOT=1`〜`14` を付けて分ける）。モジュールだけを試す時は `test/helpers.ts` の `appAs`、全体は `src/acceptance.test.ts`。通話は Playwright の偽カメラ・偽マイクで確かめる。
- 画面の色・字の大きさ・角の丸みは `apps/web/src/index.css` の `@theme` にある物だけを使う（藍＝押せる物、灯りの橙＝「ここ」、緑と赤は通話のために空けてある）。部屋の名前は表札（`Plate`）で出す。押す所は 48px 以上。字と書体は外から読み込まない（家の LAN だけで動く）。
- 画面の振る舞いは `apps/web/e2e/*.spec.ts` で確かめる。人が見る物（役割・ラベル・文言）で書き、CSS のクラスには頼らない。
- 「できた」と言う前に、試験を通し、入口の URL で実際に動かして確かめる。

## 進め方（エージェント）

- 司令塔・統合・設計は Fable 5.2 high。作業を、持ち主のファイルが重ならない単位に分けて作業役に渡し、戻ってきたものを自分で確かめてからまとめる。
- モジュールの境目（`index.ts` と `packages/shared`）は、作業を分ける前に司令塔が決める。
- commit と push は、利用者に頼まれた時だけ行う。
