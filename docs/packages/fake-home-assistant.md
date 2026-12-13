# fake-home-assistant（`packages/fake-home-assistant/`）

> 試験と e2e のための、作り物の Home Assistant（HA）。HA の WebSocket の API のうち、comu の api が使う所にだけ応える。
> 映像は、ブラウザで開く「映す側のページ」（`/peer`）が、WebRTC で送る。本番でも、開発（`bun dev`）でも使わない。

## 役目

受け持つ事:

- api の `homeassistant` モジュール（公式の `home-assistant-js-websocket`）が、本物の HA と同じ手順でつなげる相手になる。
- 試験が、HA の側を思いどおりに変えられる口（カメラ・照明・スイッチを足す・状態を変える・つなぎを切る・サービスをしくじらせる・フィードに記事を届ける）。
- 照明とスイッチを、本物と同じく、`light.turn_on`・`switch.turn_off` などで点ける・消す（状態の知らせを、答えより先に送る）。
- e2e で、**本物の映像**を流す（HA の中の go2rtc の代わりを、Chromium のページがする）。

受け持たない事:

- 開発の HA。`bun dev` の相手は、compose が上げる本物の HA（`homeassistant`）と、作り物の ONVIF カメラ → [開発環境](../operations/devcontainer.md)・[fake-onvif-camera](fake-onvif-camera.md)。
- api の `cameras`・`switches` モジュールの試験。そちらは、手で書いた ports を使い、HA には触らない（[cameras](../api/modules/cameras.md)・[switches](../api/modules/switches.md)）。
- HA のほかの働き（照明の明るさ・色・自動化・履歴・REST の大部分。REST で持つのは、診断と、カメラの 1 枚だけ）。

## 中身

| ファイル | すること |
| --- | --- |
| `package.json` | `@comu/fake-home-assistant`。入口は `src/index.ts`。`typecheck` と `test`。`dependencies` は無い（Bun だけで動く）。`devDependencies` の `home-assistant-js-websocket` は、自分の試験で、公式のライブラリをつなぐため |
| `src/index.ts` | 作り物の HA。`startFakeHomeAssistant` と、型・定数 |
| `src/peer-page.ts` | 映す側のページ（`/peer`）の HTML（`PEER_PAGE`）。動く絵（canvas）と、offer が尋ねていれば小さな音（WebAudio の発振）を、WebRTC で送る（`window.fakeCamera.audio` が、音を載せて答えた印） |
| `src/index.test.ts` | 公式のライブラリをつないで、本物の HA のように振る舞うかを確かめる |
| `tsconfig.json` | 型の検査 |

## 外との約束

### `src/index.ts` が出している物

