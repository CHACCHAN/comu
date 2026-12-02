# カメラの映像（`apps/web/src/cameras/`）

> 部屋に置いたカメラの映像を、Home Assistant（HA）から WebRTC で受けて、`<video>` に映す所。首振りの矢印のボタンも、ここにある。

## 役目

受け持つ事:

- カメラ 1 台の映像を、開いている間だけ受けて映す（`CameraView`）。受けるのは映像だけ。音は受けない。
- つなぐまで・映っている・止まった・映せない、の様子を、言葉で出す。止まった時の「もう一度」。
- 首振りの、4 つの向きのボタン（`PanTiltPad`）。

受け持たない事:

- カメラの面の全体（見出し・戻る所・「元の向き」・「<部屋> を呼ぶ」・首振りの失敗の知らせ） → キオスクは `apps/web/src/kiosk/room/CameraScreen.tsx`（[キオスク](kiosk.md)。働きの説明は [両方が使う面](screens.md) の「カメラの面」）、クライアントは `apps/web/src/client/ClientCamera.tsx`（[クライアント](client.md)）。働き（首振り・「元の向き」・その部屋を呼ぶ）は、両方とも `screens/room/use-camera-face.ts` の `useCameraFace`。
- カメラの一覧を取る・首振りを頼む・映像のつなぎを開く、の api の呼び出し → `apps/web/src/queries.ts`（`useCameras`・`usePanTiltCamera`・`openCameraWebRtc`）。
- カメラを部屋に置く・変える・削除する → [管理の操作](manage.md)。
- HA との取り次ぎ → api の [cameras](../api/modules/cameras.md) と [homeassistant](../api/modules/homeassistant.md)。**画面は、HA に触らない。HA のトークンも持たない。**

## 中身

| ファイル | すること |
| --- | --- |
| `webrtc.ts` | 映し始める・止める（`playCamera`）。offer を作り、答えの流れ（NDJSON）を読んで、`RTCPeerConnection` につなぐ。React には頼らない |
| `CameraView.tsx` | 映像の窓。`playCamera` を、開いている間だけ動かし、様子（`CameraPlayState`）を言葉と絵で出す |
| `PanTiltPad.tsx` | 首振りの、4 つの向きのボタン（上・左・右・下）。押した向きを、置く側の `moving`（`usePanTiltCamera` の返り値）に渡す |
| `CameraStage.tsx` | カメラの面の、映像の窓と首振りのボタンをまとめた物（`CameraView` と `PanTiltPad`）。押した向きへ、映像を少し寄せる。`look` で、ボタンの形を選ぶ（`"chunky"`＝ぷっくりした丸いボタン。キオスク。`"flat"`＝小さな四角の矢印。クライアント。映像の窓は、角も縁も付けない）。どちらも、広い窓では、映像の辺に置く。キオスクのカメラの面（`kiosk/room/CameraScreen.tsx`）と、クライアントのカメラの面（`client/ClientCamera.tsx`）が、同じ物を置く |

このディレクトリに、試験のファイル（`*.test.ts`）は無い。確かめているのは e2e（下の「試験」）。

## 外との約束

### 出している物

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `CameraStage` | `{ camera: Camera; moving: ReturnType<typeof usePanTiltCamera>; look?: "chunky" \| "flat" }` | `kiosk/room/CameraScreen.tsx`・`client/ClientCamera.tsx` |
| `CameraView` | `{ camera: Camera; edgeControls?: boolean; className?: string }` | `CameraStage.tsx` |
| `PanTiltPad` | `{ camera: Camera; moving: ReturnType<typeof usePanTiltCamera>; onMove?: (direction) => void; look?: "chunky" \| "flat"; className?: string }` | 同上 |
| `PAN_TILT_STEP` | 向き → `{ x, y }`（`up` は `y: -1`、`left` は `x: -1`） | 同上（映像を、押した向きへ少し寄せるのに使う） |
| `playCamera({ open, video, onState })` → 止める関数 | `webrtc.ts` | `CameraView.tsx` |
| `canPlayCameras()` | `RTCPeerConnection` があるか | `webrtc.ts` の中 |
| `CameraPlayState` | `connecting`・`playing`・`ended`・`unsupported`・`failed`（`error` 付き） | `CameraView.tsx` |

