# 部品（`apps/web/src/ui/`）

> 画面の見た目を 1 か所に集めた、共通の部品（型）の置き場。キオスクもクライアントも、同じ部品を使う（側で違うのは、大きさと並べ方だけ）。見た目は、Liquid Glass の形（iOS・iPadOS に寄せた形。2026-12-13）で、ガラスそのものは、写したライブラリ `apps/web/src/liquid-glass/` を、ここの部品が包む。色・字・角丸・動きの値は `apps/web/src/index.css`、地と、側ごとの大きさは `src/glass.css` にあり、このページで一緒に説明する。

## 役目

- **受け持つ事**: 見た目の全部。ボタン・面・行・カード・ダイアログ・入力・知らせ・表札・灯り・絵・アイコン・画面の枠・レール・動き・文字サイズ・画面の色。
- **受け持たない事**: データを取ること（`ui/` の部品は、api を呼ばない。`queries.ts` を import しない）。画面ごとの並べ方と言葉は、`screens/`・`entry/`・`kiosk/`・`client/`（`client/manage/` も）・`calls/`・`cameras/`・`alerts/` が決める。
- **なぜ分けるか**: 型が 1 か所にあれば、1 つ直すと全部の画面が揃う。画面のファイルに書いた見た目は、次に作る人からは見えず、同じ種類の物が、画面ごとに違う形になる（2026-12-01 に、利用者から「統一感がほしい」「スマホの表示崩れが目立つ」「AI slop を感じる」と言われ、全部の画面を型に載せ替えた）。
- **どの物を、どの部品で出すか**の表は、このページの「物と型」が正本（前は、スキル `comu-screen` の `patterns.md` にあった。スキルは、2026-12-13 に、利用者が廃止し、表をここへ移した）。部品の中身（props・形・使い所）は「外との約束」。型を足した・変えた時は、同じ変更の中で、表も直す。
- **ライブラリとの境目**: Liquid Glass UI の部品（`src/liquid-glass/`）を import してよいのは、`ui/` だけ。画面と `screens/` は、`ui/` の部品だけを使う（下の「見た目」。いまある 2 つの例外は「まだの事」）。

`ui/` の部品が、`ui/` の外から借りている物は、写したライブラリ（`../liquid-glass`。`Button`・`ActionButton`・`IconButton`・`Dialog`・`Toast`・`Segmented`・`Field`・`TopBar`・`Rail`・`PaletteArt`）と、次の 5 つだけ: `../time`（`Hero.tsx` の曜日 `WEEKDAYS`）、`../tablet-app` と `../app-settings`（`AppBuild.tsx`）、`../calls/sounds`（`use-tap-sound.ts` の `playUiSound`）、`../kiosk/home/weather`（`WeatherPicture.tsx` の型 `Sky`。`WeatherPicture` を使うのは、キオスクのホームの天気の面だけ）。

## 中身

### 面・行・カード

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Card.tsx` | `PANEL`・`InPanel`・`WARM_WELL` | 丸い平らな面の class の文字列 `PANEL`（一覧・段の中身・升・大きな物を置く所・下の帯・何も無い時の案内の土台。`LineList`・`PageCard`・`PageCell`・`PageStage`・`PageFoot`・`PageHero`・`EmptyState`・`screens/Lists.tsx`）と、いま面の中にいるかの印 `InPanel`（面の中に置いた `LineList` は、面を重ねない）と、はちみつ色がほのかに差した地 `WARM_WELL`（`Notice`・`ChoiceRow`）。前の `CARD`（細い線の四角い面）は、2026-12-13 に `PANEL` に替えた。部品の `Card`・`Panel` は、使う所が無くなり、2026-12-02 に消した |
| `ChoiceRow.tsx` | `ChoiceRow`・`ChoiceList`・`choiceList` | 選ぶ並びの 1 行（ラジオかチェック）と、その並び。iOS の「設定」の、選ぶ行: 右の端に、選んだ印（✓）。並びは、丸い面 1 つに、細い線で区切って並ぶ |
| `PhotoGrid.tsx` | `PhotoGrid`・`PhotoTile` | 写真を、小さく並べる格子（3 列。広くなると 4 列・6 列。間は 0.5rem）と、押して選ぶ 1 枚（角の丸い窓） |
| `Board.tsx` | `Board`・`BoardGhost`・`boardSlot`・`BoardPiece`・`boardGrip`・`BoardLabel`・`BOARD_REMOVE`・`BOARD_RESIZE`・`boardRect`・`BoardPreview`・`BoardChoices`・型 `BoardPreviewPiece`・`BoardChoice` | キオスクのホームの配置を変える盤（ます目・置いた物・つまみ・離すと置かれる所の点線の枠）。ます目の場所を割合にする `boardRect`。盤の小さな見本（`BoardPreview`）と、見本を並べて 1 つ選ぶ所（`BoardChoices`。LLM が作った配置の案。下の「入力」） |
| `RoomPreview.tsx` | `RoomPreview` | 部屋の変更で、絵（入れた画像）と名前が、どう見えるかの見本 |
| `HomeTile.tsx` | `HomeGrid`・`HOME_CELL`・`HOME_CELL_DENSE`・`HOME_OPENED`・`HOME_FACE`・`HOME_PHOTO`・`HomeCellAside`・`HomeArea`・字の 6 つ（`HOME_FIGURE`・`HOME_LEAD`・`HOME_LABEL`・`HOME_TEXT`・`HOME_SMALL`・`HOME_NOTE`）・`HomeTable`・`HOME_TABLE_TOP`・`HOME_TABLE_RULE`・`HOME_TABLE_HEAD`・`HOME_TABLE_UNIT`・`HOME_TABLE_CELL`・`HOME_TABLE_BAR` | キオスクのホーム（掲示板）にしか無い物: 盤の並べ方（iPadOS のウィジェットの形。間をあけて並ぶ丸い面）・升の詰め方・見出しの無い升の面・写真の面・広げる印・中身の字の大きさ・時間ごとの表。升そのもの（見出しと中身）は、/ui と同じ `PageCell`・`LineList`・`PageNote`・`Button` で組む（下の「キオスクのホームの盤」） |
| `Hero.tsx` | `useMinute`・`HomeClock` | 分が変わるたびに、いまの時刻を返す `useMinute`（`HomeClock` と `kiosk/home/WeatherDetail.tsx`）と、キオスクのホームの大きな時計と日付 `HomeClock`（`kiosk/home/ClockWidget.tsx`） |

2026-12-02 に、キオスクの前の形の部品を消した: `ObjectCard`（その場で操作する物のカード → `LineRow`。`screens/rows.tsx`）・`Tile`（使っていなかった）・`HomeTile.tsx` の `TILE`・`TileHeading` など（→ `PageCell` と上の盤の部品）・`Hero.tsx` の `Hero`・`Clock`（使っていなかった）・`BigNotice`（→ `PageHero`）・`Shell.tsx` の `Shell`（ココアの帯の枠 → `WebFrame`）・`Rail.tsx` の `RailItem`・`RailButton`・`RailChip`・`RailLamp`（→ `NavItem.tsx` の `NavButton`）。

### 押す物・入力

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Button.tsx` | `Button` | ボタン（Liquid Glass UI の `GlassButton`。丸薬の形のガラス）。`<a>`・`<Link>` をボタンに見せる時は、`asChild`。主役（`primary`）は、キオスクでは 5.5rem 以上 |
| `ActionButton.tsx` | `ActionButton` | 進み具合を言うボタン（Liquid Glass UI の `GlassActionButton`）。ダイアログの「保存する」「追加する」「登録する」「決める」: 待つ間は、ボタンの端から、ガラスのしずくが分かれて回り、言葉が「保存しています」に、できたら ✓ と「保存しました」に変わる |
| `IconButton.tsx` | `IconButton` | 絵だけの、丸いガラスの押す物（映像のまわりの操作: カメラの首振りの矢印・通話のマイクと映像・呼び出しに出る／出ない）。言葉は、置く側が、すぐ下に添える |
| `GlassChip.tsx` | `GlassChip` | 映像や暗い帯の上に載せる、短い言葉の札（通話の「〇〇 さん」「こちら」「マイク 切」）。丸薬の形の、色の付いたガラス（`GlassCard` の `tinted`。`lamp` は、灯りの色）。押す物ではない。使っている所: `calls/call-parts.tsx` |
| `PadButton.tsx` | `PadButton` | 升の形の、大きな押す物（効果音の升）。角の丸い四角の、色の付いたガラス（`GlassButton` の `tinted`）。`label`（読み上げの名前）・`tint`（地と字の class）・`busy`。中の絵と言葉は、置く側が並べる。使っている所: `sound-panel/SoundPanel.tsx` |
| `Field.tsx` | `TextField`・`CodeField`・`SelectField`・`SwitchField`・`FieldError`・`FORM_LABEL`・`FORM_NOTE`・`ROW_LABEL` | 入力欄（1 行・番号・選ぶ・入切）と、誤りの吹き出し。形は、iOS の「設定」のフォーム（丸い面の中の行）。`FORM_LABEL`（面の外の左上の、小さめの見出し）・`FORM_NOTE`（添え書き）・`ROW_LABEL`（行の中の名前）は、`ui/` の中の、入力の部品が使う class |
| `FieldGroup.tsx` | `FieldGroup` | 入力の組（`<fieldset>`）。丸い面 1 つに、中の欄が 1 行ずつ並ぶ（iOS の inset grouped list） |
| `CheckChips.tsx` | `CheckChips` | いくつでも選べる並び（✓ の付く行。`ChoiceList`・`ChoiceRow` で組む） |
| `PictureChoices.tsx` | `PictureChoices`・型 `PictureChoice`・`ChoiceCell`・`ChoiceWaiting`・`BLANK_CELL` | 絵の候補を、丸い升の格子（2 列）に並べて、1 つ選ぶ。選ぶ格子の升 1 つ（`ChoiceCell`）と、待っている間の 1 言（`ChoiceWaiting`）・空の升の class（`BLANK_CELL`）は、`BoardChoices` と色合いの見本も使う |

### 知らせ・様子

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Notice.tsx` | `Notice` | 面の中の、1〜2 行の知らせ（訳・失敗・うまくいった） |
| `Callout.tsx` | `Callout` | 気づいてほしい知らせの面。丸い印・見出し・様子・押す所 |
| `EmptyState.tsx` | `EmptyState` | 何も無い時の案内（丸い面に、左に小さな絵の窓・右に一言） |
| `Toast.tsx` | `ToastProvider`・`useToast` | 終わった事を、画面の上のまん中に 4 秒だけ出す知らせ（Liquid Glass UI の `GlassToaster`。iOS の通知の帯の形の、ガラスの板。続けて出ると、後ろに重なる） |
| `Status.tsx` | `StatusLamp`・`StatusChip`・`StatusWord`・`SmallChip` | いまの様子の 1 言（灯り・札・言葉） |
| `StatusPill.tsx` | `StatusPill` | 様子を 1 行で言う、押せる札（丸い面に、右の端の「進む」の印） |
| `Plate.tsx` | `Plate`・`Lamp`・`RoomName`・型 `PlateLamp` | 部屋の表札（丸薬の形の、平らな札）と、表札に載せる灯り。`RoomName` は、板の無い、ふつうの太い字 |
| `DigitBoxes.tsx` | `DigitBoxes` | 数字を 1 字ずつ升に入れて並べる（登録の番号）。3 字ごとに、丸い面 1 つ。2026-12-02 に足した |
| `DrainLine.tsx` | `DrainLine` | 減っていく細い線（残りの時間）。2026-12-02 に足した |
| `Spinner.tsx` | `Spinner` | 待っている印（輪の上を丸が回る） |
| `Waiting.tsx` | `WaitingDots` | 待っている印（3 つの点が順に跳ねる） |

### ダイアログ・画面の枠・行き先

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Dialog.tsx` | `Dialog`・`DialogFooter`・`DialogLead`・`DialogActions`・`DialogBar`・`DialogNote`・`DialogRow` | 前に出る画面（Liquid Glass UI の `GlassDialog`。ガラスの板）と、下に付いたままの段・上の絵と一言・下のボタンの列・中の道具の段・添え書き・横の並び |
| `backdrop-nudge.ts` | `useBackdropNudge()` | 画面の枠の中身が、送らずに替わった時（行き先を替えた・一覧が届いた・行が増えた・知らせが出た）に、枠の中の透明なガラスへ「後ろを撮り直す」と知らせる（枠の根に、作り物の `scroll` を送り、ガラスの 1 つずつに、ライブラリの合図 `glass-measure` を送る。続けて変わる間は、落ち着いてから 1 度だけ。ガラスの部品の中の変わり方は、数えない）。返す ref を、枠の根に付ける。使っている所: `Shell.tsx`（`AppShell`）・`WebPage.tsx`（`WebShell`） |
| `glass-rules.ts` | （読み込むだけ） | ライブラリの、家じゅうで同じにする決まり。近くのガラスのボタンどうしを溶け合わせる働き（`COHESION`）を切る（ライブラリは、画面の上の場所だけで「近い」を決めるので、ダイアログの中のボタンが、ちょうど後ろにある、ページのボタンと溶け合い、後ろのボタンの形と色が、ダイアログのボタンの縁に重なって描かれた。2026-12-14）。ガラスのボタンを包む部品（`Button`・`IconButton`・`PadButton`）が読み込む |
| `on-pane.ts` | `OnPane` | ガラスの板（`Dialog`）や、画面をおおう `<dialog>`（通話・緊急地震速報）の中か、の印（context）。`Dialog`・通話の画面・速報の板が渡し、`Button` と `IconButton` が読んで、透明なガラスを濃く覆う |
| `over-layers.ts` | `useOverLayers(ref)` | 自分で開く、画面をおおう `<dialog>`（`showModal()`。通話の画面・緊急地震速報）を、ライブラリのダイアログ（`Dialog`＝UI SDK の層）より上の物として、UI SDK に知らせる（`bindPersistentLayer`）。知らせないと、`Dialog` が開いている時に、上に出た画面を押すと、UI SDK が「ダイアログの外を押した」と見て、ダイアログを閉じ、押した事を捨てる（「出る」「閉じる」が、1 度目は効かない）。使っている所: `calls/CallLayer.tsx`・`alerts/AlertProvider.tsx`（`EewScreen`）。確かめるのは、e2e の `calls.spec.ts`「ダイアログを開いている時に呼び出されても…」と `home.spec.ts` の「試す」 |
| `DialogFooter.tsx` | `DialogFooter` | `Dialog.tsx` の `DialogFooter` を、前からの道（import）のまま出すだけ |
| `Shell.tsx` | `AppShell` | キオスクの画面の枠（「のれん＋まど」。左に浮かぶレール、右に中身。iPadOS のサイドバーの形） |
| `NavItem.tsx` | 型 `NavItem`・`NavLayout`・`NavButton` | 行き先の 1 つ。クライアントの行き先（`TopBar`。横に並べる）と、レール（`Rail`。縦に並べる）が、同じ物を使う。2026-12-02 に足した |
| `Rail.tsx` | `Rail` | キオスクの左のレール（のれん）。地の上に浮かぶ、丸い面（iPadOS のサイドバーの形） |
| `TopBar.tsx` | `TopBar`・型 `TopBarItem`（`NavItem` の別名） | クライアントの行き先（iOS 26 の形）。スマホでは下に浮かぶガラスのタブバー、広い画面では上に浮かぶガラスの帯 |
| `SetupPage.tsx` | `SetupPage`・`SetupBody`・`SetupSteps` | 初めの設定の画面の形（iOS の、初めて電源を入れた時の画面）。まん中の柱に、絵・大きな見出し・短い 1 行・中身・押す所。キオスクの登録の番号（`kiosk/Pair.tsx`）。2026-12-13 に足した |
| `WebPage.tsx` | `WebShell`・`WebFrame`・`PageHead`・`PageSection`・`TextAction`・`PageActions`・`PageStage`・`PageStageSection`・`PageFoot`・`PageBand`・`PageGrid`・`PageCell`・`PageCard`・`PageNote`・`PageBody`・`PageHero` | クライアントの画面の枠（`WebShell`）と、行き先の無い画面の枠（`WebFrame`。ログイン・登録の番号・入口）と、面を組む部品（大きな見出し・段・字だけの押す所・並べたボタン・大きな 1 つの物を置く所・下の帯・並び・升・段の中身を載せる面・余白）。面を組む部品は、両方の側が使う。形は、iOS の「設定」（大きな見出しと、丸い面のまとまり。2026-12-13） |
| `LineList.tsx` | `LineList`・`LineRow` | 丸い面 1 つに、細い線で区切った行が並ぶ一覧（iOS の「設定」のまとまり。両方の側の、どの面の行も。ホーム・部屋の一覧・部屋の面・人・管理・「いまの様子」・キオスクのホームのニュース） |
| `Wordmark.tsx` | `Wordmark` | 「comu」の字と、右肩の灯り（クライアントの上の帯・レールの上の端・入口の帯。大きさは 1 つ。灯りは動かさない） |
| `RoomsTalking.tsx` | `RoomsTalking` | 名札と名札の間を、声が行き来する絵（ログインの画面の顔。`from`・`to` は例の部屋の名前） |
| `AppBuild.tsx` | `AppBuild` | タブレットのアプリの版と、「つなぐ先を変える」 |

