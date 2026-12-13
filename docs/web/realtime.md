# 合図の受け取り（`apps/web/src/realtime/`）

> サーバーと、合図（WebSocket）でつなぎ続ける所。届いた合図で、一覧を取り直し、つながっている端末と人を覚え、
> つながらない時は、そのことを出す。

## 役目

受け持つ事:

- 切符をもらって、WebSocket をつなぐ。切れたら、間を空けてつなぎ直す。黙って切れた線に、`ping` で気づく。
- 合図 `changed` を受けて、関わる一覧（React Query のキャッシュ）を取り直させる。
- つながっている端末と人（在席）を覚えて、`usePresence`・`useUserPresence` で貸す。
- 届いた合図を、そのまま、ほかの場所（通話・地震の知らせ・効果音）へ配る（`useRealtimeEvents`）。
- 接続が、しばらく切れたままの時の知らせ（`ConnectionNotice`）。

受け持たない事:

- 一覧そのもの（何を、どう取るか） → `apps/web/src/queries.ts`（[web の全体](README.md)）。ここは、`refresh〇〇` を呼ぶだけ。
- 合図 `call`・`alert`・`soundEffect` の中身 → [通話](calls.md)・[地震の知らせ](alerts.md)・[サウンドパネル](sound-panel.md)。ここは、配るだけ。
- 誰に、何を送るか・在席の数え方・切符 → api の [realtime](../api/modules/realtime.md)。

## 中身

| ファイル | すること |
| --- | --- |
| `client.ts` | 接続を保つ（`connectRealtime`）。切符 → つなぐ → `hello` → `ping`／`pong` → つなぎ直し。React には頼らない。借りる物（WebSocket・タイマー・乱数・「起きた」の知らせ）は `RealtimeEnv` で差し替えられる |
| `RealtimeProvider.tsx` | React とのつなぎ。送り主がいる間、`connectRealtime` を動かし、合図で取り直し・在席・配る。フック（`useConnectionLost`・`useRealtimeEvents`・`usePresence`・`useUserPresence`） |
| `ConnectionNotice.tsx` | 「サーバーとつながっていません。つなぎ直しています。」の知らせ |
| `client.test.ts` | `client.ts` の試験（17 件） |

## 外との約束

### 出している物

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `RealtimeProvider` | 子を包む | `apps/web/src/App.tsx`（`QueryClientProvider`・`MotionRoot` の内側、ほかの Provider の外側） |
| `useConnectionLost()` | `boolean`。接続が、しばらく切れたままか | `ConnectionNotice.tsx` など |
| `useRealtimeEvents(listener)` | 届いた合図（`pong` のほか）を、そのまま受け取る。`listener` は、描き直しのたびに変わってよい | `calls/CallProvider.tsx`・`alerts/AlertProvider.tsx`・`kiosk/use-sound-effect-receiver.ts` |
| `usePresence()` | `(deviceId) => "online" \| "offline" \| "unknown"` | 部屋の面・「いまの様子」・`calls/StartCallDialog.tsx` など |
| `useUserPresence()` | `(userId) => "online" \| "offline" \| "unknown"` | 「人」の面など |
| `Presence` | 上の 3 つの値の型 | 同上 |
| `ConnectionNotice` | `{ className?: string }` | `kiosk/NowPanel.tsx`・`kiosk/home/HomeBoard.tsx` |
| `connectRealtime(options)` → 止める関数、`ConnectionState`、`RealtimeEvent`、`RETRY_DELAYS_MS`、`REPLY_TIMEOUT_MS` | `client.ts` | `RealtimeProvider.tsx`・試験 |

在席が `unknown` になるのは、最初の `hello` が届くまでと、接続が切れたまま（`lost`）の間。**分からない時に「つながっていない」と言わない**ため。

### 使う api

| 道 | 使う所 | 中身 |
| --- | --- | --- |
| `POST /api/realtime/ticket` | `fetchRealtimeTicket()`（`queries.ts`） | 切符 `{ ticket, expiresAt }`。401（`unauthenticated`）なら `null` を返す。届かない時は、例外 |
| `GET /api/realtime/ws?ticket=<切符>` | `realtimeSocketUrl(ticket)`（`api.ts`） | WebSocket。いまの origin の `http` を `ws` に替えて作る |

