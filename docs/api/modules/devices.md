# devices（`apps/api/src/modules/devices/`）

> 端末（部屋に置くタブレット）。番号でのペアリング・端末トークン・端末の一覧と設定・削除。
> 表は `devices`、Redis は `devices:pairing:*`。端末トークンで来たリクエストの送り主を決めるのも、ここ。

## 役目

- **ペアリング**: まだ何も持たないタブレットを、管理者が番号で承認して、端末にする。
- **端末トークン**: タブレットだけが持つ秘密から一方向に作る。DB には SHA-256 だけを置く。
- **送り主を決める**: `Authorization: Bearer <端末トークン>` から、端末（`DevicePrincipal`）を決める（`resolveDevicePrincipal`。呼ぶのは `src/app.ts`）。
- **一覧と設定**: 端末の一覧を返す。管理者が、名前・部屋・自動応答・ディスプレイを暗くする時間と明るさ・押した時の音・通話の音量を変える。削除する。
- 「最後につながった時」（`lastSeenAt`）を残す。
- 端末のアプリ（APK）が名乗った版（`appVersion`）を残す（管理者が、古いアプリの入った端末を見つけられるように）。

受け持たない事:

- 在席（いま、つながっているか）。それは [realtime](realtime.md)。ここが持つのは「最後につながった時」だけ。
- 設定を**効かせる**事（ディスプレイを暗くする・音量を合わせる）。それは画面とタブレットのアプリ（[タブレットのアプリ](../../tablet/README.md)）。ここは、値を置くだけ。
- 部屋があるかを調べる事。`rooms` には聞かず、`roomId` の外部キーが断った時のエラーで知る。
- Home Assistant の機器（カメラ）。管理の「端末を追加」は、画面では同じ入口だが、api では [cameras](cameras.md)。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`deviceRoutes`・`listDevices`・`pairingRoutes`・`recordDeviceSeen`・`resolveDevicePrincipal` |
| `token.ts` | 秘密・トークン・番号を作る、形を確かめる、SHA-256 にする（`newPairingSecret`・`deviceTokenFromSecret`・`hashDeviceToken`・`hashPairingSecret`・`newPairingCode`・`isDeviceToken`・`isPairingSecret`） |
| `pairing-store.ts` | 進行中のペアリングを Redis に置く（Lua で、状態を 1 回で変える）。`reservePairing`・`beginApproval`・`finishApproval`・`cancelApproval`・`findPairing`・`consumePairing`・`MAX_PENDING_PAIRINGS` |
| `pairing.ts` | ペアリングの流れ（`startPairing`・`approvePairing`・`claimPairing`）。Redis（store）と DB（`devices`）を合わせる |
| `pairing-routes.ts` | `/api/pairing` のルート |
| `device-routes.ts` | `/api/devices` のルートと `listDevices()` |
| `device.ts` | `devices` の行を、返事の形（`Device`）に直す `toDevice`。Prisma のエラーのコード（`FOREIGN_KEY_VIOLATION`＝`P2003`・`RECORD_NOT_FOUND`＝`P2025`） |
| `principal.ts` | `resolveDevicePrincipal`（ヘッダから端末を決める）・`recordDeviceSeen`（`lastSeenAt` を書く） |
| `test-support.ts` | 試験の道具（試験からだけ import する） |
| `pairing.test.ts`・`device-routes.test.ts`・`principal.test.ts` | 試験（下の「試験」） |

## 外との約束

### `index.ts` が出す物

| 名前 | 何か | 使う所 |
| --- | --- | --- |
| `deviceRoutes` | `/api/devices` に載せる Hono | `src/app.ts` |
| `pairingRoutes` | `/api/pairing` に載せる Hono | `src/app.ts` |
| `listDevices()` | 全部の端末（`Device[]`。作った順） | `src/app.ts` が、`calls` の ports（`listDevices`）と、`sounds` の ports（`roomDeviceIds`・`deviceExists`）の中身に使う |
| `resolveDevicePrincipal(c)` | `Authorization` ヘッダから端末を決める。無ければ `null` | `src/app.ts` の、送り主を決めるミドルウェア（ヘッダが**付いている**時だけ呼ばれる） |
| `recordDeviceSeen(deviceId, at)` | `lastSeenAt` を `at` にする。消された端末なら、何もしない | `src/app.ts` が、`device.offline` を聞いて呼ぶ |