- `NavItem`（型）: `{ id, label, icon?, badge?, badgeLabel?, status?, off?, end? }`。`icon` は絵（レールでは名前の左＝ホーム・人・その他。クライアントのスマホのタブバーでは名前の上。広い画面の上の帯では出さない）。`badge` は、灯りの色の数の札（いまつながっている人の数。0 は出さない。読み上げは `badgeLabel`＝「いま 2 人」。レールと上の帯では名前の横、タブバーでは絵の右上）。`status` は名前の下の、いまの様子の 1 行（レールの部屋。クライアントでは出さない）。`off` は、いま使えない行き先（つながらない部屋。形は同じで、うすい字）。`end` は、行き先より道具に近い物（クライアントの「設定」・キオスクの「その他」。上の帯では右の端、レールではいちばん下。タブバーでは、ほかと同じ並び）。
- `NavButton`（`layout`: `bar`｜`rail`・`item`・`selected`・`onSelect`）: 行き先の 1 つを押す所。選んである時は、骨組みの色の、丸い面を敷く（`aria-current="page"`・`data-selected`。面には `data-glass-highlight` の印があり、入れ物に置いた Liquid Glass のレンズ `GlassLens` が、選び直した時に、前の項目から移る。レンズが動いている間（入れ物の `data-glass-moving`）は、面を隠し、字をふつうの色に戻す。WebGL2 が無い・動きを減らす端末では、面が、その場で移る）。ほかは、指した時だけ、うすく塗る（`frame-wash`）。`rail` は、壁のタブレットの大きさ（名前は `text-2xl`、押す所は 4rem。様子の行のある行は 5.5rem。面は `rounded-inset`）。`bar` は、丸薬（`rounded-full`）: スマホでは、絵の下に名前（高さ 3.5rem。押す所は、バーの高さ 4.5rem いっぱい）、`md` からは、名前だけ（高さ 2.75rem。押す所は、帯の高さいっぱい）。`group/nav` を付けてあり、選んだ行の塗りの上では、`StatusChip`（`plate`）と `StatusLamp`（`off`）が、塗りに溶けない色に替わる（`Status.tsx` の `group-data-selected/nav:`）。数の札（`NavBadge`）は、ファイルの中だけの部品。 数の札の、読み上げだけの言葉（「（いま 2 人）」）は、字の大きさを 0 にしてある: レンズ（`GlassLens`）は、入れ物の中の字を、自分の絵に描き写すので、隠しただけの字（`sr-only`）は、選んである項目の上に、化けて出た（2026-12-14 に直した。レンズの入れ物の中に、読み上げだけの字を足す時は、同じにする）。
- `TopBar`（`label`・`brand`・`items`・`value`・`onChange`）: クライアントの行き先（iOS 26 の形。2026-12-13 に、上の帯の升の並びから替えた）。`<header>` の中の、ガラスの丸薬（Liquid Glass の `GlassCard`。後ろを映さない、面の色のガラス＝`material="tinted"`）に、`brand` と `<nav aria-label={label}>` を置く。要素は 1 組で、幅で、置く所と並べ方だけを変える。**スマホ（`md` より狭い）**: 画面の下に浮かぶタブバー（高さ 4.5rem・幅は 28rem まで）。項目は、絵の下に名前で、幅を等しく分け合う。`brand` は出さない。`WebShell` は縦に積む flex なので、`order-last` でいちばん下へ回し、`sticky bottom-0` で貼り付ける（場所を取ったまま浮かぶので、中身の終わりが、バーの下に隠れない。下の余白は `env(safe-area-inset-bottom)` を含む）。**広い画面（`md` から）**: 画面の上に浮かぶ帯（高さ `h-bar`・幅は柱と同じ 76rem まで。送っても、上に付いたまま）。左に `brand`、続けて行き先（名前だけ）、`end` の物は右の端。行き先の 1 つは `NavButton layout="bar"`。選び直すと、`GlassLens`（横）が、前の項目から移る。帯のまわり（`header` の余白）は、押しても下の中身に届く（`pointer-events-none`）。丸薬は、後ろを映さない（2026-12-14 から。後ろを、ぼかして映す `clear` のガラスでは、行き先を替えた後も、前のページの字が、帯の中に、ぼやけて残った。撮り直しの合図では直らなかった。映さなければ、送っている間に、ページを描き直す手間も無い）。帯のガラスの絵（canvas）は、影の分だけ、帯の外まで広いので、`header` に `contain: layout` を付けて、はみ出しを、ページの送れる広さに数えさせない（付けないと、スマホで、ページが 57px 余計に送れ、いちばん下で、帯が浮き上がった）。地震の帯が出ている間は、その高さ（`--alert-space`）の分だけ下に付く。
- `Rail`（`label`・`brand`・`items`・`value`・`onChange`。`TopBar` と同じ形）: `<nav aria-label={label}>` の縦の列（幅は `w-rail`。その中に、上下と左の余白 0.75rem＝ノッチより内側）。中は、地の上に浮かぶ丸い面（`PANEL`。ガラスにはしない。字を読む所なので不透明）。上の端に `brand`（「comu」。高さ 4rem）、続けて行き先が縦に並び、`end` の行（「その他」）は、いちばん下。行と行の間に線は引かず、すき間もあけない（選んだ行は、骨組みの色の丸い面）。選び直すと、`GlassLens`（縦）が、前の行から移る（レンズは、入れ物の `touch-action` を変えるので、`touch-auto!` で、指で送れるままにしてある）。行き先が多い時（部屋が多い家・字を大きくした時）は、列だけを送る（棒は出さない）。組み立てるのは `kiosk/KioskNav.tsx` だけ。2026-12-13 に、地と同じ色で右に細い線 1 本・行を細い線で区切る形から替えた。
- `AppShell`（`rail`・`fit`・`page`）: キオスクの枠（「のれん＋まど」。iPadOS の形）。高さは `h-dvh` で、**ページは送らず、`<main>` だけが送る**。どの幅でも、左に `rail`（浮かぶ丸い面。中身との間に線は引かない）。地（`html` のグラデーション。`src/glass.css`）は、塗りつぶさない。枠は、768px（`md` の境目と同じ。px で書く: rem で書くと、文字サイズ「大」の時に、縦に置いたタブレットの幅を越える）より狭くならず、それより狭い画面では、枠ごと横に送れる。`<main>` の上下と左右の余白は、レールの外の余白と同じ 0.75rem（ノッチより内側。面の端が、レールの面の端とそろう）。中身は 80rem までの柱で、物の間は 0.75rem。`fit` は、中身を見えている広さに収める（送らない。ホームの配置）。`page` が変わると、中身が、すっと出直す（`key`。`animate-fade`）。地震情報の帯が出ている間は、その高さ（`--alert-space`。`alerts/AlertProvider.tsx` が根に入れる）の分だけ、全体を下げる。使うのは `kiosk/KioskApp.tsx`（クライアントは、`WebShell`）。
- `SetupPage`（`picture`・`title`・`note`・`children`・`actions`）: 初めの設定の画面の形。`WebFrame` の中に置く、まん中の細い柱（幅 40rem まで。まん中寄せ）。上から、小さな絵（読み上げない）・見出し（`<h1>`。`text-3xl`。言葉の切れ目でそろえて折る）・短い 1 行・中身・押す所。高さが余る時は、柱ごと、上下のまん中に来る。足りない時は、画面を送る。`SetupBody` は、柱の中で、左寄せに戻す所（知らせ `Notice` を置く時）。`SetupSteps`（`title`・`steps`）は、手順: 見出し（`<h2>`。面の外の左上に、小さく）と、丸い面 1 つに、番号の丸い札を振った短い行（`<ol>`。行の間に線は引かない）。使っているのは `kiosk/Pair.tsx`（番号を待つ所・番号を出せない時・期限切れ・登録できた時）。
- `WebShell`（`header`・`notice`・`page`）: クライアントの画面の枠。`header`（行き先）の下に、まん中の柱（幅は 76rem まで。柱に線は引かず、地は塗らない＝`html` のグラデーションが、そのまま見える）。`notice` は、どの行き先でも、頭のすぐ下に出す知らせの段（サーバーとつながっていない時の `ConnectionNotice`）。中身が何も無ければ、段ごと出ない（`empty:hidden`）。行き先を選び直しても、出直さない（`page` の鍵の外）。**ページの全体を送る**（`AppShell` と違い、`<main>` だけを送らない）。`page` が変わると、中身が、すっと出直し（`animate-fade`）、ページの頭から見せる（前の行き先で送った所を、持ち越さない。2026-12-14）。
- `WebFrame`（`brand`・`bottom`）: 行き先の無い画面の枠。上に `brand` だけ、下に `bottom`（文字サイズ・アプリの版など）。線は引かず、上にも下にも付けたままにしない（ページと一緒に送る）。右上に口は無い（登録の画面の「やめる」は、下の右）。使うのは `client/Login.tsx`・`kiosk/Pair.tsx`・`entry/Status.tsx`。
- 面を組む部品（どれも、両方の側が使う。柱の中の左右の余白をそろえる）。形は、iOS の「設定」: 大きな見出しの下に、丸い面のまとまりが、余白を空けて並ぶ（段と段の間に、線は引かない。利用者が頼んだ。2026-12-13）。
  - `PageHead`（`id`・`title`・`note`・`action`・`back`）: 大きな `<h1>`（左寄せ・太字。`text-3xl`、`md` から `text-4xl`）と、右に操作。下に線は無い。`back`＝`{ label, aria-label?, onClick }` は、見出しの上の、1 つ上の面へ戻る道: 丸いガラスの小さなボタン（`Button` の `quiet`。左に「‹」の印と、戻る先の名前。部屋の面の「部屋」（クライアント）・カメラの面の「〈部屋〉」）。見出しは、字を大きくした狭い画面では、1 段小さくする。キオスクでは、上の余白を 0 にする（上の帯が無く、`AppShell` が上に余白を取っている）。
  - `PageSection`（`title`・`note`・`aside`・`picture`・`className`）: まとまり 1 つ。見出し（`<h2>`）は、面の外の左上に、小さめの、うすい字（左は、一覧の行の字の始まりに揃える）。`note` は、見出しのすぐ下の 1 行（管理の部屋の「呼べる」）。`aside` は、見出しの右の操作（`TextAction` の「変更」・`PageActions`。入らなければ、次の段へ回る）。`picture` は、その手前の小さな絵（部屋の画像＝`RoomThumb`）。中身は、ふつう `LineList`（自分で丸い面になる）。一覧でない中身は `PageCard` に載せる。`PageGrid` の中に置くと、余白を並びに任せて、2 列に並ぶ。
  - `TextAction`（`<button>` の属性）: 字だけの、静かな押す所（見出しの右の「変更」など、脇の操作）。ガラスにしない。字は、骨組みの色（`frame-ink`）。押す所の高さは、ボタンと同じ（3rem。キオスクは 4rem）。主役と、行の主な操作（呼ぶ・映す・点ける）には使わない（それは `Button`）。
  - `PageActions`: 並べたボタン。面の頭の操作と、段の見出しの右。入らなければ次の段へ回り、狭い画面では、幅いっぱいの段になる。
  - `PageCard`: 段の中身を載せる、丸い面（一覧でない物: 切り替えの並び・静かな 1 行＝`PageNote`）。中に置いた `LineList` は、面を重ねない（`InPanel`）。
  - `PageStage`（`tools`・`note`・`notice`・`wide`）: 大きな 1 つの物＝カメラの映像を置く所。幅は、16:9 の物が、見えている高さに入る所まで（上の帯などの分として 20rem を引く。キオスクは、字と押す所が大きいので 24rem を引く）。物と、その下の帯が、1 つの丸い面になる（物だけを、面の角に合わせて切る。面ごと切ると、帯のガラスのボタンの縁まで切れる）。帯の左に道具＝小さなボタン（`tools`）、右に静かな 1 言（`note`）。`notice` は、面の下の知らせ。`wide` は、広げた時＝`PageStageSection` の `wide` の中の大きさで、面の頭が無い分、引くのは 13.5rem と地震の帯だけ。
  - `PageStageSection`（`wide`・`label`・`back`）: `PageStage` を置く段。ふだんは `PageSection` と同じ余白。`wide` の時は、見出し（`PageHead`）を外した面で、上に戻るボタン（`back`）が 1 つ、読み上げの名前は `label`。広げても戻しても、中身は作り直さない＝カメラの映像をつなぎ直さない。カメラの面の「大きく映す」。2026-12-03 に足した。
  - `PageFoot`（`children`・`aside`）: 面の終わりの帯。丸い面 1 つで、左に `children`、右に `aside`。面が長くて送る時は、`lg` から、見えている所の下の端に、浮いて付いたまま（`sticky`。下を、行が流れる）。縦に置いたタブレットと、文字サイズ「大」では、帯が 2 段になって行を隠すので、付けたままにしない。ガラスにはしない（中に、ガラスのボタンを置くので。ガラスの上に、ガラスを重ねない）。使っているのは、キオスクの部屋の面の「放送・まとめて呼ぶ」と、いまの様子の札（`screens/room/RoomFace.tsx`）。
  - `PageBand`: 知らせの帯。中身が何も無ければ、帯ごと出ない（`empty:hidden`）。
  - `PageGrid`: 並び。`lg` から 2 列で、間は余白。中に置くのは、段（`PageSection`。クライアントのホームと管理の、部屋ごとのまとまり）か、升（`PageCell`）。
  - `PageCell`（`title`・`aside`・`picture`）: 升 1 つ＝丸い面に、見出し（中の左上。`text-xl`、`md` から `text-2xl`）と中身（ウィジェットの形）。キオスクのホームの升と、登録の番号の升。`aside` は、見出しの右の小さな操作（ホームの升の「進む」の印）。中に置いた `LineList` は、面を重ねず、行の線だけになる。一覧のまとまり（見出しが、面の外）には使わない（それは `PageSection`。2026-12-13 に、クライアントのホームと管理を、`PageCell` から `PageSection` に替えた）。
  - `PageNote`: 静かな 1 行。`PageBody`: 段にしない中身（取っている間の様子・まだ何も無い時の案内）を、柱の中に置く時の余白。
  - `PageHero`（`title`・`note`・`notice`・`actions`・`picture`）: 入口の画面の顔（ログイン・登録の番号を出せない時と期限切れと登録できた時・確かめている間と届かない時）。広い画面では、右に絵の升（丸い面）。スマホでは、絵は下に回る。
- 頭・段・帯・`PageBody`・`PageFoot`・`PageBand`・`PageGrid` の左右の余白は、`WebPage.tsx` の中の `BAND_GUTTER`（クライアントは `px-4 md:px-10`、キオスクは 0）。キオスクでは、`AppShell` が、もう左右に余白を取っているので、重ねない（一覧の面と、見出しの字が、同じ縦の線にそろう）。升（`PageCell`）の中は、どちらの側も同じ余白。ただし `WebFrame`（ログイン・登録の番号・入口の画面）の中は、枠が余白を取らないので、キオスクの側でも、段が自分で余白を取り、`PageHead` の上も空ける（`WebFrame` が渡す `InFrame`。2026-12-02 に、登録の番号の見出しが画面の左の端に付いていたのを直した）。
- `LineList`（`dense`・`className`・`aria-label`・`aria-labelledby`）・`LineRow`（`title`・`detail`・`hint`・`action`・`stack`・`off`・`note`・`onOpen`・`label`・`aside`）: 全体で 1 つの丸い面（`PANEL`）になり、行の間は細い線。線は、字の始まりから右の端まで（左は、字に揃えて引っ込める。iOS の一覧と同じ）。面の中（`PageCell`・`PageCard`＝`InPanel`）に置いた時は、自分の面を持たず、行の線だけになる（行の左右の余白は、外の面が取り、見出しと 1 行目の間にも線を 1 本）。面は、角で中身を切らない（切ると、行の中のガラスのボタンの縁と、キーボードの枠まで切れる）。行は `article`（名前は `title`、説明は `detail`＝いまの様子。読み上げと e2e が、これで行を探す）。`hint` は、様子の下の、うすい 1 行（押せない訳）。`stack` は、狭い画面で、名前と様子を上の段に、`action`（ボタン）を下の段に回す（ボタンが 2 つある行。ボタンは、段の幅を分け合う。クライアントは `md` から、キオスクは `lg`（横に置いたタブレット）から、行の右。縦に置いたタブレットは、中身の幅が狭いので、下の段のまま）。`stack="always"` は、広い画面でも下の段のまま（ボタンが 3 つある行・幅の決まったダイアログの中の行。家の音の行）。`note` は、行のすぐ下の知らせ（失敗の訳）。`onOpen` を渡すと、行の全部が 1 つのボタンになり、右に「進む」の印（›）が出る（部屋の一覧の部屋・管理の端末とカメラと設定の項目）。指した・押した時は、うすく塗る（`frame-wash`。いちばん上と下の行は、面の角に合わせる）。読み上げの名前は `label`（無ければ、行の中身）で、`detail` が、その説明。名前は、1 行に収め、入らなければ「…」で切る。`aside` は、「進む」の印の手前に置く小さな物（部屋の画像＝`RoomThumb`）。`action`・`stack`・`note` は、一緒には使わない。`LineList` は、行を順に出す（`Stagger`）ので、行には、動かない行でも `key` を付ける。1 件ずつがカードになる `ListRow` とは、別の型。
  - キオスク（壁のタブレット）では、2 m 離れても読めるように、行の字を 1 段大きくし（名前 `text-2xl`・様子 `text-xl`・訳 `text-lg`）、行の上下と左を空ける（`kiosk:` の class）。
  - `dense` は、狭い所に置く一覧（キオスクのホームの升の中。ニュースの「続きの見出し」）。キオスクでも、行を、クライアントと同じ大きさのままにする（升の高さに合わせて、出す行の数を決めているので。大きな行だと、升の下で切れた）。

### 絵

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `icons.tsx` | 45 個の `〇〇Icon` | 24px の線のアイコン |
| `Picture.tsx` | `Picture`・型 `PictureKind` | 部屋ではない物の絵（端末・照明・人・足す・削除など 20 種） |
| `RoomPicture.tsx` | `RoomPicture` | 部屋の絵（名前から 11 種のどれかを選ぶ） |
| `room-picture.ts` | `PICTURE_FILL`・`roomPictureKind`・型 `RoomPictureKind` | 絵の塗りの色と、部屋の名前から絵を選ぶ決まり |
| `room-picture.test.ts` | — | `roomPictureKind` の試験 |
| `RoomPhoto.tsx` | `RoomPhoto`・`RoomThumb` | 管理者が入れた、部屋の画像（`RoomThumb` は、クライアントの行に置く、小さな四角） |
| `WeatherPicture.tsx` | `WeatherPicture` | 天気の絵（8 種。晴れは、夜に月になる） |

### 動き・設定・道具

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `motion.tsx` | `MotionRoot`・`Stagger`・`Item`・`Swap`・`Presence`・`PopIn`・`Glide`・`Roll`・`SPRING`・`LEAVE` | React の動きの部品（`motion/react`） |
| `Segmented.tsx` | `Segmented` | 2〜4 つから 1 つを選ぶ、横並びの切り替え（名前が左、選ぶ所が右。Liquid Glass UI の `GlassTabs`。選んだ方へ、ガラスのレンズが滑る）。文字サイズ・画面の色・ニュースの分野が使う |
| `TextSize.tsx` | `TextSizeSwitch`・`applyStoredTextSize`・型 `TextSize` | 文字サイズ（標準・大） |
| `Theme.tsx` | `ScreenSettings`・`ThemeSwitch`・`PaletteSwitch`・`applyStoredTheme`・型 `ThemeChoice` | 画面の色（自動・明・暗）と、色合い（24。下の「色合い」）。`ScreenSettings` は、「この画面」の設定のまとまり（文字サイズ・画面の色の行と、色合いの見本） |
| `GlassMode.tsx` | `GlassSwitch`・`applyStoredGlass`・型 `GlassMode` | ガラスの見た目（あり・なし）。「なし」は、ガラスを描かない形（CSS だけ・ぼかし無し）にする。重い端末のため。2026-12-14 に足した |
| `theme-color.ts` | `useThemeColor`・型 `ThemeColorName` | いまの `@theme` の色（`--color-<名前>`）を `#rrggbb` で返す hook。明・暗と色合いが変わると、返す値も変わる。Liquid Glass の部品のうち、canvas で描く物（`Switch`）と、ガラスに混ぜる色（`Dialog` の板）は、色を CSS の変数では受け取れないので、これで渡す |
| `palette-list.ts` | `PALETTE_LIST`・`BASE_PALETTE`・型 `Palette`・`Texture` | 色合いの元の一覧（名前・画面の名前・色・質感）。選ぶ所と、色を作る道具（`scripts/palettes.ts`）の両方が読む |
| `PaletteArt.tsx` | `PaletteArt`・`ArtCell` | 色合いの絵（グラデーションに質感を重ねた、ざらっとした飾り。読み上げない）と、その絵を丸い面いっぱいに敷き、上に、ガラスの札（Liquid Glass の `GlassCard`。見出しと 1 行）を載せた升 `ArtCell`（色の上に浮かぶ小さな面なので、ガラス。字は、絵の上に直に置かない） |
| `use-wide.ts` | `useRoomy` | 画面の広さを、JavaScript から見る（ホームの盤を 1 画面に収められるか） |
| `use-tap-sound.ts` | `useTapSound` | 押した時の小さな音（キオスクだけ） |
| `cx.ts` | `cx` | class の名前をつなぐ（`false`・`null`・`undefined` は捨てる） |

値は、`ui/` の外の `apps/web/src/index.css` にある。中は、上から順に: 読み込む物（`./calls/call.css`＝通話の画面だけの動きと形・`./palettes.css`＝色合い・`./glass.css`＝地と、側ごとの大きさ。下の「見た目」）→ 印で効かせる class（`@custom-variant` の `dark`・`client`・`kiosk`）→ `@theme`（色・字・角丸・間隔・影・動き）→ `:root[data-theme="dark"]`（暗い時の色）→ 色合いの絵の質感（`--texture-*`）→ `@layer base`（スクロールの棒・`html`・`body`・フォーカスの枠）→ `@layer components`（`.region-box`・`.palette-art`）→ 動きを減らす設定 → `large-text:` と `page-gutter`。前の形の物（`@custom-variant web`・`.chunky`・`.tone-*`・`.shine`・`.pressable`・`.dialog-panel` と、その動き・`src/web.css`）は、2026-12-13 に、Liquid Glass へ移した時に消した。

## 外との約束

### 物と型（物 → 型）

画面に物を置く前に、ここから選ぶ。合う型が無い時は、画面のファイルで組まずに、`apps/web/src/ui/` に足してから使い、この表を直す（表が古いと、次に作る人が、また別の形を作る）。前は、スキル `comu-screen` の `patterns.md` にあった表（2026-12-13 に、スキルを廃止して、ここへ移した）。props は、下の節。