| 名前 | 中身 |
| --- | --- |
| `startFakeHomeAssistant(options)` | 起動する。`options`（`FakeHomeAssistantOptions`）: `port`（省けば 0＝空いている所）・`hostname`（省けば `127.0.0.1`）・`token`（受け付ける、長く使えるアクセストークン。必須）・`haVersion`（省けば `FAKE_HA_VERSION`）・`cameras`・`switches`（照明とスイッチ。省けば `DEFAULT_SWITCHES`＝`light.fake_lamp` だけ。空なら無い）・`devices`・`denyRegistry`・`denyDiagnostics`・`weathers`（天気。省けば無い）・`sun`（日の出・日の入り。省けば無い）・`timeZone`（`get_config` の時計。省けば `Asia/Tokyo`）・`feeds`（ニュースのフィード。省けば無い）・`denyFeedreaderEvents`（`feedreader` の知らせの購読を、管理者でないトークンの時のように断る） |
| `FakeHomeAssistant`（返る物） | 下の「試験が HA を変える口」 |
| `FakeCameraEntity` | カメラ 1 台: `entityId`・`name`・`state`（省けば `idle`）・`webrtc`（省けば true。false は、HLS だけのカメラ）・`ptz`（`"relative"`＝RelativeMove・ContinuousMove・AbsoluteMove ができる／`"continuous"`＝ContinuousMove だけ／省けば、首振りできず、ONVIF でもない） |
| `FakeSwitchEntity` | 照明かスイッチ 1 つ: `entityId`（`light.*` か `switch.*`。ドメインで、照明かスイッチかが決まる）・`name`・`state`（`on`・`off`・`unavailable` など。省けば `off`） |
| `DEFAULT_SWITCHES` | `switches` を省いた時の物: `light.fake_lamp`（「照明（作り物）」。点いている）。前は、いつもあるエンティティだった（カメラだけを選び出しているかを確かめるため） |
| `FakeDevice` | HA の機器（デバイスの登録簿の 1 つ）: `id`・`name`・`nameByUser`・`manufacturer`・`model`・`entryType`（`"service"`＝天気などのサービス）・`disabled`・`entityIds`・`disabledEntityIds` |
| `FakeWeatherEntity` | 天気 1 つ（`weather.*`）: `entityId`・`name`・`condition`（状態。省けば `sunny`。`unavailable` もできる）・`temperature`（省けば 15）・`daily`・`hourly`（省けば、いまから数えた決まった予報。`null` は、出せない天気）・`twiceDaily`（昼と夜。省けば、出せない） |
| `FakeFeed`・`FakeFeedEntry` | ニュースのフィード 1 つ（feedreader の連携）: `entityId`（`event.*`）・`name`・`url`（機器の `configuration_url` と、知らせの `feed_url`）・`entries`（初めからある記事。新しい順。省けば無い）・`state`（`unavailable` もできる）。記事は `title`・`summary`・`source`・`published`・`link` |
| `FakeForecast`・`FakeSun` | 予報の 1 つ（本物の `weather.get_forecasts` の答えと同じ形。単位は ℃・mm・km/h）・`sun.sun`（`state`・`nextRising`・`nextSetting`） |
| `fakeCameraPicture(options)` | 作り物のカメラの 1 枚（PNG の中身）。1 色の地（`color`）に、四角（`box`。場所と大きさは、絵に対する割合 0〜1）を 1 つ置ける。大きさは、省けば 64×36。`setCameraSnapshot` に渡す。色の違う絵は、絵の特徴も違うので、「車がある時」「ない時」を、色で作り分けられる。型は `FakeCameraPictureOptions`・`FakeColor`（`[r, g, b]`） |
| `FakeIceCandidate`・`FakeServiceCall`・`FakeWebRtcSession` | ICE の候補・呼ばれたサービス・WebRTC のつなぎの記録の型 |
| `FAKE_HA_VERSION` | 名乗る HA の版（`2026.11.0`） |
| `FAKE_PROFILE_TOKEN` | 首振りできるカメラの、ただ 1 つの profile の token（`profile_1`） |
| `CANNED_ANSWER`・`CANNED_CANDIDATE` | 映す側のページが無い時に返す、決まった answer と候補（中身は飾り。ブラウザには渡せない） |

### 応える口（本物の HA の、どこを持っているか）

HTTP と WebSocket:

| 口 | すること |
| --- | --- |
| `GET /api/websocket`（WebSocket） | HA の WebSocket の API。下の命令に応える |
| `GET /api/diagnostics/config_entry/<id>`（REST） | 設定（config entry）の診断。`Authorization: Bearer <token>` が違えば 401、`denyDiagnostics` なら 403、無い設定は 404。首振りできるカメラについて、本物の HA の ONVIF の連携の診断と同じ形（profile の `ptz.continuous`・`relative`・`absolute`）を返す。`host`・`username`・`password` は、本物と同じく `**REDACTED**` |
| `GET /api/camera_proxy/<エンティティの id>`（REST） | カメラの、いまの 1 枚。`Authorization: Bearer <token>` か、カメラのアクセストークン（`?token=`）で通る。違えば 401、無いカメラは 404、使えない（`unavailable`）カメラは 503、絵を出せない事にしてあれば 500。返す絵は、`setCameraSnapshot` で決めた物（決めていなければ、灰色の PNG）。`content-type` は、中身で決める |
| `GET /peer` | 映す側のページ（HTML） |
| `GET /peer/ws`（WebSocket） | 映す側のページと、作り物の HA の間の口（HA には無い、作り物だけの物） |
| ほか | 404 |

WebSocket の命令（`/api/websocket`）:

| 命令 | 応え方 |
| --- | --- |
| 認証（`auth_required` → `auth` → `auth_ok`／`auth_invalid`） | トークンが `options.token` と同じなら通す。違えば `auth_invalid` を送って閉じる |
| `supported_features`・`ping` | 結果 `null`／`pong` |
| `subscribe_entities` | 初めに全部（カメラ・照明とスイッチ・天気・`sun.sun`・フィードの `event.*` と、いつもあるエンティティ `sensor.fake_temperature`）を、本物と同じ縮めた形（`a`＝足した）で送り、後は違いだけ（`c`＝変わった・`r`＝消えた）を送る |
| `subscribe_events`・`unsubscribe_events` | 知らせの購読。登録簿の `device_registry_updated`・`entity_registry_updated` を、変わった 1 つごとに送る（`action` は `create`・`update`・`remove`。`update` の `changes` には、前の値）。`feedreader` は、`publishFeed` の記事ごとに 1 つ（本物と同じく、feedparser の記事に `feed_url` を付けた形）。`denyFeedreaderEvents` なら、`feedreader` の購読だけを `unauthorized` で断る |
| `config/device_registry/list`・`config/entity_registry/list` | 機器とエンティティの登録簿（本物と同じ形）。`denyRegistry` なら `unauthorized` で断る。首振りできるカメラは、`platform` が `onvif`、`unique_id` が `<MAC>#profile_1`、`config_entry_id` が付く。フィードは、本物の feedreader と同じく、エンティティの `platform` が `feedreader`、機器（`feed-<名前>`。サービス）の `configuration_url` がフィードの URL |
| `get_config` | HA の設定。comu が読むのは `time_zone`（`options.timeZone`）だけ。ほかは、形を保つための決まった値（作り物の家。緯度・経度は東京の都庁のあたり） |
| `camera/capabilities` | `frontend_stream_types`（`web_rtc` か `hls`）・`two_way_audio: false` |
| `camera/webrtc/get_client_config` | `iceServers` は空・`getCandidatesUpfront: false` |
| `camera/webrtc/offer` | 本物と同じ順で送る: 結果 → `session` → `answer` → `candidate`。無いカメラは `not_found`、WebRTC で映せないカメラは `webrtc_offer_failed` で断る |
| `camera/webrtc/candidate` | api から届いた候補を、記録して、映す側のページへ渡す。知らないつなぎは `not_found` |
| `call_service` | あるのは `onvif.ptz` と `weather.get_forecasts` と、照明とスイッチ（`light`・`switch` の `turn_on`・`turn_off`・`toggle`）だけ（ほかは `not_found`＝`service_not_found`）。照明とスイッチは、`service_data` の鍵を、本物の決まり（スイッチは target のほかに何も取らない。照明の `turn_on` は `brightness` など、`turn_off` は `transition`・`flash`）で確かめ、余計な鍵は `invalid_format` で断る。本物と同じく、ほかのドメインの物・無い物・使えない（`unavailable`）物は、黙って飛ばして成功を返す。状態を変えたら、その知らせ（エンティティの購読）を送ってから、結果（`{ context }`）を返す（本物も、この順で届く）。`onvif.ptz` は、`service_data` を、本物の HA の決まり（`pan`・`tilt`・`zoom`・`move_mode` の選べる値、`distance`・`speed`・`continuous_duration` は 0〜1、余計な鍵は断る）で確かめる。`weather.get_forecasts` は、本物と同じく `return_response: true` が要り、`type`（`daily`・`hourly`・`twice_daily`）を確かめ、`{ context, response: { <エンティティ>: { forecast } } }` を返す（無い天気・出せない種類は `home_assistant_error`）。呼ばれた物は、断った物も記録に残す |
| ほか | `unknown_command` |

フィードの `event.*` の属性は、本物と同じく `event_types: ["feedreader"]`・`event_type` と、いちばん新しい記事の `title`・`link`・`description`・`content`。状態は、いちばん新しい記事が来た時（記事が無ければ `unknown`）。

照明の属性は、本物の、点ける・消すだけの照明と同じ（`supported_color_modes: ["onoff"]`・`color_mode`（点いている時だけ `onoff`）・`friendly_name`・`supported_features: 0`）。スイッチは `friendly_name` だけ。照明とスイッチは、エンティティの登録簿にも入る（`platform: "fake"`。機器の `entityIds` に書けば、その機器の物）。

カメラの属性は、本物と同じ物を入れてある（`access_token`・`entity_picture`・`friendly_name`・`supported_features`・`frontend_stream_type`）。api が、これを外へ出さないことを確かめるため。

### 試験が HA を変える口（`FakeHomeAssistant`）

