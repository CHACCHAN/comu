# キオスク（`apps/web/src/kiosk/`）

> 壁のタブレットの側。道は `/kiosk`。入口の `KioskSide`（登録していなければ登録の番号、登録してあればキオスクの画面）・タブレットの登録 `Pair`・画面の全体を組み立てる `KioskApp` と、壁のタブレットだけがする事（使っていない間は暗くする・通話の音量をそろえる・効果音を受ける）。
> 行き先を選ぶ所（左のレール `KioskNav`）・行き先の型（`place.ts`）・「その他」のダイアログ（`MoreDialog`）も、ここにある。キオスクだけの面（ホーム `home/`・部屋の面とカメラの面 `room/`・人 `PeopleTab`・「いまの様子」 `NowPanel`）も、2026-12-02 から、ここにある（働きの説明は、まだ [両方が使う面](screens.md) の「動き」に書いてある）。両方の側が使う物（様子の決め方・人の一覧・続いている通話など）は、`screens/` から借りている。

## 役目

受け持つ事:

- `/kiosk` を開いた時に、どの画面を出すかを決める事（`KioskSide`）。
- タブレットの登録の、タブレットの側（`Pair`。番号を出す・残りの時間を数える・登録されるのを待つ・登録できた時の喜びの画面）。
- 送り主が端末の時の、画面の全体（`KioskApp`）。行き先を覚え、レールに渡す物を決め、選んだ行き先の面を置き、ダイアログ（「放送・まとめて呼ぶ」「その他」）を開く。
- キオスクの行き先を選ぶ所（`KioskNav.tsx` のレール `KioskRail`。どの幅でも、レール）と、行き先の型・覚え方（`place.ts`）。
- 「その他」のダイアログ（`MoreDialog.tsx`。この端末の部屋と名前・文字サイズ・画面の色・色合い）。
- 使っていない間、ディスプレイを暗くする事（`use-dim-when-idle.ts`・`DarkScreen.tsx`・`screen-brightness.ts`）。
- 通話でつながった時に、通話の音量を、端末ごとの設定にそろえる事（`call-volume.ts`）。
- ほかの画面のサウンドパネルから鳴らされた効果音を、受けて鳴らす事（`use-sound-effect-receiver.ts`）。
- ほかの場所の働きを、壁のタブレットに合わせて置く事: サーバーに新しい画面が出たら読み込み直す（`web-build.ts` の `useReloadOnNewBuild`）・押した時の音を鳴らし、端末の設定に従わせる（`ui/use-tap-sound.ts`。押した時の音があるのは、キオスクだけ。クライアントは鳴らさない。利用者が決めた。2026-12-01）・緊急地震速報が出ている間は暗くしない（`alerts/AlertProvider.tsx` の `useAlertShowing`）。

受け持たない事:

- 両方の側が使う物（部屋とタブレットの様子の決め方・カメラの面の働き `useCameraFace`・人の一覧・続いている通話・出られなかった呼び出し・音のダイアログ・一覧を待つ所・ホームに置ける物の名前 `WIDGETS`）は `apps/web/src/screens/`（[両方が使う面](screens.md)）。キオスクの面は、借りて並べる。
- 地震の知らせを出す事は `apps/web/src/alerts/`（[地震の知らせ](alerts.md)）。`AlertProvider` は `App.tsx` に 1 つあり、api が端末にだけ送る。キオスクは、出ているかを見るだけ。
- 通話の画面と「放送・まとめて呼ぶ」のダイアログは `apps/web/src/calls/`（[通話](calls.md)）。
- 登録の番号を入れる側（管理者）は `apps/web/src/client/manage/AddDeviceDialog.tsx`（[管理の操作](manage.md) の「端末を追加」）。番号を取る・登録されたかを尋ねる呼び出しは `apps/web/src/queries.ts`（`usePairing`・`useClaimPairing`。[web の全体](README.md)）。
- 人のログインは、キオスクには無い（[クライアント](client.md) の `Login`）。
- `/` を開いた送り主を、ここへ送る事は `apps/web/src/App.tsx` の `Dispatch`（[web の全体](README.md)）。
- 送り主を確かめている間・api に届かない時の画面（`Starting`・`Unreachable`）は `apps/web/src/entry/`（[入口](entry.md)）。キオスクは、借りて出す。
- アプリの殻の「つながりません」（画面そのものを読めない時）と、つなぐ先を決めるページは `apps/tablet`（[タブレットのアプリ](../tablet/README.md)）。
- 管理は、キオスクには無い（[クライアント](client.md)）。端末ごとの設定の値を決めるのは、管理の「端末の変更」（[管理の操作](manage.md)）で、持つのは api の [devices](../api/modules/devices.md)。キオスクは、読んで従うだけ。
- 明るさ・音量を実際に変える Android の側（プラグイン）と、画面を消さない設定は `apps/tablet`（[タブレットのアプリ](../tablet/README.md)）。

