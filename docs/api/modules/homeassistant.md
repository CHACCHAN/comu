# homeassistant（`apps/api/src/modules/homeassistant/`）

> api と Home Assistant（HA）のつながり。HA に触るのは、このモジュールだけ。
> HTTP の道も、テーブルも持たない。ほかのモジュールは、ここが返す物を、自分の `ports.ts` を通して使う。

## 役目

受け持つ事:

- HA の WebSocket の API に、公式のライブラリ `home-assistant-js-websocket` でつなぎ、つなぎ続ける。
- HA にあるカメラ（`camera.*` のエンティティ）の一覧を持つ。名前・使えるか・首振りできるか・元の向きへ戻せるか、だけにして渡す。
- HA にある機器（デバイスの登録簿）の一覧を持つ。
- HA にある照明とスイッチ（`light.*`・`switch.*` のエンティティ）の一覧を持つ。名前・使えるか・点いているか、だけにして渡す。点ける・消すを、HA のサービス（`light.turn_on`・`switch.turn_off` など）に頼む。
- 画面の offer で、HA の WebRTC のつなぎ（`camera/webrtc/offer`）を始め、answer と候補を渡し、閉じる。
- 首振りを、HA のサービス `onvif.ptz` に頼む。
- カメラの、いまの 1 枚（止まった絵）を、HA の REST（`camera_proxy`）から取って渡す（`cameraSnapshot`。`car` が、車が家にあるかを見るのに使う）。
- HA にある天気（`weather.*` のエンティティ）の一覧を持ち、頼まれた天気の、いまの様子と予報（`weather.get_forecasts`）と日の出・日の入り（`sun.sun`）を、単位をそろえて渡す。
- HA にあるニュースのフィード（feedreader の連携の `event.*` のエンティティ）の一覧を持ち、HA が届けた記事を、決めた所だけにして渡す（`onHeadlines`）。
- つながり・カメラ・機器・天気・フィードの一覧が変わった時に、聞いている側（`onChange`）へ知らせる。照明とスイッチ（点いているか）は、別の知らせ（`onSwitchesChange`）で知らせる。

受け持たない事:

- comu の「部屋に置いたカメラ」（`cameras` テーブル）と、HTTP の道。これは [cameras](cameras.md)。部屋に置いた照明とスイッチ（`switches` テーブル）は [switches](switches.md)。
- 画面へ知らせる事。このモジュールは `platform/events` に何も出さない。`cameras` が `onChange` を聞いて `cameras.changed` を、`switches` が `onSwitchesChange` を聞いて `switches.changed` を出す。
- 映像そのもの。HA（go2rtc）から画面へ、直に流れる。
- カメラ・照明・スイッチ・天気・フィードを HA に足す事。HA の画面でする。
- 照明の明るさ・色。いまは、点ける・消すだけ。
- 天気を、画面に渡す形（WMO の番号・日ごと・時間ごと）に直す事・覚えておく事。届いた記事を、見出しの形に直す事・覚えておく事。[home](home.md) がする。

