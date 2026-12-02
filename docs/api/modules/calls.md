# calls（`apps/api/src/modules/calls/`）

> 通話と放送（かける・出る・出ない・途中から入る・切る）と、出られなかった呼び出し（不在着信）を受け持つモジュール。
> LiveKit に触るのは、ここだけ。持つテーブルは `calls` と `call_participants`。

## 役目

受け持つ事:

- 通話を作り、宛先（端末 1 台・部屋・全部の端末・人）を、いま呼べる相手の一覧に直す。
- 通話の状態（`ringing` → `active` → `ended`）と、参加者ごとの状態を、PostgreSQL に置いて進める。
- LiveKit の部屋を作る・消す、参加用のトークンを 1 人ずつに出す、LiveKit の webhook を受ける。
- 通話が変わるたびに、その通話にいる全員へ `{ type: "call", call }` を送り、家じゅうの画面へ `calls.changed` を知らせる。
- 裏の仕事: 呼び出しの期限（45 秒）を見る・LiveKit の中の実際の参加者と突き合わせる・消された端末を通話から外す。
- 不在着信の一覧と、「見ました」（`call_participants.dismissedAt`）。

受け持たない事:

- 端末・部屋・人の一覧と、在席（誰がつながっているか）。これは `devices`・`rooms`・`auth`・`realtime` の持ち物で、`ports.ts` を通して貰う。
- 合図を画面へ届ける事（WebSocket）。届けるのは `realtime`。calls は「誰に、何を」だけを決める。
- 映像と音声そのもの。画面と LiveKit の間を直に流れる（api は通らない）。
- 呼び出し音・自動で出る動き・通話の画面。画面の側（[web の通話](../../web/calls.md)）がする。api は「自動で入る印」（`autoJoin`）を付けるだけ。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createCalls` と、型 `CallPorts`・`DirectoryDevice` を出す。 |
| `calls.ts` | 組み立て。`createCalls(ports, options)` が、ルートと、裏の仕事（`start`・`stop`・`tick`）を作る。試験で長さを変えるための `CallOptions` もここ。 |
| `service.ts` | 中身の全部。かける（`start`）・出る（`answer`）・出ない（`decline`）・途中から入る（`join`）・切る（`leave`）・いまの通話（`current`）・続いている通話（`ongoing`）・不在着信（`missed`・`dismissMissed`）と、人の操作でない変更（`deviceDeleted`・`participantGone`・`expireRings`・`reconcile`）。通話を変える時は、必ず中の `change` を通す。 |
| `rules.ts` | 通話が「始まる・終わる」の決まり（`judge`）。DB も LiveKit も見ない。参加者の状態だけから決める。 |
| `livekit.ts` | LiveKit とのやりとり（`createLiveKit`）。部屋を作る・消す、1 人を出す、いまいる参加者、残っている部屋、トークン、webhook の署名の確かめ。 |
| `routes.ts` | HTTP の道（`/api/calls` の下）。本文を確かめ、`service.ts` を呼び、失敗の訳を status と code に直す。 |
| `ports.ts` | ほかのモジュールに頼む事の型（`CallPorts`）。 |
| `test-support.ts` | 試験の道具（試験からだけ import する）。作り物の家（ports）・api を何台も立てる・本物の LiveKit に入る・署名付きの webhook を作る。 |
| `rules.test.ts`・`calls.test.ts`・`background.test.ts`・`webhook.test.ts`・`missed.test.ts` | 試験（下の「試験」）。 |

## 外との約束

### `index.ts` が出す物

- `createCalls(ports: CallPorts, options?: CallOptions)` — 返る物は `{ routes, start(), stop(), tick() }`。
  - `routes`: Hono のルート。`app.ts` が `/api/calls` に載せる。
  - `start()`: 裏の仕事を始める（`startApp` が呼ぶ）。何度呼んでもよい。
  - `stop()`: 裏の仕事を止め、走っている 1 回分が終わるのを待つ（`stopApp` が呼ぶ）。何度呼んでもよい。
  - `tick()`: 裏の仕事の 1 回分を、いま行う（試験のため。`start` していなくても使える）。
- 型 `CallPorts`・`DirectoryDevice`。

### ports（`ports.ts`）と、渡す所

calls は、ほかのモジュールを import しない。要る物は `CallPorts` に型で書き、中身は `apps/api/src/app.ts` が渡す。

| port | すること | `app.ts` が渡す中身 |
| --- | --- | --- |
| `listDevices()` | 全部の端末（`id`・`name`・`roomId`・`roomName`・`autoAnswer`） | `devices` の `listDevices()` に、`rooms` の `listRooms()` の名前を付けた物 |
| `onlineDeviceIds()` | いまつながっている端末の id | `realtime` の `listOnlineDeviceIds` |
| `listUsers()` | 全部の人（`id`・`name`） | `auth` の `listUsers` |
| `onlineUserIds()` | いま画面を開いている人の id | `realtime` の `listOnlineUserIds` |
| `notify(audience, message)` | 選んだ端末と人の画面へ、合図を送る。つながっていない相手には、届かないだけ | `realtime` の `sendRealtime` |

### HTTP の道（`/api/calls` の下）

送り主（principal）は、利用者でも端末でもよい（どの道も `requirePrincipal`。webhook だけは別）。
送り主がいなければ 401 `unauthenticated`。本文か `:id`（UUID）の形が違えば 400 `invalid_request`。
スキーマは `packages/shared/src/calls.ts`（[shared](../../packages/shared.md)）。

| 道 | すること | 本文 → 返事 | 断る時 |
| --- | --- | --- | --- |
| `POST /` | かける | `startCallRequestSchema` → 201 `joinCallResponseSchema`（`call` と、かけた側の `media`） | 400 `invalid_request`（人への放送も、ここ）／404 `target_not_found`（知らない端末・部屋・人）／409 `already_in_call`（自分が、もうどこかの通話に、呼ばれているか入っている）／409 `nobody_reachable`（宛先に、つながっていて空いている相手がいない）／503 `media_unavailable`（LiveKit の部屋を用意できない） |
| `POST /:id/answer` | 出る | 本文なし → 200 `joinCallResponseSchema`（出た側の `media`） | 404 `call_not_found`（その通話が無い・自分が参加者でない）／409 `call_ended`／409 `not_ringing`（呼び出されていない。かけた側・もう出た側） |
| `POST /:id/decline` | 出ない | 本文なし → 200 `callResponseSchema` | `answer` と同じ |
| `POST /:id/join` | 途中から入る | 本文なし → 200 `joinCallResponseSchema` | 404 `call_not_found`／409 `call_ended`／409 `not_joinable`（放送・まだ誰も出ていない通話）／409 `already_in_call`（この通話か、ほかの通話に、もういる） |
| `POST /:id/leave` | 切る・やめる | 本文なし → 200 `callResponseSchema` | 404 `call_not_found`（その通話が無い・自分が参加者でない） |
| `GET /current` | 自分が `ringing` か `joined` の通話（無ければ `null`） | → 200 `currentCallResponseSchema` | — |
| `GET /ongoing` | 家の中で続いている通話と放送の全部（呼び出し中も。古い順） | → 200 `ongoingCallsResponseSchema` | — |
| `GET /missed` | 自分への不在着信のうち、片付けていない物（新しい順。20 件まで） | → 200 `missedCallsResponseSchema` | — |
| `POST /missed/dismiss` | `until` までに始まった不在着信を「見た」にする | `dismissMissedCallsRequestSchema` → 204 | — |
| `POST /livekit/webhook` | LiveKit からの知らせ | LiveKit の本文 → 200 `{ ok: true }` | 401 `invalid_signature`（署名が無い・違う・本文と合わない） |

細かい事:

- `leave` は、何度呼んでもよい。もう出ていても、通話が終わっていても、そのままの通話を返す。呼び出されている途中の `leave` は「出ない」（`declined`）になる。
- `join` を、まだ呼び出されている最中の相手が呼ぶと、`answer` と同じになる（行は足さない）。
- 「自分」は、利用者か端末（`whoOf`）。ブラウザやタブごとではない。同じ人が別の画面でかけた通話も、`GET /current` に返る。
- 通話にいない送り主には、その通話は「無い」（404）と答える。あるかどうかを教えない。

### 合図と、知らせ

| 何 | どこへ | いつ |
| --- | --- | --- |
| `{ type: "call", call }`（`realtimeServerMessageSchema`） | `ports.notify` で、その通話の参加者の全員（端末の id と人の id。もう出た・断った相手にも） | 通話か参加者が変わるたびに 1 度。通話のいまの全部が入っているので、画面は前の物と置き換える |
| `calls.changed`（`platform/events`） | `realtime` が聞いて、全部の画面へ `{ type: "changed", topic: "calls" }` を送る | 通話が変わった後（commit の後）と、不在着信を片付けた後。画面は `GET /ongoing` と `GET /missed` を取り直す |

聞く知らせは 1 つ: `device.deleted`（`devices` が出す）。聞くのは `start()` から `stop()` の間だけ。

### テーブルと、外の物

- テーブル: `calls`（通話 1 回。`kind`・`status`・`endReason`・`ringUntil`・`answeredAt`・`endedAt`）と `call_participants`（通話の中の 1 人。`role`・`deviceId` か `userId`・`name`・`roomId`・`roomName`・`state`・`autoJoin`・`joinedAt`・`leftAt`・`dismissedAt`）。詳しくは [データ](../data.md)。
  - `deviceId`・`userId` は、外部キーにしていない。端末や人が消されても、通話の記録は残す。
  - `name`・`roomId`・`roomName` は、通話を始めた時（途中から入った時）の写し。後で名前や部屋が変わっても、記録は変えない。
- Redis の鍵は、持たない。
- 環境変数: `LIVEKIT_URL`（api から見た LiveKit）・`LIVEKIT_PUBLIC_URL`（画面から見た LiveKit。`media.url` に入れて渡す）・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`・`CALL_RING_SECONDS`（呼び出す秒数。初めの値は `packages/shared` の `CALL_RING_SECONDS` = 45。試験で短くする時だけ変える）。[環境変数](../../operations/env.md)。

