# 両方が使う面（`apps/web/src/screens/`）

> キオスク（壁のタブレット）とクライアント（スマホ・パソコン）の、両方の側が置く面と、その働き: 部屋の面（`RoomFace`）・カメラの面（`CameraFace`）・人の面（`PeopleFace`）と、その行（`rows.tsx`）、様子の決め方・部屋の様子の 1 行・カメラの面の働き・人の一覧・続いている通話・出られなかった呼び出し・車が家にあるかの 1 行・音のダイアログ・ホームに置ける物の名前。
> **2026-12-02 から、部屋・カメラ・人の面は、両方の側が同じ物を置く**（クライアントの `client/ClientRoom.tsx`・`ClientCamera.tsx`・`ClientPeople.tsx`・`rows.tsx` の行を、ここへ移し、キオスクの `kiosk/room/`・`kiosk/PeopleTab.tsx` は消した。利用者が「ボタンなどの部品は共通、キオスクと /ui で違うのはレイアウトと項目数」と頼んだ）。側で違う所は、props で受ける。
> キオスクだけの面（ホームの掲示板・「いまの様子」）は `kiosk/`（[キオスク](kiosk.md)）、クライアントだけの面（すぐ呼べるホーム・部屋の一覧・「設定」）は `client/`（[クライアント](client.md)）。

## 役目

受け持つ事:

- 部屋の面・カメラの面・人の面（`room/RoomFace.tsx`・`room/CameraFace.tsx`・`PeopleFace.tsx`）。両方の側が、同じ物を置く。
- 面とクライアントのホームが並べる行（`rows.tsx` の `TabletRow`・`CameraRow`・`SwitchRow`・`PersonRow`）と、部屋の様子の 1 行（`room/RoomStatusLine.tsx`。キオスクのレールと、クライアントの部屋の一覧が使う）。
- 部屋・タブレット・照明とスイッチの「いまの様子」を、在席（合図）と続いている通話から決める事（`room/status.ts`・`room/tablet-state.ts`・`room/switch-state.ts`・`room/room-status.tsx`）と、部屋の面の並べる順と主役を決める事（`room/room-plan.ts`）。
- カメラの面の働き（`room/use-camera-face.ts`）・照明とスイッチ 1 つの働き（`room/use-switch-control.ts`）・効果音を選ぶダイアログ（`room/SoundDialog.tsx`）。
- 出られなかった呼び出し・続いている通話の出し方（`MissedCalls.tsx`・`OngoingCalls.tsx`）。
- 車が家にあるかの 1 行と、その言葉・灯り・「いつから」の決め方（`CarLine.tsx`・`car.ts`。キオスクの「いまの様子」と、クライアントのホームの「家の様子」が置く。2026-12-13）。
- いま呼べる人の一覧（`PeopleList.tsx`）。
- 部屋と端末の一覧を待つ・取れない時の出し方（`Lists.tsx`）。
- ホームに置ける物の名前と印（`home/widgets.tsx` の `WIDGETS`）。

受け持たない事:

- 画面の全体を組み立てる事（どの行き先に、どの面を置くか・どのダイアログを開くか）と、行き先を選ぶ所・行き先の型は、側ごとの `apps/web/src/kiosk/`（`KioskApp`・`KioskNav`・`place.ts`。[キオスク](kiosk.md)）と `apps/web/src/client/`（`ClientApp`・`ClientNav`・`place.ts`。[クライアント](client.md)）。ここの面は、props をもらって出すだけ。
- キオスクのホームの掲示板（`kiosk/home/`）と「いまの様子」（`kiosk/NowPanel.tsx`）は、キオスクだけの物（[キオスク](kiosk.md)。2026-12-02 に、ここから移した）。
- クライアントのホーム（すぐ呼べる一覧）・部屋の一覧と、その行（`client/rows.tsx` の `RoomRow`）・「設定」の面・管理の面と、管理のダイアログは `apps/web/src/client/`（[クライアント](client.md)・[管理の操作](manage.md)）。
- ログインの画面は `apps/web/src/client/`（[クライアント](client.md)）、タブレットの登録は `apps/web/src/kiosk/`（[キオスク](kiosk.md)）、送り主を確かめている間・api に届かない時の画面は `apps/web/src/entry/`（[入口](entry.md)）。
- 壁のタブレットだけの働き（暗くする・通話の音量・効果音を受ける・「その他」のダイアログ）は `apps/web/src/kiosk/`（[キオスク](kiosk.md)）。
- 見た目の型（面の段・一覧の行・ボタン・字の大きさ・側ごとの大きさ）は `ui/`（[部品](ui.md)）。画面は並べるだけ、が決まり（守れていない所は「まだの事」）。
- 通話の画面（呼ばれた・話している・終わった）と「放送・まとめて呼ぶ」のダイアログは `calls/`（[通話](calls.md)）。面は、渡された `useStartCall()` で、始めるだけ。
- カメラの映像そのもの（`CameraView`）と首振りのボタン（`PanTiltPad`）・映像の窓（`CameraStage`）は `cameras/`（[カメラの映像](cameras.md)）。
- 地震の知らせは `alerts/`（[地震の知らせ](alerts.md)）。効果音の並びは `sound-panel/`（[サウンドパネル](sound-panel.md)）。

## 中身

### `screens/`

| ファイル | すること |
| --- | --- |
| `PeopleFace.tsx` | 「人」の面（`PeopleFace`）。いま呼べる人の、丸い面 1 つにまとめた一覧（`LineList`）の行（`PersonRow`）。2026-12-02 に `client/ClientPeople.tsx` から移した（キオスクの `PeopleTab` は消した） |
| `rows.tsx` | 一覧の行（`ui/LineList.tsx` の `LineRow` に、中身を入れた物）: `TabletRow`（タブレット 1 台）・`CameraRow`（カメラ 1 台）・`SwitchRow`（照明・スイッチ 1 つ）・`PersonRow`（1 人）。中だけで使う `CallButton`（行の「呼ぶ」）と `TabletLine`（タブレットの様子の 1 行）。2026-12-02 に `client/rows.tsx` から移した（部屋の行 `RoomRow` は、クライアントの部屋の一覧だけの物なので、`client/rows.tsx` に残る） |
| `Lists.tsx` | 部屋と端末の一覧を取り、そろったら中身を出す入れ物。待っている間（「読み込んでいます」と、うすい形）と、取れなかった時（失敗の言葉と「もう一度試す」）をそろえる。`wrap` で、待つ・取れない時の物を包める（クライアントのホームが、面の余白を付ける） |
| `PeopleList.tsx` | いま呼べる人（`useOnlinePeople`）と、その数（`useOnlinePeopleCount`）・呼ぶ時の印（`whereOf`） |
| `OngoingCalls.tsx` | いま続いている通話と放送の並び（`OngoingCalls`。「参加する」。見出しの段は `heading` で選び、`showHeading={false}` で読み上げだけにする。`h2`＝面に直に置く時の見出しは、段の見出し（`PageSection`）と同じ形: 面の外の左上に、小さめの、うすい字。2026-12-13）。`useActivity`・`useOngoingSummary`・`ActivityChip`・`WhoText`・`ONGOING_TITLE`（「いまの通話」）・`SUBHEADING` |
| `MissedCalls.tsx` | 出られなかった呼び出しの知らせ（「呼び返す」「見ました」） |
| `car.ts` | 車の様子の言葉と形: `carWordOf`（「ある」「ない」「分からない」。`status-words.ts` から）・`CAR_LAMP`（様子 → 灯り）・`carSinceShort`（「18:40 から」「昨日から」）・`useCarStatus`（画面に出してよい時だけ、車の様子を返す）。2026-12-13 |
| `CarLine.tsx` | 車が家にあるかの 1 行（`CarLine`。`LineRow` に、灯りと 1 言と「いつから」）。見張っていない間は、何も出さない。2026-12-13 |
| `when.ts`・`when.test.ts` | `whenOf`。「きょう 14:05」「きのう 9:12」「11月28日 9:12」 |