いま HA から取っているのは、カメラ・機器・照明とスイッチ・天気・ニュース。地震は、HA を通さない（[home](home.md)。下の「まだの事」）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createHomeAssistant`・`HomeAssistantError`・型 `HomeAssistantOptions` と、`types.ts` の型（`HomeAssistant`・`HomeAssistantCamera`・`HomeAssistantDevice`・`HomeAssistantErrorCode`・`HomeAssistantWeatherSource`・`HomeAssistantForecast`・`HomeAssistantForecastEntry`・`HomeAssistantFeed`・`HomeAssistantHeadline`・`HomeAssistantSwitch`・`WebRtcEvent`・`WebRtcSession`）を出す。 |
| `home-assistant.ts` | 中身。`createHomeAssistant(options)` が、つなぎ続ける・一覧を作る・首振りを見分ける・WebRTC のつなぎを取り次ぐ・予報を尋ねる・点ける・消す。HA のつなぎ（ライブラリの関数）を使うのは、このファイルだけ。 |
| `weather.ts` | 天気のエンティティと `weather.get_forecasts` の答えを、外へ渡す形に直す（`weatherSourcesOf`・`forecastKindsOf`・`currentOf`・`sunOf`・`forecastEntriesOf`）。単位を ℃・mm・m/秒にそろえる。 |
| `news.ts` | feedreader のフィードと記事を、外へ渡す形に直す（`isFeed`・`newsFeedsOf`・`headlineOfEntity`・`headlineOfEvent`・`feedUrlsOf`）。 |
| `types.ts` | 外へ出す型。HA のライブラリの型は、ここには出さない（ほかのモジュールが、ライブラリに頼らないように）。 |
| `home-assistant.test.ts`・`weather.test.ts`・`news.test.ts` | 試験。相手は、作り物の HA（`packages/fake-home-assistant`）と、字だけ。 |

## 外との約束

### `createHomeAssistant(options)` が返す物（型 `HomeAssistant`）

`options` は `{ url?, token?, retryMs?, registryDelayMs? }`。後ろの 2 つは、試験で速く回すための物。
`apps/api/src/app.ts` が、`env.HOME_ASSISTANT_URL` と `env.HOME_ASSISTANT_TOKEN` を渡して 1 つ作り、`cameras` の ports（`createCameras({ homeAssistant })`）と `home` の ports（`createHome({ homeAssistant, … })`）に、そのまま渡す。`switches` の ports（`createSwitches`）には、`status`・`switches()`・`turn` と、`onChange` として `onSwitchesChange` を渡す。作った時に、つなぎ始める。止めるのは `stopApp` の `homeAssistant.stop()`、また始めるのは `startApp` の `homeAssistant.start()`（止めた後だけ働く。試験）。

| 物 | すること |
| --- | --- |
| `status` | いまのつながり（`HomeAssistantStatus`。`packages/shared/src/cameras.ts`） |
| `cameras()` | HA にあるカメラ（`HomeAssistantCamera`: `entityId`・`name`・`available`・`panTilt`・`panTiltHome`）。名前の順。つながっていない間は、最後に知っていた物。初めは空。呼ぶたびに、写しを返す |
| `devices()` | HA にある機器（`HomeAssistantDevice`: `id`・`name`・`manufacturer`・`model`・`cameraEntityIds`・`switchEntityIds`）。名前の順。登録簿を読めない時は空 |
| `switches()` | HA にある照明とスイッチ（`HomeAssistantSwitch`: `entityId`・`name`・`available`・`on`）。名前の順。つながっていない間は、最後に知っていた物。初めは空。呼ぶたびに、写しを返す |
| `onSwitchesChange(listener)` | `status` か、照明とスイッチの一覧（増減・名前・使えるか・点いているか）が変わった時に呼ぶ。`onChange` とは別。返る関数で、やめる |
| `turn(entityId, on)` | 点ける（true）・消す（false）。HA が受け取るのを待つ。断る時は `HomeAssistantError`（下の「照明とスイッチ」） |
| `weatherSources()` | HA にある天気（`HomeAssistantWeatherSource`: `entityId`・`name`・`available`）。名前の順。つながっていない間は、最後に知っていた物 |
| `weatherForecast(entityId)` | その天気の、いまの様子と予報（`HomeAssistantForecast`: `entityId`・`name`・`timeZone`・`current`・`daily`・`hourly`・`sun`）。頼むたびに HA に尋ねる（覚えておくのは `home`）。出せない時は `HomeAssistantError` |
| `newsFeeds()` | HA にあるニュースのフィード（`HomeAssistantFeed`: `entityId`・`name`・`available`）。名前の順。つながっていない間は、最後に知っていた物 |
| `onHeadlines(listener)` | 記事が届いたら呼ぶ（`HomeAssistantHeadline[]`: `feedEntityId`・`title`・`description`・`source`・`publishedAt`。リンクは無い）。返る関数で、やめる（下の「ニュース」） |
| `onChange(listener)` | `status` か、カメラの一覧か、機器の一覧か、天気の一覧か、フィードの一覧（増減・名前・使えるか）が変わった時に呼ぶ。天気の様子（晴れ・気温）や、フィードの記事が変わっただけでは呼ばない。照明とスイッチが変わっただけでも呼ばない（`onSwitchesChange`）。返る関数で、やめる |
| `startWebRtc(entityId, offer, onEvent)` | WebRTC のつなぎを始める。`onEvent` に `WebRtcEvent` が届く。返る `WebRtcSession` の `close()` で閉じる。始められない時は `HomeAssistantError` |
| `panTilt(entityId, direction)` | 首振り。`direction` は `left`・`right`・`up`・`down`・`home`。動かせない時は `HomeAssistantError` |
| `cameraSnapshot(entityId)` | カメラの、いまの 1 枚（`Uint8Array`。HA が出した画像のまま＝ふつうは JPEG。形は決めていないので、受けた側が中身で見分ける）。取れない時は `HomeAssistantError`（下の「カメラの 1 枚」） |
| `start()` | `stop()` の後に、また、つなぎ始める。初めのつなぎを試し終えるまで待つ（つながらなければ、つなぎ直し続ける）。止めていなければ、何もしない |
| `stop()` | つながりを閉じ、つなぎ直しもやめる。開いている WebRTC のつなぎは、`error` で終わる |

`status` の値:

| 値 | いつ |
| --- | --- |
| `unconfigured` | URL かトークンが無い。つながない |
| `connecting` | 作った直後。初めてつなぎに行っている |
| `connected` | つながっている |
| `auth_failed` | HA に、トークンを断られた。間を空けて、試し続けている |
| `unreachable` | 届かない・切れた。つなぎ直し続けている（URL とトークンを入れてあれば、`stop()` の後も、この値） |

`HomeAssistantError` の `code`（`HomeAssistantErrorCode`）:

| code | いつ |
| --- | --- |
| `home_assistant_unavailable` | つながっていない（`status` が `connected` でない）・つなぎを始める途中で切れた |
| `camera_not_in_home_assistant` | カメラの一覧に、そのエンティティが無い |
| `camera_stream_failed` | HA が offer を断った・10 秒たっても答えない |
| `camera_cannot_pan_tilt` | そのカメラは首振りできない・`home` なのに、元の向きへ戻せない |
| `camera_pan_tilt_failed` | HA が首振りを断った・10 秒たっても答えない・途中でつながりが切れた |
| `camera_snapshot_failed` | HA が、カメラの 1 枚を出せない（200 でない・10 秒たっても答えない・空・16 MB より大きい） |
| `weather_not_in_home_assistant` | 天気の一覧に、そのエンティティが無い |
| `weather_forecast_failed` | HA が予報を断った・10 秒たっても答えない |
| `switch_not_in_home_assistant` | 照明とスイッチの一覧に、そのエンティティが無い（カメラなど、照明でもスイッチでもない物も） |
| `switch_failed` | その照明・スイッチが、HA で使えない（`available` が false）・HA が断った・10 秒たっても答えない |

`WebRtcEvent`（`onEvent` に届く物）:

- `{ type: "answer", answer }` — HA の answer（SDP）。
- `{ type: "candidate", candidate }` — HA の側の ICE の候補（`iceCandidateSchema` で確かめた物）。
- `{ type: "error", code, message }` — HA が途中で終えた・つながりが切れた・`stop()` した。この後は、何も届かない。`code` は、HA の言った code（無ければ `camera_stream_failed`）か、`home_assistant_disconnected`。

### HA に送る物・HA から受ける物

| 何を | HA のどこ | 使い方 |
| --- | --- | --- |
| つなぐ・名乗る | WebSocket の API。`createConnection({ auth: createLongLivedTokenAuth(url, token), setupRetry: 0 })` | トークンは、HA の「長期間有効なアクセストークン」 |
| エンティティの状態 | ライブラリの `subscribeEntityStates`（HA の `subscribe_entities`） | `camera.` で始まる物だけを、カメラの一覧にする。`light.`・`switch.` で始まる物を、照明とスイッチの一覧にする。使うのは `entity_id`・状態・`friendly_name` だけ |
| 機器の登録簿 | `config/device_registry/list` | 機器の一覧（`id`・`name_by_user`・`name`・`manufacturer`・`model`・`entry_type`・`disabled_by` だけを読む） |
| エンティティの登録簿 | `config/entity_registry/list` | どの機器に、どのカメラ・照明・スイッチがあるか（`entity_id`・`device_id`・`disabled_by`）と、ONVIF のカメラか（`platform`・`config_entry_id`・`unique_id`） |
| 登録簿が変わった知らせ | `subscribe_events` で `device_registry_updated` と `entity_registry_updated` | 来たら、登録簿を読み直す |
| ONVIF の連携の診断 | REST の `GET <url>/api/diagnostics/config_entry/<config entry の id>`（`Authorization: Bearer <トークン>`） | カメラのプロファイルの PTZ（`relative`・`continuous`・`absolute`）と、機器の `capabilities.ptz` だけを読む |
| WebRTC のつなぎ | `camera/webrtc/offer`（`entity_id`・`offer`）を購読する | 届く物の `session`（id を、ログのために覚える）・`answer`・`candidate`・`error`。購読をやめると、HA の側のつなぎも閉じる |
| 首振り | サービス `onvif.ptz`（`callService(conn, "onvif", "ptz", …, { entity_id })`） | 下の「首振り」 |
| カメラの 1 枚 | REST の `GET <url>/api/camera_proxy/<エンティティの id>`（`Authorization: Bearer <トークン>`） | 返った画像を、そのまま渡す。エンティティの `entity_picture`・`access_token` は使わない |
| 点ける・消す | サービス `light.turn_on`・`light.turn_off`・`switch.turn_on`・`switch.turn_off`（`callService(conn, <ドメイン>, <turn_on か turn_off>, undefined, { entity_id })`。`service_data` は送らない） | 下の「照明とスイッチ」 |
| HA の時計 | `get_config`（ライブラリの `getConfig`）。つながるたびに | `time_zone` だけを読む（予報の日付を数える。読めなければ、日本の時計） |
| 天気 | 同じエンティティの購読の、`weather.` で始まる物と `sun.sun` | 一覧は `entity_id`・状態・`friendly_name` だけ。予報を頼まれた時に、その天気の状態・`temperature`・単位（`temperature_unit`・`wind_speed_unit`・`precipitation_unit`）・`supported_features` と、`sun.sun` の状態・`next_rising`・`next_setting` を読む |
| 予報 | `call_service` の `weather.get_forecasts`（`service_data: { type }`・`target: { entity_id }`・`return_response: true`） | 下の「天気」 |
| フィード | 同じエンティティの購読の、`event.` で始まり、属性 `event_types` に `feedreader` がある物 | 一覧は `entity_id`・状態・`friendly_name`。いちばん新しい記事として、属性の `title`・`description`（無ければ `content`）を読む |
| 新しい記事の知らせ | `subscribe_events` で `feedreader`（管理者のトークンが要る） | 記事ごとに 1 つ。`feed_url`・`title`・`summary`（か `description`）・`source.title`・`published`（か `updated`）だけを読む。リンクは読まない |
| フィードの URL | 機器の登録簿の `configuration_url`（feedreader の機器は、フィードの URL を持つ）と、エンティティの登録簿の `platform: "feedreader"`・`device_id` | 知らせの `feed_url` が、どのフィード（`event.*`）の物かを見分ける |

- HA に送るのは、トークン・エンティティの id・画面の offer（SDP）・首振りの向き・予報の種類・点けるか消すか（フィードには、何も送らない。受けるだけ）。家の人や、comu の部屋の事は、送らない。
- HA から受けて持つのは、メモリの中の一覧だけ（DB にも Redis にも置かない）。api を立て直すと、つなぎ直して作り直す。
- **外へ出さない物**: エンティティの属性の全部（`friendly_name` を除く）。本物の HA は、カメラの属性に `access_token` と、それを含む `entity_picture` を入れている。登録簿も、決めた所だけを読み、ほかは捨てる。

## 動き

### つなぎ続ける

```mermaid
stateDiagram-v2
    [*] --> unconfigured: URL かトークンが無い
    [*] --> connecting: URL とトークンがある
    connecting --> connected: つながった
    connecting --> auth_failed: トークンを断られた
    connecting --> unreachable: 届かない
    unreachable --> connected: つながった・つなぎ直した
    unreachable --> auth_failed: トークンを断られた
    auth_failed --> connected: 60 秒ごとに試して、通った
    auth_failed --> unreachable: 届かなくなった
    connected --> unreachable: 切れた
