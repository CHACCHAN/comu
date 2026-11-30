# comu

家の中の端末（Android タブレット・ブラウザ）どうしを、音声とカメラでつなぐスマートホーム端末システム。設計・作る順番・未決のことは [docs/plan.md](docs/plan.md)。作業の前に読み、決定が変わったら直す。

## 技術

TypeScript（Bun）／Hono／React + Vite／Prisma + PostgreSQL／Redis／LiveKit／Authentik（OIDC）／Home Assistant（カメラ。`home-assistant-js-websocket`）。タブレットは Capacitor 8 の APK（`apps/tablet`）。APK は殻で、中の WebView が、サーバーの画面（`apps/web`）を開く。整形と lint は Biome。パッケージの操作は `bun`（`npm`・`yarn`・`pnpm` は使わない）。

- Prisma は 7 系に固定している（`prisma`・`@prisma/client`・`@prisma/adapter-pg` を同じ版に）。npm の `latest` が 8 の RC を指すので、版を書かずに `bun add prisma` しない。設定ファイルは `apps/api/prisma7.config.ts`。
- Redis は Bun の内蔵クライアント（`import { RedisClient } from "bun"`）を使う。
- OIDC の相手は、開発と試験では作り物の IdP（`packages/fake-oidc`）。`bun dev` が一緒に起動し、「管理者」か「家族」を選んでログインする。本物の Authentik にする時は `.env` の `OIDC_*` を差し替える。

## 配置とコマンド

```
apps/api/src/platform/   土台（env・db・redis・http・principal・events）。どのモジュールからも使える
apps/api/src/modules/    機能のモジュール（auth・devices・cameras・homeassistant・rooms・sounds・calls・realtime・home）
apps/api/src/app.ts      ルートの組み立てと、送り主（principal）の決定。型 AppType を web が使う
apps/api/prisma/         schema と migration
apps/api/test/           試験の準備（setup.ts）と、モジュールの決まりの検査
apps/web/src/            画面。api は src/api.ts（Hono の RPC クライアント）から呼ぶ。ui/ は共通の部品、screens/ は画面（screens/home/ はホームに置く面、screens/room/ は部屋の面とカメラの面、Navigation.tsx は左のレールと下のタブ）、manage/ は管理の操作、alerts/ は地震の知らせ、cameras/ はカメラの映像
apps/web/e2e/            画面を通した試験（*.spec.ts）。design-preview/ は作り物のデータで見た目だけを確かめる道具
apps/tablet/             タブレットのアプリ（Capacitor）。android/ は Android のプロジェクト、shell/ は APK の中に入れる 1 枚のページ、scripts/ は APK を作る・入れる道具
packages/shared/src/     api と web で共有する Zod のスキーマと型（api の約束はここ）
packages/fake-oidc/      開発と試験のための作り物の IdP
packages/fake-home-assistant/  試験と e2e のための作り物の Home Assistant（WebSocket の API。映像は、ブラウザで開く `/peer` のページが WebRTC で送る）
packages/fake-onvif-camera/    開発の HA に入れる、作り物の ONVIF カメラ（首振りできる。Tapo の代わり。compose の `camera`）
Dockerfile               本番のイメージ（1 つ。api が、ビルド済みの画面も配る）
helm/comu/               Helm のチャート（comu と Redis）。値の説明は values.yaml
.github/workflows/       ci.yml（lint・型・試験・e2e・チャート・イメージ）と release.yml（リリース）
docs/release.md          リリースの出し方と、要る設定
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

## 開発環境

- 作業は devcontainer の中で行う（`/comu`）。`postgres`・`redis`・`livekit`・`homeassistant`・`camera`・`go2rtc`・`caddy` は `.devcontainer/compose.yaml` が一緒に上げる。中からはサービス名で届く（`postgres:5432`・`redis:6379`・`livekit:7880`・`homeassistant:8123`）。
- 開発の Home Assistant は、コンテナを作った時に `.devcontainer/homeassistant/setup.ts`（post-create）が整える（利用者が決めた。何度走らせてもよい）: 持ち主 `comu-dev`（パスワードは `.devcontainer/data/comu-dev/homeassistant-owner.json`。見ない・出さない）、api のトークン（`.env` の `HOME_ASSISTANT_TOKEN` に入れる。api の `dev` は `--env-file=../../.env` で読む）、仮想のカメラ `camera.comu_dev_camera`（「テスト用 カメラ」。作り物の ONVIF カメラ `packages/fake-onvif-camera`＝compose の `camera` を、HA の ONVIF の連携で足した物。首振りでき、絵の中の見える所が動く。映像は、go2rtc の ffmpeg が `camera` の絵を H.264 にして出す）。HA の画面は、VS Code のポート転送（`homeassistant:8123`。`devcontainer.json` の `forwardPorts`）か、ホストの `http://127.0.0.1:8123`。LAN には出さない。本物のカメラは HA の画面で足す。映像は、別のコンテナの `go2rtc`（8555。宛先は `COMU_DEV_HOST_IP`）が、端末へ直に送る（HA の中の go2rtc は、コンテナの IP を知らせるので使わない。`.devcontainer/go2rtc.yaml`・`homeassistant/configuration.yaml`）。
- 画面を確かめる入口は `https://<COMU_DEV_HOST_IP>:8443`（Caddy・自己署名）。IP は `.env` にある。
- 接続先と鍵は環境変数（`DATABASE_URL`・`REDIS_URL`・`LIVEKIT_URL`・`LIVEKIT_PUBLIC_URL`・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`・`PUBLIC_ORIGIN`・`OIDC_*`・`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN`）から読む。コードに直接書かない。
- ホストの LAN の IP（入口の URL）は、コンテナの中からは届かない。中から入口を通す時は `caddy:8443` へ向ける。映像・音声は入口を通しては中から確かめられないので、e2e（`ws://livekit:7880`）で確かめる。
- APK を作る道具（JDK 21・Android SDK。`ANDROID_HOME=/opt/android-sdk`）は、開発コンテナに入っている（`.devcontainer/install-android.sh`）。Android の実機も仮想の端末も、コンテナの中には無い。アプリの中の画面は e2e（`apps/web/e2e/tablet-app.spec.ts`）で確かめ、WebView の外の事（許可・全画面・証明書）は実機で確かめる。
- サービスが書くデータ（DB・HA・go2rtc）は、名前付きボリュームにせず、`.devcontainer/data/` の下にバインドする（利用者が決めた。git には入れない。秘密を含む）。サービスを足す時も同じ。
- `.devcontainer/` を変えたら、コンテナの作り直しが要る。作り直すと中のセッションは切れるので、先に利用者へ伝える。