- `edgeControls`: 広い窓で、映像の辺に、矢印が重なる時（首振りできるカメラ）。映っていない時の言葉を、矢印の内側に収める。
- `PanTiltPad` の置き場所は、部品が決める（広い窓は映像の辺、狭い窓は映像の下）。置く側の入れ物に、`relative` と `@container` が要る（`CameraStage` が持つ）。
  動かす働き（`moving`）を置く側が持つのは、うまくいかなかった知らせを、置く側が出すため。

### 使う api

| 道 | 使う所 | 中身 |
| --- | --- | --- |
| `POST /api/cameras/:id/webrtc` | `openCameraWebRtc(id, offer, signal)`（`queries.ts`） | 本文 `{ offer }`（SDP。64 KiB まで）。返事は、行ごとの流れ（`application/x-ndjson`） |
| `POST /api/cameras/:id/pan-tilt` | `usePanTiltCamera()`（`queries.ts`） | 本文 `{ direction }`。`up`・`down`・`left`・`right`（`PanTiltPad`）と、`home`（カメラの面の「元の向き」。`useCameraFace` の `goHome`） |

答えの流れの 1 行は、`packages/shared/src/cameras.ts` の `cameraSignalSchema`:

```
{ "type": "answer", "answer": "<SDP>" }
{ "type": "candidate", "candidate": { "candidate": "…", "sdpMid": …, "sdpMLineIndex": …, "usernameFragment": … } }
{ "type": "error", "code": "<訳>", "message": "…" }
```

- 読むのは `CameraSignalReader`（`packages/shared`）。ちぎれて届いた行は、次が届くまで持っておく。
- 読めない行・知らない `type` の行・空の行は、飛ばす。空の行は、api が 25 秒ごとに送る、流れを保つための物。
- 画面が流れを閉じる（`AbortSignal` を `abort` する）と、api が HA の側のつなぎも閉じる。

`Camera`（一覧の 1 台）で、ここが見るのは `id`・`name`・`available`（いま映せるか）・`panTilt`（首振りできるか）・`panTiltHome`（元の向きへ戻せるか）。

## 動き

### 映すまで（`playCamera`）

```mermaid
sequenceDiagram
  participant V as CameraView
  participant W as webrtc.ts
  participant A as api
  participant H as Home Assistant（go2rtc）
  V->>W: playCamera（video・open・onState）
  W->>W: RTCPeerConnection（iceServers は空）<br>映像だけ・受けるだけの transceiver
  W->>W: offer を作る → 候補を集め終わるのを待つ（2 秒まで）
  W->>A: POST /api/cameras/:id/webrtc { offer }
  A->>H: camera/webrtc/offer
  H-->>A: answer・候補
  A-->>W: 行ごとの流れ（answer・candidate…）
  W->>W: setRemoteDescription → 候補を足す
  H-->>W: 映像（HA から、この画面へ直に）
  W-->>V: onState（playing）
```

1. `RTCPeerConnection` が無ければ、`unsupported`。
2. `new RTCPeerConnection({ iceServers: [] })`。**STUN・TURN は使わない**（家の LAN の中だけでつなぐ）。
3. `addTransceiver("video", { direction: "recvonly" })`。映像だけ・受けるだけ。
4. offer を作って `setLocalDescription`。**自分の ICE の候補を集め終わるのを待つ**（`iceGatheringState` が `complete` になるまで。
   長くても `GATHER_MS` = 2,000 ms）。集めた候補は、offer の SDP の中に入る。