### LiveKit とのやりとり（`livekit.ts`）

| すること | LiveKit の何を呼ぶか | 細かい事 |
| --- | --- | --- |
| 部屋を作る | `RoomServiceClient.createRoom({ name: 通話の id, emptyTimeout })` | `emptyTimeout` は、呼び出す秒数 + 60 秒（`EMPTY_ROOM_MARGIN_SECONDS`）。誰も入らないまま残す長さ |
| 部屋を消す | `deleteRoom(通話の id)` | 中にいる全員が切れる。もう無い部屋（`not_found`）は、黙って済ませる |
| 1 人を出す | `removeParticipant(通話の id, 参加者の id)` | もういなければ、黙って済ませる |
| いまいる参加者 | `listParticipants(通話の id)` | 状態が `DISCONNECTED` の物は除く |
| 残っている部屋 | `listRooms(通話の id の並び)` | 終わった通話の部屋が残っていないかを見る |
| トークン | `AccessToken`（identity = 参加者の id・name = 参加者の名前・`ttl` = 600 秒 = `MEDIA_TOKEN_TTL_SECONDS`） | 許す事は `roomJoin`・`room` = 通話の id・`canPublish`・`canPublishData`（`canPublish` と同じ）・`canSubscribe: true` |
| webhook を読む | `WebhookReceiver.receive(本文, Authorization ヘッダ)` | 署名（JWT と、本文の SHA-256）が合わなければ `null` |

