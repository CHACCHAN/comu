# キオスク（`apps/web/src/kiosk/`）

> 壁のタブレットの側。道は `/kiosk`。入口の `KioskSide`（登録していなければ登録の番号、登録してあればキオスクの画面）・タブレットの登録 `Pair`・画面の全体を組み立てる `KioskApp` と、壁のタブレットだけがする事（使っていない間は暗くする・通話の音量をそろえる・効果音を受ける）。
> 行き先を選ぶ所（左のレール `KioskNav`）・行き先の型（`place.ts`）・「その他」のダイアログ（`MoreDialog`）と、キオスクだけの面（ホームの掲示板 `home/`・「いまの様子」 `NowPanel`）も、ここにある。部屋の面・カメラの面・人の面は、クライアントと同じ物を `screens/` から借りて置く（2026-12-02 から）。
> 見た目は、クライアントと同じ、Liquid Glass の形（iPadOS に寄せた形。利用者が頼んだ。2026-12-13。前の「ふつうの Web」の形＝2026-12-02 は、やめた）: 左に浮かぶ丸い面のレール・間をあけて並ぶ丸い升のホーム・ガラスのボタン。クライアントと違うのは、レイアウト（左のレール・掲示板のホーム）と項目数と、大きさ（壁のタブレット）だけ。

## 役目

受け持つ事:

- `/kiosk` を開いた時に、どの画面を出すかを決める事（`KioskSide`）。
- タブレットの登録の、タブレットの側（`Pair`。番号を出す・残りの時間を数える・登録されるのを待つ・登録できた時の知らせ）。
- 送り主が端末の時の、画面の全体（`KioskApp`）。行き先を覚え、レールに渡す物を決め、選んだ行き先の面を置き、ダイアログ（「放送・まとめて呼ぶ」「その他」）を開く。
- キオスクの行き先を選ぶ所（`KioskNav.tsx` のレール `KioskRail`。どの幅でも、レール）と、行き先の型・覚え方（`place.ts`）。
- 「その他」のダイアログ（`MoreDialog.tsx`。この端末の部屋と名前・文字サイズ・画面の色・色合い）。
- キオスクのホーム（`home/`。時計・天気予報・ニュース・写真・いまの様子の掲示板）と、「いまの様子」（`NowPanel.tsx`。ホームの升と、部屋の面の下の帯の札）。
- 使っていない間、ディスプレイを暗くする事（`use-dim-when-idle.ts`・`DarkScreen.tsx`・`screen-brightness.ts`）。
- 通話でつながった時に、通話の音量を、端末ごとの設定にそろえる事（`call-volume.ts`）。
- ほかの画面のサウンドパネルから鳴らされた効果音を、受けて鳴らす事（`use-sound-effect-receiver.ts`）。
- ほかの場所の働きを、壁のタブレットに合わせて置く事: サーバーに新しい画面が出たら読み込み直す（`web-build.ts` の `useReloadOnNewBuild`）・押した時の音を鳴らし、端末の設定に従わせる（`ui/use-tap-sound.ts`。押した時の音があるのは、キオスクだけ。クライアントは鳴らさない。利用者が決めた。2026-12-01）・緊急地震速報が出ている間は暗くしない（`alerts/AlertProvider.tsx` の `useAlertShowing`）。

受け持たない事:

- 部屋の面・カメラの面・人の面（`screens/room/RoomFace.tsx`・`screens/room/CameraFace.tsx`・`screens/PeopleFace.tsx`）と、その行（`screens/rows.tsx`）、両方の側が使う物（部屋とタブレットの様子の決め方・部屋の様子の 1 行 `RoomStatusLine`・カメラの面の働き `useCameraFace`・人の一覧・続いている通話・出られなかった呼び出し・音のダイアログ・一覧を待つ所・ホームに置ける物の名前 `WIDGETS`）は `apps/web/src/screens/`（[両方が使う面](screens.md)）。キオスクは、借りて並べ、props を渡すだけ。
- 部品と、見た目の形（Liquid Glass の形・キオスクの大きさ＝部品の中の `kiosk:` の class。ガラスそのものは、写したライブラリ `src/liquid-glass/` を、`ui/` の部品が包む）は `apps/web/src/ui/`（[部品](ui.md)）。
- 地震の知らせを出す事は `apps/web/src/alerts/`（[地震の知らせ](alerts.md)）。`AlertProvider` は `App.tsx` に 1 つあり、api が端末にだけ送る。キオスクは、出ているかを見るだけ。
- 通話の画面と「放送・まとめて呼ぶ」のダイアログは `apps/web/src/calls/`（[通話](calls.md)）。
- 登録の番号を入れる側（管理者）は `apps/web/src/client/manage/AddDeviceDialog.tsx`（[管理の操作](manage.md) の「端末を追加」）。番号を取る・登録されたかを尋ねる呼び出しは `apps/web/src/queries.ts`（`usePairing`・`useClaimPairing`。[web の全体](README.md)）。
- 人のログインは、キオスクには無い（[クライアント](client.md) の `Login`）。
- `/` を開いた送り主を、ここへ送る事は `apps/web/src/App.tsx` の `Dispatch`（[web の全体](README.md)）。
- 送り主を確かめている間・api に届かない時の画面（`Starting`・`Unreachable`）は `apps/web/src/entry/`（[入口](entry.md)）。キオスクは、借りて出す。
- アプリの殻の「つながりません」（画面そのものを読めない時）と、つなぐ先を決めるページは `apps/tablet`（[タブレットのアプリ](../tablet/README.md)）。
- 管理は、キオスクには無い（[クライアント](client.md)）。端末ごとの設定の値を決めるのは、管理の「端末の変更」（[管理の操作](manage.md)）で、持つのは api の [devices](../api/modules/devices.md)。キオスクは、読んで従うだけ。ホームの配置・天気とニュース・写真を決めるのも、管理の「キオスクのホーム」。
- 明るさ・音量を実際に変える Android の側（プラグイン）と、画面を消さない設定は `apps/tablet`（[タブレットのアプリ](../tablet/README.md)）。

## 中身

| ファイル | すること |
| --- | --- |
| `KioskSide.tsx` | キオスクの入口（道 `/kiosk`）。送り主が端末なら `KioskApp`、ほかは `Pair`。送り主がまだ分からない間は、`entry/Status.tsx` の `Starting`・`Unreachable`。出ている間、`html[data-side="kiosk"]` を付ける（`side.ts` の `useSideMark`。大きさが、壁のタブレットの物になる） |
| `Pair.tsx` | タブレットの登録。ログインの画面と同じ枠（`WebFrame`）の中に、初めの設定の画面の形（`ui/SetupPage.tsx`。iOS の、初めて電源を入れた時の画面）で、まん中の柱に、見出し・6 桁の番号（`DigitBoxes`）・残りの時間（`DrainLine` と言葉）・登録のしかた（`SetupSteps`）。番号を出せない時と期限が切れた時・登録できた時（`Paired`）も、同じ形（絵・見出し・短い 1 行・押す所） |
| `KioskApp.tsx` | 登録済みのタブレットの画面。`AppShell` に、レール・行き先の中身と、ダイアログ（「放送・まとめて呼ぶ」「その他」）を置き、壁のタブレットだけの働き（暗くする・読み込み直す・効果音を受ける・通話の音量・押した音の設定）を足す |
| `KioskNav.tsx` | 行き先を選ぶ所。`KioskRail`（左のレール。上の端に「comu」、ホーム・部屋を 1 つずつ（名前と、いまの様子の 1 行）・人（いま開いている人の数の札）、いちばん下に「その他」）。並べる物を組むだけで、形は `ui/Rail.tsx`。地の上に浮かぶ、丸い面＝iPadOS のサイドバーの形。下のタブは、無い |
| `place.ts` | キオスクの行き先の型 `Place`・`HOME`・`placeKey`・`useRememberedPlace`（`sessionStorage` の `comu.place`） |
| `MoreDialog.tsx` | 「その他」のダイアログ。「この端末」と部屋の名前（「ここ」と同じピンの印）・端末の名前、「この画面」の設定（`ui/Theme.tsx` の `ScreenSettings`: 文字サイズ・画面の色の行と、色合いの見本。クライアントの「設定」と同じ物）。アプリの中では、版と「つなぐ先を変える」。アプリが古ければ（`appOutdated`）、「アプリが古くなっています。新しいアプリを入れてください」 |
| `NowPanel.tsx` | 「いまの様子」。ホームに置く升（`NowPanel`）と、1 行の札（`NowPill`。押すとダイアログ）。2026-12-02 に `screens/` から移した |
| `home/` | ホームの盤（`HomeBoard.tsx`）と、置く升（`ClockWidget`・`WeatherWidget`・`WeatherDetail`・`NewsWidget`・`PhotoWidget`）・天気の言い方（`weather.ts`・`weather.test.ts`）。2026-12-02 に `screens/home/` から移した（ホームに置ける物の名前 `widgets.tsx` は、管理の「キオスクのホーム」の「配置を変える」も使うので、`screens/home/` に残る） |
| `DarkScreen.tsx` | 暗くしている間の、真っ黒な画面と時計 |
| `use-dim-when-idle.ts` | `useDimWhenIdle`。しばらく誰も触らないと暗くする（アプリの中だけ）。型 `DimSettings` |
| `screen-brightness.ts` | `setDisplayBrightness(percent \| null)`。APK の中だけ、ディスプレイの明るさを変える |
| `call-volume.ts` | `setCallVolume(percent)`。APK の `CallAudio` プラグインで、Android の「通話の音量」を決める |
| `use-sound-effect-receiver.ts` | `useSoundEffectReceiver`。合図 `soundEffect` を受けて鳴らし、誰が鳴らしたかを出す |