5. その SDP を `open(offer, signal)` で送る。**後から候補は送らない**（送る口が無い）。だから、送る前に集め終える。
6. 返ってきた流れを、行ごとに読む:
   - `answer` → `setRemoteDescription`。先に届いていた候補を足す。ここから `CONNECT_MS` = 20,000 ms のうちに映り始めなければ、`camera_unreachable` で終える。
   - `candidate` → `addIceCandidate`。answer より先に来た分は、取っておいて、answer の後で足す。
     `sdpMid` も `sdpMLineIndex` も無い候補は、初めの映像の物とみなす（`sdpMid: "0"`。HA の画面と同じ）。読めない候補は、飛ばす。
   - `error` → その `code` で終える（`webrtc_offer_failed` は `camera_stream_failed` に読み替える）。
7. `track` が届いたら、`video.srcObject` に入れて `play()`。
8. `<video>` の `playing` か `resize` で、`videoWidth` が 0 より大きくなったら、`playing` を知らせる（絵が本当に出てから）。

### 様子（`CameraPlayState`）と、窓に出す言葉

| 様子 | いつ | 窓に出す物 |
| --- | --- | --- |
| （カメラの `available` が false） | HA で、そのカメラが使えない | 点線の縁・「いまは映せません」「Home Assistant で、このカメラが使えません。」。**つながない** |
| `connecting` | つないでいる途中 | カメラの絵と「つないでいます」 |
| `playing` | 絵が出ている | 映像と、左上に、息をする灯りと「いま」 |
| `ended` | 映り始めた後で、止まった | 「映像が止まりました」と「もう一度」 |
| `unsupported` | この画面に WebRTC が無い | 「映せません」「この画面では、このカメラの映像を映せません。」（「もう一度」は無い） |
| `failed` | 映り始める前に、だめだった | 「映せませんでした」と、訳（`errorMessage`）と「もう一度」 |

終わり方は、`finish(code)` が決める: **映り始めた後なら `ended`、前なら `failed`**。1 度 `ended`・`failed` になったら、その回は、もう変わらない。

`failed` の訳（`apps/web/src/messages.ts`）:

| `code` | いつ |
| --- | --- |
| `camera_stream_failed` | offer を作れなかった・HA が映像を出せなかった（`webrtc_offer_failed`）・api が、流れを途中で閉じた |
| `camera_unreachable` | `connectionState` が `failed` になった・answer の後 20 秒たっても映らない（HA の映像の口に、この端末から届かない） |
| `network` | api に届かなかった |
| `camera_busy` | 見ている画面が多すぎる（api の上限） |
| `camera_not_found`・`home_assistant_unavailable` など | api か HA が断った（流れを開く前の返事か、流れの `error` の行） |

### いつ映し、いつ止めるか（`CameraView`）

`playCamera` を呼ぶのは、次の全部がそろっている間だけ。どれかが変わると、止めて、そろえば、初めからつなぎ直す。

- `<video>` がある。
- 画面が見えている（`document.visibilityState` が `hidden` でない）。スマホで、ほかのアプリにした時は、止める。戻ったら、また映す。
- `camera.available` が true。HA でカメラが使えるようになったら（`cameras.changed` → 一覧の取り直し → `available` が変わる）、自分で映し始める。
- カメラの id が同じ。
- 「もう一度」を押すと、数（`attempt`）が進み、つなぎ直す。

止める時（返した関数）: 待つタイマーを消し、`AbortController` を `abort`（api が、HA の側を閉じる）、`RTCPeerConnection` を閉じ、
`<video>` の `srcObject` を空にする。止めた後は、様子を知らせない。

`<video>` は `muted`・`playsInline`・`autoPlay`・`disablePictureInPicture`。映っていない間は、透明にして、同じ所に言葉を重ねる。

### 首振り（`PanTiltPad`）

