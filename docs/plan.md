# comu 開発計画

家の中の端末どうしを、音声とカメラでつなぐスマートホーム端末システム。この文書は、作る前に決めたこと・作る順番・まだ決まっていないことをまとめる。決定が変わったら、この文書を直す。

## 1. 作るもの

- 各部屋に端末（Android タブレット、またはブラウザが使える端末）を置く。端末は部屋に属する。
- Android タブレットは、キオスク端末として動かす。専用のアプリ（Capacitor で作る APK）を入れる。
- A の部屋の端末から B の部屋の端末へつなぎ、音声とカメラ映像を双方向に届ける。
- 宛先は、端末 1 台・部屋・全端末のどれでも選べる。
- 自宅内サービス（k3s の上で動くサービスの API）を使った機能を、端末から使える。
- タブレットにしかない機能がある。タブレットかどうかは、リクエストのヘッダのトークンで見分ける。

## 2. 全体の形

```mermaid
flowchart LR
  subgraph 端末
    T[Android タブレット<br>Capacitor のアプリ・端末トークン]
    B[ブラウザ<br>OIDC ログイン]
  end
  subgraph comu["comu（1 つのイメージ）"]
    W[web: React + Vite]
    A[api: Hono + Bun<br>モジュラモノリス]
  end
  T & B -- HTTPS / WebSocket --> A
  T & B -. 映像・音声 WebRTC .-> L[LiveKit]
  A -- トークン発行・部屋の操作 --> L
  L -- webhook --> A
  A --> P[(PostgreSQL)]
  A --> R[(Redis)]
  A -- OIDC --> K[Authentik]
  A -- API --> S[自宅内サービス]
```

- **映像・音声**は LiveKit（SFU）が運ぶ。通話 1 回につき LiveKit の部屋を 1 つ作り、api が端末ごとに参加用のトークンを出す。
- **呼び出しなどの合図**は、端末と api の間の WebSocket で送る（Bun の WebSocket）。LiveKit は映像・音声だけに使う。
- **PostgreSQL** は残すもの（利用者・部屋・端末・通話の記録）。**Redis** は消えてよいもの（ログインのセッション、ペアリングの番号、端末の在席、WebSocket の切符、複数レプリカの間の合図）。
- 本番のイメージは 1 つ。api が、ビルド済みの web も配る。開発では Vite（5173）と api（3000）を別に動かし、Caddy が 1 つの入口にまとめる。

### リポジトリの配置（Bun workspaces）

```
apps/api/          Hono + Bun
  src/platform/    土台（env・db・redis）
  src/modules/     auth・devices・rooms・calls・realtime・integrations
  prisma/          schema と migration
apps/web/          React + Vite
apps/tablet/       Capacitor（Android のアプリ。中身は apps/web）
packages/shared/   api と web で共有する型・Zod のスキーマ
helm/comu/         Helm チャート
.github/workflows/ CI とリリース
.devcontainer/     開発環境
docs/
```

### モジュールの決まり（モジュラモノリス）

| モジュール | 持つもの |
| --- | --- |
| `auth` | OIDC ログイン、セッション、「誰からのリクエストか」の判定 |
| `devices` | 端末の登録・ペアリング・端末トークン |
| `rooms` | 部屋と、部屋に属する端末 |
| `calls` | 通話の開始・参加・終了、LiveKit のトークン、webhook |
| `realtime` | WebSocket、在席、端末への合図 |
| `integrations` | 自宅内サービスの API とのつなぎ |

- ほかのモジュールは、そのモジュールの `index.ts` が出しているものだけを使う。中のファイルを直接 import しない。
- テーブルは持ち主のモジュールだけが読み書きする。ほかのモジュールのデータは、持ち主の関数を呼んで得る。
- `platform/`（土台）は、モジュールを import しない。
- import の向きは、試験（`apps/api/test/module-boundaries.test.ts`）が確かめる。

## 3. 認証

リクエストの送り主は 2 種類。api のミドルウェアが見分け、後ろの処理には「利用者」か「端末」かを渡す。

| 送り主 | 見分け方 | 用途 |
| --- | --- | --- |
| 利用者 | OIDC（Authentik）でログインした後のセッション Cookie | ブラウザの端末、管理（部屋・端末・ペアリングの承認） |
| 端末（タブレット） | `Authorization: Bearer <端末トークン>` ヘッダ | 部屋に置いたタブレット。タブレット専用の機能はこれで出す |

