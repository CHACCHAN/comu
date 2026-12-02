# home（`apps/api/src/modules/home/`）

> ホームの画面（家の入口の画面）の配置・設定・写真を持ち、天気予報とニュースの見出し（どちらも Home Assistant から）を渡し、タブレットが受けた地震の知らせを絞って、ほかのタブレットへ配るモジュール。
> 持つテーブルは `home_board` と `home_photos`。api は、家の外へ直にはつながない（地震の知らせ＝P2P地震情報へつなぐのは、タブレット）。

## 役目

受け持つ事:

- ホームの配置（どの面を、ます目のどこに置くか）と設定（天気予報の出どころ・ニュースのフィード・写真を替える間隔・地震の知らせ）を、家じゅうで 1 つ持つ。
- 写真立ての写真（30 枚まで）を持ち、配る。
- 天気予報（Home Assistant の `weather.*`）とニュースの見出し（HA の feedreader が届けた記事。Redis に覚えておく）を、ports を通して受け、画面に渡す形にして返す。
- タブレットが P2P地震情報から受けて渡した知らせ（`POST /quake`）を、家の設定で絞り、同じ物を 1 度だけにして `home.alert` で知らせる。タブレットに、つなぐ口（`GET /quake`）を教える。
- 配置・設定・写真が変わったら、`home.changed` を知らせる。

受け持たない事:

- 面の中身の見た目（時計・天気の絵・広げた面）。画面の側（[両方が使う面](../../web/screens.md)）がする。時計と「いまの様子」には、home の道は無い（画面が、自分の時計と、ほかの api の一覧から作る）。
- 地震の知らせを、誰の画面へ届けるか。届けるのは `realtime` で、**端末トークンでつないだ画面（タブレット）にだけ送る**。
- 地震の音のファイル。`sounds` の持ち物（家の音の `alarm`）。home が持つのは、「どの音を選んだか」（`quakeAlarmSound`）だけ。
- 写真を縮める事。画面が、送る前に縮める。api は、形式と大きさと枚数を確かめるだけ。
- HA とつなぐ事・HA の天気の単位をそろえる事・フィードの記事を受ける事。[homeassistant](homeassistant.md) がする（home は、`ports.ts` の形で受け取るだけ）。
- フィード（RSS・Atom）を読む事と、どのフィードがあるか。HA の feedreader の連携（HA の画面で足す）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createHome` と、型 `HomeOptions`・`HomePorts` を出す。 |
| `ports.ts` | home が、ほかのモジュールに頼む事の形（`HomePorts`。HA の天気の一覧と予報・フィードの一覧・届いた記事）。中身は `app.ts` が渡す。 |
| `home.ts` | 組み立て。`createHome(options)` が、ルートと、裏の仕事（タブレットが渡した地震の知らせを絞る・1 度だけにする・知らせる。届いた記事を覚える）を作る。 |
| `routes.ts` | HTTP の道（`/api/home` の下）。`home_board` と `home_photos` を書くのは、ここだけ。 |
| `board.ts` | `home_board` の、ただ 1 つの行と、写真の一覧を読む所（`readBoard`・`readSettings`・`readQuakeSettings`・`readHome`）。いまの版が知らない値を、「選んでいない」に直す。 |
| `weather.ts` | 天気予報（`createWeather`）。HA の予報を、画面に渡す形（`toWeather`。WMO の番号は `weatherCodeOf`）に直し、覚えておく。 |
| `news.ts` | ニュースの見出し（`createNews`）。HA から届いた記事を Redis に覚え（`start`・`stop`）、選んだフィードの物を混ぜて返す（`read`）。フィードの一覧（`sources`）。 |
| `headlines.ts` | 届いた記事を、画面に渡す見出しの形に直す（`toHeadline`）。タグを落とす・字に戻す・切る・書いた所と「ほかの見出し」を分ける。 |
| `keep.ts` | 取った答えを覚えておく所（`createKeeper`）。天気が使う。覚える・取れない時に前の答えで代える・同時に頼まれても 1 度。 |
| `home.test.ts`・`routes.test.ts`・`weather.test.ts`・`news.test.ts`・`headlines.test.ts`・`quake.test.ts` | 試験（下の「試験」）。`quake.test.ts` は、`packages/shared` の地震の読み方（`toAlert` など）を確かめる（shared には試験の道具が無い）。 |

地震の知らせの読み方（`toAlert`・`quakeIdOf`・`parseJst`・`quakeSettingsOf`）は、`packages/shared/src/quake.ts` にある。タブレット（`apps/web/src/alerts/useQuakeFeed.ts`）と api が、同じ物で絞るため。P2P地震情報につなぎ続ける口（`createQuakeFeed`）は、`apps/web/src/alerts/feed.ts`。

## 外との約束

### `index.ts` が出す物

`createHome(options: HomeOptions)` — `options` は `{ homeAssistant, quakeUrl, now? }`。`homeAssistant` は ports（`HomePorts`）。`quakeUrl` は、タブレットに教える P2P地震情報の口（api は、つながない）。`now` は、試験で代える時計。
`apps/api/src/app.ts` が `createHome({ quakeUrl: env.QUAKE_WS_URL, homeAssistant })` で作る（`homeAssistant` は、`homeassistant` モジュールの `createHomeAssistant` の物を、そのまま渡す）。

`HomePorts.homeAssistant`（`ports.ts`）:

| 物 | すること |
| --- | --- |
| `status` | api と HA のつながり（`HomeAssistantStatus`） |
| `weatherSources()` | HA にある天気（`entityId`・`name`・`available`） |
| `weatherForecast(entityId)` | その天気の、いまの様子と予報（`SourceForecast`: 名前・HA の時計・いまの天気の言葉と気温・日ごと・時間ごと・日の出と日の入り。単位は ℃・mm・m/秒）。出せない時は Error |
| `newsFeeds()` | HA にあるニュースのフィード（feedreader の `event.*`。`entityId`・`name`・`available`） |
| `onHeadlines(listener)` | 記事が届いたら呼ぶ（`SourceHeadline`: フィード・見出し・説明・書いた所・時。リンクは無い）。止める関数を返す |

| 返る物 | すること |
| --- | --- |
| `routes` | Hono のルート。`app.ts` が `/api/home` に載せる |
| `start()` | 裏の仕事を始める（`startApp` が呼ぶ）。HA から届く記事を、覚え始める。何度呼んでもよい |
| `stop()` | 裏の仕事を止め、記事を受けるのをやめ、片付け中の知らせと記事が終わるのを待つ（`stopApp` が呼ぶ） |
| `settled()` | 試験のための物（渡された知らせと、届いた記事が片付くまで待つ） |

### HTTP の道（`/api/home` の下）

送り主がいなければ 401 `unauthenticated`。管理者だけの道に、管理者でない人・端末が来たら 403 `forbidden`。本文か `:id` の形が違えば 400 `invalid_request`。
スキーマは `packages/shared/src/home.ts`（[shared](../../packages/shared.md)）。

| 道 | 誰が | 本文 → 返事 | 断る時 |
| --- | --- | --- | --- |
| `GET /` | `requirePrincipal`（人と端末） | → 200 `homeResponseSchema`（`layout`・`settings`・`photos`） | — |
| `PUT /layout` | `requireAdmin` | `saveHomeLayoutRequestSchema`（配置を丸ごと）→ 200 `homeResponseSchema` | 400（重なる・はみ出す・小さすぎる・同じ物が 2 つ） |
| `PATCH /settings` | `requireAdmin` | `updateHomeSettingsRequestSchema`（変えるものだけ。どれか 1 つは要る）→ 200 `homeResponseSchema` | 400（形の違う出どころ・フィード・知らない場所・震度・音） |
| `GET /weather` | `requirePrincipal` | → 200 `weatherResponseSchema` | 404 `weather_not_set`（出どころを選んでいない）／502 `weather_unavailable`（取れなかった） |
| `GET /weather/sources` | `requireAdmin` | → 200 `weatherSourcesResponseSchema`（`homeAssistant`＝HA とのつながり・`sources`＝HA にある天気の `id`・`name`・`available`）。HA につながっていない時も 200（`sources` は、最後に知っていた物か、空） | — |
| `GET /news` | `requirePrincipal` | → 200 `newsResponseSchema`（覚えてある見出し。まだ 1 つも届いていなければ `items` は空） | 404 `news_not_set`（フィードを 1 つも選んでいない） |
| `GET /news/sources` | `requireAdmin` | → 200 `newsSourcesResponseSchema`（形は `/weather/sources` と同じ。`sources`＝HA にあるフィード） | — |
| `GET /quake` | `requireDevice`（端末だけ） | → 200 `quakeSourceResponseSchema`（`quake.url`＝タブレットがつなぐ P2P地震情報の口。`quakeScope` が `off` の間は `null`） | — |
| `POST /quake` | `requireDevice`（端末だけ） | `quakeRelayRequestSchema`（`{ message }`＝P2P地震情報から受けた JSON そのまま）→ 204（知らせにならない物・2 度目も 204） | 413 `file_too_large`（64 KB = `QUAKE_MESSAGE_MAX_BYTES` を越えた） |
| `GET /photos/:id` | `requirePrincipal` | → 200 写真そのもの | 404 `photo_not_found` |
| `POST /photos` | `requireAdmin` | 本文は、写真そのもの（PNG・JPEG・WebP）→ 201 `homeResponseSchema` | 413 `file_too_large`（2 MB = `HOME_PHOTO_MAX_BYTES` を越えた）／415 `unsupported_image`／409 `too_many_photos`（もう 30 枚 = `HOME_PHOTO_MAX_COUNT`） |
| `DELETE /photos/:id` | `requireAdmin` | → 204（もう無くても、204） | — |

- 変える道（`PUT /layout`・`PATCH /settings`・`POST /photos`）は、変えた後の、ホームの全部を返す。
- `GET /photos/:id` は、`Cache-Control: private, max-age=31536000, immutable` で返す。写真の中身は、入れ替わらない（入れ替える時は、消して足すので、id が変わる）。
- 写真の形式は、中身の先頭のバイトから見分ける（`platform/upload.ts` の `imageTypeOf`）。送り主の言う `Content-Type` は、見ない。

### 知らせ

| 知らせ（`platform/events`） | いつ | その先 |
| --- | --- | --- |
| `home.changed` | 配置を変えた・設定を変えた・写真を入れた・写真を消した（本当に消えた時だけ）・新しい見出しを覚えた | `realtime` が、全部の画面へ `{ type: "changed", topic: "home" }` を送る。画面は `GET /api/home`（と、天気・ニュース）を取り直す |
| `home.alert`（中身は `{ alert: HomeAlert }`） | タブレットが地震の知らせを渡し、家に関わると決まり、初めての 1 度だった時 | `realtime` が、**端末（タブレット）の画面にだけ**、`{ type: "alert", alert }` を送る（`apps/api/src/modules/realtime/hub.ts` の `only: "devices"`） |

聞く知らせは、無い。

### テーブルと、Redis の鍵

- `home_board`: 行は 1 つだけ（`id` は 1 = `BOARD_ID`）。`layout`（JSON）・`weatherSource`・`newsSources`・`photoSeconds`・`quakeScope`・`quakeInfoMinScale`・`quakePlace`・`quakeAlarmSound`。行が無い間は、初めの値で答える。
- `home_photos`: `id`（UUID v7。作った順に並ぶ）・`contentType`・`bytes`・`createdAt`。
- Redis の鍵: `home:quake:<P2P地震情報の id>`（値は `1`。15 分 = `SEEN_SECONDS` で消える）。同じ知らせを、もう 1 度送らないための印。
- Redis の鍵: `home:news:<フィードの event.* の id>`（ハッシュ。項目は見出しの字、値は JSON `{ title, topic, source, publishedAt, related, at }`）。届いた記事。3 日で消える（下の「ニュース」）。
- 詳しくは [データ](../data.md)。

### 家の外の相手

| 相手 | 何を取るか | 送る物 | 持つ物 |
| --- | --- | --- | --- |
| Home Assistant（ports を通して。つなぐのは `homeassistant`） | 天気予報（選んだ `weather.*` の、いまの様子・日ごと・時間ごと）と、日の出・日の入り | 天気のエンティティの id と、予報の種類だけ | 答えを、api のメモリに 15 分 |
| Home Assistant の feedreader（ports を通して。HA が、フィードを 1 時間ごとに読む） | 新しい記事（見出し・説明・書いた所・時） | 何も送らない（HA の知らせを受けるだけ） | 見出しを、Redis に 3 日 |
| P2P地震情報の WebSocket（`QUAKE_WS_URL`。初めの値は `wss://api.p2pquake.net/v2/ws`）。**つなぐのは、タブレット**（api は、口を教えるだけ） | 緊急地震速報（コード 556）・地震情報（コード 551） | 何も送らない（つないで、受けるだけ） | 届いた物は、置かない。Redis に、id の印だけ |

