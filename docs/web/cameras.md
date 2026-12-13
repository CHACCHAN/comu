# カメラの映像（`apps/web/src/cameras/`）

> 部屋に置いたカメラの映像を、Home Assistant（HA）から WebRTC で受けて、`<video>` に映す所。首振りの矢印のボタンも、ここにある。

## 役目

受け持つ事:

- カメラ 1 台の映像を、開いている間だけ受けて映す（`CameraView`）。カメラに音があれば、音も受ける（鳴らすのは、置く側が `sound` を渡した間だけ）。
- つなぐまで・映っている・止まった・映せない、の様子を、言葉で出す。止まった時の「もう一度」。
- 首振りの、4 つの向きのボタン（`PanTiltPad`）。

受け持たない事:

- カメラの面の全体（見出し・戻る所・「元の向き」・「<部屋> を呼ぶ」・首振りの失敗の知らせ） → `apps/web/src/screens/room/CameraFace.tsx`（[両方が使う面](screens.md) の「カメラの面」。キオスクもクライアントも、同じ面を置く）。働き（首振り・「元の向き」・その部屋を呼ぶ）は `screens/room/use-camera-face.ts` の `useCameraFace`。
- カメラの一覧を取る・首振りを頼む・映像のつなぎを開く、の api の呼び出し → `apps/web/src/queries.ts`（`useCameras`・`usePanTiltCamera`・`openCameraWebRtc`）。
- カメラを部屋に置く・変える・削除する → [管理の操作](manage.md)。
- HA との取り次ぎ → api の [cameras](../api/modules/cameras.md) と [homeassistant](../api/modules/homeassistant.md)。**画面は、HA に触らない。HA のトークンも持たない。**

## 中身

| ファイル | すること |
| --- | --- |
| `webrtc.ts` | 映し始める・止める（`playCamera`）。offer を作り、答えの流れ（NDJSON）を読んで、`RTCPeerConnection` につなぐ。React には頼らない |
| `CameraView.tsx` | 映像の窓。`playCamera` を、開いている間だけ動かし、様子（`CameraPlayState`）を言葉と絵で出す |
| `PanTiltPad.tsx` | 首振りの、4 つの向きのボタン（上・左・右・下）。押した向きを、置く側の `moving`（`usePanTiltCamera` の返り値）に渡す |
| `CameraStage.tsx` | カメラの面の、映像の窓と首振りのボタンをまとめた物（`CameraView` と `PanTiltPad`）。押した向きへ、映像を少し寄せる。音（`sound`・`onAudio`）は、`CameraView` へそのまま渡す。映像の窓そのものには、角も縁も付けず（`CameraView` の `framed={false}`）、入れ物が、上の角だけを丸く切る（`rounded-t-card`。置く側の枠＝`ui/WebPage.tsx` の `PageStage` の、丸い面の上の端に、ぴったり入る）。カメラの面（`screens/room/CameraFace.tsx`）が置く |

このディレクトリに、試験のファイル（`*.test.ts`）は無い。確かめているのは e2e（下の「試験」）。

## 外との約束

### 出している物

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `CameraStage` | `{ camera: Camera; moving: ReturnType<typeof usePanTiltCamera> }` | `screens/room/CameraFace.tsx` |
| `CameraView` | `{ camera: Camera; edgeControls?: boolean; framed?: boolean; className?: string }`。`framed`（初めは true）は、窓に、丸い角（`rounded-card`）と、映せない時の点線の縁を付ける。置く側が、丸い枠の中に、ぴったり入れる時は false | `CameraStage.tsx` |
| `PanTiltPad` | `{ camera: Camera; moving: ReturnType<typeof usePanTiltCamera>; onMove?: (direction) => void; className?: string }` | 同上 |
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
  V->>W: playCamera（video・open・onState・onAudio）
  W->>W: RTCPeerConnection（iceServers は空）<br>映像と音の、受けるだけの transceiver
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
3. `addTransceiver("video", { direction: "recvonly" })` と `addTransceiver("audio", { direction: "recvonly" })`。受けるだけ。
   カメラに音が無ければ、HA（go2rtc）は、音の枠を `inactive` で答え、音の `track` は来ない（開発の作り物の ONVIF カメラが、その形。2026-12-03 に確かめた）。
4. offer を作って `setLocalDescription`。**自分の ICE の候補を集め終わるのを待つ**（`iceGatheringState` が `complete` になるまで。
   長くても `GATHER_MS` = 2,000 ms）。集めた候補は、offer の SDP の中に入る。
5. その SDP を `open(offer, signal)` で送る。**後から候補は送らない**（送る口が無い）。だから、送る前に集め終える。
6. 返ってきた流れを、行ごとに読む:
   - `answer` → `setRemoteDescription`。先に届いていた候補を足す。ここから `CONNECT_MS` = 20,000 ms のうちに映り始めなければ、`camera_unreachable` で終える。
   - `candidate` → `addIceCandidate`。answer より先に来た分は、取っておいて、answer の後で足す。
     `sdpMid` も `sdpMLineIndex` も無い候補は、初めの映像の物とみなす（`sdpMid: "0"`。HA の画面と同じ）。読めない候補は、飛ばす。
   - `error` → その `code` で終える（`webrtc_offer_failed` は `camera_stream_failed` に読み替える）。
