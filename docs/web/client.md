# クライアント（`apps/web/src/client/`）

> スマホ・パソコンの側。道は `/ui`。入口の `ClientSide`（ログインしていなければログインの画面、ログインした人ならクライアントの画面）・ログインの画面 `Login`・画面の全体を組み立てる `ClientApp`・行き先（`ClientNav`・`place.ts`）・ホーム（`ClientHome`。すぐ呼べる一覧）・部屋の一覧（`ClientRooms`）・部屋の面（`ClientRoom`）・カメラの面（`ClientCamera`）・人（`ClientPeople`）・「設定」の面（`Settings`。管理者には、その中に `Manage`）と、管理のダイアログ（`client/manage/`）。
> どの面も、細い線で区切った段と一覧で組む（利用者が決めた。2026-12-01。「基本すべて統一して、そういったデザインに」）。`screens/`（[両方が使う面](screens.md)）から借りるのは、様子の決め方・「いまの通話」・出られなかった呼び出し・効果音を選ぶダイアログなど、働きの方。
> 見た目は「ふつうの Web」の形（上の帯に行き先・四角いボタン・細い線の格子・角のあるゴシック。手本は mistral.ai。利用者が頼んだ。2026-12-01）。キオスクの見た目（のれん＋まど・ぷっくりしたボタン）とは、別。

## 役目

受け持つ事:

- `/ui` を開いた時に、どの画面を出すかを決める事（`ClientSide`）。
- まだログインしていない時の、ログインの画面（`Login`）。
- 送り主が利用者の時の、画面の全体（`ClientApp`）。行き先を覚え、上の帯（行き先）を出し、選んだ行き先の面を置き、ダイアログ（管理の物・「放送・まとめて呼ぶ」）を開く・閉じる。
- クライアントの行き先（`ClientNav`・`place.ts`）。ホーム・部屋・人・設定の 4 つ。どの幅でも、上の帯（Web のヘッダーの形）に並ぶ。
- クライアントの見た目の印を付ける事（`ClientSide` が、出ている間、`html[data-side="client"]` を付ける。見た目そのものは、`src/client.css` と `ui/` の部品。[部品](ui.md) の「クライアントの見た目」）。
- クライアントのホーム（`ClientHome`）。手元の端末でいちばんしたい事＝「呼ぶ」を、開いてすぐ押せる一覧。
- クライアントの、部屋の一覧（`ClientRooms`）・1 つの部屋の面（`ClientRoom`）・カメラの面（`ClientCamera`）・人（`ClientPeople`）。どれも、ホームと同じ、細い線の一覧。
- サーバーとつながっていない時の知らせを、どの行き先でも、上の帯のすぐ下に出す事（`ClientApp` が、`WebShell` の `notice` に `ConnectionNotice` を置く）。
- 「設定」の面（`Settings`）。この画面の見え方（文字サイズ・画面の色・色合い）と「ログアウト」。管理者には、その間に、部屋と端末の管理（`Manage`）。
- 管理のダイアログ（`client/manage/`）。中身は、別のページ [管理の操作](manage.md)。
- 部屋が 1 つも無い時の案内（管理者と、ほかの人で、言葉を変える）。

受け持たない事:

- 「いまの通話」・出られなかった呼び出し・効果音を選ぶダイアログ（`SoundDialog`）・待つ／取れない（`Lists`）は `apps/web/src/screens/`（[両方が使う面](screens.md)）。クライアントは、借りて並べ、props を渡すだけ。キオスクの面（`RoomScreen`・`CameraScreen`・`PeopleTab`。2026-12-02 から `kiosk/` にある）は、借りていない。
- 様子と、主役の決め方（`tabletStateOf`・`roomPlanOf`・`useRoomStatus`）・カメラの面の働き（`useCameraFace`）・人の一覧（`useOnlinePeople`）は `screens/`。キオスクの面と、同じ物を使う。映像の窓（`CameraStage`）は `cameras/`。
- 壁のタブレットのホーム（時計・天気予報・ニュース・写真の掲示板。`kiosk/home/HomeBoard.tsx`）は、クライアントには置かない（手元の端末には、時計も天気も別にある）。置くのは、キオスクだけ。
- 壁のタブレットだけの物（部屋が並ぶレール・「その他」のダイアログ・暗くする・新しい画面で読み込み直す・効果音を受ける・通話の音量）は `apps/web/src/kiosk/`（[キオスク](kiosk.md)）。クライアントには、置かない。
- 通話の画面と「放送・まとめて呼ぶ」のダイアログは `apps/web/src/calls/`（[通話](calls.md)）。
- ログインそのもの（OIDC）は api の [auth](../api/modules/auth.md)。`Login` は、`/api/auth/login` へ、ブラウザを移すだけ。
- タブレットの登録は `apps/web/src/kiosk/`（[キオスク](kiosk.md) の `Pair`）。`Login` には、そこ（`/kiosk`）への小さなリンクがあるだけ。
- `/` を開いた送り主を、ここへ送る事は `apps/web/src/App.tsx` の `Dispatch`（[web の全体](README.md)）。
- 送り主を確かめている間・api に届かない時の画面（`Starting`・`Unreachable`）は `apps/web/src/entry/`（[入口](entry.md)）。クライアントは、借りて出す。
- 管理者かどうかを決める事は api（[auth](../api/modules/auth.md)）。画面は `user.isAdmin` を見て、出す・出さないを決めるだけ。api も断る。

## 中身

| ファイル・ディレクトリ | すること |
| --- | --- |
| `ClientSide.tsx` | クライアントの入口（道 `/ui`）。送り主が利用者なら `ClientApp`、端末かアプリの中なら `/kiosk` へ移し、誰でもなければ `Login`。送り主がまだ分からない間は、`entry/Status.tsx` の `Starting`・`Unreachable`。出ている間、`html[data-side="client"]` を付ける |
| `Login.tsx` | ログインの画面（Web の入口のページの形）。上の帯に「comu」、大きな見出しと「ログイン」・小さな「タブレットとして登録する」、右（スマホでは下）に、名札の間を声が行き来する絵（`RoomsTalking`） |
| `ClientApp.tsx` | ログインした利用者の画面。`WebShell`（`ui/WebPage.tsx`）に、上の帯（`ClientNav`）・サーバーとつながっていない時の知らせ（`notice`）・行き先の中身と、開いているダイアログ（管理の物・「放送・まとめて呼ぶ」）を置く |
| `place.ts` | クライアントの行き先の型（`ClientPlace`）と、覚える所（`useClientPlace`。sessionStorage）・面を出し直す鍵（`clientPlaceKey`） |
| `ClientNav.tsx` | 行き先を選ぶ所。上の帯（`ui/TopBar.tsx`）に、「comu」と、ホーム・部屋・人（いまいる人の数）・設定。「設定」は、広い画面では、右の端 |
| `ClientHome.tsx` | ホーム（すぐ呼べる一覧）。見出しと「放送・まとめて呼ぶ」→ 出られなかった呼び出し・いまの通話 → 部屋ごとの升に、タブレット（「呼ぶ」）とカメラ（「映す」）の行 → つながっている人（「呼ぶ」） |
| `ClientRooms.tsx` | 部屋の一覧。見出し「部屋」と「放送・まとめて呼ぶ」→ 部屋ごとの行（名前と、いまの様子。押すと、部屋の面）。部屋が無ければ、案内（`empty`） |
| `ClientRoom.tsx` | 1 つの部屋の面。見出し（部屋の名前。上に、一覧へ戻る「部屋」）と「〈部屋〉 を呼ぶ」「放送・まとめて呼ぶ」→ いまの通話 → タブレット（「呼ぶ」「音」）・カメラ（「映す」）・照明とスイッチ（「点ける」「消す」）の行。「音」で、効果音を選ぶダイアログ（`screens/room/SoundDialog.tsx`）を開く |
| `ClientCamera.tsx` | カメラの映像の面。見出し（カメラの名前。上に、部屋の面へ戻る「〈部屋〉」）と、主役（「〈部屋〉 を呼ぶ」か「ほかの部屋に知らせる」）→ 映像と首振り（`cameras/CameraStage.tsx`）→「元の向き」「音は聞こえません」 |
| `ClientPeople.tsx` | 「人」。見出し「つながっている人」→ いま comu を開いている人の行（「呼ぶ」）。誰もいなければ、案内 |
| `rows.tsx` | どの面も使う、行の部品（`ui/LineList.tsx` の `LineRow` に、中身を入れた物）: `TabletRow`（タブレット 1 台。様子・「呼ぶ」。`onSound` を渡すと、部屋の面の形＝「音」・いつからつながらないか・押せない訳）・`CameraRow`（カメラ 1 台。「映す」。`full` は、部屋の面の形＝首振りの印）・`PersonRow`（1 人。「呼ぶ」。`full` は、人の面の形＝押せない訳も言う）・`SwitchRow`（照明・スイッチ 1 つ。様子と「点ける」「消す」（スイッチは「入れる」「切る」）。使えない時の訳。2026-12-02）・`RoomRow`（部屋 1 つ。押すと開く。様子の 1 行）・`CallButton`（行の「呼ぶ」） |
| `Settings.tsx` | 「設定」の面。「この画面」（文字サイズ・画面の色・色合い）・管理者の `Manage`（`children`）・「ログイン」（名前と「ログアウト」）・版 |
| `Manage.tsx` | 部屋と端末の管理（管理者だけ。「設定」の面の中）。段「部屋と端末の管理」（「端末を追加」「部屋を追加」）→ 部屋ごとの升（`RoomLedger`。名前・「変更」・つながるかの 1 言・端末とカメラの行）→ 家じゅうで同じ設定の升（ホームの画面・地震の知らせ・家の音） |
| `manage-parts.tsx` | `Manage` の部屋の升が使う物: 部屋につながるか（`useRoomState`・`ReachLine`）・端末の行の様子（`DeviceDetail`）・`devicesOf`・`camerasOf` |
| `manage/` | 管理のダイアログ 11 個と、共通の欄・決まり（`home-layout.ts`・`room-image.ts`）。→ [管理の操作](manage.md) |

