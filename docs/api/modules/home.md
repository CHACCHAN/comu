# home（`apps/api/src/modules/home/`）

> ホームの画面（家の入口の画面）の配置・設定・写真を持ち、天気予報とニュースを家の外から取って渡し、地震の知らせを受けてタブレットへ送るモジュール。
> 持つテーブルは `home_board` と `home_photos`。いま、comu の中で家の外へ出るのは、ここだけ。

## 役目

受け持つ事:

- ホームの配置（どの面を、ます目のどこに置くか）と設定（天気予報の場所・ニュースの分野・写真を替える間隔・地震の知らせ）を、家じゅうで 1 つ持つ。
- 写真立ての写真（30 枚まで）を持ち、配る。
- 天気予報（Open-Meteo）とニュースの見出し（Google ニュースの RSS）を、api が取って、画面に渡す形にして返す。
- 地震の知らせ（P2P地震情報の WebSocket）を受け、家に関わる分だけを `home.alert` で知らせる。
- 配置・設定・写真が変わったら、`home.changed` を知らせる。

受け持たない事:

- 面の中身の見た目（時計・天気の絵・広げた面）。画面の側（[両方が使う面](../../web/screens.md)）がする。時計と「いまの様子」には、home の道は無い（画面が、自分の時計と、ほかの api の一覧から作る）。
- 地震の知らせを、誰の画面へ届けるか。届けるのは `realtime` で、**端末トークンでつないだ画面（タブレット）にだけ送る**。
- 地震の音のファイル。`sounds` の持ち物（家の音の `alarm`）。home が持つのは、「どの音を選んだか」（`quakeAlarmSound`）だけ。
- 写真を縮める事。画面が、送る前に縮める。api は、形式と大きさと枚数を確かめるだけ。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createHome` と、型 `HomeOptions` を出す。 |
| `home.ts` | 組み立て。`createHome(options)` が、ルートと、裏の仕事（地震の知らせを受ける・絞る・1 度だけにする・知らせる）を作る。 |
| `routes.ts` | HTTP の道（`/api/home` の下）。`home_board` と `home_photos` を書くのは、ここだけ。 |
| `board.ts` | `home_board` の、ただ 1 つの行と、写真の一覧を読む所（`readBoard`・`readSettings`・`readQuakeSettings`・`readHome`）。いまの版が知らない値を、「選んでいない」に直す。 |
| `outside.ts` | 家の外に尋ねる口（`createOutside`）。天気予報とニュース。答えを覚える・取れない時に前の答えで代える・続けて尋ねない。 |
| `rss.ts` | ニュースの一覧（RSS 2.0・Atom）から、見出しを取り出す（`parseFeed`）。XML の道具は使わない。 |
| `quake.ts` | 地震の知らせ。受けた物を画面に渡す形に直す（`toAlert`）・id を取り出す（`quakeIdOf`）・時刻を直す（`parseJst`）・つなぎ続ける口（`createQuakeFeed`）。 |
| `home.test.ts`・`routes.test.ts`・`outside.test.ts`・`rss.test.ts`・`quake.test.ts` | 試験（下の「試験」）。 |

## 外との約束

### `index.ts` が出す物

`createHome(options: HomeOptions)` — `options` は `{ quakeUrl, outside?, connect? }`。後ろの 2 つは、試験で代える物（家の外の口と、WebSocket のつなぎ方）。
`apps/api/src/app.ts` が `createHome({ quakeUrl: env.QUAKE_WS_URL })` で作る。ports は無い（ほかのモジュールに、何も頼まない）。

| 返る物 | すること |
| --- | --- |
| `routes` | Hono のルート。`app.ts` が `/api/home` に載せる |
| `start()` | 裏の仕事を始める（`startApp` が呼ぶ）。設定を読み、地震の知らせを「受ける」にしてあれば、つなぐ。何度呼んでもよい |
| `stop()` | 裏の仕事を止め、地震の口を閉じ、片付け中の知らせが終わるのを待つ（`stopApp` が呼ぶ） |
| `quakeOpen`・`settled()` | 試験のための物（つなごうとしているか・届いた知らせが片付くまで待つ） |

### HTTP の道（`/api/home` の下）

送り主がいなければ 401 `unauthenticated`。管理者だけの道に、管理者でない人・端末が来たら 403 `forbidden`。本文か `:id` の形が違えば 400 `invalid_request`。
スキーマは `packages/shared/src/home.ts`（[shared](../../packages/shared.md)）。

| 道 | 誰が | 本文 → 返事 | 断る時 |
| --- | --- | --- | --- |
| `GET /` | `requirePrincipal`（人と端末） | → 200 `homeResponseSchema`（`layout`・`settings`・`photos`） | — |
| `PUT /layout` | `requireAdmin` | `saveHomeLayoutRequestSchema`（配置を丸ごと）→ 200 `homeResponseSchema` | 400（重なる・はみ出す・小さすぎる・同じ物が 2 つ） |
| `PATCH /settings` | `requireAdmin` | `updateHomeSettingsRequestSchema`（変えるものだけ。どれか 1 つは要る）→ 200 `homeResponseSchema` | 400（知らない場所・分野・震度・音） |
| `GET /weather` | `requirePrincipal` | → 200 `weatherResponseSchema` | 404 `weather_not_set`（場所を選んでいない）／502 `weather_unavailable`（取れなかった） |
| `GET /news` | `requirePrincipal` | → 200 `newsResponseSchema` | 404 `news_not_set`（分野を 1 つも選んでいない）／502 `news_unavailable`（1 つも取れなかった） |
| `GET /photos/:id` | `requirePrincipal` | → 200 写真そのもの | 404 `photo_not_found` |
| `POST /photos` | `requireAdmin` | 本文は、写真そのもの（PNG・JPEG・WebP）→ 201 `homeResponseSchema` | 413 `file_too_large`（2 MB = `HOME_PHOTO_MAX_BYTES` を越えた）／415 `unsupported_image`／409 `too_many_photos`（もう 30 枚 = `HOME_PHOTO_MAX_COUNT`） |
| `DELETE /photos/:id` | `requireAdmin` | → 204（もう無くても、204） | — |

- 変える道（`PUT /layout`・`PATCH /settings`・`POST /photos`）は、変えた後の、ホームの全部を返す。
- `GET /photos/:id` は、`Cache-Control: private, max-age=31536000, immutable` で返す。写真の中身は、入れ替わらない（入れ替える時は、消して足すので、id が変わる）。
- 写真の形式は、中身の先頭のバイトから見分ける（`platform/upload.ts` の `imageTypeOf`）。送り主の言う `Content-Type` は、見ない。

### 知らせ

| 知らせ（`platform/events`） | いつ | その先 |
| --- | --- | --- |
| `home.changed` | 配置を変えた・設定を変えた・写真を入れた・写真を消した（本当に消えた時だけ） | `realtime` が、全部の画面へ `{ type: "changed", topic: "home" }` を送る。画面は `GET /api/home` を取り直す |
| `home.alert`（中身は `{ alert: HomeAlert }`） | 地震の知らせが届き、家に関わると決まり、初めての 1 度だった時 | `realtime` が、**端末（タブレット）の画面にだけ**、`{ type: "alert", alert }` を送る（`apps/api/src/modules/realtime/hub.ts` の `only: "devices"`） |

聞く知らせは、無い。

### テーブルと、Redis の鍵

- `home_board`: 行は 1 つだけ（`id` は 1 = `BOARD_ID`）。`layout`（JSON）・`weatherPlace`・`newsTopics`・`photoSeconds`・`quakeScope`・`quakeInfoMinScale`・`quakePlace`・`quakeAlarmSound`。行が無い間は、初めの値で答える。
- `home_photos`: `id`（UUID v7。作った順に並ぶ）・`contentType`・`bytes`・`createdAt`。
- Redis の鍵: `home:quake:<P2P地震情報の id>`（値は `1`。15 分 = `SEEN_SECONDS` で消える）。同じ知らせを、もう 1 度送らないための印。
- 詳しくは [データ](../data.md)。

### 家の外の相手

| 相手 | 何を取るか | 送る物 | 持つ物 |
| --- | --- | --- | --- |
| Open-Meteo（`https://api.open-meteo.com/v1/forecast`。鍵は要らない） | 天気予報 | 選んだ市（都道府県庁のある市）の緯度・経度と、欲しい項目だけ | 答えを、api のメモリに 15 分 |
| Google ニュースの RSS（`https://news.google.com/rss`。日本語・日本の版。鍵は要らない） | 見出し | 分野の名前だけ | 分野ごとに、api のメモリに 10 分 |
| P2P地震情報の WebSocket（`QUAKE_WS_URL`。初めの値は `wss://api.p2pquake.net/v2/ws`） | 緊急地震速報（コード 556）・地震情報（コード 551） | 何も送らない（つないで、受けるだけ） | 届いた物は、置かない。Redis に、id の印だけ |

