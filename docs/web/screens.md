# 両方が使う面（`apps/web/src/screens/`）

> キオスク（壁のタブレット）とクライアント（スマホ・パソコン）の、両方の側が使う物（様子の決め方・人の一覧・続いている通話・出られなかった呼び出し）と、キオスクの面（部屋の一覧・部屋の面・カメラの面・人・「いまの様子」・ホームに置く面＝`home/`）。
> 行き先を選ぶ所と、行き先の型は、側ごとに別（キオスクは `kiosk/KioskNav.tsx`・`kiosk/place.ts`、クライアントは `client/ClientNav.tsx`・`client/place.ts`）。2026-12-01 に、側だけの物を `kiosk/`・`client/` へ、送り主が分かる前の物を `entry/` へ分けた。
> **2026-12-01 から、ここの「面」（部屋の一覧 `RoomIndex`・部屋の面 `RoomScreen`・カメラの面 `CameraScreen`・人 `PeopleTab`・ホームの掲示板・「いまの様子」）を置くのは、キオスクだけ。** クライアントは、同じ働きの面を、細い線の一覧の形で、自分で持つ（`client/ClientRooms.tsx`・`ClientRoom.tsx`・`ClientCamera.tsx`・`ClientPeople.tsx`。[クライアント](client.md)）。両方の側が使うのは、様子の決め方（`tabletStateOf`・`roomStatusOf`・`roomPlanOf`）・カメラの面の働き（`useCameraFace`）・人の一覧（`useOnlinePeople`）・「いまの通話」・出られなかった呼び出し・効果音を選ぶダイアログ・`Lists`。

## 役目

受け持つ事:

- キオスクのホームに置く面（`screens/home/`）。部屋の一覧・部屋の面・カメラの面（`screens/room/`）。「人」の面。
- 部屋・タブレットの「いまの様子」を、在席（合図）と続いている通話から決める事（`room/status.ts`・`room/tablet-state.ts`・`room/room-status.tsx`）と、部屋の面の並べる順と主役を決める事（`room/room-plan.ts`）。
- 出られなかった呼び出し・続いている通話・「いまの様子」の出し方。
- 部屋と端末の一覧を待つ・取れない時の出し方（`Lists.tsx`）。

受け持たない事:

- 画面の全体を組み立てる事（どの行き先に、どの面を置くか・どのダイアログを開くか）と、行き先を選ぶ所・行き先の型は、側ごとの `apps/web/src/kiosk/`（`KioskApp`・`KioskNav`・`place.ts`。[キオスク](kiosk.md)）と `apps/web/src/client/`（`ClientApp`・`ClientNav`・`place.ts`。[クライアント](client.md)）。ここの面は、props をもらって出すだけ。
- ログインの画面は `apps/web/src/client/`（[クライアント](client.md)）、タブレットの登録は `apps/web/src/kiosk/`（[キオスク](kiosk.md)）、送り主を確かめている間・api に届かない時の画面は `apps/web/src/entry/`（[入口](entry.md)）。
- クライアントのホーム（すぐ呼べる一覧）・「設定」の面・管理の面と、管理のダイアログは `apps/web/src/client/`（[クライアント](client.md)・[管理の操作](manage.md)）。
- 壁のタブレットだけの働き（暗くする・通話の音量・効果音を受ける・「その他」のダイアログ）は `apps/web/src/kiosk/`（[キオスク](kiosk.md)）。
- 見た目の型（色・角丸・影・字の大きさ）は `ui/`（[部品](ui.md)）。画面は並べるだけ、が決まり（守れていない所は「まだの事」）。
- 通話の画面（呼ばれた・話している・終わった）と「放送・まとめて呼ぶ」のダイアログは `calls/`（[通話](calls.md)）。面は、渡された `useStartCall()` で、始めるだけ。
- カメラの映像そのもの（`CameraView`）と首振りのボタン（`PanTiltPad`）は `cameras/`（[カメラの映像](cameras.md)）。
- 地震の知らせは `alerts/`（[地震の知らせ](alerts.md)）。効果音の並びは `sound-panel/`（[サウンドパネル](sound-panel.md)）。

## 中身

### `screens/`

側だけのファイルは、2026-12-01 に、`kiosk/`・`client/` へ移した: 組み立て（`KioskApp`・`ClientApp`）・`Manage`・ログインの画面・登録・暗い画面、行き先を選ぶ所（前の `Navigation.tsx` → `kiosk/KioskNav.tsx`）・行き先の型（前の `place.ts` → `kiosk/place.ts`）・「その他」（`MoreDialog.tsx` → `kiosk/`）・管理の部屋の組の様子（前の `room-parts.tsx` → `client/manage-parts.tsx`。部屋の絵のくぼみだけは `room/RoomWell.tsx`）。確かめている間・届かない時の `Status.tsx` は `entry/`。

| ファイル | すること |
| --- | --- |
| `Lists.tsx` | 部屋と端末の一覧を取り、そろったら中身を出す入れ物。待っている間（「読み込んでいます」と、うすいカードの形）と、取れなかった時（失敗の言葉と「もう一度試す」）をそろえる。`wrap` で、待つ・取れない時の物を包める（クライアントのホームが、面の余白を付ける） |
| `PeopleList.tsx` | キオスクの「人」の面（`PeopleTab`）・いま呼べる人（`useOnlinePeople`）と、その数（`useOnlinePeopleCount`）・呼ぶ時の印（`whereOf`）。後ろの 3 つは、クライアントも使う |
| `NowPanel.tsx` | 「いまの様子」（キオスクだけ）。ホームに置く面（`NowPanel`）と、1 行の札（`NowPill`。押すとダイアログ） |
| `OngoingCalls.tsx` | いま続いている通話と放送の並び（`OngoingCalls`。「参加する」。見出しの段は `heading` で選ぶ）。`useActivity`・`useOngoingSummary`・`ActivityChip`・`WhoText`・`ONGOING_TITLE`（「いまの通話」） |
| `MissedCalls.tsx` | 出られなかった呼び出しの知らせ（「呼び返す」「見ました」） |
| `when.ts`・`when.test.ts` | `whenOf`。「きょう 14:05」「きのう 9:12」「11月28日 9:12」 |

### `screens/home/`

| ファイル | すること |
| --- | --- |
| `HomeBoard.tsx` | キオスクのホームの盤（置くのは `kiosk/KioskApp.tsx` だけ）。管理者が決めた配置の通りに面を並べる。面を押すと、その面だけが広がる |
| `ClockWidget.tsx` | 時計と日付。上に、このタブレットの部屋の表札。型 `HomeOwner`（`{ roomName; deviceName }`） |
| `WeatherWidget.tsx` | 天気予報の面（きょうを大きく。面が高ければ、あす・あさって） |
| `WeatherDetail.tsx` | 広げた天気予報（日を選ぶ札と、時間ごとの予報の表） |
| `NewsWidget.tsx` | ニュースの面（1 つを大きく、12 秒ごとに次へ）と、広げた時の見出しの全部（フィードで絞る・押すと中身が開く） |
| `PhotoWidget.tsx` | 写真立て（決めた秒数ごとに次の写真。広げると、前へ・次へ） |
| `weather.ts`・`weather.test.ts` | 天気の番号（WMO）を言葉と絵の種類に直す（`skyOf`）・気温（`degrees`）・日の言葉（`dayLabel`・`nearDayLabel`）・時間ごとの予報（`japanHourKey`・`hoursOf`）・気温の棒（`barOf`）・`clockText` |
| `widgets.tsx` | `WIDGETS`（ホームに置ける物の名前・印・1 言。管理の「ホームの配置を変える」と同じ言葉）。面の形（`TILE`・`TILE_FOOT`・`TileHeading`・`TileNote`・`TileChoice`）は `ui/HomeTile.tsx` から出し直すだけ |

### `screens/room/`