## 決まり

- モジュラモノリス。`apps/api/src/modules/<名前>/` の外からは、そのモジュールの `index.ts` が出しているものだけを使う。`platform/` はモジュールを import しない。この 2 つは `apps/api/test/module-boundaries.test.ts` が確かめる。
- テーブルは持ち主のモジュールだけが読み書きする。`schema.prisma` のモデルの上に持ち主を書く。
- api と web で共有する型とスキーマは `packages/shared` に置く。
- 送り主は「利用者（OIDC のセッション）」か「端末（ヘッダの端末トークン）」。タブレット専用の機能は、端末トークンで来たリクエストにだけ出す。ルートの入口では `platform/principal.ts` の `requirePrincipal`・`requireUser`・`requireAdmin`・`requireDevice` を使う。
- モジュールどうしは import しない。2 つのモジュールにまたがる組み立て（送り主の決定など）は `app.ts` に置く。ほかのモジュールに「起きたこと」を伝える時は `platform/events` に出す（名前と中身は `DomainEvents` に足す）。
- 画面に出ている一覧（部屋・端末・人・続いている通話）や家の音・ホームの画面を変えたら、`events.emit("rooms.changed" | "devices.changed" | "sounds.changed" | "users.changed" | "calls.changed" | "home.changed", {})` で知らせる。`realtime` が全部の画面へ `changed` を送り、画面が取り直す。新しい一覧を足す時は、`packages/shared/src/realtime.ts` の `topic` と、画面の `apps/web/src/realtime/` も足す。
- モジュールが、ほかのモジュールの持ち物（端末の一覧・在席・画面への合図）を要る時は、要るものを自分の `ports.ts` に型で書き、中身は `app.ts` が渡す（`calls` がその形）。試験では、その ports を手で書いた代わりにする。
- 通話が終わると、api は LiveKit の部屋を消す。画面には「部屋が閉じた」（LiveKit）と「通話が終わった」（合図）が別々の道で届き、順は決まらない。部屋が閉じたのを「接続が切れた」と扱わない（`apps/web/src/calls/media.ts` の `closed` と `lost`。`controller.ts` は、合図を少し待ち、来なければサーバーに確かめる）。
- 通話は `calls` モジュール。LiveKit に触るのは `calls` だけ。通話が変わったら、その通話にいる全員へ `{ type: "call", call }` を送り、家じゅうの画面へ `calls.changed` を知らせる（画面は `GET /api/calls/ongoing` を取り直して、「いまの様子」に、誰がどことつないでいるかを出す）。
- 呼べる相手は、端末（タブレット）と、人（ログインして画面を開いている利用者。スマホ・パソコン）。在席は `realtime` が、端末と人の両方に付ける（人は、開いている画面がいくつあっても 1 人）。人の一覧は `auth`（`GET /api/users`）。人への通話は、その人の画面の全部に届き、どれか 1 つで出る。
- 出られなかった呼び出し（不在着信）は、ホームのいちばん上に出す（`screens/MissedCalls.tsx`。「呼び返す」「見ました」）。数えるのは、自分が呼ばれ、誰も出ないまま終わった通話だけ（放送・断った・3 秒より早くやめた呼び出しは入らない）。「見ました」は、サーバーに覚える（`call_participants.dismissedAt`。人は、開いている画面の全部で消える）。`GET /api/calls/missed`・`POST /api/calls/missed/dismiss`。
- カメラは、Home Assistant（HA）を基点にする（利用者が決めた）。カメラそのもの（ONVIF の IP・カメラのアカウント）は、HA の画面で足し（自動で探す働きは、comu には作らない）、comu の管理者は、HA にあるカメラ（`camera.*` のエンティティ）を選んで部屋に置く（管理の「端末を追加」→「Home Assistant の機器」。「端末を追加」は、タブレットか Home Assistant の機器かを選ぶ所から始まる。HA から置ける物はカメラに限らなくなるので、選ぶ所はカメラに限った言い方にしない（利用者が決めた）。いま置けるのはカメラだけ。選ぶ所には、HA の機器を初めから一覧で出し、置けない物（カメラの無い機器・ほかの部屋に置いたカメラ）は、グレーにして訳を添える（利用者が決めた。機器は HA のデバイスの登録簿から。サービスと止めてある機器は出さない）。e2e は `support.ts` の `openAddDevice`）。1 台のカメラは、1 つの部屋にだけ置ける。
  - HA に触るのは `homeassistant` モジュールだけ（公式の `home-assistant-js-websocket` で、HA の WebSocket の API。利用者が決めた）。HA とつなぐのは api だけで、HA のトークン（`HOME_ASSISTANT_TOKEN`）は、画面には渡さない（利用者が決めた）。URL とトークンが無ければ、HA にはつながず、カメラは足せない。ほかのモジュールは、自分の `ports.ts` から使う（`cameras` がその形。中身は `app.ts` が渡す）。HA のエンティティの属性（`access_token`・`entity_picture` など）は、外へ出さない。
  - 部屋に置いたカメラは `cameras` モジュール（テーブルは `cameras`。エンティティを持つ）。HA のつながりか、HA のカメラが変わったら `cameras.changed` を出す（画面の「いま映せるか」＝`available` が変わる）。
  - 映像は WebRTC（HA の go2rtc。利用者が決めた）。画面は offer（受けるだけ・映像だけ・候補を集め終えてから）を `POST /api/cameras/:id/webrtc` に送り、api が HA の `camera/webrtc/offer` へ取り次いで、answer と候補を行ごとの流れ（NDJSON。形は `packages/shared` の `cameraSignalSchema`）で返す。画面が流れを閉じると、api が HA の側も閉じる。映像そのものは、HA から画面へ直に流れる（k3s では、LiveKit と同じく、HA の WebRTC の口を LAN の端末から届くように開ける）。STUN・TURN は使わない。音は受けない。画面は `apps/web/src/cameras/`（`<video>`）。
  - 映すのは、部屋の面のカメラのカードの「映す」で開く、カメラの面（`screens/room/CameraScreen.tsx`。部屋の面と入れ替わる）。見られるのは、部屋を見られる人と端末の全部。HA のカメラの一覧（`GET /api/cameras/sources`）は、管理者だけ。
  - 首振りできるカメラ（`panTilt`。HA の ONVIF の連携の診断で、profile に PTZ がある物）は、十字のボタンで、1 歩ずつ動かせる（`POST /api/cameras/:id/pan-tilt` → HA の `onvif.ptz`。`cameras/PanTiltPad.tsx`）。profile に AbsoluteMove もあるカメラ（`panTiltHome`）は、「元の向き」で真ん中へ戻せる（`direction: "home"` → `onvif.ptz` の AbsoluteMove に向きを渡さない。HA は pan・tilt を 0 にして送る）。
  - 試験の HA は、api の `cameras` は手で書いた ports、`homeassistant` と e2e は作り物（`packages/fake-home-assistant`）。e2e では `e2e/stack/support.ts` が起こし（`FAKE_HOME_ASSISTANT`）、映像は、試験が開く「作り物のカメラ」のページ（`openCameraPeer`）が送る。