- LiveKit の返事を待つのは 5 秒まで（`REQUEST_TIMEOUT_SECONDS`）。`failover: false`。
- 部屋の名前は通話の id、名乗り（identity）は参加者の行の id。だから、開発の api・e2e の api・試験が同じ LiveKit を使っても、混ざらない。
- LiveKit に送るのは、通話の id・参加者の id・参加者の名前だけ。LiveKit から貰って残す物は、無い（「いる・いない」を見て、DB の状態を変えるだけ）。

## 動き

### 通話の状態

通話（`calls.status`）は、`ringing`（かけた側だけが入っていて、受ける側を呼び出している）→ `active`（受ける側が 1 人でも入った）→ `ended` と進む。後戻りはしない。

```mermaid
stateDiagram-v2
    [*] --> ringing: かける（POST /api/calls）
    ringing --> active: 受ける側の 1 人が joined になった
    ringing --> ended: cancelled（かけた側が、誰も出る前にやめた）
    ringing --> ended: declined（受ける側の全員が、出ないと答えた）
    ringing --> ended: no_answer（誰も出ないまま、期限が過ぎた）
    ringing --> ended: failed（LiveKit の部屋を用意できなかった）
    active --> ended: hung_up（入っているのが 1 人以下で、呼び出し中もいない）
    active --> ended: hung_up（放送で、かけた側がいなくなった）
    ended --> [*]
```