| ファイル | すること |
| --- | --- |
| `RoomIndex.tsx` | 部屋の一覧（キオスクの狭い画面の「部屋」のタブ）。部屋ごとの行と、いちばん上の「放送・まとめて呼ぶ」。クライアントの部屋の一覧は、別（`client/ClientRooms.tsx`） |
| `RoomScreen.tsx` | キオスクの、1 つの部屋の面。表札・タブレットとカメラのカード・下の帯（「放送・まとめて呼ぶ」と「いまの様子」の札）。クライアントの部屋の面は、別（`client/ClientRoom.tsx`） |
| `TabletCard.tsx` | タブレット 1 台のカード（`ObjectCard`）。「呼ぶ」「音」 |
| `CameraCard.tsx` | カメラ 1 台のカード（`ObjectCard`）。「映す」 |
| `CameraScreen.tsx` | キオスクの、カメラの映像の面（部屋の面と入れ替わる）。映像・首振りの矢印・「元の向き」・「〈部屋〉を呼ぶ」。クライアントのカメラの面は、別（`client/ClientCamera.tsx`） |
| `use-camera-face.ts` | `useCameraFace`。カメラの面の働き（首振り・「元の向き」・その部屋を呼べるか・呼ぶ・うまくいかなかった事）。キオスクの `CameraScreen` と、クライアントの `ClientCamera` が、同じ物を使う |
| `SoundDialog.tsx` | 「音」で開くダイアログ「音を鳴らす」。どこで鳴るかと、`SoundPanel`。キオスクの部屋の面と、クライアントの部屋の面（`client/ClientRoom.tsx`）が開く |
| `device-pictures.tsx` | `TabletPicture`（画面に部屋の絵が出ているタブレット）・`FinderCorners`（カメラの、のぞき窓の四隅） |
| `RoomWell.tsx` | 部屋の絵のくぼみ（`RoomWell`。管理者が画像を入れた部屋は、その画像）。部屋の一覧の行と、`client/Manage.tsx` の部屋の組が使う |
| `room-status.tsx` | `useRoomStatus`（部屋ごとの様子。切れている間は、古い様子を言わない）・`RoomStatusLine`（様子の 1 行）。部屋の一覧の行と、キオスクのレール（`kiosk/KioskNav.tsx`）が使う |
| `status.ts`・`status.test.ts` | `roomStatusOf`。部屋の様子の 1 言を決める。React にもブラウザにも頼らない |
| `tablet-state.ts`・`tablet-state.test.ts` | `tabletStateOf`・`canSoundOf`・`callReasonOf`・`offlineSinceShort`。タブレット 1 台の様子と、押せない訳 |
| `room-plan.ts`・`room-plan.test.ts` | `roomPlanOf`。部屋の面の、タブレットの並べる順（自分が先頭）・「〈部屋〉 を呼ぶ」を出すか・主役（黄）はどれか・息をする灯りはどれか。React にもブラウザにも頼らない。キオスクの `RoomScreen` と、クライアントの `ClientRoom` が、同じ物を使う |

## 外との約束

### 側（`kiosk/`・`client/`）に出している物

`App.tsx` は、ここを直には使わない。使うのは、`kiosk/`（`KioskApp.tsx`・`KioskNav.tsx`）と `client/`（`ClientApp.tsx`・`ClientHome.tsx`・`ClientRooms.tsx`・`ClientRoom.tsx`・`ClientCamera.tsx`・`ClientPeople.tsx`・`rows.tsx`）。

| 物 | 場所 | 側ごとに違う props | 使う側 |
| --- | --- | --- | --- |
| `HomeBoard` | `home/HomeBoard.tsx` | `owner`（`{ roomName, deviceName }`）・`fit` | キオスクだけ |
| `WIDGETS` | `home/widgets.tsx` | — | クライアント（`client/manage/HomeLayoutDialog.tsx`。キオスクのホームと、同じ名前・同じ印にする） |
| `PeopleTab` | `PeopleList.tsx` | — | キオスクだけ（クライアントの「人」は `client/ClientPeople.tsx`） |
| `useOnlinePeopleCount` | `PeopleList.tsx` | `selfUserId`（クライアント。自分は数えない） | 両方 |
| `useOnlinePeople`・`whereOf` | `PeopleList.tsx` | — | クライアント（`ClientHome.tsx` の「つながっている人」・`ClientPeople.tsx`・`rows.tsx` の `PersonRow`） |
| `Lists` | `Lists.tsx` | `wrap`（クライアントのホームと、部屋の行き先） | 両方 |
| `MissedCalls`・`OngoingCalls`・`useActivity` | `MissedCalls.tsx`・`OngoingCalls.tsx` | `OngoingCalls` の `heading`（クライアントのホームと部屋の面は `"h2"`） | 両方（キオスクは、`HomeBoard`・`NowPanel` の中で） |
| `RoomIndex` | `room/RoomIndex.tsx` | `selfDeviceId`・`onBroadcast`（無ければ、ボタンを出さない） | キオスクだけ（狭い画面だけ。クライアントの部屋の一覧は `client/ClientRooms.tsx`） |
| `RoomScreen` | `room/RoomScreen.tsx` | `selfDeviceId`・`onBack`（狭い画面だけ） | キオスクだけ（クライアントの部屋の面は `client/ClientRoom.tsx`） |
| `CameraScreen` | `room/CameraScreen.tsx` | `selfDeviceId` | キオスクだけ（クライアントのカメラの面は `client/ClientCamera.tsx`） |
| `useCameraFace` | `room/use-camera-face.ts` | `selfDeviceId`（キオスク） | 両方 |
| `tabletStateOf`・`callReasonOf`・`canSoundOf`・`offlineSinceShort` | `room/tablet-state.ts` | — | 両方（クライアントのホームと部屋の面の行＝`client/rows.tsx` も、キオスクのカードと同じ決め方にする） |
| `roomPlanOf` | `room/room-plan.ts` | `selfDeviceId`（キオスク） | 両方（`RoomScreen` と `client/ClientRoom.tsx`） |
| `SoundDialog` | `room/SoundDialog.tsx` | — | 両方（クライアントは、`ClientRoom.tsx` の「音」） |
| `useRoomStatus` | `room/room-status.tsx` | `selfDeviceId`（キオスク） | 両方（キオスクは、`KioskNav.tsx` のレールと `RoomIndex`。クライアントは、`ClientRooms.tsx`） |
| `RoomStatusLine` | `room/room-status.tsx` | — | キオスクだけ（クライアントは、同じ言葉を、`client/rows.tsx` の `RoomRow` が、自分の形で出す） |
| `RoomWell` | `room/RoomWell.tsx` | — | ここの `RoomIndex` だけ（クライアントは、部屋の絵を置かない。管理者が入れた画像だけを、`ui/RoomPhoto.tsx` の `RoomThumb` で、小さく出す） |

どの面にも共通の props: `rooms`・`devices`・`cameras`（側が取った一覧）・`calling`（`useStartCall()`）・行き先を変える関数（`onOpen`・`onBack`・`onClose`・`onOpenCamera`）。

### 面どうしで使い回す物

- `OngoingCalls.tsx` の `useActivity()`（端末・人の id → `Activity | null`）: キオスクのレール・部屋の面・カメラの面・人・「いまの様子」・クライアントのホームと部屋の面の行・管理の行（`client/manage-parts.tsx` の `DeviceDetail`）が、同じ物で「通話中」を決める。サーバーとつながっていない間は、古い様子を出さない（いつも null）。
- `room/RoomWell.tsx` の `RoomWell`（部屋の絵のくぼみ）: 部屋の一覧（`room/RoomIndex.tsx`）。
- `home/widgets.tsx` の `WIDGETS`: `screens/` の外では、`client/manage/HomeLayoutDialog.tsx` だけが使う（ホームの画面と、同じ名前・同じ印にするため）。
- `home/weather.ts` の型 `Sky`: `ui/WeatherPicture.tsx` が使う。

### 行き先

行き先の型と覚え方は、側ごとに別の物（ここには無い）: キオスクは `kiosk/place.ts`（`Place`。[キオスク](kiosk.md)）、クライアントは `client/place.ts`（`ClientPlace`。[クライアント](client.md)）。どちらも、`sessionStorage` の `comu.place` に覚える。
ここの面は、行き先を知らない。側が、行き先から面を選び、行き先を変える関数（`onOpen`・`onBack`・`onClose`・`onOpenCamera`）を渡す。カメラの面は、行き先の `room` に `cameraId` が付いた時に、側が置く。