## 中身

| ファイル | すること |
| --- | --- |
| `KioskSide.tsx` | キオスクの入口（道 `/kiosk`）。送り主が端末なら `KioskApp`、ほかは `Pair`。送り主がまだ分からない間は、`entry/Status.tsx` の `Starting`・`Unreachable` |
| `Pair.tsx` | タブレットの登録。6 桁の番号・残りの時間・登録のしかた・番号を出せない時と期限が切れた時・登録できた時の画面（`Paired`。紙ふぶき） |
| `KioskApp.tsx` | 登録済みのタブレットの画面。`AppShell` に、レール・行き先の中身と、ダイアログ（「放送・まとめて呼ぶ」「その他」）を置き、壁のタブレットだけの働き（暗くする・読み込み直す・効果音を受ける・通話の音量・押した音の設定）を足す |
| `KioskNav.tsx` | 行き先を選ぶ所。`KioskRail`（左のレール。ホーム・部屋を 1 つずつ（名前と、いまの様子の 1 言）・人、いちばん下に「その他」）。下のタブは、無い |
| `place.ts` | キオスクの行き先の型 `Place`・`HOME`・`placeKey`・`useRememberedPlace`（`sessionStorage` の `comu.place`） |
| `MoreDialog.tsx` | 「その他」のダイアログ。「この端末」と部屋の表札・名前、文字サイズ・画面の色・色合い。アプリの中では、版と「つなぐ先を変える」。アプリが古ければ（`appOutdated`）、「アプリが古くなっています。新しいアプリを入れてください」 |
| `DarkScreen.tsx` | 暗くしている間の、真っ黒な画面と時計 |
| `use-dim-when-idle.ts` | `useDimWhenIdle`。しばらく誰も触らないと暗くする（アプリの中だけ）。型 `DimSettings` |
| `screen-brightness.ts` | `setDisplayBrightness(percent \| null)`。APK の中だけ、ディスプレイの明るさを変える |
| `call-volume.ts` | `setCallVolume(percent)`。APK の `CallAudio` プラグインで、Android の「通話の音量」を決める |
| `use-sound-effect-receiver.ts` | `useSoundEffectReceiver`。合図 `soundEffect` を受けて鳴らし、誰が鳴らしたかを出す |
| `PeopleTab.tsx` | 「人」の行き先（`PeopleTab`）。いま呼べる人の、カードの並び。2026-12-02 に `screens/PeopleList.tsx` から分けた（人の一覧 `useOnlinePeople`・`whereOf` は、`screens/` に残る） |
| `RoomStatusLine.tsx` | レールの部屋の、様子の 1 行（`RoomStatusLine`。言葉と、灯り・札の形）。2026-12-02 に `screens/room/room-status.tsx` から分けた（決め方 `useRoomStatus` は、`screens/` に残る） |
| `NowPanel.tsx` | 「いまの様子」。ホームに置く面（`NowPanel`）と、1 行の札（`NowPill`。押すとダイアログ）。2026-12-02 に `screens/` から移した |
| `home/` | ホームの盤（`HomeBoard.tsx`）と、置く面（`ClockWidget`・`WeatherWidget`・`WeatherDetail`・`NewsWidget`・`PhotoWidget`）・天気の言い方（`weather.ts`・`weather.test.ts`）。2026-12-02 に `screens/home/` から移した（ホームに置ける物の名前 `widgets.tsx` は、管理の「ホームの配置を変える」も使うので、`screens/home/` に残る）。働きは [両方が使う面](screens.md) の「キオスクのホーム」 |
| `room/` | 部屋の面（`RoomScreen.tsx`）・カメラの面（`CameraScreen.tsx`）・タブレットとカメラのカード（`TabletCard.tsx`・`CameraCard.tsx`）・その絵（`device-pictures.tsx`）。2026-12-02 に `screens/room/` から移した。照明・スイッチのカード（`SwitchCard.tsx`。働きは `screens/room/use-switch-control.ts`）は、2026-12-02 に足した。働きは [両方が使う面](screens.md) の「部屋の面」「カメラの面」 |