`client/` の直下に、試験のファイル（`*.test.ts`）は無い（`client/manage/` には 2 つある。[管理の操作](manage.md)）。

## 外との約束

### 出している物

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `ClientSide` | props なし | `App.tsx`（道 `/ui`） |
| `Login` | props なし | `ClientSide.tsx`（送り主が誰でもなく、アプリの中でない時） |
| `ClientApp` | `{ user: UserPrincipal }` | `ClientSide.tsx`（送り主が利用者＝`me.data.kind === "user"` の時） |
| `ClientNav` | `{ place; onChoose(place); online }` | `ClientApp.tsx` だけ |
| `ClientHome` | `{ userId; cameras; calling; onOpenCamera(roomId, cameraId); onBroadcast?; empty }`（部屋と端末は、中の `Lists` が取る） | `ClientApp.tsx` だけ |
| `ClientRoom` | `{ room; devices; cameras; switches; calling; canManage; onOpenCamera(cameraId); onBroadcast?; onBack }`（`devices`・`cameras`・`switches` は、その部屋の物だけ） | `ClientApp.tsx` だけ |
| `ClientRooms` | `{ rooms; devices; cameras; switches; onOpen(roomId); onBroadcast?; empty }` | `ClientApp.tsx` だけ |
| `ClientCamera` | `{ camera; room; devices; calling; onClose; onBroadcast? }`（`devices` は、その部屋の物だけ） | `ClientApp.tsx` だけ |
| `ClientPeople` | `{ userId; calling }` | `ClientApp.tsx` だけ |
| `TabletRow`・`CameraRow`・`PersonRow`・`RoomRow`・`CallButton`（`rows.tsx`） | `TabletRow`: `{ device; state; calling; primary?; onSound? }`。`CameraRow`: `{ camera; onOpen; primary?; full? }`。`PersonRow`: `{ person; activity; calling; online?; primary?; full? }`。`SwitchRow`: `{ item }`。`RoomRow`: `{ name; status; onOpen }`。`CallButton`: `{ label; pending; disabled; onCall; primary? }` | `ClientHome.tsx`・`ClientRoom.tsx`・`ClientRooms.tsx`・`ClientPeople.tsx` |
| `Settings` | `{ user; children? }`（`children` は、管理者の `Manage`） | `ClientApp.tsx` だけ |
| `Manage` | `{ rooms; devices; cameras; onAddRoom; onAddDevice; onEditRoom(room); onEditDevice(device); onEditCamera(camera); onEditSounds; onEditSoundEffects; onEditHomeLayout; onEditHomeSettings; onEditQuakeSettings; onEditHomePhotos }` | `ClientApp.tsx` だけ |

`client/` の外から使うのは `ClientSide` だけ（`App.tsx`）。`client/manage/` のダイアログを import しているのも、`ClientApp.tsx` だけ。

### 行き先（`place.ts`）

```ts
type ClientPlace =
  | { kind: "home" }                                   // ホーム（すぐ呼べる一覧）
  | { kind: "rooms" }                                  // 部屋の一覧
  | { kind: "room"; roomId: string; cameraId?: string } // 1 つの部屋。cameraId があれば、カメラの面
  | { kind: "people" }                                 // 人
  | { kind: "settings" };                              // 設定
```

- `clientPlaceKey(place)`: 中身の面を出し直す鍵（`WebShell` の `page`）。`home`・`rooms`・`people`・`settings`・`room:<id>`・`room:<id>:camera:<id>`。
- `useClientPlace(valid)`: 選んだ行き先を `sessionStorage` の `comu.place` に JSON で覚える。読み込み直しても、同じ所に戻る。ブラウザを開き直すと、ホームから。覚えていた部屋が消えていた時は、`ClientApp` の `valid` が false を返し、ホームになる。
- キオスクの行き先は、別の型（`kiosk/place.ts`）。覚える鍵は同じ（1 つのブラウザのタブは、どちらかの側にしかならない。相手の側の知らない行き先は、ホームになる）。

### 道（URL）

| 道 | 出る物 |
| --- | --- |
| `/ui` | `ClientSide`。ログインしていなければ `Login`、ログインした人なら `ClientApp`。タブレット（アプリの中・端末トークンで来た送り主）は、`/kiosk` へ移る |
| `/ui?login=failed` | `Login` が「ログインできませんでした。もう一度試してください。」を出す。api は `/?login=failed` へ戻し、`App.tsx` の `Dispatch` が、印を持ったまま `/ui` へ送る |
| `/` | タブレットでなければ、`/ui` へ移る（`Dispatch`） |

入れた comu（PWA）は、`/ui` から開く（`apps/web/public/manifest.webmanifest` の `start_url`）。

### ログインで使う物（`api.ts` から）

| 物 | 使う所 | 中身 |
| --- | --- | --- |
| `loginUrl(returnTo)` | `Login` | `/api/auth/login?returnTo=…`。fetch ではなく、ブラウザがこの URL へ移る。`returnTo` は、いまの道（`/ui`）と問い合わせ（`login` は除く） |

### `screens/` から借りている物