### e2e が頼っている名前（変える時は、先に `grep -rn "その文言" apps/web/e2e/*.ts`）

e2e は、役割と名前と文言で書いてある。画面の側で決めている名前のうち、主な物:

| 物 | 役割と名前 |
| --- | --- |
| 行き先を選ぶ所（側の物） | `navigation`「行き先」（キオスクのレール・下のタブも、クライアントの上の帯も、同じ名前） |
| 出られなかった呼び出し | `region`「出られなかった呼び出し」。中に「〈相手〉から 呼び出しがありました」（「から 呼び出しがありました」は、読み上げだけ） |
| いまの様子 | `region`「いまの様子」・`dialog`「いまの様子」・`region`「端末の様子」・`list`「端末」 |
| 広げた面 | `region`「〈面の名前〉（広げています）」・ボタン「〈面の名前〉を広げる」・「ホームに戻る」 |
| 部屋の面 | `list`「端末」・ボタン「「〈端末〉」を呼び出す」「「〈端末〉」で音を鳴らす」「カメラ「〈名前〉」を映す」「部屋「〈名前〉」を呼び出す」「部屋の一覧に戻る」 |
| 人 | ボタン「〈名前〉 さんを呼び出す」 |
| 続いている通話 | ボタン「〈誰と誰〉 の通話に参加する」 |

クライアントのホーム・「設定」・管理の名前は [クライアント](client.md)、「その他」と暗い画面の名前は [キオスク](kiosk.md)。

### `useStartCall()` に渡す「どこから始めたか」の印

通話を始める所は、`calling.start(where, request)`・`calling.join(where, callId)` に、自分の印を渡す。待っている印（`calling.pending === where`）と、断られた訳（`calling.failure?.where === where`）は、その印の所にだけ出る。

| 所 | `where` | 宛先 |
| --- | --- | --- |
| `TabletCard`（と、クライアントの `TabletRow`）の「呼ぶ」 | 端末の id | `{ type: "device", deviceId }` |
| `RoomScreen`（と `client/ClientRoom.tsx`）の「〈部屋〉 を呼ぶ」 | `room:<部屋の id>` | `{ type: "rooms", roomIds: [id] }` |
| `CameraScreen`（と `client/ClientCamera.tsx`）の「〈部屋〉 を呼ぶ」（`useCameraFace`） | `camera:<カメラの id>` | `{ type: "rooms", roomIds: [id] }` |
| `PeopleList`（と、クライアントの `PersonRow`）の「呼ぶ」 | `user:<人の id>` | `{ type: "user", userId }` |
| `MissedCalls` の「呼び返す」 | `missed-call` | かけてきた端末か人 |
| `OngoingCalls` の「参加する」 | `call:<通話の id>` | `join` |

`calling.busy`（かけている途中・通話の画面が出ている）の間は、どの「呼ぶ」も押せない。

## 動き

### 側ごとの形

ここの面は、2 つの側の、別々の枠の中に置かれる。枠と、行き先を選ぶ所は、側の物。

| | キオスク（`/kiosk`。`KioskApp`） | クライアント（`/ui`。`ClientApp`） |
| --- | --- | --- |
| 形 | 「のれん＋まど」（2026-11-30 に、利用者が決めた）。枠は `ui/Shell.tsx` の `AppShell` | 「ふつうの Web」（2026-12-01 に、利用者が頼んだ）。枠は `ui/WebPage.tsx` の `WebShell` |
| 行き先を選ぶ所 | 広い画面は左のレール、狭い画面は下のタブ（`kiosk/KioskNav.tsx`） | 上の帯（`client/ClientNav.tsx`。どの幅でも同じ） |
| 行き先 | ホーム・部屋（レールに 1 つずつ）・人。「その他」は、ダイアログ | ホーム・部屋・人・設定 |
| ホーム | `HomeBoard`（掲示板。時計・天気予報・ニュース・写真・いまの様子） | `client/ClientHome.tsx`（すぐ呼べる一覧。ここの `MissedCalls`・`OngoingCalls` を置く） |
| 部屋を開く | 広い画面は、レールの部屋を押す。狭い画面は、「部屋」のタブ → `RoomIndex` → 行を押す | 「部屋」→ `client/ClientRooms.tsx` → 行を押す（どの幅でも）。部屋の面の見出しの上の「部屋」で、一覧へ |
| 部屋の面 | `RoomScreen`（大きなカード。下の帯に「いまの様子」の札） | `client/ClientRoom.tsx`（細い線の一覧。見出しの下に「いまの通話」）。様子の言葉と、主役の決め方は、同じ（`tabletStateOf`・`roomPlanOf`） |
| つながっていない時の知らせ（`ConnectionNotice`） | ホームと、部屋の面の「いまの様子」の札の所 | 枠に 1 つ（上の帯のすぐ下。どの行き先でも） |
| 自分の印 | `selfDeviceId` を渡す。レール・部屋の一覧の、自分の部屋に「ここ」。部屋の面では、自分のカードが先頭で「この端末」（「呼ぶ」「音」は押せない。訳は「自分は呼べません」） | 無い |
| 「人」に出る人 | 全員 | 自分は出さない（`useOnlinePeople(userId)`） |
| 「放送・まとめて呼ぶ」（`onBroadcast`） | 端末が 2 台以上ある時（自分のほかにある時。`devices.length > 1`）だけ出る | 端末が 1 台でもあれば出る（`devices.length > 0`） |
| カメラの面 | `CameraScreen`（表札・「とじる」・下の段に主役） | `client/ClientCamera.tsx`（見出しの上の「〈部屋〉」で戻る。主役は、見出しの右）。働きと映像の窓は、同じ（`useCameraFace`・`cameras/CameraStage.tsx`） |
| 人の面 | `PeopleTab`（カード） | `client/ClientPeople.tsx`（細い線の行。自分は出さない） |
| 部屋が無い時の案内 | 出さない | 出す（`ClientRooms` の `empty`。言葉は [クライアント](client.md)） |
| 見た目 | キオスクの見た目（ぷっくりしたボタン・丸い角・大きなカード・絵と表札） | 「ふつうの Web」（細い線で区切った段と一覧。絵と表札は、置かない。[部品](ui.md) の「クライアントの見た目」） |

側が足す働き（ここの面には、関わらない）:

| | キオスク | クライアント |
| --- | --- | --- |
| 「設定」の面・管理のダイアログ | 無い | ある（管理は、管理者だけ。[クライアント](client.md)・[管理の操作](manage.md)） |
| 暗くする・新しい画面で読み込み直す・効果音を受ける・通話の音量 | する（[キオスク](kiosk.md)） | しない |
| 押した時の音 | 端末ごとの設定 `tapSound`（無ければ鳴らす。通話の間は鳴らさない） | 鳴らさない（キオスクだけの物。利用者が決めた。2026-12-01） |
| 地震の知らせ | 出る（api が、端末にだけ送る。[地震の知らせ](alerts.md)） | 出ない（管理の、設定のダイアログの「試す」だけ） |

```mermaid
flowchart LR
  rooms["部屋の一覧<br/>RoomIndex（キオスク）<br/>ClientRooms（クライアント）"]
  room["部屋の面<br/>RoomScreen（キオスク）<br/>ClientRoom（クライアント）"]
  camera["カメラの面<br/>CameraScreen（キオスク）<br/>ClientCamera（クライアント）"]
  people["人<br/>PeopleTab（キオスク）<br/>ClientPeople（クライアント）"]
  rooms -- "行を押す" --> room
  room -- "戻る（キオスクは、onBack がある時）" --> rooms
  room -- "映す" --> camera
  camera -- "とじる／〈部屋〉を呼ぶ" --> room
  start["放送・まとめて呼ぶ<br/>StartCallDialog（ダイアログ。側が開く）"]
  rooms -.-> start
  room -.-> start
  camera -. "ほかの部屋に知らせる" .-> start
```

### キオスクの枠の中での事