| 出す物 | 型（`ui/`） | 形 |
| --- | --- | --- |
| 押す物（言葉がある） | `Button` | 丸薬の形のガラス。`primary`（その面でいちばんしてほしい事。面に 1 つ。黄）・`secondary`（透明なガラス）・`frame`（進む・選ぶ）・`quiet`（脇の操作: 変更・戻る・閉じる）・`danger`／`danger-quiet`（削除）・`answer`／`hangup`（通話だけ）。大きさ `md`・`lg`・`big`（入口の画面の主役）・`xl`。行き先へ移る `<a>`・`<Link>` は `asChild` |
| ダイアログの、サーバーに頼む主なボタン（「保存する」「追加する」「登録する」「決める」） | `ActionButton` | `Button` の `primary` と同じ、黄の丸薬のガラス。待つ間は、端から、ガラスのしずくが分かれて回り、言葉が「保存しています」→ できたら ✓ と「保存しました」。削除の確かめ（赤）・行の中のボタンには、使わない（`Button` の `busy`） |
| 押す物（絵だけ。映像のまわり） | `IconButton` | 丸いガラス。カメラの首振りの矢印・通話のマイクと映像・呼び出しに出る／出ない。言葉は、置く側が、すぐ下に添える |
| 升の形の、大きな押す物（効果音の升） | `PadButton` | 角の丸い四角の、色の付いたガラス。絵と名前を縦に積む。色は、升ごとに、置く側が渡す（決まりのうすい色） |
| 映像や暗い帯の上の、短い言葉の札（通話の「〇〇 さん」「こちら」） | `GlassChip` | 丸薬の形の、色の付いたガラス（帯の色。`lamp` は、灯りの色）。押す物ではない。透明なガラスにはしない（映像を映さないため） |
| 字だけの、静かな押す所（段の見出しの右の「変更」） | `TextAction`（`WebPage.tsx`） | ガラスにしない。骨組みの色の字。主役と、行の主な操作には使わない |
| 一覧の 1 件（部屋・人・端末・設定の項目・手順）と、その場で操作する物（タブレット・カメラ・照明とスイッチ・人） | `LineList`・`LineRow`。タブレット・カメラ・照明とスイッチ・人の行は `screens/rows.tsx` の `TabletRow`・`CameraRow`・`SwitchRow`・`PersonRow`、部屋の行は `client/rows.tsx` の `RoomRow`（クライアントの部屋の一覧だけ） | 丸い面 1 つに、字の頭から始まる線で区切った行。左に名前と様子、右に、その行の操作。ボタンが 2 つある行は `stack`。押せない訳は `hint`。押して次へ進む行は `onOpen`（行の全部がボタン。右に「進む」の印）。失敗の訳は `note` |
| 面を組む（両方の側） | `ui/WebPage.tsx` の `PageHead`（大きな `h1` と操作。`back` は、見出しの上の戻り道）・`PageSection`（まとまり。`h2` は面の外。`aside` に、段の操作）・`PageCard`（一覧でない中身を載せる面）・`PageActions`（並べたボタン）・`PageBand`（知らせの帯）・`PageGrid`（2 列の並び）・`PageCell`（見出しを中に持つ升＝ウィジェット）・`PageStage`／`PageStageSection`（大きな 1 つの物＝カメラの映像と、その下の帯）・`PageFoot`（面の終わりの帯）・`PageNote`（静かな 1 行）・`PageBody` | iOS の「設定」: 大きな見出しの下に、丸い面のまとまりが、余白を空けて並ぶ。画面で、字の大きさ・面・線を書かない |
| 面そのもの（`ui/` の部品の土台） | `Card.tsx` の `PANEL`（class）・`InPanel` | 角の丸い、平らな面。ガラスにしない。面の中に、面を置かない（中の一覧は、行の線だけになる） |
| 画面の枠・行き先（キオスク） | `AppShell`・`Rail`（`kiosk/KioskNav.tsx` が `items` を組む） | どの幅でも、左に浮かぶ丸い面のレール。`<main>` だけが送る |
| 画面の枠・行き先（クライアント） | `WebShell`・`TopBar`（`client/ClientNav.tsx` が `items` を組む） | スマホでは下に浮かぶガラスのタブバー、広い画面では上に浮かぶガラスの帯。ページの全体を送る。どの行き先でも出す知らせ（サーバーとつながっていない時）は、`WebShell` の `notice` に 1 つ |
| 行き先の 1 つ（帯とレールの両方） | `NavItem.tsx` の型 `NavItem` と `NavButton`（`layout="bar"｜"rail"`） | 選んである物は、骨組みの色の丸い面（`aria-current="page"`）。選び直すと、ガラスのレンズが移る。数の札は灯りの色。レールの行だけ、名前の下に、いまの様子の 1 行（`status`）。道具の物（設定・その他）は `end` |
| 行き先の無い画面（ログイン・入口・登録の番号） | `WebFrame`＋`PageHero`（ログイン・確かめている間・届かない時）か、`WebFrame`＋`SetupPage`・`SetupSteps`（キオスクの登録の番号） | `PageHero` は、大きな見出し・1 行・押す所（広い画面では、右に絵の升）。`SetupPage` は、まん中の細い柱に、絵・見出し・1 行・中身・押す所（iOS の、初めの設定の画面） |
| ダイアログ | `Dialog`・`DialogLead`・`DialogActions`・`DialogFooter`（下に付く段）・`DialogBar`（中の道具の段: 左に数・右にボタン）・`DialogNote`（うすい添え書き。`status`・`boxed`）・`DialogRow` | ガラスの板。スマホでは下に寄せた板（シート）、広い画面ではまん中。削除の確かめ（`tone="danger"`）は、まん中の小さな板（alert）で、押す所は横に 2 つ。見出しは動かさず、中身だけ送る |
| 入力 | `Field.tsx` の `TextField`・`SelectField`・`SwitchField`・`CodeField`、`CheckChips`、まとまりは `FieldGroup` | iOS の「設定」のフォーム: 丸い面の中の行。ひとりで置いた欄は、名前が面の外の左上 |
| 選ぶ並びの 1 件（ラジオ・チェック） | `ChoiceRow`（並べる入れ物は `ChoiceList`。`Stagger` で動かす時は `choiceList(columns)` の class） | 右の端に、選んだ印（✓）。`picture` で小さな絵の窓。選べない物は `disabled`（訳は `detail`）。並びは、丸い面 1 つ |
| 2〜4 つから 1 つを選ぶ、小さな切り替え（文字サイズ・画面の色） | `Segmented` | 名前が左、選ぶ所が右。選んだ方へ、ガラスのレンズが滑る |
| 色合い（24） | `PaletteSwitch`（`Theme.tsx`）。「この画面」のまとまりは `ScreenSettings` | 見本の絵（`PaletteArt`）と名前の丸い升（`ChoiceCell`）。キオスクの「その他」と、クライアントの「この画面」で同じ物 |
| 絵の候補から 1 つを選ぶ（LLM が作った部屋の絵） | `PictureChoices` | 丸い升の格子（2 列。升は 4:3）。選んだ升は、骨組みの色の輪と、角の ✓。待っている間は、空の升と、まん中に 1 言。絵は `<img>` で出す |
| 配置の案から 1 つを選ぶ（LLM が作ったホームの配置） | `BoardChoices`（`Board.tsx`。見本 1 つは `BoardPreview`） | 盤の小さな見本（3:2）を、スマホ 1 列・`md` 2 列・`lg` 3 列。選んだ升・待っている間は `PictureChoices` と同じ |
| キオスクのホームの配置を変える盤 | `Board.tsx`（`Board`・`BoardPiece`・`BoardGhost`・`BoardLabel`…） | ます目・置いた物・つまみ・点線の枠。働きは置く側 |
| 写真を並べて選ぶ | `PhotoGrid`・`PhotoTile` | 角の丸い窓を、3〜6 列。押して選ぶ時は、骨組みの色の輪と、角の印 |
| 部屋の名前 | `RoomName`（選ぶ行・ダイアログ・通話の画面。板の無い、ふつうの太い字）・`Plate`（札にして出す所＝出られなかった呼び出し・音のダイアログ・通話。丸薬の形の、平らな札）。面の見出しでは、`PageHead` の `title` に、名前をそのまま | 部屋の名前にだけ使う。文の途中に置かない。折れない（長い名前は「…」） |
| 部屋の見本（名前と絵か画像） | `RoomPreview` | 部屋の変更の頭 |
| いまの様子の 1 言 | `Status.tsx` の `StatusWord`＋`StatusLamp`（灯り）か `StatusChip`（通話中・この端末）。添える小さな札は `SmallChip` | 灯りと言葉は離れない。できない様子は `quiet`。言葉は `src/status-words.ts`（下の「言葉」） |
| 1 行で様子を言う、押せる札 | `StatusPill` | 押して進む行を 1 つだけ置いた、丸い面。面の中では `inset`。キオスクの「いまの様子」の札（`NowPill`） |
| 気づいてほしい知らせの面（出られなかった呼び出し・続いている通話・つなぎ直している） | `Callout` | うすく色の差した丸い面に、丸い印・見出し・様子・押す所。`tone="sun"｜"lamp"` |
| 知らせ・失敗・訳（面の中） | `Notice` | 1 行か 2 行。`danger` は失敗だけ |
| 終わった事の知らせ（「保存しました」） | `useToast()` | 画面の上のまん中に、ガラスの板（Liquid Glass UI の Toast）が、4 秒だけ。続けて出ると、後ろに重なる |
| 何も無い時 | `EmptyState`（面いっぱいの案内）・`PageNote`（段や升の中の、静かな 1 行） | 見出し 1 行と、できる事が 1 つあればボタン 1 つ。丸い面に、左に小さな絵の窓 |
| 数字を 1 字ずつ升に入れて出す（登録の番号） | `DigitBoxes` | 3 字ずつ、丸い面 1 つ。入れ物の幅に合わせて大きくなる。読み上げは 1 つの物（`label`） |
| 減っていく残りの時間 | `DrainLine` | 細い線が、左へ縮む。どの画面でも、この形。残りは、言葉でも添える |
| キオスクのホームの盤（掲示板） | `HomeTile.tsx` の `HomeGrid`・`HOME_CELL`…、中身の字 `HOME_FIGURE`〜`HOME_NOTE`、時間ごとの表 `HomeTable`、時計 `Hero.tsx` の `HomeClock` | iPadOS のウィジェット（間をあけて並ぶ、丸い面）。升そのものは `PageCell`・`LineList`（`dense`）・`PageNote`・`Button` で組む |
| 飾りの絵（写真がまだ無い時の写真の面など） | `ArtCell`・`PaletteArt` | いまの色合いの、ざらっとした絵。字は、上のガラスの札に置く。画面の地・字の後ろには敷かない。飾りの所を足す時は、利用者に見せてから |
| 絵 | `Picture`・`RoomPicture`・`RoomPhoto`／`RoomThumb`・`WeatherPicture`・`icons.tsx` | 線の太さと角は、ある物に合わせる。絵文字は使わない |
| 待っている印 | `Spinner`（返事を待つ）・`WaitingDots` | — |
| 動き | `motion.tsx`・`index.css` の `animate-*` | 画面で `motion` を直に組まない |

型に無い見た目（点線の枠・黄の枠・色の付いた行・自分で作った札・自分で置いたガラス）を、画面で足さない。要るなら、型の props にする。

使い方の実例: `screens/room/RoomFace.tsx`（`PageHead`・`PageBand`・`LineList` と `screens/rows.tsx` の行・キオスクの `PageFoot`）・`screens/room/CameraFace.tsx`（`PageStage`）・`screens/PeopleFace.tsx`（`PersonRow`）・`client/Manage.tsx`（`PageSection`・押して開く `LineRow`）・`kiosk/KioskNav.tsx`（`Rail` の `items` を組むだけ）・`kiosk/home/NewsWidget.tsx`（`PageCell`＋`HomeCellAside`＋`LineList dense`）・`kiosk/Pair.tsx`（`WebFrame`・`SetupPage`・`DigitBoxes`・`DrainLine`）・`calls/StartCallDialog.tsx`（`ChoiceRow`）。

**大きさ**（部品が決める。画面では書かない）

| | スマホ（何も付けない） | 広い画面（`md:` から） | キオスク（部品が `kiosk:` で上げる） |
| --- | --- | --- | --- |
| 押す所 | 3rem（`min-h-touch`）以上 | 4rem（`min-h-touch-lg`）以上。クライアントのパソコンでは 3rem に塗り替える | 4rem 以上。主役（`Button` の `primary`）は 5.5rem（`min-h-touch-xl`） |
| 面の見出し（`PageHead`） | `text-3xl` | `text-4xl` | 同じ（上の余白は 0） |
| 一覧の行の名前・様子・訳（`LineRow`） | `text-lg`・`text-base`・`text-base` | 同じ | `text-2xl`・`text-xl`・`text-lg`（`LineList dense` の中は、クライアントと同じ） |
| 小さい字（時刻・補足） | `text-sm`（これより小さくしない） | `text-base` | 同じ |
| 画面の左右の余白 | 1rem（`WebPage.tsx` の段） | 2.5rem | `AppShell` が 0.75rem を取る（段は、重ねて空けない） |

クライアントは、スマホ（何も付けない）から組み、`md:` から広い画面にする。キオスクは、壁のタブレット（どちらも `md` より広い）だけ。

### 言葉（様子の 1 言）

灯りの横・行・札に出す 1 言は、短い形。`apps/web/src/status-words.ts` の `STATUS_WORDS` から取る（照明・スイッチのボタンの言葉は、同じファイルの `SWITCH_WORDS`。通話の様子は `calls/ongoing.ts` の `ACTIVITY_WORDS`）。文で言う所（知らせ・押せない訳）は「です・ます」。**同じ様子は、どの画面でも同じ言葉にする。** 部品は、言葉を持たない。

| 様子 | 1 言 | 文で言う時 |
| --- | --- | --- |
| 呼べる（つながっていて、通話していない。タブレット・人・部屋） | 呼べる | — |
| つながっていない | つながらない | つながると、呼べます |
| サーバーとつながらず、分からない | 分からない | — |
| 通話の途中 | 通話中 | 終わると、呼べます |
| 呼び出している・放送している | 呼び出し中・放送中 | — |
| この画面のタブレットの部屋／そのタブレット | ここ／この端末 | 自分は呼べません |
| 部屋に端末が無い | 端末なし | — |
| タブレットのアプリが、画面が要る版より古い | アプリが古い | — |
| カメラが映せる／映せない | 映せる／映せない | — |
| 照明が点いている／消えている | 点いている／消えている（ボタンは「点ける」「消す」。待つ間は「点けています」「消しています」） | — |
| スイッチが入っている／切れている | 入っている／切れている（ボタンは「入れる」「切る」。待つ間は「入れています」「切っています」） | — |
| 照明・スイッチを、いまは操作できない | 使えない | 訳を、文で添える |

文言を変える時は、先に `grep -rn "その文言" apps/web/e2e/*.ts`（e2e は、役割と名前と文言で書いてある）。

### `Button`（`Button.tsx`）

Liquid Glass UI の `GlassButton`（`src/liquid-glass/glass-button.tsx`）を包んだ、丸薬の形のガラスのボタン。指の下でふくらみ、押すと大きくなる（動きは、ライブラリの物）。WebGL2 が無い端末・ガラスが描かれる前は、ライブラリが、同じ形の CSS の見た目を出す（役割・名前・言葉は同じ）。`<button>` の属性をそのまま受ける。`type` の既定は `"button"`（フォームを送るボタンは、`type="submit"` を書く）。言葉は 1 行（折らない）。`onClick` が Promise を返すと、終わるまで、もう 1 度は押せない（ライブラリがする）。

| prop | 値 | 意味 |
| --- | --- | --- |
| `variant` | `primary` | 黄（`sun`）の、色の付いたガラス。その面でいちばんしてほしい事。1 つの面に 1 つ。キオスクでは、どの `size` でも 5.5rem 以上（`kiosk:min-h-touch-xl`） |
| | `secondary`（既定） | 透明なガラス（後ろの面を曲げて映す。覆いは 0.6）。そのほかの操作（やめる・もう一度） |
| | `frame` | 骨組みの色のガラス。次へ進む・選ぶ |
| | `quiet` | うすい透明なガラス（覆いは 0.35。主役より静か）。行の端の操作（変更）・`PageHead` の戻り道・ダイアログの「閉じる」 |
| | `danger` | 赤のガラス。「削除する」の確かめだけ |
| | `danger-quiet` | うすい透明なガラスに、赤い字。削除へ進む入口 |
| | `answer`・`hangup` | 緑・赤のガラス。通話の「出る・入る」「切る・出ない」だけ（`calls/CallLayer.tsx`・`calls/call-parts.tsx`） |
| `size` | `md`（既定） | スマホ 3rem（`min-h-touch`）・広い画面 4rem（`md:min-h-touch-lg`。クライアントのパソコンでは、`glass.css` が 3rem に塗り替える）。中の絵は 1.5rem |
| | `lg` | どの幅でも `min-h-touch-lg`。中の絵は 1.75rem |
| | `big` | その面の主役。スマホは `lg`、広い画面は `xl` の大きさ（`md:min-h-touch-xl`）。中の絵は 1.75rem、広い画面は 2.25rem |
| | `xl` | どの幅でも `min-h-touch-xl`（5.5rem）。中の絵は 2rem |
| `block` | 真偽 | 幅いっぱい |
| `busy` | 真偽 | 返事を待つ間。押せなくして、`Spinner` を出す（`aria-busy`） |
| `asChild` | 真偽 | ボタンの形を、中の 1 つの要素（`<a>`・`<Link>`）に載せる。行き先へ移る物を、ボタンに見せる時。中身は、その要素の中身 |

- 色の付いたガラス（ライブラリの `material="tinted"`）は、`primary`・`frame`・`danger`・`answer`・`hangup`。色は、ボタンの地の class（`bg-sun text-on-sun` など）から、ライブラリが読む（色の変数を、ガラスに直に渡さなくてよい）。ほかは、透明なガラス（`material="clear"`）で、字の色は、ガラスが、自分の明るさに合わせて決める。
- ガラスの板（`Dialog`）や、画面をおおうダイアログ（通話・緊急地震速報）の中（`OnPane`。下の「見た目」）では、透明なガラスを、すっかり覆う（覆い 1。縁の光と影は、ガラスのまま）。
- 大きさは、ライブラリの大きさ（px）を使わず、rem の class（`!` 付き）で決め直す（「文字サイズ」で、根の字と一緒に大きくなる）。**中の `svg` の大きさも、`size` が決める**（画面のファイルでは書かない）。
- 前の形（`.chunky`・`.tone-*`・`.pressable` の、平らな四角いボタンと、つやが走る `shine`・`<a>` に付ける class `buttonClass`）は、2026-12-13 に、Liquid Glass へ移した時に消した。

使っている所の例: `screens/rows.tsx`（行の「呼ぶ」「映す」。`primary` は、その面の主役の 1 つだけで、ほかは `secondary`。主役は `roomPlanOf` が決める。黄を、面に 1 つにするため）・`screens/room/RoomFace.tsx`（見出しの「〈部屋〉 を呼ぶ」）・`client/manage/RoomDialog.tsx`（保存）・`ui/WebPage.tsx`（`PageHead` の戻り道の `quiet`）。`asChild` は `client/Login.tsx`（「ログイン」の `<a>` と、「タブレットとして登録する」の `<Link>`）と `kiosk/Pair.tsx`（「やめる」の `<Link>`）。`size="big"` は、入口の画面の主役（`entry/Status.tsx`・`kiosk/Pair.tsx`）と、通話の画面。

### `ActionButton`（`ActionButton.tsx`）

進み具合を言うボタン。Liquid Glass UI の `GlassActionButton` を包む（2026-12-14。利用者が頼んだ）。ダイアログの、サーバーに頼む主なボタン（「保存する」「追加する」「登録する」「決める」）に使う: 押すと、ボタンの端から、ガラスのしずくが分かれて、中で輪が回り、言葉が「保存しています」に変わる。できたら、しずくの中が ✓ になり、「保存しました」。できなかった時は、すぐ元の言葉に戻る（訳は、呼ぶ側が、ボタンの上に `Notice` で言う）。

| 渡す物 | 値 | 働き |
| --- | --- | --- |
| `children` | 言葉（文字列） | ふだんの言葉。「保存する」「追加する」「登録する」「決める」は、待つ間と、できた時の言葉を、部品が持っている（ほかの言葉の時は、`pendingLabel`・`successLabel` を渡す） |
| `busy` | 真偽 | 頼みが走っている間（mutation の `isPending`）。部品が、これの移り変わりを、ライブラリの欲しい形（終わるまでの約束）に直す |
| `failed` | 真偽 | 頼みが、できなかった（入力の誤りで、頼まなかった時も）。「できた」にしない |
| `type` | `button`（既定）・`submit` | `submit` は、フォームの送るボタン（Enter でも走る。フォームの `onSubmit` は、そのまま） |
| `onPress` | 関数 | `type="button"` の時に、押した時にする事 |
| `again` | 真偽 | 同じ板で、くり返し押す物（「決める」）。できた印を、少しして、元の言葉に戻す。無ければ、できた印のまま（板が閉じる） |
| `variant` | `primary`（既定）・`frame` | 黄（その面の主役）か、骨組みの色 |
| `block`・`disabled`・`icon`・`className` | | `Button` と同じ |

- 走っている間は、押しても、もう 1 度は走らない（フォームの 2 度送りも止める）。
- 役割はボタン。進み具合は、ボタンの中の、見えない `role="status"` が読み上げる（e2e の `statusOf` は、これを数えない）。
- 色の付いたガラス（`tinted`）。大きさ・字は、`Button` の `md` と同じ（rem）。
- 使わない所: ファイルを選ぶ所から始まるボタン（「音のファイルを選んで足す」）・削除の確かめ（赤い `Button`。`busy`）・行の中のボタン。

使っている所: `client/manage/` の `RoomDialog`・`DeviceDialog`・`AddDeviceDialog`・`HomeAssistantForm`・`HomeSettingsDialog`・`QuakeSettingsDialog`・`HomeLayoutDialog`。

### `IconButton`（`IconButton.tsx`）

絵だけの、丸い押す物（iOS の、映像のまわりの丸いボタンの形）。Liquid Glass の `GlassButton` の、丸いガラス。`<button>` の属性をそのまま受ける（`aria-label` の代わりに、`label` が必ず要る）。

