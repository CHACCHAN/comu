# comu

家の中の端末（Android タブレット・ブラウザ）どうしを、音声とカメラでつなぐスマートホーム端末システム。設計・作る順番・未決のことは [docs/plan.md](docs/plan.md)。作業の前に読み、決定が変わったら直す。

## 技術

TypeScript（Bun）／Hono／React + Vite／Prisma + PostgreSQL／Redis／LiveKit／Authentik（OIDC）。タブレットは Capacitor 8 の APK（`apps/tablet`）。APK は殻で、中の WebView が、サーバーの画面（`apps/web`）を開く。整形と lint は Biome。パッケージの操作は `bun`（`npm`・`yarn`・`pnpm` は使わない）。

- Prisma は 7 系に固定している（`prisma`・`@prisma/client`・`@prisma/adapter-pg` を同じ版に）。npm の `latest` が 8 の RC を指すので、版を書かずに `bun add prisma` しない。設定ファイルは `apps/api/prisma7.config.ts`。
- Redis は Bun の内蔵クライアント（`import { RedisClient } from "bun"`）を使う。
- OIDC の相手は、開発と試験では作り物の IdP（`packages/fake-oidc`）。`bun dev` が一緒に起動し、「管理者」か「家族」を選んでログインする。本物の Authentik にする時は `.env` の `OIDC_*` を差し替える。

## 配置とコマンド