### HTTP の道

| 道 | 誰が呼べるか | 受ける物 | 返す物 |
| --- | --- | --- | --- |
| `POST /api/pairing` | **誰でも**（まだトークンを持たないタブレット） | 本文は無い | 201 `startPairingResponseSchema`（`code`＝数字 6 桁・`pairingSecret`・`expiresAt`）。`Cache-Control: no-store` |
| `POST /api/pairing/approve` | `requireAdmin` | `approvePairingRequestSchema`（`code`・`name`＝前後の空白を落として 1〜40 文字・`roomId`） | 201 `approvePairingResponseSchema`（`{ device }`） |
| `POST /api/pairing/claim` | **誰でも**（秘密を持つタブレット） | `claimPairingRequestSchema`（`pairingSecret`） | 200 `claimPairingResponseSchema`。承認の前は `{ status: "pending" }`、承認の後は 1 度だけ `{ status: "approved", deviceToken, device }`。`Cache-Control: no-store` |
| `GET /api/devices` | `requirePrincipal`（利用者も端末も） | — | 200 `deviceListResponseSchema`（`{ devices }`。作った順） |
| `PATCH /api/devices/:id` | `requireAdmin` | `updateDeviceRequestSchema`（`name`・`roomId`・`autoAnswer`・`dimAfterSeconds`・`dimBrightness`・`tapSound`・`callVolume` のうち、変える物だけ。どれか 1 つは要る） | 200 `deviceResponseSchema`（`{ device }`） |
| `DELETE /api/devices/:id` | `requireAdmin` | — | 204 |

端末 1 台の形（`deviceSchema`）: `id`・`name`・`roomId`・`autoAnswer`・`dimAfterSeconds`（10〜86400 か `null`＝暗くしない）・`dimBrightness`（0〜100）・`tapSound`・`callVolume`（0〜100）・`lastSeenAt`・`appVersion`（アプリが最後に名乗った版。ブラウザで開いた・まだ名乗っていなければ `null`。古い api は返さない）・`createdAt`。**`tokenHash` は出さない**（`toDevice` が落とす）。

失敗の `code`:

| 道 | status と `code` | いつ |
| --- | --- | --- |
| `POST /api/pairing` | 429 `too_many_pairings` | 承認を待つペアリングが、もう 20 ある |
| `POST /api/pairing/approve` | 404 `pairing_not_found` | その番号は無い（知らない・期限切れ）。承認の途中で期限が切れた時も、これ |
| | 409 `pairing_already_approved` | その番号は、もう承認した（受け取った後でも、期限までは、これ）。ほかの承認が処理の途中の時も、これ |
| | 400 `room_not_found` | その部屋は無い（端末は作らない。番号は、使えるまま） |
| | 400 `invalid_request` | 本文の形が違う |
| | 401 `unauthenticated`・403 `forbidden` | 送り主が無い・管理者でない |
| `POST /api/pairing/claim` | 404 `pairing_not_found` | 秘密が違う・形が違う・期限切れ・受け取り済み・承認の後に端末が消された |
| | 400 `invalid_request` | 本文に `pairingSecret` が無い |
| `GET /api/devices` | 401 `unauthenticated` | 送り主が無い |
| `PATCH /api/devices/:id` | 404 `device_not_found` | その端末は無い |
| | 400 `room_not_found` | 変える先の部屋が無い（何も変えない） |
| | 400 `invalid_request` | 空の本文・形の違う本文・UUID でない id |
| | 401・403 | 送り主が無い・管理者でない |
| `DELETE /api/devices/:id` | 404 `device_not_found` | その端末は無い（2 度目の削除も、これ） |
| | 401・403 | 送り主が無い・管理者でない |

### イベント