| prop | 値 | 意味 |
| --- | --- | --- |
| `label` | 文字 | 読み上げの名前（絵だけなので、必ず要る） |
| `tone` | `clear`（既定） | 透明なガラス |
| | `band` | 通話の暗い帯の上の、うすい色のガラス（後ろを映さない）。通話のマイクと映像の、入っている時 |
| | `lamp` | 灯りの色のガラス。止めてある・切ってある事を、色と、印（斜めの線）の両方で言う時（通話のマイクと映像） |
| | `answer`・`hangup` | 緑・赤。通話の「出る」「出ない」だけ |
| `size` | `md`（既定） | 3.5rem。壁のタブレットでは 4rem（部品が、側の印で変える）。中の絵は 1.75rem |
| | `xl` | 5.5rem。壁のタブレットでは 7rem。呼び出しに出る・出ない |

- 言葉が中にある押す物は、`Button`。丸の下に言葉を添える形は、置く側が組む（通話の `CallKey`）。
- **映像の上に置く時は、まわりに `data-theme="dark"` を付ける**（透明なガラスが、暗いガラスに白い絵になる。明るい画面でも、映像の上で読める）。
- ガラスは、WebRTC の `<video>`（`srcObject`）を映さない。後ろを描き直し続ける `live` は、付けない（数が増えると、映像ごと遅くなる。測った数字は、[カメラの映像](cameras.md) の「首振り」）。
- **画面をおおうダイアログ（通話の画面）の中では、透明なガラス（`clear`）を使わない。** 透明なガラスは、ライブラリが、ページを自分で描いた絵を、後ろとして曲げて見せる。その絵は、いちばん上の層（開いた `<dialog>`）を知らないので、下に隠れているページの物（スマホの、下のタブの帯の絵など）が、ガラスの中に、うっすら写る（2026-12-13 に、写真で確かめた）。色の付いたガラス（`band`・`lamp` など）は、後ろの絵を取らないので、写らない（描く手間も少ない）。`OnPane`（`on-pane.ts`）の中では、`clear` も、`Button` と同じく、すっかり覆う。
- 働いている間（`aria-busy`）は、押せなくても、薄くしない。

使っている所: `cameras/PanTiltPad.tsx`・`calls/call-parts.tsx`（`CallKey`）。

### 面・行・カード

**`PANEL`・`InPanel`・`WARM_WELL`（`Card.tsx`）**

- `PANEL` = `rounded-card bg-surface ring-1 ring-line/50 dark:ring-line/70`。丸い平らな面（角は 1.75rem）。ガラスにはしない（ガラスは、押す物と、浮かぶ小さな面だけ）。外の輪は、明るい時は、ごくうすく（地と面の色が近い色合いでも、面の形が分かるように）、暗い時は、少し濃く。影と、厚い台は付けない（台は「押せる」の印なので）。
- `InPanel`（context）: 面の中にいる印。`PageCell`・`PageCard` が中身に渡し、`LineList`・`LineRow` が読む（面の中の一覧は、面を重ねない）。

その場で操作する物（部屋の面のタブレット・カメラ・照明とスイッチ、「人」の 1 人）は、2026-12-02 から、両方の側とも `LineRow` の行（`screens/rows.tsx` の `TabletRow`・`CameraRow`・`SwitchRow`・`PersonRow`。[両方が使う面](screens.md)）。

**`ChoiceRow`（`ChoiceRow.tsx`）** — iOS の「設定」の、選ぶ行。左に（絵の窓と）名前と 1 言、右の端に、選んだ印: 選んである行は、骨組みの色の丸に ✓ と、うすい骨組みの色の地。選んでいない行は、同じ所に、空の丸（ここで選べる、の印）。選べない行は、印を出さない。本物の `<input>` を、見えないまま行に重ねてある。キーボードと読み上げは、ふつうのラジオ・チェックと同じ。行の高さは 4rem（キオスクは 5rem）から。2 列の並びで、となりの行のほうが高い時は、升いっぱいまで伸びる（選んだ色が、升の下まで届く）。

| prop | 意味 |
| --- | --- |
| `checked`・`onChoose`（必ず） | 選んであるか・選んだ時 |
| `as` | `li`（既定）｜`div`（`<ul>` の中に並べない時） |
| `type` | `radio`（既定）｜`checkbox` |
| `group` | ラジオの組の名前（`name`） |
| `label` | 入力の名前（読み上げる）。`detail` は、その説明になる |
| `title` | 見せる名前（`label` と違う時。部屋は `RoomName`） |
| `detail` | 名前の下の 1 言（様子・選べない訳） |
| `disabled` | 選べない。形は変えず、薄くする。訳は `detail` で言う |
| `picture`・`lit` | 名前の左の、小さな絵の窓（3rem 角。`rounded-inset`）と、つながっている時の、あたたかい色 |
| `action` | 行の右の、選ぶのとは別の操作（「聞く」） |

例: `calls/StartCallDialog.tsx`（部屋を選ぶ）・`client/manage/HomeAssistantForm.tsx`（HA の機器を選ぶ）・`client/manage/QuakeSettingsDialog.tsx`・`kiosk/home/WeatherDetail.tsx`（広げた天気の、日を選ぶ所）。

**`ChoiceList`**（`as`: `div`（既定）｜`ul`・`columns`: `1`（既定）｜`2`・`className`・`children`）— `ChoiceRow` を並べる入れ物。丸い面 1 つ（`PANEL`）に、行を、細い線で区切って並べる（線は、直の子の上と左に引き、外側の線は、面の角で切る。列がいくつでも、升の間にだけ線が残る）。入力の組（`FieldGroup` の面＝`InPanel`）の中では、自分の面を持たず、組の面の端から端までの行になる。`columns={2}` は、`sm` から 2 列。並びを動かす時（`Stagger`）は、同じ class を `choiceList(columns)` で取って、`Stagger` に渡す（`StartCallDialog`）。

**キオスクのホームの盤（`HomeTile.tsx`）** — キオスクのホーム（時計・天気予報・ニュース・写真・いまの様子）にしか無い物だけ。形は、iPadOS のウィジェット（間をあけて並ぶ、丸い面。2026-12-13 に、細い線の盤から替えた）。升そのものは、/ui と同じ部品で組む（見出しと中身は `PageCell`＝丸い面、一覧は `LineList`（`dense`）、何も無い時は `PageNote`、押す所は `Button`）。

- `HomeGrid`（`fit`・`style`・`children`）: 升を並べる盤。升と升の間は、余白（0.75rem。線は引かない）。`fit` の時は ます目（数は `style` の `gridTemplateColumns`・`gridTemplateRows`）、そうでない時は縦に積む。出る時は、フェードだけ。
- `HOME_CELL`: 盤の升 1 つの class（並べ方だけ。面は、中の `PageCell`・`HOME_FACE`・`HOME_PHOTO`・`ArtCell` が持つ。升に面を重ねない）。中の面を、升の高さいっぱいに伸ばす。押している間は、少し縮む（`active:scale-[0.985]`）。升は、中身の出し分けの基準（`[container-type:size]`。`@container` の幅と高さは、升の広さ）。
- `HOME_CELL_DENSE`: 升の中の面の余白を詰める（盤の升は、/ui の升より狭いので）。升の幅で、左右の余白を 3 段に変える。写真のように、面いっぱいに出す物には付けない。
- `HOME_OPENED`: 広げた升の枠（升 1 つが、ホームいっぱいになった形。並べ方だけ。面は、中の物が持つ）。
- `HOME_FACE`: 見出し（`PageCell`）を持たない升の面（時計）。丸い面（`PANEL`）と、`PageCell` と同じ余白。`HOME_PHOTO`: 写真の升の面。丸い角で、写真を切り取る（余白は置かない）。
- `HomeCellAside`（`note`・`more`）: 升の見出しの右（`PageCell` の `aside`）に置く物。静かな 1 言（出どころ・場所。幅 24rem までの升では出さない）と、押すと広がる印（「進む」の印。幅 14.5rem までの升では出さない）。
- `HomeArea`（`scroll`・`className`・`children`）: 見出しの下の中身の所。`scroll` は、入りきらない分を、この中で送る（広げた升）。そうでない時は、はみ出す分を隠す。
- 中身の字（2 m 離れても読める大きさ。1 つの升で、見出しとあわせて 4 つまで）: `HOME_FIGURE`（大きな数字＝いまの気温。`text-5xl`）・`HOME_LEAD`（主な言葉＝天気の言葉・ニュースの見出し。`text-2xl`）・`HOME_LABEL`（小さな見出し＝あす・日の名前。`text-xl` の太字）・`HOME_TEXT`（ふつうの言葉＝最高と最低。`text-xl`）・`HOME_SMALL`（添える言葉の大きさ。`text-lg`）・`HOME_NOTE`（添える言葉。`HOME_SMALL` のうすい字）。
- `HomeTable`（`label`・`children`）: 広げた天気予報の、時間ごとの表。面の中の、小さな丸い枠（`rounded-inset` と細い線）に入れ、横に入りきらない分は、表を横に送る。`HOME_TABLE_TOP`（いちばん上の行＝時刻。くぼみの色）・`HOME_TABLE_RULE`（区切りの線のある行）・`HOME_TABLE_HEAD`（行の見出し。送っても左に残る）・`HOME_TABLE_UNIT`（見出しの単位。狭い面では次の行へ）・`HOME_TABLE_CELL`（升 1 つ）・`HOME_TABLE_BAR`（気温の棒。丸い端。高さは置く側が `style` で渡す。数字も、いつも添える）。
- 例: `kiosk/home/HomeBoard.tsx`（盤・升・広げた枠）・`ClockWidget.tsx`・`WeatherWidget.tsx`・`WeatherDetail.tsx`・`NewsWidget.tsx`・`PhotoWidget.tsx`・`kiosk/NowPanel.tsx`。

**`HomeClock`（`Hero.tsx`）**（`center`）— キオスクのホームの大きな時計と日付。いちばん遠くから見る物なので、数字は、置いた所の広さいっぱい（置いた所の幅と高さ＝`cqw`・`cqh` の小さい方で決める。3rem〜16rem）。分が変わると、数字がめくれる（`Roll`）。「:」は、ゆっくり点滅する（止まっていない印）。`center` は、まん中に寄せる（広げた時）。読み上げは「〇 時 〇 分」。`useMinute()` は、次の分の頭に合わせて描き直し、いまの時刻を返す。

### 知らせ

| 部品 | props | 使い所 |
| --- | --- | --- |
| `Notice` | `tone`: `info`（既定）｜`ok`｜`danger`、`picture`（丸い印の代わりの絵） | 面の中の 1〜2 行。やわらかい色の、角の丸い面（`rounded-inset`）に、左に丸い印・右に言葉。出る時は、フェードだけ。`danger` は失敗だけで、`role="alert"` になる（ほかは `role="status"`）。「うまくいった」は緑でなく、はちみつ色（緑は、通話の「出る」のために空けてある） |
| `Callout` | `tone`: `sun`（してほしい事がある）｜`lamp`（いま起きている）、`badge`・`badgeMotion`、`title`・`titleId`、`big`、`status`、`detail`、`actions`、`stacked`、`as`（`div`｜`section`）、`role`・`aria-label`・`aria-labelledby` | 出られなかった呼び出し（`screens/MissedCalls.tsx`。`sun`）・続いている通話（`screens/OngoingCalls.tsx`。`lamp`）・つなぎ直している（`realtime/ConnectionNotice.tsx`。`lamp`）。うすく色の差した、丸い面（一覧の面と同じ丸み。ガラスにはしない）に、左に丸い印。スマホは、上に印と言葉・下に押す所。広い画面は、横に並ぶ（`stacked` で、縦のまま。縦に置いたタブレットのキオスクも、中身の幅が狭いので、縦に積む。横に並べるのは `lg` から） |
| `EmptyState` | `title`（`h2`）・`picture`（無ければ、灯りの点いた家の絵）・`children`（短い 1 行）・`action` | 何も無い時。丸い面（`PANEL`）に、左に小さな絵の窓（4rem 角。`md` から 5rem。くぼみの色・角の丸い四角。絵の大きさは、窓が決める。動かさない）、右に見出し・1 行・ボタン（左に寄せる）。見出しと 1 行は、言葉の切れ目で折る（`word-break: auto-phrase`）。`client/Manage.tsx`・`client/ClientApp.tsx`（部屋が無い時の案内）・`screens/PeopleFace.tsx`・`screens/room/RoomFace.tsx`・`kiosk/home/HomeBoard.tsx` |
| `useToast()` | 返る関数に、言葉を渡す: `toast("保存しました")` | 終わった事を、4 秒だけ。Liquid Glass UI の Toast（`GlassToaster`・`GlassToast`。2026-12-14 に、自前の板から替えた。利用者が頼んだ:「アクションボタンとか、通知の Toast など…積極的に使ってください」）。画面の上のまん中に、ガラスの板が、ふくらんで出る（クライアントの広い画面では、上の帯 `TopBar` の下）。はちみつ色の丸の ✓ と、言葉。続けて出た知らせは、いちばん新しい物の後ろに重なり、押すと、一覧に開く（「たたむ」「全部消す」）。横へ払っても、Esc でも消せる。開いているダイアログ・通話の画面より前に出る（いちばん上の層。並び・読み上げ・払う働きは、UI SDK）。`ToastProvider` は `App.tsx` に 1 つ。管理のダイアログの全部（`client/manage/`）と、`kiosk/Pair.tsx`・`sound-panel/SoundPanel.tsx`・`kiosk/use-sound-effect-receiver.ts` が使う。作った側が決めた事（2026-12-14）: ①ページを板の方へ寄せる動き（ライブラリの `gather`）は、切る（ページの全部を絵に写すので重く、動きは控えめにする決まりにも合わない）。②4 秒は、出した時からではなく、**描かれてから**数える（ライブラリの持ち時間は、出した時から進むので、描くのが遅い端末では、1 度も見えないまま消えた。持ち時間は渡さず、絵が 2 枚進んでから、`useToast` が数えて消す）。③ライブラリの、角の小さな ×（22px。読み上げの名前が "Close"）は、出さない。**試験で気を付ける事**: 知らせの言葉は、読み上げ用の、見えない所（`role="status"`。初めの知らせから、ページに残る）にも入る。e2e は、知らせを `toastOf(page, "…")` で、面の様子の 1 行（status）を `statusOf(scope)` で探す（`docs/web/e2e.md`） |
| `DigitBoxes` | `value`・`length`・`group`（既定 3）・`label`（読み上げの名前。「番号 4 8 2 9 1 3」） | 数字を 1 字ずつ升に入れて並べる。`group` 字ごとに、丸い面 1 つにまとめ（面の中の升の間は細い線）、面と面の間を空ける。大きさは入れ物の幅で決まる（幅いっぱい。部屋の向こうからでも読める）。読み上げは `role="img"` の 1 つの物として `label` で名乗る（字を 1 つずつ読ませない）。`value` が空の間は、空の升を、順にゆっくり明滅させる（読み上げない）。使っているのは `kiosk/Pair.tsx`（登録の番号） |
| `DrainLine` | `left`（残りの割合 0〜1）か `ms`（この長さで、ひとりでに縮む。`delayMs` が負なら途中から）・`className` | 減っていく細い線（残りの時間。端は丸い）。どの画面でも、この形。飾りなので読み上げない（残りは、言葉で添える）。長さと置き方は、置く側が `className` で決める。使っているのは `kiosk/Pair.tsx`（番号の残り・登録できた後、ひとりでに進むまで）・`calls/CallLayer.tsx`・`calls/call-parts.tsx`（呼び出しの残り・終わった知らせが消えるまで） |

`Callout` は、細い入れ物（幅 17rem まで）の中では、印を上に、言葉をまん中に寄せる（`@container`）。これが効くのは、先祖にコンテナ（キオスクのホームの升 `HOME_CELL` など）がある時だけ。

### 様子（`Status.tsx`・`StatusPill.tsx`・`Plate.tsx`）

| 部品 | props | 形 |
| --- | --- | --- |
| `StatusLamp` | `state`: `lit`（点いている）｜`off`（輪だけ）｜`dim`（分からない。うすい丸）、`breathe` | 字の大きさに合わせた丸（0.62em）。`breathe` は、点いている時だけ、光の輪が息をする（`animate-breathe`）。その面でいちばん見てほしい灯り 1 つだけ。`off` の輪は、行き先の選んだ行（骨組みの色の塗り）の上では、行の字の色になる（うすい色は、塗りの上で消えるので。`group-data-selected/nav:`） |
| `StatusWord` | `id`・`quiet`・`after`・`children` | 様子の 1 言。`id` が変わると、新しい言葉が、すぐに下から短く出る（`Swap`）。灯りと言葉は離れない（`whitespace-nowrap`）。`quiet` は、できない様子の、うすい字。`after` は、後ろに小さく添える物（「18:40 から」） |
| `StatusChip` | `tone`: `lamp`（通話中・呼び出し中・放送中）｜`plate`（ここ・この端末）、`icon`、`children` | 小さな、丸薬の形の札。`plate` の札は、行き先の選んだ行（骨組みの色の塗り＝表札と同じ色）の上では、白抜きになる（塗りに溶けないように。`group-data-selected/nav:`。レールの部屋の「ここ」） |
| `SmallChip` | `icon`・`children` | 言葉の後ろに添える、小さな札（カメラの「首振り」・タブレットの「自動で出る」・音の「入れた音」）。枠と地を付けず、絵と、うすい字だけ（ボタンの隣で、押せる物に見えるため） |
| `StatusPill` | `lit`・`aside`・`inset`・`<button>` の属性 | 様子を 1 行で言う、押せる札。形は、押して進む行を 1 つだけ置いた、丸い面（`PANEL`。高さ 4rem 以上。iOS の「設定」の、1 行だけのまとまり）。左に灯り、中に 1 言（2 行まで）、右は `aside`（していることの札）か「進む」の印。押している間は、少し縮む。`lit` で、灯りが点き、字が濃くなる。そうでない時は、輪だけで、うすい字。`inset` は、面の中（`PageFoot`）に置く時: 自分の面と縁を持たず、うすく塗った丸い札（`frame-wash`）になる（面の中に、面を重ねない。縁が二重に見えない）。使っているのは `kiosk/NowPanel.tsx` の `NowPill`（縦に置いたタブレットのホームの上＝そのまま・部屋の面の下の帯＝`inset`） |
| `Plate` | `size`: `md`（既定）｜`lg`｜`hero`（ログインの画面の顔の絵 `RoomsTalking`）｜`xl`（通話で、相手の部屋）、`lamp`: `lit`｜`unlit`｜`unknown`、`className` | 部屋の表札（丸薬の形の、平らな札）。**折れない**（長い名前は、札の中で「…」）。`lamp` を渡すと、名前の左に灯り（`Lamp`）が付く。使っているのは `screens/MissedCalls.tsx`・`screens/room/SoundDialog.tsx`・`calls/call-parts.tsx`・`ui/RoomsTalking.tsx` |
| `Lamp` | `state`: `PlateLamp` | 表札の灯り。点く時に、跳ねて、光の輪が 1 度だけ広がる。`Plate` の中でだけ使っている |
| `RoomName` | `size`・`lamp`・`className`（`Plate` と同じ） | 選ぶ行・ダイアログ・通話の画面に出す、部屋の名前。板・角・影の無い、ふつうの太い字（面には、表札を置かない決まり。2026-12-13 に、`Plate` の上書きをやめて、別の部品にした）。灯りは付く。使っているのは `calls/`・`kiosk/MoreDialog.tsx`・`ui/RoomPreview.tsx` |

言葉そのものは `apps/web/src/status-words.ts` の `STATUS_WORDS`（呼べる・つながらない・分からない・ここ・この端末・端末なし・映せる・映せない・アプリが古い）。通話の様子は `calls/ongoing.ts` の `ACTIVITY_WORDS`。部品は、言葉を持たない。

### 入力（`Field.tsx`・`FieldGroup.tsx`・`CheckChips.tsx`・`PictureChoices.tsx`・`Board.tsx` の `BoardChoices`）

形は、iOS の「設定」のフォーム（利用者が頼んだ。2026-12-13）: 丸い面（まとまり）の中の行。

- **ひとりで置いた欄**: 名前は、面の外の左上に、小さめの字（`FORM_LABEL`）。その下に、欄の面（丸い面 1 つ。高さ 3.5rem。キオスクは 4rem）。助けの 1 言（`hint`）は、面の下。
- **入力の組（`FieldGroup` の面）の中の欄**: 自分の面を持たず、組の面の中の 1 行になる（面の中に、面を重ねない。`Card.tsx` の `InPanel` で見分ける）。行の間は、細い線（左は、字の始まりに揃え、右の端まで）。

どの欄も、`label`（必ず）・`hint`・`error`（誤り。面の縁が赤くなり、下に吹き出しが出て、1 度だけ左右に揺れる）を受ける。`id`・`aria-invalid`・`aria-describedby` は、部品が付ける。選んだ欄は、面の縁が、骨組みの色になる。

