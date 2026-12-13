# web の全体（`apps/web/`）

> comu の画面。React 19 + Vite + Tailwind 4 で作った 1 枚のページ（SPA）で、ブラウザ（スマホ・パソコン）と、タブレットのアプリ（APK の中の WebView）の両方が、同じ物を開く。
> 側は、道で分かれる: `/kiosk` がキオスク（`src/kiosk/`。壁のタブレット。登録の番号も、ここ）、`/ui` がクライアント（`src/client/`。スマホ・パソコン。ログインも、ここ）。`/` は、振り分けるだけ。
> api（`apps/api`）とは、Hono の RPC クライアントと、合図の WebSocket で話す。

## 役目

受け持つ事:

- 画面の全部（ログイン・登録・ホーム・部屋・人・管理・その他・通話・カメラの映像・地震の知らせ）。
- api の呼び出し口（`src/api.ts`）と、取った物の持ち方（`src/queries.ts`。TanStack Query）。
- 道（`/kiosk`・`/ui`）で、画面の側を分ける事と、`/` を開いた送り主を、合う側へ送る事（`src/App.tsx`。幅では分けない）。
- タブレットのアプリの中だけの働きへの橋（端末トークンの保存先・アプリの設定を開く口は `src/` の直下。ディスプレイの明るさ・通話の音量は `src/kiosk/`）。
- PWA として入れるための名乗り（`public/manifest.webmanifest`）とアイコン。
- 画面を通した試験（`e2e/`。別のページ [画面を通した試験](e2e.md)）。

受け持たない事:

- データの持ち主ではない。部屋・端末・通話などは、全部 api が持つ。画面は、取って出すだけで、「一覧が変わった」は合図で知って取り直す。
- service worker は置かない（画面を覚えさせると、新しい画面が届かなくなる。PWA として入れるのには要らない）。
- APK の殻（つなぐ先を決めるページ・Android の許可）は `apps/tablet`（[タブレットのアプリ](../tablet/README.md)）。
- 本番で画面を配るのは api（環境変数 `WEB_DIST` がある時。[本番のイメージ](../operations/docker.md)）。開発では Vite が配る。

## 中身

### 直下

| ファイル・ディレクトリ | すること |
| --- | --- |
| `index.html` | 入口の HTML。`lang="ja"`。`viewport-fit=cover`（端の切り欠きまで使う）。頭の小さな `<script>` が、覚えてある画面の色を、最初に描く前に `html[data-theme]` へ当てる。`theme-color` は明（`#fff8ec`）と暗（`#1e1914`）の 2 つ。favicon・manifest・`apple-touch-icon` へのリンク。`/src/main.tsx` を読む |
| `vite.config.ts` | Vite の設定。プラグインは `react()`・`tailwindcss()`・自前の `buildStamp()`。開発のサーバーのポート・HMR・プロキシ（下の「外との約束」） |
| `package.json` | パッケージ `@comu/web`。スクリプトと依存（下の表） |
| `playwright.config.ts` | e2e の設定。`testDir` は `./e2e`、`*.spec.ts` だけ、`design-preview/` は除く。`workers: 1`（全部の試験が 1 つの DB を使う）。`webServer` で、試験の土台（`e2e/stack/support.ts`）・api・web を、開発とは別のポートに立てる。詳しくは [画面を通した試験](e2e.md) |
| `tsconfig.json` | `src`・`e2e`・`scripts`・設定ファイルを含む。`types` の `"bun"` は、e2e と道具のため（画面では使わない）。`exclude` に、写真の置き場 `e2e/design-preview/shots` がある（git に入れない所。作業の間だけの道具が混じっても、型の検査を落とさない。2026-12-13） |
| `.gitignore` | `e2e/design-preview/shots/` と `e2e/real-shots/`（写真） |
| `public/` | そのまま配るファイル（下の表） |
| `scripts/pwa-icons.ts` | PWA のアイコンを作る道具（下の「動き」） |
| `scripts/palettes.ts` | 色合い（茶のほかの物）の色を作る道具。`src/palettes.css` を書く（[部品](ui.md) の「色合い」） |
| `scripts/liquid-glass.ts` | Liquid Glass UI（ガラスの部品のライブラリ。npm では配っていない）を、決めたコミットから `src/liquid-glass/` へ写す道具（[部品](ui.md) の「見た目」） |
| `src/` | 画面のコード |
| `e2e/` | 画面を通した試験と、見た目を確かめる道具（[画面を通した試験](e2e.md)） |
| `dist/`・`test-results/`・`playwright-report/` | ビルドの出力・e2e の記録。git には入れない（リポジトリの直下の `.gitignore`） |

`package.json` のスクリプト（`apps/web` で `bun run <名前>`。リポジトリの直下からは `bun run --filter '@comu/web' <名前>`）:

| 名前 | 中身 | すること |
| --- | --- | --- |
| `dev` | `vite` | 開発のサーバー（5173）。直下の `bun dev` が、api・試験用の IdP と一緒に起こす |
| `build` | `vite build` | `dist/` にビルドする。直下の `bun run build` と同じ |
| `typecheck` | `tsc --noEmit` | 型の検査 |
| `test` | `bun test src` | `src/**/*.test.ts`（React にもブラウザにも頼らない、小さな試験） |
| `e2e` | `playwright test` | 画面を通した試験 |
| `icons` | `bun scripts/pwa-icons.ts` | PWA のアイコンを作り直す |
| `palettes` | `bun scripts/palettes.ts` | 色合いの色（`src/palettes.css`）を作り直す。茶の色（`index.css`）を変えた時と、色合いを足す・直す時 |
| `liquid-glass` | `bun scripts/liquid-glass.ts` | Liquid Glass UI を、決めたコミットから `src/liquid-glass/` へ写し直す（後ろにコミットを付けると、その版で写す）。版を上げる時だけ、手で回す |

依存のうち、知っておく物: `hono`（RPC クライアント `hono/client`）・`@tanstack/react-query`・`react-router`（道は `/`・`/kiosk`・`/ui`。下の「道（URL）」）・`motion`（動き。`ui/motion.tsx` からだけ使う決まり）・`livekit-client`（通話）・`@ui-sdk/core`・`@ui-sdk/react`（Liquid Glass UI の部品の働き＝ダイアログ・切り替え・スイッチ。β 版なので、ライブラリが作られた版 `0.1.0-beta.13` に固定してある。版を書かずに `bun add` しない。使うのは、写した `src/liquid-glass/` の中だけ）・`@fontsource/m-plus-1p`（角のあるゴシック。Apple でない端末の字。自分のサーバーから配る。丸ゴシックの `@fontsource/m-plus-rounded-1c` は、2026-12-02 に外した）・`@capacitor/core`・`@capacitor/preferences`・`@capacitor-community/screen-brightness`（アプリの中だけの働き）・`@comu/shared`（api との約束）。`@comu/api` は `devDependencies`（型 `AppType` を借りるだけで、実行の時には要らない）。

### `public/`

| ファイル | すること |
| --- | --- |
| `favicon.svg` | ブラウザのタブの絵。青い角丸の板に、黄の 3 つの点（声）。タブレットのアプリのアイコン・PWA のアイコンと同じ絵 |
| `manifest.webmanifest` | PWA の名乗り。`id` と `scope` は `/`、`start_url` は `/ui`（入れた comu は、クライアントから開く）、`name`・`short_name` は `comu`、`display` は `standalone`、`lang` は `ja`。アイコンは 192・512（`purpose: any`）と、端まで塗った 512（`maskable`） |
| `icons/comu-192.png`・`comu-512.png` | 角の丸い板（まわりは透明）。パソコン・ブラウザの一覧に出る |
| `icons/comu-maskable-512.png` | 端まで青い四角（形は、入れた先が切り抜く。点は、真ん中の安全な所に収めてある） |
| `icons/apple-touch-icon.png` | iPhone のホーム画面のアイコン（180px。端まで青） |

