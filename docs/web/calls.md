# 通話（`apps/web/src/calls/`）

> 通話と放送の、画面の側の全部。合図と api の返事から「いま、どの画面か」を決め、LiveKit で映像と音声をつなぎ、
> どの画面の上にも、通話の画面を全画面で出す。通話の音・画面の音・効果音を作る所（`sounds.ts`）も、ここにある。

## 役目

受け持つ事:

- 通話の状態を持つ（かけている・呼ばれている・出ている途中・話している・終わった）。
- 合図 `{ type: "call", call }` と、api の返事（`/api/calls/*`）を、1 つの状態にまとめる。
- LiveKit の部屋に入り、マイク・カメラ・相手の映像と音声を扱う（LiveKit に触るのは、web では `media.ts` だけ）。
- 通話の画面（`CallLayer`）を出す。呼び出し音・呼び出し中の音・知らせの音を鳴らす。
- 「放送・まとめて呼ぶ」のダイアログ（`StartCallDialog`）。
- 家の中で続いている通話を、言葉に直す（`ongoing.ts`）。部屋を、いま呼べるかを決める（`reach.ts`）。

受け持たない事:

- 「人」「部屋の面」「カメラの面」「不在着信」の見た目 → [両方が使う面](screens.md)、「いまの様子」 → [キオスク](kiosk.md)。ここは、`useStartCall` と `ongoing.ts`・`reach.ts` を貸すだけ。
- `GET /api/calls/ongoing`・`GET /api/calls/missed` の取り直し → `apps/web/src/queries.ts`（[web の全体](README.md)）と [合図の受け取り](realtime.md)。
- タブレットの「通話の音量」をそろえる事 → `apps/web/src/kiosk/call-volume.ts` と `apps/web/src/kiosk/KioskApp.tsx`（[キオスク](kiosk.md)。訳は、この下の「通話の音量」）。
- 通話そのもの（誰を呼ぶか・いつ終わるか・LiveKit の部屋） → api の [calls](../api/modules/calls.md)。

## 中身

| ファイル | すること |
| --- | --- |
| `state.ts` | 決まり。この画面がしていること（`Local`）と、届いた通話から、次にすること（`Decision`）を決める。React にも、ブラウザにも頼らない |
| `controller.ts` | 進行役。合図・api の返事・人の操作を受けて、鳴らす・つなぐ・切る。画面に出すもの（`CallView`）を持つ。React には頼らない |
| `media.ts` | 映像と音声（LiveKit）。1 回の通話につき 1 つ開く `MediaSession`。画面には「いまの様子」（`MediaSnapshot`）だけを渡す |
| `api.ts` | `/api/calls` の呼び出し口（`CallsApi`）。返事は `packages/shared` のスキーマで確かめる |
| `tabs.ts` | 同じブラウザの、ほかのタブとの連絡（`TabClaims`）。通話を、どのタブが持っているかを確かめる |
| `sounds.ts` | 音。通話の音（`CallSounds`）・画面の音（`playUiSound`）・緊急地震速報の音（`playAlarm`）・サウンドパネルの効果音（`playSoundEffect`）。管理者が入れた音の出し入れ |
| `CallProvider.tsx` | React とのつなぎ。進行役を 1 つ作り、送り主・合図・ページを閉じる時を伝える。フック（`useCallView`・`useCallActions`・`useStartCall`・`useMedia`） |
| `CallLayer.tsx` | 通話の画面。`CallView` の `screen` ごとの場面（呼び出された時・舞台・終わった知らせ・「呼び出せませんでした」） |
| `call-parts.tsx` | `CallLayer` の部品（呼び出された時の頭 `RingingHead`・段 `TopBar`／`Scene`／`Dock`・相手の様子 `Party`・映像の窓 `RemoteTile`／`SelfTile`・`InputToggles`・丸いガラスと下の言葉 `CallKey`・`HangUp`・`MediaNotices`・`AutoAnswered`・`RingLeft`・`CallTimer` など） |
| `call-pictures.tsx` | 通話の画面の絵。皿 `Dish`（部屋の絵か、人の絵を、細い線の、角の丸い四角に載せる。部屋の画像があれば、それで埋める）。大きさは `ringing`（呼び出された時）・`lg`・`md`・`sm`・`party`・`tile` |
| `call.css` | 通話の画面だけの地と動き（`.call-ground`・`.call-stage`・`.call-scene`・`.call-voice`・`.call-bump`・`.call-flash`）と、「放送・まとめて呼ぶ」の幅と、画面をおおう `<dialog>`（`data-covers-page`）が開いている間、下のページを画面の外へよける決まり。`apps/web/src/index.css` が読み込む |
| `StartCallDialog.tsx` | 「放送・まとめて呼ぶ」。することと部屋を選んで、始める |
| `reach.ts` | 部屋を、いま呼べるか（`callReachOf`）。つながっている端末から決める |
| `ongoing.ts` | 続いている通話を、1 行の言葉に直す（`describeOngoing`）。途中から入れるか（`joinableBy`）。端末・人ごとの「していること」（`activitiesOf`・`ACTIVITY_WORDS`） |
| `preview-media.ts` | 見た目を確かめる道具のための、作り物の映像と音声。開発の時だけ読み込む（本番のビルドには入らない） |
| `testing.ts` | 試験（`*.test.ts`）のための、作り物の通話（`ID`・`KITCHEN`・`LIVING` など）。画面からは使わない |
| `state.test.ts`・`controller.test.ts`・`ongoing.test.ts` | 試験（この下の「試験」） |

### 重なり

```mermaid
flowchart TD
  RT["合図（realtime）<br>hello・call"] --> P[CallProvider.tsx]
  ME["送り主（useMe）"] --> P
  P -->|"setMe・onCallEvent・restore・onPageHide"| C[controller.ts]
  C -->|"decideOnEvent・decideOnRestore"| S[state.ts]
  C --> A["api.ts<br>/api/calls/*"]
  C --> M["media.ts<br>LiveKit"]
  C --> SO["sounds.ts<br>WebAudio"]
  C --> T["tabs.ts<br>sessionStorage・BroadcastChannel"]
  C -->|"CallView"| L["CallLayer.tsx<br>call-parts.tsx"]
  M -->|"MediaSnapshot"| L
```

下の層ほど、物を知らない。`state.ts` は、何にも触らない（関数だけ）。`controller.ts` は、借りる物（api・LiveKit・音・タブ・タイマー・時計）を
`CallDeps` で受け取る。だから、試験では作り物を渡せる。React を知っているのは、`CallProvider.tsx` から上だけ。

## 外との約束

### ほかの場所が使う物