| 向き | 名前 | いつ |
| --- | --- | --- |
| 出す | `devices.changed` | 承認して端末ができた（`pairing.ts`）・変更した・削除した（`device-routes.ts`）・アプリの版を覚え直した（`principal.ts`）。変わらなかった時（404・400）は出さない |
| 出す | `device.deleted`（`{ deviceId }`） | 削除した時。**`devices.changed` より先**に出す。`realtime` が、その端末の WebSocket を閉じ、`calls` が、その端末を通話から外す |
| 聞く | （自分では聞かない） | `device.offline` は `src/app.ts` が聞いて、`recordDeviceSeen` を呼ぶ |

### ports

無い。部屋があるかは、`rooms` に聞かず、DB の外部キー（`devices.roomId` → `rooms.id`）が断った時のコード `P2003` で知る。

### 持っているデータ

| 物 | 何か |
| --- | --- |
| 表 `devices`（モデル `Device`） | 端末。`tokenHash`（一意）・`roomId`（`rooms` への外部キー・Restrict）・設定・`lastSeenAt`・`appVersion` |
| Redis `devices:pairing:code:<番号>` | 番号の予約。値は、秘密の SHA-256。600 秒（受け取った後も、期限まで残る） |
| Redis `devices:pairing:secret:<秘密の SHA-256>` | ペアリング 1 つ。ハッシュ `{ code, tokenHash, state, deviceId }`。600 秒・受け取ったら消す |
| Redis `devices:pairing:pending` | 承認を待っている番号の集合（上限を数えるため） |

→ [データ](../data.md)

## 動き

### ペアリング（タブレットを登録する）

```mermaid
sequenceDiagram
  participant T as タブレット
  participant A as api（devices）
  participant R as Redis
  participant M as 管理者の画面
  participant D as PostgreSQL
  T->>A: POST /api/pairing
  Note over A: 秘密（256 bit の乱数）と番号（6 桁）を作る<br>tokenHash = SHA-256(トークン)、トークン = 秘密から一方向に作る
  A->>R: 番号を予約し、ペアリングを置く（state = pending。600 秒）
  A-->>T: 201 { code, pairingSecret, expiresAt }
  Note over T: 番号（と QR）を画面に出す
  loop 承認されるまで
    T->>A: POST /api/pairing/claim { pairingSecret }
    A-->>T: { status: "pending" }
  end
  M->>A: POST /api/pairing/approve { code, name, roomId }
  A->>R: state を pending → approving（1 つだけが進める）
  A->>D: devices に行を作る（tokenHash を置く）
  A->>R: state を approved にし、deviceId を覚える
  A-->>M: 201 { device }
  T->>A: POST /api/pairing/claim { pairingSecret }
  A->>D: 端末を読む
  A->>R: ペアリングを消す（消せた 1 回だけが、先へ進む）
  A-->>T: { status: "approved", deviceToken, device }
  Note over T: トークンを保存し、以後、全部のリクエストのヘッダに付ける
```

順に:

1. **始める（`startPairing`）**
   1. ペアリングの秘密（32 バイトの乱数の base64url・43 文字）を作る。
   2. 秘密から、端末トークンを作る（`comu_dt_` ＋ `SHA-256("comu:device-token:" + 秘密)` の base64url）。**そのまま置かず**、その SHA-256（`tokenHash`）だけを持つ。
   3. 番号（数字 6 桁。頭の 0 も残す）を引き、`reservePairing` で予約する。Lua が 1 回で、①期限切れの番号を集合から外す、②上限（20）を見る、③番号が空いているか見る、④番号の鍵・ペアリングのハッシュ・集合を、600 秒の期限つきで書く。
   4. 番号がほかと重なったら（`taken`）、引き直す（10 回まで）。上限なら（`full`）429。
   5. タブレットに、番号と秘密と期限を返す。
2. **承認（`approvePairing`）**
   1. `beginApproval`: 番号から秘密の SHA-256 を引き、`state` が `pending` なら `approving` にする。Lua の 1 回なので、同時に来ても、進めるのは 1 つ。番号が無ければ `not_found`、`pending` でなければ `already_approved`。
   2. `devices` に行を作る（`name`・`roomId`・`tokenHash`）。部屋が無ければ（`P2003`）、`cancelApproval` で `pending` に戻して 400 `room_not_found`（管理者は、正しい部屋で、やり直せる）。
   3. `finishApproval`: `state` を `approved` にし、`deviceId` を覚え、番号を「待っている」集合から外す。途中で期限が切れていたら（`false`）、作った端末を消して 404（タブレットは、もう受け取れないので、端末を残さない）。
   4. `devices.changed` を出す。