- どれも、尋ねるのは api。画面（タブレット・ブラウザ）は、家の外へは何もつながない。
- 家や人の事は、何も送らない。Open-Meteo と Google ニュースへの `User-Agent` は `comu (home display)`。
- **管理者が選ぶまでは、どこにも尋ねない・つながない。** 初めは、天気予報の場所も、ニュースの分野も選んでいなくて、地震の知らせは `off`。

## 動き

### ホームの配置（盤）

- 置ける面は 5 つ（`HOME_WIDGET_KINDS`）: `clock`（時計）・`weather`（天気予報）・`news`（ニュース）・`photos`（写真立て）・`now`（いまの様子）。1 つずつ。
- 横 12・縦 8 のます目（`HOME_GRID`）の上に置く。1 つは `{ kind, x, y, w, h }`（`homeWidgetSchema`）。
- 断る配置（`homeLayoutProblem`）: 同じ物が 2 つ（`duplicate`）・ます目からはみ出す（`out_of_grid`）・面ごとの、いちばん小さい大きさ（`HOME_WIDGET_MIN`）より小さい（`too_small`）・重なる（`overlap`）。置いていない面は、配置に入れない（全部を置かなくてもよい）。
- `PUT /layout` は、丸ごと入れ替える（`upsert`）。行が無い間と、DB の配置が読めない形（前の版の形）の時は、初めの配置（`DEFAULT_HOME_LAYOUT`）で答える。
- 配置は、家じゅうで 1 つ。端末ごとには、変えられない。「面を広げているか」は、その画面だけの事で、api には置かない。