| 部品 | 追加の props | 形 |
| --- | --- | --- |
| `TextField` | `<input>` の属性、`digits`（番号を入れる欄。大きい数字・`inputMode="numeric"`） | 本物の `<input>`（枠は、面が持つ）。組の中では、小さな名前の下に、入力 |
| `CodeField` | `value`（必ず）・`length`（既定 6）・`<input>` の属性 | 1 桁ずつの、丸い札（半分の所で、すき間を広げる）。本物の入力は 1 つで、見えないまま札に重ねてある。**数字だけにする・桁数で切るのは、呼ぶ側の `onChange` がする**。使っているのは `client/manage/AddDeviceDialog.tsx`（登録の番号） |
| `SelectField` | `<select>` の属性、`children`（`<option>`） | 本物の `<select>`（端末に備わった選び方を、そのまま使う。e2e は `selectOption` で選ぶ）。組の中では、左に名前、右に、いま選んである物と「⌄」（iOS の、選ぶ行。入りきらなければ、名前の下の段） |
| `SwitchField` | `checked`・`onChange`（`error` は無い） | 入・切のスイッチ（`role="switch"`。名前は `label`）。1 行に、左に名前（と、その下に `hint`）、右に、Liquid Glass UI の `Switch`（`src/liquid-glass/controls/Switch.tsx`。ガラスのつまみ。指で引いても動く）。行のどこを押しても切り替わる。入っている時のみぞは、灯りの色（`useThemeColor("lamp")`。骨組みの色は、暗い時にクリームになり、白いつまみが見えにくい）。スイッチの大きさは px（ライブラリが canvas で描く。「文字サイズ」では大きくならない）。使っているのは `client/manage/DeviceDialog.tsx` |
| `FieldGroup` | `legend`（必ず。読み上げる）・`showLegend`・`hint`・`error`・`after`（面の下に添える物。その組についての知らせ `Notice` は、面の中に置かず、ここに渡す＝箱の中の箱にしない）・`tone`: `well`（既定）｜`lamp`｜`plain` | `<fieldset>`。`well` は、丸い面 1 つに、直の子を 1 行ずつ並べる（行の左右と上下の余白・行の間の線は、組が取る）。`lamp` は、気づいてほしい設定が入っている間（灯りの色の面）。`plain` は面にしない（中に、面を持つ物＝`ChoiceList` などを置く時）。`showLegend` で、名前を、面の外の左上に見せる。面の中に置いた組は、面にならない |
| `CheckChips` | `label`・`hint`・`choices`（`{ id, name }` の並び）・`value`（`Set`）・`onChange` | いくつでも選べる並び。✓ の付く行（`ChoiceRow` の `checkbox`）を、`ChoiceList`（`sm` から 2 列）に並べる。名前は、面の外の左上（組の中では、行の中の名前）。使っているのは `client/manage/HomeSettingsDialog.tsx`（ニュースのフィード） |
| `PictureChoices` | `label`（並びの名前。読み上げる）・`pictures`（`{ id, label, src }` の並び。`label` は「候補 1」）・`value`・`onChange`・`waiting`（待っている間の 1 言）・`cells`（待っている間の、空の升の数。既定 4） | 絵の候補の格子（2 列。升は 4:3。丸い升＝`rounded-inset` を、間を空けて並べる）。中は、本物のラジオボタン（矢印キーで動かせる）。絵は `<img>`。選んである升は、升の外の、骨組みの色の輪（`ring-frame`。絵の色に関わらず、面の地の上で見える）と、角の丸い ✓ の印（`bg-frame`）。`waiting` がある間は、候補の代わりに、空の升と、まん中に、その 1 言（`role="status"`）と `Spinner`。使っているのは `client/manage/RoomPictureStep.tsx`（部屋の絵の候補）。升 1 つは `ChoiceCell`（`name`・`label`・`description`＝読み上げだけの中身の言葉・`selected`・`onSelect`・`className`＝升の比）、待っている間の 1 言は `ChoiceWaiting`（`note`＝その下の小さな 1 行） |
| `BoardChoices`（`Board.tsx`） | `label`・`columns`・`rows`（盤のます目）・`choices`（`{ id, label, description, pieces }` の並び。`label` は「案 1」、`description` は物の名前と場所の言葉、`pieces` は `{ key, x, y, w, h, icon, name }`）・`value`・`onChange`・`waiting`・`waitingNote`（その下の小さな 1 行。「10 秒ほどかかります」） | 配置の案を、盤の小さな見本（`BoardPreview`。丸い板に、小さな印と名前。入らない名前は「…」。読み上げには出さない）にして並べる。升は盤と同じ 3:2。スマホは 1 列、`md` から 2 列、`lg` から 3 列（見本の中の名前が読める幅を保つ。作った側が決めた。2026-12-02）。升は、丸い升を、間を空けて並べる（案が列に足りない時も、空の升は置かない）。選んである升・ラジオボタンは `PictureChoices` と同じ（`ChoiceCell`）。`waiting` の間は、1 段ぶんの空の升（スマホ 1・`md` 2・`lg` 3）と、まん中に、その 1 言。使っているのは `client/manage/LayoutProposalStep.tsx`（ホームの配置の案） |

`Dialog` は、開いた時に、`data-autofocus` を付けた欄へ行く（`client/manage/RoomDialog.tsx`・`client/manage/AddDeviceDialog.tsx`）。


### ダイアログ（`Dialog.tsx`・`DialogFooter.tsx`）

形は、Liquid Glass UI のダイアログ（`src/liquid-glass/glass-dialog.tsx` の `GlassDialog`・`GlassDialogContent`・`GlassDialogTitle`）を、iOS に寄せて置く（利用者が頼んだ。2026-12-13）:

- **入力や一覧のある板**（`tone="band"`）: スマホ（`md` より狭い）では、下に寄せた、浮かぶ板（iOS 26 のシート。端から 0.5rem 離れた、角の丸いガラスの板）。広い画面（キオスクも）では、まん中の板。
- **短い確かめ**（`tone="danger"`。削除の確かめ）: どの幅でも、まん中の狭い板（24rem まで。iOS の alert）。押す所は、横に 2 つ（「やめる」が左、する方が右）。
- 板は、くもったガラス（地の色を混ぜる。明るい時はクリーム、暗い時はこげ茶）。中の面（白）が、板の上で見える。後ろの画面は、暗くなって待つ。
- 板の中の、透明なガラスのボタン（`Button` の `secondary`・`quiet`・`danger-quiet`）は、すっかり覆う（`on-pane.ts` の `OnPane` を、`Dialog` が渡し、`Button` が読む。縁の光と影は、ガラスのまま）。ライブラリは、板を、ほかのガラスに映さないので、板の中のガラスには、板の後ろのページが映る。うすい覆いのままだと、後ろのページの字が、ボタンの字に重なる。覆う色は、くぼみの色（`well`。`Dialog` が、板の中に `--glass-tint` で渡す。板の地＝クリームの上でも、中の白い面の上でも、ボタンの形が見える。iOS の、灰色の丸薬のボタンに当たる）。
- 板と幕は、置いた所ではなく、`body` の直下に出す（UI SDK の `container`）。いちばん上の層（top layer）に出るので、どこに置いても切れないが、置いた所の親（`inert`・見えない親）に巻き込まれないようにする。
- 中は 3 段: 見出し（動かない。右に、丸い「閉じる」。スマホと alert では、印だけ。読み上げの名前は、いつも「閉じる」）・中身（ここだけ送れる）・下に付いたままの段（`DialogFooter`）。板そのものは、送らない（ガラスは、板の縁の少し外まで描かれる）。下の余白は、ほとんどを、送れる中身の側が持つ（1.5rem。広い画面は 1.75rem。中身のいちばん下のガラスの影が、送れる所の下の端で、平らに切れないように。大きな升＝効果音の影が、いちばん長い）。
- 働き（いちばん上の層・後ろを押せなくする・フォーカスを閉じ込める・Esc・外側を押す）は、UI SDK の dialog。要素は `<div role="dialog">`（ブラウザの `<dialog>` ではない。名前は、見出し）。`tone="danger"` も `role="dialog"` のまま（ライブラリの `alert`＝`alertdialog` は、使わない。e2e が `dialog` で探す）。

| prop（`Dialog`） | 意味 |
| --- | --- |
| `title`・`onClose`（必ず） | 見出しと、閉じる時。**開け閉めは親が決める**（親が出している間だけ開く）。`onClose` は、閉じるボタン・Esc・外側（幕）を押した時に呼ばれる。親が `<Presence>` で包んでいれば、閉じる動きが終わってから消える |
| `tone` | `band`（既定）｜`danger`（削除を確かめる時だけ。短い確かめの板になる） |
| `size` | `md`（既定。幅 36rem まで。キオスクは 40rem まで）｜`wide`（64rem まで。並べて見る物）。広い画面での幅 |
| `away` | いったん引っ込める。中身と、入れかけの値は、そのまま持つ。`client/manage/QuakeSettingsDialog.tsx` が、地震情報の知らせを試しに出す間に使う |

- `DialogLead`（`picture`・`tone`・`action`）: いちばん上の、絵と一言。丸い面（`PANEL`）に、左の絵の窓と、右の言葉。スマホ（`sm` より狭い）では、縦に積む（絵の窓が上、言葉が下。言葉を、細い列に押し込めない）。`action` は、一言の右に置くボタン（同じ事を、別のやり方でする時。`sm` から右、スマホは、いちばん下の段）。使っているのは `client/manage/HomeLayoutDialog.tsx`（「配置の案を作る」。盤の下に段を足すと、1280×800 で「保存する」が送らないと見えなくなるので、頭に置いた。作った側が決めた。2026-12-02）。短い確かめの板の中では、面も絵も出さず、見出しの下の、うすい字の 1〜2 行になる（iOS の alert の言葉）。`tone` は、前の形の名残で、見た目は変えない。
- `DialogBar`（`lead`・`note`・`live`・`children`）: 中の道具の段。左に、いまの数かしていること（「いま 3 枚」「1 枚を選んでいます」）と、うすい添え書き、右にボタン。入りきらなければ、ボタンが下の段へ。`live` は、変わるたびに読み上げる。使っているのは `client/manage/HomePhotosDialog.tsx`。
- `DialogNote`（`icon`・`boxed`・`status`・`children`）: 小さな、うすい字の添え書き。`status` は、いま起きた事を読み上げる所（空でも高さを取る。ホームの配置の盤の下）。`boxed` は、まだ何も無い所の、丸い点線の枠（写真が無い時）。
- `DialogRow`: ボタンや札を、横に並べる（入りきらなければ、次の段へ）。
- `DialogActions`: 下のボタンの列。**主なボタンを先に、「やめる」を後に書く**。入力や一覧のある板では、スマホは縦に積み（主なボタンが上）、`sm` から横（`flex-row-reverse`。主なボタンが右）。短い確かめの板では、どの幅でも、横に 2 つ、同じ幅（「やめる」が左。言葉が半分に入らない時だけ、縦に積む）。
- `DialogFooter`: 中身を送っても、下に付いたままの段。`Dialog` の中身（か、その中の `<form>`）のどこに置いても、板の下の段（送れる中身の外）に出る（portal）。`<form>` の中に置いた時は、段の中の送信のボタン（`type="submit"`）を、その form に `form` 属性でつなぐ（Enter でも、押しても、送れる）。置くのは、主役のボタンと「やめる」まで。使っているのは `calls/StartCallDialog.tsx`。

### 画面の枠・行き先（`Shell.tsx`・`Rail.tsx`・`TopBar.tsx`・`NavItem.tsx`・`WebPage.tsx`）

props と形は、上の「中身」の下の箇条（`NavItem`・`NavButton`・`TopBar`・`Rail`・`AppShell`・`WebShell`・`WebFrame`）にある。

| 側 | 枠 | 行き先 | 送り方 |
| --- | --- | --- | --- |
| キオスク（`kiosk/KioskApp.tsx`） | `AppShell` | 左の `Rail`（`kiosk/KioskNav.tsx` が組む） | `<main>` だけ |
| クライアント（`client/ClientApp.tsx`） | `WebShell` | `TopBar`（`client/ClientNav.tsx` が組む。スマホでは下のタブバー、広い画面では上の帯） | ページの全体 |
| 行き先の無い画面（ログイン・登録の番号・入口） | `WebFrame` | 無い（上の帯に「comu」だけ） | ページの全体 |

- 行き先の 1 つは、どちらの側も `NavButton`（2026-12-02 に、上の帯とレールで同じ部品にした）。選んである物に `aria-current="page"` を付ける。行き先の中身は [キオスク](kiosk.md)・[クライアント](client.md)・[両方が使う面](screens.md)。

### 絵

- **`icons.tsx`** — どれも `className` だけを受ける。既定は `size-6 shrink-0`。**`className` を渡すと既定が消える**ので、大きさも一緒に書く（`className="size-7 shrink-0"`）。線の太さ 2.2・丸い端。`aria-hidden`（読み上げない）。
  - 行き先・物: `HomeIcon`・`RoomsIcon`・`PeopleIcon`・`GearIcon`（管理）・`MoreIcon`（その他）・`TabletIcon`（`screen`: `lit`｜`off`｜`unknown`）・`BoardIcon`（配置）・`NewsIcon`・`WeatherIcon`・`ImageIcon`・`ClockIcon`・`PinIcon`（ここ）
  - 通話・音・カメラ: `PhoneIcon`・`PhoneDownIcon`・`MicIcon`（`off`）・`CameraIcon`（`off`）・`MegaphoneIcon`（放送）・`SpeakerIcon`・`SpeakerOffIcon`・`PlayIcon`・`StopIcon`・`PulseIcon`（いまの様子）・`PanTiltIcon`（首振り）・`RecenterIcon`（元の向き）
  - 照明・スイッチ: `LightIcon`（電球。照明の「点ける」「消す」）・`PowerIcon`（電源の印。スイッチの「入れる」「切る」）
  - 操作: `PencilIcon`（変更）・`PlusIcon`・`TrashIcon`・`CloseIcon`・`CheckIcon`・`RetryIcon`・`LogoutIcon`・`GripIcon`（つかんで動かす）・`ResizeIcon`（大きさを変える角）・`ExpandIcon`（広げる）・`ShrinkIcon`（元の大きさに戻す）
  - 向き: `ChevronRightIcon`・`ChevronLeftIcon`・`ChevronUpIcon`・`ChevronDownIcon`
  - 知らせ: `AlertIcon`・`InfoIcon`（丸つき）・`BangIcon`・`InfoMarkIcon`（「！」「i」だけ。丸い地の上に置く時）
- **`Picture`**（`kind`・`lit`（既定 `true`）・`className`）— 80×64 の線画。`kind` は `devices`・`tablet`・`tablet-code`・`tablet-done`・`tablet-expired`・`tablet-add`・`camera`・`light`（吊るした照明）・`switch`（壁のスイッチ）・`home-devices`・`phone-code`・`person`・`room-add`・`server`・`bell`・`board`・`sky`・`photo`・`quake`・`bin`。`lit` で、絵の中の灯りの所（画面・印）が、はちみつ色に点く（`light` は、`lit` の時だけ、光の線も描く）。
- **`RoomPicture`**（`name`・`lit`（既定 `false`）・`className`）— 部屋の名前から、絵を選ぶ（下の「動き」）。
- **`RoomPhoto`**（`src`・`lit`・`className`）— 入れ物をいっぱいに埋める（`absolute inset-0`・`object-cover`）。**入れ物の側に `relative` と `overflow-hidden` が要る**。`lit` でない時は薄くなる。**`RoomThumb`**（`src`）は、その入れ物まで付けた、小さな、角の丸い窓（3rem。うすい輪）。クライアントの一覧の行（`LineRow` の `aside`）と、管理の部屋の見出しの右（`PageSection` の `picture`）に置く。
- **`WeatherPicture`**（`sky`・`night`・`className`）— `sky` は `clear`・`partly`・`cloudy`・`fog`・`drizzle`・`rain`・`snow`・`thunder`。正方形。
- どの絵も、自分で描いた線画（外の画像は使わない）で、`aria-hidden`。大きさは、置く側が `className` で決める。線は、置いた所の字の色（`text-ink`）。

### 動き（`motion.tsx`）

| 部品 | すること |
| --- | --- |
| `MotionRoot` | アプリの根に 1 つ（`App.tsx`）。`MotionConfig reducedMotion="user"`。既定の動きは `SPRING.snap` |
| `Stagger`（`as`: `div`｜`ul`）＋`Item`（`as`: `div`｜`li`） | 並んだ物。最初は順に（0.055 秒ずつ遅れて）ばねで出る。あとから増えた物は跳ねて出て、消えた物は縮んで消え、残りは空いた所へ滑る。`Item` には `key` を付けて、`Stagger` の直下に並べる |
| `Swap`（`id`） | 同じ場所の言葉を入れ替える。`id` が変わった時だけ、`animate-swap` で出る |
| `Presence` | 出たり消えたりする物の入れ物（`AnimatePresence initial={false}`）。`{条件 && <Dialog>…</Dialog>}` を包むと、閉じる動きが付く |
| `PopIn` | 跳ねて出て、すっと消える面（`screens/MissedCalls.tsx`・`alerts/AlertProvider.tsx`） |
| `Glide`（`still`） | 置いた場所（`style` の left・top）が変わると、そこへ滑る。`still` の間は滑らせない（指でつかんでいる物）。`client/manage/HomeLayoutDialog.tsx` |
| `Roll`（`value`） | 数字が 1 字ずつ、めくれて変わる。`tabular-nums` の書体で使う。読み上げには出さない |
| `SPRING` | `snap`（場所が移る）・`bounce`（跳ねて出る）・`soft`（ゆっくり落ち着く） |
| `LEAVE` | 消える時（0.14 秒・跳ねない） |

### 設定と道具

- `TextSizeSwitch`・`ThemeSwitch`・`PaletteSwitch`: どれも `role="radiogroup"`。名前は「文字サイズ」「画面の色」「色合い」、選ぶ物は「標準・大」「自動・明・暗」と、色合いの画面の名前（「茶」「紺」…「宵の藍」…「茜」。e2e は、この名前で探す）。文字サイズと画面の色は `Segmented`（左に名前、右に `GlassTabs`。中の 1 つずつは `role="radio"` のボタン）。色合いは、名前を面の外の左上に置き、丸い面（`PANEL`）の中に、24 の丸い升（`ChoiceCell`。見本の絵＝`PaletteArt` と、名前）を並べる（置かれた幅で 3・4・6・8 列）。選んである升は、濃い縁・角の丸い ✓ の印・骨組みの色で塗った名前の段（色だけで伝えない）。
- `ScreenSettings`: 「この画面」の設定のまとまり（iOS の「画面表示と明るさ」の形）。丸い面 1 つ（`FieldGroup`）に、「文字サイズ」と「画面の色」の行。その下に、もう 1 つの丸い面に「ガラスの見た目」（`GlassSwitch`。あり・なし）の行と、添え書き（「「なし」にすると、動きが軽くなります。変えると、画面を読み込み直します。」）。その下に、色合いの見本の段（`PaletteSwitch`）。キオスクの「その他」（`kiosk/MoreDialog.tsx`）と、クライアントの「設定」（`client/Settings.tsx`）が置く。
- `applyStoredTextSize()`・`applyStoredTheme()`・`applyStoredGlass()`: `main.tsx` が、最初の描画の前に 1 度ずつ呼ぶ。
- `useRoomy()`: `(min-width: 64rem) and (min-height: 36rem)`。ホームの配置を、送らずに 1 画面に収められる広さか。`kiosk/KioskApp.tsx` が、`AppShell` の `fit` を決めるのに使う（キオスクのホームだけ）。`useWide()`（`(min-width: 64rem)`）は、いまは使っていない。
- `useTapSound(enabled)`: `document` の `click` を 1 か所で聞き（capture）、押せる物（`button`・`a[href]`・`select`・`summary`・チェック・ラジオ・ファイルの入力・`[role="button"]`・`[data-pressable]`）を押した時に、`playUiSound("tap")` を鳴らす。`role="tab"` は `"tab"` の音。押せなくしてある物（`:disabled`・`aria-disabled="true"`）は鳴らさない。呼んでいるのは `kiosk/KioskApp.tsx` だけ（端末の設定 `tapSound` が入で、通話の途中でない間だけ）。クライアント（スマホ・パソコン）では、鳴らさない（利用者が決めた。2026-12-01）。
- `AppBuild`: タブレットのアプリの版（`appBuild`）と「つなぐ先を変える」（`canOpenAppSettings` の時）。ブラウザでは、何も出さない。`kiosk/MoreDialog.tsx`・`kiosk/Pair.tsx`・`client/Settings.tsx`。

### `index.css` の値

Tailwind の既定の色・字の大きさ・影は、`--color-*: initial` などで**消してある**。ここに無い名前（`bg-emerald-500`・`shadow-md`）は、class にならない。角丸の段（`rounded-sm`〜`rounded-4xl`）だけは、Tailwind の既定のまま残してある（Liquid Glass の部品が、その段で書いてあるので。comu の部品は、下の役目の名前を使う）。