### `src/` の直下のファイル

| ファイル | すること |
| --- | --- |
| `main.tsx` | 入口。書体と `index.css` を読み、アプリの中なら `html` に `data-tablet-app` を付け、覚えてある文字サイズと画面の色を当て、端末トークンを読んでから `<App />` を描く |
| `App.tsx` | プロバイダの重ね方・道（`/`・`/kiosk`・`/ui`。前の道 `/pair` は `/kiosk` へ）・`/` を開いた送り主を、合う側へ送る（`Dispatch`） |
| `api.ts` | api の呼び出し口（`api`＝Hono の RPC クライアント）。`call`・`openStream`・`download`・`ApiError`・`isApiError`・`loginUrl`・`realtimeSocketUrl` |
| `queries.ts` | 取る・変えるの全部（TanStack Query のフック）と、問い合わせの鍵。`createQueryClient`。合図で取り直すための `refresh*`。一覧は下の「外との約束」 |
| `device-token.ts` | 端末トークンの置き場所。ブラウザは `localStorage`、アプリは Capacitor の保存先 |
| `tablet-app.ts` | `isTabletApp`（APK の中で動いているか）・`appBuild`（APK の版と作った時）・`appOutdated`（APK が、画面が要る版より古いか） |
| `app-settings.ts` | アプリの設定（つなぐ先を変える画面）を開く口。`canOpenAppSettings`・`openAppSettings` |
| `web-build.ts` | 画面の版。サーバーに新しい画面が出たら、タブレットが自分で読み込み直す（`noteServedBuild`・`useReloadOnNewBuild`・`newerBuild`）。`useReloadOnNewBuild` を置くのは `kiosk/KioskApp.tsx` だけ |
| `web-build.test.ts` | `newerBuild` と、`@comu/shared` の `tabletAppBuildOf`（User-Agent から APK の版を読む）の試験 |
| `status-words.ts` | `STATUS_WORDS`。いまの様子の 1 言（「呼べる」「つながらない」「分からない」「ここ」「この端末」「端末なし」「映せる」「映せない」「アプリが古い」「点いている」「消えている」「入っている」「切れている」「使えない」と、車の「ある」「ない」）と、`SWITCH_WORDS`（照明・スイッチの呼び方と、ボタンの言葉「点ける」「消す」「入れる」「切る」と、待つ間の言葉） |
| `messages.ts` | api の失敗の `code` を、画面の言葉に直す（`errorMessage`・`messageForCode`・型 `MessageContext`）。車の働きの言葉も、ここ（`vision_unavailable`・`car_camera_not_chosen`・`car_camera_not_found`・`car_camera_unavailable`・`car_reference_limit`・`car_reference_not_found`。言葉は [管理の操作](manage.md) の「車を見るカメラ」） |
| `messages.test.ts` | 所によって言い方を変える言葉（LLM の失敗を、絵の言葉と、配置の案の言葉に使い分ける）の試験 |
| `time.ts` | 時の言葉（`lastSeenText`・`offlineSinceText`・`agoText`・`remainingText`・`WEEKDAYS`） |
| `use-now.ts` | `useNow(intervalMs)`。いまの時刻を、決めた間隔で描き直す |
| `index.css` | 見た目の値（`@theme`。色・字・角丸・間隔・動き）・暗い時の色・スクロールの棒・色合いの絵の質感・動きを減らす設定。`calls/call.css`・`palettes.css`・`glass.css` を読み込む。詳しくは [部品](ui.md) |
| `palettes.css` | 色合い（茶のほかの 23）の色と、色合いの絵のグラデーションと質感の変数。`html[data-palette]` の下で、骨組みと地の色だけを塗り替える。手で書かない（`scripts/palettes.ts` が作る） |
| `glass.css` | Liquid Glass の形の、地と、側ごとの大きさ（両方の側）。地は、いまの色合いの、ゆるいグラデーション（`html`）。クライアントは、広い画面で、字と押す所を 1 段小さくする（`data-side="client"`）。前の `web.css`（「ふつうの Web」の見た目。2026-12-02 に `client.css` から名前を替えた物）は、2026-12-13 に、Liquid Glass へ移して消した（[部品](ui.md) の「見た目」） |
| `side.ts` | 型 `Side`（`kiosk`・`client`）と `useSideMark(side)`。`html[data-side]` を、出ている側に付け直す（`KioskSide`・`ClientSide` が呼ぶ） |
| `vite-env.d.ts` | Vite の型（`vite/client`） |

### `src/` の下のディレクトリ（どこに何があるか）

| ディレクトリ | 持つ物 | ページ |
| --- | --- | --- |
| `src/entry/` | 送り主が、まだ分からない時の画面（`Status.tsx` の `Starting`＝確かめている間・`Unreachable`＝api に届かない）。`App.tsx` と、両方の側が使う | [入口](entry.md) |
| `src/kiosk/` | キオスク（壁のタブレット。道は `/kiosk`）の側。入口（`KioskSide`）・タブレットの登録（`Pair`）・組み立て（`KioskApp`）・行き先（左のレール `KioskNav`・`place.ts`）・「いまの様子」（`NowPanel`・`NowPill`）・「その他」（`MoreDialog`）・暗い画面（`DarkScreen`・`use-dim-when-idle.ts`・`screen-brightness.ts`）・通話の音量（`call-volume.ts`）・効果音を受ける（`use-sound-effect-receiver.ts`） | [キオスク](kiosk.md) |
| `src/client/` | クライアント（スマホ・パソコン。道は `/ui`）の側。入口（`ClientSide`）・ログインの画面（`Login`）・組み立て（`ClientApp`）・行き先（`ClientNav`＝スマホでは下のタブバー、広い画面では上の帯・`place.ts`）・ホーム（すぐ呼べる一覧 `ClientHome`）・部屋の一覧（`ClientRooms`。行は `rows.tsx` の `RoomRow`）・「設定」（`Settings`）・管理の面（`Manage`・`manage-parts.tsx`）。部屋の面・カメラの面・人は、`screens/` の物を置く | [クライアント](client.md) |
| `src/client/manage/` | 管理のダイアログ（部屋・端末・カメラ・照明とスイッチ・車を見るカメラ・ホームの配置・天気とニュース・写真・地震の知らせ・家の音・効果音） | [管理の操作](manage.md) |
| `src/kiosk/home/` | キオスクのホームに置く面（時計・天気予報・ニュース・写真）と、並べる盤（`HomeBoard`）・天気の言い方（`weather.ts`）。2026-12-02 に `screens/home/` から移した | [キオスク](kiosk.md) |
| `src/screens/` | 両方の側が使う物だけ。人の面（`PeopleFace`）・タブレット・カメラ・照明・人の行（`rows.tsx`）・人の一覧（`PeopleList`）・続いている通話（`OngoingCalls`）・出られなかった呼び出し（`MissedCalls`）・車の様子（`car.ts` と、その 1 行 `CarLine`）・一覧を待つ（`Lists`） | [両方が使う面](screens.md) |
| `src/screens/home/` | ホームに置ける物の名前と印（`widgets.tsx` の `WIDGETS`。キオスクのホームと、管理の「キオスクのホーム」の「配置を変える」が使う） | [両方が使う面](screens.md) |
| `src/screens/room/` | 部屋の面（`RoomFace`）・カメラの面（`CameraFace`）と、その働き: 部屋とタブレットの様子の決め方（`status.ts`・`tablet-state.ts`・`room-status.tsx`・`room-plan.ts`）・部屋の様子の 1 行（`RoomStatusLine`）・カメラの面の働き（`useCameraFace`）・音のダイアログ（`SoundDialog`） | [両方が使う面](screens.md) |
| `src/ui/` | 共通の部品（型）。ボタン・面・一覧の行・ダイアログ・入力・行き先（キオスクのレール・クライアントの帯）・面を組む部品（`WebPage.tsx`）・キオスクのホームの盤（`HomeTile.tsx`）・絵・動き・文字サイズ・画面の色・色合い。ガラスの部品（`liquid-glass/`）を包むのは、ここだけ | [部品](ui.md) |
| `src/liquid-glass/` | 写したライブラリ（Liquid Glass UI。MIT。`LICENSE` と、写した元のコミット `VERSION` も入る）。ガラスの部品（ボタン・カード・ダイアログ・タブ・レンズ・スイッチ）と、描く仕組み（WebGL2）。**手で直さない**（`scripts/liquid-glass.ts` が写す。頭に `// @ts-nocheck` が付く。Biome は見ない）。import してよいのは `ui/` だけ | [部品](ui.md) の「見た目」 |
| `src/calls/` | 通話の状態（`controller.ts`・`state.ts`）・映像と音声（`media.ts`）・通話の画面（`CallLayer.tsx`）・「放送・まとめて呼ぶ」（`StartCallDialog.tsx`）・続いている通話の言い方（`ongoing.ts`）・呼べるか（`reach.ts`）・音（`sounds.ts`） | [通話](calls.md) |
| `src/cameras/` | カメラの映像（`CameraView.tsx`・`webrtc.ts`）と、首振りの十字（`PanTiltPad.tsx`） | [カメラの映像](cameras.md) |
| `src/alerts/` | 緊急地震速報・地震情報の出し方（`AlertProvider.tsx`・`words.ts`） | [地震の知らせ](alerts.md) |
| `src/realtime/` | 合図の WebSocket（`client.ts`・`RealtimeProvider.tsx`）と、つながらない時の知らせ（`ConnectionNotice.tsx`） | [合図の受け取り](realtime.md) |
| `src/sound-panel/` | 効果音を鳴らす並び（`SoundPanel.tsx`）。鳴らされた音を受ける側は、`src/kiosk/` | [サウンドパネル](sound-panel.md) |

