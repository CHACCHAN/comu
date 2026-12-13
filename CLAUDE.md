# comu

家の中の端末（Android タブレット・ブラウザ）どうしを、音声とカメラでつなぐスマートホーム端末システム。設計・作る順番・未決のことは [docs/plan.md](docs/plan.md)。作業の前に読み、決定が変わったら直す。

どこに何があり、どう動くか（ディレクトリごとの仕様）は、wiki [docs/README.md](docs/README.md)。触るディレクトリのページを、作業の前に読む。コードを変えたら、同じ変更の中で、そのページを直す（ディレクトリを足したら、ページを足して、目次に入れる。書き方は `docs/README.md` の「この wiki の書き方」。利用者が頼んだ。2026-12-01）。この `CLAUDE.md` は短く保ち、詳しい事は wiki に書く。

## 技術

TypeScript（Bun）／Hono／React + Vite／Prisma + PostgreSQL／Redis／LiveKit／Authentik（OIDC）／Home Assistant（カメラ。`home-assistant-js-websocket`）／Liquid Glass UI（画面のガラスの部品。`apps/web/src/liquid-glass/` に写してある）と UI SDK（`@ui-sdk/core`・`@ui-sdk/react`）／ONNX Runtime（`onnxruntime-node`。画像の特徴ベクトル）。タブレットは Capacitor 8 の APK（`apps/tablet`）。APK は殻で、中の WebView が、サーバーの画面（`apps/web`）を開く。整形と lint は Biome。パッケージの操作は `bun`（`npm`・`yarn`・`pnpm` は使わない）。

- Prisma は 7 系に固定している（`prisma`・`@prisma/client`・`@prisma/adapter-pg` を同じ版に）。npm の `latest` が 8 の RC を指すので、版を書かずに `bun add prisma` しない。設定ファイルは `apps/api/prisma7.config.ts`。
- Redis は Bun の内蔵クライアント（`import { RedisClient } from "bun"`）を使う。
- Liquid Glass UI（https://liquidglass.onemorethink.dev/。MIT）は、npm では配っていない。`bun run --filter '@comu/web' liquid-glass` が、決めたコミットから `apps/web/src/liquid-glass/` へ写す（頭に `// @ts-nocheck` を足すだけ。中は手で直さない。Biome は見ない）。一緒に使う `@ui-sdk/core`・`@ui-sdk/react` は β 版なので、ライブラリが作られた版（`0.1.0-beta.13`）に固定し、版を書かずに `bun add` しない。
- OIDC の相手は、開発と試験では作り物の IdP（`packages/fake-oidc`）。`bun dev` が一緒に起動し、「管理者」か「家族」を選んでログインする。本物の Authentik にする時は `.env` の `OIDC_*` を差し替える。

## 配置とコマンド

```
apps/api/src/platform/   土台（env・db・redis・http・principal・events）。どのモジュールからも使える
apps/api/src/modules/    機能のモジュール（auth・devices・cameras・switches・homeassistant・llm・vision・car・rooms・sounds・calls・realtime・home）
apps/api/src/app.ts      ルートの組み立てと、送り主（principal）の決定。型 AppType を web が使う
apps/api/prisma/         schema と migration
apps/api/test/           試験の準備（setup.ts）と、モジュールの決まりの検査
apps/web/src/            画面。App.tsx が、道で側を分ける: `/kiosk`＝kiosk/（壁のタブレット。KioskSide.tsx が入口。登録の番号 Pair.tsx・行き先＝左のレール KioskNav.tsx・「その他」 MoreDialog.tsx・暗い画面・通話の音量・効果音を受ける。home/ はホームの掲示板と、そこに置く面、NowPanel.tsx は「いまの様子」。部屋の面・カメラの面・人は、クライアントと同じ screens/ の面を、KioskApp.tsx が置く）・`/ui`＝client/（スマホ・パソコン。ClientSide.tsx が入口。ログインの画面 Login.tsx。ClientHome.tsx はすぐ呼べる一覧、ClientRooms.tsx と rows.tsx（`RoomRow`）は部屋の一覧、Settings.tsx は設定、Manage.tsx と manage/ は管理の操作）・`/` は振り分けるだけ。entry/ は、送り主がまだ分からない時（確かめている間・届かない時）。screens/ は、両方の側が使う面と行（screens/room/ の RoomFace.tsx は部屋の面、CameraFace.tsx はカメラの面、RoomStatusLine.tsx は部屋の様子の 1 行、ほかに様子の決め方・カメラの面の働き・音のダイアログ。PeopleFace.tsx は人、PeopleList.tsx は人の一覧、rows.tsx はタブレット・カメラ・照明とスイッチ・人の行。ほかに、続いている通話・出られなかった呼び出し・一覧を待つ所・ホームに置ける物の名前 screens/home/widgets.tsx）。ui/ は共通の部品（見た目は Liquid Glass の形＝地と側ごとの大きさは src/glass.css。ガラスそのものは liquid-glass/＝写したライブラリで、ui/ の部品が包む）、alerts/ は地震の知らせ（App.tsx に 1 つ置き、キオスクの本物の知らせと、管理者の「試す」の両方を受け持つ）、cameras/ はカメラの映像、calls/ は通話。api は src/api.ts（Hono の RPC クライアント）から呼ぶ
apps/web/e2e/            画面を通した試験（*.spec.ts）。design-preview/ は作り物のデータで見た目だけを確かめる道具（shoot.ts が写真を撮り、inspect.ts が崩れを数える）
apps/tablet/             タブレットのアプリ（Capacitor）。android/ は Android のプロジェクト、shell/ は APK の中に入れる 1 枚のページ、scripts/ は APK を作る・入れる道具
packages/shared/src/     api と web で共有する Zod のスキーマと型（api の約束はここ）
packages/fake-oidc/      開発と試験のための作り物の IdP
packages/fake-home-assistant/  試験と e2e のための作り物の Home Assistant（WebSocket の API。映像は、ブラウザで開く `/peer` のページが WebRTC で送る）
packages/fake-onvif-camera/    開発の HA に入れる、作り物の ONVIF カメラ（首振りできる。Tapo の代わり。compose の `camera`）
packages/fake-llm/             試験と e2e のための作り物の LLM の口（LiteLLM の代わり。決まった絵を返す。開発の `bun dev` では起こさない）
Dockerfile               本番のイメージ（1 つ。api が、ビルド済みの画面も配る）
helm/comu/               Helm のチャート（comu と Redis）。値の説明は values.yaml
.github/workflows/       ci.yml（lint・型・試験・e2e・チャート・イメージ）と release.yml（リリース）
docs/                    wiki（仕様書）。入口は README.md。ディレクトリごとに 1 ページ（api/・web/・tablet/・packages/・operations/）、plan.md は開発計画、release.md はリリースの出し方と、要る設定
```