- 行き先を選び直すと、`AppShell` の `page`（`placeKey`）が変わり、中身の面が、下からふわっと出直す（`animate-page`）。
- ホームだけは、広くて背のある画面（`useRoomy()`＝幅 64rem 以上 かつ 高さ 36rem 以上）で、`fit` になる: 見えている広さにぴったり収め、送らない。レールが出る幅（48rem）と、`fit` になる幅（64rem）は違う。その間の幅では、レールがあり、ホームは縦に積む。
- 地震情報の帯が出ている間は、`AppShell` が、帯の高さ（`--alert-space`）の分だけ、全体を下げる。

### キオスクのホーム: `HomeBoard`

置くのは、キオスクだけ（`kiosk/KioskApp.tsx`）。クライアントのホームは、掲示板にしない（`client/ClientHome.tsx`。[クライアント](client.md)）。

使うフック: `useHome()`（配置・設定・写真の一覧）。面ごとに `useWeather`・`useNews`・`useHomePhoto`。

- 配置（`home.layout`）は、管理者が決める。`@comu/shared` の `knownHomeWidgets` で、この画面が知っている種類（`clock`・`weather`・`news`・`photos`・`now`）だけを使う（新しい api が、知らない物を足していても、壊れない）。
- `fit`（広い画面）: 12 列 × 8 行（`HOME_GRID`）のます目に、配置の通りに置く。送らずに全部が見える。
- 狭い画面: 上にある物から（同じ高さなら左から）、縦に積む。面の高さは決まっている（時計 `h-56`・天気 `h-112`・ニュース `h-80`・写真は 4:3）。「いまの様子」の面は出さず、いちばん上に 1 行の札（`NowPill`）で出す。
- いちばん上に、出られなかった呼び出し（`MissedCalls`。無ければ何も出ない。クライアントのホームも、同じ物を、いちばん上に置く）。
- 「いまの様子」を置いていない配置でも、サーバーとつながっていない知らせ（`ConnectionNotice`）は出す。
- 面は、順に弾んで出る（90ms ずつ遅れる。`animate-spring-in`）。

面を広げる:

- 面のどこかを押すと、その面だけが、ホームいっぱいに広がる（レール・下のタブは、そのまま）。見出しは `region`「〈名前〉（広げています）」、上に「ホームに戻る」。Esc でも戻る（ダイアログが前に出ている時の Esc は、そちらの物）。
- 面の中のボタン・リンク・入力（「参加する」など）を押した時は、広げない（その物の働きをする）。
- キーボードと読み上げには、面の中に「〈名前〉を広げる」のボタンがある（フォーカスが来た時だけ見える）。キーボードで広げて戻った時は、元の面のボタンにフォーカスを戻す。
- 狭い画面では、広げる前に送ってあった所を覚え、戻った時に、同じ所へ戻す。広げた面は、見えている高さを、ほぼ使い切る（入りきらない分は、面の中で送る）。
- 管理者が、広げている面を配置から外した時は、元の配置に戻る。
- タブレットが暗くなった時は、広げていた面も、元の配置に戻る（`kiosk/KioskApp.tsx` が `HomeBoard` の `key` を変える）。

様子:

| 様子 | 出る物 |
| --- | --- |
| 取っている間 | 「読み込んでいます」 |
| 取れなかった | 失敗の言葉と「もう一度試す」 |
| 何も置いていない | 「ホームに、まだ何も置いていません」「管理者が、時計や天気予報を置くと、ここに出ます。」 |

面ごと（`full` は、広げた時）:

| 面 | ふつうの時 | 広げた時 | まだ出せない時 |
| --- | --- | --- | --- |
| 時計（`ClockWidget`） | カードにせず、地の上に大きな数字。字の大きさは、面の幅と高さで決まる（`cqw`・`cqh`）。分が変わると数字がめくれ、「:」が点滅する。下に「11 月 30 日（月）」の形の日付 | まん中に寄せる | — |
| 天気予報（`WeatherWidget`） | 「〈場所〉の天気」（場所は、HA の天気の名前）。絵・いまの気温・天気の言葉、きょうの最高 / 最低・「雨 N%」。面が高い時だけ、あす・あさって | `WeatherDetail`: いまの天気、日を選ぶ札（きょうから 4 日）、選んだ日の時間ごとの表（時刻・天気・気温と棒・雨の確率・雨の量（mm）・風（m/秒））。きょうは、いまの時間から先だけ。横に入りきらない分は、表を横に送る。下に、日の出・日の入りと「Home Assistant の予報（〈いつ〉に取りました）」。見出しの横に「Home Assistant」 | 出どころを選んでいない:「天気予報は、まだ出していません」「管理者が天気を選ぶと、ここに出ます。」。取れない:「いまは、天気予報を取れません」「しばらくすると、もう一度取りに行きます。」 |
| ニュース（`NewsWidget`） | 1 つを大きく（2 行まで。面が高ければ 3 行）。12 秒ごとに次へ。下に、続きの見出しを 2 つまで。右上に出どころの名前 | 見出しの全部。上の札で、フィードを絞れる（「すべて」と、フィードの名前。札の組の名前は「分野で絞る」）。見出しを押すと、その下に中身が開く（1 度に 1 つ）: いつの記事かと、「同じ出来事を、ほかの所は、こう伝えています」 | フィードを選んでいない:「ニュースは、まだ出していません」「管理者がニュースを選ぶと、ここに出ます。」。選んだが、見出しがまだ 1 つも届いていない:「見出しは、まだ届いていません」「新しい記事が届くと、ここに出ます。」。取れない:「いまは、ニュースを取れません」 |
| 写真（`PhotoWidget`） | 決めた秒数（`settings.photoSeconds`）ごとに、次の写真が、前の写真の上にゆっくり現れる。面いっぱいに切り取る。次の写真は、先に読んでおく | 切り取らずに全体を出す。2 枚以上あれば「前へ」「N / M」「次へ」（自分で送ると、次に替わるまでの時間を数え直す） | 「写真は、まだありません」（管理者には「「管理」の「写真を入れる」から、好きな写真を入れられます。」） |
| いまの様子（`NowPanel`） | 続いている通話（「参加する」）。無ければ、うすい電話の絵と「通話は ありません」。下に「つながっている端末」と「N / M 台」 | 左に通話、右に端末の 1 台ずつの様子 | — |

- 天気とニュースは、管理者が選ぶまで取りに行かない。`chosen`（`settings.weatherSource` が `null` でない・`settings.newsSources.length > 0`）が true の時だけ、フックを `enabled` にする。
- ニュースの見出しは、Home Assistant のフィード（feedreader）から届いた物を、api が覚えてある物（右上の出どころは「Home Assistant」）。新しい見出しが届くと、`home` の `changed` で取り直す。
- ニュースの記事のページは開かない（壁のタブレットで、外のページは開かない）。出すのは見出しと、同じ出来事のほかの見出し（Google ニュースのフィードが、説明に並べている物）だけ。
- 天気の言葉と絵は、画面が決める（`weather.ts` の `SKIES`）。知らない番号は、くもりの絵で「—」。
- 時間ごとの予報は、日本の時計（UTC+9）で比べる（`japanHourKey`）。端末の時計の地域には頼らない。

### 出られなかった呼び出し: `MissedCalls`

使うフック: `useMissedCalls()`・`useDevices()`・`useDismissMissedCalls()`。

- ホームのいちばん上に出す。無ければ、何も出さない。面は `ui/Callout.tsx`（`tone="sun"`。電話の印が揺れる）。
- 見出し「出られなかった呼び出し」。その下に、いちばん新しい 1 件の相手（端末からなら部屋の表札、人からなら「〈名前〉 さん」）と、いつか（`whenOf`）。ほかにもあれば「・ほかに N 件」。
- 「呼び返す」（黄）: かけてきた端末か人を呼ぶ。呼び始められたら、知らせを片付ける。かけてきた端末が、もう一覧に無ければ、ボタンを出さない。
- 「見ました」: `latest.at`（いちばん新しい 1 件の時）までを片付ける。その後に来た物は残る。
- 片付けは、サーバーが覚える（`POST /api/calls/missed/dismiss`）。同じ人のほかの画面からも消える。画面は、返事を待たずに消す。
- 呼び返して断られた時: 出られる端末が無い（`nobody_reachable`）・相手が無い（`target_not_found`）は「いまは つながりません。あとで もう一度 呼んでください。」、ほかは `errorMessage`。
- 何を不在着信に数えるかは api が決める（[calls](../api/modules/calls.md)）。