3. **受け取る（`claimPairing`）**
   1. 秘密の形が違えば `null`（404）。秘密の SHA-256 で、ペアリングを見る。無ければ 404。`pending`（`approving` の間も）なら `{ status: "pending" }`。
   2. `approved` なら、**先に端末を読み**、その後でペアリングを消す（`consumePairing`）。消せた 1 回だけが、先へ進む（同時に来ても、トークンを受け取れるのは 1 つ）。
   3. 端末が、もう消されていたら 404。
   4. 秘密から、もう 1 度トークンを作って返す。**トークンが手に入るのは、この 1 回だけ。**

### 端末トークンで、送り主を決める（`resolveDevicePrincipal`）

1. `Authorization` ヘッダを `Bearer <値>` として読む（`Bearer` の大文字・小文字は問わない）。無い・方式が違う → `null`。
2. 値が、トークンの形（`comu_dt_` ＋ 43 文字の base64url）でなければ `null`（DB は読まない）。
3. `devices` を `tokenHash`（トークンの SHA-256）で引く。無ければ `null`（知らないトークン・消された端末）。
4. `lastSeenAt` が無いか、60 秒より前なら、いまの時刻を書く。条件を付けた更新（`updateMany`）なので、同時に来たリクエストのうち、書くのは 1 つだけ。
5. ブラウザの名乗り（`User-Agent`）に、アプリの印（`ComuTablet/<版> (<作った時>)`。`@comu/shared` の `tabletAppBuildOf`）があり、版が覚えている物と違えば、`appVersion` を書く（32 字まで。条件を付けた更新で、同時に来た頼みのうち 1 つだけが書く）。書いた時は `devices.changed` を出す（管理の端末の行の「アプリが古い」が、読み込み直さずに出る）。名乗りの無い頼み（ブラウザで開いた端末）では、前の版を消さない。
6. `{ kind: "device", deviceId, name, roomId }` を返す。

端末の名前と部屋は、**リクエストごとに DB から読む**（利用者のセッションと違い、写しではない）。管理者が名前や部屋を変えると、次のリクエストから変わる。

### 「最後につながった時」（`lastSeenAt`）が書かれる時

| いつ | 誰が |
| --- | --- |
| 端末トークンで api を呼んだ時（60 秒に 1 度まで） | `resolveDevicePrincipal` |
| その端末の、最後の WebSocket が切れた時 | `realtime` が `device.offline` を出し、`src/app.ts` が `recordDeviceSeen` を呼ぶ |

### 端末を消す（`DELETE /api/devices/:id`）

1. `devices` の行を消す。`tokenHash` も消えるので、その端末のトークンは、以後どの api でも通らない（`resolveDevicePrincipal` が `null` を返す）。
2. `device.deleted` を出す。`realtime` が、その端末の WebSocket を 4403 で閉じ、在席から外し、消される前にもらった切符も断る。`calls` が、その端末を通話から外す。
3. `devices.changed` を出す。ほかの画面が、端末の一覧を取り直す。

## 決まりと、その訳