| コマンド（リポジトリの直下で） | すること |
| --- | --- |
| `bun dev` | api（3000）・web（5173）・試験用の IdP（3001）を起動 |
| `bun run lint`／`bun run format` | Biome の検査／直し |
| `bun run typecheck` | 全部の型の検査 |
| `bun run test` | 全部の試験（api と、web の `src/**/*.test.ts`） |
| `bun run e2e` | 画面を通した試験（Playwright）。自分で api・web・IdP を別のポートに立て、DB `comu_e2e` と Redis の 15 番を使う |
| `bun run build` | web のビルド |
| `bun run apk` | タブレットのデバッグ用の APK を作る（`apps/tablet/out/comu-debug.apk`）。初めのつなぐ先は開発の入口（ほかのサーバーにする時は `COMU_TABLET_SERVER=https://…`）。つなぐ先は、入れた後でも、タブレットの「つなぐ先を変える」で変えられる |
| `bun run apk:install` | 作った APK を、adb でつないだタブレットへ入れる（つなぎ方は `apps/tablet/scripts/install.ts` の頭） |
| `docker build -t comu .` | 本番のイメージを作る |
| `helm lint --strict helm/comu -f helm/comu/ci/test-values.yaml` | チャートを確かめる（`helm template` も同じ値で） |
| `bun run --filter '@comu/api' db:migrate` | schema を変えた後、migration を作って開発の DB に当てる |
| `bun run --filter '@comu/api' vision:model` | 絵の特徴を取るモデル（DINOv3 ViT-S/16 の ONNX）を、`.devcontainer/data/models/` へ取ってくる（車の働きに要る。`.env` の `VISION_MODEL_PATH` に、その道を入れる） |
| `bun run --filter '@comu/web' liquid-glass` | Liquid Glass UI を、決めたコミットから `apps/web/src/liquid-glass/` へ写し直す |

## 開発環境

- 作業は devcontainer の中で行う（`/comu`）。`postgres`・`redis`・`livekit`・`homeassistant`・`camera`・`go2rtc`・`caddy` は `.devcontainer/compose.yaml` が一緒に上げる。中からはサービス名で届く（`postgres:5432`・`redis:6379`・`livekit:7880`・`homeassistant:8123`）。
- 開発の Home Assistant は、コンテナを作った時に `.devcontainer/homeassistant/setup.ts`（post-create）が整える（利用者が決めた。何度走らせてもよい）: 持ち主 `comu-dev`（パスワードは `.devcontainer/data/comu-dev/homeassistant-owner.json`。見ない・出さない）、api のトークン（`.env` の `HOME_ASSISTANT_TOKEN` に入れる。api の `dev` は `--env-file=../../.env` で読む）、天気（鍵の要らない Met.no の連携。HA の家の場所が無ければ東京にする）、仮想のカメラ `camera.comu_dev_camera`（「テスト用 カメラ」。作り物の ONVIF カメラ `packages/fake-onvif-camera`＝compose の `camera` を、HA の ONVIF の連携で足した物。首振りでき、絵の中の見える所が動く。映像は、go2rtc の ffmpeg が `camera` の絵を H.264 にして出す）。HA の画面は、VS Code のポート転送（`homeassistant:8123`。`devcontainer.json` の `forwardPorts`）か、ホストの `http://127.0.0.1:8123`。LAN には出さない。本物のカメラは HA の画面で足す。映像は、別のコンテナの `go2rtc`（8555。宛先は `COMU_DEV_HOST_IP`）が、端末へ直に送る（HA の中の go2rtc は、コンテナの IP を知らせるので使わない。`.devcontainer/go2rtc.yaml`・`homeassistant/configuration.yaml`）。
- 画面を確かめる入口は `https://<COMU_DEV_HOST_IP>:8443`（Caddy・自己署名）。IP は `.env` にある。
- 接続先と鍵は環境変数（`DATABASE_URL`・`REDIS_URL`・`LIVEKIT_URL`・`LIVEKIT_PUBLIC_URL`・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`・`PUBLIC_ORIGIN`・`OIDC_*`・`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN`・`LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`・`LLM_EFFORT`・`VISION_MODEL_PATH`・`CAR_CHECK_SECONDS`）から読む。コードに直接書かない。
- ホストの LAN の IP（入口の URL）は、コンテナの中からは届かない。中から入口を通す時は `caddy:8443` へ向ける。映像・音声は入口を通しては中から確かめられないので、e2e（`ws://livekit:7880`）で確かめる。
- APK を作る道具（JDK 21・Android SDK。`ANDROID_HOME=/opt/android-sdk`）は、開発コンテナに入っている（`.devcontainer/install-android.sh`）。Android の実機も仮想の端末も、コンテナの中には無い。アプリの中の画面は e2e（`apps/web/e2e/tablet-app.spec.ts`）で確かめ、WebView の外の事（許可・全画面・証明書）は実機で確かめる。
- サービスが書くデータ（DB・HA・go2rtc）は、名前付きボリュームにせず、`.devcontainer/data/` の下にバインドする（利用者が決めた。git には入れない。秘密を含む）。サービスを足す時も同じ。
- `.devcontainer/` を変えたら、コンテナの作り直しが要る。作り直すと中のセッションは切れるので、先に利用者へ伝える。