| 物 | クライアントが渡す物 |
| --- | --- |
| `MissedCalls`・`OngoingCalls`・`useActivity` | `ClientHome` が、いちばん上に置く（`OngoingCalls` は `heading="h2"`）。`ClientRoom` も、見出しの下に `OngoingCalls` を置く |
| `useOnlinePeople`・`whereOf`・`useOnlinePeopleCount`（`PeopleList.tsx`） | 自分の id（自分は出さない・数えない）。ホームの「つながっている人」と、人の面（`ClientPeople`）が、同じ一覧を、行（`PersonRow`）で出す。上の帯の「人」の数も、同じ物 |
| `tabletStateOf`・`callReasonOf`・`canSoundOf`・`offlineSinceShort`（`room/tablet-state.ts`） | ホームと部屋の面のタブレットの行（`rows.tsx`）が、キオスクのカードと同じ決め方で、様子・「呼べるか」・押せない訳・「音を鳴らせるか」を決める（`self: false`） |
| `useSwitchControl`（`room/use-switch-control.ts`）・`switchStateOf` など（`room/switch-state.ts`） | 部屋の面の照明・スイッチの行（`SwitchRow`）が、キオスクのカードと同じ物で、様子・ボタンの言葉・押せない訳・押した時の働きを決める |
| `roomPlanOf`（`room/room-plan.ts`） | `ClientRoom` が、並べる順・主役（どの「呼ぶ」か、見出しの「〈部屋〉 を呼ぶ」か、カメラの「映す」か）を、キオスクの部屋の面と同じ決め方で決める |
| `SoundDialog`（`room/SoundDialog.tsx`） | `ClientRoom` の「音」で開く（効果音を選ぶ） |
| `Lists` | ホーム・部屋・設定（管理者）の、待つ・取れない。ホームでは、`wrap` で、待つ間の物に、面の余白（`PageBody`）を付ける |
| `useRoomStatus`（`room/room-status.tsx`）・型 `RoomStatus`（`room/status.ts`） | 部屋の一覧（`ClientRooms`）の行の様子を、キオスクのレールと同じ決め方で決める（`selfDeviceId` は渡さない） |
| `useCameraFace`（`room/use-camera-face.ts`） | カメラの面（`ClientCamera`）の働き: 首振り・「元の向き」・その部屋を呼べるか・呼ぶ（始まったら、面を閉じる）。キオスクのカメラの面と同じ物 |
| `Lists`（もう 1 度） | 部屋の一覧・部屋の面・カメラの面は、1 つの `Lists` の中で、行き先から選ぶ |

ほかの場所から借りる物: `calls/` の `useStartCall`・`useCallView`・`StartCallDialog`・`ACTIVITY_WORDS`、`queries.ts` の `useRooms`・`useDevices`・`useCameras`・`useSwitches`・`useHome`・`useLogout`、`realtime/` の `usePresence`・`useConnectionLost`・`ConnectionNotice`、`cameras/` の `CameraStage`、`status-words.ts`、`ui/` の `WebShell`・`WebFrame`・`PageHead`・`PageSection`・`PageBand`・`PageGrid`・`PageCell`・`PageNote`・`PageBody`・`PageHero`（`WebPage.tsx`）・`TopBar`・`PageActions`・`PageStage`・`LineList`・`LineRow`・`Wordmark`・`Presence`・`Button`・`EmptyState`・`Notice`・`TextSizeSwitch`・`ThemeSwitch`・`PaletteSwitch`・`Picture`。押した時の音（`useTapSound`）は、使わない。

### e2e が頼っている名前（変える時は、先に `grep -rn "その文言" apps/web/e2e/*.ts`）

| 物 | 役割と名前 |
| --- | --- |
| ログインの画面 | `link`「ログイン…」（札の全部がリンク。e2e は `/^ログイン/` で探す）・`link`「タブレットとして登録する」・`alert`「ログインできませんでした。もう一度試してください。」 |
| 行き先 | `navigation`「行き先」の中の、ボタン「ホーム」「部屋」「人」「設定」（上の帯。どの幅でも同じ。「人」は、いる時に「人 2（いま 2 人）」のように、数が付く） |
| ホーム | 見出し「ホーム」・部屋ごとの見出し（部屋の名前）・ボタン「「〈端末の名前〉」を呼び出す」「カメラ「〈名前〉」を映す」「〈名前〉 さんを呼び出す」「放送・まとめて呼ぶ」・見出し「つながっている人」 |
| 部屋の面 | 見出し（部屋の名前。h1）・ボタン「部屋の一覧に戻る」（目に見える字は「部屋」）・「部屋「〈名前〉」を呼び出す」（目に見える字は「〈名前〉 を呼ぶ」）・「放送・まとめて呼ぶ」・`list`「端末」の中の `article`（名前は、端末の名前。説明が、いまの様子）・ボタン「「〈端末の名前〉」を呼び出す」「「〈端末の名前〉」で音を鳴らす」「カメラ「〈名前〉」を映す」「「〈照明の名前〉」を点ける」「「〈照明の名前〉」を消す」（スイッチは「入れる」「切る」。押している間も、名前は押した時のまま）・`list`「いまの通話」 |
| つながっていない時 | `status`「サーバーとつながっていません。つなぎ直しています。」（上の帯のすぐ下。どの行き先でも） |
| 部屋の一覧 | 見出し「部屋」（h1）・`list`「部屋」の中のボタン（名前は、部屋の名前。説明が、いまの様子）・ボタン「放送・まとめて呼ぶ」 |
| カメラの面 | 見出し（カメラの名前。h1）・ボタン「〈部屋〉に戻る」（目に見える字は、部屋の名前）・「「〈部屋〉」を呼び出す」（目に見える字は「〈部屋〉 を呼ぶ」）・「ほかの部屋に知らせる」・「元の向きに戻す」（目に見える字は「元の向き」）・首振りのボタン（[カメラの映像](cameras.md)） |
| 人 | `region`「つながっている人」（見出しは h1）の中の `article`（名前は「〈名前〉 さん」。説明が、いまの様子）・ボタン「〈名前〉 さんを呼び出す」 |
| 設定 | `region`「設定」・見出し
| 管理（「設定」の中） | 見出し「部屋と端末の管理」・ボタン「端末を追加」「部屋を追加」「部屋「〈名前〉」を変更」「端末「〈名前〉」を変更」「カメラ「〈名前〉」を変更」「照明「〈名前〉」を変更」「スイッチ「〈名前〉」を変更」・部屋の升は `region`（名前は、部屋の名前）で、端末とカメラの行は、その中の `listitem` |

名前は、キオスクの面（[両方が使う面](screens.md)）と、できるだけ同じにしてある（e2e の helper `roomPlace`・`deviceCard`・`callButton`・`soundButton`・`watchButton`・`personCard` が、どちらの側でも同じに働く）。違うのは、カメラの面を閉じる所（キオスクは「閉じる」、クライアントは「〈部屋〉に戻る」。helper は `closeCamera`）。

## 動き

### 入口: `ClientSide`

| 送り主（`useMe`） | 出る物 |
| --- | --- |
| まだ 1 度も分かっていない | 待っていれば `Starting`、届かなければ `Unreachable`（[入口](entry.md)） |
| 利用者 | `ClientApp` |
| 端末（端末トークンで来た） | `/kiosk` へ移る（`#…` は持って行く） |
| 誰でもない | `Login`。アプリの中（`isTabletApp`）では、`/kiosk` へ移る（アプリは、部屋に置く端末にしかならない） |

1 度分かった送り主は、確かめ直しに失敗しても、そのまま使う。

### ログインの画面: `Login`

Web の入口のページの形（枠は `ui/WebPage.tsx` の `WebFrame` と `PageHero`）。

- 上の帯に「comu」。下の帯に、文字サイズの切り替え。
- 大きな見出し「部屋と部屋を、声とカメラでつなぎます」と、短い 1 行「スマホやパソコンから、部屋のタブレットを呼び出せます」。
- 「ログイン」（その面の主役のボタン）: `<a href>` で `loginUrl(returnTo)` へ移る。`returnTo` は、いまの道と問い合わせ（`login` は除く）。ログインが済むと、api が、その道（`/ui`）へ戻す。
- その横に、小さなリンク（`quiet` のボタンの形）「タブレットとして登録する」。`/kiosk` へ行く（ブラウザを、部屋に置くタブレットにする時の入口。文字サイズ「大」の 360px でも、1 行に入る長さ）。
- `?login=failed` が付いていれば、「ログインできませんでした。もう一度試してください。」を、見出しの下に出す。ログインし直した後は、印を持ち越さない（道は `/ui` になる）。
- 右の升（スマホでは、押す所の下）に、名札「リビング」「キッチン」の間を、声の点が行き来する絵（`RoomsTalking`）。くり返す動きは、これ 1 つ。
- アプリの中では、この画面は出ない（`ClientSide` と `Dispatch` が、`/kiosk` へ移す）。
- 2026-12-01 までの移り変わり: 初めは、「ログイン」と「タブレットとして登録する」の 2 枚の札から選ぶ画面（「ようこそ」。`Welcome`）。道を分けた時に、札を 1 枚にした。同じ日に、クライアントを「ふつうの Web」の形にして、札をやめ、見出しとボタンにした。