キオスクだけの部屋の面・カメラの面・カードの部品（`kiosk/room/`）と、人の面（`PeopleTab.tsx`）・レールの様子の 1 行（`RoomStatusLine.tsx`）は、2026-12-02 に消した（クライアントと同じ `screens/` の面と行に替えた）。

試験のファイル（`*.test.ts`）は、`home/weather.test.ts` だけ。ほかは e2e で確かめる（下の「試験」）。

## 外との約束

### 出している物

`kiosk/` の外から使うのは `KioskSide` だけ（`App.tsx` の道 `/kiosk`）。ほかは、`kiosk/` の中だけで使う。

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `KioskSide` | props なし | `App.tsx`（道 `/kiosk`） |
| `Pair` | `{ onPaired: () => void }`（登録が済み、知らせの画面も終わった時に呼ぶ） | `KioskSide.tsx`（送り主が端末でない時） |
| `KioskApp` | `{ device: DevicePrincipal }` | `KioskSide.tsx`（送り主が端末＝`me.data.kind === "device"` で、登録の画面を出していない時） |
| `KioskRail` | `{ place; onChoose(place); rooms; devices; cameras; switches; online; selfDeviceId; onMore }` | `KioskApp.tsx` |
| `HomeBoard` | `{ owner: { roomName; deviceName }; fit; calling }` | `KioskApp.tsx` |
| `NowPanel`・`NowPill` | `NowPanel`: `{ calling?; full? }`。`NowPill`: `{ calling?; inset?; className? }` | `home/HomeBoard.tsx`（升と、縦に積んだホームの上の札）・`KioskApp.tsx`（部屋の面の下の帯へ渡す札） |
| `MoreDialog` | `{ here: { roomName; deviceName }; onClose }` | `KioskApp.tsx` |
| `useDimWhenIdle(settings, keepAwake?)` | `settings` は `DimSettings \| undefined`（`{ afterSeconds: number \| null; brightness: number }`）。返すのは `{ dark, wake }` | `KioskApp.tsx` |
| `DarkScreen` | `{ onWake }` | `KioskApp.tsx` |
| `setDisplayBrightness(percent \| null)` | null は、端末の設定の明るさに戻す | `use-dim-when-idle.ts` |
| `setCallVolume(percent)` | 0〜100 に丸めて渡す | `KioskApp.tsx` |
| `useSoundEffectReceiver()` | 引数なし。置いた画面で、効果音を受ける | `KioskApp.tsx` |

### 道（URL）

| 道 | 出る物 |
| --- | --- |
| `/kiosk` | `KioskSide`。登録していなければ `Pair`、登録してあれば `KioskApp` |
| `/pair` | 前の道。`App.tsx` が `/kiosk` へ移す |
| `/`・`/ui` | タブレット（アプリの中・端末トークンで来た送り主）が開くと、`/kiosk` へ移る（`App.tsx` の `Dispatch`・`client/ClientSide.tsx`） |

### 登録で使う api（`queries.ts` から）

| 物 | 使う所 | 中身 |
| --- | --- | --- |
| `useMe()` | `KioskSide`・`Pair` | 送り主が端末か（もう登録してあるか）を見る |
| `usePairing(enabled)` | `Pair` | `POST /api/pairing`。番号をもらう |
| `useClaimPairing(pairingSecret)` | `Pair` | `POST /api/pairing/claim`。2 秒ごとに「登録されたか」を尋ねる。登録されたら、その場で端末トークンを保存する |

### 行き先（`place.ts`）

```ts
type Place =
  | { kind: "home" }
  | { kind: "room"; roomId: string; cameraId?: string } // 1 つの部屋。cameraId があれば、カメラの面
  | { kind: "people" };
```

- `placeKey(place)`: 中身の面を出し直す鍵（`AppShell` の `page`）。`home`・`people`・`room:<id>`・`room:<id>:camera:<id>`。カメラを開いた時も、別の面として出し直す。
- `useRememberedPlace(valid)`: 選んだ行き先を `sessionStorage` の `comu.place` に JSON で覚える。読み込み直しても（新しい画面が出た時も）、同じ所に戻る。アプリを開き直すと、ホームから。覚えていた部屋が消えていた時は、`KioskApp` の `valid` が false を返し、ホームになる（一覧が取れるまでは、待つ）。知らない `kind`（クライアントの `settings`・前にあった `rooms` など）も、ホームになる。
- 「その他」は、行き先ではない（ダイアログ）。
- クライアントの行き先は、別の型（`client/place.ts`。[クライアント](client.md)）。

### 面に渡す物と、`screens/` から借りている物

| 物 | 場所 | キオスクが渡す物 |
| --- | --- | --- |
| `HomeBoard` | `home/HomeBoard.tsx`（ここ） | `owner={{ roomName, deviceName }}`（時計の升の上に、この端末の部屋の名前）・`fit`・`calling`。暗くなったら `key` を変える |
| `RoomFace` | `screens/room/RoomFace.tsx` | `selfDeviceId`（この端末の行を先頭に置き、「この端末」と言う）・`now={<NowPill calling={calling} />}`（面の下の帯に、「放送・まとめて呼ぶ」と、いまの様子の札を並べる。見出しの下の「いまの通話」は出ない）・`onBroadcast`。`onBack`（部屋の一覧へ戻る）と `canManage` は渡さない |
| `CameraFace` | `screens/room/CameraFace.tsx` | `selfDeviceId`（自分は、呼べるタブレットに数えない）・`onClose`（部屋の面へ戻す）・`onBroadcast` |
| `PeopleFace` | `screens/PeopleFace.tsx` | `userId` は渡さない（いま開いている人の全員が出る） |
| `useOnlinePeopleCount` | `screens/PeopleList.tsx` | 引数なし（全員を数える）。レールの「人」の数の札 |
| `Lists` | `screens/Lists.tsx` | 部屋の行き先の、待つ・取れない |
| `useRoomStatus`・`RoomStatusLine` | `screens/room/room-status.tsx`・`screens/room/RoomStatusLine.tsx` | `KioskRail` が、レールの部屋の 1 行に使う（`selfDeviceId` を渡すので、自分の部屋は「ここ」） |

部屋の面・カメラの面・人の面の中身と、側ごとの違いは [両方が使う面](screens.md) の「部屋の面」「カメラの面」「人」。

キオスクの面が、ほかに `screens/` から借りる物: `MissedCalls`（ホーム）・`OngoingCalls` の `OngoingCalls`・`useActivity`・`useOngoingSummary`・`ActivityChip`・`WhoText`・`SUBHEADING`（「いまの様子」）・`home/widgets.tsx` の `WIDGETS`（ホームの「〈名前〉を広げる」）。

ほかの場所から借りる物: `calls/` の `useStartCall`・`useCallView`・`StartCallDialog`（`selfDeviceId` を渡す）、`alerts/` の `useAlertShowing`、`realtime/` の `ConnectionNotice`・`usePresence`・`useConnectionLost`、`queries.ts` の `useRooms`・`useDevices`・`useCameras`・`useSwitches`・`useHome`・`useWeather`・`useNews`・`useHomePhoto`、`ui/` の `AppShell`・`Rail`・`Wordmark`・`HomeTile.tsx`（`HomeGrid` ほか）・`HomeClock`・`WebPage.tsx`（`PageCell`・`PageNote`・`PageHead`・`PageGrid`・`PageHero`・`PageBody`・`PageStage`・`WebFrame`）・`LineList`・`StatusPill`・`DigitBoxes`・`DrainLine`・`Button`・`Dialog`・`Presence`・`useTapSound`・`useRoomy`、`web-build.ts` の `useReloadOnNewBuild`。

