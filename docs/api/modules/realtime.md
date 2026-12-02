# realtime（`apps/api/src/modules/realtime/`）

> 合図（WebSocket）と在席。api から画面へ「起きたこと」を届ける、ただ 1 つの道。
> 表は持たない。Redis の `realtime:*` だけを使う。api が何台あっても、同じ物が、同じ順で届くように作ってある。

## 役目

- **切符**: WebSocket をつなぐための、短命（30 秒）・1 回きりの切符を出す・確かめる。
- **WebSocket**: つながっている接続の束（ハブ）を持ち、合図を配る。
- **在席**: どの端末（タブレット）・どの人（ログインした利用者）が、いまつながっているかを、Redis に置いて保つ。つながった・切れたを、全部の画面へ知らせる。
- **一覧が変わった事の知らせ**: `platform/events` の `*.changed` を聞き、全部の画面へ `changed` を送る。
- **地震の知らせ**: `home.alert` を聞き、端末（タブレット）にだけ `alert` を送る。
- **選んだ相手への合図**: ほかのモジュール（`calls`・`sounds`）が頼んだ相手にだけ送る（`sendRealtime`）。
- **端末が消された時**: その端末の WebSocket を閉じ、在席から外す。

受け持たない事:

- 合図の**中身を決める**事。`call` は [calls](calls.md)、`soundEffect` は [sounds](sounds.md)、`alert` は [home](home.md) が作る。ここは、運ぶだけ。
- 映像・音声（LiveKit と、HA の WebRTC）。
- 画面から api への操作。画面 → api は、ふつうの HTTP。WebSocket で画面から来るのは `ping` だけ。
- 届かなかった合図を、後で出し直す事（溜めない。つなぎ直した画面は、`hello` と、一覧の取り直しで、いまの様子に追いつく）。
- 「最後につながった時」を残す事。`device.offline` を出すだけで、書くのは [devices](devices.md)（つなぐのは `src/app.ts`）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`websocket`（`hono/bun` の物）・`realtimeRoutes`・`startRealtime`・`stopRealtime`・`sendRealtime`・`listOnlineDeviceIds`・`listOnlineUserIds`・型 `Audience` |
| `routes.ts` | `/api/realtime` のルート（`POST /ticket`・`GET /ws`）。`createRealtimeRoutes(hub)` と、既定のハブで作った `realtimeRoutes` |
| `ticket.ts` | 切符を作る（`issueTicket`）・使う（`redeemTicket`）。Redis の `realtime:ticket:*` |
| `hub.ts` | ハブ（`createHub`・`defaultHub`）。接続の束・配る・在席を書く順番・`platform/events` を聞く・始める／止める。閉じるコード `HUB_CLOSE` |
| `presence.ts` | 在席を Redis に置く Lua（`syncInstance`・`sweepDeadInstances`・`revokeDevice`・`onlineNow`・`onlineDeviceIds`・`onlineUserIds`・`userEntry`） |
| `subscriber.ts` | api どうしの知らせ（Redis の pub/sub）を聞く、別の接続（`createSubscriber`）。チャンネルの名前（`channelName`） |
| `test-support.ts` | 試験の道具（試験からだけ import する） |
| `hub.test.ts`・`ticket.test.ts` | 試験 |

## 外との約束

### `index.ts` が出す物

| 名前 | 何か | 使う所 |
| --- | --- | --- |
| `websocket` | Bun のサーバーに渡す、WebSocket の受け口（`hono/bun` の物を、そのまま出す） | `src/index.ts`・`test/acceptance.ts`（`Bun.serve` の `websocket`） |
| `realtimeRoutes` | `/api/realtime` に載せる Hono | `src/app.ts` |
| `startRealtime()` | 聞き始める（`platform/events` と Redis）。サーバーを立てる時に 1 度 | `src/app.ts` の `startApp` |
| `stopRealtime()` | WebSocket を閉じ、在席から外し、聞くのをやめる | `src/app.ts` の `stopApp` |
| `sendRealtime(audience, message)` | 選んだ端末と利用者にだけ送る | `src/app.ts` が、`calls`・`sounds` の ports の `notify` に渡す |
| `listOnlineDeviceIds()` | いまつながっている端末の id | `src/app.ts` → `calls`・`sounds` の ports |
| `listOnlineUserIds()` | いま画面を開いている人の id | `src/app.ts` → `calls` の ports |
| `Audience`（型） | `{ deviceIds: string[]; userIds: string[] }` | |