ブラウザの WebSocket は、ヘッダを付けられない。だから、先に切符をもらい、URL に付ける。切符は 1 度しか使えず、30 秒で切れる
（`REALTIME_TICKET_TTL_SECONDS`）。

### 合図の形（`packages/shared/src/realtime.ts`）

サーバー → 画面（`realtimeServerMessageSchema`）:

| `type` | 中身 | 画面がする事 |
| --- | --- | --- |
| `hello` | `onlineDeviceIds`・`onlineUserIds?`・`webBuild?` | 「つながった」にする。在席を入れ替える。一覧を全部取り直す。画面の版を伝える |
| `presence` | `deviceId`・`online` | 端末の在席を足す・外す。切れた時は、端末の一覧を取り直す（「最後につながった時」が変わる） |
| `userPresence` | `userId`・`online` | 人の在席を足す・外す |
| `changed` | `topic` | その topic の一覧を取り直す（下の表） |
| `call` | `call` | 配るだけ（[通話](calls.md)） |
| `alert` | `alert` | 配るだけ（[地震の知らせ](alerts.md)。タブレットにだけ届く） |
| `soundEffect` | `effect`・`from` | 配るだけ（[サウンドパネル](sound-panel.md)。鳴らす先のタブレットにだけ届く） |
| `pong` | — | `ping` の返事。期限を消す。ほかへは配らない |

画面 → サーバー（`realtimeClientMessageSchema`）は、`{ "type": "ping" }` だけ。

サーバーが WebSocket を閉じる時のコード（`REALTIME_CLOSE`）:

| コード | 名前 | 意味 | 画面がする事 |
| --- | --- | --- | --- |
| 4401 | `badTicket` | 切符が無い・違う・切れている | 新しい切符をもらって、つなぎ直す（1 回目だけ、待たずに） |
| 4403 | `revoked` | 送り主がいなくなった（端末が削除された） | つなぎ直さない。`onPrincipalGone` → 送り主を確かめ直す |
| ほか | — | ふつうに切れた | 間を空けて、つなぎ直す |

## 動き

### つなぐ・保つ・つなぎ直す（`client.ts`）

```mermaid
stateDiagram-v2
  [*] --> connecting: connectRealtime
  connecting --> open: hello が届いた
  connecting --> reconnecting: 切符が取れない・つながらない・10 秒 hello が来ない
  open --> reconnecting: 切れた・10 秒 pong が来ない
  reconnecting --> open: hello が届いた
  reconnecting --> reconnecting: また失敗（間を長くする）
  connecting --> gone: 切符が 401
  open --> gone: 4403 で閉じられた
  reconnecting --> gone: 切符が 401
  gone --> [*]: onPrincipalGone を呼び もうつながない
```

（`gone` は、説明のための名前。`ConnectionState` は `connecting`・`open`・`reconnecting` の 3 つで、`gone` の時は `reconnecting` のまま止まる。）

1. `open()`: 切符をもらう（`requestTicket`）。`null`（401）なら、止めて `onPrincipalGone` を呼ぶ。例外なら、つなぎ直しへ。
2. `socketUrl(ticket)` で WebSocket を開く。
3. `hello` が届いたら「つながった」（`open`）。失敗の数を 0 に戻し、`ping` を送り始める。
4. `ping` は `REALTIME_PING_INTERVAL_SECONDS` = 20 秒ごと。
5. **返事の期限は `REPLY_TIMEOUT_MS` = 10,000 ms。** 期限を見るのは 2 か所: つなぎ始めてから `hello` まで（切符の返事を待つ間も含む）と、
   `ping` を送ってから `pong` まで。過ぎたら、その WebSocket を捨てて、つなぎ直す。
6. 切れた時・失敗した時の間隔は `RETRY_DELAYS_MS` = 1,000 → 2,000 → 5,000 → 10,000 ms（その後は、10,000 ms のまま）。
   `hello` が届いたら、数え直す。