| 出している物 | 置き場所 | 使う所 |
| --- | --- | --- |
| `CallProvider` | `CallProvider.tsx` | `apps/web/src/App.tsx`（`RealtimeProvider`・`ToastProvider` の内側、`AlertProvider` の外側） |
| `useCallView()` → `CallView` | 同上 | `CallLayer.tsx`・`kiosk/KioskApp.tsx`・`kiosk/NowPanel.tsx`・`kiosk/use-dim-when-idle.ts`（通話の間は、暗くしない） |
| `useCallActions()` → `answer`・`decline`・`hangUp`・`dismissNote` | 同上 | `CallLayer.tsx` |
| `useStartCall()` → `start(where, request)`・`join(where, callId)`・`pending`・`busy`・`failure`・`clearFailure` | 同上 | 通話を始める所の全部（下の表） |
| `useMedia(session)` → `MediaSnapshot` | 同上 | `CallLayer.tsx` |
| `StartCallDialog` | `StartCallDialog.tsx` | `kiosk/KioskApp.tsx`・`client/ClientApp.tsx` |
| `ACTIVITY_WORDS`・`Activity`・`describeOngoing`・`joinableBy`・`activitiesOf` | `ongoing.ts` | `screens/OngoingCalls.tsx`・`screens/rows.tsx`・`screens/room/RoomStatusLine.tsx`・`status-words.ts`・`client/manage-parts.tsx` など |
| `callReachOf`・`CallReach` | `reach.ts` | `StartCallDialog.tsx`・`client/manage-parts.tsx` |
| `meOf`・`Me` | `state.ts` | `screens/OngoingCalls.tsx` |
| `playUiSound` | `sounds.ts` | `ui/use-tap-sound.ts`（押した音）・`alerts/AlertProvider.tsx`（地震情報の音） |
| `playAlarm`・`previewAlarm` | `sounds.ts` | `alerts/AlertProvider.tsx`・`client/manage/QuakeSettingsDialog.tsx` |
| `playSoundEffect`・`previewSoundEffect` | `sounds.ts` | `kiosk/use-sound-effect-receiver.ts`・`client/manage/SoundEffectsDialog.tsx` |
| `decodeSound`・`putCustomSound`・`dropCustomSound`・`previewSound` | `sounds.ts` | `client/manage/SoundsDialog.tsx`・`client/manage/QuakeSettingsDialog.tsx` |

`useStartCall` の `where` は、「どこから始めたか」の印。待っている印と、断られた理由を、その場所にだけ出すために渡す。いまある印:

| `where` | 始める所 |
| --- | --- |
| 端末の id | `screens/rows.tsx` の `TabletRow` の「呼ぶ」（部屋の面と、クライアントのホーム） |
| `room:<部屋の id>` | `screens/room/RoomFace.tsx` の「<部屋> を呼ぶ」 |
| `camera:<カメラの id>` | カメラの面の「<部屋> を呼ぶ」（`screens/room/use-camera-face.ts`。面は `screens/room/CameraFace.tsx`） |
| `user:<人の id>` | `screens/rows.tsx` の `PersonRow` の「呼ぶ」（「人」の面 `screens/PeopleFace.tsx` と、クライアントのホーム） |
| `call:<通話の id>` | `screens/OngoingCalls.tsx`（「参加する」。`join`） |
| `missed-call` | `screens/MissedCalls.tsx`（「呼び返す」） |
| `dialog` | `StartCallDialog.tsx` |
| `call-again` | `CallLayer.tsx`（終わった知らせの「もう一度呼ぶ」「かけ直す」） |

### 使う api（`api.ts` の `CallsApi`）

| 関数 | 道 | 返事 |
| --- | --- | --- |
| `start(request)` | `POST /api/calls` | `{ call, media }` |
| `answer(callId)` | `POST /api/calls/:id/answer` | `{ call, media }` |
| `join(callId)` | `POST /api/calls/:id/join` | `{ call, media }` |
| `decline(callId)` | `POST /api/calls/:id/decline` | `call` |
| `leave(callId)` | `POST /api/calls/:id/leave`（何度呼んでもよい） | `call` |
| `leaveOnExit(callId)` | 同じ `leave` を、`keepalive: true` で送るだけ（返事は待たない） | — |
| `current()` | `GET /api/calls/current` | 自分が `ringing` か `joined` の通話。無ければ `null` |

`media` は `{ url, token, canPublish }`（`packages/shared/src/calls.ts` の `callMediaSchema`）。放送を受ける側は `canPublish: false`。
約束の全部は [shared](../packages/shared.md)。

### 受ける合図

- `hello` … 合図がつながった（開いた時・つなぎ直した時）。`controller.restore()` を呼ぶ。
- `call` … 自分がいる通話が変わった。`controller.onCallEvent(call)` を呼ぶ。通話のいまの全部が入っている。

### ブラウザに置く物

- `sessionStorage` の `comu.calls.mine` … このタブが入った通話の id（新しい方から 10 個まで）。
- `BroadcastChannel` の `comu.calls` … ほかのタブへ「その通話を持っているか」を尋ねる（`who-holds` → `held`）。

## 動き

### この画面がしていること（`Local`）と、出す画面（`CallView`）

`state.ts` の `Local` が、進行役の持つ状態。`CallView` が、画面に渡す物。

| `Local.phase` | 意味 | `CallView.screen` |
| --- | --- | --- |
| `idle` | 何もしていない | `none`（`starting: false`）。終わった知らせを出している間は `ended` |
| `starting` | `POST /api/calls` か `POST /api/calls/:id/join` の返事を待っている。通話の id は、まだ分からない | `none`（`starting: true`）。通話の画面は出さず、押した所に待つ印が出る |
| `incoming` | 呼び出されている。人が出るのを待っている | `incoming`（`problem` に、「出る」が届かなかった時の `code`） |
| `joining` | `answer` の返事を待っている | `joining`（`auto` は、ひとりでに出たか） |
| `in` | この画面が、映像と音声をつないでいる | `outgoing`・`talking`・`broadcasting`・`listening` のどれか（`session`・`auto` が付く） |

`in` の時の画面は、`screenOf` が決める:

| 通話の種類 | 自分の役 | 通話の `status` | 画面 |
| --- | --- | --- | --- |
| `call` | `caller` | `ringing` | `outgoing`（呼び出している） |
| `call` | `caller` | `active` | `talking` |
| `call` | `callee` | どちらでも | `talking` |
| `broadcast` | `caller` | どちらでも | `broadcasting` |
| `broadcast` | `callee` | どちらでも | `listening` |

`CallLayer` には、もう 1 つ、進行役の知らない場面がある: `refused`（終わった知らせの「もう一度呼ぶ」が断られた時。
`useStartCall` の `failure.where` が `call-again` の間だけ出る）。

```mermaid
stateDiagram-v2
  [*] --> none
  none --> starting: start か join
  starting --> none: 断られた。ApiError を投げる
  starting --> outgoing: 通話をかけた
  starting --> broadcasting: 放送をかけた
  starting --> talking: 途中から入った
  none --> incoming: 呼び出しの合図か restore
  incoming --> joining: 出る。autoJoin の端末は すぐ
  joining --> incoming: 出るが届かなかった（network）
  joining --> talking: answer の返事（通話）
  joining --> listening: answer の返事（放送）
  outgoing --> talking: 誰かが出た
  incoming --> none: 出ない・ほかの画面が出た
  outgoing --> none: やめる
  talking --> none: 切る
  broadcasting --> none: 放送を終える
  listening --> none: 聞くのをやめる
  incoming --> ended: 取り消された・期限
  joining --> ended: もう終わっていた
  outgoing --> ended: 断られた・誰も出ない
  talking --> ended: 相手が切った・接続が切れた
  broadcasting --> ended: 届かなかった・接続が切れた
  listening --> ended: 放送が終わった
  ended --> none: 5 秒たつか 閉じる
  ended --> starting: もう一度呼ぶ・かけ直す
```

