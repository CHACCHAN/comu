# 画面を通した試験（`apps/web/e2e/`）

> ブラウザ（Playwright・Chromium）で、本物の api・PostgreSQL・Redis・LiveKit を相手に、画面の振る舞いを確かめる試験と、その土台。
> 作り物のデータで、見た目だけを確かめる道具（`design-preview/`。写真と、崩れの検査）も、ここにある。

## 役目

受け持つ事:

- 画面の振る舞いの試験（`*.spec.ts`）。人が見る物（役割・ラベル・文言）で書く。
- 試験のための一式を、自分で立てる（`stack/`）。開発（`bun dev`）とは、別のポート・別の DB・別の Redis の番号。
- 試験で使う道具（`support.ts`・`call-support.ts`・`home-support.ts`・`tablet-app.ts`）。
- 見た目を確かめる道具（`design-preview/shoot.ts` が写真を撮り、`inspect.ts` が崩れを数える）。**これは、試験ではない。**
- 本物の api を相手にした写真（`shots.spec.ts` → `real-shots/`）。

受け持たない事:

- api の中の決まりの試験 → `apps/api` の `*.test.ts`（[api の全体](../api/README.md)）。
- 画面の中の決まり（状態・言葉・つなぎ直し）の試験 → `apps/web/src/**/*.test.ts`（[通話](calls.md)・[合図の受け取り](realtime.md)・[地震の知らせ](alerts.md)）。
- 実機でしか確かめられない事（カメラとマイクの許可・全画面・証明書） → 実機（[タブレットのアプリ](../tablet/README.md)）。

## 中身

### 設定と土台

| ファイル | すること |
| --- | --- |
| `apps/web/playwright.config.ts` | Playwright の設定。試験の置き場・1 本ずつ走らせる・起こすサーバー 3 つ（`webServer`） |
| `stack/env.ts` | 一式の置き場所（ポート・DB・Redis の番号・作り物の IdP・HA・LLM の口の値・Chromium の起動の引数・api と Vite に渡す環境変数）。Playwright（Node）と Bun の両方から読む |
| `stack/support.ts` | 一式のうち、api と Vite 以外（Bun で動く）。DB を作る・migration・作り物の IdP・片付けの口・作り物の地震の配信・作り物の Home Assistant・作り物の LLM の口 |

### 道具

| ファイル | すること |
| --- | --- |
| `support.ts` | どの試験も使う道具。`test`（試験ごとに片付ける fixture 付き）・`expect`・画面を開く・行き先へ進む・下ごしらえ（api で直に作る）・映像の確かめ |
| `call-support.ts` | 通話の試験（`people.spec.ts`・`ongoing.spec.ts`）の道具。通話の画面の見つけ方・人の行・「いまの通話」・家を作る |
| `home-support.ts` | ホームの試験の道具。天気とニュースの返事の代わり・作り物の HA のフィードに記事を届ける・作り物の地震の配信へ流す・鳴らし始めた音を数える |
| `tablet-app.ts` | タブレットのアプリ（APK）の中の WebView を、Chromium の中に再現する（本物の Capacitor の橋・アプリの名乗り・作り物の Android の側） |

### 試験（`*.spec.ts`）

| ファイル | 件数 | 確かめる事 |
| --- | --- | --- |
| `acceptance.spec.ts` | 2（パソコン・スマホ） | フェーズ 1 の受け入れ。管理者がログインして部屋を作り、タブレットを番号で登録し、削除すると、タブレットは未登録（登録の番号）に戻る |
| `access.spec.ts` | 8 | だれに何が見えるか。`/` を開くと `/ui` のログイン（登録の `/kiosk` へ行って、「やめる」で戻れる）・ログインの失敗とやり直し・セッションは、ページから読めない Cookie・知らない場所はログインの画面へ・家族には、変える操作が出ない・ログアウト・登録済みのタブレットは、`/`・`/ui`・`/pair` のどれを開いても `/kiosk` のホームへ |
| `rooms.spec.ts` | 13 | 管理者が部屋を管理する。追加・名前を変える・同じ名前は作れない・空の名前・端末がある部屋は消せない訳・削除の確かめ・部屋の画像（入れる・入れ替える・外す・追加と一緒に・開けないファイルを断る・ほかの画面にすぐ出る）・LLM に部屋の絵の候補を作らせる（候補の格子・希望を書いて作り直す・選んで保存・できなかった時の訳・新しい部屋でも・接続先が無い時は「絵を作る」を出さない。相手は、作り物の LLM の口） |
| `devices.spec.ts` | 4 | 管理者が端末を管理する。名前を変える・部屋を移す・違う番号の訳と直し・足りない欄ごとの訳・期限が切れた番号と、取り直し |
| `shell.spec.ts` | 9 | 画面の枠。クライアントは、上の帯で、ホーム・部屋・人・設定を行き来する（スマホでも同じ 4 つ。変える操作は「設定」にだけ）・キオスクは、レールに、ホーム・部屋（1 つずつ）・人・「その他」（「設定」は無い）・キオスクは、縦に置いたタブレットでも、スマホの幅でも、左のレールのまま（狭い幅では、枠ごと横に送れる）・読み込み直しても、選んでいた所のまま・文字サイズ「大」・画面の色（自動・明・暗）・色合い（茶・紺・紫・灰）を覚えている（クライアントの「設定」でも、キオスクの「その他」でも）・キオスクの「いまの様子」（ホームの面と、部屋の面の札から開くダイアログ） |
| `client-home.spec.ts` | 6 | クライアントのホーム（すぐ呼べる一覧）。部屋ごとに、タブレットとカメラの行と、いまの様子・「呼ぶ」で、そのまま通話（映像が届く所まで）・通話中のタブレットは呼べず、「いまの通話」から参加できる・「映す」でカメラの面・「つながっている人」を呼ぶ（自分は出ない）・出られなかった呼び出し（「見ました」「呼び返す」） |
| `realtime.spec.ts` | 8 | フェーズ 2 の受け入れ。合図と在席。ほかの画面で起きた事が、読み込み直さずに出る・端末を削除すると、タブレットが登録の番号へ戻る・切れた時の知らせと、つなぎ直し（一瞬・切符が使えない・線が黙って切れた・ログインが切れていた） |
| `calls.spec.ts` | 22 | フェーズ 3 の受け入れ。通話と放送。映像が本当に届く所まで。出る・出ない・ダイアログを開いたまま呼び出された時の「出る」・やめる・期限・不在着信・マイクとカメラを切る・読み込み直し・同じ部屋の 2 台・まとめて呼ぶ・放送・自動で出る・ページを閉じる・端末の削除・許可が無い時・呼べない訳・2 つのタブ |
| `people.spec.ts` | 3 | 人を呼び出す。タブレットから人へ・人から人へ・誰も開いていない時の言葉・同じ人のスマホとパソコンが両方鳴り、片方で出ると、もう片方は黙って鳴りやむ |
| `ongoing.spec.ts` | 3 | 続いている通話。どの画面にも、誰と誰が通話中かが出る（キオスクは「いまの様子」、クライアントのホームと部屋の面は「いまの通話」）・呼ばれていない端末と人が「参加する」で入れる・切った後で入り直せる・放送には入れない |
| `sounds.spec.ts` | 4 | 家の音。管理者が入れた呼び出し音が、呼び出されたタブレットで、くり返し鳴る・初めの音に戻す・読み込み直しても残る・「聞く」・開けない／大きすぎるファイルを断る・家族には出ない |
| `sound-panel.spec.ts` | 3 | サウンドパネル。選んだタブレットだけで鳴り、誰が鳴らしたかが出る・入れた効果音を、ほかの部屋で鳴らせる・外すと消える・家族には、入れる所が出ない |
| `home.spec.ts` | 13 | キオスクのホーム（掲示板）。送らずに全部が見える・クライアントのホームには、掲示板を出さない（家の外にも尋ねない）・天気とニュース・配置を、つかんで動かす・LLM に配置の案を作らせる（案 3 つ・希望を書いて作り直す・選んだ案を盤に置き、保存すると、タブレットのホームがその並びになる・できなかった時の訳・接続先が無い時は「配置の案を作る」を出さない。相手は、作り物の LLM の口）・面を広げる・写真・押した音（キオスクでは鳴り、クライアントでは鳴らない）・緊急地震速報と地震情報（タブレットだけ）・速報の音を選ぶ・管理者でない人には、「キオスクのホーム」の設定が出ない（api も断る）。管理のダイアログは、名前（「キオスクのホームの配置」など）で見分ける（`HOME_DIALOGS`） |
| `cameras.spec.ts` | 5 | カメラ。HA のカメラを選んで部屋に置く（機器の一覧には、照明・スイッチと、置けない機器も並ぶ）・「映す」で映像が出る・ほかの人とタブレットでも映せる・HA で使えない間は、そう言う・WebRTC で映せないカメラ・名前と HA のカメラを変える・削除・首振りと「元の向き」 |
| `switches.spec.ts` | 3 | フェーズ 5。照明とスイッチ。管理者が HA の照明を選んで部屋に置く（欄の名前・候補・置いた物はもう選べない）・照明だけの部屋は、一覧で「照明」・照明が残る部屋は消せない・名前と部屋を変える・削除しても HA の照明はそのまま・スマホで「消す」と HA の照明が消え、タブレットにも読み込み直さずに出る・タブレットで「点ける」・HA の側で変えても出る・スイッチの言葉（入れる・切る）・HA が断った時と、使えない時の訳 |
| `car.spec.ts` | 3 | 車が家にあるか。管理の「車を見るカメラ」で、カメラを決めて、ある時・ない時の見本を覚えさせると、様子（ある・ない）が、管理とホームの「家の様子」に出て、絵が変わると変わる・見本を選んで削除する・「見ない」に決めると、見本が消える事を先に知らせ、ホームから「家の様子」が消える・家族とタブレット（「いまの様子」）には、決めた様子だけが出る（カメラの 1 枚と見張りの設定は 403）。カメラの 1 枚は `setCameraSnapshot`（ある時＝灰色に赤い四角、ない時＝灰色だけ） |
| `glass.spec.ts` | 2 | ガラス（Liquid Glass UI）を、WebGL2 で描いた時の振る舞い（`GLASS_BROWSER_ARGS`）。行き先を行き来する・ダイアログで部屋を追加する・スマホの幅で、下に浮かぶ行き先を押す。重いので、これだけ |
| `tablet-app.spec.ts` | 16 | フェーズ 4。アプリの中の画面。登録の番号から始まる・端末トークンは、アプリの保存先に・起動し直しても残る・古いアプリには「新しいアプリを入れて」と出る（管理の端末の行にも）・通話の音量・暗くする／起こす（呼び出し・緊急地震速報）・サーバーに届かない時・つなぐ先を決める／変える・新しい画面が出たら、ひとりでに読み込み直す（通話の間は待つ） |
| `pwa.spec.ts` | 2 | PWA。manifest の名前・開く所・アイコン（書いた大きさで取れる）・Chromium が「入れられる」と判断する（入れられない訳が、1 つも無い） |
| `shots.spec.ts` | 4 | 本物の api を相手にした写真を `real-shots/` に残す（各画面・通話・カメラ・ホーム）。見た目を人が確かめるための物 |