7. 間隔は、±25%（`RETRY_JITTER` = 0.25）ずらす。サーバーが戻った時に、全部の端末が同時に来ないように。
8. 4401 で閉じられた時だけ、**続けて失敗していない 1 回目は、待たずに**やり直す（切符が切れていただけ）。2 回目からは、ふつうに間を空ける。
9. ブラウザが網に戻った（`online`）・タブが見えるようになった（`visibilitychange` で `visible`）時:
   - つなぎ直しを待っている途中なら、待たずに、すぐ試す。
   - つながっているなら、すぐ `ping` を送って、生きているかを確かめる（スマホは、裏に回している間に、線が黙って切れている事がある）。
10. 止める関数（`halt`）を呼んだ後は、何も呼ばない。途中の試みの返事（遅れて届いた切符・古い WebSocket の知らせ）は、`attempt` の番号が進んでいるので、捨てる。

同時に開く WebSocket は、いつも 1 つだけ。読めないメッセージ・約束に無いメッセージ（`realtimeServerMessageSchema` に合わない物）は、捨てる。
だから、**古い画面は、知らない `topic` や、知らない `type` の合図を、黙って読み捨てる**（後から種類を足しても、壊れない）。

### 送り主と、つなぐ間（`RealtimeProvider.tsx`）

- つなぐのは、送り主（`useMe().data`）がいる間だけ。送り主の種類（`user`・`device`）と id が同じ間は、つなぎっぱなしにする
  （名前や部屋が変わっただけでは、つなぎ直さない）。
- 送り主が変わる・いなくなると、止めて、在席を空（`null`）に戻す。
- `onPrincipalGone`（切符が 401・4403 で閉じられた）→ `recheckMe(client)`（`["me"]` を取り直す）。端末が削除されていれば、
  `fetchMe` がトークンを捨て、キオスク（`/kiosk`）は、登録の番号に戻る。ログインが切れていれば、クライアント（`/ui`）は、ログインの画面になる。

### 「切れている」と見せるまで（`lost`）

- つながっていない時間が `LOST_AFTER_MS` = 4,000 ms 続いたら、`lost` を true にする。開いた直後も、同じ（4 秒つながらなければ、出す）。
- `open` になったら、すぐ false に戻す。
- **一瞬の切れ目（サーバーの入れ替え・Wi-Fi の切り替え）では、知らせも灯りも変えない**ため。
- `lost` の間、在席は、みんな `unknown`。

### `changed` と、取り直す物

合図 `{ type: "changed", topic }` が届くと、`queries.ts` の `refresh〇〇` が、その鍵のキャッシュを古くする（`invalidateQueries`。開いている画面が、取り直す）。

| `topic` | 呼ぶ関数 | 取り直す鍵（`queries.ts` の `keys`） |
| --- | --- | --- |
| `rooms` | `refreshLists(client, kind)` | `rooms`・`devices`。送り主がタブレットなら `me` も（自分の名前と部屋が、変わっているかもしれない） |
| `devices` | `refreshLists(client, kind)` | 同上（部屋と端末は、互いに関わるので、いつも両方） |
| `sounds` | `refreshSounds` | `sounds`（家の音）・`sound-effects`（効果音） |
| `users` | `refreshPeople` | `people` |
| `calls` | `refreshOngoingCalls` | `ongoing-calls`（続いている通話）・`missed-calls`（不在着信） |
| `home` | `refreshHome` | `home`・`home-weather`・`home-news` の鍵（`keys.home`・`keys.weather`・`keys.news`） |
| `cameras` | `refreshCameras` | `cameras`（`["cameras", "sources"]` も、頭が同じなので、一緒に取り直す） |
| `switches` | `refreshSwitches` | `switches`（`["switches", "sources"]` も、頭が同じなので、一緒に取り直す） |
| `car` | （`RealtimeProvider` が、直に `invalidateQueries`） | `car`（車が家にあるか。`GET /api/car`・`GET /api/car/watch` の問い合わせの鍵は、どれも `["car", …]` にする。画面は、まだ無い） |

`RealtimeProvider` の分け方は、「`sounds`・`users`・`calls`・`home`・`cameras`・`switches`・`car` でなければ、`refreshLists`」。だから `rooms` と `devices` は、同じ道を通る。