7. `track` が届いたら、それまでの物と 1 つの `MediaStream` にまとめて `video.srcObject` に入れ、`play()`（映像と音は別々に届く。後の物で、前の物を消さない）。
   音の `track` なら、`onAudio(true)` を知らせる。
8. `<video>` の `playing` か `resize` で、`videoWidth` が 0 より大きくなったら、`playing` を知らせる（絵が本当に出てから）。

### 様子（`CameraPlayState`）と、窓に出す言葉

| 様子 | いつ | 窓に出す物 |
| --- | --- | --- |
| （カメラの `available` が false） | HA で、そのカメラが使えない | 「いまは映せません」「Home Assistant で、このカメラが使えません。」。**つながない** |
| `connecting` | つないでいる途中 | カメラの絵と「つないでいます」 |
| `playing` | 絵が出ている | 映像だけ（印を重ねない。利用者が頼んだ。2026-12-03） |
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
- **置き方**（2026-12-02 に作り直した。利用者が、前の形＝映像の右下に、4 つをまとめて重ねた、丸い暗い台を「ダサすぎない?」と言い、キオスクも作り直すかに「はい」と答えた。形は、作った側が決めた）: 広い窓（入れ物が 42rem から。コンテナクエリ `@2xl`）では、映像の 4 つの辺のまん中に、1 つずつ重ねる（向けたい側の辺を押す。映像を、台で隠さない）。狭い窓では、映像を隠さないように、映像の下に並べる。同じ 4 つのボタンを、CSS だけで置き換えている。
- 押すと、`onMove(direction)`（置く側が、映像を同じ向きへ少し寄せる）→ `moving.mutate({ cameraId, direction })`。1 回で、その向きへ 1 歩。
- **動かしている間は、どの向きも押せない**（`moving.isPending`）。押した向きだけは、暗くしない（動いていることを、矢印が見せる）。
- 映せない間（`camera.available` が false）は、押せない。
- **形は 1 つ**（キオスクもクライアントも同じ。2026-12-13 に、Liquid Glass へ移した。手本は、iOS の「ホーム」のカメラ。丸いガラスにしたのは、作った側で、2026-12-14 に、利用者が「丸いガラス」と決めた）: 矢印は、1 つずつ、丸いガラスのボタン（`ui/IconButton.tsx`）。広い窓では、映像の 4 つの辺のまん中に浮かぶ。狭い窓では、映像のすぐ下の 1 列（左・上・下・右。順は `order-*`。間は 0.75rem）。
  - ガラスは、後ろの映像を映さず、映像の窓の地の色を映す: 明るい画面では、白いガラスに濃い矢印、暗い画面では、暗いガラスに白い矢印（字の色は、ライブラリが、ガラスの明るさに合わせて決める）。どちらも、映像の上で、丸い形が見える。
  - **後ろを描き直し続ける `live` は、付けない。** ライブラリのガラスは、WebRTC の `<video>`（`srcObject`）を映さない（後ろの映像は、曲がって見えない）。`live` にしても映らず、重くなるだけ: 1280×720 の動く映像の上で測ると（2026-12-13。SwiftShader）、`live` の無いガラスは、4 つ置いても 60fps のまま、`live` のガラスは、4 つで 25fps・10 で 14fps に落ちた。
  - 矢印の寄る動き（`animate-nudge`）は、やめた（押した手応えは、ガラスが、ふくらんで見せる）。映像の寄り（`onMove`）は、そのまま。
- 大きさは 3.5rem。壁のタブレット（キオスク）では 4rem（`IconButton` が、側の印で変える。部品は 1 つ）。
- `PanTiltPad` を出すかどうか（`camera.panTilt`）と、「元の向き」（`camera.panTiltHome`。`direction: "home"`）は、置く側が決める（`PanTiltPad` は `CameraStage.tsx`、「元の向き」は、カメラの面 `screens/room/CameraFace.tsx` の、映像の下の帯）。

## 決まりと、その訳

- **映すのは、開いている間だけ。** 映像は HA から端末へ直に流れ、api にも HA にも、見ている画面の数だけつなぎができる。閉じたら、必ず止める。
- **候補を集め終えてから、offer を送る。** 後から候補を送る口を、作っていない（取り次ぎが、行って返るだけで済む）。
- **STUN・TURN は使わない。** 家の LAN の中だけで動かす決まり（外のサーバーに頼らない）。その代わり、HA の WebRTC の口に、端末から届くことが要る。
- **音は、受けても、初めは鳴らさない。** `<video>` は `muted` で始め（音の無い自動の再生は、どのブラウザでも許される）、置く側の「音を出す」（`sound`）の間だけ、`muted` を外す（`muted` は React が付け直さないので、要素に直に入れる）。壁のタブレットが、いきなり鳴り出さないように。
  音が届いたか（`onAudio`）は、つなぎ直すたびに、いったん false にする。カメラの面は、届かなければ「音は聞こえません」と出す。