### 見た目を確かめる道具（`design-preview/`）

| ファイル | すること |
| --- | --- |
| `shoot.ts` | Vite を、空いているポートで動かし、`/api/*` と合図に、作り物の返事を返して、場面ごとに写真を撮る。終わりに、崩れを並べる |
| `inspect.ts` | 崩れの検査（`inspectLayout`）。`shoot.ts` が、写真を撮った後に、ページの中で走らせる |
| `camera-feed.ts` | 作り物のカメラの映像（`fakeCameraFeed`）。`POST /api/cameras/:id/webrtc` を、ページの中で横取りして、その場で描いた絵を WebRTC で送る |
| `shots/` | 写真と `inspect.json` の出る所（git には入れない） |

### 出てくる物（どれも git には入れない）

| 場所 | 中身 |
| --- | --- |
| `apps/web/test-results/` | 失敗した時の記録（trace・写真） |
| `apps/web/playwright-report/` | HTML の報告 |
| `apps/web/e2e/real-shots/` | `shots.spec.ts` の写真 |
| `apps/web/e2e/design-preview/shots/` | `shoot.ts` の写真と `inspect.json` |

## 外との約束

### 回し方

| コマンド | すること |
| --- | --- |
| `bun run e2e`（リポジトリの直下） | `apps/web` の `playwright test`。一式を自分で立てて、全部の試験を回す |
| `bunx playwright test e2e/calls.spec.ts`（`apps/web` で） | 1 つのファイルだけ |
| `bun e2e/design-preview/shoot.ts [名前の一部…]`（`apps/web` で） | 見た目の写真と、崩れの検査（下の「写真と検査の道具」） |

開発コンテナの中で回す（`DATABASE_URL`・`REDIS_URL`・LiveKit の鍵は、コンテナの環境変数から読む）。`bun dev` と同時に動かせる。

### 一式の置き場所（`stack/env.ts`）

| 物 | 値 | 開発（`bun dev`）では |
| --- | --- | --- |
| 画面（Vite）＝ブラウザが開く入口 `ORIGIN` | `http://localhost:5273` | 5173 |
| api | 3100 | 3000 |
| 作り物の IdP | 3101（`/dev-oidc`） | 3001 |
| 片付けの口・作り物の地震の配信（`stack/support.ts`） | 3102 | — |
| 作り物の Home Assistant | 3103 | — |
| 作り物の LLM の口（`FAKE_LLM`。鍵つき） | 3104 | —（開発では、起こさない。利用者が、本物の LiteLLM を `.env` に入れる） |
| DB | `comu_e2e` | `comu` |
| Redis | 15 番 | 0 番 |
| LiveKit | `ws://livekit:7880`（`COMU_E2E_LIVEKIT_URL` で変えられる。CI は `ws://localhost:7880`） | 同じ LiveKit |
| 呼び出しの期限 `CALL_RING_SECONDS` | 12 秒（`E2E_RING_SECONDS`） | 45 秒 |
| 絵の特徴を取るモデル `VISION_MODEL_PATH` | 色の平均を出すだけの小さい ONNX（`apps/api/src/modules/vision/testdata/tiny-cls.onnx`。本物の DINO は使わない） | `.env` に入れた物（無ければ、働かない） |
| 車を確かめる間 `CAR_CHECK_SECONDS` | 1 秒（様子は、2 回続いて変わるので、2 秒ほど） | 60 秒 |
| 見た目の道具（`shoot.ts`）の Vite | 5199（`SHOOT_PORT` で変えられる） | — |