試験のファイル（`*.test.ts`）は、`home/weather.test.ts` だけ。ほかは e2e で確かめる（下の「試験」）。

## 外との約束

### 出している物

`kiosk/` の外から使うのは `KioskSide` だけ（`App.tsx` の道 `/kiosk`）。ほかは、`kiosk/` の中だけで使う。

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `KioskSide` | props なし | `App.tsx`（道 `/kiosk`） |
| `Pair` | `{ onPaired: () => void }`（登録が済み、喜びの画面も終わった時に呼ぶ） | `KioskSide.tsx`（送り主が端末でない時） |
| `KioskApp` | `{ device: DevicePrincipal }` | `KioskSide.tsx`（送り主が端末＝`me.data.kind === "device"` で、登録の画面を出していない時） |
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

### 行き先を選ぶ所（`KioskNav.tsx`）

行き先を選ぶ所は、どの幅でも、左のレール `KioskRail`（`ui/Rail.tsx`）。下のタブと、部屋の一覧の面は、持たない（2026-12-02 に、無くした。キオスクは、壁のタブレットの大きさだけに合わせる）。

| | `KioskRail` |
| --- | --- |
| 並ぶ物 | ホーム・部屋（1 つずつ、名前と、いまの様子の 1 言）・人（「いま N 人」か「いません」）。いちばん下に「その他」 |
| 部屋を開く | レールの部屋を押す（`{ kind: "room" }`）。部屋の面に、一覧へ戻るボタンは無い |
| 送る所 | レールは動かず、中身（`main`）だけが送られる。部屋が多ければ、レールだけを送れる（利用者が決めた） |

- `navigation`「行き先」。選んである物に `aria-current="page"`。
- レールの部屋の 1 言は、`screens/room/room-status.tsx` の `useRoomStatus` と、`RoomStatusLine.tsx`（クライアントの部屋の一覧と同じ決め方。決め方は [両方が使う面](screens.md) の「部屋の様子の決め方」）。自分の部屋には「ここ」（`selfDeviceId`）。
- 管理・設定の行き先は、無い（クライアントだけ）。部屋が 1 つも無い時の 1 言も、出さない。

### 面に渡す物と、`screens/` から借りている物

| 物 | キオスクが渡す物 |
| --- | --- |
| `HomeBoard`（`home/HomeBoard.tsx`。ここ） | `owner={{ roomName, deviceName }}`（時計の上に、部屋の表札）・`fit`。暗くなったら `key` を変える |
| `PeopleTab`（`PeopleTab.tsx`。ここ）・`useOnlinePeopleCount`（`screens/PeopleList.tsx`） | `selfUserId` は渡さない（全員が出る） |
| `Lists`（`screens/`） | 部屋の行き先の、待つ・取れない |
| `RoomScreen`・`CameraScreen`（`room/`。ここ） | `selfDeviceId`（クライアントの面は、`client/ClientRooms.tsx`・`ClientRoom.tsx`・`ClientCamera.tsx`） |
| `useRoomStatus`（`screens/room/room-status.tsx`）・`RoomStatusLine`（`RoomStatusLine.tsx`。ここ） | `KioskRail` が、レールの部屋の 1 言に使う |