- **トークンも秘密も、そのままでは、どこにも置かない。** DB には `tokenHash`（SHA-256）、Redis には秘密の SHA-256 と `tokenHash` だけ。DB や Redis を読めても、端末になりすませない。`pairing.test.ts` の「置き方」が、Redis の全部と `devices` の全部の行を写して、秘密・トークン（と、その別の書き方）が、どこにも無いことを確かめている。
- **トークンは、秘密から一方向に作る。** api は、承認の時にトークンを知らなくてよい（知っているのは `tokenHash` だけ）。秘密を持つタブレットだけが、承認の後で、トークンを作り直して受け取れる。
- **トークンを作る時は、秘密の前に `comu:device-token:` を付ける。** Redis の鍵に使う SHA-256（秘密だけを入れた物）と、トークンが同じ値にならないようにするため。同じだと、Redis の鍵の名前から、トークンが分かってしまう。
- **始める・受け取るは、認証なし。** タブレットは、まだ何も持っていない。だから、①承認を待つ数を 20 に限り（`MAX_PENDING_PAIRINGS`。際限なく作らせない）、②番号は 600 秒で消え、③受け取るには、番号ではなく秘密（256 bit）が要る。番号を知っているだけでは、トークンは受け取れない。
- **状態を変える所は、Lua で 1 回にまとめる。** 同時に来ても、承認で端末ができるのは 1 つ、トークンを受け取れるのは 1 つ。
- **期限で消えた鍵を、書き込みで作り直さない。** `finishApproval`・`cancelApproval` は、`state` が `approving` の時だけ書く。確かめずに `HSET` すると、期限の無い鍵が残ってしまう。
- **番号の鍵は、受け取った後も、期限まで残す。** 同じ番号を、すぐ別のペアリングに出さないため。だから「番号の鍵はあるのに、ペアリングが無い」は「承認されて、もう受け取られた」を意味し、承認は 409 を返す。
- **受け取る時は、先に端末を読んでから、ペアリングを消す。** 逆にすると、DB の失敗で、ペアリングだけを失う（タブレットが、二度と受け取れない）。
- **秘密やトークンが入る返事には `Cache-Control: no-store`。** 途中の入れ物に、覚えさせない。
- **「その部屋があるか」は、先に調べない。** 外部キーが断った時のコード（`P2003`）で知る。調べてから書くと、その間に部屋が消される隙ができる。`devices` の外部キーは `roomId` だけなので、作る・変える時の `P2003` は「その部屋は無い」と決められる。
- **`PATCH` の本文に無い物は、変えない。** `updateDeviceRequestSchema` は、全部が省ける形で、「どれか 1 つは要る」だけを確かめる。`dimAfterSeconds` の `null` は「暗くしない」（省くのとは違う）。
- **`lastSeenAt` は、リクエストのたびには書かない（60 秒に 1 度。`LAST_SEEN_INTERVAL_MS`）。** 送り主を決めるたびに DB へ書かないため。
- **鍵を名前から組み立てて読む Lua は、Redis Cluster では使えない。** comu の Redis は 1 台。

踏みやすい穴:

- **端末トークンは、作り直せない。** タブレットがトークンを失ったら（アプリのデータを消した、など）、管理者が端末を消して、ペアリングをやり直す。
- **`Authorization` ヘッダが付いていて、通らなかった時、Cookie には戻らない**（`src/app.ts`）。トークンが古いタブレットは、誰でもない（`principal` が `null`）になる。
- **承認が処理の途中（`approving`）の間に、同じ番号の承認がもう 1 つ来ると、409 `pairing_already_approved` が返る**（まだ承認が済んでいなくても）。先の承認が失敗して `pending` に戻れば、やり直せる。
- **`GET /api/devices` は、在席を返さない。** 「いま、つながっているか」は、WebSocket の `hello`・`presence`（[realtime](realtime.md)）で知る。
- **端末が残っている部屋は、消せない**（`rooms` が 409 `room_in_use` を返す）。先に、端末を別の部屋へ移すか、消す。

## 試験

`apps/api` の中で `bun test src/modules/devices`。本物の Redis・PostgreSQL を相手にする。