api と IdP には、ブラウザからは、Vite のプロキシ越しに届く（`/api`・`/dev-oidc`。`apps/web/vite.config.ts` が `COMU_WEB_*` を読む）。
だから、ブラウザから見ると、全部が 1 つの origin になる。

LiveKit は、e2e のためには立てない。e2e の api は、コンテナの `LIVEKIT_URL` と鍵を、そのまま使う（`apiEnv` が変えるのは、画面に渡す `LIVEKIT_PUBLIC_URL` だけ）。
だから、開発の api と、同じ LiveKit につながる。

### Chromium の起動の引数（`MEDIA_BROWSER_ARGS`）

| 引数 | 訳 |
| --- | --- |
| `--use-fake-device-for-media-stream` | 作り物のカメラとマイクを使う |
| `--use-fake-ui-for-media-stream` | 許可を尋ねる画面を出さずに、許す |
| `--disable-features=WebRtcHideLocalIpsWithMdns` | **これが無いと、コンテナの中では、映像・音声がつながらない**（端末の IP を mDNS の名前で隠すと、LiveKit への道が見つからない） |

| `--disable-webgl`・`--disable-webgl2` | **画面のガラス（Liquid Glass UI）を、CSS だけの形で出す。** ガラスは WebGL2 で描くが、コンテナの中には GPU が無く、Chromium は、ソフトウェア（SwiftShader）で描く。そのままだと、1 回押すのに 2〜4 秒かかり、試験が時間切れになる（2026-12-13 に、`car.spec.ts` の 3 件が、これで落ちた）。切ると、WebGL2 の無い端末と同じ形になる（役割・名前・言葉は同じ） |

ガラスを描いた時の振る舞いは、`glass.spec.ts` だけが、`GLASS_BROWSER_ARGS`（通話の 3 つ＋ `--use-angle=swiftshader`・`--enable-unsafe-swiftshader`・`--ignore-gpu-blocklist`）で確かめる。

試験によって、足す物:

- `home.spec.ts`・`sounds.spec.ts`・`sound-panel.spec.ts` … `--autoplay-policy=no-user-gesture-required`（人が触っていなくても、音を鳴らし始められるように）。
- `tablet-app.spec.ts` … `--disable-features` に `LocalNetworkAccessChecks` を足す（APK の中のページから、手元のサーバーを呼ぶのを、Chromium が止めるため）。
  **`--disable-features` は、最後の 1 つだけが効く。** だから、2 つを 1 つにまとめて書く。
- `pwa.spec.ts` … 自分で、本物の Chromium（`channel: "chromium"`）を、保存先のある窓（`launchPersistentContext`）で起こす。
  Playwright のいつもの窓は、シークレットの窓と同じ扱いで、入れられない。軽い headless shell は、いつも「訳なし」と答える。

## 動き

### `bun run e2e` が、一式を立てるまで

`playwright.config.ts` の `webServer` が、3 つを起こす（どれも `reuseExistingServer: false`。待つのは 60 秒まで）:

1. **support**（`bun e2e/stack/support.ts`。待つ先は `http://127.0.0.1:3102/ready`）:
   1. 開発の DB につなぎ、`comu_e2e` が無ければ作る。`bun run db:deploy`（`prisma migrate deploy`）で、migration を当てる。
   2. 作り物の IdP（[fake-oidc](../packages/fake-oidc.md)）を 3101 に起こす。
   3. 作り物の Home Assistant（[fake-home-assistant](../packages/fake-home-assistant.md)）を 3103 に起こす。
   4. 作り物の LLM の口（[fake-llm](../packages/fake-llm.md)）を 3104 に起こす。e2e の api の `LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY` は、ここを指す（`LLM_EFFORT` は `low`。開発の `.env` の値は、使わない）。
   5. 3102 に、口を開く:

      | 道 | すること |
      | --- | --- |
      | `GET /ready` | 起きたか |
      | `POST /reset` | 片付ける（下） |
      | `POST /expire-pairings` | 進行中のペアリングを、期限が切れたのと同じにする（Redis の `devices:pairing:*` を消す。10 分は待てないので） |
      | `GET /quake`（WebSocket） | 作り物の地震の配信。e2e の api の `QUAKE_WS_URL` は、ここを指し、タブレットの画面がつなぐ。`/quake-limit` で決めた数を越えると、429 で断る（本物の「同じ IP から 2 本まで」の代わり） |
      | `POST /quake` | 試験が頼んだ知らせ（P2P地震情報の形の JSON）を、つないでいるタブレットへ流す |
      | `GET /quake-listeners`・`POST /quake-limit` | いまつないでいる数・これから受ける数の上限（本文は数。空は、限らない。`/reset` で戻る） |
      | `GET /quake-listeners` | つないでいる api の数 |
      | `GET /home-assistant` | 作り物の HA の様子（開いている WebRTC のつなぎの数など） |
      | `GET /home-assistant/switches` | 作り物の HA の照明とスイッチの、いまの状態（`[{ entityId, name, state }]`。`state` は `on`・`off`・`unavailable`） |
      | `POST /home-assistant/state` | カメラ・照明・スイッチの状態を変える（`{ entityId, state }`。`unavailable` で、使えなくなる。照明とスイッチは `on`・`off` も） |
      | `GET /home-assistant/service-calls` | HA が受けたサービスの呼び出し（首振りの `onvif.ptz`・点ける・消すの `light.turn_on`・`switch.turn_off` など） |
      | `POST /home-assistant/fail-services` | 呼び出しを、全部しくじらせる |
      | `POST /home-assistant/fail-sessions` | 開いている WebRTC のつなぎを、全部「失敗」で終える |
      | `GET /llm/requests` | 作り物の LLM が受けた頼み（鍵・モデルの名前・言葉） |
      | `POST /llm/reply` | 作り物の LLM の、これからの返事の仕方を変える（`{ mode }`） |

2. **api**（`apps/api` で `bun src/index.ts`。環境変数は `apiEnv(process.env)`。待つ先は `http://127.0.0.1:3100/api/health`）。
3. **web**（`bun run dev`＝Vite。環境変数は `webEnv`。待つ先は `ORIGIN`）。

### 試験の 1 本ごと

- `support.ts` の `test` には、自動の fixture `cleanStack` が付いている。**試験の前に `POST /reset`、後に、開いた画面を全部閉じる。**
- `/reset` は、全部の表（`_prisma_migrations` のほか）を `TRUNCATE … RESTART IDENTITY CASCADE` し、Redis を `FLUSHDB` し、作り物の HA を初めの形（カメラ・照明とスイッチは消えている形・機器・天気・フィード。サービスの記録は空・しくじらせない）に戻し、作り物の LLM を初めの形（返事は「絵」・受けた頼みは無し）に戻す。
  失敗したら、間を空けて、5 回までやり直す（前の試験の後始末と重なると、PostgreSQL がデッドロックとして止めることがある。CI で 1 度起きた）。