参加者（`call_participants.state`）も、進む一方。

```mermaid
stateDiagram-v2
    [*] --> joined: かけた側・途中から入った側
    [*] --> ringing: 呼ばれた側
    ringing --> joined: 出る（answer。join でも同じ）
    ringing --> declined: 出ない（decline・leave・端末が消された）
    ringing --> missed: 期限が過ぎた・出る前に通話が終わった
    joined --> left: 切る（leave）・LiveKit からいなくなった・通話が終わった・端末が消された
```

決まり（`rules.ts` の `judge`。参加者が変わるたびに、`service.ts` の `settle` が呼ぶ）:

| 通話の状態 | 条件 | 行き先 |
| --- | --- | --- |
| `ringing` | かけた側が `joined` でない | `ended`・`cancelled` |
| `ringing` | 受ける側の誰かが `joined` | `active`（`answeredAt` を入れる） |
| `ringing` | 受ける側に `ringing` がいない | `ended`。呼び出しの期限のための変更なら `no_answer`、そうでなければ `declined` |
| `ringing` | そのほか | そのまま |
| `active` | 放送（`broadcast`）で、かけた側が `joined` でない | `ended`・`hung_up` |
| `active` | `joined` が 2 人より少なく、`ringing` もいない | `ended`・`hung_up` |
| `active` | そのほか | そのまま |

- `active` になった時は、その場で、始まった通話としてもう 1 度 `judge` する（出たのと同時に、かけた側がいなくなっていた時のため）。
- `joined` が 1 人でも、まだ `ringing` の相手がいる間は、待つ（何台も呼んだ通話で、1 台目が出てすぐ切っても、ほかが出るかもしれない）。その相手が期限で `missed` になると、`hung_up` で終わる。
- 通話（`call`）は、かけた側が出ても、2 人残れば続く。放送は、受ける側が何台残っていても、かけた側が切れば終わる。聞く側が全部出ても、終わる。
- 終わる時、`joined` の参加者は `left` に、`ringing` の参加者は `missed` になる。
- `failed` は、`judge` を通らない。部屋を用意できなかった時に、`draft.fail()` で直に終える。

### 通話の種類と、誰が何をできるか

| | 通話（`call`） | 放送（`broadcast`） |
| --- | --- | --- |
| 向き | 双方向。全員が送れる（`canPublish: true`） | 一方向。送れるのは、かけた側だけ（受ける側のトークンは `canPublish: false`） |
| 宛先 | 端末 1 台（`device`）・部屋（`rooms`。1〜50）・全部の端末（`all`）・人（`user`） | 端末 1 台・部屋・全部の端末。人には、かけられない（400） |
| 自動で入る印（`autoJoin`） | 自動応答（`devices.autoAnswer`）の端末だけ。人は、必ず `false` | 受ける側の全部 |
| 途中から入る | できる（`active` の間） | できない（`not_joinable`） |
| 終わり方 | 入っているのが 1 人以下になったら | かけた側がいなくなったら（か、聞く側が全部いなくなったら） |

- **かける**（`start`）。宛先を `findReachable` で、呼べる相手に直す。
  - 端末の宛先（`device`・`rooms`・`all`）に、人は入らない。人の宛先は、その 1 人だけ。
  - 呼ぶのは、いまつながっていて（在席）、ほかの通話に、呼ばれても入ってもいない相手だけ。かけた端末自身・かけた人自身は呼ばない。
  - 1 人も残らなければ、通話を作らずに 409 `nobody_reachable`。知らない端末・部屋・人が入っていれば 404 `target_not_found`。
  - かけた側は、初めから `joined`。受ける側は `ringing`。`ringUntil` は、作った時刻 + 呼び出す長さ。