- HA に尋ねるのは api。画面は、HA にはつながない。家の外へつなぐ画面は、タブレットの、P2P地震情報だけ（管理者が「受ける」にしている間）。人の画面（スマホ・パソコン）は、家の外へは何もつながない。
- 家や人の事は、何も送らない。天気予報の場所は、HA の天気の連携が持つ（comu は、緯度・経度を持たない）。フィードの URL も、HA が持つ（comu は持たない）。
- **管理者が選ぶまでは、出さない・つながない。** 初めは、天気予報の出どころも、ニュースのフィードも選んでいなくて、地震の知らせは `off`。記事は、選ぶ前から覚えておく（HA から届くのを受けるだけで、こちらからは尋ねない。選んだ時に、すぐ出せるように）。

## 動き

### ホームの配置（盤）

- 置ける面は 5 つ（`HOME_WIDGET_KINDS`）: `clock`（時計）・`weather`（天気予報）・`news`（ニュース）・`photos`（写真立て）・`now`（いまの様子）。1 つずつ。
- 横 12・縦 8 のます目（`HOME_GRID`）の上に置く。1 つは `{ kind, x, y, w, h }`（`homeWidgetSchema`）。
- 断る配置（`homeLayoutProblem`）: 同じ物が 2 つ（`duplicate`）・ます目からはみ出す（`out_of_grid`）・面ごとの、いちばん小さい大きさ（`HOME_WIDGET_MIN`）より小さい（`too_small`）・重なる（`overlap`）。置いていない面は、配置に入れない（全部を置かなくてもよい）。
- `PUT /layout` は、丸ごと入れ替える（`upsert`）。行が無い間と、DB の配置が読めない形（前の版の形）の時は、初めの配置（`DEFAULT_HOME_LAYOUT`）で答える。
- 配置は、家じゅうで 1 つ。端末ごとには、変えられない。「面を広げているか」は、その画面だけの事で、api には置かない。

### 設定

`PATCH /settings` は、本文にある物だけを変える（`undefined` は、変えない）。変えた後、`home.changed` を知らせる（タブレットは、それで `GET /quake` を取り直し、地震の口に、つなぐ・やめる）。

| 項目 | 値 | 初めの値 |
| --- | --- | --- |
| `weatherSource` | HA の天気のエンティティの id（`weather.` で始まる。`weatherSourceIdSchema`）か `null`。HA にあるかは、確かめない（HA が止まっている間にも選べる） | `null`（天気予報を出さない） |
| `newsSources` | HA のフィード（feedreader の `event.*`。`newsSourceIdSchema`）の id の並び。10 まで（`NEWS_SOURCES_MAX`）・同じ物は 1 つまで・選んだ順（この順に混ぜる）。HA にあるかは、確かめない | 空（ニュースを出さない） |
| `photoSeconds` | 写真 1 枚を出しておく秒数（5〜3600） | 20 |
| `quakeScope` | `off`（受けない）・`area`（選んだ都道府県の物だけ）・`all`（全国） | `off` |
| `quakePlace` | 地震の知らせを絞る都道府県（`WEATHER_PLACES` の id で言う）か `null` | `null`（都道府県を決めていない） |
| `quakeInfoMinScale` | 地震情報を知らせる、いちばん小さい震度（`QUAKE_SCALES`: 10・20・30・40・45・50・55・60・70）か `null`（知らせない） | `null` |
| `quakeAlarmSound` | 緊急地震速報の音。`QUAKE_ALARM_SOUNDS` の id（`two-tone`・`hi-lo`・`buzzer`・`bell`）か `custom`（自分で入れた音） | `two-tone` |