（`starting` は、`CallView` では `{ screen: "none", starting: true }`。）

自分で終わらせた時（切る・やめる・出ない）は、知らせを出さずに `none` へ戻る。相手やサーバーの側で終わった時だけ、`ended` を通る。
`ended` は `NOTE_MS`（5,000 ms）で、ひとりでに消える。

### かける

1. 画面が `useStartCall().start(where, request)` を呼ぶ。`request` は `{ kind: "call" | "broadcast", target }`。
2. `controller.start`: 送り主がいない・`idle` でない時は、api を呼ばずに `ApiError("already_in_call", 409)` を投げる。
   そうでなければ `starting` にして、`POST /api/calls`。
3. 返事を待つ間に届いた合図のうち、「自分がかけた側」か「自分がもう入っている」通話は、取っておく（`Decision` の `keep`。通話の id ごとに、新しい方）。
4. 返事が来たら、取っておいた合図と比べて、新しい方で `enter`（`in` にして、`openMedia(media)` で LiveKit につなぐ）。
5. 断られたら `idle` に戻し、例外をそのまま投げる。`useStartCall` が `failure` に入れ、始めた所が `errorMessage` で理由を出す。

返事を待つ間に、送り主が変わった（ログアウトなど）時は、できた通話を `leave` して、何も出さない。

### 受ける

1. 合図 `call` が届く。`idle` の画面は、**自分が `callee` で `ringing`、通話が終わっていない**時だけ、`ring` する。
2. `ring`: `incoming` にして、呼び出し音を鳴らす。自分の行の `autoJoin` が true（放送・自動応答の端末）なら、鳴らさずに、すぐ `answerNow(true)`。
3. 「出る」（か、ひとりでに）: `joining` にして、`POST /api/calls/:id/answer`。ひとりでに入る時は、先に知らせの音
   （放送は `broadcast`、通話は `auto-answer`）を鳴らす。
4. 返事が来たら `enter`。画面は、通話なら `talking`、放送なら `listening`。
5. 「出る」が失敗した時:
   - api に届かなかった（`network`）・人が押した時 → `incoming` に戻し、`problem: "network"` を出す。もう一度押せる。
   - api に届かなかった・ひとりでに出た時 → 片付けて、`NOTE.failed` を出す。
   - それ以外（api が断った） → 片付けて、`NOTE.alreadyOver`（「この呼び出しは、もう終わっていました。」）。
6. 返事を待つ間に、片付いていた（終わった・送り主が変わった）時は、つながない。返事の通話が終わっていなければ `leave` する
   （サーバーに、入ったままで残さない）。

「出ない」は、すぐ `idle` に戻し、その通話を「片付けた」に入れてから、`decline` を送る（返事は待たない）。

### 途中から入る

`useStartCall().join(where, callId)` → `controller.join`。流れは「かける」と同じで、`POST /api/calls/:id/join` を呼ぶ。
違う所は 1 つ: 前にこの画面が切った・断った通話でも入り直せるように、その通話を「片付けた」（`closed`）から外す。
断られたら、元に戻す。

通話の途中（`in`）で、合図の中に、前にいなかった `joined` の参加者が増えたら、知らせの音（`auto-answer`）を鳴らす
（`hasNewcomer`。黙って入ることは、できない決まり）。

### 合図の当て方（`decideOnEvent`）

合図には、通話のいまの全部が入っている。画面は、持っている写しと置き換えるだけ。ただ、順番が入れ替わることがある
（合図は WebSocket、返事は HTTP）。だから、**どちらが新しいかを、数で比べる**:

- `progressOf(call)` = 通話の `status` の順位 × 1,000 ＋ 参加者の `state` の順位の合計。
  `status`: `ringing` 0・`active` 1・`ended` 2。`state`: `ringing` 0・`joined` 1・`declined`／`missed`／`left` 2。
- 通話の状態は、後戻りしない。途中から入った人は、新しい行として足される（前の行は戻らない）。だから、数は増える一方。
- `latestOf(held, arrived)`: 数が同じか大きければ、届いた方。小さければ、持っている方（届いた方は、捨てる）。

| いま（`Local.phase`） | 届いた通話 | すること |
| --- | --- | --- |
| どれでも | 自分がいない・この画面が片付けた通話（`closed`） | 見ない |
| `idle` | 自分が `callee` で `ringing`・終わっていない | `ring` |
| `idle` | ほか（自分がかけた側の通話など） | 見ない（ほかのタブがかけた物） |
| `starting` | 自分が `caller` か、自分が `joined` | `keep`（返事まで取っておく） |
| `incoming`・`joining`・`in` | ほかの通話 | 見ない（いまの通話が終わるまで） |
| 同上 | 同じ通話の、古い写し | 見ない |
| 同上 | `status` が `ended` | `finish`（知らせは `endNoteOf`） |
| `incoming` | 自分が `ringing` のまま | `update` |
| `incoming` | 自分が `ringing` でない | `finish`。知らせは、`missed` の時だけ（ほかの画面が出た・断った時は、黙って片付ける） |
| `joining` | 自分が `ringing` か `joined` | `update` |
| `joining`・`in` | 自分が外れている | `finish`（知らせあり） |
| `in` | 自分が `joined` | `update` |

合図を当てた後、その通話が `ended` なら、「片付けた」に入れる（遅れて届いた古い返事で、もう一度鳴らさない）。

「自分」は `selfIn(call, me)` で探す。同じ端末・人の行が 2 つ以上ある時（入り直した時）は、`ringing` か `joined` の行。
無ければ、いちばん後の行（参加者の id は、足した順に大きくなる）。画面に並べる前には、`presentParticipants` で、同じ端末・人を 1 行にまとめる。

終わった時の言葉（`endNoteOf`）:

| 場合 | 言葉 |
| --- | --- |
| `endReason` が `failed` | 「うまくつながりませんでした。少し待ってから、もう一度試してください。」（赤） |
| `hung_up` | 「通話が終わりました。」／「放送が終わりました。」 |
| 受けた側・`cancelled` | 「呼び出しは、取り消されました。」 |
| 受けた側・ほか | 「呼び出しが終わりました。」（放送は「放送が終わりました。」） |
| かけた側・`cancelled` | 「呼び出しをやめました。」／「放送をやめました。」 |
| かけた側・放送・ほか | 「放送は、どこにも届きませんでした。」 |
| かけた側・`declined` | 「<部屋>は、いまは出られないそうです。」（相手の部屋が 1 つでなければ「どの部屋も、いまは出られないそうです。」） |
| かけた側・ほか（`no_answer`） | 「<部屋>は、出ませんでした。」（同じく「どの部屋も、出ませんでした。」） |
| 通話は続いているが、自分が外れた | 自分が `ringing`・`missed` なら「呼び出しが終わりました。」、ほかは「通話が終わりました。」 |
| 接続が切れた（`NOTE.lost`） | 「接続が切れたので、通話を終わりました。」（赤） |

### 取り戻す（`restore` と `decideOnRestore`）

合図は、つながっていない間の分が届かない。だから、**合図がつながるたびに**（`hello`）、`GET /api/calls/current` と照らす。