```

1. **URL とトークンが無い時。** URL は、前後の空白と、後ろの `/` を落とす。トークンは、前後の空白を落とす。どちらかが空なら `unconfigured` で、HA には 1 度もつながない。`startWebRtc` と `panTilt` は `home_assistant_unavailable` で断る。api は、ふつうに動く（カメラが足せないだけ）。
2. **初めてつながるまで**（`dial`）は、自分でつなぎ直す。ライブラリの初めのつなぎ直しは使わない（`setupRetry: 0`）。
   - 届かない時: `unreachable` にして、1 秒後にやり直す。失敗するたびに倍にし、30 秒で止める（`RETRY_MS`）。
   - トークンを断られた時（`ERR_INVALID_AUTH`）: `auth_failed` にして、60 秒後にやり直す（`AUTH_RETRY_MS`）。HA の画面で、トークンを作り直すかもしれないから、やめない。
3. **つながった後**（`adopt`）は、ライブラリのつなぎ直しに任せる。
   - `disconnected`: `unreachable` にする。開いていた WebRTC のつなぎを、`error`（`home_assistant_disconnected`）で終える。カメラと機器の一覧は、最後の物を持ったまま。
   - `ready`（つなぎ直せた）: `connected` に戻す。登録簿の知らせを購読し直し、登録簿を読み直す。
   - `reconnect-error`（ライブラリが、つなぎ直すのをやめた）: つながりを捨て、自分でつなぎ直す（トークンを断られたなら 60 秒後、そうでなければ 1 秒後）。
4. `stop()` の後は、何もつながず、何も知らせない。`start()` で、また 1 からつなぐ（`connecting` から。初めのつなぎを試し終えるまで待ってから返る。`app.ts` の `startApp` が、合図＝`realtime` を始める前に待つので、つなぎ直した知らせは、画面へは届かない）。

### カメラの一覧

- エンティティの購読から、`camera.` で始まる物だけを取る（`camerasOf`）。
  - `name`: `friendly_name`。無い・空なら、エンティティの id。
  - `available`: 状態が `unavailable` でも `unknown` でもない。
  - 並びは、名前の順（日本語の並べ方）。同じ名前なら、エンティティの id の順。
- これに、首振りの印（`panTilt`・`panTiltHome`）を付けて、外へ渡す一覧にする（`refreshCameras`）。
- **知らせるのは、外へ渡す一覧が変わった時だけ。** カメラの状態（`idle`・`streaming` など）や、属性が変わっただけでは、知らせない（一覧を字にして、前の物と比べる）。HA は、状態を細かく送ってくるので、そのたびに画面を取り直させないため。

### 機器の一覧

- つながるたび（つなぎ直すたび）に、機器とエンティティの登録簿を読む（`readRegistries`）。
- 登録簿が変わった知らせが来たら、500 ミリ秒（`REGISTRY_DELAY_MS`）待って、まとめて 1 度で読み直す。続けて来る知らせを、何度も読み直さないため。
- 機器（`devicesOf`）: サービス（`entry_type` が `service`。天気・日の出など）と、止めてある機器（`disabled_by` がある）は入れない。名前は、`name_by_user` → `name` → 型番 → id の順で、ある物。`cameraEntityIds` は、その機器の `camera.*` のエンティティ、`switchEntityIds` は `light.*`・`switch.*` のエンティティ（どちらも、止めてある物は入れない。`cameras` が、置けない機器＝`otherDevices` を選ぶのに使う）。
- 読めない時（トークンの利用者に許されていない・古い HA）は、ログに 1 行だけ書き、機器を空にする。つながりは `connected` のまま。カメラは、それでも使える。ただ、どのカメラが ONVIF の物か分からなくなるので、首振りは、全部できない物として扱う。
- 読み直しは、後から読み始めた物の答えだけを使う（`registryReads`）。古い答えが、後から届いて上書きすることは無い。

### 首振りできるかを見分ける

カメラのエンティティには、「首振りできる」とは出ていない。だから、HA の ONVIF の連携の診断から知る。

1. エンティティの登録簿から、ONVIF の連携のカメラ（`platform` が `onvif` の `camera.*`）を選ぶ（`onvifCamerasOf`）。
2. そのカメラの設定（config entry）ごとに 1 度だけ、診断を REST で読む（`readDiagnostics`。待つのは 10 秒まで）。
3. 診断の `data.device.profiles` から、そのカメラのプロファイルを探す。HA の ONVIF のカメラは、プロファイルごとに 1 つのエンティティで、`unique_id` は `<MAC か製造番号>#<プロファイルの token>`。後ろが合う物のうち、いちばん長い token を選ぶ（token に `#` が入っていても合うように）。
4. 動かし方を決める（`panTiltWayOf`）。