どこが、どこを使うか（import の向き。2026-12-01 に、側ごとに分けた）:

```mermaid
flowchart TD
  app["App.tsx<br/>道で、側を分ける"]
  app -- "/kiosk" --> kiosk["kiosk/<br/>壁のタブレット（登録・レール・ホームの掲示板）"]
  app -- "/ui" --> client["client/<br/>スマホ・パソコン（ログインと管理も、ここ）"]
  app -- "/（確かめている間・届かない時）" --> entry["entry/<br/>Starting・Unreachable"]
  kiosk --> entry
  client --> entry
  kiosk --> screens["screens/<br/>両方が使う物（部屋・カメラ・人の面・行・様子の決め方・続いている通話）"]
  client --> screens
  entry --> ui["ui/<br/>共通の部品"]
  screens --> ui
  kiosk --> ui
  client --> ui
```

`kiosk/` と `client/` は、たがいを import しない。`entry/` は、どちらの側も import しない（両方の側と `App.tsx` が、`entry/Status.tsx` を使う）。`screens/` は、側を import しない。通話（`calls/`）・カメラの映像（`cameras/`）・合図（`realtime/`）・地震の知らせ（`alerts/`）・サウンドパネル（`sound-panel/`）・`src/` の直下の物は、どの側の物でもない（側と `screens/` が使う）。 `liquid-glass/`（写したライブラリ）を import するのは、`ui/` だけ（いまある例外は、`calls/call-parts.tsx` と `sound-panel/SoundPanel.tsx` の 2 つ。[部品](ui.md) の「まだの事」）。

## 外との約束

### 道（URL）

| 道 | 出る物 |
| --- | --- |
| `/` | `Dispatch`。振り分けるだけ（画面は持たない）。タブレット（アプリの中・端末トークンで来た送り主）は `/kiosk` へ、ほかは `/ui` へ移る。問い合わせ（`?login=failed` など）と `#…` は、持って行く |
| `/kiosk` | キオスク（`kiosk/KioskSide.tsx`）。登録していなければ登録の番号（`Pair`）、登録してあればキオスクの画面（`KioskApp`） |
| `/ui` | クライアント（`client/ClientSide.tsx`）。ログインしていなければログインの画面（`Login`）、ログインした人ならクライアントの画面（`ClientApp`）。タブレット（アプリの中・端末トークンで来た送り主）が開いた時は、`/kiosk` へ移る |
| `/ui?login=failed` | ログインに失敗して戻ってきた印。`Login` が「ログインできませんでした。もう一度試してください。」を出す（api は `/?login=failed` へ戻し、`Dispatch` が、印を持ったまま `/ui` へ送る） |
| `/pair` | 前の道。`/kiosk` へ移る |
| ほか | `/` へ移る（`<Navigate to="/" replace />`） |

道が決めるのは、「どの画面を出すか」だけ。何をしてよいかは、api が送り主（セッションの Cookie か、端末トークン）で決める（下の「側を、道で分ける訳」）。

行き先（ホーム・部屋・人・管理）は、URL には出ない。`sessionStorage` に覚える（[両方が使う面](screens.md) の「行き先」）。

### api の呼び出し口（`src/api.ts`）

- `api`: `hc<AppType>("/", { headers: authHeaders }).api`。パスと返事の型は、api の `AppType`（`apps/api/src/app.ts`）から来る。api は、いつも画面と同じ origin にある。
- 登録済みのタブレットは、全部の呼び出しに `Authorization: Bearer <端末トークン>` を付ける（`getDeviceToken()` が null でない時）。利用者は、Cookie（セッション）で通る。
- `call(request, schema?)`: 呼んで、返事を `@comu/shared` のスキーマで確かめて返す。失敗は `ApiError`（`code`・`status`）にそろえる。届かなかった時は `code: "network"`・`status: 0`。api が返した失敗は、本文の `error.code`（読めなければ `"unknown"`）。本文の無い返事（204）は、スキーマを渡さずに呼ぶ。
- `openStream(request)`: 終わりの無い流れ（カメラの映像のつなぎ）を取る。止める時は、呼ぶ時に渡した `signal` を abort する。
- `download(request)`: ファイルの中身（画像・音）を `Blob` で取る。
- `isApiError(error, code?)`: 画面は、これで `code` を見て出し分ける。
- `loginUrl(returnTo)`: `/api/auth/login?returnTo=…`。fetch ではなく、ブラウザがこの URL へ移る。
- `realtimeSocketUrl(ticket)`: `ws(s)://<origin>/api/realtime/ws?ticket=…`。ブラウザの WebSocket はヘッダを付けられないので、切符を URL に付ける。

### 取る・変える（`src/queries.ts`）

`createQueryClient()` の決まり:

- `staleTime` は 10 秒。やり直すのは、届かなかった時（`network`）だけで、2 回まで。api が断った時（4xx）は、繰り返しても同じなので、やり直さない。
- どの呼び出しでも、`unauthenticated` が返ったら、鍵 `["me"]` を取り直す（ログインが切れた・端末が削除された事に、どこで気づいても、ログインの画面か、登録の番号へ戻る）。
- 部屋の画像（鍵の頭が `room-image`）と写真（`home-photo`）は、`blob:` の URL にして持つ。問い合わせが捨てられる時に `URL.revokeObjectURL` で手放す。