- DB には、字のまま置いてある。読む時（`board.ts`）に、いまの版が知らない値を、「選んでいない」（出どころ・場所は `null`・形の違うフィードは外す・震度は `null`・範囲は `off`・音は初めの音）に直す。前の版が置いた値で、落ちないため。
- 前の版の「天気の場所」（`weatherPlace`。47 の市から選んでいた）は、migration `20261202140000_home_weather_source` で消した。地震の都道府県（`quakePlace`）が `null` だった家は、消す前に、その場所を `quakePlace` に写した（地震の知らせの絞り方が、変わらないように）。天気予報は、管理者が HA の天気を選び直すまで、出ない。
- 前の版の「ニュースの分野」（`newsTopics`。Google ニュースの分野から選んでいた）は、migration `20261202140100_home_news_sources` で消した（HA のフィードには写せない）。ニュースは、管理者が HA のフィードを選び直すまで、出ない。
- 返事（`homeSchema`）の側は、種類や id を、字のまま受ける形にしてある。画面が古くても、新しい api の返事を読める。

### 天気予報（`GET /weather` → `weather.ts` の `forecast`）

天気予報は、Home Assistant（HA）にある天気（`weather.*` のエンティティ。Met.no・気象庁・OpenWeatherMap など、HA の天気の連携が作る物）から取る（2026-12-01 に、利用者が決めた）。どの天気を使うかは、管理者が「天気・ニュース」で選ぶ（`GET /weather/sources` が、選べる物を返す）。

1. `weatherSource` が `null` なら、HA に尋ねずに 404 `weather_not_set`。
2. その出どころの答えを、15 分より新しく覚えていれば、それを返す。
3. 無ければ、ports の `weatherForecast` で、HA に 1 度尋ねる（同じ物を同時に頼まれても、尋ねるのは 1 度）。HA は、日ごとと時間ごとの予報（`weather.get_forecasts`）と、日の出・日の入り（`sun.sun`）を返す（[homeassistant](homeassistant.md) の「天気」）。
4. `toWeather` で、`weatherResponseSchema` の形に直す: `placeName`（HA の天気の名前）・`current`・`days`（きょうから 4 日）・`hours`（時間ごと）・`fetchedAt`。
   - 天気の種類は、HA の言葉（`condition`）を、WMO の番号に直す（`weatherCodeOf`。下の表）。言葉と絵は、画面が番号から決める。知らない言葉は `-1`（画面は「—」）。
   - 日付と時刻は、HA の時計（`time_zone`。読めなければ `Asia/Tokyo`）の字のまま渡す（`2026-11-29T06:00`。時差は付けない）。日の出・日の入りは `06:30` の形で、きょうの分だけ（`sun.sun` は、次の 1 回だけを言う）。
   - いちばん高い・低い気温は、日ごとの予報の `temperature`・`templow`。日ごとの予報の無い天気は、時間ごとの予報から作る（いちばん高い・低い気温と、昼に近い時の天気）。
   - 「昼か」（`isDay`）: いまは `sun.sun` が地平線の上か。時間ごとは、きょうの日の出から日の入りの間か（分からなければ 6 時〜18 時）。`clear-night` は、いつも夜。
   - 時間ごとは、ちょうどの時（`:00`）だけ。欠けた日・欠けた時間は、飛ばす。時間ごとの予報が無くても、日ごとの予報は出す。出せる日が 1 つも無ければ、取れなかった事にする。
5. 取れなかった時（HA につながっていない・その天気が HA に無い・HA が断った）は、3 時間前までの答えがあれば、それで代える。無ければ `null` で、道は 502 `weather_unavailable`。

| HA の言葉 | WMO の番号 | HA の言葉 | WMO の番号 |
| --- | --- | --- | --- |
| `sunny`・`clear-night` | 0 | `pouring` | 65 |
| `partlycloudy`・`windy` | 2 | `snowy-rainy` | 68 |
| `cloudy`・`windy-variant` | 3 | `snowy` | 73 |
| `fog` | 45 | `hail` | 77 |
| `rainy` | 63 | `lightning`・`lightning-rainy` | 95 |

### ニュース（`GET /news` → `news.ts` の `read`）

ニュースは、Home Assistant（HA）の feedreader の連携（RSS・Atom のフィードを読む物。フィードごとに `event.*` のエンティティができる）から取る（2026-12-01 に、利用者が決めた「外の物は HA を窓口に」の 1 つ。2026-12-02 に載せ替えた）。フィードそのもの（Google ニュースなど）は、HA の画面で足し、どれを出すかは、管理者が「天気・ニュース」で選ぶ（`GET /news/sources`）。

**HA は、記事を、届いた時に 1 度だけ知らせる**（古い記事を、あとから尋ねる口は無い）。なので、home が、届いた記事を覚えておく:

1. `start()` で、ports の `onHeadlines` を聞く。HA は、新しい記事ごとの知らせ（`feedreader` の知らせ）と、つないだ時・フィードが変わった時の、フィードごとのいちばん新しい記事（エンティティの属性）を届ける（[homeassistant](homeassistant.md) の「ニュース」）。
2. 届いた記事を、`headlines.ts` の `toHeadline` で直す: タグを落とし、`&amp;` などを字に戻し、見出しは 120 字まで（越えたら切って「…」）・書いた所は 40 字まで。Google ニュースの説明に並ぶ、同じ出来事を、ほかの所が伝えた見出し（`<a>` と `<font>`）を 5 件まで取り出す。見出しの後ろの「 - 書いた所」は外す（書いた所が分からない記事は、説明の並びにある書いた所と同じ時だけ）。**記事へのリンクは、持たない。**
3. フィードごとの Redis のハッシュ（`home:news:<エンティティ>`。項目は見出しの字）に置く。同じ見出しは 1 つ。同じ記事が、知らせ（書いた所・時がある）とエンティティ（無い）の両方から届くので、知らせの形に寄せ、書いた所・時・ほかの見出しを、薄い方で消さない。初めて届いた時（`at`）は、そのまま。
4. 覚えてから 3 日を過ぎた物と、フィードごとに 40 を越えた古い物は、捨てる。新しい記事が 3 日届かないフィードは、鍵ごと消える。
5. 新しい見出しがあれば、`home.changed` を知らせる（画面が、ニュースを取り直す）。
6. 選んでいないフィードの記事も覚える（選んだ時に、すぐ出せるように）。レプリカがいくつあっても、どれも同じ知らせを受けて、同じ所に書く。

`GET /news`:

1. `newsSources` が空なら、404 `news_not_set`。
2. 選んだフィードごとに、覚えてある見出しを、新しい順（記事の時。分からなければ、届いた時）に 12 件まで取る。
3. フィードを、選んだ順に 1 つずつ混ぜて並べる（同じ見出しは 1 度だけ。全部で 24 件まで）。`topic` はフィードの名前（HA での名前。HA から分からなくなった時は、覚えた時の名前）、`sourceName` は「Home Assistant」、`fetchedAt` は、いちばん新しく覚えた時。
4. まだ 1 つも届いていなければ、`items` は空（画面は「見出しは、まだ届いていません」）。HA につながっていなくても、覚えてある物を返す。

- 載せ替える前は、api が Google ニュースの RSS に直に尋ねていた（`outside.ts`・`rss.ts`。消した）。
- フィードを足したばかりの時は、HA が次に読むまで（1 時間ごと）、そのフィードの見出しは 1 つ（エンティティが言う、いちばん新しい物）だけ。見出しは、時が経つにつれて、たまる。

### 天気の答えを覚える所（`keep.ts` の `createKeeper`）

| 決まり | 値 |
| --- | --- |
| 覚えた答えを、そのまま出す長さ（`freshMs`） | 15 分 |
| 取れなかった時に、前の答えで代える長さ（`staleMs`） | 3 時間。これより古い答えは、出さない |
| 取れなかった後、次に尋ねるまで空ける長さ（`retryAfterMs`） | 1 分。相手が止まっている時に、何度も尋ねない |
| 返事を待つ長さ | HA の予報 1 つにつき 10 秒（`homeassistant` の `FORECAST_TIMEOUT_MS`） |

- 覚える所は、api のプロセスのメモリ（Redis ではない）。api を立て直すと、忘れる。
- 取れなかった訳は、ログに 1 行（`home: weather:<エンティティの id> を取れなかった（…）`）。

### 写真

- `POST /photos`: 大きさ（2 MB まで）→ 形式（PNG・JPEG・WebP）→ 枚数（30 枚まで）の順に確かめて、`home_photos` に置く。
- 一覧（`GET /` の `photos`）は、id だけを、入れた順に返す。中身は `GET /photos/:id` で、1 枚ずつ取る。
- `DELETE /photos/:id`: もう無くても、失敗にしない。本当に消えた時だけ `home.changed`。

### 地震の知らせ

P2P地震情報につなぐのは、タブレット（2026-12-02 に、利用者が決めた。地震の知らせは、タブレットに固有の働き）。api は、つながない。

```mermaid
sequenceDiagram
    participant P as P2P地震情報
    participant T1 as タブレット（つながった）
    participant T2 as タブレット（断られた）
    participant H as api（home）
    participant R as Redis
    participant RT as realtime

    T1->>H: GET /api/home/quake（off なら url は null）
    T1->>P: WebSocket でつなぐ（QUAKE_WS_URL）
    T2-xP: 断られる（同じ IP から 2 本まで）
    P-->>T1: 届いた物（JSON）
    T1->>T1: quakeIdOf → toAlert（ホームの設定で絞る）→ 自分の画面に出す
    T1->>H: POST /api/home/quake（受けた物そのまま）
    H->>H: quakeIdOf → toAlert（api の設定で絞り直す）
    H->>R: SET home:quake:id NX EX 900
    R-->>H: 初めてなら OK（ほかのタブレットが先に渡していれば、ここで止まる）
    H->>RT: home.alert
    RT-->>T2: type alert（端末の画面にだけ）
    RT-->>T1: type alert（もう出している物なので、画面が捨てる）
```

**つなぐ・やめる**（タブレットの画面。`apps/web/src/alerts/useQuakeFeed.ts`）:

- つなぐのは、端末トークンの画面だけ（アプリでも、ブラウザで開いたキオスクでも）。人の画面は、つながない。
- `GET /quake` の `url` が `null`（`quakeScope` が `off`）なら、つながない。管理者が設定を変えると、`home.changed` で取り直す。
- つなぎ続ける口は `apps/web/src/alerts/feed.ts` の `createQuakeFeed`: 切れた・断られたら、2 秒後につなぎ直す。続けて失敗するたびに倍にし、5 分で止める（断られ続けるタブレットが、向こうを叩きすぎないように）。何かが届いたら、2 秒に戻す。何も届かないまま 10 分が過ぎたら、切って、つなぎ直す。JSON でない物は、捨てる。

**絞る**（`packages/shared/src/quake.ts` の `toAlert`）。タブレットも api も、同じ物で絞る。タブレットは、ホームの設定（`GET /` の `settings`）を `quakeSettingsOf` で直して使い、api は `board.ts` の `readQuakeSettings`。届いた物の多くは、関わりのない物（各地域のピア数など）。タブレットは、それを api に渡さない（`quakeIdOf` が null）。

絞る都道府県は、`quakePlace`。「その都道府県か」は、地域の名前が、都道府県の名前（`WEATHER_PLACES` の `pref`。「県」などを外した形）で始まるかで見る（緊急地震速報は「熊本」、地震情報は「熊本県」と書いてある）。

| 届いた物 | 出す時 | 出さない時 |
| --- | --- | --- |
| 緊急地震速報（556） | `all`: 全部。`area`: 強い揺れが予想される地域（`areas`）に、選んだ都道府県が入っている時 | `test` が true（訓練・試験）。`area` で、選んだ都道府県が入っていない。`area` で、都道府県を選んでいない |
| その取り消し（556 で `cancelled`） | **いつも通す**（`off` でなければ）。取り消しには、地域が付かないので、絞れない。出していなければ、画面が捨てる | — |
| 地震情報（551） | 震度の載っている種類（`ScalePrompt`・`ScaleAndDestination`・`DetailScale`）で、震度が `quakeInfoMinScale` 以上の時。比べる震度は、`all` なら全国でいちばん大きい震度（`maxScale`）、`area` なら、選んだ都道府県でいちばん大きい震度 | `quakeInfoMinScale` が `null`。震源だけ・遠地の地震。震度が足りない。`area` で、その都道府県が揺れていない |

- 緊急地震速報は、`quakeInfoMinScale` に関わらず、受けていれば出る。
- 渡す形は `homeAlertSchema`。
  - `kind: "eew"`: `id`・`eventId`（地震ごと。続報と取り消しは、同じ）・`cancelled`・`issuedAt`・`hypocenter`・`areas`（`name`・`scaleFrom`・`scaleTo`・`mine`。選んだ都道府県の地域を、先に並べる）。
  - `kind: "quake"`: `id`（`quake:<地震の時刻>`。同じ地震の続きの情報は、同じ id。画面が、前の物と入れ替える）・`occurredAt`・`hypocenter`・`magnitude`・`maxScale`・`localScale`・`localName`・`tsunami`。
- 時刻は、P2P地震情報の日本の時刻（`2026/11/19 02:22:30`）を、ISO 8601 に直す（`parseJst`）。読めなければ、届いた時刻。

**1 度だけにする**（api の `home.ts` の `handle`）:

- 同じ物が、つないでいるタブレットの数だけ届く。Redis に `SET home:quake:<id> 1 NX EX 900` をして、先に取った 1 つだけが `home.alert` を出す。
- 印に使う id は、P2P地震情報が付けた id（WebSocket では `_id`）。続報は、別の id で届くので、通る。
- 渡された物は、順に 1 つずつ片付ける（`handling` をつなぐ）。続報が、前の報を追い越さない。
- 送れなかった時は、ログに書いて、次へ進む（やり直さない）。
- 中身は信じない: 知らせになる種類か・家に関わるかは、api が自分の設定で決め直す。大きさは 64 KB まで。

**画面で 1 度だけにする**（`apps/web/src/alerts/AlertProvider.tsx`）: つながったタブレットには、同じ知らせが、自分の口と api の両方から届く。出した知らせの中身（JSON）を 50 まで覚え、同じ物は捨てる（閉じた後に、遅れて届いた方で、もう 1 度出さない）。

**届ける先**: `home` は、`home.alert` を出すだけ。`realtime` が、端末トークンでつないだ画面（タブレット）にだけ送る（2026-11-29 に、利用者が決めた。地震の知らせは、タブレットだけの働き）。スマホやパソコンで開いている画面には、出さない・鳴らさない。届いた時に、つながっていなかったタブレットには、後から届け直さない。

## 決まりと、その訳