## 決まり

- モジュラモノリス。`apps/api/src/modules/<名前>/` の外からは、そのモジュールの `index.ts` が出しているものだけを使う。`platform/` はモジュールを import しない。この 2 つは `apps/api/test/module-boundaries.test.ts` が確かめる。
- テーブルは持ち主のモジュールだけが読み書きする。`schema.prisma` のモデルの上に持ち主を書く。
- api と web で共有する型とスキーマは `packages/shared` に置く。
- 送り主は「利用者（OIDC のセッション）」か「端末（ヘッダの端末トークン）」。タブレット専用の機能は、端末トークンで来たリクエストにだけ出す。ルートの入口では `platform/principal.ts` の `requirePrincipal`・`requireUser`・`requireAdmin`・`requireDevice` を使う。
- 地震の知らせ（緊急地震速報・地震情報など、家に向けた知らせ）は、タブレットだけの機能（利用者が決めた）。P2P地震情報へ直につなぐのはタブレット（`apps/web/src/alerts/useQuakeFeed.ts`）で、api はつながない（利用者が決めた。2026-12-02）。タブレットは受けた物を api にも渡し（`POST /api/home/quake`）、api は同じ物を 1 度だけにして、端末にだけ送る（`realtime` の `only: "devices"`。つなげなかったタブレットにも届く）。絞り方は `packages/shared/src/quake.ts`。スマホやパソコンで開いている画面には、出さない（管理者が「地震の知らせを決める」で見え方を試す時だけ、別）。
- モジュールどうしは import しない。2 つのモジュールにまたがる組み立て（送り主の決定など）は `app.ts` に置く。ほかのモジュールに「起きたこと」を伝える時は `platform/events` に出す（名前と中身は `DomainEvents` に足す）。
- 画面に出ている一覧（部屋・端末・人・続いている通話）や家の音・ホームの画面を変えたら、`events.emit("rooms.changed" | "devices.changed" | "sounds.changed" | "users.changed" | "calls.changed" | "home.changed" | "cameras.changed" | "switches.changed" | "car.changed", {})` で知らせる。`realtime` が全部の画面へ `changed` を送り、画面が取り直す。新しい一覧を足す時は、`packages/shared/src/realtime.ts` の `topic` と、画面の `apps/web/src/realtime/` も足す。
- モジュールが、ほかのモジュールの持ち物（端末の一覧・在席・画面への合図）を要る時は、要るものを自分の `ports.ts` に型で書き、中身は `app.ts` が渡す（`calls` がその形）。試験では、その ports を手で書いた代わりにする。
- 通話が終わると、api は LiveKit の部屋を消す。画面には「部屋が閉じた」（LiveKit）と「通話が終わった」（合図）が別々の道で届き、順は決まらない。部屋が閉じたのを「接続が切れた」と扱わない（`apps/web/src/calls/media.ts` の `closed` と `lost`。`controller.ts` は、合図を少し待ち、来なければサーバーに確かめる）。
- 通話は `calls` モジュール。LiveKit に触るのは `calls` だけ。通話が変わったら、その通話にいる全員へ `{ type: "call", call }` を送り、家じゅうの画面へ `calls.changed` を知らせる（画面は `GET /api/calls/ongoing` を取り直して、「いまの様子」に、誰がどことつないでいるかを出す）。
- 呼べる相手は、端末（タブレット）と、人（ログインして画面を開いている利用者。スマホ・パソコン）。在席は `realtime` が、端末と人の両方に付ける（人は、開いている画面がいくつあっても 1 人）。人の一覧は `auth`（`GET /api/users`）。人への通話は、その人の画面の全部に届き、どれか 1 つで出る。
- 出られなかった呼び出し（不在着信）は、ホームのいちばん上に出す（`screens/MissedCalls.tsx`。「呼び返す」「見ました」）。数えるのは、自分が呼ばれ、誰も出ないまま終わった通話だけ（放送・断った・3 秒より早くやめた呼び出しは入らない）。「見ました」は、サーバーに覚える（`call_participants.dismissedAt`。人は、開いている画面の全部で消える）。`GET /api/calls/missed`・`POST /api/calls/missed/dismiss`。
- カメラは、Home Assistant（HA）を基点にする（利用者が決めた）。カメラそのもの（ONVIF の IP・カメラのアカウント）は、HA の画面で足し（自動で探す働きは、comu には作らない）、comu の管理者は、HA にあるカメラ（`camera.*` のエンティティ）を選んで部屋に置く（管理の「端末を追加」→「Home Assistant の機器」。「端末を追加」は、タブレットか Home Assistant の機器かを選ぶ所から始まる。HA から置ける物はカメラに限らなくなるので、選ぶ所はカメラに限った言い方にしない（利用者が決めた）。いま置けるのは、カメラと、照明・スイッチ（下）。選ぶ所には、HA の機器を初めから一覧で出し、置けない物（置ける物の無い機器・ほかの部屋に置いた物）は、グレーにして訳を添える（利用者が決めた。機器は HA のデバイスの登録簿から。サービスと止めてある機器は出さない）。e2e は `support.ts` の `openAddDevice`）。1 台のカメラは、1 つの部屋にだけ置ける。
  - HA に触るのは `homeassistant` モジュールだけ（公式の `home-assistant-js-websocket` で、HA の WebSocket の API。利用者が決めた）。HA とつなぐのは api だけで、HA のトークン（`HOME_ASSISTANT_TOKEN`）は、画面には渡さない（利用者が決めた）。HA は必ず要る（2026-12-02 から。`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` が無ければ、api は起きない。届かない間は、つなぎ直し続ける）。ほかのモジュールは、自分の `ports.ts` から使う（`cameras`・`home` がその形。中身は `app.ts` が渡す）。HA のエンティティの属性（`access_token`・`entity_picture` など）は、外へ出さない。
  - 部屋に置いたカメラは `cameras` モジュール（テーブルは `cameras`。エンティティを持つ）。HA のつながりか、HA のカメラが変わったら `cameras.changed` を出す（画面の「いま映せるか」＝`available` が変わる）。
  - 映像は WebRTC（HA の go2rtc。利用者が決めた）。画面は offer（受けるだけ・映像と音・候補を集め終えてから）を `POST /api/cameras/:id/webrtc` に送り、api が HA の `camera/webrtc/offer` へ取り次いで、answer と候補を行ごとの流れ（NDJSON。形は `packages/shared` の `cameraSignalSchema`）で返す。画面が流れを閉じると、api が HA の側も閉じる。映像そのものは、HA から画面へ直に流れる（k3s では、LiveKit と同じく、HA の WebRTC の口を LAN の端末から届くように開ける）。STUN・TURN は使わない。音は、カメラにあれば受け、カメラの面の「音を出す」で鳴らす（初めは鳴らさない。音の無いカメラは「音は聞こえません」。利用者が頼んだ。2026-12-03）。画面は `apps/web/src/cameras/`（`<video>`）。
  - 映すのは、部屋の面のカメラの行の「映す」で開く、カメラの面（`screens/room/CameraFace.tsx`。キオスクとクライアントが同じ物を置く。部屋の面と入れ替わる。働きは `useCameraFace`、映像の窓は `cameras/CameraStage.tsx`）。「大きく映す」（広い画面だけ）で、見出しを外して、映像を見えている広さいっぱいにする（ホームの広げた升と同じ。「元の大きさに戻す」か Esc で戻る。つなぎ直さない）。映像の上に「いま」などの印は重ねない（どちらも利用者が頼んだ。2026-12-03）。見られるのは、部屋を見られる人と端末の全部。HA のカメラの一覧（`GET /api/cameras/sources`）は、管理者だけ。
  - 首振りできるカメラ（`panTilt`。HA の ONVIF の連携の診断で、profile に PTZ がある物）は、4 つの向きの矢印のボタンで、1 歩ずつ動かせる（丸いガラスの矢印＝`ui/IconButton`。押す所は 3.5rem、壁のタブレットでは 4rem。広い画面では、映像の 4 つの辺に 1 つずつ、狭い画面では、映像の下に 1 列。2026-12-02 に利用者が頼んだ形は「四角い平らな矢印・丸い暗い台は置かない」で、2026-12-13 に、Liquid Glass へ移す時に、作った側が、ほかの押す物と同じ丸いガラスにし、2026-12-14 に、利用者が「丸いガラス」と決めた。`POST /api/cameras/:id/pan-tilt` → HA の `onvif.ptz`。`cameras/PanTiltPad.tsx`）。profile に AbsoluteMove もあるカメラ（`panTiltHome`）は、「元の向き」で真ん中へ戻せる（`direction: "home"` → `onvif.ptz` の AbsoluteMove に向きを渡さない。HA は pan・tilt を 0 にして送る）。
  - 天気予報とニュースも HA から取る（`home` の ports。HA の `weather.*` と、feedreader のフィード＝`event.*` を、管理者が「天気・ニュース」で選ぶ。`GET /api/home/weather/sources`・`GET /api/home/news/sources`。予報は `weather.get_forecasts`、日の出は `sun.sun`。ニュースは、HA が知らせた記事を、`home` が Redis に 3 日覚える。天気の連携とフィードは、HA の画面で足す。2026-12-02 に Open-Meteo と Google ニュースから載せ替えた）。
  - 試験の HA は、api の `cameras` は手で書いた ports、`homeassistant` と e2e は作り物（`packages/fake-home-assistant`）。e2e では `e2e/stack/support.ts` が起こし（`FAKE_HOME_ASSISTANT`）、映像は、試験が開く「作り物のカメラ」のページ（`openCameraPeer`）が送る。