- **OIDC** は api が受け持つ（Authorization Code + PKCE）。ブラウザにはトークンを渡さず、HttpOnly の Cookie と Redis のセッションだけにする。
- **ペアリング**の流れ:
  1. タブレットで comu を開くと、短い番号（と QR）が出る。番号は Redis に 10 分だけ置く。
  2. ログイン済みの管理者が、自分の端末でその番号を入れ、端末の名前と部屋を決めて承認する。
  3. タブレットが端末トークンを受け取り、保存する。以後、全部のリクエストのヘッダに付ける。
- 番号は数字 6 桁。承認を待つ番号は、同時に 20 個まで。
- 端末トークンは、タブレットだけが持つペアリングの秘密（256 bit の乱数）から一方向に作る。DB にはトークンのハッシュだけを置き、秘密もトークンも、そのままではどこにも置かない。管理者が端末を消すと、トークンは使えなくなる。
- ブラウザの WebSocket はヘッダを付けられないので、api から 1 回だけ使える短命の切符をもらい、接続の時に渡す。
- 管理できる人は、Authentik のグループで決める（`OIDC_ADMIN_GROUP`。既定は `comu-admins`）。ID トークンの `groups` を、ログインの時に見る。
- ログインを始めたブラウザと、戻ってきたブラウザが同じことを、短命の Cookie で確かめる（他人のログインを押し付けられないように）。
- 別のサイトからの Cookie 付きの送信は、`Origin` を見て断る。フェーズ 4 で、APK の origin を許す所に足す。
- 開発と試験では、Authentik の代わりに作り物の IdP（`packages/fake-oidc`）を使う。本物の Authentik では、まだ試していない。

## 4. タブレットのアプリ（Capacitor）

Kotlin でアプリを書かず、Capacitor で `apps/web` を APK に包む。画面は web と同じもので、タブレットにしかない動きだけをプラグインで足す。

| やりたいこと | 手段 |
| --- | --- |
| 全画面（バーを隠す） | 既存のプラグイン |
| 画面を消さない | 既存のプラグイン（`@capacitor-community/keep-awake`） |
| 画面を暗くする | 既存のプラグイン（明るさを下げる）＋黒い待ち受け画面 |
| ホームアプリにする（ホームボタンで comu に戻る） | AndroidManifest の設定だけ |
| カメラ・マイクの許可 | AndroidManifest の権限＋初回に 1 度だけ出る許可の画面 |
| 端末トークンの保存 | 既存のプラグイン（`@capacitor/preferences`）。WebView のデータを消されても残るようにする |
| 画面が消えた状態から、着信で点ける | 自前の小さいプラグイン（数十行の Java/Kotlin）が要る |
| 画面を本当に消す・ほかのアプリへ出られなくする（Lock Task） | 自前の小さいプラグイン＋端末を device owner にする（adb で 1 回） |
| 電源を入れたら自動で起動 | ホームアプリにすれば足りる |

- **画面消灯の扱い**: Android は画面が消えると WebView の通信とタイマーを絞るので、消えている間は着信を受けられない。最初は「消さずに暗くする（明るさ最小＋黒い画面）」で作り、本当の消灯と着信での点灯は、自前のプラグインで後から足す。
- **画面の読み込み方**: 画面（`apps/web` をビルドしたもの）は APK の中に入れ、APK の中から読む（Capacitor の正式のやり方）。サーバーが止まっていても画面は出る。
  - 画面の origin は APK の中（`https://localhost`）になり、api は別の origin になる。そのため api は、この origin からの呼び出しを CORS で許す。タブレットは Cookie を使わず、端末トークンのヘッダだけで通す。
  - つなぐ先のサーバーの URL は、APK を作る時に決める（ビルドの時の環境変数）。web の api の呼び出し口は、ブラウザでは同じ origin、タブレットではこの URL を使う。
  - 画面を直したら、APK を作り直して全部のタブレットへ入れ直す。古い APK が残るので、api は古い画面からの呼び出しを壊さないようにし、api が受け付ける APK の最低の版を返して、古すぎる APK には「更新してください」を出す。
  - 開発の時だけ、APK が開発の入口（Caddy）から画面を読む（Capacitor の live reload）。