| 名前 | すること |
| --- | --- |
| `url`・`port`・`peerUrl` | HA の URL（`http://127.0.0.1:<port>`。api の `HOME_ASSISTANT_URL` に渡す）と、映す側のページの URL |
| `setCameras(cameras)` | カメラを入れ替える。購読している相手へ、違いだけを送る |
| `setDevices(devices)` | 機器を入れ替える。登録簿の知らせを送る |
| `setSwitches(switches)` | 照明とスイッチを入れ替える（状態も、渡した物にする。省いた物は `off`）。購読している相手へ、違いだけを送り、登録簿の知らせも送る |
| `switches()` | いまの照明とスイッチ（`{ entityId, name, state }` の写し。入れた順） |
| `setState(entityId, state)` | カメラ・照明とスイッチ・天気・フィードの状態を変える（`unavailable`・`streaming`・`on`・`rainy` など） |
| `setWeathers(weathers)`・`setSun(sun)` | 天気・日の出と日の入りを入れ替える（`null` は、無くす）。購読している相手へ、違いだけを送る |
| `setFeeds(feeds)` | ニュースのフィードを入れ替える（エンティティと機器。登録簿の知らせも送る） |
| `publishFeed(entityId, entries)` | HA の feedreader が、フィードに新しい記事を見つけた事にする（新しい順）。記事ごとに `feedreader` の知らせを送り、エンティティの状態と属性を、いちばん新しい記事にする |
| `rotateAccessTokens()` | カメラのアクセストークンを新しくする（本物は、5 分ごとにする。属性だけが変わる） |
| `setCameraSnapshot(entityId, image)` | カメラの 1 枚（`camera_proxy` が返す絵）を決める。JPEG か PNG の中身を渡す（作り物の絵は `fakeCameraPicture`）。`null` は、絵を出せない事にする（500） |
| `clearCameraSnapshots()` | 決めた 1 枚を、全部忘れる（どのカメラも、灰色の絵に戻る）。頼まれた記録も、空にする |
| `snapshotRequests()` | 1 枚を頼まれたカメラ（エンティティ。断った物も。頼まれた順） |
| `serviceCalls()`・`clearServiceCalls()` | 呼ばれたサービスの記録と、その片付け |
| `failServices(on)` | true の間、サービス（`onvif.ptz`・`weather.get_forecasts`・照明とスイッチの `turn_on` など）を `home_assistant_error` で断る（照明とスイッチの状態は、変えない） |
| `sessions()`・`openSessions` | WebRTC のつなぎの記録（閉じた物も）と、開いている数 |
| `failSession(sessionId, message?)` | HA の側でカメラが止まったことにする（相手へ `error` を送り、映す側のページのつなぎを閉じる） |
| `connections`・`peers` | 認証を通った相手（api）の数・つないでいる映す側のページの数 |
| `dropConnections()` | 相手の WebSocket を全部切る（つなぎ直しを試す時） |
| `stop()` | 止める |

## 動き

### 映像が流れるまで（e2e）

```mermaid
sequenceDiagram
  participant S as 画面（試験のブラウザ）
  participant A as e2e の api
  participant H as 作り物の HA
  participant P as 映す側のページ（/peer）
  P->>H: /peer/ws につなぐ
  S->>A: POST /api/cameras/:id/webrtc（offer）
  A->>H: camera/webrtc/offer
  H->>P: offer
  P->>H: answer（すぐ）・candidate（見つかるたび）
  H->>A: session → answer → candidate
  A->>S: NDJSON（answer・candidate）
  P-->>S: 映像（WebRTC。直に）
```

- 映す側のページは、320×180 の canvas に、色の変わる地・横へ動く棒・時刻を描き（66 ms ごと。後ろに回っても描き続けるように、`requestAnimationFrame` でなく時計で描く）、`captureStream(15)` の映像を送る。
- ページが 2 つ以上つないでいれば、いちばん後からつないだページへ渡す。
- **ページが開いていなければ**、HA は、決まった答え（`CANNED_ANSWER`・`CANNED_CANDIDATE`）を返す。映像は流れないが、api の取り次ぎだけを確かめるには足りる（api の試験は、この形）。
- つなぎが閉じる（api が購読をやめた・api とのつながりが切れた）と、ページへ `close` を送り、ページが `RTCPeerConnection` を閉じる。
- ページは、`window.fakeCamera`（`connected`・`sessions`・`total`・`connectedSessions`）と、画面の字に、様子を出す。HA とのつながりが切れると、1 秒おきにつなぎ直す。

### どこで起こすか