側だけのファイルは、2026-12-01 に、`kiosk/`・`client/` へ移した: 組み立て（`KioskApp`・`ClientApp`）・`Manage`・ログインの画面・登録・暗い画面、行き先を選ぶ所（前の `Navigation.tsx` → `kiosk/KioskNav.tsx`）・行き先の型（前の `place.ts` → `kiosk/place.ts`）・「その他」（`MoreDialog.tsx` → `kiosk/`）・管理の部屋の組の様子（前の `room-parts.tsx` → `client/manage-parts.tsx`）。確かめている間・届かない時の `Status.tsx` は `entry/`。

### `screens/home/`

ホームの盤と、置く升（時計・天気予報・ニュース・写真）・天気の言い方は、2026-12-02 に `kiosk/home/` へ移した（[キオスク](kiosk.md)）。ここに残るのは、管理の「キオスクのホーム」の「配置を変える」も使う、名前の表だけ。

| ファイル | すること |
| --- | --- |
| `widgets.tsx` | `WIDGETS`（ホームに置ける物の名前・印・1 言。管理の「キオスクのホーム」の「配置を変える」と同じ言葉） |

### `screens/room/`

| ファイル | すること |
| --- | --- |
| `RoomFace.tsx` | 1 つの部屋の面（`RoomFace`）。見出しと「〈部屋〉 を呼ぶ」→ タブレット・カメラ・照明とスイッチの行。キオスクでは、下の帯に「放送・まとめて呼ぶ」と、いまの様子の札。2026-12-02 に `client/ClientRoom.tsx` から移した（キオスクの `RoomScreen` は消した） |
| `CameraFace.tsx` | カメラの映像の面（`CameraFace`）。見出しと主役 → 映像と首振り（`cameras/CameraStage.tsx`）→「元の向き」「音を出す」（か「音は聞こえません」）「大きく映す」。広げた時は、見出しを外して映像だけ（`ui/WebPage.tsx` の `PageStageSection`）。2026-12-02 に `client/ClientCamera.tsx` から移した（キオスクの `CameraScreen` は消した） |
| `RoomStatusLine.tsx` | 部屋の、いまの様子の 1 行（`RoomStatusLine`。言葉と、灯り・札の形。絵は `em` で書き、置いた所の字の大きさに合わせる）。キオスクのレールの行と、クライアントの部屋の一覧の行が使う。2026-12-02 に、キオスクの `kiosk/RoomStatusLine.tsx` と、クライアントの `RoomLine` を、これ 1 つにした |
| `use-camera-face.ts` | `useCameraFace`。カメラの面の働き（首振り・「元の向き」・その部屋を呼べるか・呼ぶ・うまくいかなかった事・広げているか（Esc で戻る）・音が届いたか・鳴らしているか） |
| `SoundDialog.tsx` | 「音」で開くダイアログ「音を鳴らす」。どこで鳴るか（部屋の表札と「〈名前〉 で鳴ります」）と、`SoundPanel` |
| `room-status.tsx` | `useRoomStatus`（部屋ごとの様子。切れている間は、古い様子を言わない） |
| `status.ts`・`status.test.ts` | `roomStatusOf`。部屋の様子の 1 言を決める。React にもブラウザにも頼らない |
| `tablet-state.ts`・`tablet-state.test.ts` | `tabletStateOf`・`canSoundOf`・`callReasonOf`・`offlineSinceShort`。タブレット 1 台の様子と、押せない訳 |
| `switch-state.ts`・`switch-state.test.ts` | `switchStateOf`・`switchWordOf`・`switchReasonOf`・`canTurnOf`。照明・スイッチ 1 つの様子（点いている・消えている・使えない・分からない）と、押せない訳。React にもブラウザにも頼らない |
| `use-switch-control.ts` | `useSwitchControl`。照明・スイッチ 1 つの、様子・ボタンの言葉・押した時の働き（`useTurnSwitch`）。`SwitchRow` が使う |
| `room-plan.ts`・`room-plan.test.ts` | `roomPlanOf`。部屋の面の、タブレットの並べる順（自分が先頭）・「〈部屋〉 を呼ぶ」を出すか・主役（黄）はどれか。React にもブラウザにも頼らない |

## 外との約束

### 側（`kiosk/`・`client/`）に出している物

`App.tsx` は、ここを直には使わない。使うのは、`kiosk/`（`KioskApp.tsx`・`KioskNav.tsx`・`NowPanel.tsx`・`home/HomeBoard.tsx`）と `client/`（`ClientApp.tsx`・`ClientHome.tsx`・`ClientRooms.tsx`・`rows.tsx`）。

| 物 | 形（`?` は省ける） | 側ごとに渡す物 |
| --- | --- | --- |
| `RoomFace` | `{ room; devices; cameras; switches; calling; selfDeviceId?; canManage?; onOpenCamera(cameraId); onBroadcast?; onBack?; now? }`（`devices`・`cameras`・`switches` は、その部屋の物だけ） | キオスク: `selfDeviceId`・`now`（`NowPill`）。クライアント: `onBack`（部屋の一覧へ）・`canManage` |
| `CameraFace` | `{ camera; room; devices; selfDeviceId?; calling; onClose; onBroadcast? }`（`devices` は、その部屋の物だけ） | キオスク: `selfDeviceId` |
| `PeopleFace` | `{ userId?; calling }` | クライアント: `userId`（自分は出さない）。キオスクは渡さない |
| `TabletRow` | `{ device; state; calling; primary?; onSound? }`（`onSound` を渡すと、部屋の面の形＝「音」・いつからつながらないか・押せない訳） | `RoomFace`・クライアントのホーム |
| `CameraRow` | `{ camera; onOpen; primary?; full? }`（`full` は、部屋の面の形＝首振りの印・絵の付いた「映す」・狭い画面では下の段） | `RoomFace`・クライアントのホーム |
| `SwitchRow` | `{ item }` | `RoomFace` |
| `PersonRow` | `{ person; activity; calling; online?; primary?; full? }`（`full` は、人の面の形＝押せない訳も言う） | `PeopleFace`・クライアントのホーム |
| `RoomStatusLine` | `{ status: RoomStatus }` | キオスクのレール（`KioskNav.tsx`）・クライアントの部屋の行（`client/rows.tsx` の `RoomRow`） |
| `useRoomStatus` | `(devices, cameras, switches, selfDeviceId?)` → 部屋ごとの `RoomStatus` を返す関数 | キオスクは `selfDeviceId` を渡す（自分の部屋は「ここ」）。クライアントは渡さない |
| `WIDGETS` | `home/widgets.tsx` | キオスクのホーム（「〈名前〉を広げる」）と、`client/manage/HomeLayoutDialog.tsx`（キオスクのホームと、同じ名前・同じ印にする） |
| `useOnlinePeopleCount` | `(selfUserId?)` | クライアントは自分の id（自分は数えない）。キオスクは渡さない |
| `useOnlinePeople`・`whereOf` | `PeopleList.tsx` | `PeopleFace`・クライアントのホームの「つながっている人」・`PersonRow` |
| `Lists` | `{ children(rooms, devices); wrap? }` | 両方（部屋の行き先。クライアントはホームと「設定」の管理も） |
| `MissedCalls`・`OngoingCalls`・`useActivity` | `MissedCalls.tsx`・`OngoingCalls.tsx` | 両方（キオスクは、`HomeBoard`・`NowPanel` の中で。クライアントは、ホームと部屋の面で、`OngoingCalls` に `heading="h2"`） |
| `CarLine` | 引数なし（中で `useCarStatus()`） | 両方。キオスクは「いまの様子」（`kiosk/NowPanel.tsx` の `House`。升と、広げたダイアログ）、クライアントはホームの「家の様子」（`client/ClientHome.tsx` の `HouseDial`）。どちらも、`LineList`（名前は「家の様子」）の中に置く |
| `useCarStatus` | `()` → `Car \| null`（api が絵の特徴を取れ＝`enabled`、見張っている＝`watching` の時だけ、車の様子。ほかは null） | 両方（null なら、「家の様子」の段ごと出さない） |
| `carWordOf`・`CAR_LAMP`・`carSinceShort` | `car.ts` | `CarLine` のほか、管理の「車」の行（`client/Manage.tsx`）と「車を見るカメラ」（`client/manage/CarDialog.tsx`）が、同じ言葉と灯りにするために使う |
| `useCameraFace` | `room/use-camera-face.ts` | `CameraFace` が使う |
| `tabletStateOf`・`callReasonOf`・`canSoundOf`・`offlineSinceShort` | `room/tablet-state.ts` | `TabletRow`・`roomPlanOf`・クライアントのホーム |
| `roomPlanOf` | `room/room-plan.ts` | `RoomFace` が使う |
| `SoundDialog` | `room/SoundDialog.tsx` | `RoomFace` の「音」で開く |