### 読む、端末ごとの設定

端末の一覧（`useDevices`）から、自分の行（`device.deviceId`）を探して読む。管理者が「端末の変更」で変えると、合図で一覧が取り直され、すぐに従う。

| 設定 | 使う所 | 無い時（一覧がまだ取れていない時） |
| --- | --- | --- |
| `dimAfterSeconds`（暗くするまでの秒数。null は、暗くしない） | `useDimWhenIdle` | 暗くしない |
| `dimBrightness`（暗くした時の明るさ。%） | `useDimWhenIdle` | 暗くしない |
| `tapSound`（押した時の音） | `useTapSound` | 鳴らす |
| `callVolume`（通話の音量。%） | `setCallVolume` | `DEFAULT_CALL_VOLUME`（80。`@comu/shared`） |

### アプリ（APK）との約束

| 口 | 呼ぶ所 | ブラウザでは |
| --- | --- | --- |
| プラグイン `ScreenBrightness` の `setBrightness({ brightness })`（0〜1。`-1` は、端末の設定の明るさに戻す） | `screen-brightness.ts` | 何もしない（`isTabletApp` でない） |
| プラグイン `CallAudio` の `setVolume({ percent })` | `call-volume.ts` | 何もしない |

Android の側は [タブレットのアプリ](../tablet/README.md)。

### 受ける合図

`{ type: "soundEffect", effect, from }`（`use-sound-effect-receiver.ts`）。api は、鳴らす先の、いまつながっているタブレットにだけ送る（[サウンドパネル](sound-panel.md)・api の [sounds](../api/modules/sounds.md)）。

### e2e が頼っている名前

| 物 | 役割と名前 |
| --- | --- |
| 行き先 | `navigation`「行き先」の中のボタン。レールは「ホーム」・部屋（名前は、部屋の名前で始まり、続けて、いまの様子の 1 行。自分の部屋は「ここ」。e2e の `roomPlace` は `^〈部屋〉` で探す）・「人」（いる時は、数の札と、読み上げだけの「（いま N 人）」が付く。0 人は札なし）・「その他」 |
| その他 | `dialog`「その他」・`radiogroup`「文字サイズ」「画面の色」「色合い」 |
| 暗い画面 | `dialog`「暗くしています。画面に触ると、戻ります」 |
| 登録の画面 | `heading`「管理者の画面で、この番号を入れてください」（`h1`。`e2e/support.ts` の `readCode` は `/この番号を入れてください/` で探す）・`img`「番号 1 2 3 4 5 6」（`DigitBoxes`）・`link`「やめる」（ブラウザだけ） |
| ホーム | 見出し（`h1`。読み上げだけ）「ホーム」・升は `region`（名前は、升の見出し。時計は「時計」、写真は「写真」）・広げた升は `region`「〈名前〉（広げています）」・ボタン「〈名前〉を広げる」「ホームに戻る」・`radiogroup`「日を選ぶ」（広げた天気）・`radiogroup`「分野で絞る」（広げたニュース）・`list`「続きの見出し」「見出し」 |
| いまの様子 | `region`「いまの様子」（ホームの升）・`dialog`「いまの様子」（札を押した先）・`region`「端末の様子」・`list`「端末」・`list`「家の様子」の中の、「車」を含む `listitem`（中の `article` の名前は「車」。説明が「ある」「ない」「分からない」。見張っている時だけ。`car.spec.ts` は、`region`「いまの様子」の中の `listitem` を見る） |

部屋の面・カメラの面・人の名前は、[両方が使う面](screens.md) にある。

## 動き

### 入口: `KioskSide`

| 送り主（`useMe`） | 出る物 |
| --- | --- |
| まだ 1 度も分かっていない | 待っていれば `Starting`、届かなければ `Unreachable`（[入口](entry.md)） |
| 端末 | `KioskApp` |
| 誰でもない | `Pair`（登録の番号） |
| 利用者（ログインしている人） | `Pair`。キオスクには、人のログインも、人の画面も出さない。その端末を、タブレットにする所だから |

- 登録の画面を出したら、`pairing` という印を立てる。登録できて、送り主が端末になっても、`Pair` が `onPaired` を呼ぶ（知らせの画面が終わる）まで、`Pair` を出し続ける。印が無いと、「登録できました」を出す前に、`KioskApp` に替わってしまう。
- 1 度分かった送り主は、確かめ直しに失敗しても、そのまま使う。
- 管理者が端末を削除すると、`fetchMe` がトークンを捨て、送り主が誰でもなくなる。キオスクは、ひとりでに登録の番号（`Pair`）に戻る。読み込み直しても、そのまま。
- 出ている間は、`html[data-side="kiosk"]` を付ける（`index.html` も、道が `/kiosk` の時に、最初の描画の前に付ける）。部品の大きさが、壁のタブレットの物になる（[部品](ui.md) の「見た目」）。

### タブレットの登録: `Pair`

枠は、ログインの画面と同じ（`ui/WebPage.tsx` の `WebFrame`。2026-12-02 に、ログインと同じ部品で組み直した）: 上の帯に「comu」、下の帯の左に文字サイズ、右の端にアプリの版・「つなぐ先を変える」（`ui/AppBuild.tsx`）と「やめる」。中身は、初めの設定の画面の形（`ui/SetupPage.tsx` の `SetupPage`。2026-12-13 に、見出しと 2 つの升の並びから替えた。iOS の、初めて電源を入れた時の画面）: まん中の細い柱に、上から、まん中寄せで並べる。横に置いたタブレット（1280×800）でも、送らずに全部が見える。

流れ:

1. `useMe` が済み、まだ端末でなければ、`usePairing` が番号をもらう（`POST /api/pairing`）。待つ間は、見出し「番号を用意しています」と、空の升（順に、ゆっくり明滅する。読み上げない）。
2. 見出し「管理者の画面で、この番号を入れてください」（`SetupPage` の `title`＝`<h1>`。言葉の切れ目でだけ折り返す）。その下に、待っている印（3 つの点）と「登録されるのを待っています」。
3. その下に、番号（6 桁）を、1 字ずつ升に入れて、3 字ずつの丸い面に分けて出す（`ui/DigitBoxes.tsx`。大きさは、入れ物の幅で決まる）。読み上げの名前は「番号 1 2 3 4 5 6」。「番号」という見出しは、置かない（2026-12-13 から）。
4. その下に、残りの時間。減っていく細い線（`ui/DrainLine.tsx`。残りの割合）と、言葉（「この番号は、あと 9 分 12 秒 使えます」）。残りが 1 分を切ると、時計の印が点滅する。
5. その下の「登録のしかた」（`SetupSteps`。見出しは、面の外の左上に小さく）に、3 つの手順（丸い面 1 つに、番号の丸い札を振った、短い行）。
6. `useClaimPairing` が、2 秒ごとに「登録されたか」を尋ねる（`POST /api/pairing/claim`）。
7. 登録されると、端末トークンをその場で保存し、「登録できました」（`SetupPage`。上に絵。「この端末は「〈名前〉」として使えます。」）を 2.6 秒出してから、`onPaired` を呼ぶ（「ホームへ進む」で、待たずに進める。ボタンの下の `DrainLine` が、残りの時間）。その時に、短い知らせ「この端末を登録しました」を出す。`KioskSide` が、同じ道（`/kiosk`）のまま、`KioskApp` に替える。

```mermaid
sequenceDiagram
  participant T as タブレット（Pair）
  participant A as api
  participant M as 管理者（端末を追加）
  T->>A: POST /api/pairing
  A-->>T: 番号（6 桁）・期限
  loop 2 秒ごと
    T->>A: POST /api/pairing/claim
    A-->>T: まだ
  end
  M->>A: POST /api/pairing/approve（番号・名前・部屋）
  T->>A: POST /api/pairing/claim
  A-->>T: 登録された（端末トークン）
  T->>T: 端末トークンを保存 →「登録できました」→ onPaired（KioskApp に替わる）
```

様子:

| 様子 | 出る物 |
| --- | --- |
| 番号を出せなかった（`pairing.isError`） | 入口の顔の形（`PageHero`）で「番号を出せませんでした」と訳（`errorMessage`。取りすぎは「番号を取りすぎました。少し待ってから、もう一度試してください。」）。主役の「もう一度試す」 |
| 期限が切れた（残りが 0、か、`claim` が `pairing_not_found`） | 同じ形で「番号の期限が切れました」「番号が使えるのは 10 分間です。」。主役の「番号を取り直す」 |
| 尋ねるのに失敗している（届かない） | 番号は出したまま、升の中に「サーバーに届きません。つながるまで、このまま待ちます。」 |
| 番号を出す前に、もう登録されていた | 何も出さずに、すぐ `onPaired` を呼ぶ（知らせの画面は出さない。`Pair.tsx` の `Leave`） |

覚える事:

- 「やめる」（`/ui` へ。ログインの画面に戻る）は、ブラウザだけ。アプリには、戻る先が無い。`WebFrame` に右上の口が無いので、下の帯の右の端に置く。
- 下の帯の、アプリの版と「つなぐ先を変える」は、つなぐ先を間違えた時に、ここから直せるように。
- くり返す動きは 2 つ: 待っている印の 3 つの点と、残りが 1 分を切った時の時計の点滅。前の紙ふぶき・跳ねる動き・つやは、2026-12-02 にやめた。
- 管理者の側（番号を入れる）は [管理の操作](manage.md) の「端末を追加」。api の側は [devices](../api/modules/devices.md)。

### 組み立て（`KioskApp`）

形は「のれん＋まど」（2026-11-30 に、利用者が決めた）のまま: 枠は `ui/Shell.tsx` の `AppShell`。どの幅でも、左のレールと、右の中身。2026-12-13 から、iPadOS の形: レールは、地の上に、余白をあけて浮かぶ丸い面（サイドバー）で、中身との間に線は引かない。中身の上下と左右の余白は、レールの外の余白と同じ（0.75rem）。

| 行き先 | 置く物 |
| --- | --- |
| ホーム | `HomeBoard`（下の「キオスクのホーム」）。読み上げだけの見出し「ホーム」（`h1`） |
| 部屋 | `Lists` の中に `RoomFace`（`screens/`）。行き先に `cameraId` があり、そのカメラがその部屋にあれば `CameraFace`（`screens/`） |
| 人 | `PeopleFace`（`screens/`。全員が出る） |
| その他（ダイアログ） | `MoreDialog`（「この端末」と部屋の名前・端末の名前、文字サイズ・画面の色・色合い。アプリの中では、版と「つなぐ先を変える」。アプリが古ければ、その知らせ（入れ替えるのは管理者なので、ホームには出さない。作った側が決めた）。ログアウトは無い） |

- 部屋・カメラ・人の面は、クライアントと同じ物（2026-12-02 から）。`AppShell` の中身は、物の間を空ける（`gap`）ので、ホームのほかは `flex flex-col` の入れ物で包み、面の段を縦に並べる（段と段の間は、段が自分で取る余白。線は引かない）。
- 面の頭・段・下の帯は、キオスクでは左右の余白を自分で取らない（`AppShell` が、もう取っている。`ui/WebPage.tsx` の `BAND_GUTTER`）。`WebFrame` の中（登録の番号 `Pair`）は、クライアントと同じに、自分で取る。段の線と、一覧の枠と、見出しの字が、同じ縦の線にそろう。
- 行き先を選び直すと、`AppShell` の `page`（`placeKey`）が変わり、中身が、すっと出直す（フェードだけ。前の、下からふわっと出る動き `animate-page` は、2026-12-02 にやめた）。
- 地震情報の帯が出ている間は、`AppShell` が、帯の高さ（`--alert-space`）の分だけ、全体を下げる。
- 管理・設定の行き先は、無い（行き先の型に無い。クライアントが覚えた `settings` は、ホームになる）。
- **合わせる大きさは、壁のタブレットだけ**（横に置いた 1280×800 と、縦に置いた 800×1280。見た目の検査「崩れ 0 件」も、この 2 つで見る）。スマホのための形は、持たない（スマホ・パソコンは `/ui`）。
  - 縦に置いたタブレット: レールは同じ幅のまま。ホームは縦に積む（`useRoomy()` でない。「いまの様子」は、いちばん上の札）。部屋の面の行は、ボタンを名前の下の段に回す（`LineRow` の `stack`。右に並べるのは、横に置いた時＝`lg` から）。部屋の面の下の帯は、送っても下に付いたままにしない。
  - タブレットより狭い幅（スマホで `/kiosk` を開いた時）: 枠（`AppShell`）は 768px より狭くならず、枠ごと横に送れる（レールが左、面が右）。崩れずに、押せて読めるだけの形で、見た目の検査には入れない。ダイアログ・通話の画面・地震の知らせは、枠の外（画面の幅）に出る。
- 自分の印: レールの、自分の部屋に「ここ」。部屋の面では、自分の行が先頭で「この端末」（「呼ぶ」「音」は押せない。訳は「自分は呼べません」）。
- 「放送・まとめて呼ぶ」は、端末が 2 台以上ある時（自分のほかにある時。`devices.length > 1`）だけ出す。部屋の面では、下の帯の左。
- ホームは、広くて背のある画面（`useRoomy()`＝幅 64rem 以上 かつ 高さ 36rem 以上。横に置いたタブレット）で、見えている広さにぴったり収める（`fit`）。
- 部屋の名前は、一覧が取れるまで分からないので、その間は「部屋」と出す。

クライアントと違う所は、[両方が使う面](screens.md) の「側ごとの形」にも並べてある。

### 行き先を選ぶ所（`KioskNav.tsx`・`ui/Rail.tsx`）

行き先を選ぶ所は、どの幅でも、左のレール `KioskRail`。下のタブと、部屋の一覧の面は、持たない（2026-12-02 に、無くした。キオスクは、壁のタブレットの大きさだけに合わせる）。

- 上の端に「comu」（`Wordmark`）。続けて、ホーム・部屋（1 つずつ、名前と、いまの様子の 1 行）・人が、縦に並ぶ（行の間に線は引かない）。「その他」は、いちばん下（`NavItem` の `end`）。
- 行の 1 つは、クライアントの行き先（`TopBar`）と同じ部品（`ui/NavItem.tsx` の `NavButton`。`layout="rail"`）。選んである行は、骨組みの色の丸い面（`aria-current="page"`）で、選び直すと、Liquid Glass のレンズ（`GlassLens`）が、前の行から移る。ほかは、指した時だけ、うすく塗る。カメラの面を開いている時も、その部屋を選んである。
- 押す所は、壁のタブレットの大きさ（行は 4rem、様子の 1 行のある部屋の行は 5.5rem）。名前は 2xl、様子の 1 行は xl。長い名前は「…」で切る。
- 部屋の様子の 1 行は、`screens/room/room-status.tsx` の `useRoomStatus` と `screens/room/RoomStatusLine.tsx`（クライアントの部屋の一覧の行と同じ部品・同じ決め方。決め方は [両方が使う面](screens.md) の「部屋の様子の決め方」）。自分の部屋は「ここ」（`selfDeviceId`）。つながらない部屋の行は、字が薄い（`off`）。選んだ行の塗りの上では、札と灯りが溶けないように、色を返す（`ui/Status.tsx`）。
- 「人」は、いま開いている人の数を、灯りの色の札で出す（読み上げは「いま N 人」。0 人は、札を出さない）。2026-12-02 までは、「いま N 人」「いません」の 1 言だった。
- 部屋が多ければ、行き先の列だけが送れる（棒は出さない。「comu」と「その他」は動かない。利用者が決めた）。中身（`main`）は、別に送られる。
- 管理・設定の行き先は、無い（クライアントだけ）。部屋が 1 つも無い時の 1 言も、出さない。

### キオスクのホーム: `HomeBoard`（`home/`）

置くのは、キオスクだけ。クライアントのホームは、掲示板にしない（`client/ClientHome.tsx`。[クライアント](client.md)）。升は、/ui と同じ部品で組む（見出しと中身は `PageCell`、一覧は `LineList`、何も無い時は `PageNote`、押す所は `Button`）。盤の線・升の詰め方・広げる印・中身の字の大きさだけが、キオスクの物（`ui/HomeTile.tsx`。[部品](ui.md)）。

使うフック: `useHome()`（配置・設定・写真の一覧）。升ごとに `useWeather`・`useNews`・`useHomePhoto`。