- 照明とスイッチ（HA の `light.*`・`switch.*`）は `switches` モジュール。カメラと同じ一覧から部屋に置き、部屋の面で点ける・消す（`screens/rows.tsx` の `SwitchRow`。キオスクとクライアントが同じ物。働きは `screens/room/use-switch-control.ts`）。返事が来るまで様子を先回りして変えず、ボタンは白（黄・緑・赤にしない）、点いているかは言葉と灯りの形で言う（作った側が決めた。2026-12-02）。詳しくは `docs/api/modules/switches.md`。
- LLM（言葉のモデル）の窓口は LiteLLM（OpenAI と同じ形の API。利用者が決めた。2026-12-01）。LLM に触るのは `llm` モジュールだけで、つなぐのは api だけ。鍵（`LLM_API_KEY`）は、画面には渡さない。`LLM_BASE_URL` と `LLM_MODEL` が無ければ、LLM は使わず、画面にも、その働きを出さない（開発の `.env` には、利用者が入れる。作り物を、開発の api につながない）。モデルと、考えさせる量は、コードに書かず、`LLM_MODEL` と `LLM_EFFORT`（頼みの `reasoning_effort`。無ければ送らない）で変える（利用者が頼んだ。2026-12-02）。管理者だけが使える（頼むたびに費用がかかる。頼むのは、押した時だけ）。
  - いまある働きは、部屋の絵の候補を作る事（管理の「部屋の変更」の「絵を作る」。`POST /api/llm/room-pictures` → `client/manage/RoomPictureStep.tsx`。利用者が「はい」と言った。2026-12-02）と、ホームの配置の案を作る事（管理の「キオスクのホーム」の「配置を変える」の「配置の案を作る」。`POST /api/llm/home-layouts` → `client/manage/LayoutProposalStep.tsx`。選んだ案は盤に置くだけで、保存は「保存する」。画面は、作った側が決めた）。
  - LLM の返事は、信じない: api が、返ってきた SVG を、決まった要素と属性だけで組み直す（`modules/llm/svg.ts`）。画面は `<img>` でだけ見せ、選んだ絵は、画像（WebP か JPEG）に焼いて、部屋の画像として保存する（SVG のままでは置かない・ページの中に直には置かない）。LLM に、ほかの物を作らせる時も、返事は、決まった形（Zod のスキーマ）に直してから出す。
  - 試験の LLM は、作り物の口（`packages/fake-llm`）。api の試験は自分で起こし、e2e は `e2e/stack/support.ts` が起こす（`FAKE_LLM`。試験からは `fakeLlmRequests`・`setFakeLlmReply`）。