### 設定

`PATCH /settings` は、本文にある物だけを変える（`undefined` は、変えない）。変えた後、地震の口を、設定に合わせて、つなぐ・やめる（`onSettingsChanged` = `home.ts` の `sync`）。それから `home.changed` を知らせる。

| 項目 | 値 | 初めの値 |
| --- | --- | --- |
| `weatherPlace` | `WEATHER_PLACES` の id（都道府県庁のある 47 の市）か `null` | `null`（天気予報を出さない） |
| `newsTopics` | `NEWS_SOURCES` の id の並び（9 つの分野から、いくつでも。同じ物は 1 つまで） | 空（ニュースを出さない） |
| `photoSeconds` | 写真 1 枚を出しておく秒数（5〜3600） | 20 |
| `quakeScope` | `off`（受けない）・`area`（選んだ都道府県の物だけ）・`all`（全国） | `off` |
| `quakePlace` | 地震の知らせを絞る都道府県（`WEATHER_PLACES` の id で言う）か `null` | `null`（この間は、`weatherPlace` の都道府県で絞る） |
| `quakeInfoMinScale` | 地震情報を知らせる、いちばん小さい震度（`QUAKE_SCALES`: 10・20・30・40・45・50・55・60・70）か `null`（知らせない） | `null` |
| `quakeAlarmSound` | 緊急地震速報の音。`QUAKE_ALARM_SOUNDS` の id（`two-tone`・`hi-lo`・`buzzer`・`bell`）か `custom`（自分で入れた音） | `two-tone` |

- DB には、字のまま置いてある。読む時（`board.ts`）に、いまの版が知らない値を、「選んでいない」（場所は `null`・分野は外す・震度は `null`・範囲は `off`・音は初めの音）に直す。前の版が置いた値で、落ちないため。
- 返事（`homeSchema`）の側は、種類や id を、字のまま受ける形にしてある。画面が古くても、新しい api の返事を読める。