- 配置（`home.layout`）は、管理者が決める（管理の「キオスクのホーム」の「配置を変える」）。`@comu/shared` の `knownHomeWidgets` で、この画面が知っている種類（`clock`・`weather`・`news`・`photos`・`now`）だけを使う（新しい api が、知らない物を足していても、壊れない）。
- `fit`（広い画面）: 12 列 × 8 行（`HOME_GRID`）のます目に、配置の通りに置く（`HomeGrid`）。送らずに全部が見える。升は、間（0.75rem）をあけて並ぶ、丸い面（iPadOS のウィジェットの形。2026-12-13 に、細い線の盤から替えた。管理者が何も置かずに空けた所は、地のまま）。
- 縦に置いたタブレット（`useRoomy()` でない幅）: 上にある物から（同じ高さなら左から）、縦に積む。升の高さは決まっている（時計 `h-56`・天気 `h-112`・ニュース `h-80`・写真は 4:3）。「いまの様子」の升は出さず、いちばん上に 1 行の札（`NowPill`）で出す。
- いちばん上に、出られなかった呼び出し（`MissedCalls`。無ければ何も出ない。クライアントのホームも、同じ物を、いちばん上に置く）。
- 「いまの様子」を置いていない配置でも、サーバーとつながっていない知らせ（`ConnectionNotice`）は出す。
- 動きは、盤がすっと出るだけ（フェード）。前の、升が順に弾んで出る動きは、2026-12-02 にやめた。

升を広げる:

- 升のどこかを押すと、その升だけが、ホームいっぱいに広がる（レールは、そのまま。押している間は、少し縮む）。広げた升は `region`「〈名前〉（広げています）」（`HOME_OPENED`。面は、中の `PageCell` の丸い面）。上に「ホームに戻る」のボタンだけ（見出しは、升の中の `PageCell` の物）。Esc でも戻る（ダイアログが前に出ている時の Esc は、そちらの物）。
- 升の中のボタン・リンク・入力（「参加する」など）を押した時は、広げない（その物の働きをする）。
- キーボードと読み上げには、升の右下に「〈名前〉を広げる」のボタン（`variant="frame"`。フォーカスが来た時だけ見える）。キーボードで広げて戻った時は、元の升のボタンにフォーカスを戻す。
- 縦に積んだホームでは、広げる前に送ってあった所を覚え、戻った時に、同じ所へ戻す。広げた升は、見えている高さを、ほぼ使い切る（入りきらない分は、升の中で送る）。
- 管理者が、広げている升を配置から外した時は、元の配置に戻る。
- タブレットが暗くなった時は、広げていた升も、元の配置に戻る（`KioskApp` が `HomeBoard` の `key` を変える）。

様子:

| 様子 | 出る物 |
| --- | --- |
| 取っている間 | 「読み込んでいます」（`PageNote`） |
| 取れなかった | 失敗の言葉（`Notice`）と「もう一度試す」 |
| 何も置いていない | 「ホームに、まだ何も置いていません」「管理者が、時計や天気予報を置くと、ここに出ます。」（`EmptyState`） |

升ごと（`full` は、広げた時）:

| 升 | ふつうの時 | 広げた時 | まだ出せない時 |
| --- | --- | --- | --- |
| 時計（`ClockWidget`） | 見出しは置かない（見れば分かる）。上に、この端末の部屋の名前を、静かな 1 行で（ピンの印と。前の表札は、2026-12-02 にやめた）。その下に、升いっぱいの大きな数字（`ui/Hero.tsx` の `HomeClock`。大きさは、升の幅と高さで決まる＝`cqw`・`cqh`）。分が変わると数字がめくれ、「:」が点滅する。下に「11 月 30 日（月）」の形の日付 | まん中に寄せる | — |
| 天気予報（`WeatherWidget`） | 見出し「天気予報」。右に場所（HA の天気の名前。狭い升では出さない）。絵・いまの気温・天気の言葉、きょうの最高 / 最低・「雨 N%」。升が高い時だけ（27rem から）、あす・あさって | `WeatherDetail`: いまの天気と、その横に、日の出・日の入りと「Home Assistant の予報（〈いつ〉に取りました）」。日を選ぶ所（`ChoiceRow` のラジオ。`radiogroup`「日を選ぶ」。きょうから 4 日。升の幅が 44rem より狭い時＝縦に置いたタブレットは、2 段）。選んだ日の、時間ごとの表（`HomeTable`。細い線の枠。時刻・天気・気温と棒・雨の確率・雨の量（mm）・風（m/秒））。きょうは、いまの時間から先だけ。横に入りきらない分は、表を横に送る | 出どころを選んでいない:「天気予報は、まだ出していません。」「管理者が天気を選ぶと、ここに出ます。」。取れない:「いまは、天気予報を取れません。」「しばらくすると、もう一度取りに行きます。」。取っている間は、回る印 |
| ニュース（`NewsWidget`） | 見出し「ニュース」。1 つを大きく（2 行まで）、12 秒ごとに次へ。下に、続きの見出しを 2 つまで、1 行ずつ（`LineList` の `dense`。升が低ければ 1 つ、もっと低ければ出さない） | 右に出どころ（「Home Assistant」。広げた時だけ）。見出しの全部（`LineList`「見出し」）。上の切り替えで、フィードを絞れる（`Segmented`。`radiogroup`「分野で絞る」。「すべて」と、フィードの名前）。行の「くわしく」（`aria-expanded`）で、その下に中身が開く（1 度に 1 つ）: いつの記事かと、「同じ出来事を、ほかの所は、こう伝えています。」 | フィードを選んでいない:「ニュースは、まだ出していません。」「管理者がニュースを選ぶと、ここに出ます。」。見出しがまだ 1 つも届いていない:「見出しは、まだ届いていません。」「新しい記事が届くと、ここに出ます。」。取れない:「いまは、ニュースを取れません。」「しばらくすると、もう一度取りに行きます。」 |
| 写真（`PhotoWidget`） | 升いっぱいに切り取って出す（余白は置かない。丸い角で切り取る＝`HOME_PHOTO`）。決めた秒数（`settings.photoSeconds`）ごとに、次の写真が、前の写真の上にゆっくり現れる（フェードだけ）。次の写真は、先に読んでおく | カメラの面と同じ形（`PageBody` と `PageStage`）: 切り取らずに全体を出し、その下の細い帯に「前へ」「次へ」（2 枚以上ある時）と「N / M」。自分で送ると、次に替わるまでの時間を数え直す | 写真の代わりに、いまの色合いの、ざらっとした絵を、升いっぱいに敷く（`ArtCell`。[部品](ui.md) の「色合い」）。上の平らな札に、見出し「写真」と「写真は、まだありません。」「管理者が写真を入れると、ここに順に出ます。」 |
| いまの様子（`NowPanel`） | 見出し「いまの様子」。続いている通話（「参加する」）。無ければ、消えた灯りと「通話は ありません」。車を見張っている時は、その下に、車の 1 行（「車」と「ある」「ない」「分からない」）。下に「つながっている端末」と「N / M 台」 | 左に通話、右に端末の 1 台ずつの様子（下の「いまの様子」） | — |

- 升の見出しの右には、静かな 1 言（場所・出どころ）と、押すと広がる印（/ui の、押して進む行と同じ「進む」の印）を置く（`HomeCellAside`）。とても狭い升では、印を出さない。
- 天気とニュースは、管理者が選ぶまで取りに行かない。`chosen`（`settings.weatherSource` が `null` でない・`settings.newsSources.length > 0`）が true の時だけ、フックを `enabled` にする。
- ニュースの見出しは、Home Assistant のフィード（feedreader）から届いた物を、api が覚えてある物。新しい見出しが届くと、`home` の `changed` で取り直す。
- ニュースの記事のページは開かない（壁のタブレットで、外のページは開かない）。出すのは見出しと、同じ出来事のほかの見出し（Google ニュースのフィードが、説明に並べている物）だけ。
- 天気の言葉と絵は、画面が決める（`home/weather.ts` の `SKIES`）。知らない番号は、くもりの絵で「—」。
- 時間ごとの予報は、日本の時計（UTC+9）で比べる（`japanHourKey`）。端末の時計の地域には頼らない。

### いまの様子: `NowPanel`・`NowPill`

使うフック: `useRooms()`・`useDevices()`、`screens/OngoingCalls.tsx` の `useActivity()`・`useOngoingSummary()`、合図の `usePresence()`・`useConnectionLost()`、車の様子は `screens/car.ts` の `useCarStatus()`（中で `useCar()`）。