### いまの様子: `NowPanel`・`NowPill`・`OngoingCalls`

使うフック: `useRooms()`・`useDevices()`・`useOngoingCalls()`・`useMe()`、合図の `usePresence()`・`useConnectionLost()`。

出し方は 3 つ:

| 出し方 | 所 | 中身 |
| --- | --- | --- |
| `NowPanel`（面） | キオスクのホーム（広い画面） | 続いている通話と、つながっている台数。広げると、端末ごとの様子 |
| `NowPill`（1 行の札。`ui/StatusPill.tsx`） | キオスクの部屋の面の下の帯・キオスクの狭い画面のホームのいちばん上（クライアントには無い） | 通話があれば、灯りと「キッチン と はるか」と札（「通話中」）。ほかにもあれば「ほか N」。無ければ「通話は ありません」。押すと、ダイアログ「いまの様子」が開く |
| ダイアログ「いまの様子」（`NowDetail`） | `NowPill` を押した先 | つながらない知らせ・続いている通話（「参加する」）・「つながっている端末」と台数・端末ごとの行 |

- 端末の行（`ListRow`）: 名前・部屋の表札・様子。つながっている端末が上。様子の言葉は「つながっています」「つながっていません」「いまは分かりません」。通話の途中の端末は、代わりに、していること（「通話中」「呼び出し中」「放送中」の札）。開いた直後（サーバーに聞いている間）は、何も言わない。
- 台数: 「N / M 台」。数字は、変わる時にめくれる。サーバーとつながっていない間は「–」（読み上げは「M 台のうち、何台つながっているかは分かりません」）。
- **サーバーとつながっていない間は、古い様子を見せない。** `NowPill` は、札の代わりに `ConnectionNotice`（「サーバーとつながっていません。つなぎ直しています。」）を出す。続いている通話は、空として扱う（`useShownCalls`）。
- 通話の画面が出たら（「参加する」で入った時など）、開いていたダイアログは閉じる。

続いている通話（`OngoingCalls`。面は `Callout` の `tone="lamp"`）:

- 1 件ごとに、誰が、どことつないでいるか（`calls/ongoing.ts` の `describeOngoing`。「キッチン と はるか」）と、していることの札。つなぎの言葉（「と」「から」「へ」）は、うすい字にし、名前の途中では折り返さない（`WhoText`）。
- 「参加する」（緑。`variant="answer"`）: 途中から入れる通話（`joinableBy` が `yes`）にだけ出す。放送と、まだ誰も出ていない通話には、入れない。
- 同じ人が、ほかの画面で、もう入っている時（`inside`。人だけ）: 「あなたも、この通話に入っています。」
- 入ろうとして、もう終わっていた時（`call_ended`・`call_not_found`）: 「この通話は、もう終わりました。」
- 息をする灯り（`breathe`）は、ホームの面の、いちばん上の通話にだけ。

### 部屋の様子の決め方

部屋の 1 言（`room/status.ts` の `roomStatusOf`。キオスクのレールの項目と、部屋の一覧の行で同じ）。上から順に決まる:

| 順 | 条件 | 種類 | 出る物（`RoomStatusLine`） |
| --- | --- | --- | --- |
| 1 | 部屋の端末が、通話・呼び出し・放送の途中 | `activity` | 札「通話中」「呼び出し中」「放送中」 |
| 2 | この画面のタブレットの部屋 | `self` | 札「ここ」 |
| 3 | タブレットが無く、カメラがある | `camera` | カメラの印と「カメラ」 |
| 4 | 何も無い | `empty` | 「端末なし」 |
| 5 | つながっているタブレットがある | `callable` | 点いた灯りと「呼べる」 |
| 6 | どれかの在席が、まだ分からない | `unknown` | 「分からない」 |
| 7 | どれもつながっていない | `offline` | 消えた灯りと「つながらない」（行は薄くなる） |

`useRoomStatus`（`room/room-status.tsx`）が、もう 1 つ足す: サーバーとつながっていない間（`useConnectionLost()`）は、`self`・`camera`・`empty` のほかを、全部 `unknown` にする（通話や「呼べる」は、古いかもしれないので言わない）。

タブレット 1 台の様子（`room/tablet-state.ts` の `tabletStateOf`。キオスクの部屋の面のカードと、クライアントのホーム・部屋の面の行）。上から順に:

| 順 | 条件 | 種類 | 大きな 1 言 | 「呼ぶ」 | 「音」 | 訳（`callReasonOf`） |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | この画面のタブレット自身 | `self` | 札「この端末」 | 押せない | 押せない | 自分は呼べません |
| 2 | サーバーとつながっていない | `unknown` | 「分からない」 | 押せない | 押せない | 言わない（キオスクは下の帯、クライアントは上の帯の下に、つながらない知らせが出る） |
| 3 | 通話・呼び出し・放送の途中 | `activity` | 札「通話中」など | 押せない | 押せる | 終わると、呼べます |
| 4 | つながっている | `callable` | 灯りと「呼べる」 | 押せる | 押せる | — |
| 5 | つながっていない | `offline` | 「つながらない」と、いつから（`offlineSinceShort`） | 押せない | 押せない | つながると、呼べます |
| 6 | まだ分からない（開いた直後） | `waiting` | 何も言わない | 押せない | 押せない | — |

- `offlineSinceShort`: 今日なら「18:40 から」、「昨日から」「3 日前から」、7 日より前は「11月2日から」。1 度もつながっていない端末は、言わない。
- 効果音は、通話の途中のタブレットでも鳴らせる。
- 押せない時も、ボタンは同じ所に置いたまま押せなくし、訳を言葉で言う（決まり）。

管理の面（`client/Manage.tsx`。[クライアント](client.md)）の、部屋の組の様子（`client/manage-parts.tsx` の `useRoomState`）は、別の決め方: 端末が無ければ `offline`、どれかがつながっていれば `online`、分からない物があれば `unknown`、ほかは `offline`。表札の灯り（`ROOM_LAMP`）と、言葉（`ReachLine`:「いま、つながります」「いまは、つながりません」「いまは、分かりません」）で出す。

### 部屋の一覧: `RoomIndex`（キオスクの狭い画面の「部屋」のタブ）

- 見出し「部屋」。いちばん上に、黄の「放送・まとめて呼ぶ」（`onBroadcast` が渡された時だけ）。
- 部屋ごとの行（`ListRow`。`tone="surface"`）: 部屋の絵（`RoomWell`。管理者が画像を入れた部屋は、その画像）・表札・いまの様子（`RoomStatusLine`）。押すと、その部屋の面が開く。
- つながらない・分からない・端末なしの部屋の行は、形は同じまま、薄くなる（`off`）。
- 部屋が 1 つも無い時: 何も並ばない（案内は出さない。端末は部屋に属するので、キオスクでは、ふつうは起きない。クライアントの部屋の一覧＝`client/ClientRooms.tsx` は、案内を出す）。

### 部屋の面: `RoomScreen`（キオスク）

キオスクだけの面（2026-12-01 から。クライアントの部屋の面は、細い線の一覧＝`client/ClientRoom.tsx`。[クライアント](client.md)）。

使う物: `usePresence()`・`useActivity()`・`useConnectionLost()`・`useStartCall()`（渡される）。一覧は、`Lists` が取った物を、`KioskApp` が部屋で絞って渡す。並べる順・主役・息をする灯りは、`roomPlanOf`（`room/room-plan.ts`）が決める。

- 上: 部屋の表札（`Plate size="hero"`）。`onBack` が渡された時（狭い画面だけ）は、左に「部屋」（一覧へ戻る）。
- 中: 端末ごとのカード（`list`「端末」）。タブレット（`TabletCard`）が先、カメラ（`CameraCard`）が後。この画面のタブレット自身は、先頭。1 枚だけなら横に広く（`wide`）、何枚もあれば、広い画面では、ます目（1 枚 22rem 以上）に並べる。スマホは縦に積む。
- 下の帯: 「放送・まとめて呼ぶ」（白いボタン）と、「いまの様子」の札（`NowPill`）。広い画面では、送っても下に付いたまま。文字サイズ「大」では、帯が 2 段になってカードを隠すので、付けたままにしない（`large-text:static!`）。
- 端末もカメラも無い部屋:「この部屋には、まだ端末がありません」。