キオスクの面が `screens/` から借りる物: `MissedCalls`（ホーム）・`OngoingCalls` の `useActivity` ほか（部屋の面・カメラの面・人・「いまの様子」）・`roomPlanOf`・`tabletStateOf`・`SoundDialog`（部屋の面）・`useCameraFace`（カメラの面）・`useOnlinePeople`・`whereOf`（人）・`home/widgets.tsx` の面の形と `WIDGETS`（ホーム）。

ほかの場所から借りる物: `calls/` の `useStartCall`・`useCallView`・`StartCallDialog`（`selfDeviceId` を渡す）、`alerts/` の `useAlertShowing`、`queries.ts` の `useRooms`・`useDevices`・`useCameras`・`useSwitches`、`ui/` の `AppShell`・`Presence`・`useTapSound`・`useRoomy`、`web-build.ts` の `useReloadOnNewBuild`。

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
| 行き先 | `navigation`「行き先」の中のボタン。レールは「ホーム」・部屋の名前（読み上げの説明に、いまの様子。自分の部屋は「ここ」）・「人」（「いま N 人」「いません」）・「その他」 |
| その他 | `dialog`「その他」・`radiogroup`「文字サイズ」「画面の色」「色合い」 |
| 暗い画面 | `dialog`「暗くしています。画面に触ると、戻ります」 |
| 登録の画面 | `heading`「管理者の画面で、この番号を入れてください」（`h1` の `aria-label`。`e2e/support.ts` の `readCode` は `/この番号を入れてください/` で探す）・`img`「番号 1 2 3 4 5 6」・`link`「やめる」（ブラウザだけ） |

部屋の面・人・「いまの様子」などの名前は、[両方が使う面](screens.md) にある。

## 動き

### 入口: `KioskSide`

| 送り主（`useMe`） | 出る物 |
| --- | --- |
| まだ 1 度も分かっていない | 待っていれば `Starting`、届かなければ `Unreachable`（[入口](entry.md)） |
| 端末 | `KioskApp` |
| 誰でもない | `Pair`（登録の番号） |
| 利用者（ログインしている人） | `Pair`。キオスクには、人のログインも、人の画面も出さない。その端末を、タブレットにする所だから |

- 登録の画面を出したら、`pairing` という印を立てる。登録できて、送り主が端末になっても、`Pair` が `onPaired` を呼ぶ（喜びの画面が終わる）まで、`Pair` を出し続ける。印が無いと、「登録できました」を出す前に、`KioskApp` に替わってしまう。
- 1 度分かった送り主は、確かめ直しに失敗しても、そのまま使う。
- 管理者が端末を削除すると、`fetchMe` がトークンを捨て、送り主が誰でもなくなる。キオスクは、ひとりでに登録の番号（`Pair`）に戻る。読み込み直しても、そのまま。

### タブレットの登録: `Pair`

流れ:

1. `useMe` が済み、まだ端末でなければ、`usePairing` が番号をもらう（`POST /api/pairing`）。待つ間は「番号を用意しています」と、空の札。
2. 番号（6 桁）を、1 桁ずつ紺の札にして、3 桁ずつに分けて出す。見出しは「管理者の画面で、この番号を入れてください」。読み上げの名前は「番号 1 2 3 4 5 6」。
3. 残りの時間を、10 個の灯り（1 分が 1 つ）と言葉（「この番号は、あと 9 分 12 秒 使えます」）で出す。残りが 1 分を切ると、時計の印が点滅する。
4. `useClaimPairing` が、2 秒ごとに「登録されたか」を尋ねる（`POST /api/pairing/claim`）。その下に「登録されるのを待っています」。
5. 登録されると、端末トークンをその場で保存し、「登録できました」（紙ふぶき。「この端末は「〈名前〉」として使えます。」）を 2.6 秒出してから、`onPaired` を呼ぶ（「ホームへ進む」で、待たずに進める）。その時に、短い知らせ「この端末を登録しました」を出す。`KioskSide` が、同じ道（`/kiosk`）のまま、`KioskApp` に替える。
6. 右（狭い画面では下）に「登録のしかた」の 3 つの手順（`Panel` と `ListRow`）。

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
| 番号を出せなかった（`pairing.isError`） | 「番号を出せませんでした」と訳（取りすぎは「番号を取りすぎました。少し待ってから、もう一度試してください。」）。「もう一度試す」 |
| 期限が切れた（残りが 0、か、`claim` が `pairing_not_found`） | 「番号の期限が切れました」「番号が使えるのは 10 分間です。新しい番号を出して、もう一度登録してください。」。「番号を取り直す」 |
| 尋ねるのに失敗している（届かない） | 番号は出したまま、「サーバーに届きません。つながるまで、このまま待ちます。」 |
| 番号を出す前に、もう登録されていた | 何も出さずに、すぐ `onPaired` を呼ぶ（喜びの画面は出さない。`Pair.tsx` の `Leave`） |

覚える事:

- 番号の札の大きさは、入れ物の幅で決まる（`@container` と `cqw`）。部屋の向こうからでも読める大きさにする。
- 右上の「やめる」（`/ui` へ。ログインの画面に戻る）は、ブラウザだけ。アプリには、戻る先が無い。
- 下の帯に、文字サイズと、アプリの版・「つなぐ先を変える」（`ui/AppBuild.tsx`）。つなぐ先を間違えた時に、ここから直せる。
- 管理者の側（番号を入れる）は [管理の操作](manage.md) の「端末を追加」。api の側は [devices](../api/modules/devices.md)。

### 組み立て（`KioskApp`）

形は「のれん＋まど」（2026-11-30 に、利用者が決めた。枠は `ui/Shell.tsx` の `AppShell`。どの幅でも、左のレール）。クライアントは、別の形（上の帯の「ふつうの Web」。[クライアント](client.md)）。行き先ごとに、`screens/` の面を置く。

| 行き先 | 置く物 |
| --- | --- |
| ホーム | `HomeBoard`（時計の上に、部屋の表札） |
| 部屋 | `Lists` の中に `RoomScreen`。行き先に `cameraId` があり、そのカメラがその部屋にあれば `CameraScreen` |
| 人 | `PeopleTab` |
| その他（ダイアログ） | `MoreDialog`（「この端末」と部屋の表札・名前、文字サイズ・画面の色・色合い。アプリの中では、版と「つなぐ先を変える」。アプリが古ければ、その知らせ（入れ替えるのは管理者なので、ホームには出さない。作った側が決めた）。ログアウトは無い） |

- 管理・設定の行き先は、無い（行き先の型に無い。クライアントが覚えた `settings` は、ホームになる）。
- **合わせる大きさは、壁のタブレットだけ**（横に置いた 1280×800 と、縦に置いた 800×1280。見た目の検査「崩れ 0 件」も、この 2 つで見る）。スマホのための形は、持たない（スマホ・パソコンは `/ui`）。
  - 縦に置いたタブレット: レールは同じ幅のまま。ホームは縦に積み（`useRoomy()` でない。「いまの様子」は、いちばん上の札）、部屋と人のカードは 1 列、部屋の面の下の帯と、カメラの面の下の段は、2 段に折り返す。
  - タブレットより狭い幅（スマホで `/kiosk` を開いた時）: 枠（`AppShell`）は 768px より狭くならず、枠ごと横に送れる（レールが左、面が右）。崩れずに、押せて読めるだけの形で、見た目の検査には入れない。ダイアログ・通話の画面・地震の知らせは、枠の外（画面の幅）に出る。