- 4 つの向きのボタン。読み上げの名前は「上へ向ける」「左へ向ける」「右へ向ける」「下へ向ける」。全体の名前は「カメラの向き」。
- **置き方**（2026-12-02 に作り直した。利用者が、前の形＝映像の右下に重ねた、丸い暗い台を「ダサすぎない?」と言い、キオスクも作り直すかに「はい」と答えた。形は、作った側が決めた）: 広い窓（入れ物が 42rem から。コンテナクエリ `@2xl`）では、映像の 4 つの辺のまん中に、1 つずつ重ねる（向けたい側の辺を押す。映像を、台で隠さない）。狭い窓では、映像を隠さないように、映像の下に並べる。同じ 4 つのボタンを、CSS だけで置き換えている。
- 押すと、`onMove(direction)`（置く側が、映像を同じ向きへ少し寄せる）→ `moving.mutate({ cameraId, direction })`。1 回で、その向きへ 1 歩。
- **動かしている間は、どの向きも押せない**（`moving.isPending`）。押した向きだけは、暗くしない（動いていることを、矢印が見せる）。
- 映せない間（`camera.available` が false）は、押せない。
- 押した矢印は、その向きへ少し寄って戻る（`animate-nudge`。0.45rem）。
- **形は 2 つ**（名前と働きは同じ）。`look="chunky"`（既定。キオスク）は、ぷっくりした丸いボタン: 広い窓は 4.75rem、狭い窓は、映像の下の十字（3×3 のます目。3.5rem。真ん中に、押せないカメラの印）。`look="flat"`（クライアント）は、小さな四角の矢印（3.5rem。`bg-band/70`）: 狭い窓は、映像のすぐ下の、細い線で区切った 1 列（左・上・下・右。順は `order-*`）。
- 丸い台（`bg-band/75` の円）は、無くした。
- `PanTiltPad` を出すかどうか（`camera.panTilt`）と、「元の向き」（`camera.panTiltHome`。`direction: "home"`）は、置く側が決める（`PanTiltPad` は `CameraStage.tsx`、「元の向き」は、カメラの面＝`CameraScreen.tsx` と `client/ClientCamera.tsx`）。

## 決まりと、その訳

- **映すのは、開いている間だけ。** 映像は HA から端末へ直に流れ、api にも HA にも、見ている画面の数だけつなぎができる。閉じたら、必ず止める。
- **候補を集め終えてから、offer を送る。** 後から候補を送る口を、作っていない（取り次ぎが、行って返るだけで済む）。
- **STUN・TURN は使わない。** 家の LAN の中だけで動かす決まり（外のサーバーに頼らない）。その代わり、HA の WebRTC の口に、端末から届くことが要る。
- **音は受けない。** カメラの面は「音は聞こえません」と出す。受けるのは `video` の transceiver だけ。
- **仕組みの名前を出さない。** 窓に出すのは、`messages.ts` の言葉。エンティティの id や、英語のエラーは出さない。
- **「いま」の灯り（`animate-breathe`）は、その面でいちばん大事な様子**（[部品](ui.md) の動きの決まり）。
- 踏みやすい穴:
  - 流れの `fetch` は、返事の頭が来た所で `open` が返る。その後の失敗は、例外ではなく、`error` の行か、流れの終わりで来る。
  - `playing` は、`track` が来た時ではなく、`videoWidth` が分かった時。絵にできない形（H.265 など）で送られると、`track` は来ても、映らない
    （20 秒で `camera_unreachable` になる）。
  - WebRTC で受けた映像は、写真（Playwright）を 1 度撮るまで、黒く写る（`e2e/design-preview/shoot.ts` は、捨てる 1 枚を先に撮る）。
  - 開発コンテナの中の Chromium は、`--disable-features=WebRtcHideLocalIpsWithMdns` が無いと、つながらない（[画面を通した試験](e2e.md)）。

## 試験