Liquid Glass の部品（`src/liquid-glass/`）が、自分の class で使う物だけ、Tailwind の既定の値を入れ直してある: 色 `white`・`black`・`neutral-200`〜`neutral-900`・`red-400`・`red-600`・`blue-500`・`blue-600`・`sky-500`、字 `text-xs`（0.8125rem）、影 `shadow-sm`。ガラスが描かれる前の見た目と、字の色のためだけにある。**comu の画面と `ui/` の部品では、使わない**（色は役目の色、小さい字は `text-sm` まで）。

**色**（役目つき。右の 2 列は、明るい時・暗い時の値）

| 名前（`--color-…`） | 役目 | 明 | 暗 |
| --- | --- | --- | --- |
| `ground`・`ground-deep` | 画面の地（クリーム）と、地の上の一段へこんだ所 | `#fff8ec`・`#f4e6d2` | `#1e1914`・`#15110d` |
| `surface` | 地の上に載る面（一覧のまとまり・升・入力欄。`PANEL`） | `#ffffff` | `#2b231b` |
| `well` | 面の中の、一段へこんだ所（絵の窓・行） | `#f4e6d2` | `#15110d` |
| `ink`・`ink-soft` | 字（ココア）と、うすい字 | `#2b2119`・`#6e5646` | `#f6ebda`・`#cdbba4` |
| `line`・`line-strong` | 区切りの線・面のうすい輪・入力欄の枠 | `#eadbc6`・`#a08670` | `#4d4134`・`#8a7660` |
| `frame`・`frame-deep`・`on-frame`・`frame-ink`・`frame-wash` | **骨組み**: 選んである物・次へ進む・入力の枠。`frame` は塗り（行き先の選んだ行・選んだ切り替え・`frame` のボタン）、`on-frame` はその上の字、`frame-ink` は面の上の字（`TextAction`）、`frame-wash` は指した行・選んだ行のうすい地 | `#3d2b1f` ほか（ココア） | `#f6ebda` ほか（クリーム） |
| `band`・`on-band` | 通話の画面の、暗い帯と、その上の字 | `#3d2b1f`・`#fff8ec` | `#15110d`・`#f6ebda` |
| `plate`・`on-plate` | **表札**（部屋の名前） | `#3d2b1f`・`#fff8ec` | `#f6ebda`・`#2a1c0e` |
| `key`・`key-low`・`key-edge`・`key-ledge` | 前の形の、白いボタンの面・縁・台。いまは使っていない | `#ffffff` ほか | `#3a3026` ほか |
| `sun`・`sun-light`・`sun-deep`・`on-sun`・`sun-wash` | **黄（はちみつ）**: その面でいちばんしてほしい事。1 つの面に 1 つ | `#f5b83d` ほか | 同じ（`sun-wash` だけ `#45311b`） |
| `lamp`・`on-lamp`・`lamp-wash` | **灯りの橙**: つながっている・点いている・いま起きている | `#ff9416` ほか | 同じ（`lamp-wash` だけ `#43301a`） |
| `danger`・`danger-deep`・`on-danger`・`danger-wash` | **赤**: 削除・失敗の知らせ | `#c2362f` ほか | `#ff8f7a` ほか |
| `answer`・`answer-deep`・`on-answer` | **緑**: 通話に出る・入るだけ | `#1e7f45` ほか | `#3dba6e` ほか |
| `hangup`・`hangup-deep`・`on-hangup` | **赤**: 通話を切る・出ないだけ | `#d33f3a` ほか | 同じ |
| `focus` | キーボードで動かした時の枠 | `#1e1914` | `#f5b83d` |
| `night`・`on-night` | 暗くしている間の、真っ黒な画面と時計の字。明暗で変わらない | `#000000`・`#a8957e` | 同じ |
| `scrim` | 絵の中の、選んだ範囲の外に掛ける幕（`.region-box`）。ダイアログの後ろの幕は、ライブラリが掛ける | `rgb(43 33 25 / 0.55)` | `rgb(0 0 0 / 0.7)` |
| `ledge-shade`・`ledge-haze`・`raised-shade` | 前の形の、影の色。いまは使っていない | — | — |

`on-〇〇` は、「〇〇 の地の上の字」。色だけで伝えず、言葉か形も添える。`frame-deep`・`key`…`key-ledge`・`sun-light`・`danger-deep`・`answer-deep`・`hangup-deep` と、影の色は、前の形（厚みのあるボタン）の物で、いまの部品は使っていない（「まだの事」）。

**字**

- 書体: `--font-sans` と `--font-display` は、同じ並び: `-apple-system`・`BlinkMacSystemFont`・`"Hiragino Sans"`・`"M PLUS 1p"`・`"Noto Sans JP"`…（iOS に寄せた。利用者が頼んだ。2026-12-13）。Apple の端末（iPhone・iPad・Mac）では、端末の字（San Francisco とヒラギノ）。ほかの端末（壁の Android のタブレット・Windows）では、頭の 3 つが無いので飛ばされ、一緒に配る「M PLUS 1p」（角のあるゴシック）になる。字のファイルは、`main.tsx` が `@fontsource/m-plus-1p` の 400・500・700 を読み込む（外からは読まない）。丸ゴシック「M PLUS Rounded 1c」は、2026-12-02 にやめた。
- 太さ: 本文は 400（`glass.css` の `body`）。`font-bold` は 500、`font-semibold` と `font-extrabold` は 700（`@theme` の `--font-weight-*`。読み込んである字が 400・500・700 なので。見出しもボタンも、太くしすぎない）。`h1`〜`h3` は、字の間を少し詰める（`letter-spacing: -0.01em`。`glass.css`）。
- 大きさ（およそ 1.25 倍ずつ。行間つき）: `text-sm` 0.9375rem／`text-base` 1.0625rem／`text-lg` 1.25rem／`text-xl` 1.5rem／`text-2xl` 1.875rem／`text-3xl` 2.5rem／`text-4xl` 3.5rem／`text-5xl` 5rem／`text-6xl` 7.5rem（ホームの大きな時計）。クライアントの広い画面では、`text-lg`〜`text-4xl` が 1 段小さい（下の「見た目」）。**`text-sm` より小さくしない**（`text-xs` は、Liquid Glass の部品の中だけの物）。
- `body`: `line-break: strict`・`word-break: auto-phrase`（日本語を、文節の切れ目で折る。対応している環境だけ）・`overflow-wrap: anywhere`。`h1`〜`h3` は `text-wrap: balance`、`p` は `text-wrap: pretty`。

**角丸**（役目の名前で書く。`rounded-lg` などの段は、comu の部品では使わない）

| class | 値 | 役目 |
| --- | --- | --- |
| `rounded-card` | 1.75rem | 面（一覧のまとまり・升・知らせ・`PANEL`）。ライブラリのカード（28px）と同じ丸み |
| `rounded-inset` | 1.125rem | 面の中の小さな物（絵の窓・入力欄・選ぶ升・レールの選んだ行） |
| `rounded-pane` | 2.375rem | ダイアログの板。ライブラリの板（38px）と同じ丸み |
| `rounded-full` | 999px | 丸薬と丸（ボタン・表札・札・灯り・丸い印）。前の形では四角になったので、丸い物を `rounded-[50%]` と書いていたが、2026-12-13 に、`rounded-full` に戻した |

**間隔**（`--spacing-…`。`min-h-touch`・`size-touch`・`h-bar`・`w-rail` のように使う）

| 名前 | 値 | 使い所 |
| --- | --- | --- |
| `touch` | 3rem | 指で押す物の、いちばん小さい高さ（48px） |
| `touch-lg` | 4rem | 広い画面の押す所（キオスクの押す所。クライアントのパソコンでは 3rem に塗り替える） |
| `touch-xl` | 5.5rem | 壁のタブレットで、離れた所から押す物（出る・切る・その面の主役・様子の行のあるレールの行。クライアントのパソコンでは 3.5rem に塗り替える） |
| `bar` | 4.5rem | 帯の高さ（通話の画面の頭・`WebFrame` の上の帯）。クライアントでは、`glass.css` が 3.5rem に塗り替える（広い画面の、上に浮かぶ行き先の帯も、この高さ） |
| `rail` | 15.5rem | キオスクのレールの幅 |

**影**: comu の部品は、影を付けない（面は平ら。浮いている物の影と、縁の光は、ガラス＝ライブラリが描く）。前の形の影（`--shadow-card`・`--shadow-ledge`・`--shadow-ledge-sun`・`--shadow-raised`・`--shadow-knob`）は、2026-12-13 に消した。影の色の変数（`--color-ledge-shade`・`--color-ledge-haze`・`--color-raised-shade`）は、色合いの道具が塗り替えているので残っているが、どの部品も使っていない（「まだの事」）。`--shadow-sm` は、Liquid Glass の部品の、ガラスが描かれる前の見た目のためだけ。

**動き（`animate-*`）**

| class | 動き | くり返す | 使っている所 |
| --- | --- | --- | --- |
| `animate-fade` | 現れる（180ms） | — | あちこち（行き先を替えた時の面＝`AppShell`・`WebShell`、`Notice`、写真、カメラの映像、通話の画面） |
| `animate-pop` | 少し小さい所から、現れる（弾まない） | — | `ChoiceRow`（選んだ印）・`realtime/ConnectionNotice.tsx`・`sound-panel/SoundPanel.tsx`・`calls/` |
| `animate-swap`・`animate-roll` | 言葉・数字が入れ替わる | — | `motion.tsx` の `Swap`・`Roll`、`Field.tsx`（`CodeField` の札の数字） |
| `animate-wiggle` | 左右に 1 度だけ揺れる（入力の誤り・気づいてほしい印） | — | `FieldError`・`Callout`・`screens/MissedCalls.tsx` |
| `animate-confetti` | 紙ふぶきの 1 枚（`--dx`・`--dy`・`--turn` を渡す） | — | `sound-panel/SoundPanel.tsx` |
| `animate-countdown` | 残りの時間の線が、左へ縮む（長さは `animation-duration`） | — | `DrainLine`（`ms` の時） |
| `animate-develop` | 写真が、ゆっくり現れる（フェード 1.4 秒） | — | `kiosk/home/PhotoWidget.tsx` |
| `animate-voice` | 声（明滅） | ○ | `ui/RoomsTalking.tsx`・`DigitBoxes`（空の升）・`screens/Lists.tsx`・`alerts/AlertProvider.tsx` |
| `animate-blink` | ゆっくり点滅（時計の「:」・入力の棒・残りが 1 分を切った時の時計の印） | ○ | `HomeClock`（`Hero.tsx`）・`CodeField`・`kiosk/Pair.tsx` |
| `animate-bob` | ゆっくり浮き沈み（絵の中の、生きている物） | ○ | `cameras/CameraView.tsx` |
| `animate-wait` | 3 つの点が順に跳ねる | ○ | `WaitingDots` |
| `animate-spin` | 回る（Tailwind の既定の物。`--animate-*` は消していない） | ○ | `Spinner` |
| `animate-breathe` | 止めてある（値は `none`）。前は、灯りの光の輪が、息をした | — | class は `StatusLamp` の `breathe` に残る（付けても、動かない） |

- 弾む動きは、comu の部品には無い。`--ease-spring` は、名前だけ残して、行きすぎない曲線（`--ease-settle` と同じ `cubic-bezier(0.2, 0.8, 0.2, 1)`）にしてある。弾むのは、ガラスの部品だけ（押した時のふくらみ・選んだ所へ移るレンズ・ダイアログの出方。Liquid Glass が自分で持つ。その外で、もう 1 つ弾む物を足すと、画面が落ち着かない）。
- `animate-hop`（跳ねる）・`animate-shine`（つや）・`animate-rise`（下から出る）・`animate-nudge`（押した向きへ寄る）は、使う所が無くなり、2026-12-13 に、値と `@keyframes` ごと消した。

**部品の class と、印で効かせる class**

- `.palette-art`（`@layer components`）: 色合いの絵（下の「色合い」）。
- `dark:`（`@custom-variant`）: `data-theme="dark"` の付いた要素と、その中で効く（Tailwind の既定＝端末の設定、ではない。端末の設定は、`Theme.tsx` が `html[data-theme]` に直す）。Liquid Glass の部品が使う。comu の部品が使うのは、`PANEL` の輪と `Segmented` のみぞだけ（色は、変数が入れ替わるので、ふつうは要らない）。要素に `data-theme="dark"` を付けると、その中のガラスだけ、暗い時の形になる（映像の上の `IconButton`・通話の画面）。**役目の色の変数（`--color-…`）は、`html` の印でしか入れ替わらない**ので、中の comu の色は変わらない。
- `kiosk:`・`client:`（`@custom-variant`）: 側の印（`html[data-side]`）で効かせる class。大きさを側で変える時だけ（下の「見た目」）。
- `large-text:`（`@custom-variant`）: 文字サイズ「大」の時だけ効く。
- `page-gutter`（`@utility`）: 画面の左右の余白（`clamp(1rem, 2.4vw, 2rem)`。ノッチより内側）。通話の画面（`calls/`）が使う。
- 前の形の class（`.chunky`＝厚みのある押す所と、色の `.tone-*`・`.shine`・`.pressable`・`.dialog-panel` と、その動き）と、前の形の上に重ねる `web:` は、どの部品も使わなくなり、2026-12-13 に消した。

## 動き

### 画面の色（明・暗・自動）

```mermaid
flowchart TD
  A["index.html の頭の script<br/>localStorage の comu.theme を読む"] --> B["html に data-theme=light か dark を付ける<br/>（最初に描く前）"]
  B --> C["main.tsx: applyStoredTheme()<br/>同じ事をもう 1 度。theme-color も合わせる。<br/>端末の明暗が変わるのを聞き始める"]
  C --> D["React が描く"]
  D --> E["「その他」の ThemeSwitch で選ぶ"]
  E --> F["localStorage に入れて、data-theme を付け直す"]
  F --> G["index.css の :root[data-theme=dark] が<br/>色の変数を入れ替える"]
```

1. 選んだ物は `localStorage` の `comu.theme`（`light`｜`dark`。「自動」の時は `auto` が入るか、何も無い）。読めないブラウザでは、覚えないだけ（「自動」になる）。
2. **`html[data-theme]` に入るのは、いつも `light` か `dark`**。「自動」は、JavaScript が端末の設定（`prefers-color-scheme`）を見て、どちらかに決める。CSS には `@media (prefers-color-scheme: dark)` の色の決まりは無い。
3. `index.html` の頭の小さな script が、最初に描く前に当てる（明るい地が、一瞬見えないように）。鍵の名前と決め方は、`Theme.tsx` と同じにしておく（2 か所にある）。
4. `applyStoredTheme()` は、`<meta name="theme-color">`（スマホのブラウザの帯の色）も、いまの地の色（`--color-ground` の値）に合わせ、`media` を外す。「自動」の間は、端末の設定が変わるたびに当て直す。
5. `ThemeSwitch`・`PaletteSwitch` は、`storage` のイベントも聞く（同じブラウザの別のタブで選び直した時に、合わせる）。
6. 色は、`:root[data-theme="dark"]` が、`@theme` の変数（`--color-…`）を上書きして入れ替わる。形（角丸・大きさ）は、明るい時と同じ。ガラスの部品は、ライブラリが、同じ印（`dark:`）で、暗い時のガラスに替える。`Dialog` の板と `SwitchField` に渡す色は、`useThemeColor` が、印の変わるのを見て、渡し直す。

切り替えを置いてあるのは、キオスクの「その他」（`kiosk/MoreDialog.tsx`）と、クライアントの「設定」（`client/Settings.tsx`）。ログインの画面・登録の画面・入口の画面（どれも `WebFrame` の下の帯）には、文字サイズだけがある。

### 色合い（24）

2026-12-01 に、利用者が「配色のテーマを、何パターンか選べるようにしたい」と言い、茶・紺・紫・灰を足した。2026-12-02 に、利用者が、ざらっとした質感のグラデーションの見本（20 枚）を見せて「全部採用して」と言い、使い方を選んだ（「色合いに 20 種を足す」。茶・紺・紫・灰も残す。骨組みと地の色を、その絵の色から取る。地は平らなまま。ざらっとした絵は、見本と飾りの所にだけ。役目の色は替えない）。明・暗とは別に選ぶ（どの色合いにも、明と暗がある）。

1. **一覧は `ui/palette-list.ts`**（`PALETTE_LIST`。名前・画面の名前・色・質感）。選ぶ所（`Theme.tsx`）と、色を作る道具の両方が読む。形は 3 つ: 茶（`cocoa`。初めの物で、`index.css` の色そのもの）・1 色（紺 `navy`・紫 `plum`・灰 `gray`。骨組みも地も同じ色相）・グラデーション（20 種。宵の藍 `indigo-hour`〜茜 `red-horizon`。見本の絵の 5 色＝0%・25%・50%・75%・100% を持ち、骨組みの色は `frame` 番目、地の色は `ground` 番目の色から、色相と彩度を取る）。名前は、グラデーションは元の見本の名前、画面の名前は日本語。色は、見本の絵から読んだ値だけを使う（元の絵は、リポジトリにも画面にも置かない。質感は CSS で描く）。
2. 選んだ物は `localStorage` の `comu.palette`（名前）。ブラウザ（タブレットのアプリでは端末）ごとに覚える。サーバーには置かない。茶の時は `html` に何も付けず、ほかの時は `html[data-palette]` に名前が入る（`index.html` の頭の script が、最初に描く前に当て、`applyStoredTheme()` がもう 1 度当てる。頭の script の一覧は、`palette-list.ts` と同じにする。`palettes.test.ts` が確かめる）。
3. 色は `apps/web/src/palettes.css`（`index.css` が読み込む）。`:root[data-palette="<名前>"]:not([data-theme="dark"])` と `[data-theme="dark"]` が、茶の色の変数を上書きする。
4. **`palettes.css` は、手で書かない。**`apps/web/scripts/palettes.ts` が、茶の色（`index.css` の `@theme` と、暗い時の塗り替え）と、一覧から作る（`bun run --filter '@comu/web' palettes`）。茶の色の 1 つずつを OKLCH に直し、**明るさはそのまま**、色相と彩度だけを替える（字と地の明るさの差＝読みやすさは、茶と同じに保たれる）。色みの無い所（白・黒・灰）には、色みを足さない。sRGB に入らない時は、彩度を下げる。
   - 色は 2 つの家族に分ける（`familyOf`）。**地の家族**（`ground`・`ground-deep`・`surface`・`well`・`line`・`frame-wash`・`key`・`key-low`・`on-frame`・`on-band`・`on-plate`・`ledge-shade`）は、地の側の色から。ほか（骨組み・帯・札・字・強い線・押す所の縁・幕・影・明るい時のフォーカスの輪）は、**骨組みの家族**で、骨組みの側の色から。彩度は、骨組みが茶の 2 倍まで、地が 1 倍まで（地は、ほのかに）。
   - **赤から離す**: どの色も、赤（`danger`。削除・切る）との OKLab の距離を、茶の時の 0.85 倍より縮めない（近ければ、彩度を下げる）。赤い色合い（茜・鳥居・残り火）の骨組みは、暗いえんじ色になる（暗い時の、押す所の縁は、くすんだ薔薇色）。
5. **役目の色は、替えない**: 黄（`sun`）・灯りの橙（`lamp`）・赤（`danger`・`hangup`）・緑（`answer`）と、その薄い地、夜の画面（`night`）。暗い時の、押す所の輪（`focus`）も、黄のまま。
6. **ざらっとした絵**（`PaletteArt`）: その色合いのグラデーション（`--palette-<名前>-gradient`。茶・紺・紫・灰は、その色合いの色から作った物）に、質感（`--palette-<名前>-texture`・`-texture-size`）を重ねる（`index.css` の `.palette-art` と、`::after` の `overlay`）。質感は、元の 20 の質感を 8 つの型にまとめた `index.css` の `--texture-*`（`grain` 粒・`hatch` 斜めの線・`lines` 細い横線・`flutes` 縦の溝・`dots` 白い点・`halftone` 網点・`pixels` 格子の点・`waves` 波の線。どれも CSS と SVG の data URI だけ）。`palette` を言えば、その色合いの見本（選ぶ所の升）、言わなければ、いまの色合い（`--palette-gradient`。選び直すと、すぐ替わる）。動かさない。**字の後ろ・画面の地には敷かない**: 置くのは、色合いの見本と、キオスクのホームの、写真がまだ無い時の写真の面（`ArtCell`。絵を升いっぱいに敷き、見出しと 1 行は、上のガラスの札＝`GlassCard` に置く）だけ。
7. `<meta name="theme-color">` は、いまの地の色（`--color-ground` の値）を読んで合わせる。

### 見た目（Liquid Glass の形。`src/glass.css` と `src/liquid-glass/`）

どちらの側も、Liquid Glass UI（https://liquidglass.onemorethink.dev/。MIT）で作り、iOS・iPadOS の形に寄せる（利用者が頼んだ。2026-12-13。「次のライブラリへ移行します」「ボタン類だけでなく、もともとあるデザインを iOS などのデザインに寄せてほしい」）。**部品は、両方の側で同じ物。側で違うのは、大きさだけ**（並べ方と項目の数は、画面の側が決める）。前の「ふつうの Web」の形（平ら・四角・細い線の格子。クライアントは 2026-12-01、キオスクは 2026-12-02 から。`src/web.css` と、部品の中の `web:` の class）は、2026-12-13 に、Liquid Glass へ移して、やめた。