どの面にも共通の props: `calling`（`useStartCall()`）・行き先を変える関数（`onBack`・`onClose`・`onOpenCamera`）。

### 面どうしで使い回す物

- `OngoingCalls.tsx` の `useActivity()`（端末・人の id → `Activity | null`）: キオスクのレール・「いまの様子」・部屋の面・カメラの面・人の面・クライアントのホームと部屋の一覧の行・管理の行（`client/manage-parts.tsx` の `DeviceDetail`）が、同じ物で「通話中」を決める。サーバーとつながっていない間は、古い様子を出さない（いつも null）。
- `home/widgets.tsx` の `WIDGETS`: キオスクのホーム（`kiosk/home/`）と、`client/manage/HomeLayoutDialog.tsx` が使う（キオスクのホームと、同じ名前・同じ印にするため）。
- `kiosk/home/weather.ts` の型 `Sky`: `ui/WeatherPicture.tsx` が使う。

### 行き先

行き先の型と覚え方は、側ごとに別の物（ここには無い）: キオスクは `kiosk/place.ts`（`Place`。[キオスク](kiosk.md)）、クライアントは `client/place.ts`（`ClientPlace`。[クライアント](client.md)）。どちらも、`sessionStorage` の `comu.place` に覚える。
ここの面は、行き先を知らない。側が、行き先から面を選び、行き先を変える関数（`onBack`・`onClose`・`onOpenCamera`）を渡す。カメラの面は、行き先の `room` に `cameraId` が付いた時に、側が置く。

### e2e が頼っている名前（変える時は、先に `grep -rn "その文言" apps/web/e2e/*.ts`）

e2e は、役割と名前と文言で書いてある。面の名前は、両方の側で同じ（e2e の helper `roomPlace`・`deviceCard`・`callButton`・`soundButton`・`watchButton`・`personCard`・`closeCamera` が、どちらの側でも同じに働く）。

| 物 | 役割と名前 |
| --- | --- |
| 行き先を選ぶ所（側の物） | `navigation`「行き先」（キオスクのレールも、クライアントの行き先の帯も、同じ名前） |
| 部屋の面 | 見出し（部屋の名前。`h1`）・ボタン「部屋の一覧に戻る」（クライアントだけ。目に見える字は「部屋」）・「部屋「〈名前〉」を呼び出す」（目に見える字は「〈名前〉 を呼ぶ」）・「放送・まとめて呼ぶ」・`list`「端末」の中の `article`（名前は、端末の名前。説明が、いまの様子）・ボタン「「〈端末〉」を呼び出す」「「〈端末〉」で音を鳴らす」「カメラ「〈名前〉」を映す」「「〈照明〉」を点ける」「「〈照明〉」を消す」（スイッチは「入れる」「切る」。押している間も、名前は押した時のまま）・`list`「いまの通話」（クライアントだけ） |
| カメラの面 | 見出し（カメラの名前。`h1`）・ボタン「〈部屋〉に戻る」（目に見える字は、部屋の名前。どちらの側も。e2e の `closeCamera`）・「「〈部屋〉」を呼び出す」（目に見える字は「〈部屋〉 を呼ぶ」）・「ほかの部屋に知らせる」・「元の向きに戻す」（目に見える字は「元の向き」）・首振りのボタン（[カメラの映像](cameras.md)） |
| 人 | `region`「つながっている人」（見出しは `h1`）の中の `article`（名前は「〈名前〉 さん」。説明が、いまの様子）・ボタン「〈名前〉 さんを呼び出す」 |
| 出られなかった呼び出し | `region`「出られなかった呼び出し」。中に「〈相手〉から 呼び出しがありました」（「から 呼び出しがありました」は、読み上げだけ） |
| 続いている通話 | ボタン「〈誰と誰〉 の通話に参加する」 |
| 車の 1 行 | `listitem`（中の `article` の名前は「車」。説明が、いまの様子＝「ある」「ない」「分からない」と、「18:40 から」）。e2e（`car.spec.ts`）は、側が置く入れ物から探す: クライアントは `region`「家の様子」、キオスクは `region`「いまの様子」の中の、「車」を含む `listitem` |
| 音を鳴らす | `dialog`「音を鳴らす」 |

キオスクのホーム・「いまの様子」・「その他」・暗い画面の名前は [キオスク](kiosk.md)、クライアントのホーム・部屋の一覧・「設定」・管理の名前は [クライアント](client.md)。

### `useStartCall()` に渡す「どこから始めたか」の印

通話を始める所は、`calling.start(where, request)`・`calling.join(where, callId)` に、自分の印を渡す。待っている印（`calling.pending === where`）と、断られた訳（`calling.failure?.where === where`）は、その印の所にだけ出る。

| 所 | `where` | 宛先 |
| --- | --- | --- |
| `TabletRow` の「呼ぶ」 | 端末の id | `{ type: "device", deviceId }` |
| `RoomFace` の「〈部屋〉 を呼ぶ」 | `room:<部屋の id>` | `{ type: "rooms", roomIds: [id] }` |
| `CameraFace` の「〈部屋〉 を呼ぶ」（`useCameraFace`） | `camera:<カメラの id>` | `{ type: "rooms", roomIds: [id] }` |
| `PersonRow` の「呼ぶ」 | `user:<人の id>`（`whereOf`） | `{ type: "user", userId }` |
| `MissedCalls` の「呼び返す」 | `missed-call` | かけてきた端末か人 |
| `OngoingCalls` の「参加する」 | `call:<通話の id>` | `join` |

`calling.busy`（かけている途中・通話の画面が出ている）の間は、どの「呼ぶ」も押せない。押した「呼ぶ」は、通話の画面が出るまでの間、ボタンの中に回る印を出す（`busy`。2026-12-02 から、キオスクでも同じ。前の、キオスクの「呼んでいます」の言葉は無くなった）。

## 動き

### 側ごとの形

ここの面は、2 つの側の、別々の枠の中に置かれる。枠と、行き先を選ぶ所は、側の物。見た目は、どちらの側も同じ形（Liquid Glass。地の上に、角の丸い面。ガラスは、押す所と、浮いている物だけ。2026-12-13 に、前の「ふつうの Web」の形から移した）で、違うのは、並べ方と大きさだけ（キオスクは、壁のタブレットの大きさ。`html[data-side]`。[部品](ui.md) の「見た目」）。