### 天気予報（`GET /weather` → `outside.weather`）

1. `weatherPlace` が `null` なら、家の外へ尋ねずに 404 `weather_not_set`。
2. その場所の答えを、15 分より新しく覚えていれば、それを返す。
3. 無ければ、Open-Meteo に 1 度尋ねる（同じ場所を同時に頼まれても、尋ねるのは 1 度）。
   - 送る物: `latitude`・`longitude`・`current`（気温・天気の番号・昼か）・`daily`（天気の番号・最高と最低の気温・降水確率・日の出・日の入り）・`hourly`（気温・天気の番号・昼か・降水確率・雨の量・風の速さ）・`wind_speed_unit=ms`・`timezone=Asia/Tokyo`・`forecast_days=4`。
4. 返事を確かめて（`forecastSchema`）、`weatherResponseSchema` の形に直す: `placeName`・`current`・`days`（きょうから 4 日）・`hours`（時間ごと）・`fetchedAt`。
   - 天気の種類は、WMO の番号のまま渡す（言葉と絵は、画面が決める）。
   - 時刻は、日本の時計の字のまま渡す（`2026-11-29T06:00`。時差は付けない）。日の出・日の入りは `06:30` の形。
   - 欠けた日・欠けた時間は、飛ばす。時間ごとの予報が無くても、日ごとの予報は出す。
5. 取れなかった時は、3 時間前までの答えがあれば、それで代える。無ければ `null` で、道は 502 `weather_unavailable`。

### ニュース（`GET /news` → `outside.news`）

1. `newsTopics` が空なら、尋ねずに 404 `news_not_set`。
2. 分野ごとに、10 分より新しい答えがあれば、それを使う。無ければ、Google ニュースの一覧を取る（主なニュースは `/rss`、ほかは `/rss/headlines/section/topic/<分野>`。どちらも `?hl=ja&gl=JP&ceid=JP:ja`）。
3. **一覧は、1 つずつ、間を空けて尋ねる**（`NEWS_GAP_MS` = 600 ミリ秒）。続けて尋ねると、断られる（429）。
4. `rss.ts` の `parseFeed` で、1 つの分野から 12 件まで、見出しを取り出す。
   - 取る物: 見出し（120 字まで。越えたら切って「…」）・書いた所（`<source>`。40 字まで）・時刻・同じ出来事を、ほかの所が伝えた見出し（`<description>` の中の `<a>` と `<font>`。5 件まで）。
   - Google ニュースは、見出しの後ろに「 - 書いた所」を付けるので、外す。
   - **記事へのリンクは、持たない。** 記事の説明の文も画像も、一覧には無い。
5. 取れた分野を、順に 1 つずつ混ぜて並べる（同じ見出しは 1 度だけ。全部で 24 件まで）。`sourceName` は「Google ニュース」。
6. 取れない分野があっても、取れた分野を出す。1 つも取れなければ `null` で、道は 502 `news_unavailable`。

### 天気とニュースに共通の事（`outside.ts` の `cached`）

| 決まり | 値 |
| --- | --- |
| 覚えた答えを、そのまま出す長さ（`FRESH_MS`） | 天気 15 分・ニュース 10 分 |
| 取れなかった時に、前の答えで代える長さ（`STALE_MS`） | どちらも 3 時間。これより古い答えは、出さない |
| 取れなかった後、次に尋ねるまで空ける長さ（`RETRY_AFTER_MS`） | 1 分。相手が止まっている時に、何度も尋ねない |
| 返事を待つ長さ（`TIMEOUT_MS`） | 6 秒 |
| 読む返事の大きさ（`MAX_BODY`） | 200 万字まで |

- 覚える所は、api のプロセスのメモリ（Redis ではない）。api を立て直すと、忘れる。
- 取れなかった訳は、ログに 1 行（`home: weather:<場所> を取れなかった（…）`）。

### 写真

