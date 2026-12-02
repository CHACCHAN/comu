# comu

家の中の端末（Android タブレット・ブラウザ）どうしを、音声とカメラでつなぐスマートホーム端末システム。

設計と作る順番は [docs/plan.md](docs/plan.md)。どこに何があり、どう動くか（ディレクトリごとの仕様）は [docs/README.md](docs/README.md)。

## 開発を始める

Docker と VS Code（Dev Containers 拡張）が要る。

1. このフォルダを VS Code で開き、「Reopen in Container」を選ぶ。
   - 初回は `.env` が自動で作られ、このマシンの LAN の IP が `COMU_DEV_HOST_IP` に入る。
   - 開発コンテナと一緒に、PostgreSQL・Redis・LiveKit・Home Assistant・作り物のカメラ・go2rtc・Caddy が上がる。
2. コンテナの中の端末で `bun dev` を実行する（api・web・試験用の IdP が起動する）。
3. ブラウザで `https://<COMU_DEV_HOST_IP>:8443` を開く。証明書は自己署名なので、警告が出たらそのまま進む。タブレットなど別の端末からも、同じ URL で開く。
4. 「ログイン」を押すと、試験用のログインの画面が出る。「管理者（試験用）」か「家族（試験用）」を選ぶ（パスワードは無い）。本物の Authentik を使う時は、`.env` の `OIDC_*` を差し替える。

| 口 | 用途 |
| --- | --- |
| `8443` | 入口（HTTPS）。`/api` → api、`/dev-oidc` → 試験用の IdP、`/rtc`・`/twirp` → LiveKit、ほか → web |
| `7881`/tcp・`7882`/udp | LiveKit の映像・音声 |
| `8555`/tcp・udp | go2rtc（部屋のカメラの映像） |
| `127.0.0.1:5173`・`3000`・`7880` | web・api・LiveKit に直接つなぐ口（デバッグ用） |
| `127.0.0.1:8123` | Home Assistant の画面（このマシンからだけ。LAN には出さない） |

マシンの IP が変わったら、`.env` の `COMU_DEV_HOST_IP` を直してコンテナを作り直す。

## コマンド

リポジトリの直下で実行する。

| コマンド | すること |
| --- | --- |
| `bun dev` | api・web・試験用の IdP を起動 |
| `bun run lint` | 整形と lint の検査（直すのは `bun run format`） |
| `bun run typecheck` | 型の検査 |
| `bun run test` | 試験（compose の PostgreSQL・Redis を使う） |
| `bun run e2e` | 画面を通した試験（Playwright） |
| `bun run build` | web のビルド |

## 本番

本番のイメージ（`Dockerfile`）・Helm のチャート（`helm/comu`）・タブレットの APK は、GitHub でリリースを出すと GitHub Actions が作る。出し方と、要る設定は [docs/release.md](docs/release.md)。