| | キオスク（`/kiosk`。`KioskApp`） | クライアント（`/ui`。`ClientApp`） |
| --- | --- | --- |
| 並べ方 | 「のれん＋まど」（2026-11-30 に、利用者が決めた）。枠は `ui/Shell.tsx` の `AppShell` | 行き先の帯と、その下の面（並べ方は、2026-12-01 に、利用者が頼んだ物のまま）。枠は `ui/WebPage.tsx` の `WebShell` |
| 大きさ | 壁のタブレット（押す所 4rem・主役 5.5rem・一覧の行の字が 1 段大きい。`kiosk:`） | スマホから。広い画面では、字と押す所を 1 段小さくする |
| 行き先を選ぶ所 | どの幅でも、左のレール（`kiosk/KioskNav.tsx`。型は `ui/Rail.tsx`） | 行き先の帯（`client/ClientNav.tsx`。型は `ui/TopBar.tsx`。スマホでは、下に浮かぶタブの帯。広い画面＝`md` からは、上に浮かぶ帯） |
| 行き先 | ホーム・部屋（レールに 1 つずつ）・人。「その他」は、ダイアログ | ホーム・部屋・人・設定 |
| ホーム | `kiosk/home/HomeBoard.tsx`（掲示板。時計・天気予報・ニュース・写真・いまの様子） | `client/ClientHome.tsx`（すぐ呼べる一覧。ここの `MissedCalls`・`OngoingCalls`・行を置く） |
| 部屋を開く | レールの部屋を押す（部屋の一覧の面は無い） | 「部屋」→ `client/ClientRooms.tsx` → 行を押す。部屋の面の見出しの上の「部屋」で、一覧へ |
| 部屋の面 | `RoomFace` に `selfDeviceId` と `now`: 自分の行が先頭。下の帯に「放送・まとめて呼ぶ」と、いまの様子の札（`NowPill`）。見出しの下の「いまの通話」は出さない | `RoomFace` に `onBack` と `canManage`: 見出しの右に「放送・まとめて呼ぶ」、見出しの下に「いまの通話」 |
| カメラの面 | `CameraFace` に `selfDeviceId`（自分は、呼べるタブレットに数えない） | `CameraFace` |
| 人の面 | `PeopleFace`（全員が出る） | `PeopleFace` に `userId`（自分は出さない） |
| つながっていない時の知らせ（`ConnectionNotice`） | ホームと、部屋の面の下の帯の、札の所 | 枠に 1 つ（面のいちばん上。広い画面では、行き先の帯のすぐ下。どの行き先でも） |
| 自分の印 | レールの、自分の部屋に「ここ」。部屋の面では、自分の行が先頭で「この端末」（「呼ぶ」「音」は押せない。訳は「自分は呼べません」） | 無い |
| 「放送・まとめて呼ぶ」（`onBroadcast`） | 端末が 2 台以上ある時（自分のほかにある時。`devices.length > 1`）だけ出る | 端末が 1 台でもあれば出る（`devices.length > 0`） |
| 部屋が無い時の案内 | 出さない | 出す（`ClientRooms` の `empty`。言葉は [クライアント](client.md)） |
| 端末の無い部屋 | 「この部屋には、まだ端末がありません」だけ | 管理者には「設定で、端末を追加できます」を添える（`canManage`） |

側が足す働き（ここの面には、関わらない）:

| | キオスク | クライアント |
| --- | --- | --- |
| 「設定」の面・管理のダイアログ | 無い | ある（管理は、管理者だけ。[クライアント](client.md)・[管理の操作](manage.md)） |
| 暗くする・新しい画面で読み込み直す・効果音を受ける・通話の音量 | する（[キオスク](kiosk.md)） | しない |
| 押した時の音 | 端末ごとの設定 `tapSound`（無ければ鳴らす。通話の間は鳴らさない） | 鳴らさない（キオスクだけの物。利用者が決めた。2026-12-01） |
| 地震の知らせ | 出る（api が、端末にだけ送る。[地震の知らせ](alerts.md)） | 出ない（管理の、設定のダイアログの「試す」だけ） |

```mermaid
flowchart LR
  rooms["部屋の一覧<br/>ClientRooms（クライアントだけ。キオスクはレール）"]
  room["部屋の面<br/>RoomFace（両方）"]
  camera["カメラの面<br/>CameraFace（両方）"]
  people["人<br/>PeopleFace（両方）"]
  rooms -- "行を押す" --> room
  room -- "部屋（クライアントだけ。onBack）" --> rooms
  room -- "映す" --> camera
  camera -- "〈部屋〉に戻る／〈部屋〉を呼ぶ" --> room
  start["放送・まとめて呼ぶ<br/>StartCallDialog（ダイアログ。側が開く）"]
  rooms -.-> start
  room -.-> start
  camera -. "ほかの部屋に知らせる" .-> start
```

### 部屋の面: `RoomFace`

その部屋のタブレットを呼ぶ・音を鳴らす、カメラを映す、照明を点ける・消す面。丸い面 1 つに、字の頭から始まる区切り線で分けた行が並ぶ一覧（`LineList`。2026-12-13 から、iOS の「設定」のまとまりの形。2026-12-01 に、クライアントの面として作った。利用者に「部屋の面も、線で区切る一覧の形に作り直しますか」と尋ね、「はい、線で区切るようにつくる」と答えた。2026-12-02 から、キオスクも同じ物）。

使う物: `usePresence()`・`useActivity()`・`useConnectionLost()`・`useStartCall()`（渡される）。一覧は、`Lists` が取った物を、側が部屋で絞って渡す。並べる順と主役は、`roomPlanOf`（`room/room-plan.ts`）が決める。上から:

0. **見出し**（`PageHead`）。部屋の名前（ふつうの見出し。表札にはしない）。クライアントは、その上に、一覧へ戻る「‹ 部屋」（丸いガラスの小さなボタン。`back`。キオスクには無い）。右（狭い画面では下）に、ボタン:
   - 「〈部屋〉 を呼ぶ」（主役）。呼べるタブレットが 2 台から出る。その部屋のタブレットの全部が鳴る（`target: { type: "rooms" }`）。
   - 「放送・まとめて呼ぶ」（`onBroadcast` がある時）。キオスク（`now` を渡した時）は、ここでなく、下の帯に置く。
1. **知らせの帯**（`PageBand`）。「〈部屋〉 を呼ぶ」が失敗した時の訳と、クライアントでは「いまの通話」（`OngoingCalls`。ある時だけ。「参加する」）。どちらも無ければ、帯ごと出ない。
2. **端末の一覧**（`LineList`。名前は「端末」）。タブレットの行、その下にカメラの行、その下に照明・スイッチの行。この画面のタブレット自身（キオスク）は、先頭。
   - タブレットの行（`TabletRow` に `onSound`）: 名前・いまの様子（つながらない時は「つながらない 18:21 から」）・押せない訳（「つながると、呼べます」「終わると、呼べます」「自分は呼べません」。`callReasonOf`）・「呼ぶ」と「音」。「音」は、つながっていれば、通話の途中でも押せる（`canSoundOf`）。押すと、ダイアログ「音を鳴らす」（`SoundDialog`）。どこで鳴るか（部屋の表札と「〈名前〉 で鳴ります」）と、効果音の並び（`SoundPanel`）。続けて鳴らせるように、鳴らしても閉じない。
   - カメラの行（`CameraRow` に `full`）: 名前・「映せる」「映せない」・首振りできるカメラには「首振り」の印・「映す」。押すと、カメラの面に替わる（行き先に `cameraId` が付く）。映せない間（`camera.available` が false）は、押せない。
   - 照明・スイッチの行（`SwitchRow`。2026-12-02）: 名前・灯りの形と「点いている」「消えている」（スイッチは「入っている」「切れている」）・白いボタン 1 つ（「点ける」「消す」。スイッチは「入れる」「切る」。電球か電源の印と言葉）。ボタンは、いつも白（黄は、その面の主役。緑と赤は、通話と削除の物。点いているかは、言葉と灯りの形で言い、色だけに頼らない。作った側が決めた）。押すと、返事が来るまで、ボタンが待つ形（「消しています」）になり、先回りして様子を変えない。HA が断ると、行の下に訳。HA で使えない時は「使えない」と訳（「Home Assistant につながっていません」「機器が応答しません」）を言い、ボタンを押せなくして、行を薄くする。サーバーと切れている間は「分からない」で、押せない。
   - 行の操作が 2 つある行（`LineRow` の `stack`）は、狭い画面では、名前と様子を上の段に、ボタンを下の段に並べる（ボタンは、段の幅を分け合う）。広い画面では、ボタンは行の右。キオスクは、縦に置いたタブレットでも下の段で、右に並べるのは、横に置いた時（`lg`）から。