- `POST /photos`: 大きさ（2 MB まで）→ 形式（PNG・JPEG・WebP）→ 枚数（30 枚まで）の順に確かめて、`home_photos` に置く。
- 一覧（`GET /` の `photos`）は、id だけを、入れた順に返す。中身は `GET /photos/:id` で、1 枚ずつ取る。
- `DELETE /photos/:id`: もう無くても、失敗にしない。本当に消えた時だけ `home.changed`。

### 地震の知らせ

```mermaid
sequenceDiagram
    participant P as P2P地震情報
    participant H as api（home）
    participant R as Redis
    participant RT as realtime
    participant T as タブレットの画面

    Note over H: 設定が off でない間だけ、つないだままにする
    H->>P: WebSocket でつなぐ（QUAKE_WS_URL）
    P-->>H: 届いた物（JSON）
    H->>H: quakeIdOf（コード 556 か 551 だけ）
    H->>H: toAlert（設定で絞る。関わらなければ捨てる）
    H->>R: SET home:quake:id NX EX 900
    R-->>H: 初めてなら OK
    H->>RT: home.alert
    RT-->>T: type alert（端末の画面にだけ）
```

**つなぐ・やめる**（`home.ts` の `sync`）:

- `quakeScope` が `off` なら、つながない。`off` でなければ、つないだままにする。
- 見直すのは、`start()` の時・設定を変えた時・60 秒ごと（`RESYNC_MS`）。60 秒ごとに見るのは、ほかの api（レプリカ）で変えた設定に、追いつくため。
- 設定を読めない時は、何も変えず、次の回にやり直す。

**つなぎ続ける**（`quake.ts` の `createQuakeFeed`）:

- 切れた・失敗したら、1 秒後につなぎ直す。切れるたびに倍にし、30 秒で止める。つながったら、1 秒に戻す。
- 何も届かないまま 10 分（`SILENCE_MS`）が過ぎたら、切って、つなぎ直す。切れたのに、気づけていない時のため。
- 届いた物は、JSON として読んで渡す。JSON でない物は、捨てる。

**絞る**（`quake.ts` の `toAlert`）。届いた物の多くは、関わりのない物（各地域のピア数など）。DB を読む前に、コードで捨てる（`quakeIdOf`）。

絞る都道府県は、`quakePlace`。`null` の間は、`weatherPlace` の都道府県（前の版の設定のため）。「その都道府県か」は、地域の名前が、都道府県の名前（`WEATHER_PLACES` の `pref`。「県」などを外した形）で始まるかで見る（緊急地震速報は「熊本」、地震情報は「熊本県」と書いてある）。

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

**1 度だけにする**（`home.ts` の `handle`）:

- 同じ物が、2 度届くことがある（つなぎ直した時・ほかの api も受けている時）。Redis に `SET home:quake:<id> 1 NX EX 900` をして、先に取った 1 つだけが `home.alert` を出す。
- 印に使う id は、P2P地震情報が付けた id（WebSocket では `_id`）。続報は、別の id で届くので、通る。
- 届いた物は、順に 1 つずつ片付ける（`handling` をつなぐ）。続報が、前の報を追い越さない。
- 送れなかった時は、ログに書いて、次へ進む（やり直さない）。

**届ける先**: `home` は、`home.alert` を出すだけ。`realtime` が、端末トークンでつないだ画面（タブレット）にだけ送る（2026-11-29 に、利用者が決めた。地震の知らせは、タブレットだけの働き）。スマホやパソコンで開いている画面には、出さない・鳴らさない。届いた時に、つながっていなかったタブレットには、後から届け直さない。

## 決まりと、その訳