- **仕組みの名前を出さない。** 窓に出すのは、`messages.ts` の言葉。エンティティの id や、英語のエラーは出さない。
- **映っている間は、映像に何も重ねない。** 前は、左上に「いま」の札を出していた（2026-12-03 に、利用者が「いりません」と言って、外した）。映っているかは、映像そのものが言う。
- 踏みやすい穴:
  - 流れの `fetch` は、返事の頭が来た所で `open` が返る。その後の失敗は、例外ではなく、`error` の行か、流れの終わりで来る。
  - `playing` は、`track` が来た時ではなく、`videoWidth` が分かった時。絵にできない形（H.265 など）で送られると、`track` は来ても、映らない
    （20 秒で `camera_unreachable` になる）。
  - WebRTC で受けた映像は、写真（Playwright）を 1 度撮るまで、黒く写る（`e2e/design-preview/shoot.ts` は、捨てる 1 枚を先に撮る）。
  - 開発コンテナの中の Chromium は、`--disable-features=WebRtcHideLocalIpsWithMdns` が無いと、つながらない（[画面を通した試験](e2e.md)）。

## 試験

| 試験 | 確かめる事 |
| --- | --- |
| `apps/web/e2e/cameras.spec.ts` | カメラを部屋に置くと、部屋の面に出て、「映す」で映像が出る・音が届くと「音を出す」が出て、押すと鳴る・「大きく映す」で広げ、Esc と「元の大きさに戻す」で戻る（つなぎ直さない）・ほかの人とタブレットでも映せる・HA でカメラが使えない間は、そう言う・WebRTC で映せないカメラは、映せないと言う・首振りと「元の向き」 |
| `apps/web/e2e/shots.spec.ts`（「カメラの画面の写真を撮る」） | 本物の api で、カメラの面の写真 |
| `apps/web/e2e/design-preview/shoot.ts` の `camera-*` の場面 | 見た目（つないでいる・映っている・広げた＝`camera-wide`・`camera-tablet-wide`・動かしている・映せない）。映像と、無音の音は、`camera-feed.ts` が、ページの中で作り物を送る |

e2e の HA は作り物（[fake-home-assistant](../packages/fake-home-assistant.md)）。映像は、試験が開く「作り物のカメラ」のページ（`openCameraPeer`）が、
WebRTC で、見ている画面へ直に送る。くわしくは [画面を通した試験](e2e.md)。

## つながり

- [api の cameras](../api/modules/cameras.md) … 取り次ぎ・上限・首振り
- [api の homeassistant](../api/modules/homeassistant.md) … HA とのつながり
- [shared](../packages/shared.md) … `Camera`・`cameraSignalSchema`・`CameraSignalReader`・`CameraPanTiltDirection`
- [両方が使う面](screens.md) … カメラの面（`screens/room/CameraFace.tsx`）・カメラの面の働き（`use-camera-face.ts`）・カメラの行（`screens/rows.tsx` の `CameraRow`）
- [管理の操作](manage.md) … カメラを部屋に置く
- [合図の受け取り](realtime.md) … `cameras` の合図で、一覧を取り直す
- [開発環境](../operations/devcontainer.md) … 開発の HA・go2rtc・作り物の ONVIF カメラ

## まだの事

- ズーム・プリセット・録画・動きの知らせは無い。音は聞くだけ（こちらから話す＝カメラのスピーカーへ送る事は無い）。
- 「大きく映す」は、画面の中で広げるだけ（ブラウザの全画面にはしない）。縦に置いたタブレットとスマホでは、映像の大きさが幅で決まるので、出さない。
- HA が WebRTC で出せないカメラ（HLS だけの物）は、映らない（そのことを言う）。
- HA の go2rtc が、端末の画面で絵にできない形（H.265 など）で送るカメラは、映らないことがある。
- このディレクトリだけの試験（`*.test.ts`）は無い。`webrtc.ts` の流れは、e2e でだけ確かめている。
- どれも [開発計画](../plan.md#分かっていてまだ直していないこと) に書いてある。
- **Home Assistant を、家の外・家の中の物の窓口にする**（2026-12-01 に、利用者が決めた。まだ作っていない）。
  カメラは、もう HA を基点にしているので、ここの形は、その先取りになっている。[開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)。
- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。→ [開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)）。
  カメラの映像（`CameraView`・`PanTiltPad`・`CameraStage`）は、どちらの側の物でもない。カメラの面も、2026-12-02 から、両方の側で 1 つ（`screens/room/CameraFace.tsx`。前は、キオスクの `CameraScreen.tsx` と、クライアントの `ClientCamera.tsx` に分けていた）。側で違うのは、首振りのボタンの大きさ（`kiosk:`）だけ。