- **自動で入る**（自動応答・放送）。api は、参加者の行に `autoJoin` を付けるだけで、ひとりでには `joined` にしない。合図を受けた画面が、自分で `POST /:id/answer` を呼ぶ（`apps/web/src/calls/controller.ts` の `ring`）。だから、画面が開いていない端末は、放送にも入らない。
- **人への通話**。参加者の行は、人ごとに 1 つ（画面ごとではない）。合図は、その人が開いている画面の全部に届く。どれか 1 つが `answer` すると、その人が `joined` になり、ほかの画面には、`joined` の入った合図が届いて鳴りやむ。ほかの画面が後から `answer` しても、409 `not_ringing`。
- **途中から入る**（`join`）。`active` の通話（`call`）に、呼ばれていない端末・人も入れる。出なかった・断った・切った後で入り直すのも同じ。
  - 入るたびに、`role: "callee"`・`state: "joined"` の行を 1 つ足す。前の行は、そのまま（状態を後戻りさせない）。だから、同じ端末・人の行が、1 つの通話に 2 つ以上あることがある。
  - 「いまの自分」は、`mine` で引く: `ringing` か `joined` の行。無ければ、いちばん後に足された行（id は UUID v7 なので、作った順に大きくなる）。
  - ほかの通話に、呼ばれているか入っている端末・人は、入れない（409 `already_in_call`）。
- **切る**（`leave`）。`joined` なら `left` にして、LiveKit の部屋からも出す（通話が続く時だけ `removeParticipant`。終わる時は、部屋ごと消える）。`ringing` なら `declined`。

### 1 つの変更の流れ（`change`）

通話を変える時は、必ず `service.ts` の `change(callId, decide)` を通す。1 つのトランザクションの中で、次の順に行う。

1. `SELECT id FROM calls WHERE id = … FOR UPDATE` で、通話の行に鍵をかける。
2. 通話と参加者を読む。
3. `decide` が、読んだいまの状態を見て、参加者を変える（断る時は、訳を返して、何も書かない）。
4. `settle` が `judge` で通話の行き先を決める。
5. 変わった参加者と、通話の行を書く（参加者だけが変わった時も、通話の `updatedAt` を進める）。
6. 変わっていれば、参加者の全員へ `{ type: "call", call }` を送る（鍵を持ったまま）。
7. commit。
8. commit の後で、`calls.changed` を知らせ、終わっていれば LiveKit の部屋を消す（続いていれば、`kick` した参加者を部屋から出す）。

「かける」の流れ:

```mermaid
sequenceDiagram
    participant A as かける画面
    participant API as api（calls）
    participant DB as PostgreSQL
    participant LK as LiveKit
    participant RT as realtime
    participant B as 受ける画面

    A->>API: POST /api/calls
    API->>DB: 勧告ロックを取り、calls と call_participants を作る
    API->>LK: createRoom（名前は通話の id）
    API->>RT: notify（type call。参加者の全員へ）
    RT-->>B: call（自分は ringing）
    RT-->>A: call
    API->>RT: calls.changed（全部の画面が GET /ongoing を取り直す）
    API-->>A: 201 call と media（かけた側のトークン）
    A->>LK: 部屋に入る
    B->>API: POST /api/calls/:id/answer
    API->>DB: 行に鍵をかけ、ringing を joined に。通話は active に
    API->>RT: notify（type call）と calls.changed
    API-->>B: 200 call と media（出た側のトークン）
    B->>LK: 部屋に入る
    Note over A,B: 映像と音声は、画面と LiveKit の間を流れる
    A->>API: POST /api/calls/:id/leave
    API->>DB: joined を left に。通話は ended（hung_up）に
    API->>RT: notify（type call。status は ended）
    API->>LK: deleteRoom（commit の後）
    RT-->>B: call（ended）
    LK-->>B: 部屋が閉じた
    Note over B: この 2 つは、別の道で届く。順は決まらない
```

- 部屋は、呼び出す前に作る。LiveKit が動いていないのに、端末を鳴らさないため。作れなければ、通話を `failed` で終えて 503 `media_unavailable` を返す（受ける側には、何も届かない）。
- 受ける側に呼び出しが届くのは、部屋を作った後の、初めの合図（`change(…, { announce: true })`）。作ってから知らせるまでの間に、ほかの変更が先に知らせていたら、重ねては知らせない（`isUntouched`）。

### 裏の仕事（`calls.ts`）

`start()` の後、1 秒ごと（`tickMs`）に 1 回分を行う。前の回が終わってから、次の回を予約する（回は重ならない）。片方が失敗しても、もう片方は行い、次の回にやり直す。