- **家の外に尋ねるのは、HA（天気・ニュース）と、タブレット（地震の知らせを受けるだけ）。api は、家の外へ直につながない。** 壁のタブレットが、外のページを開く事も無い（ニュースの記事へのリンクを、持たないのは、このため）。
- **選ぶまでは、出さない。** 何も選んでいない家は、天気を HA に尋ねず、地震の配信にもつながない。
- **送る物は、少なく。** comu が家の外へ直につなぐのは、タブレットの、地震の配信（受けるだけ）だけ。天気予報とニュースは、家の中の HA に任せる（HA の連携が、外へ尋ねる。天気の場所・フィードの URL は、HA の設定）。家の住所は、comu からは、どこにも送らない。
- **天気とニュースは、HA を窓口にする**（2026-12-01 に、利用者が決めた）。どこの天気の連携・どのフィードを使うかは、HA の画面で決める。comu には、天気の会社やニュースの会社ごとの作りを持たない。
- **外が止まっていても、ホームを出す。** 取れない時は、少し前の答えで代え、それも無ければ 502 を返すだけ（ほかの面は、そのまま出る）。続けて尋ねない（1 分空ける）ので、相手が止まっている時に、画面の数だけ尋ねる事も無い。
- **P2P地震情報は、「内容や配信品質は無保証・緊急地震速報（警報）としての利活用は非推奨」と書いている**（[開発計画](../../plan.md) の 7 章）。遅れる・届かないことがある。**スマホやテレビの緊急地震速報の代わりには、ならない。** 画面にも、そのことを書いてある（設定の画面 `apps/web/src/client/manage/QuakeSettingsDialog.tsx` と、速報の画面 `apps/web/src/alerts/AlertProvider.tsx`）。この文は、消さない。
- **P2P地震情報は、同じ IP からは 2 本までしか、つなげない**（[開発計画](../../plan.md) の「分かっていて、まだ直していないこと」に記録した決まり。2026-12-01 には、公式の仕様書で確かめ直せていない）。家のタブレットは、外からは同じ IP に見えるので、3 台目からは断られる。断られたタブレットは、ほかのタブレットが受けて api に渡した物を、`realtime` から受ける（2026-12-02 に、利用者が決めた形）。
- **タブレットが渡す物を、信じすぎない。** 渡せるのは、管理者が承認した端末だけ（`requireDevice`）。中身は、api が自分の設定で絞り直す。ただし、端末トークンを盗まれると、作り物の速報を家じゅうのタブレットに出せる（端末を削除すれば止まる）。
- **訓練・試験の知らせ（`test`）は、出さない。** 設定の画面の「試す」のための道は、api には無い（画面が、作り物の中身を、その画面だけに出す）。
- **決まった報知音は、入れない・まねない。** NHK のチャイム音などは、権利を持つ所の許しが要る。comu の音 4 つは、画面がその場で作る。使ってよいファイルを持っている時は、家の音の `alarm` に入れて、`custom` を選ぶ。
- **写真の形式は、中身から見分ける。** SVG や HTML を、画像として置かせないため。
- 踏みやすい穴:
  - `quakeAlarmSound: "custom"` を、api は、音のファイルが無くても受ける（`sounds` を見ない。モジュールどうしは import しない）。ファイルが無いのに選んで保存できないようにしているのは、設定の画面（`apps/web/src/client/manage/QuakeSettingsDialog.tsx`）。`packages/shared` の `quakeAlarmChoiceSchema` の説明では、`custom` でファイルが無い・開けない画面は、初めの音で代える。
  - 天気の覚えは、api ごと。api が何台もあれば、台ごとに、HA へ尋ねる。ニュースの見出しは Redis にあるので、どの台も同じ物を出す。
  - ニュースの見出しは、HA から届いた物だけ。api が止まっていた間に HA が読んだ記事は、届かない（HA は、後から知らせ直さない。エンティティが言う、いちばん新しい 1 つだけは、つなぎ直した時に届く）。
  - 地震を 1 度だけにする印は、**絞った後**に付ける。設定を変えた後に、同じ id がもう 1 度届けば、新しい設定で見直される。
  - `area` で、都道府県を決めていない（`quakePlace` が `null`）間は、取り消しのほかは、何も出ない。
  - HA の天気の名前（`placeName`）は、HA の画面で付けた名前のまま出る。Met.no の連携は、初めは「Met.no (緯度, 経度)」のような名前なので、HA の画面で直すと、画面に出る名前も変わる。
  - `home` は `home.alert` を出すだけで、誰に送るかは知らない。タブレットにだけ絞るのは `realtime`（`hub.ts` の `only: "devices"`）。
  - タブレットが 1 台もつながっていない間（全部が断られた・家のネットが止まっている）は、地震の知らせは、どこにも届かない。api は、自分ではつながない。

## 試験

家の外には、尋ねない（HA も、手で書いた ports）。回し方は、リポジトリの直下で `bun run test`。