黄の主役は、1 つの面に 1 つ（`roomPlanOf`。クライアントの部屋の面も、同じ決め方）:

| 部屋の様子 | 黄のボタン |
| --- | --- |
| 呼べるタブレットが 1 台だけ | そのカードの「呼ぶ」 |
| 呼べるタブレットが 2 台以上 | 見出しの横の「〈部屋〉 を呼ぶ」（部屋のタブレットの全部が鳴る）。カードの「呼ぶ」は白 |
| タブレットが無く、カメラがある | 映せる最初のカメラの「映す」 |

息をする灯りも 1 つだけ: 呼べる最初のタブレット。無ければ、映せる最初のカメラ。

タブレットのカード（`TabletCard`）:

- 絵（`TabletPicture`。画面に、置いてある部屋の絵。つながっていない間は、画面が消えたように暗い）・名前・いまの様子の大きな 1 言・訳。
- 「呼ぶ」: そのタブレット 1 台だけを呼ぶ。押すと、すぐに「呼んでいます」に変わる（通話の画面が出るまでの間）。断られた訳は、カードの中に出る（`errorMessage`）。
- 「音」: ダイアログ「音を鳴らす」（`SoundDialog`）を開く。どこで鳴るか（部屋の表札と「〈名前〉 で鳴ります」）と、効果音の並び（`SoundPanel`）。続けて鳴らせるように、鳴らしても閉じない。

カメラのカード（`CameraCard`）:

- 絵（のぞき窓の中のカメラ）・名前・「映せる」（首振りできるカメラは、札「首振り」を添える）か「映せない」。
- 「映す」: 部屋の面が、カメラの面に替わる（行き先に `cameraId` が付く）。映せない間（`camera.available` が false）は、押せない。

### カメラの面: `CameraScreen`（キオスク）

使うフック: `useCameraFace`（`room/use-camera-face.ts`。首振り＝`usePanTiltCamera()`・「元の向き」・その部屋を呼ぶ・うまくいかなかった事。クライアントのカメラの面＝`client/ClientCamera.tsx` も、同じ物を使う）。映像と十字のボタンは `cameras/CameraStage.tsx`。

- 側の行き先は `{ kind: "room", roomId, cameraId }`。キオスクのレールでは、その部屋が選ばれたまま（クライアントの上の帯は、「部屋」）。読み込み直しても、カメラの面に戻る。カメラが消えた・ほかの部屋へ移った時は、部屋の面が出る。
- 見出し: 部屋の表札・カメラの名前・「首振り」の印（首振りできるカメラ）。右に「とじる」（部屋の面へ戻る）。
- 映像: 入る限り大きく（16:9。見出しと下の段を除いた高さに合わせる）。
- 首振りのボタン（`PanTiltPad`。`camera.panTilt` の時。ぷっくりした丸いボタンが 4 つ）: 広い所では、映像の 4 つの辺のまん中に、1 つずつ重ねる（4.75rem。向けたい側の辺を押す。前の、右下の丸い暗い台は、無くした。2026-12-02）。狭い所では、映像の下に、十字に並べる。押すと、矢印と映像が、その向きへ少し寄って戻る（0.45rem。根の字の大きさに合わせる）。
- 「元の向き」（`camera.panTilt && camera.panTiltHome` の時）: `direction: "home"` で、真ん中へ戻す。映せない間と、動かしている間は、押せない。
- 下の段: 「音は聞こえません」。動かすのに失敗した時・呼ぶのに失敗した時は、その訳に替わる。
- いちばんしてほしい事（黄）を 1 つ:
  - その部屋に、呼べるタブレット（この端末のほかで、つながっていて、通話の途中でない）があれば「〈部屋〉 を呼ぶ」。始まったら、カメラの面を閉じる（映像は止め、通話が終わったら、部屋の面に戻る）。
  - 無ければ「ほかの部屋に知らせる」（「放送・まとめて呼ぶ」のダイアログを開く。`onBroadcast` がある時だけ）。
- 見られるのは、部屋を見られる人と端末の全部（管理者に限らない）。

### 人: `PeopleTab`（`PeopleList.tsx`。キオスク）

使うフック: `usePeople()`、合図の `useUserPresence()`、`useActivity()`。

- 見出し「つながっている人」。いま comu を開いている人（ログインして、画面を開いている利用者）のカード（`ObjectCard`。`window={false}`）が並ぶ。人は、画面を開いている間だけ呼べるので、開いている人だけを出す。クライアントの「人」は、別の面（`client/ClientPeople.tsx`。細い線の行。自分は出さない。様子・訳・主役の決め方は、下と同じ）。
- カード: 絵・「〈名前〉 さん」・様子・「呼ぶ」（読み上げは「〈名前〉 さんを呼び出す」）。

| 様子 | 1 言 | 「呼ぶ」 | 訳 |
| --- | --- | --- | --- |
| 開いていて、通話していない | 灯りと「呼べる」 | 押せる | — |
| 通話の途中 | 札「通話中」など | 押せない | 終わると、呼べます |
| かけて断られた後、いなくなった | 「つながらない」 | 押せない | つながると、呼べます |

- 黄の「呼ぶ」は、呼べる人が 1 人の時だけ（2 人以上いる時は、どれも白）。
- かけて断られた相手は、いなくなっていても、訳を読めるように、並びに残す。出られる画面が無い時（`nobody_reachable`）は「〈名前〉 さんは、いま出られません。」。
- 誰もいない時:「いまは、誰もつながっていません」「スマホやパソコンで comu を開くと、ここに出ます。」。
- 人の数（`useOnlinePeopleCount`）は、側の、行き先を選ぶ所に出る: キオスクのレールの「人」の 1 言（「いま N 人」「いません」）と、下のタブの肩の数。クライアントの上の帯の「人」の横の数（いる時だけ）。

### 一覧を待つ・取れない: `Lists`

`useRooms()` と `useDevices()` の両方がそろったら、中身（関数の `children`）を出す。部屋の行き先（両方の側）と、クライアントのホーム・「設定」の管理が使う。

- 待っている間:「読み込んでいます」と、これから並ぶカードの場所のうすい形（スマホでは 1 枚だけ。取れた時に、画面が大きく動かないように）。
- 取れなかった時: 失敗の言葉と「もう一度試す」（両方を取り直す）。
- キオスクのホーム（`HomeBoard`）と「人」は、`Lists` を通さない（自分で取る）。
- `wrap`: 待っている間・取れなかった時の物を、包む関数（クライアントのホームと部屋の行き先が、面の余白＝`PageBody` を付ける。中身がそろった時には、使わない）。

## 決まりと、その訳