| 試験 | 確かめる事 |
| --- | --- |
| `apps/web/e2e/cameras.spec.ts` | カメラを部屋に置くと、部屋の面に出て、「映す」で映像が出る・ほかの人とタブレットでも映せる・HA でカメラが使えない間は、そう言う・WebRTC で映せないカメラは、映せないと言う・首振りと「元の向き」 |
| `apps/web/e2e/shots.spec.ts`（「カメラの画面の写真を撮る」） | 本物の api で、カメラの面の写真 |
| `apps/web/e2e/design-preview/shoot.ts` の `camera-*` の場面 | 見た目（つないでいる・映っている・動かしている・映せない）。映像は、`camera-feed.ts` が、ページの中で作り物を送る |

e2e の HA は作り物（[fake-home-assistant](../packages/fake-home-assistant.md)）。映像は、試験が開く「作り物のカメラ」のページ（`openCameraPeer`）が、
WebRTC で、見ている画面へ直に送る。くわしくは [画面を通した試験](e2e.md)。

## つながり

- [api の cameras](../api/modules/cameras.md) … 取り次ぎ・上限・首振り
- [api の homeassistant](../api/modules/homeassistant.md) … HA とのつながり
- [shared](../packages/shared.md) … `Camera`・`cameraSignalSchema`・`CameraSignalReader`・`CameraPanTiltDirection`
- [両方が使う面](screens.md) … キオスクのカメラの面（`CameraScreen.tsx`）・カメラの面の働き（`use-camera-face.ts`）・カメラのカード
- [クライアント](client.md) … クライアントのカメラの面（`ClientCamera.tsx`）・カメラの行（`rows.tsx` の `CameraRow`）
- [管理の操作](manage.md) … カメラを部屋に置く
- [合図の受け取り](realtime.md) … `cameras` の合図で、一覧を取り直す
- [開発環境](../operations/devcontainer.md) … 開発の HA・go2rtc・作り物の ONVIF カメラ

## まだの事

- 音は受けない。ズーム・プリセット・録画・動きの知らせは無い。
- HA が WebRTC で出せないカメラ（HLS だけの物）は、映らない（そのことを言う）。
- HA の go2rtc が、端末の画面で絵にできない形（H.265 など）で送るカメラは、映らないことがある。
- このディレクトリだけの試験（`*.test.ts`）は無い。`webrtc.ts` の流れは、e2e でだけ確かめている。
- どれも [開発計画](../plan.md#分かっていてまだ直していないこと) に書いてある。
- **Home Assistant を、家の外・家の中の物の窓口にする**（2026-12-01 に、利用者が決めた。まだ作っていない）。
  カメラは、もう HA を基点にしているので、ここの形は、その先取りになっている。[開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)。
- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。作る順は 4 つ）。
  1 つ目は済んだ（2026-12-01）: 側だけのファイルを、`apps/web/src/entry/`・`kiosk/`・`client/` へ移した。両方が使う面は、まだ `screens/` にある。見た目と動きは、変えていない。
  道も分けた（2026-12-01）: キオスクは `/kiosk`、クライアントは `/ui`、`/` は振り分けるだけ。タブレットの登録は `kiosk/`、ログインの画面は `client/` へ移し、`entry/` に残るのは `Status.tsx`（確かめている間・届かない時）だけ。
  まだの事: 2 つ目（それぞれの側から、相手の側のための枝分かれを消す）・3 つ目（側ごとに、その大きさに合わせて作り直す。キオスクは壁のタブレットで、レールだけ。クライアントはスマホから）・4 つ目（クライアントに「設定」を足す）。
  カメラの映像（`CameraView`・`PanTiltPad`）は、どちらの側の物でもない。映像の窓と首振りのボタン（`CameraStage.tsx`）も、両方の側が同じ物を置く（ボタンの形だけ、`look` で違う）。カメラの面は、側ごとに分けた（2026-12-01。キオスクは `kiosk/room/CameraScreen.tsx`、クライアントは `client/ClientCamera.tsx`。働きは、同じ `useCameraFace`）。→ [開発計画](../plan.md) の 9 章