- 自分の印: レールの、自分の部屋に「ここ」。部屋の面では、自分のカードが先頭で「この端末」（「呼ぶ」「音」は押せない。訳は「自分は呼べません」）。
- 「放送・まとめて呼ぶ」は、端末が 2 台以上ある時（自分のほかにある時。`devices.length > 1`）だけ出す。
- ホームは、広くて背のある画面（`useRoomy()`）で、見えている広さにぴったり収める（`fit`）。
- 部屋の名前は、一覧が取れるまで分からないので、その間は「部屋」と出す。

クライアントと違う所は、[両方が使う面](screens.md) の「クライアントとキオスクの違い」にも並べてある。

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
- 暗くなったら、行き先をホームに戻す（次に来た人が、家の入口の画面から始められるように）。ホームで広げていた面も、元の配置に戻る（`KioskApp` が `HomeBoard` の `key` を変える）。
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
- **登録の画面の枠は `Shell`**（行き先の無い画面の枠。スマホの幅でも読める）。レールのある `AppShell` は、登録した後の物。くり返す動きは 2 つ（待っている印の 3 つの点・残りが 1 分を切った時の時計の点滅）。
- **`kiosk/` は、`client/` を import しない。** 借りるのは、`screens/`・`ui/`・`calls/`・`alerts/`・`realtime/`・`entry/Status.tsx`（`Starting`・`Unreachable`）と、`src/` の直下の物。

踏みやすい穴:

- ブラウザで登録したタブレット（端末トークンが `localStorage` にある）も、`KioskApp` になる。その時、暗くする・明るさ・通話の音量は、何もしない。読み込み直す・押した時の音の設定・効果音を受ける事は、ブラウザでも働く。e2e の多くは、この形で確かめている。
- `useDimWhenIdle` は、通話の画面が出ているかを、自分でも見る（`useCallView`）。`KioskApp` が渡すのは、緊急地震速報（`keepAwake`）だけ。
- `Pair` は、1 秒ごとに描き直す（`useNow(1_000)`）。中で時間を数える部品（`Paired`）は、出した時から 1 度だけ数えるように、`useRef` で持っている。
- `usePairing` は `POST`（番号を作る）を `useQuery` で呼ぶ。画面を開くたびに 1 度だけ作る。取り直す時は `refetch`（[web の全体](README.md) の「踏みやすい穴」）。
- 喜びの画面を出すのは、この画面で番号を出していて、登録された時だけ（`justPaired`）。
- `Pair` は、登録できても、自分では道を変えない（`Navigate` を使わない）。替えるのは `KioskSide`（`onPaired` で、印を下ろす）。
- `HomeBoard` の `key` は、暗くなる時と、戻る時の 2 度変わる。そのたびに、`HomeBoard` は作り直される（広げていた面を、元の配置に戻すため）。

## 試験

小さな試験（`bun run test`。`apps/web` で `bun test src`）は、`home/weather.test.ts`（天気の番号を言葉と絵に直す・気温・日の言葉・時間ごとの予報・気温の棒）だけ。画面を通した試験（`bun run e2e`。[画面を通した試験](e2e.md)）:

| spec | 確かめる事 |
| --- | --- |
| `access.spec.ts` | `/ui` のログインの画面から登録（`/kiosk`）へ行ける・「やめる」で `/ui` へ戻る・登録済みのタブレットは `/`・`/ui`・`/pair` のどれを開いても `/kiosk` のホームになる |
| `devices.spec.ts`・`acceptance.spec.ts` | 登録の画面（番号・期限切れ・登録できた）と、管理の側。端末を削除されると、登録の番号に戻り、読み込み直しても、そのまま |
| `tablet-app.spec.ts` | アプリの中: 登録の番号から始まり（道は `/kiosk`。人のログインや、やめる先は出ない）、登録するとホームになる・暗くして時計だけ（触ると戻る）・呼び出しや緊急地震速報で明るくなる・暗くする設定にすぐ従う・通話の音量（初めは 80%。変えると、次の通話から）・新しい画面で読み込み直す（1 度だけ。通話の間は待つ） |
| `sound-panel.spec.ts` | 選んだタブレットで効果音が鳴り、誰が鳴らしたかが出る。同じ部屋のほかのタブレット・ほかの部屋では鳴らない |
| `home.spec.ts` | 押した時の音（キオスクでは鳴り、端末の設定で切れる。クライアントでは鳴らない）・緊急地震速報で、タブレットの画面が赤くなる |
| `realtime.spec.ts` | 管理者が変えたことが、タブレットの画面にも出る・端末を削除されると、ひとりでに登録の番号へ戻る |
| `calls.spec.ts`・`cameras.spec.ts`・`switches.spec.ts`・`sounds.spec.ts`・`shell.spec.ts` など | `e2e/support.ts` の `openTablet` で、登録済みのタブレットの画面を開いて確かめる（呼ぶ・呼ばれる・映す・点ける・家の音。面の中身は [両方が使う面](screens.md)） |

見た目（スキル `comu-screen` の手順 7）: `apps/web` で `SHOOT_SIZES=portrait,tablet,desktop SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts <名前>`（タブレットの画面は、縦に置いた `portrait`（800×1280）・横に置いた `tablet`・`desktop` で撮る。スマホの幅は、`narrowKiosk` の場面だけ撮り、崩れは数えない）。タブレットの画面の、場面の名前（`shoot.ts` の `SCENES`）:

| 画面 | 場面 |
| --- | --- |
| 登録 | `pair`・`pair-large`・`pair-done`・`pair-expired`・`pair-too-many`・`pair-offline` |
| ホーム | `tablet-home`・`tablet-home-large`・`tablet-home-connection-lost`・`tablet-home-call`・`tablet-home-now-open`・`home-missed`・`home-open-clock`・`home-open-weather` |
| 部屋 | `tablet-rooms`・`tablet-rooms-here`・`tablet-room-switches`（照明・スイッチのカード。点いている・消えている・使えない）・`tablet-room-switches-ha-off`（HA につながっていない）・`tablet-room-light-only`（照明だけの部屋。1 枚なので横に広い）・`tablet-room-switch-failed`（HA が断った） |
| 人 | `tablet-people` |
| カメラの面 | `camera-tablet` |
| その他 | `more-tablet` |

暗い画面（`DarkScreen`）には、`shoot.ts` の場面が無い（e2e の `tablet-app.spec.ts` が、振る舞いを確かめている）。

## つながり

- [web の全体](README.md)（道で側を分ける `App.tsx`・`web-build.ts`・`tablet-app.ts`・端末トークン）
- [両方が使う面](screens.md)（借りている面: ホームの掲示板・部屋・カメラ・人・「いまの様子」・部屋の様子の 1 言）
- [入口](entry.md)（`Starting`・`Unreachable`）・[クライアント](client.md)（もう一方の側。ログインの画面）
- [地震の知らせ](alerts.md)（`useAlertShowing`）・[通話](calls.md)（`useCallView`・通話の音量の訳・`sounds.ts`）・[サウンドパネル](sound-panel.md)（鳴らす側）・[合図の受け取り](realtime.md)（`soundEffect`・`hello` の版）
- [管理の操作](manage.md)（端末ごとの設定を決める「端末の変更」）
- [部品](ui.md)（`AppShell`・`Rail`・`Dialog`・文字サイズと色の切り替え・`useTapSound`・`useRoomy`・`Toast`）
- api の側: [devices](../api/modules/devices.md)（ペアリング・端末トークン・端末の設定）・[sounds](../api/modules/sounds.md)（効果音の届け先）・[realtime](../api/modules/realtime.md)
- [タブレットのアプリ](../tablet/README.md)（明るさ・通話の音量のプラグイン・画面を消さない）
- [画面を通した試験](e2e.md)・[開発計画](../plan.md)