- 全部の試験が、1 つの DB を使う。だから、**並べて走らせない**（`workers: 1`・`fullyParallel: false`）。
- 1 本の期限は 45 秒（長い試験は、`test.setTimeout` で 90 秒・120 秒に延ばしている）。`expect` は 10 秒。
- 既定の窓は、`Desktop Chrome`・1440×900・`ja-JP`。失敗した時だけ、trace と写真を残す。
- 画面を閉じるのが大事な訳: 開いたままだと、通話（映像の送り出し）が裏で続き、後の試験が遅くなる。
  `openPage` を通さずに開いた入れ物は、`closeAfterTest(context)` で、閉じる物に足す。
- **ダイアログが閉じる動きの間（0.2 秒ほど）は、次の操作を待つ**（`support.ts` の `waitOutClosingDialogs`。`test` の `page`・`openPage`・`closeAfterTest` が付ける）。閉じる動きの間、後ろの画面を押しても、ライブラリ（UI SDK）が、その押しを捨てる（押し抜けを防ぐ、決めた動き）。閉じている板と覆いは inert なので、Playwright には「下のボタンが押せる」と見え、待たずに押して、何も起きない。覆い（`[data-slot="dialog-backdrop"][data-ending-style]`）が見えている間は、Playwright の `addLocatorHandler` が、操作の前に待つ。CSS の class ではないが、人が見る物でもないので、ここだけの例外。

### `support.ts` の道具

画面を開く:

| 道具 | すること |
| --- | --- |
| `openPage(browser, size, colorScheme?)` | 新しいブラウザ（別の人・別の端末）で、ページを開く。`size` は `VIEWPORT` の名前: `desktop` 1440×900・`tablet` 1280×800・`phone` 390×844（`phone` は、タッチ・モバイル・2 倍の濃さ） |
| `login(page, "admin" \| "member")` | `/` を開き（`/ui` のログインの画面へ送られる）、作り物の IdP の利用者（「管理者（試験用）」「家族（試験用）」）を選んでログインする。**ホームが出た所で終わる** |
| `logout(page)` | クライアントで、「設定」を開いて、「ログアウト」 |
| `openTablet(browser, admin, { name, room }, options?)` | 登録済みのタブレットとして、新しいブラウザでホームを開く（登録は api で済ませ、端末トークンを `localStorage` の `comu.deviceToken` に入れてから、`/` を開く。`/kiosk` へ送られる）。**レールの、この端末の部屋に「ここ」と出た所で終わる** |
| `registerTablet(admin, tablet, device)` | 画面の手順で登録する（タブレットで番号を出し、管理者が入れる） |
| `startRegistration(tablet)`・`readCode(tablet)` | タブレットで登録を始めて（キオスク `/kiosk` を開く）、6 桁の番号を読む |
| `expectTablet(tablet, deviceName)` | タブレットの画面が出ている（キオスクの「その他」に、この端末の名前が出る） |
| `openCameraPeer(browser)` | 「作り物のカメラ」のページ（作り物の HA の `/peer`）を開く。HA に来た WebRTC のつなぎに、このページが答えて、動く絵を送る |

行き先へ進む（**道具が、ページの道で、側を見分ける**（`isKiosk`）。キオスク（`/kiosk`）は、どの幅でもレール（部屋は、レールの部屋から開く）。クライアント（`/ui`）は、どの幅でも、上の帯。どれも、名前は「行き先」）:

| 道具 | すること |
| --- | --- |
| `isPhone(page)`・`isKiosk(page)` | 幅が 768 px より狭いか・キオスクの側（道が `/kiosk`）か |
| `places(page)` | 行き先の並び（`navigation`「行き先」） |
| `openHome(page)` | 「ホーム」 |
| `openRoom(page, room)` | 部屋の面を開く。キオスクは、どの幅でも、レールの部屋。クライアントは、「部屋」の一覧から |
| `openRooms(page)` | 「部屋」の一覧（クライアントだけ。キオスクには部屋の一覧が無いので、呼ぶと例外） |
| `roomPlace(page, room)`・`roomHeading(page, room)` | 部屋を開くボタン（キオスクはレールの行、クライアントは部屋の一覧の行）・部屋の面の見出し（`h1`。部屋の名前） |
| `openPeople(page)` | 「人」（見出し「つながっている人」） |
| `openSettings(page)`・`settingsFace(page)` | クライアントの「設定」の面（`region`「設定」）を開く・その入れ物 |
| `openManage(page)` | クライアントの「設定」を開き、管理の組（見出し「部屋と端末の管理」）が出るのを待つ |
| `expectNoManage(page)` | 管理者でない人の「設定」に、管理の組も、変える操作も出ない（「設定」の面で終わる） |
| `openMore(page)`・`moreDialog(page)`・`closeMore(page)` | 文字サイズ・画面の色・色合いのある所を開く・その入れ物・片付ける。キオスクは「その他」のダイアログ、クライアントは「設定」の面（`closeMore` は、キオスクだけ、ダイアログを閉じる） |
| `openNow(page)`・`nowPill(page)` | キオスクの「いまの様子」の札と、ダイアログ（クライアントには無い） |
| `closeDialog(page)` | 開いているダイアログを、「閉じる」で閉じる |

部屋の面・管理:

| 道具 | すること |
| --- | --- |
| `deviceCard(scope, name)`・`deviceCards(page)` | 部屋の面の、端末の行（照明・スイッチも。キオスクもクライアントも、細い線の行＝`article`。名前は、前の形の時のまま）。いまの様子は、説明（accessible description）で読む |
| `turnButton(scope, name, verb)` | 照明・スイッチの「点ける」「消す」「入れる」「切る」（名前は「「〈名前〉」を〈verb〉」） |
| `callButton(scope, device)`・`callTablet(page, room, device)` | 行の「呼ぶ」（名前は「「<端末>」を呼び出す」） |
| `soundButton(scope, device)`・`openSoundDialog(page, tablet)`・`soundDialog(page)` | 行の「音」と、「音を鳴らす」のダイアログ |
| `watchButton(scope, camera)`・`openCamera(page, room, camera)`・`closeCamera(page, room)` | 行の「映す」と、カメラの面。`closeCamera` は、見出しの上の「〈部屋〉に戻る」を押す（キオスクもクライアントも同じ。キオスクの「閉じる」は、2026-12-02 に、カメラの面を 1 つにした時に無くなった） |
| `openStartCall(page, from?)`・`startCallDialog(page)`・`startTogether(page, kind, rooms)` | 「放送・まとめて呼ぶ」を開く・選んで始める |
| `roomPanel(page, name)`・`deviceRow(page, room, device)`・`cameraRows(page, room)` | 管理（クライアントの「設定」の中）の、部屋の組と、端末の行・カメラの行（部屋の組の一覧は 1 つ。カメラの行は、ボタンの名前「カメラ「…」を変更」で見分ける） |
| `addRoom(page, name, from?)` | 画面の手順で、部屋を追加する |
| `toastOf(page, "…ました")` | 終わった事の知らせ（Toast）の、その言葉。知らせの並び（名前は「知らせ」）の中から探す（同じ言葉が、読み上げ用の、見えない所にも入るので、`page.getByText` では 2 つ当たる） |
| `alertOf(page)` | ページの、誤りの知らせ（役割は alert）。知らせ（Toast）の、読み上げだけの、空の alert（ページに、いつも 1 つある）は除く。ページの全体から探す時に使う |
| `statusOf(scope)` | 面や板の、様子を言う 1 行（役割は status）。読み上げだけの、見えない status（知らせの読み上げの所・`ActionButton` の中の所）は除く。`scope.getByRole("status")` は、直に使わない |
| `openAddDevice(page, "タブレット" \| "Home Assistant の機器")` | 管理の「端末を追加」を開き、足す物を選んだ所のダイアログを返す（もう開いていれば、そのまま） |
| `submitAddDevice(page, { code, name, room })` | 「タブレット」を開いて、番号・名前・部屋を入れ、「登録する」 |
| `roomPhoto(page, name)`・`expectPhotoShown(photo)` | 部屋の画像（`img`）と、絵として開けているか |