- 車が家にあるか（利用者が頼んだ。2026-12-13。「カメラ映像から自家用車を特定し、現在家に車があるかないかを判断する」「使えるカメラを選択して、選択したカメラ映像の特徴ベクトルから評価する」）は、`car` モジュール（テーブルは `car_watch`・`car_references`）。管理者が、部屋に置いたカメラから 1 台と、絵の中の見る範囲を選び、「車がある時」「ない時」の絵を見本として覚えさせる（管理の「車を見るカメラ」。`client/manage/CarDialog.tsx`）。api が、`CAR_CHECK_SECONDS`（既定 60 秒）ごとに、カメラの 1 枚（HA の `camera_proxy`。`car` の ports）の特徴ベクトルを取り、見本と比べて（cos の近さ。決め方は `modules/car/judge.ts`）、ある・ない・分からないを決める。同じ答えが 2 回続いてから様子を変え、変わったら `car.changed` を出す。カメラか範囲を変えると、見本は全部消える。詳しくは `docs/api/modules/car.md`。
  - 絵の特徴ベクトルを取るのは `vision` モジュールだけ（ONNX Runtime＝`onnxruntime-node` と `sharp`。api の中で、CPU で動かす）。モデルは DINOv3 ViT-S/16 の ONNX（作った側が、利用者の相談「推論モデルは何がいいか」に答えて選んだ。DINOv3 License）。モデルのファイルは、git にも、イメージにも入れず、`VISION_MODEL_PATH` で渡す（開発は `vision:model` で取ってくる。k3s は、チャートの `vision.*` で、ボリュームから）。`VISION_MODEL_PATH` が無ければ、車の働きは使わず、画面にも出さない（`GET /api/car` の `enabled`）。ほかのモデルに替える時は、ファイルを替える（見本は、覚え直す）。
  - 画面に出すのは、決めた様子だけ（`GET /api/car`。見られる人と端末の全部。クライアントのホームの「家の様子」と、キオスクの「いまの様子」＝`screens/CarLine.tsx`。言葉は `status-words.ts` の「ある」「ない」「分からない」）。カメラの 1 枚と、見本の小さな絵は、管理者だけ。見張っていない間（カメラや見本がまだ）は、画面に、車の事を出さない。
  - 試験のモデルは、色の平均を出すだけの小さい ONNX（`modules/vision/testdata/`）。e2e は、作り物の HA のカメラの 1 枚を `setCameraSnapshot` で決める（`e2e/car.spec.ts`）。本物のカメラでの当たり具合は、実機で確かめる。