| 出し方 | 所 | 中身 |
| --- | --- | --- |
| `NowPanel`（升） | キオスクのホーム（広い画面） | 続いている通話と、車の 1 行（見張っている時だけ）と、つながっている台数。広げると、端末ごとの様子 |
| `NowPill`（1 行の札。`ui/StatusPill.tsx`） | 部屋の面の下の帯（`RoomFace` の `now`）・縦に積んだホームのいちばん上 | 通話があれば、点いた灯りと「キッチン と はるか」と札（「通話中」）。ほかにもあれば「ほか N」。無ければ、うすい字で「通話は ありません」。押すと、ダイアログ「いまの様子」が開く |
| ダイアログ「いまの様子」（`NowDetail`） | `NowPill` を押した先 | つながらない知らせ・続いている通話（「参加する」）・車の 1 行（見張っている時だけ）・「つながっている端末」と台数・端末ごとの行 |

- 札（`StatusPill`）の形は、押して進む行を 1 つだけ置いた、丸い面（右の端に「進む」の印）。部屋の面の下の帯（`PageFoot`＝丸い面）の中では、自分の縁を持たない、うすく塗った札（`NowPill` の `inset`。`KioskApp.tsx` が渡す）。
- 端末の行（`LineList`「端末」の `LineRow`）: 名前・部屋の名前（うすい字）・様子。つながっている端末が上。様子の言葉は「つながっています」「つながっていません」「いまは分かりません」。通話の途中の端末は、代わりに、していること（「通話中」「呼び出し中」「放送中」の札）。開いた直後（サーバーに聞いている間）は、何も言わない。端末が無ければ「まだ端末がありません。」。
- 台数: 「N / M 台」。数字は、変わる時にめくれる。サーバーとつながっていない間は「–」（読み上げは「M 台のうち、何台つながっているかは分かりません」）。
- **車の 1 行**（`House`。2026-12-13）: `LineList`「家の様子」に、`screens/CarLine.tsx` の行を 1 つ（名前「車」と、灯り＋「ある」「ない」「分からない」。後ろに、いつからか＝「18:40 から」）。字は、壁のタブレットの大きさ（`dense` にしない。2 m 離れて読める）。升では、通話の下・「つながっている端末」の上。くわしい中身（広げた升・ダイアログ）では、通話の下。api が、管理者の選んだカメラの絵から決めた様子で、**見張っていない間（車の働きが無い・カメラや見本がまだ）は、行ごと出さない**。押す所は無い。決めるのは、クライアントの管理の「車を見るカメラ」（[管理の操作](manage.md)）。
- **サーバーとつながっていない間は、古い様子を見せない。** `NowPill` は、札の代わりに `ConnectionNotice`（「サーバーとつながっていません。つなぎ直しています。」）を出す。続いている通話は、空として扱う。
- 通話の画面が出たら（「参加する」で入った時など）、開いていたダイアログは閉じる。
- 続いている通話の並び（`OngoingCalls`）の中身は、[両方が使う面](screens.md) の「続いている通話」。

### 壁のタブレットだけの働き

| 働き | すること | 場所 |
| --- | --- | --- |
| 暗くする | アプリの中で、端末ごとの設定の通りに（下の「暗い画面」） | `use-dim-when-idle.ts`・`DarkScreen.tsx` |
| 新しい画面で読み込み直す | サーバーに新しい画面が出たら、自分で読み込み直す。通話の画面が出ている間は待つ | `web-build.ts` の `useReloadOnNewBuild`（[web の全体](README.md) の「新しい画面が出た時」） |
| 押した時の音 | 端末ごとの設定 `tapSound`（無ければ鳴らす）。通話の画面が出ている間は、鳴らさない（マイクが拾う） | `ui/use-tap-sound.ts`（[部品](ui.md)） |
| 効果音を受ける | 下の「効果音を受ける」 | `use-sound-effect-receiver.ts` |
| 通話の音量 | 下の「通話の音量」 | `call-volume.ts` |
| 地震の知らせ | 出る（api が、端末にだけ送る）。出すのは `alerts/`。キオスクは、速報が出ている間、暗くしない | [地震の知らせ](alerts.md) |

クライアント（人の画面）は、暗くしない・読み込み直さない・効果音を受けない・通話の音量に触らない。

### 暗い画面: `useDimWhenIdle`・`DarkScreen`（タブレットのアプリだけ）

- 端末ごとの設定（管理の「端末の変更」）: `dimAfterSeconds`（誰も触らないまま、暗くするまでの秒数。null は、暗くしない）と `dimBrightness`（暗くした時の明るさ。%）。
- 触ったと見なすのは `pointerdown`・`keydown`・`wheel`。触るたびに数え直す。
- 時間が来ると、`dark` になる: ディスプレイの明るさを下げ（`setDisplayBrightness`）、真っ黒な画面（`DarkScreen`）を、いちばん上に出す。右上に、大きな時計だけ。字は、まぶしくない薄い色（`on-night`）。
- 暗い画面は、`<dialog>` を `showModal()` で出す（下の物を押せなくする）。どこを触っても戻る。その 1 回は戻すだけで、下にあるボタンは押さない。Esc では閉じない（キーを離した時に、戻る）。
- 時計は、分ごとに少しずつ場所をずらす（0・0.4・0.8・0.4rem。焼き付かないように）。動きは付けない（「:」も点滅させない）。
- 暗くしない間（暗ければ、すぐに戻す）: 通話の画面が出ている・緊急地震速報が出ている（`useAlertShowing()`。地震情報の帯では、起こさない）・設定が「暗くしない」・設定がまだ分からない。終わってから、数え直す。
- 暗くなったら、行き先をホームに戻す（次に来た人が、家の入口の画面から始められるように）。ホームで広げていた升も、元の配置に戻る（`KioskApp` が `HomeBoard` の `key` を変える）。
- 読み込み直した直後は、前の画面が下げた明るさのままかもしれないので、明るさを戻してから始める。暗くしたまま画面を離れる時（登録を消された時など）も、戻す。
- ブラウザでは、何もしない（`isTabletApp` でなければ、秒数を null として扱う）。

```mermaid
stateDiagram-v2
  state "明るい（いつもの画面）" as awake
  state "暗い（明るさを下げ、DarkScreen に時計だけ。行き先はホームへ）" as dark
  [*] --> awake
  awake --> dark: 誰も触らないまま dimAfterSeconds が過ぎた
  dark --> awake: 触って、指を離した（wake）
  dark --> awake: 通話の画面が出た・緊急地震速報が出た・設定が「暗くしない」になった
```

### 効果音を受ける: `useSoundEffectReceiver`

1. `useRealtimeEvents` で、合図 `soundEffect` を待つ。
2. `playSoundEffect(event.effect, fetchSoundEffectFile)`（`calls/sounds.ts`）で鳴らす:
   - 初めから入っている物は、その場で作る（`EFFECTS`）。
   - 管理者が入れた物は、ファイルを取って開く。1 度開いた物は、id と版ごとに覚えておく（版が変われば、取り直す）。
   - **取れない・開けない時は、初めからの「ピンポン」で代える**（音が鳴らないままにはしない）。
   - 鳴っている効果音があれば、止めてから鳴らす（重ねない）。
   - ブラウザが、まだ音を出させない時（人が 1 度も触っていない）は、鳴らない。知らせは出る。
3. 知らせ（`useToast`）を出す:「<誰>が「<効果音の名前>」を鳴らしました」。人は「〇〇 さん」、端末は、その名前。4 秒で消える（`ui/Toast.tsx` の `SHOW_MS`）。

受けるのは、`KioskApp`（端末トークンで開いた画面）だけ。クライアント（`ClientApp`）には、置いていない。鳴らす側は [サウンドパネル](sound-panel.md)。

### 通話の音量

- `KioskApp` が、`useCallView().screen` を見て、**`talking` になった時**に `setCallVolume(callVolume)` を呼ぶ。通話の途中に、設定が変わった時も、呼び直す。
- `setCallVolume` は、0〜100 に丸めて、APK のプラグイン `CallAudio` を呼ぶ。効くのは、アプリの中だけ。プラグインの無い古い APK では、失敗を `console.warn` に出すだけ。
- なぜ要るか（Android の Chromium は、マイクを開くと、端末を「通話」の状態にする）は [通話](calls.md) の「通話の音量」。

## 決まりと、その訳