下ごしらえ（確かめたい操作の前に要る物を、**api で直に作る**。画面の手順そのものは、別の試験が確かめている）:

| 道具 | すること |
| --- | --- |
| `seedRoom(admin, name)` | `POST /api/rooms` |
| `seedRoomImage(admin, roomId, png)` | `PUT /api/rooms/:id/image` |
| `seedDevice(admin, { name, room })` | ペアリングの 3 つの手順（始める・承認・受け取る）を api で済ませて、端末トークンを返す |
| `drawPng(page, w, h)`・`makeWav(seconds, hz?)` | 試験に使う画像（PNG）と音（WAV）を、その場で作る |
| `expirePairings()` | 進行中のペアリングを、期限切れにする |

api を直に呼ぶ時は、`Origin: ORIGIN` を付ける（api は、`PUBLIC_ORIGIN` と違う origin からの、変える呼び出しを断る）。

作り物の HA:

| 道具 | すること |
| --- | --- |
| `fakeHomeAssistant()` | 開いている WebRTC のつなぎの数・これまでの数・api からのつながりの数 |
| `setHomeAssistantCameraState(entityId, state)` | カメラの状態を変える |
| `setCameraSnapshot(entityId, picture)` | カメラの 1 枚（api が、車が家にあるかを確かめる時に取る絵）を決める。`picture` は、地の色（`color: [r, g, b]`）と、置く四角（`box`。車の代わり）。`null` は、絵を出せない事にする。e2e のモデルは、色の平均しか見ないので、「ある時」と「ない時」は、色の違う絵にする。`/reset` で、灰色の絵に戻る |
| `homeAssistantSwitches()` | 照明とスイッチの、HA の側のいまの状態（`GET /home-assistant/switches`） |
| `setHomeAssistantSwitchState(entityId, state)` | 照明・スイッチの状態を、HA の側で変える（`on`・`off`・`unavailable`。中身は `setHomeAssistantCameraState` と同じ） |
| `homeAssistantServiceCalls()` | HA が受けた呼び出し（首振り・照明とスイッチの `turn_on`・`turn_off`） |
| `failHomeAssistantServices(on)`・`failHomeAssistantSessions()` | 呼び出しを、しくじらせる・映像のつなぎを、失敗で終える |

作り物の LLM:

| 道具 | すること |
| --- | --- |
| `fakeLlmRequests()` | 作り物の LLM が受けた頼み（古い順。`authorization`・`model`・`messages`） |
| `setFakeLlmReply(mode)` | これからの返事の仕方（`pictures`・`wrapped`・`unsafe`・`layouts`＝ホームの配置の案・`bad-layouts`＝決まりに合わない配置・`words`・`error`・`hang`）。試験の前の片付けで、`pictures` に戻る（配置の案を頼む試験は、先に `layouts` にする。`pictures` のままだと、api は `llm_no_layout` を返す） |

映像:

| 道具 | すること |
| --- | --- |
| `MEDIA` | `{ timeout: 20_000 }`。映像がつながるまでに待つ長さ |
| `videoOf(page, name)` | 名前の付いた `<video>`（「<名前>の映像」。相手は部屋か人の名前、自分は「こちら」） |
| `expectPlaying(video)` | **映像が、本当に流れている**: 絵の大きさ（`videoWidth`）が分かっていて、再生の時刻（`currentTime`）が進んでいる |

### `call-support.ts` の道具

- 名前: `ADMIN`・`MEMBER`（IdP の利用者の名前）、`LIVING`・`KITCHEN`・`STUDY`（タブレットの名前と部屋）。
- 通話の画面: `incoming(page)`・`outgoing(page)`・`talking(page)`。どれも、`dialog` を、その名前（「…から、呼び出しです」「…呼び出しています」「…通話中」を含む）で見分ける。`hangUpButton(page)` は「切る」。
- 人: `peopleSection(page)`・`personCard(page, name)`（人の行。`article`）・`personCallButton(page, name)`・`callPerson(page, name)`。
- 続いている通話: `ongoingCalls(page)`（`list`「いまの通話」）・`joinButton(page)`（「…の通話に参加する」）。
- `expectHome(page)` … 通話の画面が片付いて、元の画面に戻っている。
- `house(browser, tablets)` … 管理者でログインし、部屋を作り、その部屋のタブレットを開く。`openMember(browser, size?)` … 家族として、新しいブラウザでログインする。

`calls.spec.ts` は、同じ名前の道具（`house`・`openMember` など）を、自分の中に持っている（形が少し違う）。

### `home-support.ts` の道具

- **天気とニュースの返事を、決めた物にする。** `mockOutside(page)` が、画面の `GET /api/home/weather`・`/api/home/news` を横取りして、決めた返事（`weatherReply()`・`NEWS`）を返す。
  返るのは、画面が尋ねた回数。api が HA に尋ねる所は、api の試験が確かめている。`mockOutside(page, { realNews: true })` は、ニュースを横取りせず、数えるだけ（api の本物を通す）。
- `publishFeed(entityId, entries)` … 作り物の HA の feedreader が、フィード（`FAKE_HOME_ASSISTANT.feeds`）に新しい記事を見つけた事にする（`stack/support.ts` の `/home-assistant/feed`）。api が覚え、`home` の `changed` で、タブレットが取り直す。
- `seedHomeSettings(admin, data)` … `PATCH /api/home/settings`。
- 地震: `expectQuakeFeedOpen(count = 1)`（タブレットが、作り物の配信につないで来て、その数になるまで待つ。人の画面は、数に入らない）・`quakeListeners()`・`limitQuakeListeners(limit)`・`sendQuake(message)`・`eew(options)`・`quakeInfo(options)`（P2P地震情報の形を作る）・`eewScreen(page)`（`alertdialog`「緊急地震速報」）。
- 音: 音そのものは、聞けない。**画面が鳴らし始めた音を、ページの中で数える。** 開く前に `addInitScript` で入れる:
  - `COUNT_TONES` … `OscillatorNode#start` を数える（`tones(page)`・`forgetTones(page)`）。
  - `HEAR_SOUNDS` … その場で作る音（波の形と高さ）と、ファイルの音（長さ）を書き留める（`heard(page)`・`forgetHeard(page)`）。
- `japanHour()` … いまの、日本の時計の時。

### `tablet-app.ts`（アプリの中の画面）

実機の WebView と同じにする所: 画面は、サーバーが配る物（origin も同じ）。Capacitor の橋（`native-bridge.js`）は、`apps/tablet` に入っている本物。
ブラウザの名乗り（User-Agent）の後ろに、アプリの版が付く。作り物なのは、橋の向こう（Android の側）だけ。