取る物（`useQuery`）。「60 秒」は `LIST_REFRESH_MS`（壁のタブレットは開きっぱなしなので、合図を逃しても、ときどき取り直す）:

| フック | 鍵 | 道 | 覚える事 |
| --- | --- | --- | --- |
| `useMe()` | `["me"]` | `GET /api/me` | 返すのは `Principal \| null`。失敗している間だけ 5 秒ごとにやり直す（サーバーが戻ったら、ひとりでに立ち直る）。トークンを持っているのに `null` が返ったら、そのトークンを捨てる（管理者に削除されている） |
| `useRooms()` | `["rooms"]` | `GET /api/rooms` | 60 秒ごと |
| `useDevices()` | `["devices"]` | `GET /api/devices` | 60 秒ごと |
| `useCameras()` | `["cameras"]` | `GET /api/cameras` | 60 秒ごと。`retry: false`（古い api には無いので、画面は `?? []`） |
| `useCameraSources(enabled)` | `["cameras", "sources"]` | `GET /api/cameras/sources` | 管理者だけ。10 秒ごと。鍵の頭が `cameras` と同じなので、`cameras` を取り直すと、これも取り直す |
| `useSwitches()` | `["switches"]` | `GET /api/switches` | 部屋に置いた照明・スイッチと、いまの様子。60 秒ごと。`retry: false` |
| `useSwitchSources(enabled)` | `["switches", "sources"]` | `GET /api/switches/sources` | 管理者だけ。10 秒ごと。鍵の頭が `switches` と同じなので、`switches` を取り直すと、これも取り直す |
| `useCar(enabled)` | `["car"]` | `GET /api/car` | 車が家にあるか（`enabled`・`watching`・`state`・`since`・`checkedAt`）。見られる人と端末の全部。60 秒ごと。`retry: false`。`enabled` が偽なら、画面は、車の事を出さない |
| `useCarWatch(enabled)` | `["car", "watch"]` | `GET /api/car/watch` | 管理者だけ。見るカメラ・範囲・見本・最後に確かめた結果。`retry: false`。鍵の頭が `car` と同じなので、`car` を取り直すと、これも取り直す |
| `usePeople()` | `["people"]` | `GET /api/users` | 60 秒ごと |
| `useOngoingCalls()` | `["ongoing-calls"]` | `GET /api/calls/ongoing` | 60 秒ごと。`retry: false` |
| `useMissedCalls(enabled)` | `["missed-calls"]` | `GET /api/calls/missed` | 60 秒ごと。`retry: false` |
| `useRoomImage(room)` | `["room-image", id, version]` | `GET /api/rooms/:id/image?v=` | `blob:` の URL を返す。`imageVersion` が null の部屋では取らない。版が同じなら中身も同じ（`staleTime` は無限）。入れ替えた時は、新しい物が読めるまで、前の画像を出しておく |
| `useRoomImageOf(roomId)` | 同じ | 同じ | 部屋の id だけが分かっている所（通話の相手）で使う |
| `useLlmAvailable(enabled)` | `["llm"]` | `GET /api/llm` | 管理者だけ。LLM が使えるか（真偽。分からない間・古い api では `undefined`＝出さない）。`staleTime` 5 分・`retry: false` |
| `useHome(enabled)` | `["home"]` | `GET /api/home` | 配置・設定・写真の一覧。60 秒ごと |
| `useWeather(enabled)` | `["home-weather"]` | `GET /api/home/weather` | 5 分ごと。`staleTime` 60 秒。`retry: false`。管理者が出どころを選んでいる時だけ `enabled` |
| `useWeatherSources(enabled)` | `["home-weather-sources"]` | `GET /api/home/weather/sources`（管理者だけ） | 10 秒ごと。`retry: false`。「天気・ニュース」を開いている間だけ使う |
| `useNewsSources(enabled)` | `["home-news-sources"]` | `GET /api/home/news/sources`（管理者だけ） | 10 秒ごと。`retry: false`。「天気・ニュース」を開いている間だけ使う |
| `useNews(enabled)` | `["home-news"]` | `GET /api/home/news` | 天気と同じ（フィードを選んでいる時だけ） |
| `useQuakeSource(enabled)` | `["home-quake"]` | `GET /api/home/quake` | 端末（タブレット）だけ。P2P地震情報の WebSocket の URL（受けない設定の間は null）。60 秒ごと。[地震の知らせ](alerts.md) |
| `useHomePhoto(photoId)` | `["home-photo", id]` | `GET /api/home/photos/:id` | `blob:` の URL。写真は入れ替わらない（`staleTime` は無限） |
| `useSounds(enabled)` | `["sounds"]` | `GET /api/sounds` | 管理者が音を入れた所の一覧。60 秒ごと |
| `useSoundEffects(enabled)` | `["sound-effects"]` | `GET /api/sounds/effects` | 60 秒ごと |
| `usePairing(enabled)` | `["pairing"]` | `POST /api/pairing` | 登録の番号をもらう。`gcTime: 0`（画面を開くたびに新しい番号）。返事に `receivedAt`（この端末の時計）を足す |
| `useClaimPairing(pairingSecret)` | `["pairing", "claim", secret]` | `POST /api/pairing/claim` | 2 秒ごとに尋ねる（裏にある時も）。`approved` を受けたら、その場で `setDeviceToken` して `["me"]` を取り直す。`pairing_not_found`（404）で止まる |

変える物（`useMutation`）:

| フック | 道 | 終わった後 |
| --- | --- | --- |
| `useLogout()` | `POST /api/auth/logout` | `["me"]` を `null` にし、部屋・端末・人・通話・不在着信・ホーム・天気（と、その出どころの一覧）・ニュース（と、フィードの一覧）の問い合わせを捨てる |
| `useSaveRoom()` | `POST /api/rooms`（`id` なし）・`PATCH /api/rooms/:id`（`id` あり） | `rooms` を取り直す |
| `useSaveRoomImage()` | `PUT /api/rooms/:id/image`（本文は画像そのもの）・`DELETE …/image`（`image` が null） | 送ったばかりの画像を、鍵 `room-image` に入れておく（取り直さない）。`rooms` を取り直す |
| `useDeleteRoom()` | `DELETE /api/rooms/:id` | `rooms`・`devices` |
| `useUpdateDevice()` | `PATCH /api/devices/:id` | `devices`・`rooms` |
| `useDeleteDevice()` | `DELETE /api/devices/:id` | `devices` |
| `useApprovePairing()` | `POST /api/pairing/approve` | `devices`・`rooms` |
| `useAddCamera()` | `POST /api/cameras` | `cameras` |
| `useUpdateCamera()` | `PATCH /api/cameras/:id` | `cameras` |
| `useDeleteCamera()` | `DELETE /api/cameras/:id` | `cameras` |
| `usePanTiltCamera()` | `POST /api/cameras/:id/pan-tilt`（`{ direction }`） | 何も取り直さない |
| `useAddSwitch()` | `POST /api/switches` | `switches` |
| `useUpdateSwitch()` | `PATCH /api/switches/:id` | `switches` |
| `useDeleteSwitch()` | `DELETE /api/switches/:id` | `switches` |
| `useTurnSwitch()` | `POST /api/switches/:id/state`（`{ on }`） | 先回りして様子を変えない（押したボタンが、返事まで待つ形になる）。返事の照明・スイッチを、手元の一覧に入れ、`switches` だけを取り直す（`exact`。HA の一覧は取らない） |
| `useUpdateCarWatch()` | `PUT /api/car/watch`（`{ cameraId, region }`） | `car`（`["car", …]` の全部）。変えると、api が見本を全部消す |
| `useAddCarReference()` | `POST /api/car/references`（`{ label }`＝`home`｜`away`） | `car`。いまのカメラの絵を、見本として覚える（少しかかる） |
| `useDeleteCarReference()` | `DELETE /api/car/references/:id` | `car` |
| `useCheckCar()` | `POST /api/car/check` | `car`。その 1 枚の答えと、見本との近さ（`homeScore`・`awayScore`）を返す |
| `useRoomPictures(fit)` | `POST /api/llm/room-pictures` | 何も取り直さない（何も保存しない）。部屋の絵の候補。長い時は 1 分ほど |
| `useHomeLayoutProposals()` | `POST /api/llm/home-layouts` | 何も取り直さない。ホームの配置の案（1〜3 つ） |
| `useDismissMissedCalls()` | `POST /api/calls/missed/dismiss`（`{ until }`） | 待たずに、`until` までの物を手元から消す（届かなければ、取り直した時に戻る）。`missed-calls` を取り直す |
| `useSaveHomeLayout()` | `PUT /api/home/layout` | 返事の `home` を鍵 `home` に入れる |
| `useUpdateHomeSettings()` | `PATCH /api/home/settings` | 返事を入れ、`refreshHome`（天気とニュースも取り直す） |
| `useAddHomePhoto()` | `POST /api/home/photos`（本文は写真そのもの） | 返事を入れる |
| `useDeleteHomePhoto()` | `DELETE /api/home/photos/:id` | `home` |
| `useSaveSound()` | `PUT /api/sounds/:slot`（本文は音そのもの）・`DELETE /api/sounds/:slot`（`file` が null） | `sounds` |
| `useAddSoundEffect()` | `POST /api/sounds/effects?name=`（本文は音そのもの） | `sound-effects` |
| `useDeleteSoundEffect()` | `DELETE /api/sounds/effects/:id` | `sound-effects` |
| `usePlaySoundEffect()` | `POST /api/sounds/effects/:id/play`（`{ roomId }` か `{ deviceId }`） | 鳴らしたタブレットの数（`played`）を返す |

フックでない物:

| 関数 | すること | 使う所 |
| --- | --- | --- |
| `openCameraWebRtc(id, offer, signal)` | `POST /api/cameras/:id/webrtc`。answer と候補の流れ（NDJSON）を返す | `cameras/CameraView.tsx` |
| `carSnapshotUrl(cameraId, stamp)` | `/api/car/snapshot?cameraId=…&t=…` の道を作る（`stamp` を変えると、撮り直す） | `client/manage/CarDialog.tsx`（`RegionPicker` の絵） |
| `carReferencePictureUrl(referenceId)` | `/api/car/references/:id/picture` の道を作る | `client/manage/CarDialog.tsx`（見本の小さな絵） |
| `relayQuake(message)` | `POST /api/home/quake`。タブレットが P2P地震情報から受けた物を、api に渡す | `alerts/` |
| `fetchSoundFile(sound)` | `GET /api/sounds/:slot/file?v=` | `calls/CallProvider.tsx` |
| `fetchSoundEffectFile(effect)` | `GET /api/sounds/effects/:id/file?v=` | `kiosk/use-sound-effect-receiver.ts`・`client/manage/SoundEffectsDialog.tsx` |
| `fetchRealtimeTicket()` | `POST /api/realtime/ticket`。送り主がいなければ（`unauthenticated`）null | `realtime/RealtimeProvider.tsx` |
| `recheckMe(client)` | `["me"]` を取り直す | `realtime/`（送り主がいなくなった時） |
| `refreshLists(client, kind)` | `rooms`・`devices`（タブレットは `me` も。自分の名前と部屋が変わっているかもしれない） | `realtime/`（合図 `changed` の `rooms`・`devices`、つながり直した時） |
| `refreshPeople`・`refreshOngoingCalls`（不在着信も）・`refreshCameras`・`refreshSwitches`・`refreshDevices`・`refreshSounds`（効果音も）・`refreshHome`（天気・ニュースも） | それぞれの鍵を取り直す。車（`["car"]`）は、`refresh*` を持たず、`RealtimeProvider` が、直に取り直す | `realtime/` |

通話をかける・出る・切る呼び出しは、ここではなく `src/calls/api.ts`（[通話](calls.md)）。

### ブラウザに覚える物

| 置き場所 | 鍵 | 中身 | 書く所 |
| --- | --- | --- | --- |
| `localStorage` | `comu.deviceToken` | 端末トークン（ブラウザで登録したタブレット） | `device-token.ts` |
| Capacitor の保存先（`Preferences`） | `comu.deviceToken@<origin>` | 端末トークン（アプリ）。つなぐ先ごとに分ける | `device-token.ts` |
| `localStorage` | `comu.textSize` | `large` か、無し（標準） | `ui/TextSize.tsx` |
| `localStorage` | `comu.theme` | `light`・`dark` か、無し（自動） | `ui/Theme.tsx`（`index.html` の頭の script も読む） |
| `sessionStorage` | `comu.place` | 選んである行き先（JSON。型は、側ごとに別） | `kiosk/place.ts`・`client/place.ts` |
| `sessionStorage` | `comu.reloadedForBuild` | 読み込み直した版（同じ版のために 2 度は読み込み直さない） | `web-build.ts` |
| `localStorage`・`BroadcastChannel` | `comu.calls.mine`・`comu.calls` | 通話を持っているタブ（[通話](calls.md)） | `calls/tabs.ts` |

`html` に付ける印: `data-theme`（`light`・`dark`。いつも付く）・`data-palette`（色合い。`navy`・`indigo-hour` など、`ui/palette-list.ts` の名前。茶の時は付けない）・`data-side`（`kiosk`・`client`。どの道でも付く。`index.html` の頭の script が道から決め、`KioskSide`・`ClientSide` が `side.ts` の `useSideMark` で付け直す。側ごとの大きさ＝`src/glass.css` と、部品の `kiosk:`・`client:` の class が効く）・`data-text-size="large"`（文字サイズ「大」の時だけ）・`data-tablet-app`（アプリの中だけ。スクロールの棒を出さない）。

### Vite の設定（`vite.config.ts`）が読む環境変数

| 変数 | 既定 | すること |
| --- | --- | --- |
| `COMU_WEB_PORT` | `5173` | 開発のサーバーのポート（`strictPort`。ふさがっていれば、止まる） |
| `COMU_WEB_HMR_CLIENT_PORT` | `8443` | HMR の WebSocket を、ブラウザがつなぐポート。開発の入口は Caddy（`https://<COMU_DEV_HOST_IP>:8443`）なので、そこを通す |
| `COMU_WEB_API_TARGET` | `http://localhost:3000` | `/api` のプロキシの先（`ws: true`。合図の WebSocket `/api/realtime/ws` も通す） |
| `COMU_WEB_OIDC_TARGET` | `http://localhost:3001` | `/dev-oidc` のプロキシの先（試験用の IdP） |

e2e は、これらを `e2e/stack/env.ts` の `webEnv` で渡す（web 5273・api 3100・IdP 3101）。開発と重ならないので、同時に動かせる。

### アプリ（APK）との約束