`hello`（つながった・つなぎ直した）の時は、**全部**を取り直す: `refreshLists`・`refreshPeople`・`refreshOngoingCalls`・`refreshSounds`・`refreshHome`・`refreshCameras`・`refreshSwitches`。
つながっていなかった間の変化は、届いていないため。あわせて `noteServedBuild(event.webBuild)`（`apps/web/src/web-build.ts`）で、
サーバーが配っている画面の版を伝える（タブレットは、新しい画面が出ていたら、自分で読み込み直す）。

合図が取りこぼされても、一覧は 60 秒ごと（`LIST_REFRESH_MS`）にも取り直している。合図は、それを待たせないための物。

### 配る（`useRealtimeEvents`）

`pong` のほかの合図は、取り直しの後で、`useRealtimeEvents` で聞いている所の全部に、そのまま渡す。

| 聞いている所 | 見る合図 |
| --- | --- |
| `calls/CallProvider.tsx` | `hello`（→ `restore`）・`call` |
| `alerts/AlertProvider.tsx` | `alert` |
| `kiosk/use-sound-effect-receiver.ts`（キオスクだけ。[キオスク](kiosk.md)） | `soundEffect` |

### 知らせ（`ConnectionNotice`）

`lost` の間だけ出る。灯りの色の `Callout`（`role="status"`）に、回る印と、「サーバーとつながっていません。」「つなぎ直しています。」。
つながり直したら、すぐに消える（消える動きは付けない）。

### 新しい topic を足す時

1. `packages/shared/src/realtime.ts` の `changed` の `topic`（`z.enum([...])`）に、名前を足す。
2. api: `platform/events.ts` の `DomainEvents` に「〇〇.changed」を足し、持ち主のモジュールが、変えた時に `events.emit` する。
   `modules/realtime/hub.ts` に、`bus.on("〇〇.changed", …)` で `{ type: "changed", topic: "〇〇" }` を送る行を足す（[api の realtime](../api/modules/realtime.md)）。
3. web: `apps/web/src/queries.ts` に、鍵（`keys`）と `refresh〇〇(client)` を足す。
4. web: `RealtimeProvider.tsx` の `changed` の分かれ道に、`else if (event.topic === "〇〇") refresh〇〇(client)` を足す。
   **足し忘れると、いちばん下の `else`（`refreshLists`）に落ちて、部屋と端末を取り直すだけになる。**
5. web: 同じファイルの `hello` の所にも、`refresh〇〇(client)` を足す（つなぎ直した時に、取り直すため）。
6. 試験: `client.test.ts`（合図を受けて渡す）と、e2e（ほかの画面で変えた事が、読み込み直さずに出る）。

## 決まりと、その訳

- **合図には、中身を載せない（`changed` は、名前だけ）。** 画面は、いつもの api で取り直す。見てよい物かどうかを、api の 1 か所で決められる。
  例外は、すぐに要る物（`call`・`alert`・`soundEffect`・在席）。