3. 端末もカメラも照明も無い部屋:「この部屋には、まだ端末がありません」（`EmptyState`）。`canManage` の時（クライアントの管理者）は「設定で、端末を追加できます」を添える。
4. **下の帯**（キオスクだけ。`now` を渡した時。`PageFoot`）: 左に「放送・まとめて呼ぶ」、右に、いまの様子の札（`NowPill`。押すと、端末ごとの様子のダイアログ）。広い画面（`lg` から）では、送っても下に付いたまま。縦に置いたタブレットと文字サイズ「大」では、帯が 2 段になって行を隠すので、付けたままにせず、一覧の後ろに置く（`lg:sticky`・`large-text:relative!`）。

黄の主役は、1 つの面に 1 つ（`roomPlanOf`）:

| 部屋の様子 | 黄のボタン |
| --- | --- |
| 呼べるタブレットが 1 台だけ | その行の「呼ぶ」 |
| 呼べるタブレットが 2 台以上 | 見出しの「〈部屋〉 を呼ぶ」（部屋のタブレットの全部が鳴る）。行の「呼ぶ」は白 |
| タブレットが無く、カメラがある | 映せる最初のカメラの「映す」 |

- 「呼ぶ」は、そのタブレット 1 台だけを呼ぶ。断られた訳は、行のすぐ下に出る（`errorMessage`）。
- 前の、キオスクの大きなカードの面（部屋の表札・端末の絵・1 枚だけなら横に広いカード）は、2026-12-02 に、この面に替えた。

### カメラの面: `CameraFace`

使うフック: `useCameraFace`（`room/use-camera-face.ts`。首振り＝`usePanTiltCamera()`・「元の向き」・その部屋を呼ぶ・うまくいかなかった事）。映像の窓と矢印は `cameras/CameraStage.tsx`。

- 側の行き先は `{ kind: "room", roomId, cameraId }`。キオスクのレールでは、その部屋が選ばれたまま（クライアントの行き先の帯は、「部屋」）。読み込み直しても、カメラの面に戻る。カメラが消えた・ほかの部屋へ移った時は、部屋の面が出る。
- 見出しは、カメラの名前（`PageHead`）。その上に、部屋の面へ戻る「〈部屋〉」（`back`。読み上げは「〈部屋〉に戻る」。どちらの側も。前の、キオスクの表札と「とじる」は、2026-12-02 にやめた）。
- 見出しの右（狭い画面では下）に、いちばんしてほしい事（黄）を 1 つ:
  - その部屋に、呼べるタブレット（この端末のほかで、つながっていて、通話の途中でない）があれば「〈部屋〉 を呼ぶ」。始まったら、カメラの面を閉じる（映像は止め、通話が終わったら、部屋の面に戻る）。
  - 無ければ「ほかの部屋に知らせる」（「放送・まとめて呼ぶ」のダイアログを開く。`onBroadcast` がある時だけ）。
- 映像（`PageStage`）: 16:9。見えている高さに入る幅まで（キオスクは、字と押す所が大きい分を引く）。映像と、その下の帯が、1 つの丸い面になる（映像は、面の角に合わせて切る）。
- 首振りできるカメラ（`camera.panTilt`）の矢印（台は置かない。利用者が、前の形＝映像に重ねた暗い台を「ダサすぎない?」と言い、作り直した。2026-12-01）: 広い窓（映像の幅が 42rem から）では、映像の 4 つの辺のまん中に、丸いガラスの矢印（`ui/IconButton.tsx`。3.5rem。キオスクは 4rem。2026-12-13 に、四角い平らな矢印から替えた。2026-12-14 に、利用者が「丸いガラス」と決めた）を 1 つずつ重ねる。狭い窓では、映像を隠さないように、映像のすぐ下に、1 列（左・上・下・右）で並べる。詳しくは [カメラの映像](cameras.md)。
- 枠のいちばん下の帯: 左に「元の向き」（`camera.panTilt && camera.panTiltHome` の時。`direction: "home"` で、真ん中へ戻す。映せない間と、動かしている間は、押せない）・「音を出す／音を消す」（カメラの音が届いた時だけ。初めは鳴らさない）・「大きく映す」（`lg` から。映せない間は押せない）。音が届かなければ、右に「音は聞こえません」。首振り・呼び出しがうまくいかなかった時は、枠の下に、その訳（`PageStage` の `notice`）。
- 「大きく映す」（利用者が頼んだ。2026-12-03。ホームのニュースの升を広げるのと同じ考え）: 見出し（`PageHead`）を外し、映像の段（`PageStageSection` の `wide`）の上に「元の大きさに戻す」、映像（`PageStage` の `wide`）を、見えている高さをほぼ使い切る大きさにする。行き先の帯・レールは、そのまま。Esc でも戻る（ダイアログが前に出ている時の Esc は、そちらの物）。広げても戻しても、映像の窓は作り直さない（つなぎ直さない）。キーボードで押した時は、押した先のボタンへ、選ぶ所を移す。狭い画面（スマホ・縦に置いたタブレット）では、映像の大きさが幅で決まり、広げても大きくならないので、出さない。
- 映像の上には、何も重ねない（前の、左上の「いま」は、2026-12-03 に、利用者が「いりません」と言って外した）。
- 見られるのは、部屋を見られる人と端末の全部（管理者に限らない）。

### 人: `PeopleFace`

使うフック: `usePeople()`、`useOnlinePeople(userId)`（合図の `useUserPresence()` から）、`useActivity()`。

- 見出し「つながっている人」（`PageHead`。面の全体が `region`）。いま comu を開いている人（ログインして、画面を開いている利用者）の、丸い面 1 つにまとめた一覧の行（`PersonRow` に `full`）。人は、画面を開いている間だけ呼べるので、開いている人だけを出す。クライアントは、自分を出さない（`userId`）。キオスクは、全員。
- 行: 「〈名前〉 さん」・様子・「呼ぶ」（読み上げは「〈名前〉 さんを呼び出す」）。人の絵は、行には置かない（誰もいない時の案内だけ）。

| 様子 | 1 言 | 「呼ぶ」 | 訳 |
| --- | --- | --- | --- |
| 開いていて、通話していない | 灯りと「呼べる」 | 押せる | — |
| 通話の途中 | 札「通話中」など | 押せない | 終わると、呼べます |
| かけて断られた後、いなくなった | 「つながらない」 | 押せない | つながると、呼べます |

- 黄の「呼ぶ」は、呼べる人が 1 人の時だけ（2 人以上いる時は、どれも白）。
- かけて断られた相手は、いなくなっていても、訳を読めるように、並びに残す。出られる画面が無い時（`nobody_reachable`）は「〈名前〉 さんは、いま出られません。」。
- 誰もいない時:「いまは、誰もつながっていません」「スマホやパソコンで comu を開くと、ここに出ます。」（`EmptyState`。人の絵）。
- 人の数（`useOnlinePeopleCount`）は、側の、行き先を選ぶ所に出る: キオスクのレールの「人」の数の札。クライアントの行き先の帯の「人」の横の数。どちらも、いる時だけ。

### 出られなかった呼び出し: `MissedCalls`

使うフック: `useMissedCalls()`・`useDevices()`・`useDismissMissedCalls()`。

- ホームのいちばん上に出す（キオスクのホームも、クライアントのホームも）。無ければ、何も出さない。面は `ui/Callout.tsx`（`tone="sun"`）。
- 見出し「出られなかった呼び出し」。その下に、いちばん新しい 1 件の相手（端末からなら部屋の表札、人からなら「〈名前〉 さん」）と、いつか（`whenOf`）。ほかにもあれば「・ほかに N 件」。
- 「呼び返す」（黄）: かけてきた端末か人を呼ぶ。呼び始められたら、知らせを片付ける。かけてきた端末が、もう一覧に無ければ、ボタンを出さない。
- 「見ました」: `latest.at`（いちばん新しい 1 件の時）までを片付ける。その後に来た物は残る。
- 片付けは、サーバーが覚える（`POST /api/calls/missed/dismiss`）。同じ人のほかの画面からも消える。画面は、返事を待たずに消す。
- 呼び返して断られた時: 出られる端末が無い（`nobody_reachable`）・相手が無い（`target_not_found`）は「いまは つながりません。あとで もう一度 呼んでください。」、ほかは `errorMessage`。
- 何を不在着信に数えるかは api が決める（[calls](../api/modules/calls.md)）。