- `Capacitor.isNativePlatform()` が true なら、アプリの中（`isTabletApp`）。
- アプリは、User-Agent に `ComuTablet/<版> (<作った時>)` を足す。`@comu/shared` の `tabletAppBuildOf` が読み、`appBuild`（「0.1.0・11/26 23:59」の形）になる。版が `TABLET_APP_MIN_VERSION` より古ければ `appOutdated`（キオスクの「その他」に「アプリが古くなっています。新しいアプリを入れてください」。管理の端末の行と「端末の変更」にも、api が覚えた版から出る）。
- `window.comuShell.openSettings()`: Android の側が WebView に入れる口。あれば「つなぐ先を変える」が出る（`ui/AppBuild.tsx`）。持ち主（`comuShell`）から呼ばないと動かない。
- プラグイン `CallAudio`（`setVolume({ percent })`。呼ぶのは `kiosk/call-volume.ts`）・`ScreenBrightness`（`setBrightness({ brightness })`。`kiosk/screen-brightness.ts`）・`Preferences`（`device-token.ts`）。
- Android の側は [タブレットのアプリ](../tablet/README.md)。

### ビルドの印

`buildStamp()` が、ビルドの時だけ（`apply: "build"`）、入口の HTML に `<meta name="comu-build" content="…">` を入れる（中身は、ビルドした時刻を 36 進にした物）。api（`platform/web-dist.ts`）が、配っている画面からこれを読み、合図の `hello` の `webBuild` で知らせる。開発（Vite が配る画面）には無い。

## 動き

### 起動の流れ

```mermaid
flowchart TD
  html["index.html<br/>頭の script: comu.theme を読み、html[data-theme] を当てる"] --> main["src/main.tsx"]
  main --> mark["アプリの中なら html[data-tablet-app]"]
  mark --> apply["applyStoredTextSize()・applyStoredTheme()"]
  apply --> token["loadDeviceToken()<br/>アプリ: Preferences から読む／ブラウザ: 何もしない"]
  token --> app["&lt;App /&gt; を描く"]
  app --> path{"開いた道"}
  path -- "/" --> dispatch{"Dispatch<br/>アプリの中か、送り主が端末？"}
  dispatch -- "はい" --> kiosk
  dispatch -- "いいえ" --> ui
  path -- "/kiosk" --> kiosk{"KioskSide<br/>送り主は端末？"}
  path -- "/ui" --> ui{"ClientSide<br/>送り主は？"}
  kiosk -- "はい" --> device["キオスクの画面<br/>kiosk/KioskApp"]
  kiosk -- "いいえ" --> pair["登録の番号<br/>kiosk/Pair"]
  ui -- "利用者" --> user["クライアントの画面<br/>client/ClientApp"]
  ui -- "誰でもない" --> login["ログインの画面<br/>client/Login"]
  ui -- "端末・アプリの中" --> kiosk
  pair -. "登録された（端末トークンを保存）" .-> device
  login -. "/api/auth/login から戻る（/ui）" .-> ui
```

どの道でも、送り主（`useMe()`＝`GET /api/me`）が、まだ 1 度も分かっていない間は、`Starting`（少し遅れて、待つ印）か、届かなければ `Unreachable`（「いまは使えません」。5 秒ごとに、自動で試す）が出る。アプリの中の `/` だけは、送り主を待たずに `/kiosk` へ移る（行き先が決まっているため）。

```mermaid
flowchart LR
  me{"useMe()<br/>GET /api/me"} -- "待っている" --> starting["Starting"]
  me -- "届かない（1 度も分かっていない）" --> unreachable["Unreachable"]
  unreachable -. "つながった" .-> me
```

順に:

1. `index.html` の頭の script が、`localStorage` の `comu.theme` を読み、`html[data-theme]` を `light` か `dark` にする。最初に描く前に当てるので、明るい地が一瞬見える事が無い（`ui/Theme.tsx` と同じ決まり）。
2. `main.tsx` が、角のあるゴシック（M PLUS 1p。400・500・700。両方の側）と `index.css` を読む。アプリの中なら `data-tablet-app` を付ける。
3. `applyStoredTextSize()` と `applyStoredTheme()` を、最初の描画の前に呼ぶ。`applyStoredTheme()` は、「自動」の間、端末の明暗の設定が変わるのも追いかける。
4. `loadDeviceToken()` を待ってから描く。アプリの保存先は読むのに待ちが要る。読む前に描くと、登録していない端末に見える。
5. `App` が、プロバイダを重ねて、道を出す。

### プロバイダの重ね方（`App.tsx`）

外から内へ:

```
QueryClientProvider     取る・変える（queries.ts）
└ MotionRoot            動きを減らす設定を見る（ui/motion.tsx）
  └ RealtimeProvider    合図の WebSocket・在席（realtime/）
    └ ToastProvider     短い知らせ（ui/Toast.tsx）
      └ CallProvider    通話の状態と、通話の画面（calls/）
        └ AlertProvider 地震の知らせ（alerts/）
          └ BrowserRouter  道（/・/kiosk・/ui）
```

順には訳がある。`RealtimeProvider` は `useMe` を使うので `QueryClientProvider` の内。`CallProvider` と `AlertProvider` は、合図（`useRealtimeEvents`）を受けるので `RealtimeProvider` の内。通話の画面と地震の知らせは、道の外にあるので、どの画面の上にも出る。

### 最初の画面の出し分け（`App.tsx`・`KioskSide`・`ClientSide`）

画面の側は、道で分ける。幅では分けない（2026-12-01 に、利用者が決めた）。

| 道 | 決める所 | 送り主が端末 | 送り主が利用者 | 誰でもない |
| --- | --- | --- | --- | --- |
| `/` | `App.tsx` の `Dispatch` | `/kiosk` へ | `/ui` へ | `/ui` へ（アプリの中は `/kiosk` へ） |
| `/kiosk` | `kiosk/KioskSide.tsx` | `KioskApp`（[キオスク](kiosk.md)） | `Pair`（登録の番号） | `Pair` |
| `/ui` | `client/ClientSide.tsx` | `/kiosk` へ | `ClientApp`（[クライアント](client.md)） | `Login`（アプリの中は `/kiosk` へ） |

- `me.data === undefined`（まだ 1 度も分かっていない）: 待っていれば `Starting`、失敗していれば `Unreachable`（`entry/Status.tsx`。[入口](entry.md)）。3 つの所（`Dispatch`・`KioskSide`・`ClientSide`）が、同じ形で出す。
- 1 度分かった送り主は、確かめ直しに失敗しても、そのまま使う（一時的に届かなくても、画面を戻さない）。合図も切れていれば、その知らせ（`ConnectionNotice`）が出る。
- アプリの中（`isTabletApp`）は、部屋に置く端末にしかならない。人のログインは出さず、`/` でも `/ui` でも、`/kiosk` へ移る。`Dispatch` は、アプリの中では、送り主を確かめるのを待たない。
- `/kiosk` には、人のログインを出さない。ログインしている人が開いても、登録の番号が出る（その端末をタブレットにする所だから）。
- 同じ端末トークンなら、スマホの幅でもキオスク。ログインした人なら、壁のタブレットの幅でもクライアント。
- `KioskSide` は、登録の画面を出したら、登録できた後も、喜びの画面が終わる（`Pair` の `onPaired`）まで、`Pair` を出し続ける（[キオスク](kiosk.md) の「タブレットの登録」）。

### 側を、道で分ける訳

2026-12-01 に、利用者が決めた（「`/kiosk` と `/ui` で分け、`/` は振り分けだけ」）。