| 所 | 起こし方 | ポート・トークン |
| --- | --- | --- |
| 自分の試験（`src/index.test.ts`） | 試験ごとに `startFakeHomeAssistant` | 空いている所・試験専用のトークン |
| api の試験の準備（`apps/api/test/setup.ts`） | 試験を回す時に 1 度（カメラも機器も無い。照明は `light.fake_lamp` だけ）。`app.ts` を通す試験の api は、ここへつなぐ（`src/switches.acceptance.test.ts` が、この照明を使う。`src/car.acceptance.test.ts` は、`test/home-assistant.ts` の `testHomeAssistant()` で受け取って、カメラを足し、カメラの 1 枚を決め、終わりに戻す） | 空いている所・試験専用のトークン |
| api の `homeassistant` の試験（`apps/api/src/modules/homeassistant/home-assistant.test.ts`） | 試験ごとに `startFakeHomeAssistant` | 空いている所・試験専用のトークン |
| e2e（`apps/web/e2e/stack/support.ts`） | 一式を起こす時に 1 度。e2e の api は、環境変数 `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` で、ここへつなぐ | 3103 番（`127.0.0.1`）。値は `apps/web/e2e/stack/env.ts` の `FAKE_HOME_ASSISTANT` |

e2e の中身（`FAKE_HOME_ASSISTANT`）: カメラは 3 台 — `camera.living_room`（「リビングのカメラ」。首振りでき、元の向きへも戻せる＝`ptz: "relative"`）・`camera.entrance`（「玄関のカメラ」）・`camera.old_camera`（「古いカメラ」。WebRTC で映せず、首振りは `continuous` だけ）。照明とスイッチは 2 つ — `light.living_room`（「リビングの照明」）・`switch.fan`（「扇風機」）。どちらも初めは消えていて、それぞれ同じ名前の機器にある。機器は 8 つ（カメラの機器 2 つ・照明の機器 1 つ・スイッチの機器 1 つ・カメラも照明もスイッチも無い機器 2 つ＝温度計・玄関のセンサー・サービス 1 つ・止めてある機器 1 つ）。天気は 2 つ — `weather.chiba`（「千葉」）・`weather.backyard`（「庭の観測所」。使えない＝`unavailable`）。試験ごとの片付け（`/reset`）で、カメラ・照明とスイッチ（消えている形）・機器・天気を初めの形に戻し、サービスの記録を空にし、決めたカメラの 1 枚を忘れる（`clearCameraSnapshots`）。

e2e の試験は、作り物の HA を、片付けの口（`http://127.0.0.1:3102`）越しに変える: `/home-assistant`（様子）・`/home-assistant/switches`（照明とスイッチの、いまの状態）・`/home-assistant/state`（カメラ・照明・スイッチの状態を変える）・`/home-assistant/snapshot`（カメラの 1 枚を決める。本文は `{ entityId, picture }`。`picture` は `fakeCameraPicture` に渡す物か、`null`＝出せない）・`/home-assistant/service-calls`・`/home-assistant/fail-services`・`/home-assistant/fail-sessions`。呼ぶのは `apps/web/e2e/support.ts` の `setHomeAssistantCameraState`・`setCameraSnapshot`・`failHomeAssistantSessions`・`openCameraPeer` など。

このパッケージそのものは、環境変数を読まない。

## 決まりと、その訳

- **本物の HA の形と順番に合わせる。** api は、公式のライブラリでつなぐので、形がずれると、試験は通るのに本物で動かない、という事が起きる。登録簿・診断・知らせ・`onvif.ptz` の答えは、本物の HA の形を写してある（コードの中の説明に「本物の HA と同じ」とある所）。例: 本物は、`RelativeMove`・`AbsoluteMove` に `speed` が無いと、カメラへ送る前に HA の中でしくじる（HA 2026.11 で確かめた、とコードにある）ので、作り物も同じに `unknown_error` で断る。
- **本物と同じく、首振りできないカメラへの `onvif.ptz` にも、成功を返す**（本物は、ログに書くだけ）。「首振りできるか」は、api が、登録簿と診断から自分で見分ける。
- **本物と同じく、使えない・無い照明とスイッチへの `turn_on`・`turn_off` にも、成功を返す**（何も変えない）。「使えるか」は、api が、一覧から自分で見分けて、頼む前に断る。
- **照明とスイッチの状態の知らせは、サービスの答えより先に送る**（本物の HA も、サービスの中で状態を書き、その知らせを、答えより先に送る）。api は、答えを受けた時に、もう新しい様子を持っている、という事に頼っている。
- **つながりが切れたら、その相手の購読を全部忘れる**（本物の HA と同じ）。WebRTC のつなぎも閉じる。
- **`hostname` は、言わなければ `127.0.0.1`。** 試験の物を、LAN に出さない。
- **api は、作り物のための近道を持たない。** e2e の api も、ふつうの環境変数（`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN`）でつなぐだけ。
- **e2e で映像を確かめる時は、先に `openCameraPeer` を呼ぶ。** 開いていないと、決まった answer が返り、画面は映らない。
- コンテナの中の Chromium は、`--disable-features=WebRtcHideLocalIpsWithMdns` が無いと、WebRTC の相手への道が見つからない（e2e の `MEDIA_BROWSER_ARGS`）。