### 組み立て（`ClientApp`）

枠は `ui/WebPage.tsx` の `WebShell`: 上の帯（`ClientNav`。送っても、上に付いたまま）と、まん中の柱（幅は 76rem まで。広い画面では、柱の左右に細い線）。画面の全体を、ふつうのページのように送る。行き先は 4 つで、どの幅でも同じ。行き先ごとに、面を置く。

| 行き先 | 置く物 |
| --- | --- |
| ホーム | `ClientHome`（すぐ呼べる一覧。部屋と端末は、中の `Lists` が取る） |
| 部屋 | `Lists` の中に、`ClientRooms`（部屋の一覧）。部屋を選ぶと `ClientRoom`、行き先に `cameraId` があり、そのカメラがその部屋にあれば `ClientCamera`。上の帯は、「部屋」が選ばれたまま |
| 人 | `ClientPeople`（自分は出さない） |
| 設定 | `Settings`。管理者には、その中に、`Lists` と `Manage` |

- 「放送・まとめて呼ぶ」は、端末が 1 台でもあれば出す（`devices.length > 0`）。ホームの見出しの右・部屋の一覧・部屋の面・カメラの面にある。
- 上の帯に、部屋は 1 つずつ並べない（キオスクのレールとの違い）。部屋は、「部屋」の一覧から開き、部屋の面の見出しの上の「部屋」で、一覧へ戻る。
- サーバーとつながっていない間は、上の帯のすぐ下に、知らせ（`realtime/ConnectionNotice.tsx`）を出す。どの行き先でも、同じ所（`WebShell` の `notice`。行き先を選び直しても、出直さない）。つながり直すと、段ごと消える。
- 押した時の音は、鳴らさない（キオスクだけの物。利用者が決めた。2026-12-01。「キオスク端末以外はタッチ音いらないです」）。
- 地震の知らせは、出ない（api が、端末にだけ送る）。出るのは、管理の「地震の知らせを決める」の「試す」だけ（[地震の知らせ](alerts.md)）。

### ホーム: `ClientHome`（すぐ呼べる一覧）

手元の端末（スマホ・パソコン）でいちばんしたい事は「呼ぶ」なので、開いてすぐ押せる一覧にする（2026-12-01。クライアントの形は、利用者が「裁量に任せる」と言い、作った側が決めた。→ [開発計画](../plan.md) の 9 章）。上から:

0. **見出し「ホーム」と、右に「放送・まとめて呼ぶ」**（`PageHead`。端末がある時だけ、ボタンを出す）。
1. **出られなかった呼び出し**（`screens/MissedCalls.tsx`。ある時だけ。「呼び返す」が、この面のただ 1 つの主役）。
2. **いまの通話**（`screens/OngoingCalls.tsx`。ある時だけ。「参加する」）。1 と 2 は、1 つの帯（`PageBand`）に入り、どちらも無ければ、帯ごと出ない。
3. **部屋ごとの升**（`RoomDial`。`PageGrid` と `PageCell`）。部屋の名前（見出し）の下に、その部屋の物が、細い線で区切った 1 つの一覧（`LineList`・`LineRow`）で並ぶ。
   - タブレットの行: 名前・いまの様子（「呼べる」「つながらない」「通話中」…。部屋の面のカードと同じ言葉・同じ決め方＝`tabletStateOf`）・「呼ぶ」。呼べない時は、ボタンが押せず、様子の言葉が、その訳。
   - カメラの行: 名前・「映せる」「映せない」・「映す」。押すと、その部屋のカメラの面へ行く（行き先は `room` に `cameraId`）。
   - 何も無い部屋:「まだ端末がありません」（`STATUS_WORDS.empty`）。
4. **つながっている人**（`PeopleDial`）。いま comu を開いている、ほかの人の行と「呼ぶ」。いなければ「いまは、誰もつながっていません」。

- 呼び出しに失敗した時は、その行のすぐ下に、訳を出す（人が出られない時は「〈名前〉 さんは、いま出られません。」）。
- 押した「呼ぶ」は、通話の画面が出るまでの間、待つ形になる（`calling.pending`）。ほかの「呼ぶ」は、押せない（`calling.busy`）。
- 主役のボタン（黄の印）は、置かない。「呼ぶ」が並ぶので、どれか 1 つを主役にできない（主役は、出られなかった呼び出しの「呼び返す」だけ）。
- 音を鳴らす（サウンドパネル）・カメラの首振りは、部屋の面・カメラの面で。
- 並べ方: スマホは 1 列。広い画面（`lg`）は、部屋の升を 2 列（升の間は、細い線）。
- 部屋が 1 つも無い時は、部屋の組の所に、案内（`empty`）を出す。

### 部屋の面: `ClientRoom`（細い線の一覧）

その部屋のタブレットを呼ぶ・音を鳴らす、カメラを映す面。ホームと同じ、細い線で区切った一覧にした（2026-12-01。利用者に「部屋の面も、線で区切る一覧の形に作り直しますか」と尋ね、「はい、線で区切るようにつくる」と答えた。細かい形は、作った側が決めた）。キオスクの、大きなカードの面（`kiosk/room/RoomScreen.tsx`）とは、別のコンポーネント。上から:

0. **見出し**（`PageHead`）。部屋の名前（ふつうの見出し。表札＝`Plate` にはしない）。その上に、一覧へ戻る「部屋」（字だけの小さな戻り道。`back`）。右（スマホでは下）に、ボタン:
   - 「〈部屋〉 を呼ぶ」（主役）。呼べるタブレットが 2 台から出る。その部屋のタブレットの全部が鳴る（`target: { type: "rooms" }`）。
   - 「放送・まとめて呼ぶ」。端末が 1 台でもあれば出る（`onBroadcast`）。
1. **いまの通話**（`OngoingCalls`。ある時だけ。「参加する」）と、「〈部屋〉 を呼ぶ」が失敗した時の訳。1 つの帯（`PageBand`）に入り、どちらも無ければ、帯ごと出ない。
2. **端末の一覧**（`LineList`。名前は「端末」）。タブレットの行、その下にカメラの行、その下に照明・スイッチの行（同じ一覧に入れる。作った側が決めた）。
   - タブレットの行（`TabletRow` に `onSound`）: 名前・いまの様子（つながらない時は「つながらない 18:21 から」）・押せない訳（「つながると、呼べます」「終わると、呼べます」。`callReasonOf`）・「呼ぶ」と「音」。「音」は、つながっていれば、通話の途中でも押せる（`canSoundOf`）。
   - カメラの行（`CameraRow` に `full`）: 名前・「映せる」「映せない」・首振りできるカメラには「首振り」の印・「映す」。
   - 照明・スイッチの行（`SwitchRow`。2026-12-02）: 名前・灯りの形と「点いている」「消えている」（スイッチは「入っている」「切れている」）・白いボタン 1 つ（「点ける」「消す」。スイッチは「入れる」「切る」。電球か電源の印と言葉）。押すと、返事が来るまで、ボタンが待つ形（「消しています」）になり、先回りして様子を変えない。HA が断ると、行の下に訳。HA で使えない時は「使えない」と訳（「Home Assistant につながっていません」「機器が応答しません」）を言い、ボタンを押せなくして、行を薄くする。主役（黄）には、ならない。
   - スマホでは、名前と様子を上の段に、ボタンを下の段に並べる（`LineRow` の `stack`。ボタンは、段の幅を分け合う）。広い画面では、ボタンは行の右。