- **アプリからしか出せない印は、無い。** `isTabletApp`（`Capacitor.isNativePlatform()`）は、画面の側だけで分かる事。User-Agent の `ComuTablet/…` は、誰でも名乗れる（版を出すのにだけ使う）。サーバーが確かめられるのは、端末トークンだけで、これは「登録したタブレット」の印（ブラウザでも登録できる）。
- だから、「どちらの側の画面か」は、道で、はっきり書く。壁のタブレットは `/kiosk`、スマホ・パソコンは `/ui`。
- **道は、権限ではない。** `/kiosk` を開いただけでは、何もできない（登録の番号が出るだけ）。何をしてよいかは、api が、送り主で決める（[api の全体](../api/README.md)）。
- **APK は、作り直さなくてよい。** アプリは、サーバーの `/` を開き、`Dispatch` が `/kiosk` へ送る（[タブレットのアプリ](../tablet/README.md)）。
- **入れた comu（PWA）は、`/ui` から開く**（`manifest.webmanifest` の `start_url`）。

### 送り主がいなくなった時

- 利用者がログアウトする: `useLogout` が `["me"]` を `null` にし、一覧を捨てる。`ClientSide` が `Login` を出す。
- ログインが切れた・端末が削除された: どの呼び出しでも `unauthenticated` が返ると `["me"]` を取り直す。合図の側も、送り主がいないと分かった時（`realtime/client.ts` の `onPrincipalGone`）に `recheckMe` を呼ぶ。`fetchMe` は、持っていたトークンで `null` が返ったら、そのトークンを捨てる（待っている間に登録し直した、新しいトークンは消さない）。その後、クライアント（`/ui`）は `Login` に、キオスク（`/kiosk`）は登録の番号（`Pair`）になる。

### 新しい画面が出た時（`web-build.ts`）

1. 合図がつながるたびに、`hello` で、サーバーが配っている版が届く。`RealtimeProvider` が `noteServedBuild` に渡す。
2. 自分の版（`<meta name="comu-build">`）と違えば、`useReloadOnNewBuild(busy)` が `window.location.reload()` を呼ぶ。
3. 使うのは `kiosk/KioskApp.tsx` だけ。壁に掛けたままなので、人は読み込み直さない。人が使うブラウザは、入力の途中かもしれないので、触らない。
4. `busy`（通話の画面が出ている間）は待ち、終わってから読み込み直す。
5. 同じ版のためには 1 度だけ（`sessionStorage` の `comu.reloadedForBuild`）。読み込み直しても版が合わない時（古い画面が、どこかに覚えられている時）に、くり返さないため。覚えられないブラウザでは、読み込み直さない。
6. どちらかの版が分からない時（開発・古いサーバー）は、何もしない。

### 端末トークン（`device-token.ts`）

- ブラウザは `localStorage`。使えないブラウザ（プライベートモードなど）では、登録していない扱いにする。
- アプリは Capacitor の保存先。WebView のデータ（`localStorage`）は、端末の掃除などで消されることがあり、消えると登録し直しになるため。
- アプリの保存先は、つなぐ先（サーバー）が変わっても同じ所なので、鍵を `comu.deviceToken@<origin>` にして、つなぐ先ごとに分ける。ほかのサーバーへ、この家のトークンを送らない。つなぐ先を戻せば、登録も戻る。
- 分ける前の APK で登録したタブレットは、前の鍵（`comu.deviceToken`）の物を、いまの先の物として引き継ぐ。
- 起動の時に 1 度読み（`loadDeviceToken`）、あとは手元の写しを使う。書く・消すは、待たずに行い、失敗は `console.error` に出す。

### 失敗の言葉（`messages.ts`）

`errorMessage(error)` は、`ApiError` の `code` を表（`MESSAGES`）で引く。無い `code` と、`ApiError` でない物は「うまくいきませんでした。少し待ってから、もう一度試してください。」。`messageForCode(code)` は、`code` だけが分かっている時（通話の画面）に使う。新しい `code` を api に足したら、ここにも言葉を足す（足さなくても動くが、訳の分からない言葉になる）。

同じ `code` でも、所によって言い方を変える物は、`errorMessage(error, context)` の 2 つ目で選ぶ（`IN_CONTEXT`。先に見て、無ければ `MESSAGES`）。いまは `"home-layout"`（ホームの配置の案を作る所）だけ: LLM の失敗（`llm_unavailable`・`llm_failed`・`llm_timeout`・`llm_too_many`）は、`MESSAGES` では部屋の絵の言葉なので、ここで、配置の案の言葉にする（作った側が決めた。2026-12-02）。`llm_no_layout` は、配置の案でしか起きないので、`MESSAGES` に置いてある。

### 時の言葉（`time.ts`）

- `agoText`: 2 分より前は「さっき」（端末の時計が少し進んでいても）、「N 分前」「N 時間前」。1 日より前は、暦の日付で数える（「昨日」「N 日前」「N か月前」「1 年以上前」。おとといを「昨日」と言わない）。
- `lastSeenText`:「3 時間前につながりました」。1 度もつながっていなければ「まだ使われていません」。
- `offlineSinceText`:「3 時間前から、つながっていません」。
- `remainingText`: 残りの秒を「9 分 12 秒」に。

### PWA のアイコンを作る（`scripts/pwa-icons.ts`）

絵を変えた時だけ、手で回す（`bun run --filter '@comu/web' icons`）。SVG（角の丸い板と、端まで青い四角）を、Playwright の Chromium で PNG にして `public/icons/` に書く（192・512・maskable 512・apple-touch-icon 180）。絵は `public/favicon.svg` と、タブレットのアプリのアイコンと同じ。

## 決まりと、その訳

- **api は `src/api.ts` の `api` から呼ぶ。** `fetch` で URL を直に書かない。パスと返事の型が api の定義から来るので、api を変えると、画面の型の検査で気づける。
- **返事は、共有のスキーマで確かめる**（`call(request, schema)`）。型は api から来るが、動いている api が古い・新しい時があるので、実際の中身も確かめる。
- **`<img src>` に api の URL を直に書かない。** タブレットのアプリは、端末トークンのヘッダを付けないと取れない。画像は `useRoomImage`・`useHomePhoto`（`download` して `blob:` の URL）で出す。例外は、車を見るカメラの絵と見本（`carSnapshotUrl`・`carReferencePictureUrl`）: 管理者（利用者のセッション＝Cookie）だけが、クライアントの管理で見る物なので、道を `<img>` に直に渡す。
- **一覧は、合図で取り直す。** 変える操作の後の取り直し（`onSettled`）は、自分の画面のため。ほかの画面は、合図の `changed` で取り直す（[合図の受け取り](realtime.md)）。新しい一覧を足す時は、`packages/shared/src/realtime.ts` の `topic`・`queries.ts` の `refresh*`・`realtime/RealtimeProvider.tsx` をそろえる。
- **様子の 1 言は `status-words.ts` から。** 同じ様子に、2 つ目の言い方を作らない（[部品](ui.md) の「言葉（様子の 1 言）」）。
- **アプリの中だけの働きは、`isTabletApp` で分ける。** 明るさ・通話の音量（`kiosk/`）・保存先（`device-token.ts`）は、ブラウザでは何もしない。プラグインの無い古い APK でも落ちないように、失敗は捕まえて記録するだけにする。
- **PWA として入れた comu は、ブラウザと同じ**（`isTabletApp` ではない）。service worker は置かない。
- **字と書体は、外から読み込まない。** Apple の端末では、端末の字（San Francisco とヒラギノ）。ほかの端末では、角のあるゴシック `@fontsource/m-plus-1p` を一緒に配る（家の LAN だけで動く）。字の範囲ごとに分かれていて、使う字のファイルだけを自分のサーバーから読む。
- **見た目の値は `index.css` の `@theme` にある物だけ。** 画面を作る・直す時は、[エージェントの道具](../operations/agents.md) の「画面を作る・直す時」の順番で行う（スキル `comu-screen` は、2026-12-13 に、利用者が廃止した）。
- **ガラスの部品（`src/liquid-glass/`）は、`ui/` の部品を通して使う。** 画面と `screens/` は、直に import しない。写したファイルは、手で直さない（[部品](ui.md) の「見た目」）。
- **`COMU_WEB_*` は、Vite の設定のための物。** 画面のコードは、環境変数を読まない（api は同じ origin にある）。