- **家の外に尋ねるのは、api。画面は、家の外へつながない。** 壁のタブレットが、外のページを開く事も無い（ニュースの記事へのリンクを、持たないのは、このため）。
- **選ぶまでは、尋ねない。** 何も選んでいない家は、家の外へ、何も出さない。
- **送る物は、少なく。** 天気予報に送るのは、都道府県庁のある市の緯度・経度。家の住所は、どこにも送らない。
- **外が止まっていても、ホームを出す。** 取れない時は、少し前の答えで代え、それも無ければ 502 を返すだけ（ほかの面は、そのまま出る）。続けて尋ねない（1 分空ける）ので、相手が止まっている時に、画面の数だけ尋ねる事も無い。
- **P2P地震情報は、「内容や配信品質は無保証・緊急地震速報（警報）としての利活用は非推奨」と書いている**（[開発計画](../../plan.md) の 7 章）。遅れる・届かないことがある。**スマホやテレビの緊急地震速報の代わりには、ならない。** 画面にも、そのことを書いてある（設定の画面 `apps/web/src/client/manage/QuakeSettingsDialog.tsx` と、速報の画面 `apps/web/src/alerts/AlertProvider.tsx`）。この文は、消さない。
- **P2P地震情報は、同じ IP からは 2 本までしか、つなげない**（[開発計画](../../plan.md) の「分かっていて、まだ直していないこと」に記録した決まり。2026-12-01 には、公式の仕様書で確かめ直せていない）。api は、1 台ごとに 1 本つなぐので、api を 3 台より多くは並べられない（いまは 1 台）。
- **訓練・試験の知らせ（`test`）は、出さない。** 設定の画面の「試す」のための道は、api には無い（画面が、作り物の中身を、その画面だけに出す）。
- **決まった報知音は、入れない・まねない。** NHK のチャイム音などは、権利を持つ所の許しが要る。comu の音 4 つは、画面がその場で作る。使ってよいファイルを持っている時は、家の音の `alarm` に入れて、`custom` を選ぶ。
- **写真の形式は、中身から見分ける。** SVG や HTML を、画像として置かせないため。
- 踏みやすい穴:
  - `quakeAlarmSound: "custom"` を、api は、音のファイルが無くても受ける（`sounds` を見ない。モジュールどうしは import しない）。ファイルが無いのに選んで保存できないようにしているのは、設定の画面（`apps/web/src/client/manage/QuakeSettingsDialog.tsx`）。`packages/shared` の `quakeAlarmChoiceSchema` の説明では、`custom` でファイルが無い・開けない画面は、初めの音で代える。
  - 天気とニュースの覚えは、api ごと。api が何台もあれば、台ごとに、外へ尋ねる。
  - 地震を 1 度だけにする印は、**絞った後**に付ける。設定を変えた後に、同じ id がもう 1 度届けば、新しい設定で見直される。
  - `area` で、都道府県を 1 つも決めていない（`quakePlace` も `weatherPlace` も `null`）間は、取り消しのほかは、何も出ない。
  - `home` は `home.alert` を出すだけで、誰に送るかは知らない。タブレットにだけ絞るのは `realtime`（`hub.ts` の `only: "devices"`）。

## 試験

家の外には、尋ねない。回し方は、リポジトリの直下で `bun run test`。

| ファイル | 相手 | 確かめている事 |
| --- | --- | --- |
| `routes.test.ts` | DB は本物。家の外は、手で書いた `Outside`（尋ねられた事を覚える） | 初めは、初めの配置で、何も選んでいない／配置と設定を変えられるのは、管理者だけ・変えると `home.changed`／よくない配置は断る／前の版の形の配置は、初めの配置で出す／設定は、変えた物だけが変わる・知らない値は 400／場所・分野を選ぶまでは、家の外へ尋ねない／写真を入れる・並ぶ・消す／画像でない物（415）・大きすぎる物（413）・上限を越える枚数（409） |
| `outside.test.ts` | 作り物の `fetch`・作り物の時計（`now`）・`newsGapMs: 0` | 天気予報に送るのは、緯度・経度だけ・画面に渡す形／答えを覚える・同時に頼まれても 1 度／取れない時は、前の答えで代える・古すぎる答えは出さない・続けては尋ねない／形の違う返事は `null`／ニュースを、分野を順に混ぜて並べる／取れない分野があっても、取れた分野を出す |
| `rss.test.ts` | 字だけ | RSS と Atom から、見出しと時刻を取り出す／長すぎる見出しは切る／書いた所を別に取り出す／同じ出来事の、ほかの見出しを取り出す |
| `quake.test.ts` | 字と、作り物の WebSocket | `parseJst`／緊急地震速報を、全国・都道府県だけで絞る／訓練は出さない・取り消しは、いつも通す／地震情報を、震度で絞る・同じ地震は同じ id／震度の無い情報は出さない／関わりのない物は捨てる／`_id` を読む／つなぐ・捨てる・閉じる／切れたら、つなぎ直す・やめた後は、つなぎ直さない |
| `home.test.ts` | DB と Redis は本物。P2P地震情報は、作り物の `connect` | 「受ける」にするまでは、つながない・入れると、つなぎ、切ると、やめる／入れてある設定で立ち上がると、すぐにつなぐ／速報が届くと、`home.alert` を 1 度だけ出す（同じ物が 2 度届いても）／家に関わらない速報は、出さない・設定を変えると、次から効く／絞る都道府県を、天気予報の場所とは別に決められる |