- **画面は並べるだけ。** 見た目（色・角丸・影・枠・字の大きさ）は `ui/` の型に置く。画面に `function 〇〇Card` を作りたくなったら、型が足りない合図（スキル `comu-screen`。[型の表](../../.claude/skills/comu-screen/references/patterns.md)）。同じ種類の物が、画面ごとに違う形になるのを防ぐ。
- **黄（はちみつ）は、1 つの面に 1 つ。** 部屋の面・人の面・カメラの面は、どのボタンを黄にするかを、様子から決めている（`honey`・`primary`）。黄を足す時は、その決め方に入れる。
- **息をする灯りは、その面でいちばん大事な様子の 1 つだけ**（`breathe`）。くり返す動きは、1 画面に 3 つまで。
- **押せない時は、同じ所に置いたまま押せなくし、訳を言葉で言う。** ボタンを消すと、どこにあったかが分からなくなる。
- **色だけで伝えない。** 様子は、灯り（形）と言葉の両方で出す。
- **サーバーとつながっていない間は、古い様子を言わない**（「呼べる」「通話中」を出さず、「分からない」にする）。古い「呼べる」を信じて押すと、つながらない。
- **様子の言葉は `status-words.ts`（`STATUS_WORDS`）と `calls/ongoing.ts`（`ACTIVITY_WORDS`）から。** 文で言う所（訳・知らせ）は「です・ます」で、その所に書く。
- **言葉は、家族だけが使う物のようには書かない**（「ほかの人が…」のように、誰が使っても通じる言い方）。説明の文は置かない（短い 1 行まで）。
- **様子を決める所は、React にもブラウザにも頼らない関数にする**（`room/status.ts`・`room/tablet-state.ts`・`home/weather.ts`・`when.ts`）。隣の `*.test.ts` で確かめられる。
- **行き先は URL に出さず、`sessionStorage` に覚える。** 壁のタブレットは、読み込み直しても（新しい画面が出た時）、同じ所に戻る。アプリを開き直すと、ホームから。
- **側だけの物は、ここに置かない。** 壁のタブレットだけの働き・行き先を選ぶ所・「その他」は `kiosk/`、人の画面だけの物（ログイン・すぐ呼べるホーム・設定・管理・上の帯）は `client/`、送り主が分かる前の画面は `entry/`。ここに置くのは、両方の側が使う面（`home/` だけは、キオスクのホームの面。「まだの事」）。
- **向きは、側 → `screens/` → `ui/`。** `screens/` の物は、`kiosk/`・`client/`・`entry/` を import しない（いま、1 つも無い）。側ごとに変わる所は、props でもらう。
- **小さいスマホ（360×640）から組む。** class は、何も付けない物がスマホ、`md:` から広い画面。文字サイズ「大」でも確かめる（`large-text:` は、根の字が大きい時だけ効く）。
- **ここの面（`RoomIndex`・`RoomScreen`・`CameraScreen`・`PeopleTab`・`NowPanel`・`home/`）は、キオスクの見た目だけで出る。** 2 つの見た目で出るのは、両方の側が置く物（`OngoingCalls`・`MissedCalls`・`SoundDialog`・`Lists` の待っている間）と、`ui/` の部品。そこに、見た目の class を書くと、片方の側で浮く。触ったら、両方の側の写真で確かめる。

踏みやすい穴:

- `HomeBoard` が送る所は、窓ではなく `main`（`AppShell` の中身の所）。`document.querySelector("main")` で取っている。枠を変える時は、ここも見る。
- ホームの面は、面の全部が押せる `div`（`data-pressable`）。中にボタンを足すと、`INTERACTIVE`（`button, a, input, select, summary, label`）に当たる物は広げずに済むが、ほかの要素で押す所を作ると、押した時に面が広がる。
- `RoomIndex` の行の「ここ」の札を表札の色にするために、`data-selected` と `group` を付けた入れ物で包んでいる（`RailChip` の `group-data-selected:`）。
- 部屋の様子（キオスクのレール・部屋の一覧）と、管理の部屋の組の様子は、決め方も言葉も違う（「呼べる／つながらない」と「いま、つながります／いまは、つながりません」）。後ろの言葉は、e2e が見ているので、まだそろえていない。
- 面の props の多くは、省ける（`selfDeviceId`・`onBack`・`onBroadcast`）。`roomPlanOf` の `selfDeviceId` も同じ（渡さなければ、「この端末」は無い）。渡し忘れても、型の検査は通り、「ここ」や「戻る」の無い形で出る。

## 試験

小さな試験（`bun run test`。`apps/web` で `bun test src`）:

| ファイル | 確かめる事 |
| --- | --- |
| `screens/when.test.ts` | きょう・きのうは言葉で、それより前は日付で言う |
| `screens/room/status.test.ts` | 通話している端末がある部屋は、先に、していることを言う。自分の部屋は「ここ」。つながっていれば「呼べる」、無ければ「つながらない」。タブレットの無い部屋は「カメラ」か「端末なし」 |
| `screens/room/tablet-state.test.ts` | 「この端末」が先。切れている間は古い様子を言わない。通話の途中は呼べないが、音は鳴らせる。つながらなくなった時の言い方 |
| `screens/room/room-plan.test.ts` | 自分のタブレットが先頭。呼べるタブレットが 1 台なら、その「呼ぶ」が主役。2 台からは「〈部屋〉 を呼ぶ」が出て、行の主役は無い。タブレットが無ければ、映せる最初のカメラが主役。切れている間は、主役も灯りも無い |
| `screens/home/weather.test.ts` | 天気の番号を言葉と絵に直す（知らない番号でも止まらない）。気温は整数（-0 と言わない）。日の言葉。日本の時計で、いまから先だけ。気温の棒 |

画面を通した試験（`bun run e2e`。[画面を通した試験](e2e.md)）:

| spec | 確かめる画面 |
| --- | --- |
| `access.spec.ts` | 管理者でない人も、一覧を見られる・部屋が無い時の案内（ホームと「部屋」）。ログインの画面は [クライアント](client.md)、登録は [キオスク](kiosk.md) |
| `shell.spec.ts` | 行き先を行き来する（クライアントの上の帯・キオスクのレール）・読み込み直しても同じ行き先・部屋の一覧と「戻る」・文字サイズ「大」・画面の色・色合い・「いまの様子」（キオスクのホームには面で、部屋の面では、札を押すと、端末ごとの様子） |
| `home.spec.ts` | キオスクのホームが、送らずに見える・クライアントのホームには掲示板を出さない・天気とニュース・配置・面を広げる・写真・押した時の音（キオスクだけ）・地震の知らせ |
| `client-home.spec.ts` | クライアントのホームの行（ここの `tabletStateOf`・`OngoingCalls`・`MissedCalls`・`useOnlinePeople` を使う）。→ [クライアント](client.md) |
| `ongoing.spec.ts` | 続いている通話が、どの画面にも出る・「参加する」・放送には入れない |
| `calls.spec.ts` | 部屋の面から呼ぶ・出られなかった呼び出し（「見ました」「呼び返す」）ほか、通話の全部 |
| `people.spec.ts` | 「人」の面から呼ぶ・人から人へ・同じ人の 2 つの画面 |
| `cameras.spec.ts` | 部屋の面のカメラ・「映す」・首振り・元の向き |
| `sound-panel.spec.ts` | 「音」から鳴らす |
| `realtime.spec.ts` | 灯りが点く・消える、ほかの画面にすぐ出る、端末を削除されると登録の番号へ戻る、つながらない知らせ |
| `tablet-app.spec.ts` | アプリの中のタブレットの画面（`expectTabletHome`: 行き先があり、「その他」に、「この端末」と名前が出る）。暗い画面などは [キオスク](kiosk.md) |

e2e の `login`・`openTablet` は、ホームが出た所で終わる。部屋・人・管理・その他へは、`e2e/support.ts` の `openRoom`・`openRooms`・`openPeople`・`openManage`・`openMore` で進む（helper が、道で側を見分ける。キオスクは、広い画面はレール、狭い画面は下のタブ。クライアントは、上の帯で、管理とその他は「設定」の面）。

見た目（スキル `comu-screen` の手順 7）: `apps/web` で `SHOOT_SIZES=small,phone SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts <名前>`。触った画面は、崩れ 0 件にし、スマホの写真を自分で見る。ここの面は、両方の側が使うので、人の画面の場面と、タブレットの画面の場面の、両方を見る。場面の名前（`shoot.ts` の `SCENES`）:

| 画面 | 場面 |
| --- | --- |
| クライアントのホーム（[クライアント](client.md) の面。ここの `MissedCalls`・`OngoingCalls` が出る） | `home-admin`・`home-member`・`home-admin-empty`・`home-member-empty`・`home-list-error`・`home-member-large`・`home-connection-lost`・`home-member-call`・`home-member-lower`・`home-member-missed`・`home-call-refused` |
| 部屋 | `rooms-admin`・`rooms-member`・`rooms-large`・`rooms-two-callable`・`rooms-in-call`・`rooms-lost`・`rooms-kitchen`・`rooms-kids`・`rooms-study-empty`・`rooms-index`・`rooms-admin-empty`・`rooms-member-empty`・`rooms-sounds`・`rooms-sound-played`（`rooms-index`・`rooms-*-empty` のほかは、クライアントの部屋の面＝`client/ClientRoom.tsx`。キオスクの部屋の面は `tablet-rooms`・`tablet-rooms-here` など） |
| カメラの面 | `camera-pan-tilt`・`camera-unavailable`・`camera-large`・`camera-tablet`・`camera-moving`・`camera-move-failed`・`camera-connecting`・`camera-failed` |
| 人 | `people`・`people-empty`・`people-one`・`people-in-call`・`people-large` |
| キオスクで見た時（ホームの掲示板も、ここ） | `tablet-home`・`tablet-home-large`・`tablet-home-connection-lost`・`tablet-home-call`・`tablet-home-now-open`・`home-missed`・`home-open-clock`・`home-open-weather`・`tablet-rooms`・`tablet-rooms-here`・`camera-tablet` |