踏みやすい穴:

- 開発のポート（5173）に直接つないでも、`/api` と `/dev-oidc` はプロキシで届く。ただし HMR の WebSocket は、既定では 8443（Caddy）へ向かう。
- `web-build.ts` は、読み込んだ時に `document` を見る。試験では、作り物の `document` を置いてから読む（`web-build.test.ts`）。
- `useCameras`・`useSwitches`・`useCar`・`useOngoingCalls`・`useMissedCalls` は `retry: false`。古い api（その道が無い）でも、画面が空のまま動くようにするため。
- `usePairing` は `POST`（番号を作る）を `useQuery` で呼ぶ。`gcTime: 0`・窓に戻った時に取り直さない設定で、画面を開くたびに 1 度だけ作る。取り直す時は `refetch`。

## 試験

| 試験 | 確かめる事 | 回し方 |
| --- | --- | --- |
| `src/**/*.test.ts` | 小さな働き（版の比べ方・時の言葉・部屋の様子・配置の計算など） | `bun run test`（直下。api の試験も回る）か、`apps/web` で `bun test src` |
| `src/web-build.test.ts` | 新しい版がある時だけ読み込み直す・版が分からない時は読み込み直さない・User-Agent から APK の版を読む | 同じ |
| `src/messages.test.ts` | LLM の失敗は、部屋の絵の所では絵の言葉、配置の案の所（`"home-layout"`）では案の言葉・所の言い方が無い `code` は、いつもの言葉 | 同じ |
| `e2e/*.spec.ts` | 画面の振る舞いの全部（本物の api・PostgreSQL・Redis・LiveKit と、試験用の IdP） | `bun run e2e`（直下） |
| `e2e/access.spec.ts` | `/` を開くと `/ui` のログイン・登録（`/kiosk`）へ行って「やめる」で戻る・ログインの失敗・知らない道はログインの画面へ・ログアウト・登録済みのタブレットは `/`・`/ui`・`/pair` のどれを開いても `/kiosk` | 同じ |
| `e2e/shell.spec.ts` | 行き先（クライアントの帯・キオスクのレール）・文字サイズ・画面の色・色合い・「いまの様子」 | 同じ |
| `e2e/pwa.spec.ts` | manifest の中身とアイコンの大きさ・Chromium が「入れられる」と判断する | 同じ |
| `e2e/tablet-app.spec.ts` | アプリの中の画面（登録から始まる・保存先・暗くする・通話の音量・新しい画面で読み込み直す・つなぐ先を変える） | 同じ |
| `e2e/design-preview/` | 試験ではない。作り物のデータで写真を撮り（`shoot.ts`）、崩れを数える（`inspect.ts`） | `apps/web` で `bun e2e/design-preview/shoot.ts <名前>` |

型は `bun run typecheck`、整形と lint は `bun run lint`（Biome。直下）。

## つながり

- [入口](entry.md)・[キオスク](kiosk.md)・[クライアント](client.md)・[管理の操作](manage.md)・[両方が使う面](screens.md)・[部品](ui.md)・[通話](calls.md)・[カメラの映像](cameras.md)・[地震の知らせ](alerts.md)・[合図の受け取り](realtime.md)・[サウンドパネル](sound-panel.md)・[画面を通した試験](e2e.md)
- [api の全体](../api/README.md)（道の一覧・`AppType`・送り主の決定）
- [shared](../packages/shared.md)（スキーマと型）
- [タブレットのアプリ](../tablet/README.md)（APK の殻・プラグイン・User-Agent）
- [本番のイメージ](../operations/docker.md)（`WEB_DIST`）・[開発環境](../operations/devcontainer.md)（Caddy の入口）
- [部品](ui.md) の「物と型」（どの物を、どの型で出すか）・[エージェントの道具](../operations/agents.md)（画面を作る・直す時の順番）
- [開発計画](../plan.md)

## まだの事

- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。作る順は 4 つ。→ [開発計画](../plan.md) の 9 章）。
  - **1 つ目は済んだ**（2026-12-01）: 側だけのファイルを、`src/entry/`・`src/kiosk/`・`src/client/` へ移した（組み立ての部品の名前は、側の名前にそろえて `KioskApp`・`ClientApp`。管理のダイアログは `src/client/manage/`）。両方が使う面は、まだ `src/screens/` にある。見た目と動きは、変えていない。
  - **道を分けた**（2026-12-01）: `/kiosk` と `/ui` を作り、`/` は振り分けだけにした。登録（`Pair`）は `src/kiosk/` へ、ログインの画面（前の「ようこそ」。`Login`）は `src/client/` へ移した。2 つの札から選ぶ画面は、無くした（ログインの画面は、札が 1 枚。下に、`/kiosk` への小さなリンク）。`src/entry/` に残るのは `Status.tsx` だけ。
  - **2 つ目は、ほぼ済んだ**（2026-12-01）: クライアントが、自分の形（上の帯・すぐ呼べるホーム・「設定」）を持ち、キオスクだけの物（レールと下のタブ・行き先の型・「その他」）は `src/kiosk/` へ、管理だけの物は `src/client/` へ移した。キオスクだけが置く面（`screens/home/` の盤と面・`NowPanel`）は、2026-12-02 に `src/kiosk/` へ移した（部屋の面・カメラの面・人も、一度 `src/kiosk/` へ移したが、同じ日に、クライアントの面を `screens/` へ移して、両方の側が置く 1 つにした）。`alerts/AlertProvider.tsx` は、キオスクの本物の知らせと、クライアントの管理者の「試す」の、両方を受け持つので、いまの所に置いたまま。
  - 3 つ目（一部）: 側ごとに、その大きさに合わせて作り直す。クライアントは、枠・行き先・ホーム・「設定」・ログインを、「ふつうの Web」の形で作り直した（2026-12-01。利用者が頼んだ。手本は mistral.ai）。キオスクは、壁のタブレットだけの形にした（2026-12-02。どの幅でも左のレール。下のタブは消した）。同じ日に、キオスクの見た目も「ふつうの Web」の形にした（利用者が頼んだ。「キオスクの UI が古い、/ui と同じようなデザインに」「見た目だけ /ui に」「ボタンなどの部品は共通、キオスクと /ui で違うのはレイアウトと項目数」）。部屋・カメラ・人の面は、両方の側が同じ面（`screens/`）を置き、違うのは、並べ方・項目数・大きさだけ（[キオスク](kiosk.md)）。 2026-12-13 に、見た目を、どちらの側も、Liquid Glass の形（iOS・iPadOS に寄せた形）へ移した（利用者が頼んだ。「ふつうの Web」の形は、やめた。[部品](ui.md) の「見た目」）。
  - 4 つ目（一部）: クライアントの「設定」の面は、できた。細かい設定と、キオスクの画面の編集は、まだ、管理のダイアログ。
- `queries.ts` に、置き場所のずれた説明が 2 つ残っている（`usePlaySoundEffect` の上の古い 1 行、`refreshPeople` の上の「端末の接続が切れた時に…」。後ろの物は `refreshDevices` の説明）。動きには関わらない。
- `web-build.ts` の頭の注釈は、「読み込み直すのは、タブレットのホームだけ」と書いている。いまの置き場所は `kiosk/KioskApp.tsx`（どの行き先でも働く）。