### HTTP の道

| 道 | 誰が呼べるか | 受ける物 | 返す物 |
| --- | --- | --- | --- |
| `POST /api/realtime/ticket` | `requirePrincipal`（利用者も端末も） | 本文は無い | 200 `realtimeTicketResponseSchema`（`{ ticket, expiresAt }`）。`Cache-Control: no-store` |
| `GET /api/realtime/ws?ticket=<切符>` | **切符を持つ相手**（Cookie もヘッダも見ない） | WebSocket の握手 | WebSocket。切符が駄目でも、握手は通してから、4401 で閉じる |

失敗:

| 道 | 返事 | いつ |
| --- | --- | --- |
| `POST /api/realtime/ticket` | 401 `unauthenticated` | 送り主が無い |
| `GET /api/realtime/ws` | 426 `upgrade_required` | WebSocket でない、ふつうの `GET`（切符は使われない） |
| | WebSocket を 4401 で閉じる | 切符が無い・形が違う・知らない・期限切れ・使用済み |

### WebSocket を流れる物（形は `packages/shared/src/realtime.ts`）

api → 画面（`realtimeServerMessageSchema`）:

| `type` | 中身 | 誰に届くか | 元 |
| --- | --- | --- | --- |
| `hello` | `onlineDeviceIds`・`onlineUserIds`・`webBuild`（画面を配っている時だけ） | つないだ本人に、つながった直後に 1 度 | ハブ |
| `presence` | `deviceId`・`online` | 全部の接続 | 在席（端末の、最初の 1 本が開いた・最後の 1 本が閉じた） |
| `userPresence` | `userId`・`online` | 全部の接続 | 在席（人の、最初の 1 つが開いた・最後の 1 つが閉じた） |
| `changed` | `topic`（`rooms`・`devices`・`sounds`・`users`・`calls`・`home`・`cameras`） | 全部の接続 | `platform/events` の `<topic>.changed` |
| `alert` | `alert`（`homeAlertSchema`） | **端末（タブレット）だけ** | `platform/events` の `home.alert` |
| `call` | `call`（`callSchema`） | その通話にいる端末と利用者だけ | `calls` が `sendRealtime` で |
| `soundEffect` | `effect`・`from` | 鳴らす先のタブレットだけ | `sounds` が `sendRealtime` で |
| `pong` | — | `ping` を送った接続 | ハブ |

画面 → api（`realtimeClientMessageSchema`）: `{ type: "ping" }` だけ。

### 閉じる時のコード

| コード | 名前 | いつ | 画面がする事 |
| --- | --- | --- | --- |
| 4401 | `REALTIME_CLOSE.badTicket` | 切符が無い・違う・切れている・使用済み | 新しい切符をもらって、つなぎ直す |
| 4403 | `REALTIME_CLOSE.revoked` | 送り主がいなくなった（端末が消された） | つなぎ直さず、`GET /api/me` からやり直す |
| 1001 | `HUB_CLOSE.goingAway` | api が止まる（止まりかけの api に、つないだ時も） | つなぎ直す |
| 1008 | `HUB_CLOSE.idle` | `ping` が来なくなった（60 秒） | つなぎ直す |
| 1011 | `HUB_CLOSE.failed` | api の中で失敗した（在席を書けない、など） | つなぎ直す |
| 1012 | `HUB_CLOSE.resync` | Redis の知らせを、聞き逃したかもしれない | つなぎ直す（新しい `hello` で、いまの在席が届く） |

`REALTIME_CLOSE` は `packages/shared`（画面も使う）、`HUB_CLOSE` は `hub.ts`（どれも「つなぎ直せばよい」ので、画面は見分けなくてよい）。

### イベント

| 向き | 名前 | すること |
| --- | --- | --- |
| 聞く | `rooms.changed`・`devices.changed`・`sounds.changed`・`users.changed`・`calls.changed`・`home.changed`・`cameras.changed` | 全部の接続へ `{ type: "changed", topic }` |
| 聞く | `home.alert`（`{ alert }`） | 端末にだけ `{ type: "alert", alert }`（`only: "devices"`） |
| 聞く | `device.deleted`（`{ deviceId }`） | `revokeDevice`: 在席から外し、全部の api に「この端末の WebSocket を閉じる」と知らせる。消された印を 60 秒残す |
| 出す | `device.offline`（`{ deviceId, at }`） | 端末の、最後の接続が切れた時。**api が何台あっても 1 度だけ**。人には出さない。消された端末にも出さない |