| いま | サーバーの返事 | すること |
| --- | --- | --- |
| `starting`・`joining` | どれでも | 何もしない（待っている返事に任せる） |
| `idle` | 無い | 何もしない |
| `incoming`・`in` | 無い（か、自分がいない） | `finish`（「呼び出しが終わりました。」か「通話／放送が終わりました。」） |
| `incoming`・`in` | 同じ通話 | 新しい方に `update`。`incoming` で、自分がもう `ringing` でなければ、黙って `finish` |
| `in` | 別の通話 | `finish`（この画面の通話は、もう無い） |
| `idle`・`incoming` | 自分が `callee` で `ringing` | `ring`（この画面が片付けた通話なら、鳴らさない） |
| `idle`・`incoming` | 自分が `joined`（なのに、この画面はつないでいない） | `orphan`（下の「タブ」） |

返事を待つ間に合図が届いていたら（`eventSeq` が進んでいたら）、その返事は古いかもしれないので、もう一度取り直す。
送り主が変わった（`epoch`）・後から別の `restore` が始まった（`restoreSeq`）時は、返事を捨てる。

`restore` は、もう 1 つの所からも呼ぶ: **呼び出しの期限を過ぎても、終わりの合図が来ない時**。
呼び出しの途中（`incoming` か、かけて `ringing` のまま）は、`ringUntil` ＋ 2,000 ms（`RING_CHECK_GRACE_MS`。長くても 120,000 ms）で確かめ、
まだ鳴っていれば、5,000 ms（`RING_CHECK_AGAIN_MS`）ごとに、また確かめる（端末の時計が進んでいると、早く来るため）。

### 部屋が閉じた（`closed`）と、接続が切れた（`lost`）

`media.ts` の `MediaLink` は `connecting`・`connected`・`reconnecting`・`closed`・`lost`。終わりの 2 つは、もう戻らない。

| `link` | いつ | 意味 |
| --- | --- | --- |
| `closed` | LiveKit の `Disconnected` の理由が `ROOM_DELETED` か `PARTICIPANT_REMOVED` | サーバーが部屋を閉じた・この画面を部屋から出した。**通話が終わった。故障ではない** |
| `lost` | 上のほかの理由で切れた・初めからつながらなかった（`room.connect` が失敗） | つなぎ直せなかった |

通話が終わると、api は LiveKit の部屋を消す。画面には、「部屋が閉じた」（LiveKit）と「通話が終わった」（合図）が、別々の道で届く。
**順は決まらない。** 部屋が閉じた方が先に来た時に「接続が切れた」と言うと、ふつうに終わった通話が、故障に見える。
終わった理由（`endReason`）は、合図の方にしか入っていない。だから進行役は、こうする:

1. `closed` を見たら、何も出さずに、`ROOM_CLOSED_GRACE_MS`（1,500 ms）だけ、終わりの合図を待つ。
2. 合図が来れば、`decideOnEvent` が `finish` する（正しい言葉が出る）。待つタイマーは、`dropSession` が消す。
3. 来なければ、`restore()` でサーバーに確かめる。サーバーが「もう無い」と言えば、`decideOnRestore` が片付ける
   （「通話が終わりました。」）。
4. サーバーが「まだ続いている」と言う時（部屋には戻れない）は、`lost` と同じに片付ける: `NOTE.lost` を出し、`leave` を送る。

`lost` を見た時は、すぐ `NOTE.lost` を出して片付け、`leave` を送る。

### タブ（`tabs.ts`）と、通話の持ち主

サーバーの「自分」は、利用者か端末。ブラウザやタブごとではない。だから、同じ人が 2 つの画面を開いていると、次の事が起きる。

- **かけたタブだけが、通話を出す。** かけていないタブ（`idle`）には、自分が `caller` の合図が届くが、見ない（`decideOnEvent` の `idle` の行）。
- **人への呼び出しは、開いている画面の全部が鳴る。** どれか 1 つで出ると、ほかの画面には「自分はもう `ringing` でない」合図が届き、黙って鳴りやむ。
- **画面を開いた時に、サーバーでは入ったままなのに、この画面がつないでいない通話**（`orphan`）が見つかることがある。2 通りある:
  - 読み込み直す前の自分がかけた通話 → 持ち主がいないので、切る。
  - ほかのタブ・ほかのブラウザが、いま話している通話 → 触らない。

見分け方（`controller.ts` の `restore` の終わり）:

1. この画面の物か: 端末なら、いつも「はい」（端末は 1 台だけ）。人なら、`tabs.isMine(callId)`（`sessionStorage`。読み込み直す前も含む）か、
   `entered`（この画面が入った・入ろうとした通話。鳴っただけの通話は、入れない）にある時だけ。違えば、触らない。
2. ほかのタブが持っているか: `tabs.heldElsewhere(callId)`。`BroadcastChannel` で `who-holds` を送り、400 ms（`ANSWER_WAIT_MS`）待つ。
   持っているタブ（`starting` か、その通話で `joining`・`in`）は `held` と答える。答えがあれば、触らない。
3. どちらでもなければ、`tabs.forget` して `leave` を送る。

`entered` が要る訳: スマホで出た通話を、鳴っただけのパソコンの画面が、つなぎ直した時に「自分の通話なのに、つないでいない」と取り違えて切らないため。

`BroadcastChannel` が無いブラウザでは、「ほかのタブは持っていない」として進む。`sessionStorage` が使えない時は、覚えない
（読み込み直した後の片付けは、サーバーに任せる）。

### 終わる・離れる

| きっかけ | すること |
| --- | --- |
| 「切る」「やめる」「放送を終える」「聞くのをやめる」（`hangUp`） | `joining`・`in` の時だけ。この画面を片付けて（`abandon`）、`leave` を送る。知らせは出さない |
| 「出ない」（`decline`） | `incoming` の時だけ。片付けて、`decline` を送る |
| ページを閉じる・離れる（`pagehide` → `onPageHide`） | `joining`・`in` なら、片付けて `leaveOnExit`（`keepalive`）。鳴っているだけなら、そのまま |
| 送り主が変わった・いなくなった（`setMe`） | 通話の途中なら `leaveOnExit`。`epoch` を進め、取っておいた合図・`entered`・知らせを捨てる |
| 合図・取り直しで終わった（`finish`） | LiveKit を閉じ、`idle` に。知らせがあれば、出して、終わりの音（`end`）を鳴らす |

片付けた通話の id は、30 個まで覚える（`CLOSED_KEPT`）。

### 音（`sounds.ts`）

音は、ファイルを持たない。初めから入っている音は、その場で作る（WebAudio。`Note` = 高さ・始まり・長さ・大きさ・波の形）。
字と同じく、外からは読まない（家の LAN だけで動く）。

| 音 | いつ | 鳴り方 |
| --- | --- | --- |
| 呼び出し音 `ring` | `incoming` の間 | 4 つの音。2,600 ms ごとに、くり返す |
| 呼び出し中の音 `ringback` | 通話（放送でない）をかけて、まだ `ringing` の間 | 440 Hz を 0.9 秒。3,000 ms ごとに、くり返す |
| `auto-answer` | ひとりでに出た時・通話の途中で誰かが入った時 | 2 つの音。1 度 |
| `broadcast` | 放送に、ひとりでに入る時 | 4 つの音（ピンポンパンポン）。1 度 |
| `end` | 知らせ付きで終わった時 | 2 つの音。1 度 |