- **開発の時の証明書**: WebView は自己署名の証明書を通さない。デバッグ用の APK にだけ、開発の入口（Caddy）のルート証明書（`.devcontainer/caddy/data` にある）を信頼させる（network security config）。
- **ビルド**: JDK と Android SDK が要る。フェーズ 4 の始めに開発コンテナへ足す（コンテナの作り直しが要る）。リリースの時は GitHub Actions が APK を作り、GitHub のリリースに付ける。署名の鍵は GitHub の Secret に置く。
- **タブレットへの入れ方**: 開発コンテナから adb（Wi-Fi）で入れる。

## 5. 通話

1. かける側が、宛先（端末・部屋・全端末）と種類を選ぶ。
2. api が通話を作り、宛先を端末の一覧に直し、在席の端末へ WebSocket で呼び出しを送る。
3. 受けた端末が LiveKit の部屋に入る（種類と端末の設定によって、自動で入るか、呼び出し音を鳴らして人が出る）。
4. 誰かが切るか、最後の 1 台になったら、api が部屋を閉じる。LiveKit の webhook で、参加・退出を api の記録に合わせる。

最初に作る通話の種類:

| 種類 | 向き | 受ける側 |
| --- | --- | --- |
| 通話 | 双方向（音声・カメラ） | 呼び出し音 → 出る（端末ごとに自動応答にもできる） |
| 放送 | 一方向（かける側 → 宛先） | 自動で流れる |

## 6. 技術

| 分類 | 使うもの |
| --- | --- |
| 言語・実行 | TypeScript、Bun（Node は、Bun で動かない道具のための控えとして開発コンテナに入れてある） |
| バックエンド | Hono、Zod、`livekit-server-sdk` |
| フロント | React、Vite、Tailwind CSS、`livekit-client`（＋`@livekit/components-react`）、api の型は Hono の RPC クライアントで共有 |
| タブレット | Capacitor（Android）。web と同じ画面を APK に包む |
| DB | PostgreSQL 17（本番の CloudNativePG と同じ）、Prisma（driver adapter の `@prisma/adapter-pg`） |
| 状態 | Redis |
| 通信 | LiveKit（WebRTC）、WebSocket |
| 認証 | Authentik（OIDC）、端末トークン |
| 整形・lint | Biome |
| 試験 | `bun test`（compose の本物の PostgreSQL・Redis を使う）、Playwright（画面を通した試験。フェーズ 3 からは Chromium の偽カメラ・偽マイクで、2 つの端末の間の通話も確かめる） |

版は `bun.lock` で固定している（2026-11-26 時点: Bun 1.4、Hono 4、React 19、Vite 8、Tailwind CSS 4、Prisma 7、TypeScript 7、Biome 2）。

### 開発環境

- `.devcontainer/compose.yaml` が全部を上げる: `app`（開発コンテナ）、`postgres`、`redis`、`livekit`、`caddy`。
- 入口は `https://<COMU_DEV_HOST_IP>:8443`（Caddy・自己署名）。`/api` → api、`/rtc`・`/twirp` → LiveKit、ほか → Vite。カメラとマイクは HTTPS でしか使えないので、タブレットからもこの入口で開く。
- app に渡る環境変数: `DATABASE_URL`、`REDIS_URL`、`LIVEKIT_URL`（api から）、`LIVEKIT_PUBLIC_URL`（端末から）、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`PUBLIC_ORIGIN`、`.env` の `OIDC_*`。

### 本番（k3s）

infrastructure リポジトリの決まり（`docs/design/k3s.md`）に合わせる。

- **イメージ**: GitHub でリリースを出すと、GitHub Actions が `ghcr.io/<owner>/comu:<版>` を作って push する。同じリリースに、タブレットの APK も付ける。
- **チャート**: `helm/comu`。Deployment（api + web）、Service、Ingress（Traefik・cert-manager の証明書）、migration（`prisma migrate deploy`）、NetworkPolicy、Redis。Secret は外から渡す（`existingSecret`）。
- **PostgreSQL**: チャートには入れない。infrastructure の `k3s_postgresql`（CloudNativePG）でアプリ専用のものを作り、接続先を Secret で渡す。
- **Redis**: クラスタにはまだ無いので、チャートに入れる（永続化なし）。
- **LiveKit**: 公式のチャートを使う。合図（WebSocket）は Ingress、映像・音声（UDP 1 つ＋控えの TCP）は MetalLB の専用 IP で LAN に出す。
- **Authentik**: OIDC クライアントは infrastructure の Blueprint（`authentik_oidc_clients`）で宣言する。
- **家の外から**: Cloudflare Tunnel は WebRTC の映像・音声（UDP）を通せない。まずは LAN と VPN の中だけで使う。
- infrastructure 側の作業（ロール `k3s_comu`、OIDC クライアント、LiveKit 用の IP、DNS）は、あちらのリポジトリで行う。