| ファイル | 確かめる事 |
| --- | --- |
| `pairing.test.ts` | **流れ**: 始める → 待つ（`pending`）→ 承認 → トークンを 1 度だけ受け取り、そのトークンで端末として通る。**始めた返事**: 番号は 6 桁・期限は `PAIRING_TTL_SECONDS` 後・Redis の鍵も同じ期限。**承認**: 知らない番号は 404・形の違う本文は 400・2 度目は 409（受け取った後でも）・管理者でなければ 403／401（ペアリングは使えるまま）・無い部屋は 400 で、続けて正しい部屋で承認できる・同時に来ても端末は 1 つ。**受け取り**: 同時に来ても 1 つだけ・知らない秘密は 404・承認の後に端末が消されたら 404。**期限**: 切れた後は、承認も受け取りも 404 で、Redis に何も残らない。**上限**: 20 まで（21 個目は 429）・同時に始めても越えない・期限切れと承認済みは数えない。**番号**: 6 桁・同時に生きている番号は重ならない・重なったら引き直す。**置き方**: トークンも秘密も、Redis と `devices` のどこにも無い（鍵は全部 `devices:` で始まる）。承認の途中で期限が切れたら、鍵を作り直さない |
| `device-routes.test.ts` | 一覧は作った順で、利用者にも端末にも見える（送り主なしは 401）。`tokenHash` を出さない。変更: 自動応答・暗くする時間と明るさ（初めは 3 分・1%）・押した時の音（初めは鳴らす）・通話の音量（初めは 80%。0〜100 の整数）・名前・部屋。空の本文・形の違う本文・UUID でない id は 400。無い端末は 404、無い部屋は 400 で何も変えない（`P2003` で届くこと）。管理者でなければ 403／401。削除は 204、2 度目は 404、消した端末のトークンは通らない。承認・変更・削除を知らせる（削除は `device.deleted` が先。変わらなかった時は知らせない）。`recordDeviceSeen` |
| `principal.test.ts` | 端末トークンのヘッダで、その端末が送り主になる。ヘッダが無い・方式が違う・形が違う・知らないトークンは `null`。消された端末のトークンは `null`（ほかの端末は通るまま）。`lastSeenAt` は、初めて使った時に入り、60 秒たつまでは書き直さない ／アプリが名乗る版を覚える（名乗りの無い頼みでは、前の版を消さない。一覧にも出る）|

`test-support.ts` の道具: `pairing`・`devices`（送り主を決め打ちにして呼ぶ）・`whoami`（`resolveDevicePrincipal` の結果を、そのまま見る）・`start`・`approve`・`claim`・`pairDevice`（最後まで通す）・`expireKeys`（期限つきの鍵を、いますぐ切らす）・`dumpRedis`。

`app.ts` を通した確かめ（ログイン → ペアリング → 端末トークンで api を呼ぶ）は `src/acceptance.test.ts`。端末を消すと WebSocket が 4403 で閉じる事は `src/realtime.acceptance.test.ts`。

## つながり

- 送り主を決める組み立て: [api の全体](../README.md)
- `requireAdmin`・`validate`・`prismaErrorCode`: [土台](../platform.md)
- `devices` と Redis の鍵・秘密の置き方: [データ](../data.md)
- 在席・端末を消した時の WebSocket: [realtime](realtime.md)
- 端末を通話の宛先にする・自動応答: [calls](calls.md)
- 部屋のタブレットで効果音を鳴らす: [sounds](sounds.md)
- 部屋（外部キーの相手）: [rooms](rooms.md)
- 形の約束（`deviceSchema`・`updateDeviceRequestSchema`・`startPairingResponseSchema` など・`PAIRING_TTL_SECONDS`）: [shared](../../packages/shared.md)
- 画面の側: 登録の画面（番号を出す・受け取る）は [キオスク](../../web/kiosk.md)（道は `/kiosk`）、承認と設定のダイアログは [管理の操作](../../web/manage.md)、設定を読んで従う側（暗くする・押した時の音・通話の音量）は [キオスク](../../web/kiosk.md)
- 設定が効く所（明るさ・通話の音量）: [タブレットのアプリ](../../tablet/README.md)
- 設計と訳: [開発計画](../../plan.md) の 3 章（認証）・4 章（タブレットのアプリ）

## まだの事

- 端末トークンを、入れ替える（ローテーションする）道は無い。漏れた時は、端末を消して、ペアリングをやり直す。
- `requireDevice`（タブレットだけに出す道）を使っているルートは、まだ無い。
- 画面を、キオスク（壁のタブレット）とクライアント（スマホ・パソコン）に分けている途中（2026-12-01 に決まり、同じ日に、画面のファイルを分けた）。端末の設定（暗くする時間など）は、いまは、クライアントの「管理」の「端末の変更」で変え、キオスクが読んで従う。この後、クライアントに「設定」を足して、そこへ移す予定（まだ作っていない）。→ [開発計画](../../plan.md) の 9 章