- どの音を鳴らすかは、進行役の `syncSound` が、状態を変えるたびに合わせる（鳴らす物が変わった時だけ、止めて、鳴らし直す）。
- 管理者が音を入れた所（`packages/shared` の `SOUND_SLOTS`）は、作った音の代わりに、その音を鳴らす。
  `CallProvider` が、送り主がいる間 `useSounds` で一覧を取り、`syncCustomSounds` で開いておく（鳴らす前に、もう開いてある）。
  入れた音を、くり返す時は、鳴り終わってから 1,000 ms（`CUSTOM_GAP_MS`）空ける（長さがまちまちなため）。
  取れない・開けない音は、初めからの音で代える（音が鳴らないままにはしない）。
- ブラウザは、人が画面に触るまで、音を出させないことがある。`audio()` は、`AudioContext` の `resume` を 300 ms だけ待ち、
  だめなら、その回は鳴らさない（くり返す音は、次の回に、また試す）。だから、画面は、音が無くても分かるように作る。
- 押した音（`playUiSound("tap" | "tab")`）は、人が触った時に呼ばれる。ここで、ブラウザが音を出せるようになり、後の呼び出し音も鳴る。

同じファイルに、緊急地震速報の音（`ALARMS`・`playAlarm`・`previewAlarm` → [地震の知らせ](alerts.md)）と、
サウンドパネルの効果音（`EFFECTS`・`playSoundEffect`・`previewSoundEffect` → [サウンドパネル](sound-panel.md)）もある。
`AudioContext` を 1 つにまとめるため。

### マイク・カメラ・許可（`media.ts`）

- つなぐ時: `new Room({ adaptiveStream: true, dynacast: true })` で `room.connect(url, token)`。
- 送れる通話（`canPublish`）では、つながった後に `enableCameraAndMicrophone()` で、両方を一緒に入れる（許可を尋ねる画面が、1 度で済む）。
- それが失敗したら、マイクとカメラを、1 つずつ入れてみる。入らなかった方は `unavailable` にして、**通話は続ける**（見る・聞くだけで入る）。
- `InputState` は `starting`・`on`・`off`・`unavailable`。放送を受ける側は、初めから `off` で、変えられない。
- 入り切り（`setMic`・`setCamera`）は、`connecting`・`closed`・`lost` の間と、送れない通話では、何もしない。
- 画面（`call-parts.tsx`）:
  - `InputToggles` … 丸いガラスのキー 2 つ（`CallKey`。下に言葉）。読み上げの名前は、押すと起きる事（「マイクを止める」「マイクを入れる」「映像を止める」「カメラを入れる」）。
    つないでいる途中と、入れている途中（`starting`）は、押せない。`unavailable` の時に押すと、もう一度入れてみる。
    「切る」は、通話を切ることだけに使う（取り違えないように、マイクと映像は「止める」）。
  - `SelfTile` … 自分の映り方。「マイク 入／切／入れています／使えません」「カメラ …」を、言葉で出す（小さな窓には入らないので、窓が大きい時だけ見せる: 浮かぶ窓は `lg` から、ほかは `md` から。放送の窓は、いつも。入り切りは、下の帯の丸いガラスの色と印でも分かる）。
  - `RemoteTile` … 相手。映像が無い時は「つないでいます」か「カメラは入っていません」、マイクが切れていれば「マイクは入っていません」。
  - `MediaNotices` … 知っておいてほしい事:
    - `reconnecting` →「接続が不安定です。つなぎ直しています。」
    - `audioBlocked`（ブラウザが音を止めている）→「音が止まっています。」と「音を出す」（押した、その場で `startAudio()` を呼ぶ）
    - マイク・カメラが `unavailable` →「カメラとマイクが使えません。見ることと聞くことは、できます。」
      ／「マイクが使えません。こちらの声は、相手に届きません。」／「カメラが使えません。こちらの映像は、相手に届きません。」
    - ひとりでに出た（`auto`）→ `AutoAnswered`（「呼び出しに、自動で出ました。この端末のカメラとマイクが入ります。」）
- 相手の `id`（`RemoteMedia.id`）は、LiveKit の名乗り（identity）＝ `CallParticipant.id`。画面は、これで参加者と映像を結ぶ。
- 声が出ている印（`speaking`）は、`ActiveSpeakersChanged` で、声の出ている人の組が変わった時だけ作り直す。

### 通話の音量（タブレットのアプリ）