聞き始めるのは `start()` の中（`bus.on`）。止める時に、全部やめる。

### ports

無い（ほかのモジュールに頼む事が無い）。逆に、ほかのモジュールの ports の中身（`notify`・`onlineDeviceIds`・`onlineUserIds`）は、ここが出す関数。

### 持っているデータ（Redis だけ）

| 鍵・チャンネル | 何か |
| --- | --- |
| `realtime:ticket:<切符の SHA-256>` | 切符をもらった送り主（JSON）。30 秒・使うと消える |
| `realtime:presence:online` | ハッシュ `{ 相手 → 開いている WebSocket の数（全部の api の合計） }` |
| `realtime:presence:instances` | 整列集合 `{ api の id → 最後に「生きている」と書いた時 }` |
| `realtime:presence:instance:<api の id>` | ハッシュ `{ 相手 → その api で開いている数 }` |
| `realtime:revoked:<端末の id>` | 消された端末の印（60 秒） |
| チャンネル `realtime:db<DB の番号>:fanout` | api どうしの知らせ（pub/sub） |

「相手」は、端末なら端末の id そのまま、人なら `user:<利用者の id>`（`userEntry`）。→ [データ](../data.md)

## 動き

### つなぐ（切符 → WebSocket → 在席 → `hello`）

```mermaid
sequenceDiagram
  participant S as 画面
  participant A as api（routes・hub）
  participant R as Redis
  participant O as ほかの画面
  S->>A: POST /api/realtime/ticket（Cookie か 端末トークン）
  A->>R: SET realtime:ticket:（切符の SHA-256） 送り主 PX 30000
  A-->>S: { ticket, expiresAt }
  S->>A: GET /api/realtime/ws?ticket=…（WebSocket）
  A->>R: GETDEL realtime:ticket:（切符の SHA-256）
  Note over A: 送り主が決まる。hub.connect（state = opening）
  A->>R: EVAL 在席を書く（この api の数を丸ごと。0 → 1 なら PUBLISH presence）
  R-->>A: pub/sub: presence（全部の api に）
  A-->>O: { type: "presence", deviceId, online: true }
  A->>R: HKEYS realtime:presence:online
  A-->>S: { type: "hello", onlineDeviceIds, onlineUserIds, webBuild? }
  Note over A: state = open。opening の間に来た物を、hello の後で送る
  loop 20 秒ごと
    S->>A: { type: "ping" }
    A-->>S: { type: "pong" }
  end
```

順に:

1. 画面が `POST /api/realtime/ticket`。`issueTicket` が、32 バイトの乱数（base64url・43 文字）を作り、Redis に、SHA-256 を鍵にして、送り主（`principal` の JSON）を 30 秒だけ置く。
2. 画面が `GET /api/realtime/ws?ticket=…` でつなぐ。`requireUpgrade` が、WebSocket でない `GET` を 426 で断る（この時、切符は使わない）。
3. `redeemTicket` が、切符を `GETDEL`（読むのと消すのを 1 度に）。形が違う物は、Redis を読まずに `null`。
4. 切符が駄目なら、**握手は通してから**、`onOpen` で 4401 で閉じる。
5. 切符が通れば、`onOpen` で `hub.connect(principal, socket)`。ハブは、接続を `opening` で束に足す。
6. `open()`: 先に在席を書く（`sync()`）。消された端末なら、ここで 4403 で閉じられる。書けたら、いまの在席（`onlineNow()`）と画面の版（`readWebBuild`）を読み、`hello` を送って `open` にする。`hello` には、自分も入っている。
7. `opening` の間に届いた合図は、`pending` に溜めて、`hello` の**後**で送る（`hello` が、いつも最初に届く）。

### 在席の保ち方

在席は「**この api で開いている、相手ごとの WebSocket の数**」を、Redis に書いて保つ。