- 返事までに 10 秒を越えるかもしれない道（外の物を待つ）と、開いたままにする流れ（映像のつなぎ）は、`platform/http.ts` の `allowSlowReply` を呼ぶ（Bun のサーバーは、何も流れない頼みを 10 秒で切る。流れの途中でも切る。流れは、その長さより短い間で空の行を送る）。
- 秘密（セッションの Cookie の値・端末トークン・ペアリングの秘密）は、そのままでは DB にも Redis にも置かない（SHA-256 だけ）。カメラのパスワードは、comu には置かない（HA が持つ）。
- 試験は `bun test`。試験のファイルは、確かめるコードの隣に `*.test.ts` で置く。DB と Redis は compose の本物を使い、モックにしない（試験は DB `comu_test` と Redis の 1 番を使うので、開発のデータには触らない。同時に別の所でも回す時は `COMU_TEST_SLOT=1`〜`13` を付けて分ける。Redis は「1 + 番号」で、15 番は e2e が使う）。モジュールだけを試す時は `test/helpers.ts` の `appAs`（知らせたことは `eventsDuring`）、全体は `src/*acceptance.test.ts`。通話は Playwright の偽カメラ・偽マイクで確かめる（コンテナの中では、Chromium に `--disable-features=WebRtcHideLocalIpsWithMdns` が要る。無いと映像・音声がつながらない）。
- 画面は、キオスク（壁のタブレット）と、クライアント（スマホ・パソコン）を、別のコンポーネントに分ける（2026-12-01 に、利用者が決めた）。分ける鍵は、幅ではなく道（利用者が決めた。2026-12-01）: `/kiosk`＝キオスク（`kiosk/`。登録していなければ登録の番号）、`/ui`＝クライアント（`client/`。ログインしていなければログインの画面）、`/` は振り分けだけ（アプリの中・端末トークンで来た送り主は `/kiosk`、ほかは `/ui`）。道が決めるのは、どの画面を出すかだけで、何をしてよいかは、api が送り主で決める。`ui/`・通話・カメラの映像・合図・様子の言葉は共通。アプリとイメージは 1 つのまま。側だけの物は `kiosk/`・`client/` に、両方の側が使う物は `screens/` に置く。キオスクだけの物は、ホームの掲示板と「いまの様子」・レール・「その他」・登録の番号。部屋の面・カメラの面・人は、2026-12-02 から、両方の側が `screens/` の同じ面を置く（側で違うのは、渡す物＝並べ方と出す項目だけ。`docs/plan.md` の 9 章）。片方の側だけの面（働きを持つ物）を、`screens/` に足さない。見た目の型（行き先の並び `Rail`・`TopBar`、ホームの盤 `HomeTile.tsx` など）は、片方の側だけが使っても `ui/` に置く（画面のファイルは並べるだけ、の決まりのため）。
- キオスクの画面の形は「のれん＋まど」（2026-11-30 に、利用者が決めた）。どの幅でも、左のレール（のれん）に、ホーム・部屋ごと（名前と、いまの様子の 1 言）・人・下に「その他」が並ぶ（部屋が多ければ、レールが送れる）。キオスクは、壁のタブレット（縦に置いた 800×1280・横に置いた 1280×800）だけに合わせ、下のタブ・部屋の一覧の面は持たない（2026-12-02。スマホの幅で `/kiosk` を開くと、枠ごと横に送れる）。管理は、クライアントの「設定」にだけある。選んだ行き先は `kiosk/place.ts`（sessionStorage。クライアントは `client/place.ts`）。レールは、地の上に浮かぶ、角の丸い面（iPadOS のサイドバーの形。2026-12-13）。上に「comu」、行の間に線は引かず、選んだ行は、骨組みの色の丸い面（選び直すと、ガラスのレンズが移る）。「人」は、クライアントの行き先と同じ数の札。行き先の 1 つは `ui/NavItem.tsx`（`NavButton`）で、クライアントの帯（`TopBar`）とレール（`Rail`）が同じ物を使う。部屋を選ぶと、部屋の面（`screens/room/RoomFace.tsx`。クライアントと同じ面）に、端末ごとの行（丸い面の一覧。字と押す所は、壁のタブレットの大きさ）が並び、行の上で、そのまま呼ぶ・音を鳴らす・映す・点ける。部屋をまとめて呼ぶのは、部屋の面の下の帯（`PageFoot`）の「放送・まとめて呼ぶ」から。「その他」（クライアントでは「設定」の「この画面」）に、文字サイズと、画面の色（自動・明・暗。`ui/Theme.tsx`。`html[data-theme]`）と、色合い（茶・紺・紫・灰。`html[data-palette]`）を並べる（利用者が決めた）。
- 見た目は、キオスクもクライアントも、Liquid Glass UI（https://liquidglass.onemorethink.dev/）で作り、iOS・iPadOS の形に寄せる（利用者が頼んだ。2026-12-13。「次のライブラリへ移行します」「ボタン類だけでなく、もともとあるデザインを iOS などのデザインに寄せてほしい」。前の「ふつうの Web」の形＝平ら・四角・細い線の格子は、やめた）。
  - ガラスは、押す所（`Button`）と、浮いている物（行き先・ダイアログ・知らせ）だけ。面は、ガラスにしない: 地（`html` の、うすいグラデーション。`src/glass.css`）の上に、角の丸い白い面（`ui/Card.tsx` の `PANEL`）を置く。見出しは、大きな字（`PageHead`）。段の見出しは、面の外（`PageSection`）。一覧（`LineList`）は、丸い面 1 つに、字の頭から始まる区切り線。ダイアログ（`ui/Dialog.tsx`）は、スマホでは下に寄せた板（シート）、削除の確かめ（`tone="danger"`）は、まん中の小さな板（alert）。
  - ガラスの部品は、写したライブラリ（`src/liquid-glass/`。手で直さない）を、`ui/` の部品が包む。画面と `screens/` は、`ui/` の部品だけを使い、`liquid-glass/` を直に import しない。ライブラリの大きさは px なので、`ui/` が、rem の class（`!` 付き）で上書きする（「文字サイズ」が効くように）。canvas に描く部品（スイッチ・音量の棒など）の色は、`ui/theme-color.ts` の `useThemeColor` で渡す。
  - ガラスは WebGL2 で描く（1 つの canvas を、全部の部品が分け合う）。無い端末では、ライブラリが、CSS だけの形にする。どちらでも、役割・名前・言葉は同じ。壁のタブレット（Android の WebView）での速さは、実機で確かめる（まだ）。
  - ボタンなどの部品は、両方の側で同じ物（`ui/`。面と行は `screens/`）を使い、側ごとに部品を作らない（利用者が頼んだ。2026-12-02。「キオスクと /ui で違うのは、レイアウトと項目数」）。側で違うのは、レイアウト（行き先の並べ方・面の組み方）と、項目の数（出す情報の量）と、大きさだけ: 行き先は、クライアントは、スマホでは下に浮かぶタブの帯、広い画面では上に浮かぶ帯（ホーム・部屋・人・設定。`TopBar`）、キオスクは左のレール（上の「のれん＋まど」）。大きさは、キオスクは壁のタブレットの物（押す所 4rem・主役 5.5rem・2 m 離れて読める字）、クライアントは、広い画面で 1 段小さい（`src/glass.css`）。側だけの大きさは `client:`・`kiosk:` の class（形を側で変えるのには使わない。印は `html[data-side]`＝`index.html` と `src/side.ts` の `useSideMark` が付ける）。
  - クライアントのホームは、掲示板ではなく「すぐ呼べる一覧」、「管理」と「その他」は「設定」の面にまとめた（クライアントの形は、利用者が「裁量に任せる」と言い、作った側が決めた）。面（ホーム・部屋の一覧・部屋の面・カメラの面・人・「設定」の中の管理・キオスクのホームの升）は、`ui/WebPage.tsx`（`PageHead`・`PageSection`・`PageGrid`・`PageCell`・`PageCard`・`PageFoot`）と `ui/LineList.tsx`（`LineList`・`LineRow`）で組む。様子の言葉と主役の決め方・カメラの面の働きは、両方の側が同じ物を使う（`tabletStateOf`・`roomPlanOf`・`useRoomStatus`・`useCameraFace`）。押した時の音（`useTapSound`）は、キオスクだけ（利用者が決めた。2026-12-01。クライアントでは鳴らさない）。サーバーとつながっていない時の知らせは、どの行き先でも、面のいちばん上に 1 つ。
  - 色は、iOS の青にせず、comu の色（色の役目・色合い・明暗）のまま（作った側が決めた）。主役のボタンは、黄（`sun`）の塗り。詳しくは `docs/web/ui.md` の「見た目」と `docs/web/client.md`・`docs/web/kiosk.md`。