- `newTablet({ server?, version? })` → `FakeTablet`: アプリの保存先（`storage`）・画面の明るさ（`brightness`）・画面が決めた通話の音量の順（`callVolumes`）・つなぐ先（`server`）・「つなぐ先を変える」を押した印・アプリの版（`version`。名乗りに入る。言わなければ `TABLET_APP_MIN_VERSION`）。
  **ページを開き直しても残る**ので、同じ `FakeTablet` で開き直すと、アプリを起動し直したのと同じになる。
- `openTabletApp(browser, tablet)` … アプリの入れ物でページを作る（まだ読み込まない）。`page.goto("/")` で、サーバーの画面（アプリの中なので、`/kiosk` へ送られる）。
  `page.goto(SHELL_URL)` で、APK の中の 1 枚のページ（`apps/tablet/shell/index.html`。サーバーに届かない時・つなぐ先を決めていない時の物）。
- 答えるプラグイン: `Preferences`（`get`・`set`・`remove`）・`ScreenBrightness`（`setBrightness`・`getBrightness`）・`CallAudio`（`setVolume`）。アプリの設定は `window.comuShell`。
- `APP_BUILD` … 画面に出る、試験のアプリの版（「〈`TABLET_APP_MIN_VERSION`〉・e2e」）。

### 通話・カメラの試験が、本当につながるまで

- **通話**: 2 つ以上のブラウザ（別々の入れ物）が、Chromium の作り物のカメラとマイクで、開発の LiveKit に本当に入り、映像を送り合う。
  確かめるのは、言葉（役割・ラベル）と、`expectPlaying`（映像が動いている）。
- **カメラ**: 作り物の HA は、映像を持たない。試験が `openCameraPeer` で開いたページが、HA に来た WebRTC のつなぎに答えて、動く絵を送る
  （開いていないと、HA は、映像の無い、決まった answer を返す）。api は、取り次ぐだけ。
  作り物のカメラは 3 台（`FAKE_HOME_ASSISTANT.cameras`）: `living`（首振りでき、元の向きへも戻せる）・`entrance`・`hlsOnly`（WebRTC で映せない。首振りは、ONVIF の ContinuousMove だけの物で、元の向きへは戻せない）。
  カメラも照明もスイッチも無い機器（`FAKE_HOME_ASSISTANT.otherDevices`: 温度計・玄関のセンサー）と、一覧に出ない機器（サービス・止めてある機器）も入れてある。
- **照明とスイッチ**: 作り物の HA に、照明 `light.living_room`（「リビングの照明」）とスイッチ `switch.fan`（「扇風機」）がある（`FAKE_HOME_ASSISTANT.switches`。どちらも、同じ名前の HA の機器にあり、初めは消えている）。管理者が部屋に置き（`POST /api/switches`）、点ける・消す（`POST /api/switches/:id/state`）と、作り物の HA が、本物と同じく状態を変えて知らせる。HA の側の様子は `GET /home-assistant/switches`、受けた呼び出しは `/home-assistant/service-calls`、HA の側で変える時は `/home-assistant/state`。画面は、部屋の面の照明・スイッチの行（`screens/rows.tsx` の `SwitchRow`。`switches.spec.ts`。2026-12-02）。ボタンは `support.ts` の `turnButton(scope, 名前, "点ける" | "消す" | "入れる" | "切る")` で探す（読み上げの名前は「「〈名前〉」を点ける」。押している間も変わらない）。

### 写真と検査の道具（`design-preview/`）

いつ・どう使うかは、[エージェントの道具](../operations/agents.md) の「画面を作る・直す時」（スキル `comu-screen` は、2026-12-13 に廃止した）。ここは、道具の中身。

**`shoot.ts` がする事**:

1. Vite を `127.0.0.1:5199`（`SHOOT_PORT`）で起こす。api は起こさない。
2. Chromium を起こす（`--disable-features=WebRtcHideLocalIpsWithMdns`＝作り物のカメラの映像が、ページの中で WebRTC をつなぐため。`--use-angle=swiftshader`・`--enable-unsafe-swiftshader`・`--ignore-gpu-blocklist`＝ガラスを、ソフトウェアの WebGL2 で描かせるため。`SHOOT_NO_GL=1` を付けると、WebGL を切って、ガラスの代わりの、CSS だけの形を撮る）。
3. 大きさ × 明暗 の組ごとに、入れ物を作り、**組どうしは並べて**、場面は順に撮る。
4. 場面ごとに:
   - `/api/**` を横取りして、場面の `api`（「`GET /api/me`」のような鍵 → 返事）で答える。無い道は 404。`"abort"` は、つながらない。`"hang"` は、返事をしない。
   - 合図（`/api/realtime/ws`）も横取りして、`hello`（つながっている端末 `online` と、人）と、場面の `push`（通話の合図など）を送る。`online: "down"` は、つながらない。`ping` には `pong` を返す。
   - ブラウザが覚えている物を、場面の通りにする: 文字サイズ（`comu.textSize`）・端末トークン（`comu.deviceToken`）・画面の色（`comu.theme` を消して「自動」）・行き先（`sessionStorage` の `comu.place`）。
   - 開いて、`networkidle` を待ち、場面の `act`（写真の前の操作）をする。
   - ガラスの部品（`[data-glass-host]`）が、全部、描き終える（`data-glass-ready`）のを待つ。
   - 動きが終わるのを 600 ms 待つ。`<video>` が全部、絵を出すのを待つ（5 秒まで）。映像があれば、捨てる 1 枚を先に撮る（WebRTC の映像は、1 度撮るまで黒く写る）。
   - 写真を撮る。**明るい時の写真の後にだけ**、`inspectLayout({ minTouch: 48, minFont: 15 })` を、ページの中で走らせる（配置は、明暗で同じ）。
   - `SHOOT_SCROLL` があれば、送った先も撮る。
5. 終わりに、`shots/inspect.json` を書き、場面と大きさごとに、見つけた物を並べ、「崩れ N 件・気配 N 件」と言う。

場面（`SCENES`）は、いま 157 個（2026-12-13）。名前の頭で、種類が分かる: `login*`・`unreachable`・`home-*`・`rooms-*`・`camera-*`・`people*`・`manage*`・`settings-*`（クライアントの「設定」）・`dialog-*`・`toast-*`・
`tablet-*`・`more-*`（「その他」）・`pair*`・`call-*`・`quake-*`。1 つの場面（`Scene`）は、`name`・`path`・`api` と、要る時だけ `deviceToken`・`online`・`push`・`textSize`（`"large"`）・`place`・`act`・`narrowKiosk`。

キオスク（登録済みのタブレット。`tablet-*` など）の場面の例: `tablet-rooms`（ほかの部屋）・`tablet-rooms-here`（この端末の部屋。この端末の行が先頭）・`tablet-rooms-offline`（つながらない部屋を選んだ所。レールの選んだ行の中でも、消えた灯りと「つながらない」）・`tablet-rail-many`（部屋の多い家＝`manyRooms`。レールの列だけが送れ、「その他」は動かない）・`tablet-room-large`・`tablet-camera-large`（文字サイズ「大」の、部屋の面とカメラの面）・`tablet-room-empty`（端末の無い部屋）・`tablet-room-switches*`・`tablet-people`・`camera-tablet`・`more-tablet`。
車の場面（2026-12-13 に足した。作り物の返事は `withCar`＝`GET /api/car`・`GET /api/car/watch`・カメラの 1 枚と見本の絵）: `home-member-car`（クライアントのホームの「家の様子」。車は、ある）・`manage-car`（管理の「車」の段。車は、ない）・`dialog-car`（「車を見るカメラ」。カメラと範囲を決め、見本を覚えさせてある）・`dialog-car-new`（まだ、カメラを選んでいない）・`dialog-car-changed`（カメラを替えた所。「決める」と、見本が消える知らせ）・`home-car`（キオスクのホームの「いまの様子」の升に、車の 1 行）。
新しい様子（空・失敗・長い名前・多い件数）を作ったら、ここに足す。**写真の無い様子は、確かめていない様子。**