- 開いた・閉じたのたびに、ハブは、**いまの数を丸ごと**渡す（`syncInstance`）。Lua が、前に書いた分（`realtime:presence:instance:<id>`）との差だけ、合計（`realtime:presence:online`）を動かす。
- 合計が 0 → 1 以上になったら「つながった」、0 になったら「切れた」を、**同じ Lua の中で** `PUBLISH` する。数を変えるのと、知らせるのが 1 回なので、知らせの順は、起きた順と同じになる。
- 「切れた」の端末（人は入らない）は、Lua の返り値で、数を 0 にした 1 回にだけ返る。ハブは、それを `device.offline` として出す（だから、api が何台あっても 1 度）。
- 人は、スマホとパソコンなど、いくつも画面を開く。数の合計で「1 つでも開いているか」を見るので、**いくつ開いていても 1 人**。最後の 1 つが閉じた時に、`userPresence` の `online: false` が流れる。
- 在席を書く仕事は、**1 つずつ順に**行う（`enqueue`）。まだ始まっていない「書く」があれば、重ねて頼まれても、それを待つだけ（`queuedSync`）。
- 15 秒ごと（`heartbeatMs`）に、数を書き直す（「生きている」の印にもなる）。続けて、落ちた api の分を掃く。

「丸ごと渡して、差で動かす」ので、掃かれた後でも、Redis が空になった後でも、次の 1 回（遅くとも 15 秒後）で、元に戻る。

### api が落ちた時（掃く）

api が落ちると、その api の分は、誰も減らせない。だから:

1. どの api も、15 秒ごとに、`realtime:presence:instances` に「生きている」時刻を書く（Redis の時計 `TIME` で。api どうしの時計がずれていても困らない）。
2. どの api も、15 秒ごとに `sweepDeadInstances` を呼ぶ。45 秒（`staleAfterMs`）より長く書いていない api の分を、合計から引き、その api の鍵を消す。
3. それで 0 になった相手には、「切れた」が流れる。端末は、掃いた api が `device.offline` を出す。同時に何台が掃いても、受け取るのは 1 台だけ（Lua が 1 回で行う）。

落ちてから「切れた」になるまでは、45〜60 秒。行儀よく止まる時（`stop()`）は、`release` を付けて書き、その場で外れる。

### 一覧が変わった事を、全部の画面へ（`changed`）

1. 変えたモジュールが `events.emit("rooms.changed", {})`。
2. ハブ（`start()` で `bus.on` してある）が、Redis の pub/sub へ `{ kind: "send", message: { type: "changed", topic: "rooms" } }` を `PUBLISH` する。
3. 全部の api の購読の接続（`subscriber.ts`）に届く。それぞれのハブ（`onFanout`）が、自分の WebSocket へ配る。
4. 画面は、その一覧を取り直す。

**自分の接続へ送る時も、いったん Redis を通す。** api が何台あっても、同じ道を通るので、どの api につながっていても、同じ物が、同じ順で届く。

pub/sub を流れる物（`fanoutSchema`）:

| `kind` | 中身 | 意味 |
| --- | --- | --- |
| `send` | `message`・`to?`（`{ deviceIds, userIds }`）・`only?`（`"devices"`） | `to` が無ければ全員。あれば、その端末と利用者だけ。`only: "devices"` なら、端末の接続にだけ |
| `revoke` | `deviceId` | その端末の WebSocket を、4403 で閉じる |

在席の知らせ（`presence`・`userPresence`）は、Lua（`presence.ts`）が、同じ `send` の形で流す。読めない物がチャンネルに流れても、捨てるだけ（落ちない）。

### 選んだ相手にだけ送る（`sendRealtime`）

`calls`（`call`）と `sounds`（`soundEffect`）が、`src/app.ts` から渡された `notify` で呼ぶ。`{ kind: "send", message, to: audience }` を `PUBLISH` する。どの api につながっていても届き、同じ相手の**全部の WebSocket** に届く（人への通話が、その人の全部の画面で鳴るのは、これ）。相手が空なら、何もしない。つながっていない相手には、届かないだけ（失敗にしない）。

### 端末が消された時