| プロファイルの PTZ | `panTilt` | 動かし方 | `panTiltHome` |
| --- | --- | --- | --- |
| `relative` が true | true | `RelativeMove` | `absolute` が true なら true |
| `relative` は無く、`continuous` が true | true | `ContinuousMove` | `absolute` が true なら true |
| どちらも無い・PTZ が無い | false | — | false |
| プロファイルが見つからないが、機器の `capabilities.ptz` が true | true | `RelativeMove`（HA の `onvif.ptz` の初めの動かし方） | false |
| 診断を読めない（401・403・形が違う・届かない） | false | — | false |

- 確かめ直すのは、登録簿を読むたびと、ONVIF のカメラが使えるようになった時（`available` が false から true）。HA の連携がカメラにつながるまでは、診断を読めず、つながっても登録簿は変わらない（知らせが来ない）ので、ここで読み直す。
- 診断は、HA の管理者のトークンでないと読めない。読めない時は、設定ごとに 1 行だけログに書き、首振りできない物として扱う（カメラは使える）。
- **先に見分けておく訳**: HA の `onvif.ptz` は、動かせないカメラでも、ログに書くだけで成功を返す。頼んでから失敗で知る、という形にできない。

### 首振り（`panTilt`）

断る順: つながっていない（`home_assistant_unavailable`）→ 一覧に無い（`camera_not_in_home_assistant`）→ 首振りできない（`camera_cannot_pan_tilt`）→ `home` なのに戻せない（`camera_cannot_pan_tilt`）。