## まだの事

**キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。作る順は 4 つ。→ [開発計画](../plan.md) の 9 章）。

- **1 つ目は済んだ**（2026-12-01）。壁のタブレットだけのファイル（組み立て・暗い画面・明るさ・通話の音量・効果音の受け口）を、ここへ集めた（組み立ての部品の名前は、側の名前にそろえて `KioskApp`）。両方が使う面は、まだ `screens/` にある。見た目と動きは、変えていない。
- **道を分けた**（2026-12-01）。キオスクの道は `/kiosk`。入口の `KioskSide` を足し、タブレットの登録（`Pair`）を、`entry/` から、ここへ移した。
- **2 つ目は、ここの分は、ほぼ済んだ**（2026-12-01）。クライアントが自分の形を持ったので、キオスクだけが使う物（行き先を選ぶ所・行き先の型・「その他」）を、`screens/` から、ここへ移した（`KioskNav.tsx`・`place.ts`・`MoreDialog.tsx`）。クライアントのための枝（管理の行き先・`noRooms`・「ログアウト」の `children`・時計の上のあいさつ・管理者への 1 言）は、消した。ホームの掲示板（`home/`）・「いまの様子」（`NowPanel.tsx`）・部屋の面とカメラの面（`room/`）・人（`PeopleTab.tsx`）・レールの様子の 1 行（`RoomStatusLine.tsx`）は、2026-12-02 に、`screens/` から、ここへ移した（`git mv` と import だけ。`PeopleTab` と `RoomStatusLine` は、ファイルを分けた）。残っている物:両方が使う面（部屋・カメラ・人）には、`selfDeviceId` などの props が残る（[両方が使う面](screens.md) の「まだの事」）。`alerts/AlertProvider.tsx` は、両方の側に置いてある（`App.tsx` に 1 つ。本物の知らせは端末にだけ届き、クライアントでは、管理者の「試す」だけが出る。2026-12-02 に、置き場所は、いまのままと決めた。作った側が決めた）。
- **3 つ目の、ここの分は済んだ**（2026-12-02）: キオスクを、壁のタブレットの大きさだけに合わせた。どの幅でも、左のレール。下のタブ（`KioskTabs`・`ui/BottomTabs.tsx`）・部屋の一覧の面（`RoomIndex`・行き先の `rooms`）・部屋の面の「戻る」・キオスクだけの面の、スマホのための枝分かれを、消した。縦に置いたタブレットとスマホの幅は、e2e の `shell.spec.ts` が確かめる。ホームの掲示板（`home/`）の中の、狭い画面のための枝（`HomeBoard.tsx` の高さの式・`NewsWidget.tsx` の `md:`）も消し、`WeatherDetail.tsx` の日の札は、面の幅（container query）で 2 段と 4 段を選ぶ。
- **4 つ目（一部）: クライアントの「設定」。** 面はできた（この画面の見え方・管理・ログアウト。[クライアント](client.md)）。キオスクの画面の編集（ホームの配置・写真・天気とニュース・地震・音・端末ごとの設定）は、まだ、その中のダイアログ。キオスクの側は、決まった物を読んで従う。
- 部屋が 1 つも無い時の案内を、出さない（レールに、部屋が並ばないだけ）。端末は部屋に属するので、ふつうは起きない。
- **見た目の class が残っている**（スキルの「借り」。触るファイルでは、増やさず、減らす）。数は `bash .claude/skills/comu-screen/scripts/visual-classes.sh kiosk` で見られる。`Pair.tsx`（番号の札・残りの灯り・紙ふぶき）に多い。見出しも、`ui/Heading.tsx` の `PageHeading` でなく、自分の class で書いている。
- **1 行より長い説明が残っている所**（決まりは「短い 1 行まで」）: `Pair.tsx` の、期限が切れた時の訳（2 つの文）。