- **見た目は、クライアントと同じ、Liquid Glass の形。違うのは、レイアウトと項目数と大きさだけ**（部品を共通にしたのは、2026-12-02。利用者が頼んだ。「キオスクの UI が古い、/ui と同じようなデザインに」「見た目だけ /ui に」「ボタンなどの部品は共通、キオスクと /ui で違うのはレイアウトと項目数」。その時の「ふつうの Web」の形は、2026-12-13 に、Liquid Glass へ移した。利用者が頼んだ）。部品（`ui/`）と、部屋・カメラ・人の面（`screens/`）は、クライアントと同じ物を使う。キオスクだけにあるのは、左のレール（部屋が 1 つずつ並ぶ。地の上に浮かぶ丸い面で、ガラスにはしない）・掲示板のホーム（iPadOS のウィジェットの形）・部屋の面の下の帯（「放送・まとめて呼ぶ」と、いまの様子の札）・「その他」のダイアログ。大きさは、`html[data-side="kiosk"]` の時だけ効く `kiosk:` の class が変える（押す所 4rem・主役 5.5rem・一覧の行の字を 1 段大きく。2 m 離れても読めて、高齢者が押せる大きさは、前のまま）。前の見た目（ぷっくりしたボタン・表札・大きな絵のカード・丸ゴシック・豪華な動き）は、2026-12-02 にやめた。**壁のタブレット（Android の WebView）で、ガラスが、なめらかに動くかは、実機で、まだ確かめていない**（下の「まだの事」）。
- **キオスクのために、同じ働きの部品や面を、もう 1 つ作らない。** 側で違う所は、面の props（`selfDeviceId`・`now`）か、部品の中の `kiosk:` の大きさで変える。画面のファイルに、見た目の class を書かない。
- **壁のタブレットだけの働きは、`kiosk/` にだけ置く。** `client/` に入れない（人のブラウザを、勝手に読み込み直したり、暗くしたりしない。人が使うブラウザは、入力の途中かもしれない）。
- **画面を本当に消さない。** 消すと、着信を受けられず、触っても点かない。だから、消さずに暗くする。
- **暗い画面は、指を離した時（`click`・`keyup`）に戻す。** 触った時に戻すと、離した所にあるボタンが押されてしまう。
- **アプリの中だけの働きは、`isTabletApp` で分ける。** 明るさ・通話の音量は、ブラウザでは何もしない。プラグインの無い古い APK でも落ちないように、失敗は捕まえて記録するだけにする。
- **通話の音量は、`talking` になってからそろえる。** マイクが開き、端末が「通話」の状態になってからでないと、合わせる先の音量が違う。
- **誰が鳴らしたかを、必ず出す。** 誰もいない所で、ひとりでに音が鳴ると、こわい。
- **分けるのは、幅ではなく、道。** `/kiosk` を開いた画面は、どの幅でもキオスクになる。端末トークンで来た送り主は、`/` と `/ui` を開いても、`/kiosk` へ送られる（訳は [web の全体](README.md) の「側を、道で分ける訳」）。
- **キオスクには、人のログインを出さない。** アプリは、部屋に置く端末にしかならない。ブラウザで `/kiosk` を開いた時も、出るのは登録の番号だけ（「やめる」で `/ui` へ戻れる）。
- **道は、権限ではない。** `/kiosk` を開いても、端末トークンが無ければ、タブレットだけの働き（api の `requireDevice`）は使えない。
- **残りの時間は、この端末の時計で数える**（`Pair.tsx` の `deadlineOf`）。ネットにつながらないタブレットは時計がずれている事があり、api の `expiresAt` とそのまま比べられない。受け取った時からの残りに直す。ずれが大きすぎる時（0 以下か、寿命＋5 秒より長い）は、寿命いっぱい（`PAIRING_TTL_SECONDS`＝600 秒）として数える。本当に切れたかは、api の返事（404）でも分かる。
- **登録の画面の枠は、ログインの画面と同じ `WebFrame`**（行き先の無い画面の枠。スマホの幅でも読める）。中身は、初めの設定の画面の形（`SetupPage`）。レールのある `AppShell` は、登録した後の物。
- **キオスクの面は、壁のタブレットだけに合わせる。** ホームの掲示板と「いまの様子」は、スマホのための `md:` の枝を持たない（キオスクの枠は 768px より狭くならず、スマホの幅では枠ごと横に送る。その時も `md:` は画面の幅で効くので、枝があると、スマホの形が出てしまう）。`screens/` から借りる面は、両方の側の物なので、スマホから組んである。
- **`kiosk/` は、`client/` を import しない。** 借りるのは、`screens/`・`ui/`・`calls/`・`alerts/`・`realtime/`・`entry/Status.tsx`（`Starting`・`Unreachable`）と、`src/` の直下の物。

踏みやすい穴:

- ブラウザで登録したタブレット（端末トークンが `localStorage` にある）も、`KioskApp` になる。その時、暗くする・明るさ・通話の音量は、何もしない。読み込み直す・押した時の音の設定・効果音を受ける事は、ブラウザでも働く。e2e の多くは、この形で確かめている。
- `useDimWhenIdle` は、通話の画面が出ているかを、自分でも見る（`useCallView`）。`KioskApp` が渡すのは、緊急地震速報（`keepAwake`）だけ。
- `Pair` は、1 秒ごとに描き直す（`useNow(1_000)`）。中で時間を数える部品（`Paired`）は、出した時から 1 度だけ数えるように、`useRef` で持っている。
- `usePairing` は `POST`（番号を作る）を `useQuery` で呼ぶ。画面を開くたびに 1 度だけ作る。取り直す時は `refetch`（[web の全体](README.md) の「踏みやすい穴」）。
- 知らせの画面を出すのは、この画面で番号を出していて、登録された時だけ（`justPaired`）。
- `Pair` は、登録できても、自分では道を変えない（`Navigate` を使わない）。替えるのは `KioskSide`（`onPaired` で、印を下ろす）。
- `HomeBoard` の `key` は、暗くなる時と、戻る時の 2 度変わる。そのたびに、`HomeBoard` は作り直される（広げていた升を、元の配置に戻すため）。
- `HomeBoard` が送る所は、窓ではなく `main`（`AppShell` の中身の所）。`document.querySelector("main")` で取っている。枠を変える時は、ここも見る。
- ホームの升は、升の全部が押せる `div`（`data-pressable`）。中にボタンを足すと、`INTERACTIVE`（`button, a, input, select, summary, label`）に当たる物は広げずに済むが、ほかの要素で押す所を作ると、押した時に升が広がる。
- ホームの升の中の一覧は、`LineList` の `dense` にする。キオスクの大きな行のままだと、升の下で切れる（升の高さに合わせて、出す行の数を決めているので）。
- `RoomFace` に `now` を渡し忘れると、型の検査は通り、下の帯の無い、クライアントの形（見出しの右に「放送・まとめて呼ぶ」、見出しの下に「いまの通話」）で出る。`selfDeviceId` も同じ（渡さなければ、「この端末」は無い）。

## 試験

小さな試験（`bun run test`。`apps/web` で `bun test src`）は、`home/weather.test.ts`（天気の番号を言葉と絵に直す・気温・日の言葉・時間ごとの予報・気温の棒）だけ。画面を通した試験（`bun run e2e`。[画面を通した試験](e2e.md)）:

| spec | 確かめる事 |
| --- | --- |
| `access.spec.ts` | `/ui` のログインの画面から登録（`/kiosk`）へ行ける・「やめる」で `/ui` へ戻る・登録済みのタブレットは `/`・`/ui`・`/pair` のどれを開いても `/kiosk` のホームになる |
| `devices.spec.ts`・`acceptance.spec.ts` | 登録の画面（番号・期限切れ・登録できた）と、管理の側。端末を削除されると、登録の番号に戻り、読み込み直しても、そのまま |
| `tablet-app.spec.ts` | アプリの中: 登録の番号から始まり（道は `/kiosk`。人のログインや、やめる先は出ない）、登録するとホームになる・暗くして時計だけ（触ると戻る）・呼び出しや緊急地震速報で明るくなる・暗くする設定にすぐ従う・通話の音量（初めは 80%。変えると、次の通話から）・新しい画面で読み込み直す（1 度だけ。通話の間は待つ） |
| `shell.spec.ts` | 左のレールに、ホーム・部屋（1 つずつ）・人と、いちばん下に「その他」が並ぶ・レールの部屋で部屋の面になり、一覧へ戻るボタンは無い・縦に置いたタブレットとスマホの幅でもレールのまま（狭い幅では、枠ごと横に送れる）・「いまの様子」（ホームの升と、部屋の面の札から開くダイアログ） |
| `sound-panel.spec.ts` | 選んだタブレットで効果音が鳴り、誰が鳴らしたかが出る。同じ部屋のほかのタブレット・ほかの部屋では鳴らない |
| `home.spec.ts` | キオスクのホームが、送らずに見える・天気予報（見出しの右に場所。広げると「日を選ぶ」のラジオ）・ニュース（広げると「分野で絞る」のラジオと、出どころ）・配置・升を広げる・写真・押した時の音（キオスクでは鳴り、端末の設定で切れる。クライアントでは鳴らない）・緊急地震速報で、タブレットの画面が赤くなる |
| `people.spec.ts` | 「人」の数の札（読み上げ「いま N 人」。誰もいなければ札は出ない）と、「人」の面から呼ぶ |
| `realtime.spec.ts` | 管理者が変えたことが、タブレットの画面にも出る・端末を削除されると、ひとりでに登録の番号へ戻る |
| `calls.spec.ts`・`cameras.spec.ts`・`switches.spec.ts`・`sounds.spec.ts` など | `e2e/support.ts` の `openTablet` で、登録済みのタブレットの画面を開いて確かめる（呼ぶ・呼ばれる・映す・点ける・家の音。面の中身は [両方が使う面](screens.md)）。カメラの面を閉じるのは、どちらの側も「〈部屋〉に戻る」（`closeCamera`） |