- 知らせた事は、`test/helpers.ts` の `eventsDuring` で見る。「タブレットにだけ届く」事は、ここでなく、`realtime` の試験（`hub.test.ts`）と e2e が確かめる。
- e2e（`apps/web/e2e/home.spec.ts`）は、天気とニュースを、画面が api に尋ねた所で、決めた返事に差し替える（`home-support.ts`）。地震は、作り物の配信（`e2e/stack/support.ts` の `/quake`）から流す。e2e の api は、`QUAKE_WS_URL` を、そこへ向けてある。

## つながり

- [api の全体](../README.md) — `app.ts` で作る所・`startApp`・`stopApp`
- [土台](../platform.md) — `events`・`upload`・`redis`
- [データ](../data.md) — `home_board`・`home_photos`・Redis の `home:quake:*`
- [realtime](realtime.md) — `home.changed` を全部の画面へ・`home.alert` をタブレットへ
- [sounds](sounds.md) — 家の音の `alarm`（`custom` で鳴る音のファイル）
- [homeassistant](homeassistant.md) — これから、天気とニュースの窓口になる物
- [shared](../../packages/shared.md) — `home.ts`（配置・設定・天気・ニュース・`homeAlertSchema`）
- [両方が使う面](../../web/screens.md)（ホーム）・[管理の操作](../../web/manage.md)（配置・天気とニュース・写真・地震）・[地震の知らせ](../../web/alerts.md)
- [環境変数](../../operations/env.md) — `QUAKE_WS_URL`
- [開発計画](../../plan.md) の 7 章「ホームの画面」

## まだの事

決まっていて、まだ作っていない事（2026-12-01 に、利用者が決めた。[開発計画](../../plan.md#9-決まったこと決めてほしいこと) の 9 章）:

- **天気とニュースは、Home Assistant（HA）を窓口にして取る。HA を、comu に必ず要る物にする。** いまは、このモジュールが、Open-Meteo と Google ニュースへ直に尋ねていて、HA は無くても動く。
  - 天気は、HA にある `weather.*` のエンティティから、出せる提供元を comu が見つけて並べ、管理者が、そこから選ぶ形にする（いまの「47 の市から選ぶ」は、変わる）。載せ替えは、天気から。
  - 地震のほかは、例外を作らない（ニュースも HA を通す）。
- **地震の知らせだけは、HA を通さない。タブレットに固有の機能なので、タブレットのアプリが、直に受け取る形にする**（初めは「HA を通す」と決め、同じ日に変えた）。いまは、api の `quake.ts` が P2P地震情報へ 1 本つなぎ、`realtime` がタブレットにだけ送っている。
  - 決めてほしい事: P2P地震情報は、同じ IP からは 2 本まで。家のタブレットは、外からは同じ IP に見えるので、1 台ずつ直につなぐと、3 台目からは受けられない。

分かっていて、まだ直していない事（[開発計画](../../plan.md) の「分かっていて、まだ直していないこと」）:

- 地震の知らせは、api の 1 台ごとに P2P地震情報へつなぐ。api を 3 台より多くは並べられない。
- 地震の知らせは、届いた時に画面を開いていた相手にしか出ない。
- ホームの写真は、順に 1 枚ずつ取る。入れ替えた・消した写真は、画面が覚えている間（次に一覧を取り直すまで）は、出ることがある。