1. `devices` が `device.deleted` を出す。
2. ハブが `revokeDevice`（Lua）: ①消された印 `realtime:revoked:<id>` を 60 秒置く、②どの api の分からも、その端末を外す、③合計から外し、いたなら「切れた」（`presence` の `online: false`）を流す、④`{ kind: "revoke", deviceId }` を流す。
3. 全部の api が、その端末の WebSocket を 4403 で閉じる。
4. **消される前にもらった切符**でつないで来ても、在席を書く Lua が、印を見て入れず、ハブが 4403 で閉じる（`hello` も届かない）。印は、切符の期限（30 秒）の 2 倍と、在席を書く間隔（15 秒）の 4 倍の、長い方（＝60 秒）だけ残す。

消された端末には、`device.offline` を出さない（「最後につながった時」を残す先が、もう無い）。

### 黙った接続を閉じる

- 画面は 20 秒ごと（`REALTIME_PING_INTERVAL_SECONDS`）に `ping` を送り、ハブは `pong` を返す。
- ハブは 5 秒ごとに見回り、60 秒（`ping` の間隔の 3 倍）何も**読める物**を送ってこない接続を、1008 で閉じて、在席から外す。
- 読めない物（JSON でない・スキーマに合わない・1024 文字より長い・文字列でない）は捨てる。**生きている印にもしない。**

### Redis の知らせを聞く接続が切れた時

1. `subscriber.ts` は、`autoReconnect: false` の `RedisClient` を、ふつうの `redis` とは別に 1 本持つ。接続には `comu-realtime-<api の id>` という名前を付ける（`CLIENT SETNAME`。Redis の `CLIENT LIST` で、どの api の接続かが分かる）。
2. 切れたら（`onclose`）、1 秒（`resubscribeMs`）後に、**接続を作り直して**、聞き直す。できなければ、また 1 秒後に試す。
3. 聞き直せたら、ハブは、つながっている WebSocket を**全部 1012 で閉じる**（`dropAll`）。切れていた間の知らせは、取り戻せない。つなぎ直してもらえば、新しい `hello` で、いまの在席が届く。

### 始める・止める

- `start()`: 購読を始める → 在席を書き、落ちた api の分を掃く → `platform/events` を聞き始める → 見回りのタイマー（15 秒・5 秒）を掛ける → 新しい WebSocket を受け始める（`accepting`）。
- `stop()`: 受けるのをやめる → タイマーと `bus.on` を外す → 全部の WebSocket を 1001 で閉じる → `release` で、この api の分を在席から全部外す（最後の接続だった端末は、ここで「切れた」になる）→ 購読をやめる。
- 始める・止めるは、重ならないように 1 つずつ行う（`serialized`）。どちらも、何度呼んでもよい。
- api の id（`instanceId`）は、`start()` のたびに、新しい UUID。

## 決まりと、その訳

- **WebSocket の送り主は、切符だけで決める（Cookie もヘッダも見ない）。** ブラウザの WebSocket は、ヘッダを付けられない（端末トークンを運べない）。だから、先に HTTP で切符をもらい、URL で渡す。切符は、30 秒・1 回きり。
- **切符は、Redis に SHA-256 だけを置く。** 切符は秘密。Redis を読めても、つなげない。
- **切符が駄目でも、握手は通してから閉じる。** 握手を断ると、ブラウザには、理由（コード）が見えない。4401 を見せて、「新しい切符で、つなぎ直す」と分からせる。
- **WebSocket でない `GET` には、切符を使わせない（426）。** 切符を `GETDEL` する前に、`requireUpgrade` が断る。
- **送る物は、全部いったん Redis の pub/sub に流す**（自分の接続へ送る時も）。api が何台あっても同じ道を通るので、どの api につながっていても、同じ物が、同じ順で届く。
- **在席の「数を変える」と「知らせる」は、Lua で 1 回にまとめる。** 知らせの順が、起きた順と同じになる。「切れた」を受け取るのも、数を 0 にした 1 回だけになる。
- **在席は、開いた・閉じたのたびに、丸ごと書き直す。** 掃かれた後でも、Redis が空になった後でも、次の 1 回で元に戻る。
- **チャンネルの名前に、Redis の DB の番号を入れる。** pub/sub は、DB の番号で分かれない。開発（0 番）・試験（1 番〜）・e2e（15 番）は同じ Redis を使うので、名前で分けないと、互いの合図が混ざる。
- **pub/sub を聞く接続は、別に 1 本持つ。** 聞いている間の `RedisClient` は、ほかのコマンドを送れない。
- **購読の接続は、自動のつなぎ直しを使わない。** Bun 1.4.5 の `RedisClient` は、切れた後に自分でつなぎ直しても、`SUBSCRIBE` をやり直さない（つながっているのに、何も届かなくなる）。だから、切れたら作り直す。
- **黙った接続は、ハブが自分で見て閉じる。** Bun の WebSocket にも `idleTimeout`（既定 120 秒）があるが、Bun が自分で送る ping に、ブラウザが返事をするだけで延びる（画面が固まっていても、切れない）。だから、「`ping` の**メッセージ**が来ているか」を見る。
- **1 本への送信の失敗で、ほかへ配るのを止めない**（`send` は、失敗を記録して続ける）。
- **地震の知らせ（`alert`）は、端末（タブレット）にだけ送る。** タブレットだけの働き（利用者が決めた）。人の画面（スマホ・パソコン）には、送らない。
- **`hello` に `webBuild` を入れるのは、画面を配っている時だけ**（`WEB_DIST` がある＝本番）。タブレットが、開いている画面の版と比べて、新しい版に気づくため。版は、api が動いている間は変わらないので、1 度だけ読む。
- **鍵を名前から組み立てて読む Lua は、Redis Cluster では使えない。** comu の Redis は 1 台。