3. 端末もカメラも照明も無い部屋:「この部屋には、まだ端末がありません」。管理者には「設定で、端末を追加できます」を添える。

- **主役（黄の印）は 1 つ。** 決め方は、キオスクと同じ（`roomPlanOf`）: 呼べるタブレットが 1 台だけなら、その行の「呼ぶ」。何台もあれば、見出しの「〈部屋〉 を呼ぶ」。タブレットが無い部屋は、いま映せる最初のカメラの「映す」。
- キオスクの部屋の面にあって、ここに無い物: 部屋の絵・端末の絵・表札・下の帯の「いまの様子」の札（押すと、端末ごとの様子のダイアログが開く）。クライアントでは、続いている通話は、見出しの下に、そのまま出す。端末ごとの様子は、ホームと、この一覧の行に出ている。
- この画面のタブレット自身（「この端末」）の行は、出ない（クライアントは、端末ではない。`selfDeviceId` を渡さない）。

### 設定: `Settings`

1 枚の面に、見出し「設定」（`PageHead`）と、細い線で区切った 3 つの段（`PageSection`）。

| 組 | 中身 |
| --- | --- |
| この画面 | 文字サイズ（標準・大）・画面の色（自動・明・暗）・色合い（茶・紺・紫・灰）。このブラウザだけの事（`ui/TextSize.tsx`・`ui/Theme.tsx`。[部品](ui.md)） |
| 部屋と端末の管理（管理者だけ） | `Manage`（下の節）。部屋と端末・ホームの画面・地震の知らせ・家の音 |
| ログイン | 「〈名前〉 さん」と「ログアウト」 |

「ログイン」の見出しの右に、版（`ui/AppBuild.tsx`）。キオスクには、この面は無い（文字サイズと色は、キオスクの「その他」のダイアログ。[キオスク](kiosk.md)）。

### 部屋の一覧: `ClientRooms`

- 見出し「部屋」（`PageHead`）。右（スマホでは下）に「放送・まとめて呼ぶ」（端末がある時だけ）。主役の印は、付けない（この面でしたい事は、部屋を選ぶ事）。
- 部屋ごとの行（`RoomRow`。`LineList` の名前は「部屋」）: 部屋の名前と、いまの様子の 1 行。行の全部が押せて、右に「進む」の印。押すと、その部屋の面。管理者が画像を入れた部屋は、印の手前に、その画像の小さな四角（`ui/RoomPhoto.tsx` の `RoomThumb`。3rem）。
- 様子の決め方は、キオスクのレールと同じ（`useRoomStatus`）: 「通話中」などの札・灯りと「呼べる」・「つながらない」・カメラだけの部屋は「カメラ」・照明・スイッチだけの部屋は「照明」「スイッチ」・「端末なし」・「分からない」。つながらない・分からない・端末なしの部屋は、様子の字が薄くなる。
- 名前から選んだ部屋の絵・表札は、置かない。出すのは、管理者が入れた画像だけ（利用者が入れた物なので。行の右に置くので、画像の無い行と、名前の頭がそろう）。
- 部屋が 1 つも無い時は、案内（`empty`。下の節）。

### カメラの面: `ClientCamera`

- 見出しは、カメラの名前（`PageHead`）。その上に、部屋の面へ戻る「〈部屋〉」（`back`。読み上げは「〈部屋〉に戻る」）。
- 見出しの右（スマホでは下）に、主役を 1 つ: その部屋に呼べるタブレットがあれば「〈部屋〉 を呼ぶ」、無ければ「ほかの部屋に知らせる」（「放送・まとめて呼ぶ」を開く）。呼ぶと、通話の画面に替わり、カメラの面は閉じる。
- 映像（`cameras/CameraStage.tsx` の `look="flat"`）: 16:9。見えている高さに入る幅まで。映像と、その下の帯が、細い線の 1 つの枠になる（`PageStage`。映像は、角も縁も付けずに、枠にぴったり入る）。
- 首振りできるカメラの矢印（台は置かない。利用者が、前の形＝映像に重ねた暗い台を「ダサすぎない?」と言い、作り直した。2026-12-01。形は、作った側が決めた）: 広い窓（映像の幅が 42rem から）では、映像の 4 つの辺のまん中に、小さな四角の矢印（3.5rem）を 1 つずつ重ねる。狭い窓（スマホ）では、映像を隠さないように、映像のすぐ下に、細い線で区切った 1 列（左・上・下・右。高さ 3.5rem）で並べる。名前（「カメラの向き」「上へ向ける」…）と働きは、キオスクと同じ（キオスクも、同じ訳で、映像の辺に置く形に作り直した。形だけが違う＝ぷっくりした丸いボタン）。
- 枠のいちばん下の帯: 左に「元の向き」（戻せるカメラだけ）、右に「音は聞こえません」。首振り・呼び出しがうまくいかなかった時は、枠の下に、その訳（`PageStage` の `notice`）。
- 働き（首振り・呼べるか・呼ぶ）は、キオスクのカメラの面と同じ（`useCameraFace`）。部屋の表札・「首振り」の札・「とじる」のボタンは、置かない。

### 人: `ClientPeople`

- 見出し「つながっている人」（`PageHead`。面の全体が `region`）。
- いま comu を開いている、ほかの人の行（`PersonRow` に `full`）: 名前・いまの様子・「呼ぶ」。通話の途中の人は「終わると、呼べます」。
- 主役は、呼べる人が 1 人だけの時の、その人の「呼ぶ」。何人もいれば、どれも主役にしない。
- かけて断られた相手は、いなくなっていても、行を残す（「つながらない」「つながると、呼べます」と、断られた訳）。
- 誰もいない時:「いまは、誰もつながっていません」「スマホやパソコンで comu を開くと、ここに出ます。」
- 人の絵は、行には置かない（誰もいない時の案内だけ）。

### 開いているダイアログ（`ClientApp` の `open`）

`ClientApp` が、開いている物を 1 つだけ持つ（型 `Open`）。ダイアログは、終わった時・やめた時に `onClose` を呼ぶだけ。`<Presence>`（`ui/motion.tsx`）の中に、`key` を付けて置く（閉じる時にも動きが付く）。

| `open.kind` | 開く物 | 開く所 |
| --- | --- | --- |
| `add-room` | `RoomDialog`（追加。`deviceCount` は 0） | 「設定」の「部屋を追加」・部屋が無い時の案内の「部屋を追加」（管理者） |
| `edit-room` | `RoomDialog`（変更。`deviceCount` は、その部屋のタブレットとカメラの数） | 「設定」の部屋の組の「変更」 |
| `add-device` | `AddDeviceDialog` | 「設定」の「端末を追加」 |
| `edit-device` | `DeviceDialog` | 「設定」のタブレットの行 |
| `edit-camera` | `CameraDialog` | 「設定」のカメラの行 |
| `home-layout`・`home-settings`・`home-photos` | `HomeLayoutDialog`・`HomeSettingsDialog`・`HomePhotosDialog` | 「設定」の「ホームの画面」の行（キオスクのホームを決める） |
| `quake-settings` | `QuakeSettingsDialog` | 「設定」の「地震の知らせ」の行 |
| `sounds`・`sound-effects` | `SoundsDialog`・`SoundEffectsDialog` | 「設定」の「家の音」の行 |
| `start-call` | `StartCallDialog` | ホーム・部屋の一覧・部屋の面・カメラの面の「放送・まとめて呼ぶ」「ほかの部屋に知らせる」 |

効果音を選ぶダイアログ（`SoundDialog`）だけは、`ClientRoom` が、自分で開く・閉じる（どの端末の「音」を押したかを、部屋の面が持つ）。