## 7. 作る順番

各フェーズは「動くことを確かめられる」ところで区切る。フェーズ 0 と 1 は済み（2026-11-26）。チャートは、フェーズ 3 のあとに並行で進められる。

| # | フェーズ | できあがるもの | 確かめ方 |
| --- | --- | --- | --- |
| 0 | 土台 | Bun workspaces、Biome、tsconfig、Hono と Vite の最小の画面、Prisma の最初の migration、`/api/health`、モジュールの決まりの検査、CI（lint・型・試験） | 入口の URL で画面が出て、`/api/health` が DB と Redis を見て 200 を返す |
| 1 | 認証と端末 | OIDC ログイン、セッション、部屋・端末の管理、ペアリング、端末トークン、送り主の判定、画面の部品とデザインの土台 | 試験用の OIDC でログインでき、番号でペアリングした端末がトークンで api を呼べる（`apps/api/src/acceptance.test.ts` と `apps/web/e2e/acceptance.spec.ts`） |
| 2 | 合図と在席 | WebSocket、在席（Redis）、部屋ごとの端末の一覧と状態 | 2 つのブラウザで、片方を閉じるともう片方の一覧が変わる |
| 3 | 通話 | 通話の開始・呼び出し・参加・終了、LiveKit のトークンと webhook、通話の画面 | Playwright の偽カメラで、端末 → 端末・部屋・全端末の通話が通る |
| 4 | タブレット | Capacitor のアプリ（全画面・画面を消さない・暗くする・ホームアプリ）、api の CORS と APK の版の確認、タブレットのホーム画面、自動応答、タブレット専用の機能、レスポンシブの仕上げ。開発コンテナに JDK と Android SDK を足す | 実機のタブレットに APK を入れ、ペアリングして通話できる |
| 5 | 自宅内サービス | `integrations` の枠組みと、最初のサービス | 端末の画面からそのサービスを使える |
| 6 | 本番 | 本番の Dockerfile、リリースの workflow（イメージと APK）、Helm チャート | `helm lint`・`helm template` が通り、リリースでイメージが ghcr に上がり、APK がリリースに付く。k3s への導入は infrastructure から |

### 進め方（エージェント）

- 司令塔・統合・設計は Fable 5.2 high。フェーズを、持ち主のファイルが重ならない作業に分け、作業役に並列で渡し、戻ってきたものを自分で動かして確かめてからまとめる。
- フェーズ 0 は土台なので司令塔が 1 本で作る。フェーズ 1 からは、モジュール単位（api の 1 モジュール＋その画面）で作業役に分ける。モジュールの境目（`index.ts` と `packages/shared` の型）は、分ける前に司令塔が決める。
- 作業役が「できた」と言ったものは、試験と実際の画面で確かめてから取り込む。

## 8. 要るもの

- **Authentik の開発用クライアント**（実物のログインを試す時）。リダイレクト先は `https://<COMU_DEV_HOST_IP>:8443/api/auth/callback`、スコープは `openid profile email`、ID トークンに `groups` を入れる。できたら `.env` の `OIDC_*` に入れる。それまでは試験用の IdP で進められる。
- **GitHub のリポジトリ**（名前と公開範囲）。CI とリリースに要る。
- **APK の署名の鍵**（フェーズ 6）。作って GitHub の Secret に置く。

## 9. 決まったこと・決めてほしいこと

決まったこと（2026-11-26）:

- タブレットは Capacitor の APK で、キオスク端末として動かす（Kotlin でアプリは書かない）。
- 最初に作る通話は、双方向の通話と、一方向の放送。カメラだけを静かに見る「見守り」は入れない。
- 通話は、呼び出し音を鳴らして人が出る（端末ごとに自動応答へ切り替えられる）。放送は自動で流れる。
- 家の外からは使わない（LAN と VPN の中だけ）。
- 作業役は、指定が無ければ司令塔と同じ設定の分身。
- タブレットの画面は、APK の中に入れる（サーバーからは読まない）。

決めてほしいこと:

1. **最初につなぐ自宅内サービス**: どのサービスの、どの機能か（フェーズ 5 までに）。
2. **タブレットの機種と Android の版**: Capacitor が動く下限と、WebView の WebRTC の動きに関わるので、分かれば。