| 仕事 | 間隔 | すること |
| --- | --- | --- |
| 呼び出しの期限（`expireRings`） | 1 秒ごと | `ringUntil` を過ぎていて、まだ `ringing` の参加者がいる通話を進める。`ringing` を `missed` にする。誰も出ていなければ `no_answer` で終わる |
| LiveKit との突き合わせ（`reconcile`） | 5 秒ごと（`reconcileMs`） | (1) `active` の通話で、`joined` になってから 30 秒（`joinGraceMs`）が過ぎたのに、LiveKit の部屋にいない参加者を `left` にする。(2) 終わってから 15 分（`endedSweepMs`）までの通話の部屋が、LiveKit に残っていたら消す |
| 消された端末（`deviceDeleted`） | `device.deleted` が来た時 | その端末を、終わっていない通話から外す（`ringing` なら `declined`、`joined` なら `left`） |

- 30 秒待つのは、画面が、カメラとマイクの許しを待つ間も「入った」ことになっているから。待つ長さは、通話が始まった時（`answeredAt`）と、その参加者が入った時（`joinedAt`）の、遅い方から数える。
- まだ誰も出ていない通話（`ringing`）は、突き合わせない。呼び出しの期限で、必ず終わるから。
- 15 分の間、終わった通話の部屋を見るのは、終わる直前に渡したトークン（10 分）が切れるまでは、部屋を作り直せてしまうから。
- LiveKit に聞けない時は、何も変えない（次の回に見る）。
- 立て直した直後の回は、止まっていた間に溜まった分を、まとめて見る（見る物は、全部 DB にある）。

### LiveKit の webhook

`POST /api/calls/livekit/webhook` は、送り主（principal）を見ない。LiveKit の署名（`Authorization` の JWT と、本文の SHA-256）で確かめる。

- 使うのは、「部屋からいなくなった」の 2 つだけ: `participant_left` と `participant_connection_aborted`（入りきる前に切れた）。ほかの知らせは、200 で読み捨てる。
- `participantGone(部屋の名前, identity)`: どちらも UUID で、その参加者が、終わっていない通話に `joined` でいる時だけ進む。知らない部屋・知らない参加者は、黙って捨てる（開発の LiveKit は、開発・e2e・試験の全部の部屋の知らせを送ってくる）。
- 変える前に、LiveKit に「いま部屋にいないか」を確かめる。つなぎ直した後に遅れて届いた知らせで、切らないため。確かめられない時は、知らせを信じる。
- LiveKit の側の設定: 開発は `.devcontainer/livekit.yaml`（開発の api の 3000 と、e2e の api の 3100 へ送る）。CI は `.github/workflows/ci.yml`。本番は [リリース](../../release.md)。

### 出られなかった呼び出し（不在着信）

`GET /missed` が返すのは、次の全部に当てはまる物（`service.ts` の `missed`）。

- 自分（この端末・この人）の参加者の行が、`role: "callee"`・`state: "missed"`・`dismissedAt` が空。
- 通話が、`kind: "call"`（放送でない）・`answeredAt` が空（誰も出なかった）・`endReason` が `no_answer` か `cancelled`。
- 通話が、7 日（`MISSED_KEEP_MS`）より新しい。
- `cancelled` の時は、作ってから終わるまでが 3 秒（`MISSED_MIN_RING_MS`）以上。すぐにやめた呼び出しは、押し間違いとして数えない。

だから、入らない物は: 放送／自分が「出ない」と答えた呼び出し（行が `declined`）／同じ部屋のもう 1 台や、まとめて呼ばれたほかの部屋が出た通話（家として出られている）。

- 返す形は `missedCallSchema`: `callId`・`from`（かけた側の、通話を始めた時の写し）・`at`（通話を作った時刻）。新しい順で、20 件（`MISSED_LIMIT`）まで。1 つの通話は、1 件にまとめる。
- `POST /missed/dismiss` は、`until` までに始まった、自分への `missed` の行に `dismissedAt` を入れる。`until` を渡すのは、画面が見ていた間より後に来た物を、残すため。片付けた物が 1 つでもあれば、`calls.changed` を知らせる（同じ人のほかの画面も、取り直して消える）。
- 新しい不在着信は、通話が終わった時の `calls.changed` で、画面が取り直して気づく。不在着信のためだけの合図は、無い。