1. **何がガラスで、何がガラスでないか**

| 物 | 形 | 部品 |
| --- | --- | --- |
| 押す物 | ガラス（丸薬・丸） | `Button`・`IconButton`・`Segmented`（選んだ方へ移るレンズ）・`SwitchField`（つまみ） |
| 浮いている物 | ガラス | クライアントの行き先（`TopBar`）・ダイアログの板（`Dialog`）・終わった知らせ（`Toast`）・色合いの絵の上の札（`ArtCell`） |
| 選び直した時に移る印 | ガラスのレンズ（動いている間だけ見える） | `TopBar`・`Rail` の `GlassLens` |
| 地 | `html` の、ゆるいグラデーション（地の色 `ground` から、一段へこんだ色 `ground-deep` へ。画面と一緒には送らない） | `src/glass.css` |
| 面（一覧のまとまり・升・入力の組・知らせ・キオスクのレール） | **ガラスにしない。** 角の丸い、平らな面（`surface`。うすい輪。影は無い） | `Card.tsx` の `PANEL` と、それを使う `LineList`・`PageCell`・`PageCard`・`PageStage`・`PageFoot`・`FieldGroup`・`ChoiceList`・`EmptyState`・`Rail` |

   - 面をガラスにしない訳: 面は、字を読む所なので、不透明にする。透明なガラスは、後ろに曲げて映す物が要るので、地をグラデーションにしてある。字は、地の上に直には長く置かず、面の上に置く。
   - 形の決まり（iOS の「設定」）: 見出しは、大きな字（`PageHead`）。段の見出しは、面の外（`PageSection`）。一覧（`LineList`）は、丸い面 1 つに、字の頭から始まる区切り線。ダイアログは、スマホでは下に寄せた板（シート）、削除の確かめ（`tone="danger"`）は、まん中の小さな板（alert）。
   - **ガラスの上に、ガラスを重ねない。** ガラスのボタンを中に置く帯（`PageFoot`）や面は、平らにする。
   - 色は、iOS の青にせず、comu の色（色の役目・色合い・明暗）のまま（作った側が決めた）。主役のボタンは、黄（`sun`）の塗り。

2. **印**: `html[data-side]` に、`kiosk` か `client` が、いつも付いている。`index.html` の頭の script が、最初の描画の前に、道を見て付ける（`/kiosk` から始まる道は `kiosk`、ほかは `client`。`/` は、送り主が分かってから、どちらかへ送る）。`kiosk/KioskSide.tsx`・`client/ClientSide.tsx` が、`src/side.ts` の `useSideMark` で付け直す。印が決めるのは、大きさだけ（形は、印が無くても同じ）。

3. **`src/glass.css`**（`index.css` が読み込む。レイヤーに入れず、Tailwind の utilities より後に効かせる）:

| 所 | 値 | 効く所 |
| --- | --- | --- |
| `html` | `linear-gradient(155deg, ground, ground-deep)` を `fixed` で | 画面の地。色合いと明暗で、色が替わる |
| `body` | 地は透明・字の太さ 400 | 地のグラデーションが、そのまま見える。本文の太さ |
| `h1`〜`h3` | `letter-spacing: -0.01em` | 見出し |
| `:root[data-side="client"]` の `--spacing-bar` | 3.5rem | クライアントの帯の高さ（`@theme` の値は 4.5rem） |
| `:root[data-side="client"]` の `--spacing-touch-lg`・`--spacing-touch-xl`・`--text-lg`〜`--text-4xl`（幅 48rem＝`md` から） | 3rem・3.5rem・1 段小さい字（1.125・1.25・1.5・2・2.75rem） | パソコンでは、押す所を 48px、字を 1 段小さく（手元で見るので、壁のタブレットほど大きくしない）。キオスクは、`@theme` の値のまま＝壁のタブレットの大きさ |

4. **写したライブラリ（`src/liquid-glass/`）**: Liquid Glass UI は、npm では配っていない（ファイルを写して使う形）。`apps/web/scripts/liquid-glass.ts` が、決めたコミット（`COMMIT`。写した先の `VERSION` にも入る）の `src/components/liquid-glass/` を、丸ごと `apps/web/src/liquid-glass/` へ写し、`LICENSE` も置く。

   - 写し直すのは `bun run --filter '@comu/web' liquid-glass`（版を上げる時は、後ろにコミットを付け、道具の中の `COMMIT` も直す）。
   - **写したファイルは、手で直さない。** 写す時に足すのは、`.ts`・`.tsx` の頭の 1 行（`// @ts-nocheck`）だけ（comu の型の検査は、ライブラリの設定より厳しく、そのままでは 265 件が落ちる。props の型は、そのまま使える）。Biome も、このフォルダを見ない（`biome.json`）。見た目を変えるのは、props と `className` だけ。
   - 働き（ダイアログ・切り替え・スイッチの、キーボードと読み上げ）は、ライブラリが使う UI SDK（`@ui-sdk/core`・`@ui-sdk/react`）。β 版なので、ライブラリが作られた版（`0.1.0-beta.13`）に固定してある（`apps/web/package.json`。版を書かずに `bun add` しない）。
   - **`ui/` の外で、`liquid-glass/` を直に import しない。** 画面と `screens/` は、`ui/` の部品だけを使う（ガラスの使い方＝覆いの濃さ・大きさ・色を、1 か所で決めるため）。包んでいるのは: `Button`・`IconButton`・`PadButton`（`GlassButton`）、`ActionButton`（`GlassActionButton`）、`Dialog`（`GlassDialog`）、`Toast`（`GlassToaster`・`GlassToast`）、`ArtCell`・`GlassChip`（`GlassCard`）、`TopBar`（`GlassCard`・`GlassLens`）、`Rail`（`GlassLens`）、`Segmented`（`GlassTabs`）、`SwitchField`（`controls/Switch`）。ライブラリのほかの部品（入力・選ぶ箱・メニュー・トーストなど）は、写してあるが、使っていない。

   - **ライブラリの部品は、進んで使う。ただし、違和感のある使い方はしない**（どちらも、利用者が言った。2026-12-14）。いま使っていない物と、その訳（作った側の考え。合う所ができたら、使う）:

     | ライブラリの部品 | 使っていない訳 |
     | --- | --- |
     | `GlassSlideToConfirm`（すべらせて確かめる） | 削除の確かめの板で試した（2026-12-14）: 確かめの板の中で、もう 1 度、引かせる形になり、パソコンでは、マウスで引く事になる。不自然なので、赤い「削除する」（iOS の alert の形）のまま |
     | `GlassSelect`・`GlassInput` | 選ぶ欄は、端末に備わった選び方（本物の `<select>`。スマホの一覧）を、わざと使っている。入力欄は、面と同じく、平ら（ガラスは、押す物と、浮いている物だけ）。ライブラリの物は、訳の 1 行・誤りの知らせ・行の形（左に名前、右に値）を持たない |
     | `Checkbox`（`controls/`） | いくつでも選べる所は、✓ の付く行（`ChoiceRow`。iOS の「設定」の形）。行の全部が押す所 |
     | `GlassBadge`・`GlassCounter` | 字が流れ続ける札・数字が回る表示。動きは控えめ・数字は動きを待たずに変える、の決まりに合わない |
     | `GlassButtonGroup`・`GlassDropdownMenu`・`GlassMenu`・`GlassPopover`・`GlassAccordion`・`GlassSearch`・`GlassCarousel`・`GlassDateReel`・`RangeSlider` | いまの画面に、その形の物（道具の並び・開く品書き・探す欄・日付・つまみで決める量）が無い |

5. **描き方（WebGL2）と、無い時の形**: ガラスは、WebGL2 で描く（ページに canvas を 1 つ置き、全部のガラスの部品が分け合う）。ガラスの部品の根には `data-glass-host` の印があり、描けた時に `data-glass-ready` が付いて、自分の地・縁・影を消す（ガラスに任せる）。**WebGL2 が無い端末・描かれる前は、ライブラリが、同じ形の CSS の見た目（地・縁・影）を出す。** どちらでも、役割・名前・言葉は同じ。

   - 透明なガラス（`clear`）は、ライブラリが、ページを自分で描いた絵を、後ろとして曲げて見せる。WebRTC の `<video>` と、いちばん上の層（開いたダイアログ）は、その絵に入らない（`IconButton` の節）。
   - 後ろの絵は、ページを送り終えた時に撮り直す（毎コマ撮り直す `live` は、重いので付けない。送らずに後ろが替わる時＝行き先を替えた・一覧が届いた・行が増えた時は、画面の枠（`AppShell`・`WebShell`）が、`backdrop-nudge.ts` の `useBackdropNudge` で、枠の中のガラスに撮り直させる。撮り直さないと、前の並びの字が、ガラスのボタンの中に、うっすら残る）。
   - 近くのガラスのボタンどうしを、水滴のように溶け合わせる働き（ライブラリの `COHESION`）は、切ってある（`ui/glass-rules.ts`。ダイアログの中のボタンが、後ろのページのボタンと溶け合うため）。
   - e2e のブラウザは、WebGL を切って、CSS だけの形で動かす（コンテナの中のソフトウェアの WebGL は重い）。ガラスを描いた時の振る舞いは、`e2e/glass.spec.ts` だけが確かめ、写真の道具（`shoot.ts`）は、ガラスを描いて撮る（[画面を通した試験](e2e.md)）。壁のタブレット（Android の WebView）での速さは、実機で、まだ確かめていない（「まだの事」）。
   - **ガラスは、端末ごとに切れる**（「この画面」の設定の「ガラスの見た目」。あり・なし。`GlassMode.tsx`。下の「ガラスの見た目（あり・なし）」）。

6. **大きさは、rem で上書きする**: ライブラリの大きさは px。そのままでは、「文字サイズ」（根の字）で大きくならず、壁のタブレットの大きさ（押す所 4rem）にもならない。`ui/` の部品が、rem の class を、`!`（important）付きで重ねて、ライブラリの class より強く効かせる（`Button` の `h-auto! min-h-touch px-6! text-base!`、`Segmented` の `[&_[role=radio]]:h-12!`）。canvas で描く `Switch` だけは、px のまま（「文字サイズ」では大きくならない）。

7. **色の渡し方**:

   - class で色を付けられる物は、class で渡す: 色の付いたガラスのボタンは、地の class（`bg-sun text-on-sun`）から、ライブラリが色を読む。`Segmented` の選んだ所は `highlightClassName="bg-frame"`。
   - class で受け取れない物には、`ui/theme-color.ts` の `useThemeColor(名前)` で、いまの `@theme` の色（`--color-<名前>`）を `#rrggbb` にして渡す（明・暗と色合いが変わると、返す値も変わる＝`html` の `data-theme`・`data-palette` を見ている）。使っているのは、`SwitchField`（入っている時のみぞ＝`lamp`。canvas で描くので）と、`Dialog`（板のガラスに混ぜる色＝`ground`・板の中の透明なガラスを覆う色＝`well`）。
   - 暗い時の形は、ライブラリが `dark:` で持つ。`dark:` は、`html[data-theme="dark"]` に従う（上の「部品の class と、印で効かせる class」）。

8. **`OnPane`（`ui/on-pane.ts`）**: 「ガラスの板や、画面をおおうダイアログの中か」の印（context。既定は `false`）。ライブラリは、板を、ほかのガラスに映さない。板の中の透明なガラスには、板ではなく、板の後ろのページが映るので、うすい覆いのままだと、後ろのページの字が、ボタンの字に重なる。渡すのは、`Dialog`・通話の画面（`calls/CallLayer.tsx`）・緊急地震速報の板（`alerts/AlertProvider.tsx`）。読むのは、`Button` と `IconButton`: 中では、透明なガラスを、すっかり覆う（覆い 1）。

9. **側だけの大きさ（`kiosk:`・`client:`）**:

| class | 効く時 | 使っている所 |
| --- | --- | --- |
| `kiosk:` | キオスクだけ | 大きさを、壁のタブレットに合わせる時だけ: `Button` の主役（5.5rem）・`IconButton`（4rem・7rem）・`Segmented` と入力欄と `ChoiceRow` の高さと字・`LineRow` の字と余白・`PageHead` と面の段の余白（`BAND_GUTTER`）・`PageStage` の幅・`Dialog` の板の幅（40rem）・`Toast` の字。`Callout` だけは、縦に置いたタブレットで、押す所を下の段に積むのにも使う（中身の幅が狭いので） |
| `client:` | クライアントだけ | いまは、`Dialog` の見出しと `DialogLead` の字（広い画面で 1 段小さく）だけ。クライアントの大きさは、ふつう、上の `glass.css` の変数で決まる |

   形（丸み・面・ガラス）は、両方の側で同じにする。側の class で変えてよいのは、大きさだけ。色（役目の色・色合い・明暗）は、変えない。

10. **通話の画面（`calls/`）**: 形は、両方の側で同じ（暗い帯の上の、特別な面。`calls/call.css`）。詳しくは [通話](calls.md)。

### ガラスの見た目（あり・なし）

利用者が頼んだ（2026-12-14。「キオスク端末側の負荷が高くて動作が重たいので、Liquid Glass あり、なしを切り替えできるようにしてほしい」）。「この画面」の設定（キオスクの「その他」・クライアントの「設定」）の「ガラスの見た目」で選ぶ（`GlassMode.tsx` の `GlassSwitch`）。

| 選ぶ物 | 何が起きるか |
| --- | --- |
| あり（初めの値） | ライブラリが、WebGL2 でガラスを描く（上の「描き方」） |
| なし | ガラスを描かない。ライブラリは、WebGL2 の無い端末と同じ、CSS だけの形になる（役割・名前・言葉は同じ）。後ろのぼかし（`backdrop-filter`）も切り、ダイアログの板と知らせ（Toast）は、透けない面にする |

1. 選んだ物は `localStorage` の `comu.glass`（`off` か `on`。選んだ事が無ければ、何も無く、「あり」）。ブラウザ（タブレットのアプリでは端末）ごとに覚える。サーバーには置かない。壁のタブレットだけ「なし」にして、スマホは「あり」のまま、にできる。
2. **切り方**: ライブラリには、ガラスを切る口が無い（`src/liquid-glass/` は、手で直さない）。ライブラリは、ガラスを描く仕組み（エンジン）を、初めて要る時に 1 度だけ作り、`canvas.getContext("webgl2")` が null なら、CSS だけの形に倒れる。そこで、「なし」の時は、`main.tsx` が、最初の描画の前に `applyStoredGlass()` を呼び、`HTMLCanvasElement.prototype.getContext` を包んで、`webgl2`・`webgl`・`experimental-webgl` の頼みにだけ null を返す。2D の絵（部屋の画像を縮める `room-image.ts`・色を読む `theme-color.ts`・ライブラリのレンズ）は、そのまま通す。comu は、ほかに WebGL を使わない（使う物を足す時は、ここを見る）。
3. **選び直すと、画面を読み込み直す**（`location.reload()`）。エンジンは、作り直せないため。行き先は `sessionStorage` に覚えてあるので、同じ所に戻る（キオスクの「その他」のダイアログは、閉じる）。通話の間は、通話の画面が全部を覆うので、この設定には届かない。覚えられないブラウザ（`localStorage` が使えない）では、何も変えない。
4. **「なし」の見た目**（`src/glass.css` の `html[data-glass="off"]`）: 印は、`applyStoredGlass()` が `<html>` に付ける。全部の要素の `backdrop-filter` を切る（重い端末では、ぼかしも、描くたびに効く。ライブラリが `style` に直に書く物にも勝つように、ここだけ `!important`）。ぼかさないと、うすく透ける面の後ろの字が、そのまま読めてしまうので、ダイアログの板（`[data-glass-host]` の `dialog`・`alertdialog`）は地の色（`ground`。ガラスの時の板の色と同じ）、知らせの板（`[data-glass-toast]`）は面の色（`surface`）で、塗りつぶす。iOS の「透明度を下げる」と同じ考え。ほかの物（色の付いたボタン・行き先の帯・レール・面）は、もともと透けないので、そのまま。
5. WebGL2 が無くて、CSS だけの形になった端末（設定は「あり」のまま）には、4 を当てない（ライブラリの形＝ぼかしのあるまま）。
6. 試験: e2e の `glass.spec.ts`（ガラスを描くブラウザで、「なし」にすると描かなくなり、開き直しても覚えていて、「あり」で戻る）と `shell.spec.ts`（タブレットの「その他」から）。写真は `SHOOT_GLASS=off`（[画面を通した試験](e2e.md)）。**壁のタブレットで、どれだけ軽くなるかは、実機で確かめる（まだ）。**


### 文字サイズ

1. 選んだ物は `localStorage` の `comu.textSize`（`large` か `standard`。選んだ事が無ければ、何も無く、標準になる）。読めないブラウザでは、覚えないだけ。
2. `applyStoredTextSize()`（`main.tsx`）と `TextSizeSwitch` が、「大」の時だけ `html` に `data-text-size="large"` を付ける（標準の時は、属性を外す）。
3. `index.css` の `html[data-text-size="large"] { font-size: 120% }` が、根の字を 1.2 倍にする。大きさは全部 rem で書いてあるので、字・ボタン・余白が、同じ割合で大きくなる。
4. **画面の幅で分ける `sm:`・`md:` は、字の大きさが変わっても、同じ幅で切り替わる**。だから、狭い画面で「大」にした時の詰まりは、`large-text:` で直す（いま使っているのは `WebPage.tsx`（`PageHead` の見出し・`PageFoot`）・`LineList.tsx`・`calls/CallLayer.tsx`）。

### ダイアログの開け閉め

1. 親が `{開いている && <Dialog …>}` を、`<Presence>` で包んで出す。
2. `Dialog` は、出た時から開いている（ライブラリの `GlassDialog` に `open` を渡す）。板と幕は、`body` の直下の、いちばん上の層に出て、後ろは押せない。`data-autofocus` の欄があれば、初めの 1 度だけ、そこへ行く（無ければ、UI SDK が決めた所）。
3. 入力や一覧のある板は、スマホ（`md`＝48rem より狭い）では、下に寄せた、浮かぶ板。`md` からは、まん中。短い確かめ（`tone="danger"`）は、どの幅でも、まん中。板の高さは、見えている高さから 3rem を引いた所まで（短い確かめは 2rem）。出方・引っ込み方は、ライブラリの物（少し行きすぎてから収まる。閉じる動きは 150ms）。
4. 見出しの段は動かさず、中身（`overflow-y-auto`）だけが送る。`title` が変わった時（同じダイアログの中で、次の手順へ進んだ・戻った時。部屋の変更 → 削除の確かめ・絵を作る所）は、中身を、頭から見せ直す（送った所が、残らないように）。
5. Esc・閉じるボタン・外側（幕）で、`onClose` が呼ばれる（開け閉めは親が決めるので、`Dialog` は、閉じたいと伝えるだけ）。親が消すと、ライブラリの閉じる動きが終わってから、本当に消える（`usePresence`）。動きの終わりが知らされない時（動きを減らす設定など）も、`CLOSE_MS`（400ms）で、必ず消える。 **閉じる動きの間（0.2 秒ほど）、後ろの画面を押しても、その押しは捨てられる**（UI SDK が、消えていく幕の上の押しを、押し抜けにしない。決めた動き。e2e は、閉じ終わるのを待つ＝[画面を通した試験](e2e.md)）。
6. `away` が `true` の間は、閉じた形になり、`false` に戻すと、また出る。中身と、入れかけの値は消えない（`keepMounted`）。引っ込めている間の「閉じた」は、親に伝えない。

### 部屋の絵の選び方（`room-picture.ts`）

`roomPictureKind(name)` は、名前を NFKC でそろえてから（半角カナ・全角英字も読める）、上から順に、言葉を探す。上にある物ほど先（「こどものリビング」は、こども部屋）。

| 絵 | 言葉 |
| --- | --- |
| `blocks`（積み木） | 子ども・こども・子供・コドモ・キッズ・あそび・遊び |
| `pot`（なべ） | キッチン・台所・だいどころ・厨房 |
| `table`（食卓） | ダイニング・食堂・食卓 |
| `sofa`（ソファ） | リビング・居間・茶の間・LDK（大文字小文字を問わない） |
| `bed`（ベッド） | 寝室・しんしつ・ベッド・寝 |
| `desk`（机） | 書斎・しょさい・仕事・勉強・オフィス・ワーク・作業 |
| `door`（扉） | 玄関・げんかん・エントランス・入口・入り口 |
| `bath`（湯ぶね） | 風呂・ふろ・浴室・バス・洗面・脱衣・洗濯・ランドリー |
| `stairs`（階段） | 階・廊下・ろうか・ホール |
| `garden`（木と日） | 庭・にわ・ベランダ・テラス・バルコニー・ガレージ・車庫 |
| `house`（家） | どれにも当たらない時 |

### 動きを減らす設定の端末