- ホームの物（配置・天気とニュース・写真・地震）のダイアログは、`useHome()` が取れてから開く（`home` が無い間は、押しても開かない）。
- ダイアログの中身は [管理の操作](manage.md)。

### 部屋が 1 つも無い時の案内

ホームと、部屋の一覧に、同じ案内（`EmptyState`）を出す。

| 管理者 | ほかの人 |
| --- | --- |
| 「まず、部屋を追加しましょう」「タブレットを置く部屋を、先に登録します。」と、黄の「部屋を追加」（押すと、部屋を足すダイアログが開く） | 「まだ部屋がありません」「管理者が部屋とタブレットを登録すると、ここに出ます。」 |

### 管理: `Manage`（管理者だけ）

「設定」の面の中の、管理者だけの段と升。`ClientApp` が、`Settings` の `children` に、`Lists` と一緒に渡し（段は、`Manage` が自分で組む。`Settings` は、包まない）、開く操作（`onAddRoom` など）を受けて、`client/manage/` のダイアログを開く。

- 段「部屋と端末の管理」（`PageSection`）。見出しの右（スマホでは下）に、ボタン: 「端末を追加」（主役。部屋が 1 つでもある時だけ出る）と「部屋を追加」。部屋がまだ無い時は、「部屋を追加」が主役（いちばんしてほしい事）。
- 部屋が無い時は、「まだ部屋がありません」。
- 部屋ごとの升（`RoomLedger`。`PageGrid` と `PageCell`）: 部屋の名前（見出し）・右に「変更」（読み上げは「部屋「〈名前〉」を変更」。管理者が画像を入れた部屋は、その手前に、画像の小さな四角＝`RoomThumb`。入れた画像が、保存してすぐ、ここで見える）・「呼べる」などの 1 言（`STATUS_WORDS`）。その下に、端末・カメラ・照明とスイッチの行（1 つの `LineList`。`LineRow` の `onOpen`）。行を押すと、変えるダイアログが開く。部屋の絵・表札・行の左の印は、置かない（2026-12-01 に、ほかの面と同じ形にそろえた）。
  - 端末の行: 名前と、様子（`DeviceDetail`）。つながっていれば「つながっています」、いなければ「3 時間前から、つながっていません」（`offlineSinceText`）、分からない間は「3 時間前につながりました」（`lastSeenText`）。通話の途中は、していることの札。自動で出る端末（`autoAnswer`）は、「自動で出る」の印を添える。アプリ（APK）が、画面が要る版（`TABLET_APP_MIN_VERSION`）より古い端末は、「アプリが古い」の印を添え、「端末の変更」の上に「この端末のアプリ（版 …）は古くなっています。…」と出す（版は、api が覚えた `appVersion`）。
  - カメラの行: 名前と、カメラの印・「映せる」「映せない」。Home Assistant のどのカメラか（`entityId`）は、目には出さない（読み上げと e2e のためだけに残す）。
  - 照明・スイッチの行（`SwitchLedgerRow`。2026-12-02）: 名前と、電球か電源の印・「点いている」「消えている」「使えない」など（`switchStateOf`・`switchWordOf`。部屋の面と同じ言葉。合図が切れていても、最後に取れた様子のまま）。`entityId` は、カメラと同じく、読み上げだけ。押すと「照明の変更」（`SwitchDialog`。[管理の操作](manage.md)）。HA で使えない物は、行が薄くなる。
  - 何も無い部屋:「この部屋には、まだ端末がありません。」
- 部屋の升の様子（1 言）の決め方は、`manage-parts.tsx` の `useRoomState`: 端末が無ければ `offline`、どれかがつながっていれば `online`、分からない物があれば `unknown`、ほかは `offline`。言葉（`ReachLine`:「呼べる」「つながらない」「分からない」。`status-words.ts` の `STATUS_WORDS`。ホーム・部屋の面と同じ言葉。2026-12-02 にそろえた）で出す。
- 家じゅうで同じになる物（升ごとに、`LineList`。行を押すと、ダイアログが開く）:

| 組 | 行 | 開く物 |
| --- | --- | --- |
| ホームの画面 | ホームの配置を変える | `HomeLayoutDialog` |
| | 天気・ニュース | `HomeSettingsDialog` |
| | 写真を入れる | `HomePhotosDialog` |
| 地震の知らせ | 地震の知らせを決める | `QuakeSettingsDialog` |
| 家の音 | 音を変える | `SoundsDialog` |
| | 効果音を入れる | `SoundEffectsDialog` |

- 並べ方: スマホは 1 列。広い画面（`lg`）は、升を 2 列。押して進む行の名前は、折らない（入らなければ「…」）。文字サイズ「大」の狭い画面では、名前の字を 1 段小さくする（10 字の名前「ホームの配置を変える」を、切らない・折らないため。`LineRow` の決まり）。
- 管理者でない人には、この組そのものが出ない（「設定」は、「この画面」と「ログイン」だけになる）。api も断る（[api の全体](../api/README.md)）。

### ログアウト

「設定」の面の「ログイン」の組の「ログアウト」（`useLogout`）。済むと、送り主がいなくなり、`ClientSide` が、ログインの画面（`Login`）を出す（道は `/ui` のまま）。失敗した時は、訳（`errorMessage`）を、ボタンの上に出す。

## 決まりと、その訳

- **見た目は「ふつうの Web」の形**（利用者が頼んだ。2026-12-01。「`/ui` は mistral.ai のように、ふつうの Web らしく。ボタンの形も新しく」）。上の帯に行き先、平らで四角いボタン、細い線で区切る格子、角のあるゴシック（M PLUS 1p）、動きは控えめ。部品は `ui/` の同じ物で、形は `src/client.css`（`html[data-side="client"]` の下）と、部品の中の `client:` の class が変える。画面のファイルに、見た目の class を書かない（面は、`ui/WebPage.tsx` の `PageHead`・`PageSection`・`PageGrid` などで組む）。
- **色の役目は、キオスクと同じ。** 主役（その面でいちばんしてほしい事）のボタンは、骨組みの色の塗りつぶしに、左の端の黄の帯。緑＝出る・赤＝切る／削除・橙＝つながっている。色合い（茶・紺・紫・灰）と明暗も、同じ仕組みのまま効く。
- **クライアントは、スマホから作る。行き先は、どの幅でも同じ 4 つ。** パソコンの広い画面は、同じ面を、柱の中で 2 列に広げるだけ。幅で、行き先や働きを変えない（スマホで覚えた場所が、パソコンでも同じ）。
- **ホームは、掲示板にしない。** 時計・天気予報・ニュース・写真は、壁に掛けたタブレットのための物。手元の端末では、開いてすぐ「呼ぶ」が押せる事を先にする。
- **同じ様子は、同じ言葉・同じ決め方。** ホームと部屋の面のタブレットの行は、キオスクのカードと同じ `tabletStateOf` と `STATUS_WORDS` を使う（ホームで「呼べる」と出た端末が、部屋の面で「つながらない」と出ない）。部屋の面の主役も、キオスクと同じ `roomPlanOf` で決める。
- **どの面も、同じ形（細い線で区切った段と一覧）。** 利用者が決めた（2026-12-01。「基本すべて統一して、そういったデザインにしてほしい」）。面は、`PageHead`（見出しと操作）→ `PageBand`（知らせ）→ `PageSection`・`PageGrid`（段と升）に、`LineList` を置いて組む。キオスクの面（大きなカード・表札・絵）を、借りて置かない。
- **同じ物の行は、1 つの部品。** タブレット・カメラ・人・部屋の行は、どの面でも `rows.tsx` の物を使う（面ごとの違いは、`onSound`・`full` で、物を足すだけ）。
- **押した時の音は、鳴らさない。** キオスクだけの物（利用者が決めた。2026-12-01）。`useTapSound` を、クライアントに付けない。
- **変える操作は、「設定」にだけ出す。** 管理者でない人には、管理の組も、開く所も出さない。画面で隠すだけでなく、api も断る。
- **壁のタブレットだけの働きを、ここに入れない。** 人のブラウザを、勝手に読み込み直したり、暗くしたりしない（入力の途中かもしれない）。置き場は `kiosk/`。
- **黄（はちみつ）は、1 つの面に 1 つ。** ホームでは、出られなかった呼び出しの「呼び返す」（部屋が無い時の管理者には「部屋を追加」）。部屋の面では、`roomPlanOf` が決めた 1 つ（行の「呼ぶ」・見出しの「〈部屋〉 を呼ぶ」・カメラの「映す」のどれか）。「設定」では、部屋があれば「端末を追加」、無ければ「部屋を追加」。
- **つながっていない時の知らせは、枠に 1 つ。** 面ごとには置かない（前は、部屋の面の「いまの様子」の札の所にだけ出て、ホームでは出なかった）。
- **どのダイアログを開いているかは、`ClientApp` が 1 つだけ持つ。** ダイアログどうしを、重ねない。
- **分けるのは、幅ではなく、道。** `/ui` を開いた人の画面は、どの幅でもクライアントになる。パソコンの広い画面も、スマホも、ここ（訳は [web の全体](README.md) の「側を、道で分ける訳」）。
- **道は、権限ではない。** `/ui` を開いても、ログインしなければ、何も見られない。何をしてよいかは、api が、送り主で決める。
- **ログインの画面の「ログイン」は、最初の 1 画面に入れる。** そのために、絵（`RoomsTalking`）は、スマホでは、押す所の下に回す。枠は `WebFrame`（行き先の無い画面の枠）。
- **`client/` は、`kiosk/` を import しない。** タブレットの登録へは、道（`/kiosk`）でつなぐ。借りるのは、`screens/`・`ui/`・`calls/`・`alerts/`（管理の「試す」）・`entry/Status.tsx`（`Starting`・`Unreachable`）と、`src/` の直下の物。
- **小さいスマホ（360×640）から組む。** 文字サイズ「大」でも確かめる（スキル `comu-screen`）。