### 「部屋が閉じた」と「通話が終わった」の競い合い

通話が終わると、api は、合図（`{ type: "call", call }`。`status` は `ended`）を送り、commit の後で LiveKit の部屋を消す。
画面には、「通話が終わった」（合図。realtime の WebSocket）と「部屋が閉じた」（LiveKit）が、別々の道で届く。**どちらが先かは、決まらない。**

- 終わった訳（`endReason`）を運ぶのは、合図だけ。LiveKit の「部屋が閉じた」は、訳を運ばない。
- だから画面は、部屋が閉じた（`apps/web/src/calls/media.ts` の `closed`。LiveKit の切れた訳が `ROOM_DELETED` か `PARTICIPANT_REMOVED`）のを、「接続が切れた」（`lost`）と扱わない。合図を 1.5 秒（`controller.ts` の `ROOM_CLOSED_GRACE_MS`）待ち、来なければ `GET /api/calls/current` で確かめる。詳しくは [web の通話](../../web/calls.md)。
- api の側で守る事: 部屋を消す・1 人を出すのは、必ず commit の後。LiveKit の片付けが失敗しても、通話の状態は変えない（残った部屋は、裏の仕事が後で消す）。

## 決まりと、その訳

- **通話を変える時は、必ず `change` を通す。** 行に鍵をかけてから読んで決めるので、同時に来た変更は 1 つずつ順になり、同じ変更が 2 度かかることは無い。api が何台あっても、期限で終わるのは 1 度だけ・合図も 1 度だけ。
- **合図は、鍵を持ったまま送る。** 変わった順に届かせるため。画面は、参加者の状態が進む一方であることを頼りに、合図の新旧を見分ける。だから、**参加者の状態を後戻りさせない**（入り直しは、行を足す）。
- **LiveKit への呼び出しを、鍵を持ったまま待たない。** 部屋を消す・1 人を出すのは commit の後。部屋を作るのも、通話の行を作ったトランザクションの外。
- **「かける」は、DB の勧告ロックで 1 つずつにする**（`pg_advisory_xact_lock(hashtext('comu:calls:start'))`）。別々の通話の間で端末・人を取り合うので、通話の行の鍵では足りない。途中から入る時（行を足す時）も、同じ鍵を取る。これで、同じ端末・人が、2 つの通話に入らない。
- **トランザクションの待ちは、長めにしてある**（`TX_OPTIONS`。`maxWait` 10 秒・`timeout` 15 秒）。鍵を待つ時間も入るので、Prisma の初めの値（5 秒）では足りない。
- **合図や `calls.changed` が届かなくても、変更は取り消さない。** 画面は、つなぎ直した時に `GET /current` と `GET /ongoing` で取り戻す。
- **LiveKit に触るのは、このモジュールだけ。** 鍵（`LIVEKIT_API_SECRET`）は、画面には渡さない。渡すのは、その通話の、その 1 人だけのトークン。
- **状態は、全部 PostgreSQL に置く**（メモリにも Redis にも置かない）。api を立て直した後も、過ぎた期限を拾える。
- 踏みやすい穴:
  - `autoJoin` は、印でしかない。api は、ひとりでに `joined` にしない。
  - `ringUntil` は、通話を作った時に決まり、延びない。`active` になった後も、まだ `ringing` の相手は、この時刻で `missed` になる。
  - `GET /current` は、終わった通話を返さない。終わった通話の形は、最後の合図か、DB でしか見られない。
  - 部屋があるかは、端末の一覧から知る（`resolveTarget`）。端末が 1 台も無い部屋を宛先にすると、`nobody_reachable` でなく `target_not_found` になる。
  - 通話の参加者の並び（`toCall`）は、かけた側が先、受ける側は部屋の名前・名前・id の順。行を足した順ではない。

## 試験

どれも、PostgreSQL と LiveKit は本物（compose の物）。差し替えるのは ports だけ（`test-support.ts` の `createHome`: 端末 4 台と人 2 人の家。在席と、送られた合図を、試験が見られる）。
回し方は、リポジトリの直下で `bun run test`（[api の全体](../README.md) の「試験の道具」）。