踏みやすい穴:

- **合図は、溜めない。** 届いた時に、つながっていなかった画面には、届かない。画面は、つなぎ直したら、`hello` を見て、一覧を取り直す。新しい合図を足す時は、「つなぎ直した後に、HTTP で、いまの様子を取れるか」を、必ず考える（`call` には `GET /api/calls/current` がある）。
- **`platform/events` を聞くのは `start()` の後。** それより前に出た知らせは、画面へ届かない。
- **接続の送り主は、切符をもらった時の写し。** つないだ後に、利用者がログアウトしても、その WebSocket は、次に切れるまで開いたまま（「まだの事」）。端末が**消された**時だけは、すぐ閉じる。
- **`changed` の topic を足す時は、3 か所**: `platform/events.ts` の `DomainEvents`・`hub.ts` の `bus.on`・`packages/shared/src/realtime.ts` の `topic`。画面の側（`apps/web/src/realtime/`）も足す。知らない topic の合図は、古い画面が捨てる。
- **`test/helpers.ts` の `eventsDuring` は、名前を並べた知らせしか聞かない。** `DomainEvents` に知らせを足したら、`names` にも足す。

## 試験

`apps/api` の中で `bun test src/modules/realtime`。本物のサーバー（`Bun.serve`）を立て、本物の WebSocket でつなぐ。Redis は本物。api を「もう 1 台」立てる時は、同じプロセスの中に、ハブ・ルート・サーバーを、もう 1 組作る（`startInstance`）。

| ファイル | 確かめる事 |
| --- | --- |
| `ticket.test.ts` | 切符は、利用者と端末だけがもらえる。返事は約束の形で、期限は `REALTIME_TICKET_TTL_SECONDS` 後。Redis に置くのは SHA-256 だけで、期限が来れば消える。1 度だけ使える（同時に使っても、通るのは 1 つ）。切符が無い・形が違う・知らない・期限切れ・使用済みなら 4401。入口は、送り主（Cookie・ヘッダ）ではなく切符で決まる。ふつうの `GET` は 426 で、切符を使わない |
| `hub.test.ts` | **`hello`**: 画面を配っている時は、画面の版が入る。いまの在席が届く。**在席**: 端末がつながる・切れるが全員に届き、切れたら `device.offline`。人も数える（いくつ開いても 1 人。最後を閉じると「いなくなった」）。api が落ちた・止まった時も、そこにいた人は、いなくなる。同じ端末が 2 本つないでいる間は、1 本閉じても「切れた」にならない。**合図**: `ping` に `pong`。読めない物が来ても落ちない。`*.changed` は全員に届く。`home.alert` は、端末にだけ届く（人の画面には、届かない）。`sendTo` は、選んだ端末と利用者にだけ（どの api でも・同じ相手の全部の WebSocket に）。**端末の削除**: 4403 で閉じ、在席から外れる。消される前の切符も通らない。`device.offline` は出さない。**api が 2 台**: 在席・`changed`・端末の削除が、もう 1 台の相手にも届く。**落ちた api**: 残った api が掃いて、「切れた」と `device.offline` を 1 度だけ。戻れば元に戻る。同時に掃いても、受け取るのは 1 つ。Redis が空になっても、次に「生きている」と書く時に戻る。**黙った接続**: 閉じて、在席から外す。`ping` を送り続ける相手は残る。**止める**: `stopRealtime` は、閉じて・外して・聞くのをやめる（2 度呼んでも、また始めてもよい）。**pub/sub**: チャンネルは DB の番号で分ける。読めない物が流れても落ちない。購読の接続が切れたら、聞き直して、WebSocket は 1012 で閉じる |

