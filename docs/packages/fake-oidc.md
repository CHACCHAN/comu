# fake-oidc（`packages/fake-oidc/`）

> 開発と試験のための、作り物の OIDC の IdP。本物の Authentik の代わりに、api のログインの相手をする。
> パスワードは無く、「管理者」か「家族」を選ぶだけ。本番では使わない（本番のイメージにも入らない）。

## 役目

受け持つ事:

- api の `auth` モジュール（`openid-client`）が、本物の IdP と同じ手順でログインを通せるだけの、OIDC の口。
- 開発（`bun dev`）・api の試験・e2e の 3 つで、同じ物を使う。

受け持たない事:

- 本物の Authentik の働き（利用者の管理・パスワード・同意の画面・ログアウト・トークンの更新）。
- 本物の Authentik で試す時の設定。`.env` の `OIDC_*` を差し替えると、この IdP は起動しない（下の「動き」）。

## 中身

| ファイル | すること |
| --- | --- |
| `package.json` | `@comu/fake-oidc`。入口は `src/index.ts`。`dev`（`bun --watch src/dev.ts`）と `typecheck`。依存は `hono` と `jose` |
| `src/index.ts` | IdP そのもの（Hono のアプリ）。`createFakeOidc`・`startFakeOidc`・`fakeUsers` |
| `src/dev.ts` | 開発用の起動（3001 番。`bun dev` が呼ぶ） |
| `tsconfig.json` | 型の検査 |

## 外との約束

### `src/index.ts` が出している物

| 名前 | 中身 |
| --- | --- |
| `fakeUsers` | 作り物の利用者。鍵は、authorize の `?user=` に渡す名前。`admin`（`sub` は `fake-admin`、名前は「管理者（試験用）」、グループは `comu-admins`）と、`member`（`sub` は `fake-member`、名前は「家族（試験用）」、グループは無し）。メールアドレスは、`comu.test` の作り物 |
| `FakeUser` | 利用者の型（`sub`・`name`・`email`・`groups`） |
| `createFakeOidc(options)` | IdP の Hono のアプリを作る（サーバーは立てない）。`options`（`FakeOidcOptions`）: `issuer`・`authorizationEndpoint`（省けば `<issuer>/authorize`）・`clientId`・`clientSecret`・`redirectUris`（完全一致で許す）・`users`（省けば `fakeUsers`） |
| `startFakeOidc(options)` | `http://localhost:<port><basePath>` で起動する。`port`（省けば 0＝空いている所）と `basePath`（例: `/dev-oidc`）を足して渡す。返すのは `{ issuer, stop }` |

### HTTP の口（どれも issuer のパスの下）

| 口 | すること |
| --- | --- |
| `GET /.well-known/openid-configuration` | 探すための文書。`authorization_endpoint`・`token_endpoint`・`jwks_uri` と、できる事（`code` だけ・`authorization_code` だけ・`ES256`・`S256`・`client_secret_post` と `client_secret_basic`・スコープ `openid profile email`） |
| `GET /jwks` | ID トークンを確かめるための公開鍵（1 つ。`kid` は `fake-key-1`） |
| `GET /authorize` | `client_id`・`redirect_uri`（許した物と完全一致）・`response_type=code`・PKCE（`code_challenge` と `code_challenge_method=S256`）を確かめる。`?user=` が無ければ、利用者を選ぶ画面（「試験用のログイン」。選ぶと、同じ URL に `?user=<鍵>` を足して戻る）。あれば、コードを作って `redirect_uri` へ返す（`state` はそのまま返す） |
| `POST /token` | クライアントの認証（Basic か、フォームの `client_id`・`client_secret`）・`grant_type=authorization_code`・コード（1 度だけ・60 秒）・`redirect_uri`・PKCE の `code_verifier` を確かめて、`id_token`（`ES256`。300 秒）と、飾りの `access_token` を返す |

ID トークンに入る物: `iss`・`sub`・`aud`（`clientId`）・`iat`・`exp`・`name`・`preferred_username`（`sub` と同じ）・`email`・`email_verified: true`・`groups`・`nonce`（authorize に付いていた時だけ）。

## 動き

### 開発（`bun dev`）

リポジトリの直下の `dev` は、`@comu/api`・`@comu/web`・`@comu/fake-oidc` の `dev` を並べて動かす。`src/dev.ts` は:

1. issuer を `http://localhost:3001/dev-oidc` と決める（ポートは 3001、パスは `/dev-oidc` に固定）。
2. 環境変数 `OIDC_ISSUER` が、これと同じでなければ、「試験用の IdP は起動しません」と出して終わる（本物の Authentik に差し替えた時に、勝手に動かないように）。
3. 同じなら、`OIDC_CLIENT_ID`・`OIDC_CLIENT_SECRET`・`PUBLIC_ORIGIN` を読んで起動する。ブラウザが開く authorize は `<PUBLIC_ORIGIN>/dev-oidc/authorize`、許す戻り先は `<PUBLIC_ORIGIN>/api/auth/callback`。

口が 2 つあるのは、届き方が違うため:

- **api**（同じコンテナの中）は、`http://localhost:3001/dev-oidc` へ直につなぐ（探す文書・`/token`・`/jwks`）。
- **ブラウザ**（別の端末かもしれない）は、開発コンテナの `localhost` に届かない。開発の入口（Caddy）が `/dev-oidc/*` を `app:3001` へ回すので、そこを開く。だから、探す文書の `authorization_endpoint` だけを、入口の URL にしてある。Caddy を通さず Vite（5173）に直につないだ時も、Vite のプロキシが `/dev-oidc` を回す（`apps/web/vite.config.ts`）。

### api の試験（`bun run test`）

`apps/api/test/setup.ts`（試験の前に 1 度走る）が、`startFakeOidc` を、空いているポート・パス無しで起こし、返ってきた issuer を `OIDC_ISSUER` に入れる。`OIDC_CLIENT_ID`・`OIDC_CLIENT_SECRET`・`PUBLIC_ORIGIN`・`OIDC_ADMIN_GROUP`（`fakeUsers.admin.groups[0]`）も、試験専用の値に入れ替える。IdP が落ちている時の試験は、`apps/api/src/modules/auth/idp-down.fixture.ts` が、別に起こす。

### e2e（`bun run e2e`）

`apps/web/e2e/stack/support.ts` が、3101 番・パス `/dev-oidc` で起こす（値は `apps/web/e2e/stack/env.ts` の `idp`）。ブラウザは、e2e の Vite（5273）のプロキシ越しに authorize を開き、e2e の api（3100）は直につなぐ。

### ポートと環境変数のまとめ

| 所 | ポート | issuer | 読む環境変数 |
| --- | --- | --- | --- |
| 開発 | 3001 | `http://localhost:3001/dev-oidc` | `OIDC_ISSUER`・`OIDC_CLIENT_ID`・`OIDC_CLIENT_SECRET`・`PUBLIC_ORIGIN`（`src/dev.ts`） |
| api の試験 | 空いている所 | `http://localhost:<ポート>` | 読まない（`setup.ts` が、引数で渡す） |
| e2e | 3101 | `http://localhost:3101/dev-oidc` | 読まない（`stack/env.ts` の値を、引数で渡す） |

`src/index.ts` そのものは、環境変数を読まない。

## 決まりと、その訳

- **本物の OIDC クライアントが通る所まで、本物と同じにする。** api は、作り物のための近道を持たない。PKCE（S256）・`state`・`nonce`・コードは 1 度きり・`redirect_uri` の完全一致・クライアントの認証を、どれも確かめる。こうしておくと、Authentik に差し替えた時に、api を直さなくて済む。
- **管理者かどうかは、`groups` で決まる。** `fakeUsers.admin` のグループ（`comu-admins`）が、api の `OIDC_ADMIN_GROUP` の既定の値と同じなので、開発では、そのまま管理者になる。
- **鍵は、起動のたびに作り直す**（`ES256`。メモリの中だけ）。IdP を起動し直すと、前の ID トークンは確かめられなくなるが、api は、ログインの時にしか ID トークンを見ないので、困らない。コードも、メモリの中だけ。
- **本番では使わない。** 誰でも管理者になれる。`apps/api`・`apps/web` の `devDependencies` にだけ入れてあり、本番のイメージには入らない（依存を入れる時に、`package.json` だけが要る → [本番のイメージ](../operations/docker.md)）。
- **開発の `OIDC_CLIENT_SECRET` は、本物の秘密ではない**（`.env.example` に書いてある、作り物の値）。本物の Authentik の秘密は、`.env` にだけ入れる。

## 試験

- `apps/api/test/fake-oidc.test.ts` — 本物の OIDC クライアント（`openid-client`）と、通しで動くこと（探す・authorize・コードの交換・ID トークンの中身・利用者を選ぶ画面）。
- `apps/api/src/modules/auth/auth.test.ts` — ログインの流れの全部を、この IdP と、本物の Redis・PostgreSQL で確かめる。
- このパッケージの中には、試験のファイルは無い（`package.json` に `test` も無い）。

回し方: `bun run test`（全部）か、`apps/api` で `bun test test/fake-oidc.test.ts`。

## つながり

- [auth](../api/modules/auth.md) — ログイン（OIDC）・セッション
- [api の全体](../api/README.md) — 試験の準備（`test/setup.ts`）
- [画面を通した試験](../web/e2e.md) — e2e の一式（`stack/`）と `login`
- [開発環境](../operations/devcontainer.md) — 入口（Caddy）の `/dev-oidc`
- [環境変数](../operations/env.md) — `OIDC_*`
- [開発計画](../plan.md) の 3 章（認証）と 8 章（Authentik の開発用クライアント）

## まだの事

- できない事（本物の IdP にはある）: ログアウト（end session）・トークンの更新（refresh token）・`userinfo`・利用者の追加。利用者を足したい時は、`createFakeOidc` の `users` に渡す（いまは、どこも渡していない）。
- 本物の Authentik での確かめは、開発用のクライアントを作ってから（[開発計画](../plan.md) の 8 章「要るもの」）。