| ファイル | 確かめている事 |
| --- | --- |
| `rules.test.ts` | `judge` だけ。呼び出している間（始まる・`cancelled`・`declined`・`no_answer`）と、始まった後（`hung_up`・呼び出し中がいれば待つ・放送はかけた側で終わる）。DB も LiveKit も要らない |
| `calls.test.ts` | 道の全部。401 と 400／端末・部屋・全部・人へかける／人が出る・断る・出ない／`nobody_reachable`・`target_not_found`・`already_in_call`／自動で入る印／LiveKit が動いていない時の 503 と `failed`（誰も聞いていないポート `DEAD_LIVEKIT`）／出る・出ない・切る／トークンの中身と、そのトークンで本物の部屋に入れる事（`enterRoom`）／放送で送れるのは、かけた側だけ／途中から入る（行が足される・入り直し・入れない時）／`GET /ongoing`／`calls.changed` を知らせる・変わらなければ知らせない／同時に来た時（同じ端末へ同時にかける・同時に出る・出るのとやめるのが同時・同時に切る）に、変更が 1 度だけかかる事 |
| `background.test.ts` | 裏の仕事。期限までは変えない・`no_answer`・何台もの通話で出なかった端末だけ `missed`／`start` と `stop`／api を立て直しても、前の api の通話の期限を拾う／api が 2 台でも、終わるのは 1 度だけ／出るのと期限が同時／LiveKit の部屋に現れない参加者を、待った後で外す（待つ長さの数え方）／LiveKit に聞けない時は変えない／終わった通話の部屋を消す／端末が消された時 |
| `webhook.test.ts` | `participant_left` と `participant_connection_aborted` で外れる／つなぎ直して部屋にいる参加者への遅れた知らせでは、切らない／署名が無い・違う・本文と合わない時は 401／知らない部屋・参加者・関係ない知らせは 200 で捨てる。webhook は、LiveKit と同じ形（`signedWebhook`）で作る |
| `missed.test.ts` | 不在着信。呼ばれた端末・人にだけ出る／同じ部屋のもう 1 台が出た通話は入らない／すぐにやめた呼び出し・断った呼び出し・放送は入らない／片付けは `until` まで・画面に知らせる・7 日より前は出さない |

- 通話の合図は、約束（`realtimeServerMessageSchema`）に合う形で出ている事を、作り物の `notify` が確かめる。
- api を何台も立てる試験は、同じ `home` を渡して `createApi` を 2 度呼ぶ（同じ DB を見る、別の api になる）。知らせの道も、台ごとに別（`createBus`）。
- 全体を通した試験は `apps/api/src/calls.acceptance.test.ts`（本物の `app.ts`・realtime の WebSocket を通す）。画面を通した試験は `apps/web/e2e/calls.spec.ts`・`ongoing.spec.ts`・`people.spec.ts`（[画面を通した試験](../../web/e2e.md)）。

## つながり

- [api の全体](../README.md) — `app.ts` の組み立て（ports を渡す所）と、道の一覧
- [土台](../platform.md) — `events`・`principal`・`http`・`db`・`env`
- [データ](../data.md) — `calls`・`call_participants`
- [realtime](realtime.md) — 合図を届ける・在席
- [devices](devices.md) — 自動応答（`autoAnswer`）・`device.deleted`
- [auth](auth.md) — 人の一覧
- [shared](../../packages/shared.md) — `calls.ts`・`realtime.ts` のスキーマ
- [web の通話](../../web/calls.md) — 通話の画面・`closed` と `lost`
- [開発計画](../../plan.md) の 5 章「通話」

## まだの事

[開発計画](../../plan.md) の「分かっていて、まだ直していないこと」にある物。

- 通話の途中で画面を読み込み直すと、その画面は通話に戻れない。入り直すためのトークンをもらう道が無い（トークンを出すのは、かける・出る・途中から入る時だけ）。LiveKit が「いなくなった」と知らせて、通話から外れる。
- 通話から外れた人のトークンは、期限（10 分）まで LiveKit では使える。続いている通話に、その間だけ入り直せてしまう。
- 端末が 1 台も無い部屋を宛先にすると、`nobody_reachable` でなく `target_not_found` が返る（画面からは選べないので、困らない）。
- 人を呼べるのは、その人が画面を開いている間だけ。裏に回したスマホを、通知で起こす仕組みは無い。