`test-support.ts` の道具: `startInstance`（api をもう 1 台）・`serve`・`openSocket`（届いた物が、約束に合うことも確かめる）・`createBus`（`platform/events` とは別の道。プロセスが分かれているのと同じにする）・`offlineEvents`・`until`・`dumpPresence`・`killRedisClient`（Redis の側から、購読の接続を切る）・`rawRedis`・`cleanup`。

`openSocket` の `next()` は、端末の在席を見やすくするために、`userPresence` を飛ばし、`hello` から `onlineUserIds` を外す。人の在席を見る時は `nextRaw()` を使う。

`app.ts` を通した確かめは `src/realtime.acceptance.test.ts`（切符なしは 4401・在席が届き、切れた時刻が一覧に残る・端末を消すと 4403）。画面を通した確かめは `apps/web/e2e/realtime.spec.ts`（[画面を通した試験](../../web/e2e.md)）。

## つながり

- 起動（`websocket` を渡す所）・`startApp`・ports の中身: [api の全体](../README.md)
- `platform/events`（`DomainEvents` の全部）・`readWebBuild`: [土台](../platform.md)
- Redis の鍵とチャンネル: [データ](../data.md)
- 合図の中身を作る所: [calls](calls.md)（`call`・`calls.changed`）・[sounds](sounds.md)（`soundEffect`）・[home](home.md)（`alert`）
- `device.deleted` を出す・`device.offline` で「最後につながった時」を書く: [devices](devices.md)
- 送り主（切符に入る物）: [auth](auth.md)・[devices](devices.md)
- 形の約束（`realtimeServerMessageSchema`・`REALTIME_CLOSE`・`REALTIME_TICKET_TTL_SECONDS`・`REALTIME_PING_INTERVAL_SECONDS`）: [shared](../../packages/shared.md)
- 画面の側（つなぐ・`ping`・つなぎ直す・取り直す・つながらない時の出し方）: [合図の受け取り](../../web/realtime.md)
- 設計と訳: [開発計画](../../plan.md) の 2 章（全体の形）

## まだの事

- **ログアウトしても、同じ利用者が別のタブで開いている WebSocket は、次に切れるまで開いたまま**（届くのは、在席と「一覧が変わった」と、その人あての合図）。次につなぎ直す時に、切符がもらえない。→ [開発計画](../../plan.md) の 7 章「分かっていて、まだ直していないこと」
- **Bun の Redis クライアントは、切れてつなぎ直した後に、購読を戻さない。** いまは、購読の接続を作り直し、つながっている画面には、つなぎ直してもらっている。Bun が直したら、`subscriber.ts` を見直す。→ 同上
- **Hono の `hono/bun`（WebSocket）は、v5 で `@hono/bun` に移る予定。** Hono を 5 に上げる時に、`index.ts`・`routes.ts` の import を直す。→ 同上
- **地震の知らせは、タブレットのアプリが、直に受け取る形にすると決まった**（2026-12-01。まだ作っていない。Home Assistant は通さない）。いまは、api の `home` が上流（P2P地震情報）へつなぎ、ここが `home.alert` を端末にだけ送っている。作り替えた後に、`alert` の合図と `only: "devices"` が残るかは、まだ決まっていない。→ [開発計画](../../plan.md) の 9 章
- **画面を、キオスク（壁のタブレット）とクライアント（スマホ・パソコン）に分けている途中**（2026-12-01 に決まり、同じ日に、画面のファイルを分けた。分ける鍵は、送り主）。api は、変えていない。いまも、「端末トークンでつないだか」で、タブレットを見分けている（`alert`・`soundEffect`）。→ [開発計画](../../plan.md) の 9 章