- 画面の言葉は、家族だけが使う物のようには書かない（「家族の写真」「家族が…」と書かず、「写真」「ほかの人が…」のように、誰が使っても通じる言い方にする。利用者が決めた）。
- キオスクの画面は、情報は多くしすぎず、高齢者が見て分かる形にする（利用者が決めた）: 説明の文は置かない（短い 1 行まで）、様子は大きな 1 言＋灯りか形、ボタンは絵と言葉の両方、タブレットでは押す所 4rem 以上（主役は 5.5rem 以上）、押せない時は訳を言葉で。明るい時も暗い時も、同じように見えること。前の「店の注文タブレット＋熊のような柔らかさ（ぷっくりした大きなボタン・白いカード・動きは豪華に）」の見た目は、2026-12-02 にやめた（いまの形は、上の「見た目」）。
- 画面（`apps/web`）を作る・直す・見直す時は、`docs/operations/agents.md` の「画面を作る・直す時」の順番で行う（スキル `comu-screen` は、2026-12-13 に、利用者が廃止した。「統一感がほしい」「スマホの表示崩れが目立つ」「AI slop を感じる」と言われた事＝2026-12-01 は、いまも生きている）: 型を先に決めて `ui/` に置き（画面のファイルは並べるだけ。見た目の class を書かない）、クライアントは、いちばん小さいスマホ（360×640）から、キオスクは、縦に置いたタブレット（800×1280）から横（1280×800）へ組み、飾りは引き、写真と検査で確かめる。触った画面は、`SHOOT_SIZES=small,phone SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts <名前>`（キオスクは `SHOOT_SIZES=portrait,tablet`。`apps/web` で）の「崩れ」を 0 件にし、写真を自分で見る。
- 画面の色・字の大きさ・角の丸み・影は `apps/web/src/index.css` の `@theme` にある物だけを使う。角の丸みは、役目の名前で書く（`rounded-card`＝面、`rounded-inset`＝面の中の小さな物、`rounded-pane`＝ダイアログの板、`rounded-full`＝丸薬）。色には役目がある: `frame`（明るい時はココア、暗い時はクリーム）＝骨組み（選んである物・入力の枠）、`plate`＝表札、黄（`sun`。はちみつ）＝その面でいちばんしてほしい事（1 つの面に 1 つ）、緑＝通話に出る・入るだけ、赤＝切る・出ない・削除だけ、灯りの橙＝つながっている。色だけで伝えず、言葉か形も添える。色合い（24。茶・紺・紫・灰と、20 種のグラデーションの色合い。キオスクの「その他」とクライアントの「この画面」で選ぶ。利用者が頼んだ。2026-12-01・2026-12-02）は、`apps/web/src/palettes.css` が、骨組みと地の色だけを塗り替える（役目の色は替えない。明るさは茶のまま、色相と彩度だけを替え、赤から離す。元の一覧は `src/ui/palette-list.ts`。手で書かず、茶の色か一覧を変えたら `bun run --filter '@comu/web' palettes` で作り直し、足した時は `index.html` の頭の一覧も直す。`src/ui/palettes.test.ts` が確かめる）。ざらっとした絵（`ui/PaletteArt.tsx`）は、色合いの見本と、キオスクのホームの、写真が無い時の写真の面にだけ出す（字の後ろ・地には敷かない）。暗い時の色は、`index.css` の `:root[data-theme="dark"]` で塗り替える（影の色も、`--color-ledge-shade` などの変数。Tailwind は影の値を使う所へ書き写すので、影そのものは塗り替えられない）。
- 画面の部品は `apps/web/src/ui/` の物を使う（ボタンは `Button`、ダイアログの、サーバーに頼む主なボタン＝「保存する」などは `ActionButton`、終わった知らせは `useToast`、面の地の class は `PANEL`、画面の枠は `AppShell`（キオスク）と `WebShell`（クライアント）、行き先の並びは `TopBar`・`Rail`（1 つずつは `NavButton`）、面の組み立ては `ui/WebPage.tsx`、一覧は `LineList`・`LineRow`（その場で操作する物＝タブレット・カメラ・照明・人の行は `screens/rows.tsx`）、選ぶ並びは `ChoiceRow`、様子の 1 言は `Status.tsx`。どの物にどの型を使うかは、`docs/web/ui.md` の「物と型」の表）。ガラスは、押せる物と、浮いている物だけに使い、面は平らにする。様子の 1 言（「呼べる」「つながらない」「映せる」…）は `apps/web/src/status-words.ts` から取り、同じ様子は、どの画面でも同じ言葉にする。部屋の名前は表札（`Plate`）で出す。押す所は 48px 以上。大きさは rem で書く（「その他」の「文字サイズ」が、根の字の大きさを変える）。
- Liquid Glass UI の部品（アクションボタン・Toast など）は、進んで使う。ただし、違和感のある使い方はしない（どちらも、利用者が言った。2026-12-14。`ActionButton` と Toast は、ライブラリの物。削除の確かめを「すべらせる帯」にする案は、不自然なので、やめた。使っていない部品と訳は、`docs/web/ui.md` の「見た目」）。
- 動きは `apps/web/src/ui/motion.tsx` の部品と `index.css` の `animate-*` でそろえる。動かすのは transform と opacity だけ。くり返す動きは 1 画面に 3 つまで。動きは控えめ（跳ねる動きと、つやは、消した。息をする `animate-breathe` は、`index.css` の `@theme` で止めてある。ガラスの動き＝押した時のへこみ・レンズの移り・ダイアログの出方は、ライブラリの物をそのまま使う）。言葉・数字・面の中身は、動きを待たずに変える。動きを減らす設定の端末では、フェードだけにする。
- スクロールの棒は、`index.css` の頭で、全部の所に同じ形を付けてある（丸いつまみだけ。溝と矢印のボタンは出さない）。部品ごとに付け直さない。`scrollbar-color`・`scrollbar-width` を Chrome に効く所へ書くと、形の指定が捨てられて OS の棒に戻るので書かない。ダイアログは、見出しの帯を動かさず、中身だけを送る（`ui/Dialog.tsx`）。Playwright は棒を隠して撮るので、見た目を確かめる時は `ignoreDefaultArgs: ["--hide-scrollbars"]` で起動する。
- 本番のイメージは 1 つ（`Dockerfile`）。環境変数 `WEB_DIST` がある時だけ、api がビルド済みの画面を配る（`platform/web-dist.ts`。開発では Vite が配る）。イメージの中身は、動かすのに要る依存だけ（`bun install --production --filter '@comu/api'`）なので、api が実行の時に使うパッケージは `dependencies` に置く（Prisma の CLI も、migration を同じイメージで流すので `dependencies`）。イメージに入れるファイルを足す時は、`Dockerfile` と `.dockerignore` を見る。
- イメージは、root でなく、ファイルを書けない設定で動く（チャートの `securityContext`）。api は、`/tmp` のほかにファイルを書かない。
- 環境変数を足す時は、`platform/env.ts` → 開発の値（`.devcontainer/compose.yaml` か `.env.example`）→ チャート（`helm/comu/values.yaml` と `templates/deployment.yaml`）→ CI の image の仕事（`ci.yml`）の順。秘密の値は、チャートの Secret の側に足す。
- 版は、リリースのタグ（`v1.2.3`）が元。イメージ・チャート・APK の版は、リリースの workflow がタグから入れる（リポジトリの中の版は、開発の時の仮の物）。APK の版の番号（versionCode）は `apps/tablet/scripts/apk.ts` が名前から作る。
- スマホ・パソコンには、PWA として入れられる（利用者が決めた）。アプリの名乗りは `apps/web/public/manifest.webmanifest`、アイコンは `public/icons/`（絵を変えたら `bun run --filter '@comu/web' icons`＝`scripts/pwa-icons.ts` で作り直す。絵は favicon・タブレットのアプリと同じ）。入れた comu は、クライアント（`/ui`。manifest の `start_url`）から開き、中身は、ブラウザの画面と同じ（`isTabletApp` ではない）。service worker は置かない（入れるのに要らない。画面を覚えさせると、新しい画面が届かなくなる）。入れられるのは、端末が信頼する HTTPS の所だけで、開発の入口（自己署名）では、端末に Caddy の根の証明書を入れないと入れられない。確かめるのは e2e の `pwa.spec.ts`（Chromium に「入れられるか」を尋ねる）。
- 字と書体は外から読み込まない（Apple の端末では、端末の字＝San Francisco とヒラギノ。ほかの端末では、角のあるゴシック `@fontsource/m-plus-1p` を一緒に配る。家の LAN だけで動く。丸ゴシックは、2026-12-02 にやめた）。タブレットのアプリの中のページ（`apps/tablet/shell/`）は、サーバーに届かない時にも出るので、端末の字（system-ui）。
- 画面の振る舞いは `apps/web/e2e/*.spec.ts` で確かめる。人が見る物（役割・ラベル・文言）で書き、CSS のクラスには頼らない。e2e の `login`・`openTablet` は、`/` を開き（`/ui`・`/kiosk` へ送られる）、ホームが出た所で終わる（タブレットは、レールの自分の部屋に「ここ」が出るまで）。登録の番号は `startRegistration`（`/kiosk` を開く）。部屋・人・管理・その他へは、`support.ts` の `openRoom`・`openPeople`・`openManage`・`openMore` で進む（キオスクは、どの幅でもレール。クライアントは、行き先の帯で、管理とその他は「設定」の面。helper が、道で側を見分ける）。e2e のブラウザは、WebGL を切って、ガラスを CSS だけの形で出す（`e2e/stack/env.ts` の `MEDIA_BROWSER_ARGS`。コンテナの中では、ソフトウェアの WebGL が重く、試験が時間切れになるため）。ガラスを描いた時の振る舞いは、`glass.spec.ts` だけが確かめる。終わった知らせ（Toast）は `toastOf`、面の様子の 1 行（status）は `statusOf` で探す（知らせの言葉は、読み上げ用の見えない所にも入り、`ActionButton` も中に status を持つので、`getByText`・`getByRole("status")` を直に使うと、2 つ当たる）。ダイアログが閉じる動きの間（0.2 秒ほど）は、後ろの画面への押しを、ライブラリが捨てる（押し抜けを防ぐ動き）ので、e2e の画面は、閉じ終わるのを待ってから次を押す（`support.ts` の `waitOutClosingDialogs`。`openPage`・`closeAfterTest` を通さずに画面を開いたら、付かない）。
- 「できた」と言う前に、試験を通し、入口の URL で実際に動かして確かめる。

## 進め方（エージェント）

- 司令塔・統合・設計は Fable 5.2 high。作業を、持ち主のファイルが重ならない単位に分けて作業役に渡し、戻ってきたものを自分で確かめてからまとめる。
- モジュールの境目（`index.ts` と `packages/shared`）は、作業を分ける前に司令塔が決める。
- commit と push は、利用者に頼まれた時だけ行う。