通話の場面は、LiveKit につながない。返事の `media.url` を `preview:` で始めると、画面が `apps/web/src/calls/preview-media.ts`（作り物の相手）を使う。
`token` に JSON で、相手の様子（`remotes`・`link`・`audioBlocked`・`closeAfter` など）を書く。

引数と環境変数:

| 物 | 意味 | 既定 |
| --- | --- | --- |
| 引数（いくつでも） | 名前に、その字を含む場面だけ撮る | 全部 |
| `SHOOT_SIZES` | 撮る大きさ。`,` で区切る | 全部（5 つ） |
| `SHOOT_SCROLL` | 何か入れると、送った先も撮る。1 画面につき、5 枚目まで（`.p2.png`〜`.p5.png`）。開いているダイアログの中身か、画面の中身を、高さの 85% ずつ送る。中に送れる所が無ければ、ページの全体を送る（クライアント） | 撮らない |
| `SHOOT_DIR` | 写真の置き場を、`shots/<名前>/` に分ける | `shots/` |
| `SHOOT_PALETTE` | 色合いを替えて撮る（`ui/palette-list.ts` の名前。`navy`・`indigo-hour`・`red-horizon` など）。`SHOOT_DIR` と一緒に使う | 茶 |
| `SHOOT_PORT` | Vite のポート。ほかの人と同時に撮る時は、`SHOOT_DIR` と一緒に変える | 5199 |
| `SHOOT_FRAMES` | 動きを確かめる。`act` の直後から、110 ms おきに、その枚数を続けて撮る（`.f0.png`…） | 0 |
| `SHOOT_NO_GL` | `1` にすると、WebGL を切って撮る。WebGL2 の無い端末の見た目（ガラスの代わりの、CSS だけの形）を確かめる | 切らない（ソフトウェアの WebGL2 で、ガラスを描いて撮る） |
| `SHOOT_WAIT` | 撮る前に、もう少し待つ長さ（ミリ秒）。ソフトウェアの描画では、ガラスのレンズ（行き先の印）の移りが遅く、移る途中が写る事がある。そういう場面を見直す時に `3000`〜`4000` | 待たない |

大きさ（`VIEWPORTS`）:

| 名前 | 大きさ | 入れ物 |
| --- | --- | --- |
| `small` | 360×640（いちばん小さいスマホ。崩れは、ここで先に出る） | 2 倍の濃さ・タッチ |
| `phone` | 390×844 | 2 倍の濃さ・タッチ |
| `tablet` | 1280×800（横に置いた、壁のタブレット。主役） | タッチ |
| `portrait` | 800×1280（縦に置いた、壁のタブレット。キオスクの、いちばん狭い形） | タッチ |
| `desktop` | 1440×900 | — |

どの場面を、どの大きさで撮るか（`shotAt`）: キオスクの場面（`deviceToken: true`）は、壁のタブレットの大きさ（`portrait`・`tablet`・`desktop`）だけ。スマホの幅（`small`・`phone`）では、`narrowKiosk` の場面（`tablet-home`・`tablet-rooms-here`）だけを撮り、崩れは数えない（キオスクは、スマホには合わせない。枠ごと横に送れるのを見るだけ）。ほかの場面は、`portrait` では撮らない（道が `/kiosk` の、登録の番号の場面は撮る）。

写真の名前は `shots/<場面>.<大きさ>.<light|dark>.png`。撮れなかった場面があれば、終わりのコードを 1 にする。
**崩れが見つかっても、終わりのコードは変えない**（0 件にするのは、人とエージェントの決まり）。

**`inspect.ts` が見る物**（`inspectLayout`）。開いているダイアログがあれば、いちばん上のダイアログの中だけを見る（後ろの画面は、押せない）。 読み上げだけの字（`sr-only`。1px の箱に切り取って、わざと隠してある）は、「字が切れる」に数えない（`ActionButton` の中の、進み具合を読む所）。
見えていない物（`checkVisibility` が false・1 px に畳んだ読み上げだけの物）は、見ない。

崩れ（直す物）:

| 種類 | 見つけ方 | しきい値 |
| --- | --- | --- |
| 横にはみ出す | 中身（言葉か絵）のある物の、右の端が画面の幅より外・左の端が 0 より外。切り取る・送れる親の中の物は、ここでは見ない。親が出ていれば、子は言わない | 1 px より大きく |
| 押す所が小さい | `button`・`a[href]`・`select`・`textarea`・`summary`・`[role=button]`・`[role=tab]`・`[role=switch]`・`input`（チェック・ラジオ・ファイルのほか）の、幅と高さの小さい方 | 48 px より小さい |
| 字が小さい | 字の大きさ | 15 px より小さい |
| 字が横で切れる | 切り取る親（`overflow` が `hidden`・`clip`）から、字が横に出ている。「…」（`text-overflow: ellipsis`）と行数の指定（line-clamp）は、わざとなので見ない | 1.5 px より大きく |
| 字が下で切れる | 同じく、下に出ている | 字の大きさの 0.3 倍より大きく |
| 押す所の言葉が折れる | 押す所の中の、12 字までの言葉が、2 行以上になっている | — |
| 1〜2 字だけ次の行に落ちる | その字だけを持つ物で、終わりの行の幅が狭い | 字の大きさの 2.2 倍より狭い |

気配（見て決める物）:

| 種類 | 見つけ方 | しきい値 |
| --- | --- | --- |
| 箱の中の箱の中の箱 | 箱＝押す所でなく、角丸が 8 px 以上で、塗りか縁があり、120×48 px 以上の物。それが重なっている | 3 重から |
| 黄のボタンが、いくつも見える | 黄の地（`bg-sun`）の押す物（`button`・`a`・`role=button`）が、いま見えている所（画面の高さの中）にある数 | 2 個から |
| 字の大きさの種類が多い | 画面に出ている、字の大きさ（px に丸めた物）の種類 | 7 種から |

あわせて、目安の数（その画面の、字の大きさの種類と、角丸の種類）を `stats` に入れる。

**検査では、見つからない物**（だから、写真を自分で開いて見る）:

- 物どうしの重なり・間の抜けた空き・並びの揃い・兄弟の画面との違い。
- 色と明暗（暗い時は、検査しない。消えた境目・読めない字は、`.dark.png` を見る）。
- 言葉の良し悪し・同じ様子に 2 つの言い方がある事。
- 黄（主役）のボタンが、1 つの面に 2 つある事（上の「気配」が、いまは働かない）。
- ガラスの見え方（後ろの色の映り・字の読みやすさ・ガラスどうしの近さ）。検査は、箱の大きさと字だけを見る。
- 絵や箱が、縦に切れている事（下で切れるのを見るのは、字だけ）。切り取る・送れる親の中で、物が横にはみ出している事（見るのは、字だけ）。
- タブレットの「押す所 4rem 以上・主役は 5.5rem 以上」の決まり（検査は、どの大きさでも 48 px だけ）。チェックとラジオの大きさ。
- 12 字より長い、押す所の言葉の折れ。
- 動き（`SHOOT_FRAMES` の写真を見る）。スクロールの棒（`shoot.ts` は、Playwright の既定のまま、棒を隠して撮る）。
- 動く事そのもの（api を通していない）。