見た目（[エージェントの道具](../operations/agents.md) の「画面を作る・直す時」の 3）: `apps/web` で `SHOOT_SIZES=portrait,tablet,desktop SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts <名前>`（タブレットの画面は、縦に置いた `portrait`（800×1280）・横に置いた `tablet`・`desktop` で撮る。スマホの幅は、`narrowKiosk` の場面だけ撮り、崩れは数えない）。タブレットの画面の、場面の名前（`shoot.ts` の `SCENES`）:

| 画面 | 場面 |
| --- | --- |
| 登録 | `pair`・`pair-large`・`pair-done`・`pair-expired`・`pair-too-many`・`pair-offline` |
| ホーム | `tablet-home`・`tablet-home-no-photos`・`tablet-home-no-photos-open`・`tablet-home-large`・`tablet-home-news-empty`・`tablet-home-connection-lost`・`tablet-home-call`・`tablet-home-now-open`・`home-missed`・`home-open-clock`・`home-open-weather`・`home-car`（「いまの様子」の升に、車の 1 行） |
| レール | `tablet-rooms-here`（自分の部屋）・`tablet-rooms-offline`（つながらない部屋を選んだ所。塗りの上でも、消えた灯りと「つながらない」）・`tablet-rail-many`（部屋の多い家。列だけが送れ、「その他」は動かない。長い名前は「…」） |
| 部屋 | `tablet-rooms`・`tablet-room-switches`（照明・スイッチの行。点いている・消えている・使えない）・`tablet-room-switches-ha-off`（HA につながっていない）・`tablet-room-light-only`（照明だけの部屋）・`tablet-room-switch-failed`（HA が断った）・`tablet-room-large`（文字サイズ「大」。行のボタンが下の段に回り、下の帯は付けたままにしない）・`tablet-room-empty`（端末の無い部屋。追加する所は案内しない） |
| 人 | `tablet-people` |
| カメラの面 | `camera-tablet`・`tablet-camera-large` |
| その他 | `more-tablet` |
| 放送・まとめて呼ぶ | `dialog-start-call-tablet` |

暗い画面（`DarkScreen`）には、`shoot.ts` の場面が無い（e2e の `tablet-app.spec.ts` が、振る舞いを確かめている）。

## つながり

- [web の全体](README.md)（道で側を分ける `App.tsx`・`side.ts`・`web-build.ts`・`tablet-app.ts`・端末トークン）
- [両方が使う面](screens.md)（借りている面: 部屋・カメラ・人と、その行・部屋の様子の 1 行・続いている通話・出られなかった呼び出し）
- [入口](entry.md)（`Starting`・`Unreachable`）・[クライアント](client.md)（もう一方の側。ログインの画面）
- [地震の知らせ](alerts.md)（`useAlertShowing`）・[通話](calls.md)（`useCallView`・通話の音量の訳・`sounds.ts`）・[サウンドパネル](sound-panel.md)（鳴らす側）・[合図の受け取り](realtime.md)（`soundEffect`・`hello` の版）
- [管理の操作](manage.md)（端末ごとの設定を決める「端末の変更」・キオスクのホームを決める「配置を変える」「天気・ニュース」「写真を入れる」）
- [部品](ui.md)（見た目＝Liquid Glass の形と `kiosk:` の大きさ・`AppShell`・`Rail`・`NavItem`・`HomeTile`・`SetupPage`・`WebPage.tsx`・`LineList`・`DigitBoxes`・`DrainLine`・`Dialog`・文字サイズと色の切り替え・`useTapSound`・`useRoomy`・`Toast`）
- api の側: [devices](../api/modules/devices.md)（ペアリング・端末トークン・端末の設定）・[home](../api/modules/home.md)（配置・天気・ニュース・写真）・[sounds](../api/modules/sounds.md)（効果音の届け先）・[realtime](../api/modules/realtime.md)
- [タブレットのアプリ](../tablet/README.md)（明るさ・通話の音量のプラグイン・画面を消さない）
- [画面を通した試験](e2e.md)・[開発計画](../plan.md)

## まだの事

**キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。作る順は 4 つ。→ [開発計画](../plan.md) の 9 章）。

- **1 つ目は済んだ**（2026-12-01）。壁のタブレットだけのファイル（組み立て・暗い画面・明るさ・通話の音量・効果音の受け口）を、ここへ集めた。道を分け（キオスクは `/kiosk`）、入口の `KioskSide` を足し、タブレットの登録（`Pair`）を、`entry/` から、ここへ移した。
- **2 つ目は済んだ**（2026-12-01〜02）。キオスクだけが使う物（行き先を選ぶ所・行き先の型・「その他」・ホームの掲示板・「いまの様子」）を、`screens/` から、ここへ移し、クライアントのための枝を消した。`alerts/AlertProvider.tsx` は、両方の側に置いてある（`App.tsx` に 1 つ。本物の知らせは端末にだけ届き、クライアントでは、管理者の「試す」だけが出る。2026-12-02 に、置き場所は、いまのままと決めた。作った側が決めた）。
- **3 つ目の、ここの分は済んだ**（2026-12-02）。キオスクを、壁のタブレットの大きさだけに合わせた（どの幅でも、左のレール。下のタブ・部屋の一覧の面・部屋の面の「戻る」・スマホのための枝分かれを消した）。同じ日に、見た目を、クライアントと同じ部品に作り直した（利用者が頼んだ。上の「決まりと、その訳」。その時の形は「ふつうの Web」。2026-12-13 に、Liquid Glass の形へ移した）: レールを `NavButton` の行に、ホームの升を /ui の升の部品に、登録の画面をログインと同じ枠にし、部屋の面・カメラの面・人の面は、クライアントと同じ `screens/` の物に替えた（`kiosk/room/`・`PeopleTab.tsx` は消した）。
- **4 つ目（一部）: クライアントの「設定」。** 面はできた（この画面の見え方・管理・ログアウト。[クライアント](client.md)）。キオスクの画面の編集（ホームの配置・写真・天気とニュース・地震・音・端末ごとの設定）は、まだ、その中のダイアログ。キオスクの側は、決まった物を読んで従う。
- **作り直した形は、壁のタブレットの実機では、まだ確かめていない**（2026-12-02。確かめたのは、e2e と、写真（縦置き・横置き）と、入口を通した Chromium）。
- 部屋が 1 つも無い時の案内を、出さない（レールに、部屋が並ばないだけ）。端末は部屋に属するので、ふつうは起きない。
- **見た目の class が残っている所**（触るファイルでは、増やさず、減らす）は、[部品](ui.md) の「まだの事」に、数と一緒にある（2026-12-13: `home/WeatherDetail.tsx` 36・`NowPanel.tsx` 23・`home/WeatherWidget.tsx` 22・`Pair.tsx` 15・`home/NewsWidget.tsx` 13。`className` の数。数える道具だった、スキルの `visual-classes.sh` は、スキルと一緒に消えた）。
- **壁のタブレット（Android の WebView）での、ガラス（WebGL2）の速さを、実機で確かめていない。** 重い時は、CSS だけの形に落とす切り替えを足す（→ [開発計画](../plan.md) の 9 章）。WebGL2 が無い端末では、ライブラリが、同じ形の CSS の見た目を出す。
- **暗い時の、広げた天気の表の気温の棒**（`bg-ground-deep`）が、地の色に近い（数字は添えてあるので、読める）。
- **言葉がそろっていない所**（e2e が見ているので、まだ `STATUS_WORDS` にそろえていない）: 「いまの様子」の端末の行（「つながっています／つながっていません／いまは分かりません」）。そろえる時は、`shell.spec.ts`・`realtime.spec.ts` も直す。