### 続いている通話: `OngoingCalls`

使うフック: `useOngoingCalls()`・`useMe()`、合図の `useConnectionLost()`。置く所: キオスクの「いまの様子」（`kiosk/NowPanel.tsx`。升とダイアログ）・クライアントのホームと部屋の面。キオスクの部屋の面には置かない（下の帯の札が言う）。

- 面は `Callout` の `tone="lamp"`。1 件ごとに、誰が、どことつないでいるか（`calls/ongoing.ts` の `describeOngoing`。「キッチン と はるか」）と、していることの札。つなぎの言葉（「と」「から」「へ」）は、うすい字にし、名前の途中では折り返さない（`WhoText`）。
- 「参加する」（緑。`variant="answer"`）: 途中から入れる通話（`joinableBy` が `yes`）にだけ出す。放送と、まだ誰も出ていない通話には、入れない。
- 同じ人が、ほかの画面で、もう入っている時（`inside`。人だけ）: 「あなたも、この通話に入っています。」
- 入ろうとして、もう終わっていた時（`call_ended`・`call_not_found`）: 「この通話は、もう終わりました。」
- `breathe` を渡すと、いちばん上の通話の灯りが息をする。いま、渡している所は無い。
- `useOngoingSummary()` は、いちばん上の 1 件と、ほかの数（「いまの様子」の札が使う）。サーバーとつながっていない間は、空として扱う。

### 車が家にあるか: `CarLine`（`car.ts`）

使うフック: `useCar()`（`queries.ts`。60 秒ごとと、合図の `car` で取り直す。→ [web の全体](README.md)）。決めるのは api（`car` モジュール）で、画面は、決まった様子を出すだけ。

1. `useCarStatus()` が、出してよいかを決める: `enabled`（api が絵の特徴を取れる）で、`watching`（カメラと見本がそろい、見張っている）の時だけ、車の様子を返す。ほかの時（読み込みの途中・取れなかった時も）は null で、`CarLine` は何も出さず、置く側（`House`・`HouseDial`）は、「家の様子」の段ごと出さない。見張っていない家の画面に、車の事を出さないため。
2. 行（`LineRow`）の名前は「車」。説明に、灯り（`StatusLamp`）と 1 言（`StatusWord`）、その右に、うすい字で「いつから」。

| 様子（`state`） | 1 言（`carWordOf`） | 灯り（`CAR_LAMP`） | 「いつから」 |
| --- | --- | --- | --- |
| `home` | 「ある」 | 点いている（`lit`） | 出す |
| `away` | 「ない」 | 消えた輪（`off`） | 出す |
| `unknown` | 「分からない」（行ごと、うすく＝`off`・`quiet`） | うすい（`dim`） | 出さない |

3. 「いつから」（`carSinceShort`。`since` から）: きょうなら「18:40 から」、きのうは「昨日から」、6 日前までは「3 日前から」、それより前は「12月5日から」。`since` が無い・読めない時は、出さない。日の数は、日付の変わり目で数える（時間の差ではない）。
4. 側で違うのは、置く所だけ: キオスクは「いまの様子」の升と、広げたダイアログ（[キオスク](kiosk.md)）、クライアントはホームの「家の様子」の段（[クライアント](client.md)）。行そのものは、同じ物。

### 部屋の様子の決め方

部屋の 1 言（`room/status.ts` の `roomStatusOf`。キオスクのレールの行と、クライアントの部屋の一覧の行で同じ）。上から順に決まる:

| 順 | 条件 | 種類 | 出る物（`RoomStatusLine`） |
| --- | --- | --- | --- |
| 1 | 部屋の端末が、通話・呼び出し・放送の途中 | `activity` | 札「通話中」「呼び出し中」「放送中」 |
| 2 | この画面のタブレットの部屋 | `self` | 札「ここ」（ピンの印） |
| 3 | タブレットが無く、カメラがある | `camera` | カメラの印と「カメラ」 |
| 4 | タブレットもカメラも無く、照明・スイッチがある | `switch` | 照明が 1 つでもあれば、電球の印と「照明」。スイッチだけなら、電源の印と「スイッチ」（2026-12-02。作った側が決めた） |
| 5 | 何も無い | `empty` | 「端末なし」 |
| 6 | つながっているタブレットがある | `callable` | 点いた灯りと「呼べる」 |
| 7 | どれかの在席が、まだ分からない | `unknown` | 「分からない」 |
| 8 | どれもつながっていない | `offline` | 消えた灯りと「つながらない」（行は薄くなる） |

`useRoomStatus`（`room/room-status.tsx`）が、もう 1 つ足す: サーバーとつながっていない間（`useConnectionLost()`）は、`self`・`camera`・`switch`・`empty` のほかを、全部 `unknown` にする（通話や「呼べる」は、古いかもしれないので言わない）。

タブレット 1 台の様子（`room/tablet-state.ts` の `tabletStateOf`。部屋の面と、クライアントのホームの行）。上から順に:

| 順 | 条件 | 種類 | 1 言 | 「呼ぶ」 | 「音」 | 訳（`callReasonOf`） |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | この画面のタブレット自身 | `self` | 札「この端末」 | 押せない | 押せない | 自分は呼べません |
| 2 | サーバーとつながっていない | `unknown` | 「分からない」 | 押せない | 押せない | 言わない（キオスクは下の帯、クライアントは面のいちばん上に、つながらない知らせが出る） |
| 3 | 通話・呼び出し・放送の途中 | `activity` | 札「通話中」など | 押せない | 押せる | 終わると、呼べます |
| 4 | つながっている | `callable` | 灯りと「呼べる」 | 押せる | 押せる | — |
| 5 | つながっていない | `offline` | 「つながらない」と、いつから（`offlineSinceShort`） | 押せない | 押せない | つながると、呼べます |
| 6 | まだ分からない（開いた直後） | `waiting` | 何も言わない | 押せない | 押せない | — |

- `offlineSinceShort`: 今日なら「18:40 から」、「昨日から」「3 日前から」、7 日より前は「11月2日から」。1 度もつながっていない端末は、言わない。
- 効果音は、通話の途中のタブレットでも鳴らせる。
- 押せない時も、ボタンは同じ所に置いたまま押せなくし、訳を言葉で言う（決まり）。

管理の面（`client/Manage.tsx`。[クライアント](client.md)）の、部屋の組の様子（`client/manage-parts.tsx` の `useRoomState`）は、別の決め方: 端末が無ければ `offline`、どれかがつながっていれば `online`、分からない物があれば `unknown`、ほかは `offline`。言葉（`ReachLine`:「呼べる」「つながらない」「分からない」。`STATUS_WORDS`）で出す。

### 一覧を待つ・取れない: `Lists`

`useRooms()` と `useDevices()` の両方がそろったら、中身（関数の `children`）を出す。部屋の行き先（両方の側）と、クライアントのホーム・「設定」の管理が使う。

- 待っている間:「読み込んでいます」と、これから並ぶ物の場所のうすい形（スマホでは 1 つだけ。取れた時に、画面が大きく動かないように）。
- 取れなかった時: 失敗の言葉と「もう一度試す」（両方を取り直す）。
- キオスクのホーム（`HomeBoard`）と「人」は、`Lists` を通さない（自分で取る）。
- `wrap`: 待っている間・取れなかった時の物を、包む関数（クライアントのホームと部屋の行き先が、面の余白＝`PageBody` を付ける。中身がそろった時には、使わない）。

## 決まりと、その訳