通れば、`onvif.ptz` を、そのエンティティに呼ぶ。渡す物（`panTiltServiceData`）:

| 動かし方 | 渡す物 |
| --- | --- |
| `RelativeMove`（1 歩） | `pan: "LEFT"｜"RIGHT"` か `tilt: "UP"｜"DOWN"`・`move_mode: "RelativeMove"`・`distance: 0.1`・`speed: 0.5` |
| `ContinuousMove`（1 歩） | `pan` か `tilt`・`move_mode: "ContinuousMove"`・`distance: 0.5`（HA は、これを速さにする）・`continuous_duration: 0.3`（秒。HA が、この後で Stop を送る） |
| 元の向き（`home`） | `move_mode: "AbsoluteMove"`・`speed: 1`。**向き（`pan`・`tilt`）は渡さない** |

- `distance: 0.1` は、ONVIF の決まりの空間（端から端が 2）の 5% ほど。1 回押すと、少しだけ動く。
- `RelativeMove` と `AbsoluteMove` には、必ず `speed` を渡す。渡さないと、HA の ONVIF の client が断る（コードの中の覚え書き: HA 2026.11 で確かめた）。
- `home`: HA の `onvif.ptz` の AbsoluteMove は、向きを渡さないと、pan・tilt・zoom を 0（真ん中）にして送る。これを「元の向き」に使っている。遠くから戻ることもあるので、1 歩の時より速くしてある。
- HA の答えを待つのは 10 秒まで（`PAN_TILT_TIMEOUT_MS`）。`ContinuousMove` は、止めるまで HA が答えない。

### カメラの 1 枚（`cameraSnapshot`）

断る順: つながっていない（`home_assistant_unavailable`）→ 一覧に無い（`camera_not_in_home_assistant`）。通れば、REST の `camera_proxy` を、トークンを付けて読む。

- 待つのは 10 秒まで（`SNAPSHOT_TIMEOUT_MS`）。受けるのは 16 MB まで（`SNAPSHOT_MAX_BYTES`）。200 でない・空・大きすぎる・待ちきれない時は、どれも `camera_snapshot_failed`（`message` に、HTTP の番号か訳を残す。返事の中身は読まずに捨てる）。
- 画像の形は、直さない（HA のカメラの連携が出した物のまま）。絵を読む・切る・小さくするのは `vision`。
- WebSocket ではなく REST にした訳: HA の WebSocket の API には、カメラの 1 枚を返す口が無い。トークンは、api の中から HA へ送るだけで、画面には渡さない。
- HA の側の 1 枚は、カメラの連携が決める（ONVIF なら、カメラのスナップショットの口。無ければ、HA が映像から 1 枚を切り出す）。映像のつなぎ（go2rtc）とは別の道。

### 照明とスイッチ（`switches`・`onSwitchesChange`・`turn`）

- 一覧（`switchesOf`）: エンティティの購読から、`light.`・`switch.` で始まる物を取る。
  - `name`: `friendly_name`。無い・空なら、エンティティの id。
  - `available`: 状態が `unavailable` でも `unknown` でもない。
  - `on`: 使えて、状態が `on`。
  - 並びは、名前の順（日本語の並べ方）。同じ名前なら、エンティティの id の順。
- **知らせるのは `onSwitchesChange` だけ。** 一覧（増減・名前・使えるか・点いているか）か、つながり（`status`）が変わった時に呼ぶ。属性（明るさ・色など）が変わっただけでは呼ばない（一覧を字にして、前の物と比べる）。`onChange` を呼ばないのは、`cameras`・`home` が `onChange` を聞いて画面に取り直させるので、点ける・消すたびに、それらまで取り直させないため。
- 点ける・消す（`turn`）。断る順: つながっていない（`home_assistant_unavailable`）→ 一覧に無い（`switch_not_in_home_assistant`）→ HA で使えない（`switch_failed`）。通れば、ドメイン（`light` か `switch`）の `turn_on`／`turn_off` を、そのエンティティに呼ぶ。
  - **使えない物を、頼む前に断る訳**: HA は、使えない物・無い物への `turn_on`・`turn_off` を、黙って飛ばして成功を返す。頼んでから失敗で知る、という形にできない。
  - HA の答えを待つのは 10 秒まで（`TURN_TIMEOUT_MS`）。待ちきれなければ `switch_failed`（その間に切れていれば `home_assistant_unavailable`）。HA が断れば `switch_failed`（HA の code と言葉を、`message` に残す）。途中でつながりが切れたら `home_assistant_unavailable`（点いたかどうかは分からない）。
  - HA は、状態が変わった知らせ（エンティティの購読）を、サービスの答えより先に送る。ライブラリは、届いた順に、その場で一覧を直すので、`turn` が返った時には、`switches()` は、もう新しい（照明が、後から様子を知らせる連携では、知らせが来た時に、`onSwitchesChange` で知る）。