ログインの画面・「設定」と管理の場面は [クライアント](client.md)、登録と「その他」の場面は [キオスク](kiosk.md)、届かない時の場面は [入口](entry.md) に並べてある。

## つながり

- [web の全体](README.md)（起動・`queries.ts` のフックの一覧・道で側を分ける `App.tsx`）
- [キオスク](kiosk.md)（`KioskApp`。ここの面を並べる・暗い画面）・[クライアント](client.md)（`ClientApp`。ここの面を並べる・管理の面）・[入口](entry.md)（確かめている間・届かない時）
- [部品](ui.md)（`ObjectCard`・`ListRow`・`Callout`・`EmptyState`・`Plate`・`HomeTile`・`StatusPill`。枠の `AppShell`・`WebShell` は、側が使う）
- [管理の操作](manage.md)（「ホームの配置を変える」が、`home/widgets.tsx` の `WIDGETS` を使う）
- [通話](calls.md)（`useStartCall`・`StartCallDialog`・通話の画面・`ongoing.ts`・`reach.ts`）
- [カメラの映像](cameras.md)（`CameraView`・`PanTiltPad`）
- [合図の受け取り](realtime.md)（在席 `usePresence`・`useUserPresence`、`useConnectionLost`、`ConnectionNotice`）
- [地震の知らせ](alerts.md)（`--alert-space`）・[サウンドパネル](sound-panel.md)（`SoundDialog` が置く `SoundPanel`）
- [画面を通した試験](e2e.md)
- api の側: [calls](../api/modules/calls.md)（続いている通話・不在着信）・[devices](../api/modules/devices.md)・[rooms](../api/modules/rooms.md)・[cameras](../api/modules/cameras.md)・[home](../api/modules/home.md)（配置・天気・ニュース・写真）・[auth](../api/modules/auth.md)（人の一覧）
- [型の表](../../.claude/skills/comu-screen/references/patterns.md)・[開発計画](../plan.md)

## まだの事

**キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。作る順は 4 つ。→ [開発計画](../plan.md) の 9 章）。

- **1 つ目は済んだ**（2026-12-01）。側だけのファイルを、ここから `entry/`・`kiosk/`・`client/` へ移し、道を分けた。
- **2 つ目は、ここの分は、ほぼ済んだ**（2026-12-01）。クライアントが、自分の形（上の帯・すぐ呼べるホーム・「設定」）を持ったので、行き先を選ぶ所・行き先の型・「その他」は、キオスクへ移した（`kiosk/KioskNav.tsx`・`kiosk/place.ts`・`kiosk/MoreDialog.tsx`）。管理だけが使う物は、クライアントへ移した（`client/manage-parts.tsx`）。`HomeBoard` と、その中の面から、クライアントのための枝（管理者への 1 言 `canManage`・時計の上のあいさつ `owner.kind`）を消した。どこからも使われていなかった `DeviceWell` と、`ui/Choice.tsx` は、消した。残っている物:
  - **`home/`（`HomeBoard` と、時計・天気予報・ニュース・写真の面）と `NowPanel` は、いま、キオスクだけが置く。** まだ、ここにある（`client/manage/HomeLayoutDialog.tsx` が、`home/widgets.tsx` の `WIDGETS` を使うので、名前の表をどこに置くかを決めてから移す）。
  - 側を見分ける props で、残っている物: `selfDeviceId`（`RoomIndex`・`RoomScreen`・`CameraScreen`・`room/status.ts`・`room/room-status.tsx`・`roomPlanOf`・`useCameraFace`。キオスクの「ここ」「この端末」。`calls/StartCallDialog.tsx` にもある）・`onBack`（狭い画面のキオスク）。`RoomIndex` の `empty` と、`PeopleTab` の `selfUserId` は、消した（クライアントが、自分の一覧と「人」を持ったので、渡す所が無くなった。2026-12-01）。
  - キオスクだけが使うのに、ここにある物: `room/RoomIndex.tsx`・`room/RoomScreen.tsx`・`room/CameraScreen.tsx`・`room/TabletCard.tsx`・`room/CameraCard.tsx`・`room/device-pictures.tsx`・`room/RoomWell.tsx`・`room/room-status.tsx` の `RoomStatusLine`・`PeopleList.tsx` の `PeopleTab`・`NowPanel.tsx`・`home/`（クライアントが、どの面も、細い線の形で自分で持ったため。2026-12-01）。`kiosk/` へ移すのは、まだ。
  - ここの外では、`alerts/AlertProvider.tsx` が、キオスクの本物の知らせと、クライアントの管理者の「試す」の、両方を受け持っている（[地震の知らせ](alerts.md)）。
- **3 つ目（一部）: 側ごとに、その大きさに合わせて作り直す。** クライアントは、枠・行き先・ホーム・「設定」・ログインを、スマホから作り直した（2026-12-01。[クライアント](client.md)）。部屋の一覧・部屋の面・カメラの面・人も、クライアントは、細い線の形で、自分で持った（2026-12-01。利用者が「基本すべて統一して」と頼んだ。`client/ClientRooms.tsx`・`ClientRoom.tsx`・`ClientCamera.tsx`・`ClientPeople.tsx`）。まだなのは、クライアントのダイアログと通話の画面。キオスクは、壁のタブレットだけにする（左のレールだけ。下のタブは持たない）予定で、まだ、狭い画面の形（下のタブ・縦に積むホーム・`RoomIndex`）を持っている。
- **キオスクの狭い画面は、いま、画面を通した試験が無い。** `home.spec.ts` の「スマホでは、縦に並ぶ」「下の方の面を広げて戻ると、元の所へ戻る」は、人のスマホの画面で確かめていた。クライアントのホームが掲示板でなくなった時（2026-12-01）に、外した（e2e の `openTablet` は、タブレットの大きさだけ）。キオスクを、壁のタブレットだけにする時に、狭い画面の形ごと消すか、試験を足すかを決める。
- **画面に、見た目の class が残っている**（スキルの「借り」。触るファイルでは、増やさず、減らす）。数は `bash .claude/skills/comu-screen/scripts/visual-classes.sh screens` で見られる。この場所で多いのは `home/WeatherDetail.tsx`（表）・`home/NewsWidget.tsx`・`room/device-pictures.tsx`（絵）。
  - 見出しを、`ui/Heading.tsx` の `PageHeading` でなく、自分の class で書いている所: `PeopleList.tsx`（「つながっている人」）・`room/RoomIndex.tsx`（「部屋」）・`home/HomeBoard.tsx`（広げた面の見出し）。
  - `room/CameraScreen.tsx` の見出しの「首振り」の印は、自分で作った札（`border-[0.09rem]`）。カードの方（`CameraCard`）は `SmallChip`。
  - `Lists.tsx` の、待っている間のうすいカードの形・`RoomScreen.tsx` の下の帯の線も、画面で書いている。
- **言葉がそろっていない所**（e2e が見ているので、まだ `STATUS_WORDS` にそろえていない）: 「いまの様子」の端末の行（「つながっています／つながっていません／いまは分かりません」）。管理の部屋の様子の言葉は [クライアント](client.md)。
- キオスクでは、部屋が 1 つも無い時の案内を出さない（`RoomIndex` は、何も並べない。レールにも 1 言が出ない）。端末は部屋に属するので、ふつうは起きない。
- 通話の画面の借り（360×640 で 3 人より多い時・文字サイズ「大」の「出ない」）は [通話](calls.md)。