踏みやすい穴:

- `ClientApp` は、ダイアログに渡す一覧（`rooms`・`devices`・`cameras`）を、行き先の中身と同じ問い合わせから取る。まだ取れていない間は、空の並びが渡る。
- 文字サイズ「大」のスマホ（360px）では、上の帯の「comu」を出さない（行き先の名前「ホーム」を、切らないため。`ui/TopBar.tsx`）。
- `rounded-full` は、クライアントでは四角になる（角の変数を 0 にしている）。どの見た目でも丸くしたい物（待つ印の輪）は、`rounded-[50%]` と書く。
- 行の右のボタン（「呼ぶ」「音」「映す」）は、読み上げの名前を `aria-label` で付けている（「「キッチンのタブレット」を呼び出す」）。目に見える言葉（「呼ぶ」）で探す e2e は、どの行の物か分からなくなるので、名前で探す。
- 行（`LineRow`）は `article` で、名前は見出し、説明は様子の 1 行（`aria-describedby`）。e2e の `deviceCard` は、これで行を探し、様子を説明として読む。行の形を変える時は、この 2 つを残す。
- 面（`ClientRooms`・`ClientRoom`・`ClientCamera`・`ClientPeople`・`Manage`）は、`PageBody` の中に置かない（自分の段＝`PageHead`・`PageBand`・`PageSection`・`PageGrid` が、余白と線を持つ）。`PageBody` を使うのは、案内（`EmptyState`）と、`Lists` の待つ間の物だけ。
- `LineList` は `Stagger`（増えた・減った時に動く）なので、子には `key` が要る。決まった行を並べる時（`Manage` の設定の行）も、`key` を付ける。
- `comu.place`（sessionStorage）は、キオスクと同じ鍵。型は別なので、読む時に、知らない `kind` をホームにしている（`place.ts` の `remembered`）。

## 試験

小さな試験は、`client/manage/` の 2 つ（[管理の操作](manage.md)）。部屋の面の主役の決め方は、`screens/room/room-plan.test.ts`（[両方が使う面](screens.md)）。画面を通した試験（`bun run e2e`。[画面を通した試験](e2e.md)）:

| spec | 確かめる事 |
| --- | --- |
| `client-home.spec.ts` | ホーム（すぐ呼べる一覧）: 部屋ごとに、タブレットとカメラの行が並び、様子と「呼ぶ」「映す」が出る・「呼ぶ」で、そのまま通話になる・通話中のタブレットは呼べず、「いまの通話」から参加できる・「映す」でカメラの面が開く・「つながっている人」を呼べる（自分は出ない）・出られなかった呼び出しが、いちばん上に出る |
| `shell.spec.ts` | 上の帯で、ホーム・部屋・人・設定を行き来する。変える操作は「設定」にだけ出る。読み込み直しても、同じ行き先・スマホでも同じ 4 つ（部屋は、一覧から開き、見出しの上の「部屋」で一覧へ）・「設定」の文字サイズ・画面の色・色合い |
| `access.spec.ts` | `/` を開くと `/ui` のログインの画面になる・登録（`/kiosk`）へ行って「やめる」で戻る・ログインの失敗の知らせ（ログインし直すと、道は `/ui`）・知らない道はログインの画面へ・管理者でない人には、変える操作が出ない（「設定」は、見え方とログアウトだけ）・部屋が無い時の案内（ホームと「部屋」）・ログアウトすると、ログインの画面へ |
| `home.spec.ts` | クライアントのホームには、掲示板（時計・天気予報・ニュース・写真）を出さず、家の外にも尋ねない・クライアントでは、押しても音が鳴らない |
| `ongoing.spec.ts`・`people.spec.ts`・`calls.spec.ts` | ホームと部屋の面の「いまの通話」・部屋の面の行の様子（「呼び出し中」「通話中」）・部屋の面の「呼ぶ」と「〈部屋〉 を呼ぶ」・上の帯の「人」の数・人から人への呼び出し |
| `switches.spec.ts` | 部屋の面の照明・スイッチの行: 「消す」で HA の照明が消え、ほかの画面（タブレット）にも、読み込み直さずに出る・HA の側で変えても出る・HA が断った時と、使えない時の訳・照明だけの部屋は、一覧で「照明」 |
| `sound-panel.spec.ts`・`cameras.spec.ts` | 部屋の面の「音」（効果音を選んで鳴らす）・「映す」（カメラの面が開く）・カメラの面（映像・首振り・「元の向き」・「〈部屋〉 を呼ぶ」「ほかの部屋に知らせる」・「〈部屋〉に戻る」） |
| `realtime.spec.ts` | ログインが切れていた時は、つなぎ直そうとした所で、ログインの画面へ戻る・管理者が変えたことが、ほかの画面にも、読み込み直さずに出る・サーバーと切れている間、部屋の面の行が「分からない」になり（呼べない・音も鳴らせない）、上の帯の下に知らせが出て、つながり直すと消える |
| `pwa.spec.ts` | 入れた comu が開く所（`start_url`）は `/ui` |
| `rooms.spec.ts`・`devices.spec.ts`・`cameras.spec.ts`・`home.spec.ts`・`sounds.spec.ts`・`sound-panel.spec.ts`・`acceptance.spec.ts` | 「設定」の管理から開くダイアログ（一覧は [管理の操作](manage.md) の「試験」） |

e2e では、`e2e/support.ts` の `login` でログインし、`openManage` で「設定」の管理の組へ、`openMore`（`openSettings`）で「設定」の面へ進む（上の帯の「設定」を押す。helper が、道で側を見分ける）。

見た目（スキル `comu-screen` の手順 7）: `apps/web` で `SHOOT_SIZES=small,phone SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts <名前>`。この場所の面の、場面の名前（`shoot.ts` の `SCENES`）:

| 画面 | 場面 |
| --- | --- |
| ログインの画面 | `login`・`login-failed`・`login-large` |
| ホーム | `home-admin`・`home-member`・`home-admin-empty`・`home-member-empty`・`home-list-error`・`home-member-large`・`home-connection-lost`・`home-member-call`・`home-member-lower`・`home-member-missed`・`home-call-refused` |
| 部屋の面 | `rooms-admin`・`rooms-member`・`rooms-large`・`rooms-two-callable`（見出しに「リビング を呼ぶ」）・`rooms-in-call`（いまの通話と、「通話中」の行）・`rooms-lost`（つながっていない時の知らせ）・`rooms-kitchen`・`rooms-kids`・`rooms-study-empty`・`rooms-sounds`・`rooms-sound-played`・`rooms-switches`（照明・スイッチの行。点いている・消えている・使えない）・`rooms-switches-large`・`rooms-switches-ha-off`（HA につながっていない）・`rooms-switch-failed`（HA が断った） |
| 設定 | `settings-member`・`settings-member-large` |
| 設定の中の管理 | `manage`・`manage-empty`・`manage-large`・`manage-photo`（部屋に画像を入れてある時） |
| 部屋の一覧 | `rooms-index`・`rooms-photo`（部屋に画像を入れてある時）・`rooms-index-switches`（照明だけの部屋は「照明」） |
| カメラの面 | `camera-pan-tilt`・`camera-unavailable`・`camera-large`・`camera-moving`・`camera-move-failed`・`camera-connecting`・`camera-failed` |
| 人 | `people`・`people-empty`・`people-one`・`people-in-call`・`people-large` |
| 部屋が無い時の案内 | `rooms-admin-empty`・`rooms-member-empty` |
| 管理のダイアログ | [管理の操作](manage.md) の「見た目」 |
| 「放送・まとめて呼ぶ」 | `dialog-start-call`（キオスクの形は `dialog-start-call-tablet`） |
| 通話の画面 | `call-incoming-to-user`（人が呼ばれた）・`call-talking-user`（出て、話している）・`call-outgoing`・`call-outgoing-group`・`call-talking`・`call-talking-group`・`call-broadcasting`・`call-ended-talked`（[通話](calls.md) の「通話の画面」） |

クライアントは、ページの全体が送れるので、`SHOOT_SCROLL=1` は、ページを送った先（`.p2.png`…）を撮る。色合いごとの写真は、`SHOOT_PALETTE=navy`（`navy`・`plum`・`gray`。言わなければ茶）を付けて撮る。

## つながり

- [web の全体](README.md)（道で側を分ける `App.tsx`・`queries.ts` のフック）
- [部品](ui.md)（「クライアントの見た目」・`WebPage.tsx`・`TopBar`・`LineList`・`Button`・`ListRow`・`EmptyState`・`Plate`・文字サイズと色の切り替え）
- [管理の操作](manage.md)（`client/manage/` のダイアログ）
- [両方が使う面](screens.md)（借りている物: いまの通話・出られなかった呼び出し・効果音を選ぶダイアログ・`Lists`。借りている決め方: `tabletStateOf`・`roomPlanOf`・`useRoomStatus`・`useCameraFace`・`useOnlinePeople`）・[カメラの映像](cameras.md)（`CameraStage`）
- [入口](entry.md)（`Starting`・`Unreachable`）・[キオスク](kiosk.md)（もう一方の側。タブレットの登録・ホームの掲示板）
- [通話](calls.md)（`useStartCall`・`StartCallDialog`）・[地震の知らせ](alerts.md)（管理の「試す」）
- api の側: [auth](../api/modules/auth.md)（ログイン・管理者・人の一覧）・[rooms](../api/modules/rooms.md)・[devices](../api/modules/devices.md)・[cameras](../api/modules/cameras.md)・[home](../api/modules/home.md)・[sounds](../api/modules/sounds.md)
- [画面を通した試験](e2e.md)・[開発計画](../plan.md)

## まだの事

**キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。作る順は 4 つ。→ [開発計画](../plan.md) の 9 章）。

- **1 つ目は済んだ**（2026-12-01）。人の画面だけのファイル（組み立て・管理の面・管理のダイアログ）を、ここへ集め、道を分けた（`/ui`。入口の `ClientSide`・ログインの画面 `Login`）。
- **2 つ目は、ここの分は、ほぼ済んだ**（2026-12-01）。クライアントは、キオスクの物（レール・下のタブ・「その他」のダイアログ・掲示板のホーム・`fit`）を、使わなくなった。管理だけが使う物（`manage-parts.tsx`）は、`screens/` から、ここへ移した。クライアントは、キオスクの面を、1 つも借りなくなった（2026-12-01）。`alerts/AlertProvider.tsx` は、キオスクの本物の知らせと、ここの管理者の「試す」の、両方を受け持っている。
- **3 つ目（一部）: クライアントを、スマホから作り直す。** 枠・行き先（上の帯）・ホーム・「設定」・ログインは、作り直した（2026-12-01。見た目は「ふつうの Web」。利用者が頼んだ）。部屋の面も、細い線の一覧に作り直した（`ClientRoom`。2026-12-01。利用者が「線で区切るようにつくる」と決めた）。続けて、部屋の一覧・カメラの面・人・「設定」の中の管理も、同じ形にそろえた（2026-12-01。利用者が「基本すべて統一して、そういったデザインにしてほしい」と言った）。ダイアログ（管理の 11 個のうち、`HomeSettingsDialog` を除く 10 個（照明・スイッチの `SwitchDialog` は、2026-12-02 に、初めからこの形で足した）・「放送・まとめて呼ぶ」）と、通話の画面と、何も無い時の案内（`EmptyState`）も、2026-12-02 に、クライアントの形にした（形の決まりは [部品](ui.md) の「クライアントの見た目」、通話は [通話](calls.md) の「通話の画面」）。**まだ、そろえていない物: 「音を鳴らす」のダイアログ（`screens/room/SoundDialog.tsx`。両方の側が使う面の物なので、`screens/` の作り直しの時に）。「天気・ニュース」（`HomeSettingsDialog`）は、この時は触っていない。**
- **4 つ目（一部）: 「設定」。** 面はできた（この画面・管理・ログイン）。細かい設定と、キオスクの画面の編集（ホームの配置・写真・天気とニュース・地震・音・端末ごとの設定）は、まだ、管理の行から、ダイアログで開く。
- **クライアントの形は、利用者が見て決めた物ではない**（「裁量に任せる」と言われ、作った側が決めた。利用者が決めたのは、見た目の手本＝mistral.ai と、どの面も「線で区切る」形にそろえる事。名前から選んだ部屋の絵・表札・行の印を置かない事、管理者が入れた画像だけを小さな四角で出す事、カメラの面の並べ方、管理の升の形は、作った側が決めた。2026-12-02 のダイアログ・通話の画面・案内の形＝通話の映像の場面は暗い地のまま・のれんの布と皿の輪を出さない・「出る」「出ない」を、ふつうの大きさにする、なども、作った側が決めた）。写真を見て、直しが入るかもしれない。
- **クライアントには、「端末の様子」（何台のうち何台がつながっているか）をまとめて見る所が無くなった。** 前は、部屋の面の「いまの様子」の札から、ダイアログで開けた。いまは、ホームと部屋の面の行ごとの様子だけ（管理者は、「設定」の管理の行でも見られる）。
- **本物のスマホ・パソコンでは、まだ確かめていない**（確かめたのは、e2e と、写真と、入口を通した Chromium）。入れた comu（PWA）での見え方も、未確認。
- **画面に、見た目の class が残っている**（スキルの「借り」）のは、`manage/HomeSettingsDialog.tsx` の 1 つだけ（2026-12-02。数は `bash .claude/skills/comu-screen/scripts/visual-classes.sh client`）。ログインの画面の絵は `ui/RoomsTalking.tsx`、「comu」の字の大きさは `Wordmark` の `size` へ移した。