### 天気（`weatherSources`・`weatherForecast`）

- 一覧（`weatherSourcesOf`）: `weather.` で始まるエンティティを、`entityId`・`name`（`friendly_name`。無ければ id）・`available`（状態が `unavailable`・`unknown` でない）にする。名前の順。増減・名前・使えるかが変わった時にだけ、`onChange` を呼ぶ。
- 予報（`weatherForecast`）:
  1. つながっていなければ `home_assistant_unavailable`。一覧に無ければ `weather_not_in_home_assistant`。
  2. `supported_features` のビットで、頼める予報を決める（日ごと＝1・時間ごと＝2・昼と夜＝4）。日ごとが無く、昼と夜がある天気は、昼と夜を頼み、昼を 1 日、続く夜の気温を、その日のいちばん低い気温にする（`forecastEntriesOf`）。
  3. 日ごとと時間ごとを、同時に頼む（`weather.get_forecasts`。それぞれ 10 秒 = `FORECAST_TIMEOUT_MS` まで待つ）。頼めない種類は、空。
  4. 答えの `response.<entity_id>.forecast` から、時の読める予報だけを取り出す。使うのは `datetime`・`condition`・`temperature`・`templow`・`precipitation_probability`・`precipitation`・`wind_speed` だけ。
  5. 単位を、エンティティの属性に合わせて、℃（°F・K から）・mm（in・cm から）・m/秒（km/h・mph・kn・ft/s から）に直す。直せない単位（Beaufort など）は `null`。
- 天気の言葉（`sunny`・`rainy` など）は、そのまま渡す。WMO の番号に直すのは `home`（`home/weather.ts`）。

### ニュース（`newsFeeds`・`onHeadlines`）

ニュースのフィード（RSS・Atom）は、HA の feedreader の連携が読む（HA の画面で、フィードの URL を足す。HA は、1 時間ごとに読む）。フィードごとに、`event.*` のエンティティと、`configuration_url` にフィードの URL を持つ機器（サービス）ができる（HA 2026.11 で確かめた）。

- 一覧（`newsFeedsOf`）: `event.*` のうち、属性 `event_types` に `feedreader` がある物を、`entityId`・`name`（`friendly_name`。無ければ id）・`available`（状態が `unavailable` でない。記事がまだ 1 つも無いフィードは `unknown` で、使える）にする。名前の順。増減・名前・使えるかが変わった時にだけ、`onChange` を呼ぶ。
- 記事は、2 つの道で届き、どちらも `onHeadlines` の相手に渡す:
  1. **HA の知らせ**（`subscribe_events` の `feedreader`）: HA が、フィードに新しい記事を見つけるたびに、記事ごとに 1 つ。中身の `feed_url` を、登録簿から作った「URL → エンティティ」（`feedUrlsOf`）で、どのフィードの物かに直す。分からない物は捨てる。購読は、つながるたびに、自分でし直す（`resubscribe: false`）。**管理者でないトークンでは、HA が断る**。その時は、ログに 1 行だけ書いて（`homeassistant: HA の feedreader の知らせを受けられない（…）。フィードごとに、いちばん新しい記事だけを使う`）、2 の道だけで動く。
  2. **エンティティの状態**: そのフィードの、いちばん新しい記事 1 つ（属性 `title`・`description`）。つながった時と、状態（記事の時）が変わった時に渡す。書いた所と時は無い（`source`・`publishedAt` は `null`）。どのトークンでも読める。
- 決めた所だけを取り出す（`headlineOfEvent`・`headlineOfEntity`）: 見出し（500 字まで）・説明（8000 字まで。HTML のまま）・書いた所（100 字まで）・時（ISO に直す。読めなければ `null`）。**リンクは、渡さない**（壁のタブレットで、外のページは開かない）。形の違う物は、捨てる。
- HA は、古い記事を、後から知らせ直さない。覚えておくのは `home`（Redis）。api が止まっていた間の記事は、2 の道の 1 つのほかは、届かない。

### WebRTC のつなぎ（`startWebRtc`）

1. つながっていなければ `home_assistant_unavailable`。一覧に無ければ `camera_not_in_home_assistant`。
2. `camera/webrtc/offer` を購読する（`resubscribe: false`。つなぎ直した時に、ひとりでに購読し直さない）。HA の結果を待つのは 10 秒まで（`OFFER_TIMEOUT_MS`）。
3. 断られた時は、訳を直して断る（`startErrorOf`）: つながりが切れたなら `home_assistant_unavailable`、そのほか（HA が断った・答えない）は `camera_stream_failed`。待ちきれなかった後で始まった購読は、すぐ閉じる。
4. 始まったら、`WebRtcSession` を返す。**届いた物を `onEvent` に渡し始めるのは、`startWebRtc` が返った後**（それまでに届いた物は、溜めておく）。呼んだ側が、返り値を受け取る前に、物が届かないようにするため。
5. HA から届く物を直す（`receive`）。
   - `session`: id を覚える（ログのため）。外へは渡さない。
   - `answer`: そのまま渡す。
   - `candidate`: `iceCandidateSchema` で確かめて渡す。形の違う物は捨てる。古い HA（2024.11 ごろ）は、候補を文字だけで送るので、`{ candidate, sdpMLineIndex: 0 }` に直す（画面の offer は、映像の 1 本だけ）。
   - `error`: ログに書き、`error` を 1 度だけ渡して、HA の側の購読も閉じる。