| ファイル | 相手 | 確かめている事 |
| --- | --- | --- |
| `routes.test.ts` | DB は本物。天気は、手で書いた `HomeWeather`、ニュースは、手で書いた `read`・`sources`（どちらも、尋ねられた事を覚える） | 初めは、初めの配置で、何も選んでいない／配置と設定を変えられるのは、管理者だけ・変えると `home.changed`／よくない配置は断る／前の版の形の配置は、初めの配置で出す／設定は、変えた物だけが変わる・知らない値（`event.*` でないフィード・11 以上・同じ物 2 つ）は 400／出どころを選ぶまでは、HA に尋ねない・フィードを選ぶまでは 404／選んだ天気を HA に尋ね、取れなければ 502／選んだフィードを、選んだ順に読む／HA の天気とフィードの一覧は、管理者だけ・見るだけでは予報を尋ねない／写真を入れる・並ぶ・消す／画像でない物（415）・大きすぎる物（413）・上限を越える枚数（409）／地震の口は端末だけ・`off` の間は null／地震の知らせを渡せるのは端末だけ・大きすぎる物（413） |
| `weather.test.ts` | 手で書いた ports・作り物の時計 | HA の言葉を WMO の番号に／HA の時計で日付を数える・きょうから 4 日・日の出と日の入りはきょうだけ／日ごとの無い天気は、時間ごとから作る／昼か夜か／答えを覚える・同時に頼まれても 1 度／取れない時は、前の答えで代える・古すぎる答えは出さない・続けては尋ねない |
| `news.test.ts` | Redis は本物。手で書いた ports（記事を届ける相手を覚える）・作り物の時計 | 届く前は空・届いた記事を新しい順に／同じ見出しは 1 つ・知らせとエンティティの両方から届いても、どちらの順でも 1 つで、書いた所と時を残す／選んだフィードを順に混ぜる・12 と 24 まで・選んでいない物は出さない／2 つのフィードの同じ見出しは 1 度／3 日を過ぎた物・40 を越えた物を捨てる・鍵が 3 日で消える／HA から名前が分からなくても出す・壊れた値は読み飛ばす／Google ニュースの記事を分ける／一覧とつながり・止めると受けない／新しい見出しだけ `home.changed` |
| `headlines.test.ts` | 字だけ | タグを落とす・字に戻す・空は捨てる・長すぎる見出しは切る／書いた所を見出しから外す（合わなければ、そのまま）／同じ出来事の、ほかの見出しを取り出す（その記事そのものは入れない・5 件まで・リンクを持たない）／書いた所の無い記事は、説明の並びから書いた所を見分ける |
| `quake.test.ts` | 字だけ（`packages/shared` の読み方） | `parseJst`／緊急地震速報を、全国・都道府県だけで絞る／訓練は出さない・取り消しは、いつも通す／地震情報を、震度で絞る・同じ地震は同じ id／震度の無い情報は出さない／関わりのない物は捨てる／`_id` を読む／ホームの設定から、絞る設定を作る（`quakeSettingsOf`） |
| `home.test.ts` | DB と Redis は本物。地震の知らせは、端末として `POST /quake` で渡す | タブレットが渡した速報を、`home.alert` に 1 度だけ出す（何台から、何度届いても）／家に関わらない速報は、出さない・設定を変えると、次から効く／絞る都道府県を、天気予報の場所とは別に決められる／動いている間は、届いた記事を覚えて出す・止めると受けない・何度始めても 1 つ |

- 知らせた事は、`test/helpers.ts` の `eventsDuring` で見る。「タブレットにだけ届く」事は、ここでなく、`realtime` の試験（`hub.test.ts`）と e2e が確かめる。
- e2e（`apps/web/e2e/home.spec.ts`）は、天気を、画面が api に尋ねた所で、決めた返事に差し替える（`home-support.ts` の `mockOutside`）。「天気・ニュース」で選べる天気とフィードの一覧は、作り物の HA（`e2e/stack/env.ts` の `FAKE_HOME_ASSISTANT.weathers`・`feeds`）から来る。ニュースは、作り物の HA の feedreader から記事を届け（`publishFeed`）、api を通して、タブレットに出るまでを確かめる（ほかの試験は、`mockOutside` の決めた見出しを使う）。地震は、作り物の配信（`e2e/stack/support.ts` の `/quake`）から流す。e2e の api は、`QUAKE_WS_URL` を、そこへ向けてあり、タブレットの画面が、そこへつなぐ（`expectQuakeFeedOpen(数)` で、つないでいる数を確かめる。人の画面は数に入らない）。`limitQuakeListeners` で、受ける数を限ると、断られたタブレットに api から届く事を確かめられる。
- つなぎ続ける口（`apps/web/src/alerts/feed.ts`）の試験は、`apps/web/src/alerts/feed.test.ts`（つなぐ・捨てる・閉じる／切れたら、つなぎ直す／断られ続けると間を倍に・届いたら戻す／黙ったら、つなぎ直す）。

## つながり

- [api の全体](../README.md) — `app.ts` で作る所・`startApp`・`stopApp`
- [土台](../platform.md) — `events`・`upload`・`redis`
- [データ](../data.md) — `home_board`・`home_photos`・Redis の `home:quake:*`・`home:news:*`
- [realtime](realtime.md) — `home.changed` を全部の画面へ・`home.alert` をタブレットへ
- [sounds](sounds.md) — 家の音の `alarm`（`custom` で鳴る音のファイル）
- [homeassistant](homeassistant.md) — 天気とニュースの窓口
- [shared](../../packages/shared.md) — `home.ts`（配置・設定・天気・ニュース・`homeAlertSchema`）
- [両方が使う面](../../web/screens.md)（ホーム）・[管理の操作](../../web/manage.md)（配置・天気とニュース・写真・地震）・[地震の知らせ](../../web/alerts.md)
- [環境変数](../../operations/env.md) — `QUAKE_WS_URL`
- [開発計画](../../plan.md) の 7 章「ホームの画面」

## まだの事

分かっていて、まだ直していない事（[開発計画](../../plan.md) の「分かっていて、まだ直していないこと」）:

- 地震の知らせは、家のタブレットの 2 台までしか、P2P地震情報へ直につなげない（3 台目からは、api から受ける）。直につないでいるタブレットが 1 台も無い間は、届かない。
- 地震の知らせは、届いた時に画面を開いていた相手にしか出ない。
- ホームの写真は、順に 1 枚ずつ取る。入れ替えた・消した写真は、画面が覚えている間（次に一覧を取り直すまで）は、出ることがある。