- CSS: `@media (prefers-reduced-motion: reduce)` が、全部の `animation` を止める。出入りの動き（`animate-pop`・`animate-swap`・`animate-roll`）だけ、短いフェードに置き換える。`transition` は、色と opacity だけにする。この決まりは、レイヤーの外に書いてあるので、Tailwind のユーティリティより強い。
- React: `MotionRoot` の `reducedMotion="user"` が、同じ設定を見て、位置の動きを止める。
- ガラス: 行き先のレンズ（`GlassLens`）は、動きを減らす端末では出ず、選んだ面が、その場で移る（`NavButton`）。ほかのガラスの動きは、ライブラリが決める（未確認: 1 つずつは確かめていない）。

## 決まりと、その訳

- **見た目は 1 つ（Liquid Glass の形）。部品も 1 つ。側で違うのは、大きさと並べ方だけ。** 形は、`ui/` の部品と、それが包むライブラリが作る。大きさだけを、`glass.css` の変数（クライアントのパソコン）と、部品の中の `kiosk:`・`client:` の class で変える。側のために、同じ働きの部品を、もう 1 つ作らない（型が増えると、また統一が崩れる。利用者が頼んだ。2026-12-02「ボタンなどの部品は共通、キオスクと /ui で違うのはレイアウトと項目数」）。並べ方と項目の数は、画面の側（`kiosk/`・`client/`）が決める。
- **ガラスは、押す物と、浮いている物だけ。面は、平らにする。** 面は、字を読む所なので、不透明にする。ガラスの上に、ガラスを重ねない（ガラスのボタンを置く帯や面は、平ら）。訳: どれもガラスだと、どれが押せるのかが分からなくなり、字も読みにくい。
- **`ui/` の外で、`liquid-glass/` を直に import しない。写したファイルは、手で直さない。** ガラスの使い方（覆いの濃さ・大きさ・色）を、`ui/` の 1 か所で決めるため。手で直すと、写し直した時（`bun run --filter '@comu/web' liquid-glass`）に消える。
- **ライブラリの大きさ（px）は、rem の class（`!` 付き）で上書きする。** 「文字サイズ」が、根の字を変えるので。
- **角の丸みは、役目の名前で書く**（`rounded-card`・`rounded-inset`・`rounded-pane`・`rounded-full`）。`rounded-lg` などの段は、ライブラリの部品のための物。
- **見た目は `ui/` に、画面は並べるだけ。** 画面のファイルに書いてよいのは、並べ方（`flex`・`grid`・`gap`・幅・順番・出す／隠す）だけ。色・角丸・影・枠・字の大きさ・太さを書きたくなったら、型が足りない合図。`ui/` に足すか、部品の props にする。足した・変えた時は、上の「物と型」の表も直す（表が古いと、次の人が、また別の形を作る）。作る順番は、[エージェントの道具](../operations/agents.md) の「画面を作る・直す時」。
- **色は、役目で選ぶ。** 黄は 1 つの面に 1 つ。緑は通話に出る・入るだけ。赤は切る・出ない・削除だけ。灯りの橙は、つながっている・いま起きている。「うまくいった」は緑にしない（`Notice` の `ok` と `Toast` は、はちみつ色）。訳: 高齢の人が、色の意味を 1 度覚えれば、どの画面でも同じに読める。
- **`@theme` に無い値は、書かない。** Tailwind の既定の色などは消してあるので、書いても効かない。
- **影は、付けない。** 面は平らで、形は、うすい輪（`PANEL` の `ring`）で見せる。浮いている物の影と、縁の光は、ガラス（ライブラリ）が描く。訳: 前の形では、厚み（台）と影が「押せる」の印だった。いまは、ガラスが、その印。
- **絵の窓の地は `WARM_WELL`。** `sun-wash` は、暗い時に緑がかって見えるので、絵の窓には使わない（`Card.tsx` の注釈）。
- **大きさは rem。** 「文字サイズ」が、根の字を変える。灯り・札・表札の中は em（字に合わせて大きくなる）。
- **押す所の高さ**: スマホ 3rem 以上、広い画面 4rem 以上、壁のタブレット（キオスク）では 4rem 以上で、主役は 5.5rem。`Button` の `size` と、主役の `kiosk:min-h-touch-xl` が、これを守る。押せない時も、ボタンは同じ所に置いたまま押せなくし、訳を言葉で言う（`LineRow` の `hint`・`ChoiceRow` の `detail`）。
- **表札（`Plate`）は、部屋の名前にだけ使う。** 文の途中に置かない。折れない。
- **面の中に、面を置かない。** 面の重ね方は、地（グラデーション）→ 面（`surface`）→ くぼみ（`well`。絵の窓）の 2 段まで。一覧は、面を並べず、丸い面 1 つに、線で区切った行（`LineList`）にする。面の中に置いた一覧・入力の組・選ぶ並びは、自分の面を持たない（`InPanel`）。その組についての知らせは、面の中に置かず、面の下に添える（`FieldGroup` の `after`）。
- **動かすのは、transform と opacity。** 壁のタブレットは速くない。くり返す動きは、1 画面に 3 つまで（上の表の「くり返す」）。動きは控えめにし、行き先を選んだ時・升が出る時・写真が替わる時は、フェードだけにする（2026-12-02 に、キオスクの、ばねで出る・のれんが揺れる・紙ふぶきの動きを消した。跳ねる・息をする・つやの動きは、`@theme` で止めてある）。弾むのは、ガラスの部品（押した時・レンズ・ダイアログ）だけで、ライブラリの物を、そのまま使う。
- **言葉・数字・面の中身は、動きを待たずに変える。** `Swap`・`Roll` は、CSS の動きだけで、古い物が消えるのを待たない。訳: 動きが止まっても（裏のタブ・試験の作り物の時計）、出ている言葉が正しいままになる。
- **「最初から出ている物は、動かさない」。** `ChoiceRow`・`Swap`・`Roll` は、出した時からの変化を `useRef` で覚え、変わった時だけ動かす。画面を開くたびに、全部が跳ねるのを防ぐ。
- **画面で `motion` を直に組まない。** `motion.tsx` の部品を使う。消える動きは 0.15 秒まで（次の操作のじゃまをしない）。
- **スクロールの棒は、`index.css` の頭で、全部の所に同じ形を付けてある。** 丸いつまみだけ（溝と、矢印のボタンは出さない）。Chrome・Safari は `::-webkit-scrollbar` で形まで決める。**`scrollbar-color`・`scrollbar-width` を Chrome に効く所へ書くと、Chrome は形の指定を捨てて、OS の棒（矢印つき）に戻す**。だから、この 2 つは `@supports not selector(::-webkit-scrollbar)`（Firefox など）の中にだけ書いてある。部品ごとに付け直さない。
  - タブレットのアプリ（`main.tsx` が `html` に `data-tablet-app` を付ける）では、棒を出さない（指で送るので要らず、出たまま残る端末がある）。
  - `Rail` の行き先の列だけは、棒を隠している（`[scrollbar-width:none] [&::-webkit-scrollbar]:hidden`）。「付け直さない」の外にある、ただ 1 つの所。
  - Playwright は、棒を隠して撮る。見た目を確かめる時は `ignoreDefaultArgs: ["--hide-scrollbars"]` で起動する。
- **フォーカスの枠は、`:focus-visible` で、どの部品も同じ形**（3px の `focus` の色）。見えない `<input>` を重ねた部品（`ChoiceRow`・`CheckChips`・`PictureChoices`・`CodeField`）は、`has-focus-visible:` で、外の形に枠を出す。ガラスの部品（`Button`・`Segmented`・`SwitchField` のスイッチ）の枠は、ライブラリの物（色だけ、`Segmented` が `focus` に合わせる）。
- **見えない本物の入力を、重ねる。** ラジオ・チェック（`ChoiceRow`・`PictureChoices`）と、番号の札（`CodeField`）は、見た目を自分で描き、本物の `<input>` を `opacity-0` で全体に重ねてある。キーボード・読み上げ・e2e（`getByRole("radio")`）が、ふつうの入力と同じに動く。切り替え（`Segmented`）とスイッチ（`SwitchField`）は、ライブラリの部品が、`role="radio"`・`role="switch"` のボタンを出す。
- **押した時の音は、部品に付けない。** `useTapSound` が、画面の全部を 1 か所で聞く（キオスクだけ。クライアントは、鳴らさない）。ラベル（`<label>`）は、聞く相手に入れていない（ラベルを押すと、中の入力にも「押した」が届き、2 度鳴る）。ボタンでない面を鳴らしたい時は、`data-pressable` を付ける（`kiosk/home/HomeBoard.tsx`）。通話の途中は鳴らさない（マイクが音を拾う）。
- **アイコンに `className` を渡す時は、大きさも書く。** 既定の `size-6 shrink-0` が消える。`Button` の `size="big"`・`Callout` の印・`NavButton` の絵（`[&>svg]:size-7`）は、中の `svg` の大きさを自分で決める（`[&>svg]:size-…`）ので、何も書かなくてよい。
- **絵文字は使わない。** 絵は、`icons.tsx`・`Picture`・`RoomPicture`・`WeatherPicture`。線の太さと角は、ある物に合わせる。絵の塗りの 2 色（テラコッタ `#d9774a`・クリーム `#fff8ec`）は、`@theme` の外の色だが、絵の中だけの色として `room-picture.ts` の `PICTURE_FILL` にまとめてある（明暗で変えない）。

### 踏みやすい穴

- **広い・狭いの境目が、3 つある。** キオスクの枠がそれより狭くならない幅・ボタンの大きさ・行き先（下のタブバーか、上の帯か）・ダイアログ（下に寄せた板か、まん中か）・クライアントの `LineRow` の `stack` は `md`（48rem）。`DialogActions`（縦に積むか、横か）・`DialogLead` は `sm`（40rem）。`useRoomy`・`PageGrid` の 2 列・`PageFoot` の付いたまま・キオスクの `LineRow` の `stack` は `lg`（64rem）。
- `LineRow` と `ChoiceRow` は `<li>` を出す。`<ul>`（`LineList`・`ChoiceList`）の外に置かない。`ChoiceRow` は、`as="div"` にできる。
- `ui/` の部品の `kiosk:` の class は、`html[data-side="kiosk"]` の時だけ効く。キオスクの見た目を写真で確かめる時は、`/kiosk` の道で開く（`shoot.ts` の `tablet-*` の場面）。`/` を開いた時は、送り先が決まるまで `client` の印で描く。
- `PageFoot` を `sticky` にした時、下の余白の所も地の色でふさぐ（`after:`）。帯の上に、行が透けて見えないように。
- `RoomPhoto` は `absolute`。入れ物に `relative overflow-hidden` が無いと、はみ出す。
- `Callout` の「細い面では、まん中に寄せる」は、先祖がコンテナの時だけ効く（キオスクのホームの升 `HOME_CELL` はコンテナ）。
- `DialogActions` は、`sm` から `flex-row-reverse`（短い確かめの板では、どの幅でも）。主なボタンを先に書く。
- `CodeField` は、字を数字だけにしない。呼ぶ側の `onChange` で、数字だけにして、桁数で切る。
- `Dialog` の `title` は、文字だけ（`ReactNode` ではない）。
- コードの注釈に、「青い札」「青い印」「紺の札」「骨組みの青」という言葉が残っている所がある（`index.css` のスクロールの棒・`CheckChips.tsx`・`TextSize.tsx`）。指しているのは、骨組みの色（`frame`）と表札の色（`plate`）。いまの値は、明るい時がココア、暗い時がクリームで、青ではない（注釈の言葉が、値と合っていない）。
- **ガラスの部品に付ける class は、`!` が要る事が多い。** ライブラリの class（幅・高さ・余白・字）と同じ強さでぶつかるので、`!` が無いと、効いたり効かなかったりする。
- **透明なガラスは、WebRTC の `<video>` と、開いたダイアログを映さない。** 映像の上では、まわりに `data-theme="dark"` を付け、画面をおおうダイアログの中では、色の付いたガラスにするか、`OnPane` を渡す（`IconButton` の節）。
- **ガラスは、板の縁の少し外まで描かれる。** ガラスの部品を入れた所を、`overflow-hidden` と角丸で切ると、縁の光と影が切れる（`LineList`・`PageStage` が、面ごと切らない訳）。

## 試験

| 試験 | 確かめている事 |
| --- | --- |
| `apps/web/src/ui/room-picture.test.ts` | 部屋の名前から絵を選ぶ（言葉ごと・半角カナと全角英字・2 つの言葉が入る時は上にある方・当たらなければ家） |
| `apps/web/e2e/shell.spec.ts`「文字サイズを『大』にすると…」 | 「その他」の「文字サイズ」で「大」を選ぶと、根の字が 1.2 倍になり、見出しが大きくなる。読み込み直しても覚えている。「標準」に戻せる |
| `apps/web/e2e/shell.spec.ts`「『その他』の画面の色で…」 | 「暗」「明」で `html[data-theme]` が変わり、`localStorage` の `comu.theme` に入り、読み込み直しても同じ。「自動」は、端末の明暗の設定に従う |
| `apps/web/e2e/shell.spec.ts`「『設定』の色合いで…」 | 選ぶ所が 24 ある。「紺」「紫」「灰」と、グラデーションの「宵の藍」「茜」で `html[data-palette]` と地の色が変わり、`localStorage` の `comu.palette` に入り、読み込み直しても同じ（選んだ印も残る）。暗い時も、その色合いの暗い色になる。「茶」で、初めの色に戻る。キオスクの「その他」でも選べる（「苔の光」） |
| `apps/web/src/ui/palettes.test.ts` | `palettes.css` が、いまの茶と一覧から作った物と同じ（作り直し忘れを見つける）・どの色合いでも、字と地の明るさの差が、茶の 9 割を下回らない・役目の色を替えていない・骨組み・帯・札が赤から 0.15 以上離れ、どの色も、赤との距離を茶の時の 0.84 倍以上に保つ・家族の分け方・色合いが 24 で、`index.html` の一覧と同じで、名前が重ならない・質感の変数がそろっている |
| `apps/web/e2e/shell.spec.ts` の、レールの試験 | キオスクは、横・縦のタブレットでも、スマホの幅でも、左のレールで、行き先を選べる（狭い幅では、枠ごと横に送れる） |
| `apps/web/e2e/tablet-app.spec.ts`「アプリで登録すると…」 | タブレットのアプリでは、スクロールの棒が出ない（`html` と `<main>` の `scrollbar-width` が `none`） |

- 部品だけを描いて確かめる試験（コンポーネントの試験）は、無い。部品の見た目は、写真と検査で確かめる: `apps/web/e2e/design-preview/shoot.ts` が、作り物のデータで、全部の大きさ × 明暗 × 文字サイズ「大」の写真を撮り、`inspect.ts` が崩れを数える（[画面を通した試験](e2e.md)）。`ui/` を変えたら、触った部品を使う画面を撮り、崩れを 0 件にして、スマホの写真を自分で見る。
- 単体の試験は、リポジトリの直下で `bun run test`（`apps/web` では `bun test src`）。
- e2e は、役割・名前・文言で部品を探す（CSS の class には頼らない）。部品の役割（`radiogroup`・`switch`・`article` の名前と説明・`aria-current`）や、部品が持つ言葉（「閉じる」「入」「切」「標準」「大」「自動」「明」「暗」）を変えると、e2e が落ちる。変える前に、`grep -rn "その文言" apps/web/e2e/*.ts`。

## つながり

- [web の全体](README.md) — `main.tsx`・`App.tsx`（`MotionRoot`・`ToastProvider` を置く所）・`status-words.ts`
- [両方が使う面](screens.md) — 部品を並べる側（部屋・カメラ・人・キオスクのホームの面）
- [入口](entry.md)（`WebFrame`・`PageHero` の使い手）・[キオスク](kiosk.md)（`AppShell`・`Rail` を置く側。登録の画面は `WebFrame`・`PageHero`・`DigitBoxes`・`DrainLine`。ホームの盤は `HomeTile.tsx`）・[クライアント](client.md)（`WebShell`・`TopBar` を置く側。ログインの画面は `WebFrame`・`PageHero`）
- [管理の操作](manage.md) — ダイアログと入力の、いちばん多い使い手
- [通話](calls.md) — `answer`・`hangup`・`DrainLine`・`call.css`（暗い地の、特別な面）
- [カメラの映像](cameras.md)・[地震の知らせ](alerts.md)・[サウンドパネル](sound-panel.md)・[合図の受け取り](realtime.md)
- [画面を通した試験](e2e.md) — 写真と検査の道具（`design-preview/`）
- [エージェントの道具](../operations/agents.md) — 画面を作る・直す時の順番（スキル `comu-screen` は、2026-12-13 に廃止）
- [開発計画](../plan.md) の 9 章 — Liquid Glass へ移した経緯と、まだ確かめていない事
- リポジトリの直下の `CLAUDE.md` の「決まり」（色・部品・動き・スクロールの棒）

## まだの事

- **壁のタブレット（Android の WebView）では、ガラス（WebGL2）が重い**（2026-12-14 に、利用者が、実機で「負荷が高くて動作が重たい」と言った）。「ガラスの見た目」を「なし」にできるようにした（上の節）。**「なし」で、どれだけ軽くなるか・まだ重い所が残るかは、実機で確かめていない。** 初めの値は「あり」のまま（キオスクだけ、初めから「なし」にするかは、決めていない）。→ [開発計画](../plan.md) の 9 章
- **使っていない色が、`index.css` の `@theme` に残る**: 前の形（厚みのあるボタン）の色（`frame-deep`・`key`…`key-ledge`・`sun-light`・`danger-deep`・`answer-deep`・`hangup-deep`）と、影の色の変数（`ledge-shade`・`ledge-haze`・`raised-shade`）。色合いの道具（`scripts/palettes.ts`）が、まだ塗り替えているので、消す時は、道具と `palettes.css`・`palettes.test.ts` も一緒に直す。`animate-breathe` は、値を `none` にして止めてある（`StatusLamp` の `breathe` は、いまは、何も動かさない）。`--ease-spring` は、`--ease-settle` と同じ値。
- **前の形の言葉が、コードの注釈に残る**: `src/side.ts`・`kiosk/KioskSide.tsx`・`client/ClientSide.tsx` の「ふつうの Web」、`index.css` の `@theme` の上の説明（「細い線で区切った一覧と升」）と、帯の高さの注釈の `web.css`、`Dialog.tsx` の `DialogLead` の `tone`（前の形の名残で、見た目は変えない）。
- **`StatusLamp` の `breathe`・`StatusPill` の `lit`（「息をする」）は、いまは動かない**（`animate-breathe` を止めてあるので）。props は残っている。
- **壁のタブレットで、4rem に届かない押す所が 1 つある**: `SwitchField` の行（3rem。スイッチは、ライブラリが canvas で、px の大きさで描く）。ダイアログの「閉じる」・`CheckChips`・`Segmented` は、2026-12-13 に、キオスクで 4rem 以上になった。
- **色が変わる動き（transition）がある**: 入力欄の枠と光の輪（`Field.tsx` の `transition-shadow`）、選ぶ行の色（`ChoiceRow` の `transition-colors`）、絵の灯りの `fill`。「動かすのは transform と opacity だけ」の外にある（小さな面の、短い色の変化）。
- **その場の値（`-[…]`）が、`ui/` の中にも残っている**（ライブラリの class を上書きする所の、幅・高さ・余白）。同じ値を 2 度書きたくなったら、`@theme` か `ui/` に名前を付ける。
- 見た目の class が、`ui/` の外に多く残る所（2026-12-13 の数。`className` の数）: 通話（`calls/call-parts.tsx` 83・`calls/CallLayer.tsx` 77）・地震の知らせ（`alerts/AlertProvider.tsx` 39）・キオスクの天気（`kiosk/home/WeatherDetail.tsx` 36・`WeatherWidget.tsx` 22）・サウンドパネル（`sound-panel/SoundPanel.tsx` 23）・いまの様子（`kiosk/NowPanel.tsx` 23）。数える道具（前のスキルの `visual-classes.sh`）は、スキルと一緒に消えた。数える時は、`grep -c "className" <ファイル>`。
- 片方の側だけが使う型（`Rail`・`TopBar`・`HomeTile.tsx`・`SetupPage.tsx`）は、`ui/` に置いている（画面のファイルは並べるだけ、の決まりのため）。キオスクとクライアントを分ける仕事（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道）の進み具合は、[開発計画](../plan.md) の 9 章。
- 消した物の覚え: 使っていない部品（`ListRow`・`Card`・`Panel`・`Heading.tsx`・`Tabs.tsx`・`useWide`・`useReducedMotion`・`Button` の `variant="lamp"`・`Wordmark` の `size`・`ChoiceRow` の `pictureOn`）と値（レールの色 `rail`…・動き 9 つ・影 2 つ）は、2026-12-02 に消した。`Button` の `shine` と `buttonClass`・`motion.tsx` の `SlidingPill`・面の class `CARD`・`src/web.css` と `web:` は、2026-12-13 に消した。