6. `close()`: 購読をやめる（HA の側のつなぎも閉じる）。何度呼んでもよい。始めてすぐ閉じれば、溜めていた物も渡さない。
7. HA とのつながりが切れた・`stop()` した時は、開いていたつなぎの全部に、`error`（`home_assistant_disconnected`）を 1 度だけ渡す。つなぎ直しても、前のつなぎは戻らない（HA の側で、もう終わっている）。

## 決まりと、その訳

- **HA に触るのは、このモジュールだけ**（利用者が決めた）。ライブラリも、HA のコマンドの名前も、ここの外には出ない。ほかのモジュールは、`types.ts` の形しか知らない。
- **HA とつなぐのは api だけ。トークンは、画面に渡さない**（利用者が決めた）。
- **トークンを、ログに書かない。** 失敗のログに書くのは、HA の訳（code と言葉）・エンティティの id・設定（config entry）の id まで。試験が、全部のログにトークンが入っていない事を、毎回確かめている。
- **ここから外へ、例外を出さない**（`startWebRtc`・`panTilt`・`weatherForecast`・`turn` が、`HomeAssistantError` で断るのを除く）。HA が無い・届かない・トークンを断られた時も、api は止めない。
- **属性は、外へ出さない。** 名前（`friendly_name`）だけを取り出す。カメラの `access_token` が、一覧の返事に混ざらないようにするため。照明とスイッチも、名前と状態だけ（明るさ・色は読まない）。天気も、決めた所（気温・天気の言葉・降水・風・単位）だけを、決めた形に直して渡す。フィードの記事も、決めた所（見出し・説明・書いた所・時）だけで、リンクは渡さない。
- **登録簿も診断も、読めなくてよい。** 読めなければ、機器は空・首振りはできない、として動き続ける。HA のトークンが管理者の物でない家でも、カメラは映せる。
- **つなぎ直しは、2 段。** 初めてつながるまでは自分で、つながった後はライブラリで。ライブラリは、トークンを断られるとやめるので、その時は、また自分でつなぎ直す。
- 踏みやすい穴:
  - 登録簿の知らせの購読は、ソケットが変わるたびに、自分でし直している（`resubscribe: false`）。ライブラリに任せると、断られた購読が、黙って消える。
  - `cameras()`・`devices()`・`switches()` は、つながっていない間も、最後の一覧を返す。「いま使えるか」は、`status` と合わせて見る（`cameras` の `toCamera`・`switches` の `toSwitch` が、そうしている）。
  - `onvif.ptz` が成功を返しても、カメラが本当に動いたかは、api には分からない（HA は、動かせないカメラでも、成功を返す）。
  - `stop()` の後は、`start()` で、また始められる（`app.ts` の `startApp`。`bun test` は、ファイルをまたいで同じ `app` を使い、受け入れ試験のファイルごとに `stopApp`・`startApp` するため）。止めた時に開いていた WebRTC のつなぎは、戻らない。

## 試験

`home-assistant.test.ts`。相手は、作り物の HA（`@comu/fake-home-assistant` の `startFakeHomeAssistant`。本物と同じ WebSocket の API と、診断の REST を話す）。試験ごとに立てて、止める。DB も Redis も使わない。
つなぎ直しと、登録簿の待ちは、20 ミリ秒にして回す（`retryMs`・`registryDelayMs`）。回し方は、リポジトリの直下で `bun run test`。