- **面は、両方の側で 1 つ。** 部屋・カメラ・人の面と、その行は、キオスクとクライアントが同じ物を置く（2026-12-02。利用者が頼んだ。「ボタンなどの部品は共通、キオスクと /ui で違うのはレイアウトと項目数」）。側で違う所は、props（`selfDeviceId`・`now`・`onBack`・`canManage`・`userId`）で受け、大きさは `ui/` の部品が、側の印（`kiosk:`）で変える。側のために、同じ働きの面や行を、もう 1 つ作らない。
- **画面は並べるだけ。** 見た目（色・角・線・字の大きさ）は `ui/` の型に置く。画面に `function 〇〇Card` を作りたくなったら、型が足りない合図（どの物にどの型を使うかは、[部品](ui.md) の「物と型」の表。順番は [エージェントの道具](../operations/agents.md) の「画面を作る・直す時」）。同じ種類の物が、画面ごとに違う形になるのを防ぐ。面は、`PageHead`（見出しと操作）→ `PageBand`（知らせ）→ `PageSection`（段）に `LineList` を置いて組み、`PageBody` は、案内（`EmptyState`）にだけ使う。
- **同じ物の行は、1 つの部品。** タブレット・カメラ・照明・人の行は、どの面でも `rows.tsx` の物を使う（面ごとの違いは、`onSound`・`full` で、物を足すだけ）。
- **黄（はちみつ）は、1 つの面に 1 つ。** 部屋の面・人の面・カメラの面は、どのボタンを黄にするかを、様子から決めている（`roomPlanOf`・`primary`）。黄を足す時は、その決め方に入れる。
- **押せない時は、同じ所に置いたまま押せなくし、訳を言葉で言う。** ボタンを消すと、どこにあったかが分からなくなる。
- **色だけで伝えない。** 様子は、灯り（形）と言葉の両方で出す。
- **サーバーとつながっていない間は、古い様子を言わない**（「呼べる」「通話中」を出さず、「分からない」にする）。古い「呼べる」を信じて押すと、つながらない。
- **様子の言葉は `status-words.ts`（`STATUS_WORDS`）と `calls/ongoing.ts`（`ACTIVITY_WORDS`）から。** 文で言う所（訳・知らせ）は「です・ます」で、その所に書く。
- **言葉は、家族だけが使う物のようには書かない**（「ほかの人が…」のように、誰が使っても通じる言い方）。説明の文は置かない（短い 1 行まで）。
- **様子を決める所は、React にもブラウザにも頼らない関数にする**（`room/status.ts`・`room/tablet-state.ts`・`room/switch-state.ts`・`room/room-plan.ts`・`when.ts`。キオスクの `kiosk/home/weather.ts` も同じ）。隣の `*.test.ts` で確かめられる。
- **行き先は URL に出さず、`sessionStorage` に覚える。** 壁のタブレットは、読み込み直しても（新しい画面が出た時）、同じ所に戻る。アプリを開き直すと、ホームから。
- **側だけの物は、ここに置かない。** 壁のタブレットだけの物（行き先を選ぶ所・掲示板のホーム・「いまの様子」・「その他」）は `kiosk/`、人の画面だけの物（ログイン・すぐ呼べるホーム・部屋の一覧・設定・管理・行き先の帯）は `client/`、送り主が分かる前の画面は `entry/`。
- **向きは、側 → `screens/` → `ui/`。** `screens/` の物は、`kiosk/`・`client/`・`entry/` を import しない（いま、1 つも無い）。側ごとに変わる所は、props でもらう。キオスクの札（`NowPill`）も、`RoomFace` は `now`（`ReactNode`）として受けるだけ。
- **小さいスマホ（360×640）から組む。** class は、何も付けない物がスマホ、`md:` から広い画面。キオスクも同じ面を置くので、壁のタブレット（縦に置いた 800×1280 と、横に置いた 1280×800）でも確かめる。文字サイズ「大」でも確かめる（`large-text:` は、根の字が大きい時だけ効く）。触ったら、両方の側の写真で確かめる。

踏みやすい穴:

- 面の props の多くは、省ける（`selfDeviceId`・`onBack`・`onBroadcast`・`now`・`canManage`・`userId`）。`roomPlanOf` の `selfDeviceId` も同じ（渡さなければ、「この端末」は無い）。渡し忘れても、型の検査は通り、「ここ」や「戻る」や下の帯の無い形で出る。
- `RoomFace` は、`now` を渡したかどうかで、「放送・まとめて呼ぶ」の場所（見出しの右か、下の帯か）と、「いまの通話」を出すかが変わる。キオスクで `now` を渡し忘れると、続いている通話が、見出しの下に出る。
- `CameraFace` の戻り道は、どちらの側も「〈部屋〉に戻る」。e2e の `closeCamera` は、これを押す（2026-12-02 まで、キオスクは「とじる」だった）。
- 部屋の様子（キオスクのレール・クライアントの部屋の一覧）と、管理の部屋の組の様子は、決め方が違う（言葉は、2026-12-02 に、どちらも「呼べる／つながらない／分からない」にそろえた）。
- 行（`LineRow`）は `article` で、名前は見出し、説明は様子の 1 行（`aria-describedby`）。e2e の `deviceCard`・`personCard` は、これで行を探し、様子を説明として読む。行の形を変える時は、この 2 つを残す。
- 行の右のボタン（「呼ぶ」「音」「映す」）は、読み上げの名前を `aria-label` で付けている（「「キッチンのタブレット」を呼び出す」）。目に見える言葉（「呼ぶ」）で探すと、どの行の物か分からなくなるので、e2e は名前で探す。
- `LineList` は `Stagger`（増えた・減った時に動く）なので、子には `key` が要る。

## 試験

小さな試験（`bun run test`。`apps/web` で `bun test src`）:

| ファイル | 確かめる事 |
| --- | --- |
| `screens/when.test.ts` | きょう・きのうは言葉で、それより前は日付で言う |
| `screens/room/status.test.ts` | 通話している端末がある部屋は、先に、していることを言う。自分の部屋は「ここ」。つながっていれば「呼べる」、無ければ「つながらない」。タブレットの無い部屋は「カメラ」、照明・スイッチだけなら「照明」「スイッチ」、何も無ければ「端末なし」 |
| `screens/room/switch-state.test.ts` | 点いている・消えている（スイッチは、入っている・切れている）。使えない時は「使えない」と、訳（HA につながっていない・機器が応答しない）。切れている間は「分からない」で、押せない |
| `screens/room/tablet-state.test.ts` | 「この端末」が先。切れている間は古い様子を言わない。通話の途中は呼べないが、音は鳴らせる。つながらなくなった時の言い方 |
| `screens/room/room-plan.test.ts` | 自分のタブレットが先頭。呼べるタブレットが 1 台なら、その「呼ぶ」が主役。2 台からは「〈部屋〉 を呼ぶ」が出て、行の主役は無い。タブレットが無ければ、映せる最初のカメラが主役。切れている間は、主役も灯りも無い |

画面を通した試験（`bun run e2e`。[画面を通した試験](e2e.md)）:

| spec | 確かめる画面 |
| --- | --- |
| `access.spec.ts` | 管理者でない人も、一覧を見られる・部屋が無い時の案内（ホームと「部屋」）。ログインの画面は [クライアント](client.md)、登録は [キオスク](kiosk.md) |
| `shell.spec.ts` | 行き先を行き来する（クライアントの行き先の帯・キオスクのレール）・読み込み直しても同じ行き先・部屋の一覧と「戻る」・文字サイズ「大」・画面の色・色合い・「いまの様子」（キオスクのホームの升と、部屋の面の札から開くダイアログ） |
| `client-home.spec.ts` | クライアントのホームの行（ここの `TabletRow`・`CameraRow`・`PersonRow`・`OngoingCalls`・`MissedCalls`・`useOnlinePeople` を使う）。→ [クライアント](client.md) |
| `ongoing.spec.ts` | 続いている通話が、どの画面にも出る・「参加する」・放送には入れない |
| `calls.spec.ts` | 部屋の面から呼ぶ・出られなかった呼び出し（「見ました」「呼び返す」）ほか、通話の全部 |
| `people.spec.ts` | 「人」の面から呼ぶ・人から人へ・同じ人の 2 つの画面・行き先の「人」の数 |
| `cameras.spec.ts` | 部屋の面のカメラ・「映す」・首振り・元の向き・「〈部屋〉に戻る」 |
| `switches.spec.ts` | 部屋の面の照明・スイッチ（点ける・消す・ほかの画面にすぐ出る・使えない時の訳）。→ [管理の操作](manage.md) |
| `car.spec.ts` | 車の 1 行が、見張っている時だけ、クライアントのホームとタブレットの「いまの様子」に出る・様子が変わると、言葉が変わる。→ [管理の操作](manage.md) |
| `sound-panel.spec.ts` | 「音」から鳴らす |
| `realtime.spec.ts` | 灯りが点く・消える、ほかの画面にすぐ出る、端末を削除されると登録の番号へ戻る、つながらない知らせ |
| `tablet-app.spec.ts` | アプリの中のタブレットの画面（`expectTabletHome`: 行き先があり、「その他」に、「この端末」と名前が出る）。暗い画面などは [キオスク](kiosk.md) |