検査が誤っていると思った時は、写真で確かめてから、`inspect.ts` を直す（黙って無視しない）。

### `shots.spec.ts` と `real-shots/`

`design-preview` は、作り物の返事で撮る。`shots.spec.ts` は、**本物の api を相手に**、試験と同じ道具で画面を作って、写真を `e2e/real-shots/<名前>.png` に残す
（各画面・通話・カメラ・ホーム）。ふつうの試験と同じく、`bun run e2e` で一緒に走る。見た目を、人が確かめるための物。
撮る前に、字（`document.fonts.ready`）と、出てくる動き（400 ms）を待つ。

## 決まりと、その訳

- **人が見る物（役割・ラベル・文言）で書く。CSS のクラスには、頼らない。** `getByRole`・`getByLabel`・`getByText` を使う。
  訳は 2 つ: 見た目の class を変えても、試験が落ちない。読み上げで使える画面であることを、一緒に確かめられる。
  その代わり、**画面の言葉を変えると、試験が落ちる**。言葉を変えた時は、同じ変更の中で、spec と `support.ts` を直す。
- **待つのは、言葉が出るまで。** 決めた秒数を待つ（`waitForTimeout`）のは、写真を撮る時の「動きが終わるまで」だけ。
- **DB と Redis は、本物を使う。モックにしない。** 家の外のサービス（天気・ニュース・地震）だけ、作り物にする。
- **開発のデータに触らない。** DB は `comu_e2e`、Redis は 15 番。api の試験（`comu_test`・Redis の 1 番）とも、別。
- **並べて走らせない。** 1 つの DB を、試験ごとに空にするため。
- **下ごしらえは、api で直に。** 画面の手順は、それを確かめる試験が 1 つあればよい。ほかの試験まで画面で作ると、遅くなり、関係ない所で落ちる。
- **`login`・`openTablet` は、ホームが出た所で終わる。** その先は `openRoom`・`openPeople`・`openManage`・`openMore` で進む。クライアントのホームは、すぐ呼べる一覧（掲示板ではない）。掲示板（時計・天気予報・ニュース・写真）を確かめる試験は、`openTablet` で開く。
  広い画面とスマホで、道が違うのを、道具が吸う。
- **`design-preview/` に `*.spec.ts` を置かない**（`testIgnore`）。試験ではない。
- 踏みやすい穴:
  - ホストの LAN の IP（開発の入口）は、コンテナの中からは届かない。e2e は、Vite（`localhost:5273`）と LiveKit（`ws://livekit:7880`）へ、直につなぐ。
  - `support.ts` の `expirePairings` は、api の `devices` モジュールが Redis に置く鍵の名前（`devices:pairing:*`）に頼っている。鍵の名前を変えたら、ここも直す。
  - `openTablet` と `shoot.ts` は、画面が覚える鍵の名前（`comu.deviceToken`・`comu.textSize`・`comu.theme`・`comu.place`）を、そのまま書いている。画面の側を変えたら、ここも直す。
  - Vite は、`playwright-report/`・`test-results/`・`e2e/real-shots/` を見張らない（試験が書き出す物で、開いている画面を読み込み直さないため）。
  - `shoot.ts` を、2 つ同時に動かす時は、`SHOOT_PORT` と `SHOOT_DIR` を、両方変える（ポートは `strictPort`。写真は、同じ名前で上書きされる）。

## 試験

ここが試験そのもの。回し方は、上の「回し方」。CI（`.github/workflows/ci.yml`）は、lint・型・試験・ビルドの後に、
`bunx playwright install --with-deps chromium` をして `bun run e2e` を回す。失敗した時だけ、`playwright-report/` と `test-results/` を残す（7 日）。
くわしくは [CI とリリースの仕事](../operations/ci.md)。

道具そのもの（`support.ts`・`inspect.ts`）の試験は、無い。

## つながり

- [web の全体](README.md) … `vite.config.ts`（ポートとプロキシ）・画面の入口
- [入口](entry.md)・[キオスク](kiosk.md)・[クライアント](client.md)・[両方が使う面](screens.md)・[部品](ui.md)・[管理の操作](manage.md) … 試験が見ている言葉と役割
- [通話](calls.md)・[カメラの映像](cameras.md)・[地震の知らせ](alerts.md)・[合図の受け取り](realtime.md)・[サウンドパネル](sound-panel.md)
- [fake-oidc](../packages/fake-oidc.md)・[fake-home-assistant](../packages/fake-home-assistant.md) … 作り物の相手
- [タブレットのアプリ](../tablet/README.md) … `tablet-app.ts` が再現している物（橋・`shell/index.html`）
- [開発環境](../operations/devcontainer.md) … PostgreSQL・Redis・LiveKit
- [CI とリリースの仕事](../operations/ci.md) … CI での回し方
- [エージェントの道具](../operations/agents.md) … 画面を作る・直す時の手順（写真と検査を、いつ・どう使うか）

## まだの事

- **振る舞いの試験は、ガラスを描かない形（WebGL を切った形）で回している。** ガラスを描いた時にだけ起きる不具合（重なり・押せない所）は、`glass.spec.ts` の 2 件と、写真でしか見ていない。本物の GPU のある端末（壁のタブレット）での速さは、実機で確かめる。
- 実機でしか確かめられない事（カメラとマイクの許可・全画面・証明書・本物の音量）は、ここでは見ていない。
- 音そのものは、聞いていない（鳴らし始めた事を、数えているだけ）。
- `shoot.ts` の写真には、スクロールの棒が写らない（棒の見た目を確かめる時は、Playwright を `ignoreDefaultArgs: ["--hide-scrollbars"]` で起こす決まり。`shoot.ts` には、その口が無い）。
- 検査（`inspect.ts`）は、タブレットの押す所の大きさ（4rem・5.5rem）を見ていない。
- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。→ [開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)）。
  行き先の道具は、ページの道で側を見分ける（`isKiosk`）。2026-12-02 に、キオスクを壁のタブレットだけにし（`shell.spec.ts` に、縦に置いたタブレットとスマホの幅の試験を足した）、同じ日に、キオスクの見た目を /ui と同じにした（部屋の面・カメラの面・人を、両方の側で同じ面にした）。この時、`closeCamera` は、どちらの側も「〈部屋〉に戻る」になり、`shoot.ts` に `tablet-rooms-offline`・`tablet-rail-many`・`tablet-room-large`・`tablet-camera-large`・`tablet-room-empty` を足した。
  まだ見ていない事: 縦に積むキオスクのホームで、下の方の面を広げて戻ると、元の所へ戻る事（縦に積むホームが出る事は、`shell.spec.ts` が見る）。
  `deviceCard`・`personCard` の名前は、カードの形だった時のまま（いまは行。中身は `article` を探すので、そのまま使える）。