| まとまり | 確かめている事 |
| --- | --- |
| つながり | URL かトークンが無ければ、つながず、WebRTC も断る／`camera.*` だけを、名前の順の一覧にし、属性は出さない／一覧とつながりが変わった時にだけ知らせる／知らせた先が失敗しても、ほかの先には知らせる／トークンを断られたら `auth_failed`、HA でトークンが変われば、つながる／HA がまだ起きていなければ `unreachable`、起きたら、つながる／切れても一覧を残し、つなぎ直す／`stop` の後に `start` で、また、つなぐ |
| 機器 | 登録簿から作る（サービス・止めてある機器・止めてあるカメラと照明は入れない。カメラと、照明・スイッチのエンティティを分ける。名前の選び方）／変わった時にだけ、1 度知らせる（続く知らせは、まとめて読む）／登録簿を読めないトークンでも、カメラは使える／つなぎ直すと、読み直し、また購読する／`stop` の後は、読まず、知らせない |
| 照明とスイッチ | `light.*`・`switch.*` だけを、名前の順の一覧にし、属性は出さない／一覧（点いているか・使えるか・名前・増減）とつながりが変わった時にだけ `onSwitchesChange` で知らせ、`onChange` では知らせない（止めた後は、知らせない）／`turn` で `light.turn_on`・`switch.turn_off` を呼び、返った時には一覧も変わっている／無い物・使えない物・つながっていない HA は、頼まずに断る。HA が断ったら `switch_failed` |
| 首振り | 診断のプロファイルに PTZ があれば `panTilt`、AbsoluteMove もあれば `panTiltHome`。動かし方に合わせて `onvif.ptz` を呼ぶ／無いカメラ・つながっていない HA は断る／HA が断ったら `camera_pan_tilt_failed`／診断を読めない時は、首振りできないとし、ログは 1 行だけ／HA で変わった時に知らせる／つなぎ直す・カメラが使えるようになると、確かめ直す |
| カメラの 1 枚 | `camera_proxy` を、トークンを付けて読み、返った画像をそのまま渡す／無いカメラ・つながっていない HA は、頼まずに断る／HA が出せない時は `camera_snapshot_failed` |
| ニュース | feedreader の `event.*` を一覧にし、つないだ時に、フィードごとのいちばん新しい記事を渡す・使えるかが変わったら知らせる／HA の `feedreader` の知らせを、機器の URL でフィードに直して渡す／知らせを断られる（管理者でないトークン）と、いちばん新しい記事だけで動き、ログは 1 行（`news.test.ts` は、知らせの中身の直し方・長さを切る・URL の表の作り方を、字だけで） |
| 天気 | `weather.*` を、名前の順の一覧にする。増減・名前・使えるかが変わった時にだけ知らせる／日ごとと時間ごとを頼み、単位をそろえ、HA の時計と `sun.sun` を添える／時間ごとが無い天気は、日ごとだけ／昼と夜だけの天気は、昼を 1 日に、夜を低い気温に／つながっていない・無い天気は断る（`weather.test.ts` は、単位の直し方と、形の違う答えを、字だけで） |
| WebRTC | answer と候補を、`startWebRtc` が返った後で渡す。`close` で HA の側も閉じる／始めてすぐ閉じれば、何も渡さない／始められない時の訳／途中で HA が断ったら `error` を 1 度だけ／つながりが切れたら `error` を 1 度だけ／`stop` で、全部を終える |

- api の試験の準備（`apps/api/test/setup.ts`）は、何も無い作り物の HA を起こし、`HOME_ASSISTANT_URL` と `HOME_ASSISTANT_TOKEN` を、そこへ向ける（HA は必ず要るので）。ほかの試験の api（`app.ts`）は、そこへつなぐ。
- `cameras`・`switches` の試験は、このモジュールを使わない（ports を、手で書いた代わりにする）。`app.ts` を通した照明の通しは、`src/switches.acceptance.test.ts`（試験の準備の作り物の HA の `light.fake_lamp`）。e2e は、作り物の HA を `apps/web/e2e/stack/support.ts` が立てる。

## つながり

- [cameras](cameras.md)・[switches](switches.md)・[home](home.md)・[car](car.md) — ここを ports で使うモジュール（カメラ・照明とスイッチ・天気とニュース・車が家にあるか＝カメラの 1 枚）
- [api の全体](../README.md) — `app.ts` で作って渡す所・`stopApp`
- [環境変数](../../operations/env.md) — `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN`
- [開発環境](../../operations/devcontainer.md) — 開発の HA（`homeassistant`・`go2rtc`・`camera`）
- [Helm のチャート](../../operations/helm.md) — HA の URL と、Secret のトークン
- [fake-home-assistant](../../packages/fake-home-assistant.md)・[fake-onvif-camera](../../packages/fake-onvif-camera.md)
- [shared](../../packages/shared.md) — `HomeAssistantStatus`・`iceCandidateSchema`・`CameraPanTiltMove`
- [開発計画](../../plan.md) の 7 章「カメラ」

## まだの事

- **HA を、家の外・家の中の物の、ただ 1 つの窓口にする。HA を、comu に必ず要る物にする**（2026-12-01 に、利用者が決めた）。決まった中身は [開発計画](../../plan.md#9-決まったこと決めてほしいこと) の 9 章。
  - 必ず要る物にした（2026-12-02。`HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` が無ければ、api は起きない）。`unconfigured` は、このモジュールを URL 無しで直に作った時（試験）だけになった（形は残してある。`packages/shared` の `HomeAssistantStatus` と、画面の言葉も）。
  - 天気とニュースは、載せ替えた（2026-12-02。HA の `weather.*` と、feedreader のフィードから、管理者が選ぶ）。照明とスイッチも足した（2026-12-02。フェーズ 5）。HA から取っているのは、カメラ・機器・照明とスイッチ・天気・ニュース。
  - **地震の知らせだけは、別**（同じ 2026-12-01 に、利用者が決め直した）。タブレットに固有の機能なので、HA を通さず、タブレットのアプリが、直に受け取る形にする。これも、まだ作っていない（いまは、api の `home` が受けて、タブレットにだけ送っている）。
  - 作る順番は、キオスクとクライアントを分ける（2026-12-01 に始めた）→ HA への載せ替え（天気とニュース・HA を必ず要る物に、は済んだ）。
- 本物の HA とカメラでは、まだ試していない（開発の HA と、作り物の ONVIF カメラで確かめている）。
- 照明とスイッチは、作り物の HA でだけ確かめている（開発の HA には、まだ照明もスイッチも無い。HA の画面で、テンプレートなどの仮の照明を足せば、試せる）。
- 首振りを見分けられるのは、HA の ONVIF の連携で足したカメラだけ。ほかの連携のカメラは、首振りできない物として扱う。ズーム・プリセットは、無い。