e2e の `login`・`openTablet` は、ホームが出た所で終わる。部屋・人・管理・その他へは、`e2e/support.ts` の `openRoom`・`openRooms`・`openPeople`・`openManage`・`openMore` で進む（helper が、道で側を見分ける。キオスクは、どの幅でもレール。クライアントは、行き先の帯で、管理とその他は「設定」の面）。カメラの面を閉じるのは `closeCamera`（どちらの側も「〈部屋〉に戻る」）。

見た目（[エージェントの道具](../operations/agents.md) の「画面を作る・直す時」）: `apps/web` で `SHOOT_SIZES=small,phone SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts <名前>`（キオスクの場面は `SHOOT_SIZES=portrait,tablet`）。触った画面は、崩れ 0 件にし、スマホの写真を自分で見る。ここの面は、両方の側が置くので、人の画面の場面と、タブレットの画面の場面の、両方を見る。場面の名前（`shoot.ts` の `SCENES`）:

| 画面 | クライアント | キオスク |
| --- | --- | --- |
| 部屋の面 | `rooms-admin`・`rooms-member`・`rooms-large`・`rooms-two-callable`・`rooms-in-call`・`rooms-lost`・`rooms-kitchen`・`rooms-kids`・`rooms-study-empty`・`rooms-sounds`・`rooms-sound-played`・`rooms-switches`・`rooms-switches-large`・`rooms-switches-ha-off`・`rooms-switch-failed` | `tablet-rooms`・`tablet-rooms-here`・`tablet-rooms-offline`・`tablet-room-switches`・`tablet-room-switches-ha-off`・`tablet-room-light-only`・`tablet-room-switch-failed`・`tablet-room-large`・`tablet-room-empty` |
| カメラの面 | `camera-pan-tilt`・`camera-unavailable`・`camera-large`・`camera-moving`・`camera-move-failed`・`camera-connecting`・`camera-failed` | `camera-tablet`・`tablet-camera-large` |
| 人 | `people`・`people-empty`・`people-one`・`people-in-call`・`people-large` | `tablet-people` |
| ホーム（`MissedCalls`・`OngoingCalls`・`CarLine` が出る） | `home-admin`・`home-member`・`home-member-call`・`home-member-missed`・`home-call-refused`・`home-member-car`（車の 1 行） ほか（[クライアント](client.md)） | `tablet-home`・`tablet-home-call`・`home-missed`・`home-car`（車の 1 行） ほか（[キオスク](kiosk.md)） |

部屋の一覧・ログインの画面・「設定」と管理の場面は [クライアント](client.md)、登録・ホーム・レール・「その他」の場面は [キオスク](kiosk.md)、届かない時の場面は [入口](entry.md) に並べてある。

## つながり

- [web の全体](README.md)（起動・`queries.ts` のフックの一覧・道で側を分ける `App.tsx`）
- [キオスク](kiosk.md)（`KioskApp`。ここの面を並べる・ホームの掲示板・「いまの様子」・暗い画面）・[クライアント](client.md)（`ClientApp`。ここの面を並べる・すぐ呼べるホーム・部屋の一覧・管理の面）・[入口](entry.md)（確かめている間・届かない時）
- [部品](ui.md)（見た目と側ごとの大きさ・`WebPage.tsx`（`PageHead`・`PageBand`・`PageSection`・`PageStage`・`PageFoot`・`PageBody`）・`LineList`・`Button`・`Callout`・`EmptyState`・`Plate`・`Status.tsx`。枠の `AppShell`・`WebShell` は、側が使う）
- [管理の操作](manage.md)（「キオスクのホーム」の「配置を変える」が、`home/widgets.tsx` の `WIDGETS` を使う）
- [通話](calls.md)（`useStartCall`・`StartCallDialog`・通話の画面・`ongoing.ts`・`reach.ts`）
- [カメラの映像](cameras.md)（`CameraStage`・`CameraView`・`PanTiltPad`）
- [合図の受け取り](realtime.md)（在席 `usePresence`・`useUserPresence`、`useConnectionLost`、`ConnectionNotice`）
- [地震の知らせ](alerts.md)・[サウンドパネル](sound-panel.md)（`SoundDialog` が置く `SoundPanel`）
- [画面を通した試験](e2e.md)
- api の側: [calls](../api/modules/calls.md)（続いている通話・不在着信）・[devices](../api/modules/devices.md)・[rooms](../api/modules/rooms.md)・[cameras](../api/modules/cameras.md)・[switches](../api/modules/switches.md)（照明・スイッチ）・[home](../api/modules/home.md)（配置・天気・ニュース・写真）・[auth](../api/modules/auth.md)（人の一覧）
- 「物と型」の表は [部品](ui.md)、画面を作る順番は [エージェントの道具](../operations/agents.md)、[開発計画](../plan.md)

## まだの事

**キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。作る順は 4 つ。→ [開発計画](../plan.md) の 9 章）。

- **1 つ目は済んだ**（2026-12-01）。側だけのファイルを、ここから `entry/`・`kiosk/`・`client/` へ移し、道を分けた。
- **2 つ目は済んだ**（2026-12-01〜02）。行き先を選ぶ所・行き先の型・「その他」・ホームの掲示板・「いまの様子」は `kiosk/` へ、管理だけが使う物は `client/` へ移した。`alerts/AlertProvider.tsx` は、キオスクの本物の知らせと、クライアントの管理者の「試す」の、両方を受け持つので、置き場所は、いまのまま（2026-12-02。作った側が決めた）。
- **3 つ目の、ここの分は済んだ**（2026-12-02）。一時は、部屋・カメラ・人の面を、側ごとに別に持った（クライアントは細い線の一覧＝2026-12-01、キオスクは大きなカード）。2026-12-02 に、キオスクの見た目をクライアントと同じ形にした時（利用者が頼んだ）、両方の側が、ここの 1 つの面を置く形にした。
- **`roomPlanOf` の `lampTablet`・`lampCamera`（息をする灯りを決める物）は、いま、画面が使っていない**（前のキオスクのカードが使っていた。試験だけが見ている）。
- **息をする灯りは、いま、どの画面でも動かない**（`index.css` の `@theme` が、`--animate-breathe: none` で止めている。灯りは点いたまま。前は、消した `src/web.css` が止めていた）。
- **画面に、見た目の class が残っている**（「画面は並べるだけ」の借り。触るファイルでは、増やさず、減らす）。数える道具（消したスキルの `visual-classes.sh`）は、2026-12-13 に無くなったので、`grep -c className apps/web/src/screens/*.tsx apps/web/src/screens/room/*.tsx` で見る（2026-12-13 は、`MissedCalls.tsx` 9・`Lists.tsx` 8・`OngoingCalls.tsx` 7・`room/SoundDialog.tsx` 5・`room/RoomStatusLine.tsx` 3・`CarLine.tsx` 1。`className` の数なので、並べ方だけの物も入る）。
- **「音を鳴らす」のダイアログ（`room/SoundDialog.tsx`）の、どこで鳴るかの 1 行は、型になっていない**（表札 `Plate` と字を、画面の中の class で並べている）。
- **車の 1 行の言葉（`carSinceShort`）と、出すかの決め方（`useCarStatus`）には、小さな試験が無い**（`screens/car.test.ts` は無い。確かめているのは、e2e の `car.spec.ts` だけ）。
- 通話の画面の借り（360×640 で 3 人より多い時・文字サイズ「大」の「出ない」）は [通話](calls.md)。