- **切れた事を、すぐには言わない**（4 秒）。壁のタブレットで、サーバーを入れ替えるたびに知らせが出ると、うるさい。
- **失敗ではなく「いま直している」**ので、知らせは、赤ではなく、灯りの色。
- **送り主がいなくなったら、つなぎ直さない。** 削除された端末が、つなぎ直し続けると、止まらない。`GET /api/me` からやり直す。
- **`client.ts` に、React もブラウザの物も直に書かない**（`RealtimeEnv` で借りる）。時間のかかる流れ（20 秒・10 秒）を、試験で、作り物の時計で進めるため。
- 踏みやすい穴:
  - React の StrictMode は、開発の時に、つないで・止めて・もう 1 度つなぐ。切符を待っている間に止めた試みが、届いた切符でつながないことを、試験で確かめている。
  - ログアウトしても、同じ人が別のタブで開いている WebSocket は、次に切れるまで開いたまま（[開発計画](../plan.md#分かっていてまだ直していないこと)）。
  - Vite を直に開く時（e2e・design-preview）は、`/api` のプロキシが、WebSocket も通す（`apps/web/vite.config.ts` の `ws: true`）。

## 試験

| 試験 | 確かめる事 |
| --- | --- |
| `apps/web/src/realtime/client.test.ts`（17 件） | つないで `hello`・読めない合図を捨てる・`home` の合図と地震の知らせを受けて渡す・1 → 2 → 5 → 10 → 10 秒・25% のずらし・切符が届かない時・4401（1 回目だけ待たない）・4403 と 401（知らせて、もうつながない）・20 秒ごとの `ping`・`pong` が 10 秒来ない・`hello` が 10 秒来ない・切符の返事が 10 秒来ない・網に戻った時（待っている途中／つながっている時）・止めた後は何もしない・StrictMode の 2 度がけ |
| `apps/web/e2e/realtime.spec.ts`（8 件） | タブレットの灯りが点く・消える／ほかの画面で変えた事が、読み込み直さずに出る／端末を削除すると、タブレットが登録の番号へ戻る／切れると知らせが出て、戻ると消え、その間の変化も出る／一瞬なら知らせを出さない／切符が使えなかった時／線が黙って切れた時／ログインが切れていた時 |

`client.test.ts` は、`RealtimeEnv` を作り物にする（WebSocket・タイマー・乱数・「起きた」）。
`realtime.spec.ts` は、Playwright の `routeWebSocket` で、ページとサーバーの間に入り、切る（`cut`）・黙らせる（`freeze`）。

```bash
bun run --filter '@comu/web' test
```

## つながり

- [api の realtime](../api/modules/realtime.md) … 切符・WebSocket・在席・誰に送るか
- [shared](../packages/shared.md) … `packages/shared/src/realtime.ts`（合図の形・閉じるコード・`ping` の間隔）
- [web の全体](README.md) … `queries.ts`（`refresh〇〇`・`fetchRealtimeTicket`・`recheckMe`）・`api.ts`（`realtimeSocketUrl`）・`web-build.ts`
- [通話](calls.md)・[地震の知らせ](alerts.md)・[サウンドパネル](sound-panel.md) … 合図を受ける所
- [両方が使う面](screens.md) … 在席の灯り・`ConnectionNotice` を置く所
- [キオスク](kiosk.md) … `soundEffect` を受ける所・`hello` の版で読み込み直す所
- [画面を通した試験](e2e.md) … `realtime.spec.ts`

## まだの事

- スマホは、ブラウザを裏に回すと、少しして接続が切れ、「いない」になる（通知で起こす仕組みは無い）。戻った時は、すぐつなぎ直す。
- ログアウトの後の、ほかのタブの WebSocket（上の「踏みやすい穴」）。
- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。作る順は 4 つ）。
  1 つ目は済んだ（2026-12-01）: 側だけのファイルを、`apps/web/src/entry/`・`kiosk/`・`client/` へ移した。見た目と動きは、変えていない。
  道も分けた（2026-12-01）: キオスクは `/kiosk`、クライアントは `/ui`、`/` は振り分けるだけ。タブレットの登録は `kiosk/`、ログインの画面は `client/` へ移し、`entry/` に残るのは `Status.tsx`（確かめている間・届かない時）だけ。
  2 つ目（それぞれの側から、相手の側のための枝分かれを消す）も済んだ（2026-12-01〜02）。3 つ目（側ごとに、その大きさに合わせて作り直す）は、キオスクを、壁のタブレットで、レールだけにし、クライアントを、スマホから作り直した（2026-12-02。部屋・カメラ・人の面は、両方の側が `screens/` の同じ面を置く。見た目は、2026-12-13 に、Liquid Glass へ移した）。4 つ目（クライアントの「設定」）は、面ができた所（[クライアント](client.md) の「まだの事」）。
  合図の受け取り（`RealtimeProvider`）は、どちらの側にも要るので、側には入れていない（`App.tsx` に 1 つ）。側だけの受け口は、`kiosk/use-sound-effect-receiver.ts`（`soundEffect`）。[開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)。
- **地震の知らせを、タブレットのアプリが直に受ける形にする**（2026-12-01。まだ作っていない）と、合図 `alert` は、要らなくなるかもしれない。
  [地震の知らせ](alerts.md) の「まだの事」。