```
apps/api/src/platform/   土台（env・db・redis・http・principal・events）。どのモジュールからも使える
apps/api/src/modules/    機能のモジュール（auth・devices・rooms・sounds・calls・realtime・home・integrations）
apps/api/src/app.ts      ルートの組み立てと、送り主（principal）の決定。型 AppType を web が使う
apps/api/prisma/         schema と migration
apps/api/test/           試験の準備（setup.ts）と、モジュールの決まりの検査
apps/web/src/            画面。api は src/api.ts（Hono の RPC クライアント）から呼ぶ。ui/ は共通の部品、screens/ は画面（screens/home/ はホームに置く面）、manage/ は管理の操作、alerts/ は地震の知らせ
apps/web/e2e/            画面を通した試験（*.spec.ts）。design-preview/ は作り物のデータで見た目だけを確かめる道具
apps/tablet/             タブレットのアプリ（Capacitor）。android/ は Android のプロジェクト、shell/ は APK の中に入れる 1 枚のページ、scripts/ は APK を作る・入れる道具
packages/shared/src/     api と web で共有する Zod のスキーマと型（api の約束はここ）
packages/fake-oidc/      開発と試験のための作り物の IdP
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

- 作業は devcontainer の中で行う（`/comu`）。`postgres`・`redis`・`livekit`・`caddy` は `.devcontainer/compose.yaml` が一緒に上げる。中からはサービス名で届く（`postgres:5432`・`redis:6379`・`livekit:7880`）。
- 画面を確かめる入口は `https://<COMU_DEV_HOST_IP>:8443`（Caddy・自己署名）。IP は `.env` にある。
- 接続先は環境変数（`DATABASE_URL`・`REDIS_URL`・`LIVEKIT_URL`・`LIVEKIT_PUBLIC_URL`・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`・`PUBLIC_ORIGIN`・`OIDC_*`）から読む。コードに直接書かない。
- ホストの LAN の IP（入口の URL）は、コンテナの中からは届かない。中から入口を通す時は `caddy:8443` へ向ける。映像・音声は入口を通しては中から確かめられないので、e2e（`ws://livekit:7880`）で確かめる。
- APK を作る道具（JDK 21・Android SDK。`ANDROID_HOME=/opt/android-sdk`）は、開発コンテナに入っている（`.devcontainer/install-android.sh`）。Android の実機も仮想の端末も、コンテナの中には無い。アプリの中の画面は e2e（`apps/web/e2e/tablet-app.spec.ts`）で確かめ、WebView の外の事（許可・全画面・証明書）は実機で確かめる。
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
- 「部屋」と「人」のタブの並びは、タイル（`ui/Tile.tsx`。狭い画面でも 2 枚ずつ）で、様子（絵・名前・つながるか）だけを見せる。操作（呼び出す・音を鳴らす）は、タイルを押して開いた先に置く（`screens/RoomDialog.tsx`・`PeopleList.tsx` の `PersonDialog`。操作の前に 1 度開く。利用者が決めた）。e2e は `support.ts` の `roomTile`・`openRoom`・`callRoom`（人は `call-support.ts` の `personTile`・`openPerson`・`callPerson`）。`roomPanel` は「管理」のタブの部屋の面。
- サウンドパネル（部屋を開いて「音を鳴らす」）は、その部屋のタブレットで、効果音を鳴らす（`apps/web/src/sound-panel/`）。効果音は、初めから入っている物（`packages/shared` の `BUILT_IN_SOUND_EFFECT_IDS`。ファイルを持たず、その場で作る）と、管理者が入れた物（`sounds` の `sound_effects`。管理の「効果音を入れる」）。api（`POST /api/sounds/effects/:id/play`）は、その部屋のつながっているタブレット（鳴らした端末を除く）にだけ `{ type: "soundEffect", effect, from }` を送る（要る物は `sounds` の `ports.ts`）。タブレットは `useSoundEffectReceiver` で鳴らし、誰が鳴らしたかを少しの間だけ出す。人の画面（スマホ・パソコン）では鳴らさない。
- 通話の音: Android の Chromium（アプリの WebView も、スマホの Chrome も）は、マイクを開くと、エコーを消すために、端末を「通話」の状態（`MODE_IN_COMMUNICATION`）にする。声はスピーカーから出る（受話口にはしない）が、音量は「メディアの音量」でなく「通話の音量」になる。この状態は、画面からは止められない（止めると、エコーが消えない）ので、アプリは、通話でつながった時に、通話の音量を、端末ごとの設定 `callVolume`（管理の「端末の変更」の「通話の音量」。初めは 80%）にそろえる（`src/call-volume.ts` → APK の `CallAudioPlugin.java`）。スマホのブラウザの通話の音量は、画面からは変えられない（通話の間に音量のボタンで上げると、Android が覚える）。
- 始まっている通話には、呼ばれていない端末・人も途中から入れる（`POST /api/calls/:id/join`）。入るたびに、参加者の行を 1 つ足す（参加者の状態は、後戻りさせない。画面は、それを頼りに合図の新旧を見分ける。`apps/web/src/calls/state.ts` の `progressOf`）。同じ端末・人の行が 2 つ以上になるので、「いまの自分」は api では `mine`、画面では `selfIn` で引き、並べる時は `presentParticipants` で 1 行にまとめる。入った時は、通話の中の人に音で知らせる（黙って入ることは、できない）。LiveKit は開発・e2e・試験で 1 つを共有するので、試験は作った部屋を残さない。
- 画面のタブは「ホーム」「部屋」「人」（管理者には「管理」も）。開くと「ホーム」から始まり、読み込み直しても同じタブに戻る（`screens/use-tab.ts`）。「ホーム」は家の入口の画面（時計・天気予報・ニュース・写真・いまの様子）で、広い画面では、送らずに 1 画面に収める（`AppShell` の `fit`・`ui/use-wide.ts` の `useRoomy`・`screens/home/HomeBoard.tsx`）。面の中身は、面の広さに合わせて出し分ける（`[container-type:size]` と `@container`）。面を押すと、その面だけが、ホームいっぱいに広がり（上の帯と下の帯は、そのまま。利用者が決めた）、詳しく見られる（面の部品に `full` を渡す。`HomeBoard` の `opened`）。配置（横 12・縦 8 のます目。`packages/shared/src/home.ts`）と中身は、家じゅうで 1 つで、管理者が決める（利用者が決めた。管理の「ホームの配置を変える」＝つかんで動かす。決まりは `manage/home-layout.ts`）。ホームに置く物を足す時は、`HOME_WIDGET_KINDS`・`HOME_WIDGET_MIN`・`DEFAULT_HOME_LAYOUT` → `screens/home/widgets.tsx`（名前と印）→ `HomeBoard` の順。
- 家の外に尋ねるのは、`home` モジュールだけ（`modules/home/outside.ts`＝天気予報の Open-Meteo・ニュースの Google ニュース RSS、`quake.ts`＝地震の P2P地震情報。利用者が決めた相手）。尋ねるのは api で、画面は、家の外へは何もつながない。管理者が選ぶまでは、どこにも尋ねない（管理の「天気・ニュース」と「地震の知らせを決める」。地震は、天気やニュースとは別の画面で、絞る都道府県も別に持つ。利用者が決めた）。Google ニュースの一覧には、記事の説明の文も画像も無い（あるのは、同じ出来事の、ほかの見出し）。外の答えは覚えておき、画面がいくつ開いていても、時々しか尋ねない。試験と e2e は、家の外には尋ねない（api の試験は作り物の `fetch` と WebSocket、e2e は `e2e/home-support.ts` の `mockOutside` と、`e2e/stack/support.ts` の作り物の配信。e2e の api は `QUAKE_WS_URL` で、そこへ向く）。
- 地震の知らせは、`home` が `events.emit("home.alert", { alert })` に出し、`realtime` が画面へ `{ type: "alert", alert }` を送り、画面は `alerts/AlertProvider.tsx` が出す（緊急地震速報＝画面いっぱいの赤い面と、くり返す音。地震情報＝上の帯の下に、しばらく）。地震の知らせ（緊急地震速報・その取り消し・地震情報）は、タブレットだけの働きで、`realtime` が、端末トークンでつないだ画面にだけ送る（利用者が決めた。`hub.ts` の `only: "devices"`）。人の画面（スマホ・パソコン）に出るのは、設定の画面の「試す」だけ。P2P地震情報は「無保証・警報としての利用は非推奨」なので、スマホやテレビの代わりにならないことを、設定の画面と速報の画面に書いたままにする。速報の音は、管理者が、comu の音（`packages/shared` の `QUAKE_ALARM_SOUNDS`）か、「自分で入れた音」（`custom`。家の音の `alarm` に入れたファイル）から、聞き比べて選ぶ（ファイルは、入れただけでは鳴らない。選んで保存する。取れない時は、初めの音）。地震が来た時の画面は、設定の画面の「緊急地震速報を試す」「地震情報を試す」で、その画面だけに出せる（`useAlertPreview`。家じゅうには出さない・「試しの表示です」と書く。地震情報の帯は、ダイアログの後ろになるので、その間はダイアログを引っ込める＝`ui/Dialog.tsx` の `away`）。NHK のチャイム音などの、決まった報知音は、権利を持つ所の許しが要るので、リポジトリに入れない・まねて作らない。
- WebSocket は `realtime` モジュールだけが持つ（切符 → `/api/realtime/ws`）。メッセージの形は `packages/shared/src/realtime.ts`。Redis の pub/sub のチャネル名には DB の番号を入れる（pub/sub は DB の番号で分かれない）。
- タブレットのアプリ（APK）は殻で、中の WebView が、サーバーの画面を開く（origin は、サーバーと同じ。利用者が決めた）。画面や api を直しても、APK は作り直さない。作り直すのは、WebView の外の事（`apps/tablet/android/`・プラグイン）を変えた時だけ。つなぐ先は、アプリの設定で、タブレットから変えられる（利用者が決めた。APK を作る時に決めるのは、初めの先だけ。`COMU_TABLET_SERVER`）。覚えるのと開き直すのは Android の側（`ShellSettings.java`。画面からは `window.comuShell`）、入口は画面の「つなぐ先を変える」（`apps/web/src/app-settings.ts` だけが `comuShell` を知る）。APK の中にあるのは 1 枚のページ（`apps/tablet/shell/index.html`。つなぐ先を決める・変える画面と、サーバーに届かない時の画面。CSS も JavaScript も、そのファイルの中に書く）だけで、api は、そのページ（別の origin。`packages/shared` の `TABLET_APP_ORIGIN`）からは `GET /api/health` しか読ませない（`app.ts`）。タブレットは Cookie を使わない（端末トークンのヘッダだけ）。画面が api を呼ぶ時は、必ず `src/api.ts` の `api` を通す。
- サーバーに新しい画面を出すと、壁のタブレットは、自分で読み込み直す（通話の間は待つ）。画面の版は、ビルドの時に入口の HTML に入り（`apps/web/vite.config.ts`）、api が合図の `hello` で知らせる（`platform/web-dist.ts`・`apps/web/src/web-build.ts`）。人が使うブラウザは、読み込み直さない。古い画面が、新しい api を呼ぶ間（読み込み直すまで・人のブラウザ）があるので、api の約束（`packages/shared`）は、古い画面を壊さない形で変える。
- タブレットの振る舞いを決める値（時間・明るさ・入り切り）は、コードに定数で書き込まない。端末ごとの設定として `devices` テーブルに持ち、管理の「端末の変更」（`apps/web/src/manage/DeviceDialog.tsx`）で変えられるようにする（利用者が決めた）。足す時は、`schema.prisma`（既定の値）→ `packages/shared/src/devices.ts` → `DeviceDialog` → タブレットの側（`TabletHome` が、端末の一覧の中の自分の行から読む）の順。
- 壁のタブレットは、画面を消さない（消えると着信を受けられず、触っても点かない）。使っていない間は、アプリがディスプレイの明るさを下げ、真っ黒な画面の右上に時計だけを出す（`apps/web/src/screens/use-dim-when-idle.ts`・`DarkScreen.tsx`。利用者が決めた形。時計のほかは出さない）。時間を待つ試験は、ブラウザの時計を進める（`page.clock`）。
- 画面で「アプリの中か」を見るのは `apps/web/src/tablet-app.ts` の `isTabletApp` だけ。端末トークンの置き場所は `src/device-token.ts` だけが知る（アプリでは Capacitor の Preferences に、つなぐ先ごとに分けて置く。ブラウザでは localStorage）。アプリにしか無い働き（プラグイン）は、`src/screen-brightness.ts` のように 1 つのファイルに包み、ブラウザでは何もしないようにする。プラグインを足したら、`apps/tablet/package.json` と、e2e の作り物の橋（`e2e/tablet-app.ts`）にも足す（APK の作り直しと、タブレットへの入れ直しが要る。古い APK には、そのプラグインが無いので、画面は、無くても動くように書く）。npm に無い、このアプリの中に書いたプラグイン（`CallAudioPlugin.java`）は、`cap sync` では入らないので、`MainActivity` の `registerPlugin` で入れる。アプリの版は、アプリがブラウザの名乗り（User-Agent）に入れる（`packages/shared` の `tabletAppBuildOf`）。
- `apps/tablet/android/` は、手で直す Android のプロジェクト（`MainActivity.java`・`AndroidManifest.xml`・`res/`）。Kotlin や Java で画面は書かない。WebView の外でしかできない事だけを置く。`cap sync` が作り直すファイルと、`src/debug/`（開発の入口の証明書）は git に入れない。
- 管理者が入れるファイル（部屋の画像・家の音・効果音・ホームの写真）は、持ち主のモジュールのテーブルに置く（`rooms` の `room_images`、`sounds` の `sounds`・`sound_effects`、`home` の写真）。受ける・返す時は `platform/upload.ts` を使う（`uploadLimit`＝大きさの上限、`imageTypeOf`・`audioTypeOf`＝中身の先頭で形式を見分ける、`fileResponse`）。送り主の言う形式は信じない。SVG は受けない。上限と形式は `packages/shared`（`ROOM_IMAGE_*`・`SOUND_*`）。
- 管理の一覧（写真など）に、1 つごとの削除のボタンを並べない（送る量が増える。利用者が決めた）。写真は、小さく、すき間なく並べ、削除は「選んで削除」（押して選び、「N 枚を削除」でまとめて削除。`manage/HomePhotosDialog.tsx`）。
- 音は `apps/web/src/calls/sounds.ts` だけが鳴らす（通話の音・押した時の音 `playUiSound`・緊急地震速報の音 `playAlarm`・その試し聞き `previewAlarm`・サウンドパネルの効果音 `playSoundEffect`・その試し聞き `previewSoundEffect`）。押した時の音は、部品ごとには付けず、`ui/use-tap-sound.ts` が画面の全部を 1 度に聞く（通話の間は鳴らさない。タブレットは、端末ごとの設定 `tapSound` で切れる）。初めから入っている音は、ファイルを持たず、その場で作る。管理者が音を入れた所（`packages/shared` の `SOUND_SLOTS`。家じゅうで同じ）は、その音を鳴らし、取れない・開けない時は初めの音に戻る。音の所を足す時は、`SOUND_SLOTS` → `sounds.ts` の `BUILT_IN` → 管理の「音を変える」（`apps/web/src/manage/SoundsDialog.tsx`）の順。
- 部屋の見た目は 2 つある: 名前から選ぶ絵（`ui/RoomPicture`）と、管理者が入れた画像（`ui/RoomPhoto`）。画像は `queries.ts` の `useRoomImage`（部屋の id だけの所は `useRoomImageOf`）で取り、無ければ絵を出す。`<img src>` に api の URL を直接は書かない（アプリは、端末トークンのヘッダを付けないと取れない）。画像は、送る前に画面の側で縮める（`manage/room-image.ts`）。
- 失敗の返事は `jsonError`（`{ error: { code, message } }`）。リクエストは `validate` と `packages/shared` のスキーマで確かめる。DB の制約違反は `prismaErrorCode` で見分ける。
- 秘密（セッションの Cookie の値・端末トークン・ペアリングの秘密）は、そのままでは DB にも Redis にも置かない（SHA-256 だけ）。
- 試験は `bun test`。試験のファイルは、確かめるコードの隣に `*.test.ts` で置く。DB と Redis は compose の本物を使い、モックにしない（試験は DB `comu_test` と Redis の 1 番を使うので、開発のデータには触らない。同時に別の所でも回す時は `COMU_TEST_SLOT=1`〜`14` を付けて分ける）。モジュールだけを試す時は `test/helpers.ts` の `appAs`（知らせたことは `eventsDuring`）、全体は `src/*acceptance.test.ts`。通話は Playwright の偽カメラ・偽マイクで確かめる（コンテナの中では、Chromium に `--disable-features=WebRtcHideLocalIpsWithMdns` が要る。無いと映像・音声がつながらない）。
- 画面の言葉は、家族だけが使う物のようには書かない（「家族の写真」「家族が…」と書かず、「写真」「ほかの人が…」のように、誰が使っても通じる言い方にする。利用者が決めた）。
- 画面は、店の注文タブレットのような「キオスク」の見た目にする（明るい地・白いカード・ぷっくりした大きなボタン・タブ・動きは多め）。利用者の好みで決めた。
- 画面の色・字の大きさ・角の丸み・影は `apps/web/src/index.css` の `@theme` にある物だけを使う。色には役目がある: 青＝骨組み（タブ・選んである物・入力の枠）、黄＝その面でいちばんしてほしい事（1 つの面に 1 つ）、緑＝通話に出る・入るだけ、赤＝切る・出ない・削除だけ、灯りの橙＝つながっている。色だけで伝えず、言葉か形も添える。
- 画面の部品は `apps/web/src/ui/` の物を使う（ボタンは `Button`、面は `Card`・`Panel`、タブは `Tabs`、画面の枠は `AppShell`）。部屋の名前は表札（`Plate`）で出す。押す所は 48px 以上。大きさは rem で書く（下の帯の「文字サイズ」が、根の字の大きさを変える）。
- 動きは `apps/web/src/ui/motion.tsx` の部品と `index.css` の `animate-*` でそろえる。動かすのは transform と opacity だけ。くり返す動きは 1 画面に 3 つまで。言葉・数字・面の中身は、動きを待たずに変える。動きを減らす設定の端末では、フェードだけにする。
- スクロールの棒は、`index.css` の頭で、全部の所に同じ形を付けてある（丸いつまみだけ。溝と矢印のボタンは出さない）。部品ごとに付け直さない。`scrollbar-color`・`scrollbar-width` を Chrome に効く所へ書くと、形の指定が捨てられて OS の棒に戻るので書かない。ダイアログは、見出しの帯を動かさず、中身だけを送る（`ui/Dialog.tsx`）。Playwright は棒を隠して撮るので、見た目を確かめる時は `ignoreDefaultArgs: ["--hide-scrollbars"]` で起動する。
- 本番のイメージは 1 つ（`Dockerfile`）。環境変数 `WEB_DIST` がある時だけ、api がビルド済みの画面を配る（`platform/web-dist.ts`。開発では Vite が配る）。イメージの中身は、動かすのに要る依存だけ（`bun install --production --filter '@comu/api'`）なので、api が実行の時に使うパッケージは `dependencies` に置く（Prisma の CLI も、migration を同じイメージで流すので `dependencies`）。イメージに入れるファイルを足す時は、`Dockerfile` と `.dockerignore` を見る。
- イメージは、root でなく、ファイルを書けない設定で動く（チャートの `securityContext`）。api は、`/tmp` のほかにファイルを書かない。
- 環境変数を足す時は、`platform/env.ts` → 開発の値（`.devcontainer/compose.yaml` か `.env.example`）→ チャート（`helm/comu/values.yaml` と `templates/deployment.yaml`）→ CI の image の仕事（`ci.yml`）の順。秘密の値は、チャートの Secret の側に足す。
- 版は、リリースのタグ（`v1.2.3`）が元。イメージ・チャート・APK の版は、リリースの workflow がタグから入れる（リポジトリの中の版は、開発の時の仮の物）。APK の版の番号（versionCode）は `apps/tablet/scripts/apk.ts` が名前から作る。
- スマホ・パソコンには、PWA として入れられる（利用者が決めた）。アプリの名乗りは `apps/web/public/manifest.webmanifest`、アイコンは `public/icons/`（絵を変えたら `bun run --filter '@comu/web' icons`＝`scripts/pwa-icons.ts` で作り直す。絵は favicon・タブレットのアプリと同じ）。入れた comu の中身は、ブラウザの画面と同じ（`isTabletApp` ではない）。service worker は置かない（入れるのに要らない。画面を覚えさせると、新しい画面が届かなくなる）。入れられるのは、端末が信頼する HTTPS の所だけで、開発の入口（自己署名）では、端末に Caddy の根の証明書を入れないと入れられない。確かめるのは e2e の `pwa.spec.ts`（Chromium に「入れられるか」を尋ねる）。
- 字と書体は外から読み込まない（丸ゴシックは `@fontsource/m-plus-rounded-1c` を一緒に配る。家の LAN だけで動く）。
- 画面の振る舞いは `apps/web/e2e/*.spec.ts` で確かめる。人が見る物（役割・ラベル・文言）で書き、CSS のクラスには頼らない。e2e の `login`・`openTablet` は、開いた後に「部屋」のタブまで進める（通話や管理の試験が、そこから始まるので）。ホームから始める時は、`"home"` を渡す。
- 「できた」と言う前に、試験を通し、入口の URL で実際に動かして確かめる。

## 進め方（エージェント）

- 司令塔・統合・設計は Fable 5.2 high。作業を、持ち主のファイルが重ならない単位に分けて作業役に渡し、戻ってきたものを自分で確かめてからまとめる。
- モジュールの境目（`index.ts` と `packages/shared`）は、作業を分ける前に司令塔が決める。
- commit と push は、利用者に頼まれた時だけ行う。