- 秘密（セッションの Cookie の値・端末トークン・ペアリングの秘密）は、そのままでは DB にも Redis にも置かない（SHA-256 だけ）。カメラのパスワードは、comu には置かない（HA が持つ）。
- 試験は `bun test`。試験のファイルは、確かめるコードの隣に `*.test.ts` で置く。DB と Redis は compose の本物を使い、モックにしない（試験は DB `comu_test` と Redis の 1 番を使うので、開発のデータには触らない。同時に別の所でも回す時は `COMU_TEST_SLOT=1`〜`14` を付けて分ける）。モジュールだけを試す時は `test/helpers.ts` の `appAs`（知らせたことは `eventsDuring`）、全体は `src/*acceptance.test.ts`。通話は Playwright の偽カメラ・偽マイクで確かめる（コンテナの中では、Chromium に `--disable-features=WebRtcHideLocalIpsWithMdns` が要る。無いと映像・音声がつながらない）。
- 画面の形は「のれん＋まど」（2026-11-30 に、利用者が決めた）。広い画面（`md` から）は、左のレール（のれん）に、ホーム・部屋ごと（名前と、いまの様子の 1 言）・人・管理（管理者だけ）・下に「その他」が並ぶ（部屋が多ければ、レールが送れる）。狭い画面（スマホ）は、下のタブ（ホーム・部屋・人・管理・その他）。選んだ行き先は `screens/place.ts`（sessionStorage）。部屋を選ぶと、部屋の面（`screens/room/RoomScreen.tsx`）に、端末ごとの大きなカードが並び、カードの上で、そのまま呼ぶ・音を鳴らす・映す。部屋をまとめて呼ぶのは、部屋の面の下の帯の「放送・まとめて呼ぶ」から。「その他」に、文字サイズと、画面の色（自動・明・暗。`ui/Theme.tsx`。`html[data-theme]`）を並べる（利用者が決めた）。
- 画面の言葉は、家族だけが使う物のようには書かない（「家族の写真」「家族が…」と書かず、「写真」「ほかの人が…」のように、誰が使っても通じる言い方にする。利用者が決めた）。
- 画面は、店の注文タブレットのような「キオスク」の見た目に、熊のような柔らかさを足す（クリームの地・白いカード・ぷっくりした大きなボタン・動きは豪華に）。情報は多くしすぎず、高齢者が見て分かる形にする（利用者が決めた）: 説明の文は置かない（短い 1 行まで）、様子は大きな 1 言＋灯りか形、ボタンは絵と言葉の両方、タブレットでは押す所 4rem 以上（主役は 5.5rem 以上）、押せない時は訳を言葉で。明るい時も暗い時も、同じように見えること。
- 画面の色・字の大きさ・角の丸み・影は `apps/web/src/index.css` の `@theme` にある物だけを使う。色には役目がある: `frame`（明るい時はココア、暗い時はクリーム）＝骨組み（選んである物・入力の枠）、`plate`＝表札、`rail`＝レール、黄（`sun`。はちみつ）＝その面でいちばんしてほしい事（1 つの面に 1 つ）、緑＝通話に出る・入るだけ、赤＝切る・出ない・削除だけ、灯りの橙＝つながっている。色だけで伝えず、言葉か形も添える。暗い時の色は、`index.css` の `:root[data-theme="dark"]` で塗り替える（影の色も、`--color-ledge-shade` などの変数。Tailwind は影の値を使う所へ書き写すので、影そのものは塗り替えられない）。
- 画面の部品は `apps/web/src/ui/` の物を使う（ボタンは `Button`、面は `Card`・`Panel`、画面の枠は `AppShell`、レールは `Rail`、下のタブは `BottomTabs`）。部屋の名前は表札（`Plate`）で出す。押す所は 48px 以上。大きさは rem で書く（「その他」の「文字サイズ」が、根の字の大きさを変える）。
- 動きは `apps/web/src/ui/motion.tsx` の部品と `index.css` の `animate-*` でそろえる。動かすのは transform と opacity だけ。くり返す動きは 1 画面に 3 つまで（息をする灯り `animate-breathe` は、その面でいちばん大事な様子の 1 つだけ。のれんの揺れ `animate-sway` は、呼ばれた時の画面）。言葉・数字・面の中身は、動きを待たずに変える。動きを減らす設定の端末では、フェードだけにする。
- スクロールの棒は、`index.css` の頭で、全部の所に同じ形を付けてある（丸いつまみだけ。溝と矢印のボタンは出さない）。部品ごとに付け直さない。`scrollbar-color`・`scrollbar-width` を Chrome に効く所へ書くと、形の指定が捨てられて OS の棒に戻るので書かない。ダイアログは、見出しの帯を動かさず、中身だけを送る（`ui/Dialog.tsx`）。Playwright は棒を隠して撮るので、見た目を確かめる時は `ignoreDefaultArgs: ["--hide-scrollbars"]` で起動する。
- 本番のイメージは 1 つ（`Dockerfile`）。環境変数 `WEB_DIST` がある時だけ、api がビルド済みの画面を配る（`platform/web-dist.ts`。開発では Vite が配る）。イメージの中身は、動かすのに要る依存だけ（`bun install --production --filter '@comu/api'`）なので、api が実行の時に使うパッケージは `dependencies` に置く（Prisma の CLI も、migration を同じイメージで流すので `dependencies`）。イメージに入れるファイルを足す時は、`Dockerfile` と `.dockerignore` を見る。
- イメージは、root でなく、ファイルを書けない設定で動く（チャートの `securityContext`）。api は、`/tmp` のほかにファイルを書かない。
- 環境変数を足す時は、`platform/env.ts` → 開発の値（`.devcontainer/compose.yaml` か `.env.example`）→ チャート（`helm/comu/values.yaml` と `templates/deployment.yaml`）→ CI の image の仕事（`ci.yml`）の順。秘密の値は、チャートの Secret の側に足す。
- 版は、リリースのタグ（`v1.2.3`）が元。イメージ・チャート・APK の版は、リリースの workflow がタグから入れる（リポジトリの中の版は、開発の時の仮の物）。APK の版の番号（versionCode）は `apps/tablet/scripts/apk.ts` が名前から作る。
- スマホ・パソコンには、PWA として入れられる（利用者が決めた）。アプリの名乗りは `apps/web/public/manifest.webmanifest`、アイコンは `public/icons/`（絵を変えたら `bun run --filter '@comu/web' icons`＝`scripts/pwa-icons.ts` で作り直す。絵は favicon・タブレットのアプリと同じ）。入れた comu の中身は、ブラウザの画面と同じ（`isTabletApp` ではない）。service worker は置かない（入れるのに要らない。画面を覚えさせると、新しい画面が届かなくなる）。入れられるのは、端末が信頼する HTTPS の所だけで、開発の入口（自己署名）では、端末に Caddy の根の証明書を入れないと入れられない。確かめるのは e2e の `pwa.spec.ts`（Chromium に「入れられるか」を尋ねる）。
- 字と書体は外から読み込まない（丸ゴシックは `@fontsource/m-plus-rounded-1c` を一緒に配る。家の LAN だけで動く）。
- 画面の振る舞いは `apps/web/e2e/*.spec.ts` で確かめる。人が見る物（役割・ラベル・文言）で書き、CSS のクラスには頼らない。e2e の `login`・`openTablet` は、ホームが出た所で終わる（タブレットは、レールの自分の部屋に「ここ」が出るまで）。部屋・人・管理・その他へは、`support.ts` の `openRoom`・`openPeople`・`openManage`・`openMore` で進む（広い画面はレール、スマホは下のタブを押す）。
- 「できた」と言う前に、試験を通し、入口の URL で実際に動かして確かめる。

## 進め方（エージェント）

- 司令塔・統合・設計は Fable 5.2 high。作業を、持ち主のファイルが重ならない単位に分けて作業役に渡し、戻ってきたものを自分で確かめてからまとめる。
- モジュールの境目（`index.ts` と `packages/shared`）は、作業を分ける前に司令塔が決める。
- commit と push は、利用者に頼まれた時だけ行う。