Android の Chromium は、マイクを開くと、端末を「通話」の状態にする。この間、音量は「通話の音量」になる。画面からは止められない
（訳は [開発計画](../plan.md#5-通話) の「通話の音」）。だから、止めずに、音量を合わせる。

- `apps/web/src/kiosk/KioskApp.tsx`（[キオスク](kiosk.md)）が、`useCallView().screen` を見て、**`talking` になった時**に
  `setCallVolume(callVolume)`（`apps/web/src/kiosk/call-volume.ts`）を呼ぶ。`callVolume` は、端末の設定。無ければ `DEFAULT_CALL_VOLUME`（80）。
- `setCallVolume` は、APK のプラグイン `CallAudio`（`setVolume({ percent })`）を呼ぶ。効くのは、タブレットのアプリの中だけ（`isTabletApp`）。
  ブラウザでは、何もしない。プラグインの無い古い APK では、失敗を `console.warn` に出すだけ。
- 呼ぶのは `talking` の時だけ。`outgoing`・`broadcasting`・`listening` では、呼ばない。
- 通話の途中に、設定が変わった時（一覧が取り直されて `callVolume` が変わった時）も、呼び直す。

APK の側は [タブレットのアプリ](../tablet/README.md)。

### 通話の画面（`CallLayer.tsx`）

`CallProvider` が、子の後ろに 1 つ置く。`CallView.screen` が `none` でない間（と、`refused` の間）、`<dialog>` を `showModal()` で出す。
**Esc や戻るボタンでは閉じない**（`onCancel` を止め、閉じられたら、開き直す。切る・出ないを、はっきり押してもらう）。

| `screen` | 場面 | 地（`call.css`） | 見出し（読み上げの名前の一部） | 押す所 |
| --- | --- | --- | --- | --- |
| `incoming` | 上に、かけてきた相手の大きな名前と「から、呼び出しです」（`RingingHead`）。まん中に、部屋の皿。下に、押す所と、残り時間（`RingLeft`） | 地 | 「から、呼び出しです」 | 左に「出ない」（赤い丸）、右に「出る」（緑の丸）。丸の下に言葉。どの幅でも、横に離して並ぶ |
| `joining` | 上の言葉が「つないでいます」に変わり、下の押す所が消える（放送の印・自動で出た知らせは、下に出る） | 地 | 「と、つないでいます」／「からの放送を、つないでいます」 | 無い |
| `outgoing` | 相手の皿と名札（部屋が 1 つ）か、部屋ごとの様子（2 つ以上） | 舞台 | 「を、呼び出しています」／「N つの部屋を、呼び出しています」 | マイク・映像・「やめる」 |
| `talking` | 相手が 1 人なら、映像は画面いっぱい（自分は、右下の、角の丸い小さな窓）。2 人からは、角の丸い窓を並べる。まだ出ていない部屋の様子 | 舞台 | 「<相手>と通話中」（相手がいなければ「通話中」） | マイク・映像・「切る」 |
| `broadcasting` | 流している自分の映像と、「放送の届け先」 | 舞台 | 「放送しています」（始まるまで「放送を始めています」） | マイク・映像・「放送を終える」（スマホは「終える」） |
| `listening` | かけた側の映像（画面いっぱい）。下の帯に「この端末のカメラとマイクは、使っていません。」（「、」の後ろで折る） | 舞台 | 「<部屋> からの放送です」 | 「聞くのをやめる」 |
| `ended` | 丸い面 1 つ。誰と・どれだけ話したか。箱の下の、減っていく線（`DrainLine`）が、消えるまでの時間 | 地 | 終わった知らせの言葉 | 「もう一度呼ぶ」（受けた側は「かけ直す」）・「閉じる」 |
| `refused` | 丸い面 1 つ。断られた理由 | 地 | 「呼び出せませんでした」 | 「閉じる」 |

- 人が出るのを待たずに始まった物（`listening`・`auto` が true）は、画面の縁を、灯りの色にする（離れていても分かる）。
- 相手の様子（`Party`）の言葉: 通話は「呼び出しています／話しています／いまは出られません／出ませんでした／切りました」、
  放送は「つないでいます／聞いています／聞いていません／つながりませんでした／聞くのをやめました」。
- 残り時間（`RingLeft`）は、`call.createdAt` と `call.ringUntil` から。250 ms ごとに数え直す。端末の時計がずれていても、全体の長さより長くはしない。数字（「あと 11 秒」）の横に、減っていく線（`ui/DrainLine.tsx`。出した時の残りから、ひとりでに縮む）。
- 話した長さ（`CallTimer`）は、**この画面でつながった時から**数える（`useLastCall` の `since`。端末の時計がずれていても、0 から進む）。
- 「もう一度呼ぶ」の宛先（`againOf`）: 通話（放送でない）の時だけ。受けた側なら、かけてきた端末か人。かけた側なら、相手が 1 つならその端末・人、
  いくつもあれば、その部屋の全部（`rooms`）。

**形**（キオスクもクライアントも、同じ。2026-12-13 に、Liquid Glass へ移した。手本は、iOS の電話と FaceTime。違うのは、画面の幅で変わる並べ方と、大きさだけ）:

- 呼ばれた時（`incoming`・`joining`）: iOS の着信の形。地（ホームと同じ、ゆるいグラデーション）の上に、上から、大きな名前（表札にせず、ふつうの太い字＝`RoomName`）と「から、呼び出しです」・端末の名前・「〜も、呼び出されています」。まん中に、部屋の皿（`ringing`。11rem まで。画面の高さに合わせて縮む）。下に、押す所と、残り時間。
- 「出ない」（赤）・「出る」（緑）: 色の付いた、丸いガラス（`CallKey` の `xl`＝`ui/IconButton.tsx`。5.5rem。壁のタブレットでは 7rem）に絵、すぐ下に言葉（1.5rem から）。左に「出ない」、右に「出る」を、離して置く（並べる幅は 36rem まで）。360×640 のスマホでも、2 つとも、送らずに見える。読み上げの名前は、丸いガラスに付く（「出る」「出ない」）。残り時間は、数字と、減っていく線（`DrainLine`）。
- 皿（`Dish`）: 細い線の、角の丸い四角（`rounded-inset`）。後ろの輪や影は付けない。点いている時は、あたたかい色を重ねる。
- 舞台（呼び出している・通話中・放送）: 暗い地（映像が見やすい）。舞台の箱には `data-theme="dark"` を付けてある（中の面と字が、明るい画面でも、暗い時の色になる）。段の間に、線は引かない。話した長さは、札にせず、字だけ。
- **通話の画面が開いている間、下に隠れているページを、画面の外へよける**（`<dialog>` に `data-covers-page` を付け、`call.css` の終わりの決まりが、`#root` のほかの子を `transform: translateX(-200vw)` で動かす。緊急地震速報の板も、同じ印を付ける）。Liquid Glass は、いちばん上の層（開いた `<dialog>`）を知らず、下に隠れたページのガラスのボタンを、通話の画面のガラスのボタンと「近い」と見て、溶け合わせて描く（「もう一度呼ぶ」「閉じる」「切る」の端が、くさび形に欠けた。2026-12-13 に、写真で確かめた。空きを広げても、並べ方を変えても、直らない）。ガラスが見えているかは、ライブラリが、画面との重なり（IntersectionObserver）で決めるので、画面の外へ出すと、下のページのガラスは、描かれず、溶け合う相手にもならない（通話の間、下のページを描く手間も無くなる）。transform は、レイアウトを変えないので、送った位置と中の様子は、そのまま残る。`ui/Dialog`（ガラスの板）は、ページの上に重なるだけなので、この手は使えない（板の中のボタンが、下のページのボタンと 6px より近い所に重なると、同じ事が起きる）。
- **通話の画面は、開いているダイアログの上の物だと、UI SDK に知らせる**（`ui/over-layers.ts` の `useOverLayers`。2026-12-13）。ダイアログ（「音を鳴らす」など）を開いたまま呼び出されると、通話の画面は、その上に出る。知らせないと、「出る」を押した時に、UI SDK が「ダイアログの外を押した」と見て、ダイアログを閉じ、押した事を捨てる（1 度目の「出る」が効かない）。e2e の「ダイアログを開いている時に呼び出されても、「出る」は、1 度で効く」が確かめる。
- **通話の画面のガラスは、どれも、色の付いたガラス（`tinted`）にする。透明なガラス（`clear`）は、置かない。** 透明なガラスは、ライブラリが、ページを自分で描いた絵を、後ろとして曲げて見せる。その絵は、いちばん上の層（通話の `<dialog>`）を知らず、WebRTC の `<video>` も映さないので、通話の画面では、下に隠れているページの物（スマホの、下のタブの帯の絵など）が、ガラスの中に、うっすら写る（2026-12-13 に、写真で確かめた）。色の付いたガラスは、後ろの絵を取らない（描く手間も少ない。作りものの描画＝写真を撮る道具では、後ろの絵を読む所が、いちばん遅い）。マイクと映像の丸いガラスは `band`（帯の上の、うすい色）か `lamp`、札（`Chip`）は、帯の色か、灯りの色。`Button` の `secondary`（終わった知らせの「閉じる」など）は、通話の `<dialog>` が渡す `OnPane`（`ui/on-pane.ts`。`ui/Dialog` と同じ）で、すっかり覆ったガラスになる。
- 映像: 相手が 1 人（`talking` で 1 人・`listening`）なら、**映像は画面いっぱい**（`RemoteTile` の `bleed`。FaceTime の形）。上の段と下の帯は、映像の上に浮かぶ（上と下に、うすい影を敷いて、字を読めるようにする）。こちら（`SelfTile` の `floating`）は、右下の、角の丸い小さな窓。相手が 2 人からは、角の丸い窓（`rounded-card`）を並べる。相手の様子（`Party`）は、1 つの丸い面の中の、細い線で区切った行。
  - `bleed` の作り: 窓（`<figure>`）そのものは、中身の所（`Scene`）にあり、言葉（「マイクは入っていません」・声の印・「カメラは入っていません」）は、そこに置く。映像（`<video>`）だけが、舞台の箱（`relative isolate`）に合わせて、画面の端まで広がり、中身の後ろに敷かれる（`absolute inset-0 -z-10`）。この時の `Scene` は、寄ってくる動きを付けない（`still`。動いている間は、映像が `Scene` の中に収まってしまう）。
- 下の帯（`Dock`）: 画面の下に浮かぶ、暗い丸い帯（`rounded-pane`。舞台の色の、平らな面に、細い縁）。**帯そのものは、ガラスにしない**: ライブラリは、ガラスの中のガラスを、正しく描けない（`GlassCard` の中に `GlassButton` を置くと、中の押す所の形が、欠けたまま残る。2026-12-13 に、写真で確かめた）。ガラスは、中の押す所。出てくる時に、帯を動かさない（ガラスは、動いている入れ物の中で、形を取りそこねる）。中に、左から、マイクと映像の丸いガラス（`CallKey` の `md`。3.5rem。壁のタブレットでは 4rem。下に言葉。入っている時は、帯の上のうすい色のガラス＝`band`。止めてある時は、灯りの色のガラスに、斜めの線の入った印）、右に、赤い「切る」（絵と言葉の丸薬。`Button` の `hangup`・`xl`＝高さ 5.5rem。クライアントの広い画面では 3.5rem）。
- **映像の上のガラスは、後ろを描き直し続ける `live` にしない。** ライブラリのガラスは、WebRTC の `<video>` を映さない（[カメラの映像](cameras.md) の「首振り」に、測った数字）。映像の上の札（`Chip`。「こちら」「マイク 入」）は、丸いガラスの札（`GlassCard` の `tinted`。帯の色に白い字。「こちら」は灯りの色）。
- **ガラスの押す所は、動く入れ物の中に置かない**（出てくる時の `animate-*`・`call-scene`・前の「下の段が上がる」動き）。ライブラリのガラスは、動いている入れ物の中で、形を取りそこねる事がある（写真で、「出る」の丸が、欠けて写った）。「出る」「出ない」の並びと、下の帯は、動かさずに出す。
- 舞台の字の色は、`<dialog>` に、class（`text-on-band`）でも付けてある。`call.css` の `.call-stage` の色は `@layer components` の中にあり、Liquid Glass の部品が、自分の `<style>` で `components` の層を、`index.css` より先に作るので、層の順が入れ替わり、Tailwind の土台（`base`）の `dialog { color: inherit }` に負ける（2026-12-13 に確かめた。`.call-flash` の縁を、`border` でなく `outline` で描いているのも、同じ訳）。
- 通話の音量を変える所は、通話の画面には無い（タブレットは、端末ごとの設定を、アプリが合わせる。`kiosk/call-volume.ts`。スマホのブラウザは、画面から通話の音量を変えられない）。
- 終わった知らせ・呼び出せなかった: 丸い面（`rounded-card`。幅 36rem まで）に、小さめの丸い印。面の下の端に、減っていく線（`DrainLine`）。
- 「呼び出しに、自動で出ました」（`AutoAnswered`）: 灯りの色の、角の丸い帯。出た時に、光の輪が 3 回だけ広がる（くり返さない）。
- くり返す動きは、声の棒だけ。

### 「放送・まとめて呼ぶ」（`StartCallDialog.tsx`）

props は `rooms`・`devices`・`selfDeviceId?`（この画面のタブレット自身）・`calling`（`useStartCall()` の返り値）・`onClose`。

1. 「すること」を選ぶ: 「放送する」（初めに選んである）か「通話する」。
2. 「どの部屋へ」を選ぶ: 「家じゅう」か、部屋を 1 つずつ。
   - 「家じゅう」を選ぶと、宛先は `{ type: "all" }`。部屋を選ぶと `{ type: "rooms", roomIds }`。
   - どちらかを選ぶと、もう片方は外れる。
3. 「放送を始める」／「呼び出す」を押すと `calling.start("dialog", { kind, target })`。始まったら閉じる。断られたら、理由を出して、開いたまま。

選べるのは、いま呼べる部屋（`callReachOf` が `ok`）だけ。選べない部屋は、形は同じまま薄くなり、訳を言う:

| `CallReach` | いつ | 言葉 |
| --- | --- | --- |
| `ok` | 自分のほかに、つながっている端末がある | （選べる） |
| `empty` | 端末が無い | 「端末がありません」 |
| `self` | あるのは、この端末だけ | 「この端末のある部屋です」 |
| `offline` | つながっている端末が無い | 「いまは、つながりません」 |
| `unknown` | サーバーとつながっていないので、分からない | 「いまは分かりません」 |

- 呼べる部屋が 1 つも無い時は、「家じゅう」の代わりに「いま、呼び出せる部屋がありません。」を出し、始めるボタンは押せない。
- 何も選ばずに押すと、「部屋を 1 つ以上、選んでください。」
- 選んだ後で、つながらなくなった部屋は、送らない（`chosen` は、いつも、いま呼べる部屋で絞る）。
- `callReachOf` は、つながっているかだけを見る。**通話中かどうかは、見ない**（通話中の相手を外すのは、api）。
- ほかの通話の途中・かけている途中（`calling.busy`）は、始めるボタンを押せない。
- 広い画面では、ふつうのダイアログより幅を取る（`call.css` の `dialog:has(.call-picker)`。40rem から 48rem、64rem から 56rem）。

### 続いている通話を、言葉にする（`ongoing.ts`）

`GET /api/calls/ongoing` の通話（`Call`）を、「いまの様子」（[キオスク](kiosk.md)）・レールの部屋の 1 行・人とタブレットの行（[両方が使う面](screens.md)）に出す言葉に直す。

- `ACTIVITY_WORDS`: `talking` →「通話中」、`calling` →「呼び出し中」、`broadcast` →「放送中」。**同じ様子に、2 つ目の言い方を作らない**ための、1 つの置き場。
- `describeOngoing(call)` → `{ who, activity }`:
  - 始まっている通話 … 入っている全員を「キッチン と リビング と 田中 さん」。`activity` は `talking`。
  - 呼び出し中・放送 … 「キッチン から リビング・寝室 へ」。`activity` は `calling` か `broadcast`。
    相手は、`ringing` か `joined` の受ける側。誰も残っていなければ（終わる直前）、呼んだ相手の全部。
- `joinableBy(call, me)` → `yes`（入れる: 通話で、`active`）・`inside`（自分が、もう入っている）・`no`（放送・まだ誰も出ていない・自分が呼ばれている最中・終わった）。
- `activitiesOf(calls)` → 端末・人の id から `Activity` を引く表。`joined` で通話が `active` なら `talking`、放送なら `broadcast`、ほかは `calling`。
- 名前は `nameOf`（`state.ts`）: 端末は部屋の名前、人は「〇〇 さん」。

## 決まりと、その訳

- **決まりは `state.ts`、手を動かすのは `controller.ts`。** `state.ts` に、api・タイマー・React を持ち込まない。
  持ち込むと、合図の順番の試験（いちばん壊れやすい所）が、書けなくなる。
- **`closed` を「接続が切れた」と扱わない。** 上の「部屋が閉じた」の通り。ふつうに終わった通話が、故障に見える。
- **鳴っただけの通話を、自分の通話と扱わない**（`entered`）。同じ人の、ほかの画面の通話を、切ってしまう。
- **合図は、古いかもしれない。** 持っている写しと置き換える前に、`latestOf` で比べる。参加者の状態を、後戻りさせる変更を api に入れると、この比べ方が壊れる。
- **自分で終わらせた通話の合図は、もう見ない**（`closed`）。見ると、切った後に、終わった知らせが出たり、もう一度鳴ったりする。
- **黙って入れない。** ひとりでに出た時・誰かが途中から入った時は、音と、消えない知らせで言う。
- **通話は、Esc で閉じない。** 切る・出ないを、はっきり押してもらう。
- **LiveKit の型を、`media.ts` の外へ出さない。** 画面は `MediaSnapshot` と `Attachable`（`attach`・`detach`）だけを見る。
  だから、見た目を確かめる道具は、`preview-media.ts` に差し替えられる。
- **色の役目**（[部品](ui.md)）: 緑は「出る」だけ、赤は「切る・出ない」だけ。マイクと映像を止めたキーは、灯りの色。
- **くり返す動きは、1 画面に 3 種類まで**（`call.css` の頭の通り）。いま、くり返すのは、声の棒だけ。動かすのは transform と opacity だけ。
  動きを減らす設定の端末では、残り時間と、終わった知らせの、減っていく線を動かさない（数字で分かる。`DrainLine` の `motion-reduce:hidden`）。
- 踏みやすい穴:
  - `preview-media.ts` は、`import.meta.env.DEV` の時だけ、`media.url` が `preview:` で始まる通話に使う。本番のビルドには入らない。
  - `CALL_REACH_REASON`（`reach.ts`）は、いま、どこからも使っていない（ダイアログは、自分の `WHY_NOT` を使う）。
  - `start`・`join` は、通話の途中だと、api を呼ばずに `already_in_call` を投げる。画面は `useStartCall().busy` で、先に押せなくする。
  - 押した音は、通話の間は鳴らさない（マイクが拾う。`KioskApp` の `useTapSound`。クライアントは、初めから鳴らさない）。

## 試験

| 試験 | 確かめる事 |
| --- | --- |
| `apps/web/src/calls/state.test.ts`（33 件） | 自分を見つける・入り直した時の行・出す画面・新旧の比べ方・合図が届いた時・取り戻す時・終わった知らせの言葉 |
| `apps/web/src/calls/controller.test.ts`（32 件） | かける〜終わるの流れ・返事より先に届く合図・2 つのタブ・自動応答・放送・「出る」の失敗・`closed` と `lost`（合図が後から来る・来ない・サーバーが「続いている」と言う）・開いた時の取り戻しと `orphan`・人への呼び出し・途中から入る・期限の確かめ・ページを閉じる・送り主がいなくなる |
| `apps/web/src/calls/ongoing.test.ts`（3 件） | 1 行の言い方・途中から入れるか・端末と人ごとの「していること」 |
| `apps/web/e2e/calls.spec.ts`・`people.spec.ts`・`ongoing.spec.ts` | 本物の api と LiveKit で、映像が届く所まで（[画面を通した試験](e2e.md)） |
| `apps/web/e2e/tablet-app.spec.ts` | 通話の音量が、端末の設定になる事 |

`controller.test.ts` は、`CallDeps` を全部、作り物にする（api・`MediaSession`・音・タブ・タイマー・時計）。ブラウザも LiveKit も要らない。

```bash
bun run --filter '@comu/web' test        # web の src/**/*.test.ts
```

画面の見た目は、`apps/web/e2e/design-preview/shoot.ts` の `call-*` の場面で撮る（[画面を通した試験](e2e.md) の「写真と検査の道具」）。
形は両方の側で同じで、並べ方と大きさを、2 つの側の場面で見る。クライアント（人＝`member`）の場面: `call-incoming-to-user`・`call-talking-user`・`call-outgoing`・`call-outgoing-group`・`call-talking`・`call-talking-group`・`call-broadcasting`・`call-ended-talked`・`dialog-start-call`。キオスク（タブレット＝`tablet`）の場面: `call-incoming`・`call-talking-tablet`・`call-listening`・`call-auto-answered`・`call-ended`・`dialog-start-call-tablet` など。

## つながり

- [api の calls](../api/modules/calls.md) … 通話を作る・終える・LiveKit の部屋とトークン
- [shared](../packages/shared.md) … `Call`・`CallParticipant`・`CallMedia`・`StartCallRequest`（`packages/shared/src/calls.ts`）
- [合図の受け取り](realtime.md) … `hello`・`call` が届く道
- [両方が使う面](screens.md) … 通話を始める所（部屋の面・人・いまの様子・不在着信）
- [キオスク](kiosk.md)（通話の音量・通話の間は暗くしない・読み込み直さない）・[クライアント](client.md) … `StartCallDialog` を開く所
- [部品](ui.md) … `Button`（`answer`・`hangup`）・`Plate.tsx` の `RoomName`・`DrainLine`・`Dialog`・`ChoiceRow`
- [管理の操作](manage.md) … 音を入れる・自動応答・通話の音量
- [地震の知らせ](alerts.md)・[サウンドパネル](sound-panel.md) … `sounds.ts` を使う
- [タブレットのアプリ](../tablet/README.md) … `CallAudio`
- [開発計画](../plan.md#5-通話) … 通話の決まりと、その訳

## まだの事

- 通話の途中で画面を読み込み直すと、その画面は通話に戻れない（入り直すためのトークンをもらう口が無い）。
  読み込み直した後の `restore` が、持ち主のいない通話として切る。[開発計画](../plan.md#分かっていてまだ直していないこと)。
- ブラウザは、人が 1 度も触っていないページでは、音を鳴らさない（呼び出しの画面は出る）。
- スマホのブラウザは、画面から通話の音量を変えられない（`setCallVolume` は、タブレットのアプリの中だけ）。
- 通話の画面の部品（`CallLayer.tsx`・`call-parts.tsx`）には、見た目の class が、まだ多く書いてある。
  決まり（見た目は `ui/` に、画面は並べるだけ）から見ると、借り。触る時は、増やさず、減らす（[エージェントの道具](../operations/agents.md)）。
  通話の部品を `ui/` へ移す時に、まとめて減らす。
- 2026-12-13 の形（Liquid Glass・iOS の形）は、写真（`shoot.ts`）で確かめた。e2e（`calls.spec.ts`）は、この形では、まだ回していない。本物のスマホとタブレットでも、まだ見ていない（画面いっぱいの映像の上の、ガラスの帯の見え方と速さは、実機で確かめる）。
- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。→ [開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)）。
  通話は、どちらの側の物でもない: `CallProvider` と `CallLayer` は 1 つで、キオスクにも、クライアントにも、同じ物を出している。2026-12-02 に、キオスクの見た目を /ui と同じにした時、通話の画面の形も、両方の側で 1 つにした（上の「形」）。側で違うのは、`StartCallDialog` の `selfDeviceId`（キオスクだけが渡す）だけ。