## 試験

`src/index.test.ts`（`bun test`。公式の `home-assistant-js-websocket` をつないで確かめる）:

- 認証（正しいトークンは通り、HA の版を名乗る。間違いは断る）・知らない命令
- エンティティの購読（全部 → 違いだけ）・カメラのできること・WebRTC の設定
- 登録簿（機器が無い時・本物の形・`denyRegistry`・`setDevices` の知らせ）
- 首振り（登録簿で ONVIF のカメラになる・診断の形・診断の 401／404／403・`setCameras` での知らせ・`call_service` の答えと記録・断る時）
- カメラの 1 枚（`camera_proxy` が、決めた絵を返す・トークンが無ければ 401・無いカメラは 404・出せない時は 500）
- 照明とスイッチ（省けば `light.fake_lamp` だけ・本物の形でエンティティと登録簿に出る・`setSwitches`・`setState` の知らせ・`turn_on`・`turn_off`・`toggle` で変わり、知らせが答えより先に届く・ほかのドメイン／無い物／使えない物は黙って飛ばす・無いサービス・形の違う `service_data`・`failServices` は断り、状態を変えない）
- 天気（エンティティと `sun.sun` が出る・`setWeathers` の知らせ・`get_config`・`weather.get_forecasts` の答えと、`return_response` が無い・無い天気・出せない種類を断る）
- ニュース（フィードのエンティティ・機器・登録簿が本物の形・`publishFeed` で知らせとエンティティが変わる・`denyFeedreaderEvents` で購読を断る）
- WebRTC（ページが無い時の決まった答え・購読をやめると閉じる・無いカメラ／映せないカメラ・`failSession`・ページがある時の取り次ぎ）
- `dropConnections`（つなぎが閉じ、ライブラリがつなぎ直す）・`stop`

回し方: `bun run test`（全部）か、`packages/fake-home-assistant` で `bun test`。

## つながり

- [homeassistant](../api/modules/homeassistant.md) — api の、HA とのつながり（ここを相手に試す）
- [cameras](../api/modules/cameras.md) — 部屋に置いたカメラ・映像の取り次ぎ・首振り
- [switches](../api/modules/switches.md) — 部屋に置いた照明とスイッチ・点ける・消す
- [car](../api/modules/car.md) — 車が家にあるか（カメラの 1 枚を使う）
- [カメラの映像](../web/cameras.md) — 画面の側の WebRTC
- [画面を通した試験](../web/e2e.md) — `cameras.spec.ts`・`stack/support.ts`・`openCameraPeer`
- [fake-onvif-camera](fake-onvif-camera.md) — 開発の、本物の HA に足す、作り物のカメラ（こちらとは、使う所が違う）
- [開発環境](../operations/devcontainer.md) — 開発の本物の HA と go2rtc

## まだの事

- **Home Assistant を、comu に必ず要る物にし、ニュースなども HA を窓口にして取る**（2026-12-01 に決まった → [開発計画](../plan.md#9-決まったこと決めてほしいこと)）。天気（`weather.*`・`sun.sun`・`weather.get_forecasts`・`get_config`）とニュース（feedreader の `event.*`・`feedreader` の知らせ）は足した。HA が必ず要る物になったので、api の試験の準備（`apps/api/test/setup.ts`）も、何も無い作り物の HA を起こす。地震の知らせは、HA を通さない（タブレットのアプリが直に受け取る。同じ 9 章）。
- 音（`two_way_audio`）・ズーム・プリセットは無い（`onvif.ptz` の `zoom`・`preset` は、形を確かめるだけで、何も動かない）。
- 映す側のページは 1 つの絵しか送らない。どのカメラの offer にも、同じ絵で答える。
