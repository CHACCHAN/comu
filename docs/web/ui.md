# 部品（`apps/web/src/ui/`）

> 画面の見た目を 1 か所に集めた、共通の部品（型）の置き場。色・字・角丸・影・動きの値は `apps/web/src/index.css` にあり、このページで一緒に説明する。

## 役目

- **受け持つ事**: 見た目の全部。ボタン・面・行・カード・ダイアログ・入力・知らせ・表札・灯り・絵・アイコン・画面の枠・レール・動き・文字サイズ・画面の色。
- **受け持たない事**: データを取ること（`ui/` の部品は、api を呼ばない。`queries.ts` を import しない）。画面ごとの並べ方と言葉は、`screens/`・`entry/`・`kiosk/`・`client/`（`client/manage/` も）・`calls/`・`cameras/`・`alerts/` が決める。
- **なぜ分けるか**: 型が 1 か所にあれば、1 つ直すと全部の画面が揃う。画面のファイルに書いた見た目は、次に作る人からは見えず、同じ種類の物が、画面ごとに違う形になる（2026-12-01 に、利用者から「統一感がほしい」「スマホの表示崩れが目立つ」「AI slop を感じる」と言われ、全部の画面を型に載せ替えた）。
- **どの物を、どの部品で出すか**の表は、スキル `comu-screen` の [型の表（patterns.md）](../../.claude/skills/comu-screen/references/patterns.md) が正本。このページは、部品の中身（props・形・使い所）を書く。2 つが食い違ったら、コードを読んで、両方を直す。

`ui/` の部品が、`ui/` の外から借りている物は 5 つだけ: `../time`（`Hero.tsx` の曜日 `WEEKDAYS`）、`../tablet-app` と `../app-settings`（`AppBuild.tsx`）、`../calls/sounds`（`use-tap-sound.ts` の `playUiSound`）、`../kiosk/home/weather`（`WeatherPicture.tsx` の型 `Sky`。`WeatherPicture` を使うのは、キオスクのホームの天気の面だけ）。

## 中身

### 面・行・カード

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Card.tsx` | `CARD`・`WARM_WELL`・`Card`・`Panel` | 白い面（暗い時はこげ茶）。`CARD` は class の文字列で、ほかの部品（`ListRow`・`ObjectCard`・`EmptyState`・`BigNotice`・`HomeTile`・`Hero`）が土台に使う。`WARM_WELL` は、はちみつ色がほのかに差した、絵の窓の地。`Panel` は、見出しの帯つきの面 |
| `ListRow.tsx` | `ListRow` | 一覧の 1 件。左に印か絵、中に名前と様子の 1 言、右に操作 1 つ |
| `ObjectCard.tsx` | `ObjectCard` | その場で操作する物（タブレット・カメラ・人）の 1 枚 |
| `ChoiceRow.tsx` | `ChoiceRow`・`ChoiceList`・`choiceList` | 選ぶ並びの 1 件（ラジオかチェック）と、その並び。`ListRow` と同じ形で、左に選んだ印の丸。クライアントでは、並びが、1 つの細い線の表になる |
| `PhotoGrid.tsx` | `PhotoGrid`・`PhotoTile` | 写真を、小さく、すき間なく並べる格子（3 列。広くなると 4 列・6 列）と、押して選ぶ 1 枚 |
| `Board.tsx` | `Board`・`BoardGhost`・`boardSlot`・`BoardPiece`・`boardGrip`・`BoardLabel`・`BOARD_REMOVE`・`BOARD_RESIZE`・`boardRect`・`BoardPreview`・`BoardChoices`・型 `BoardPreviewPiece`・`BoardChoice` | ホームの配置を変える盤（ます目・置いた物・つまみ・離すと置かれる所の点線の枠）。ます目の場所を割合にする `boardRect`。盤の小さな見本（`BoardPreview`）と、見本を並べて 1 つ選ぶ所（`BoardChoices`。LLM が作った配置の案。下の「入力」） |
| `RoomPreview.tsx` | `RoomPreview` | 部屋の変更で、絵（入れた画像）と名前が、どう見えるかの見本 |
| `Tile.tsx` | `Tile` | 面の全部が 1 つのボタンの、小さな面。**いまは、どこからも使っていない**（[開発計画](../plan.md) は、2026-11-30 に「部屋のタブにタイルが並び、押して開く」形を「のれん＋まど」に置き換えた、と書いている） |
| `HomeTile.tsx` | `TILE`・`TILE_FOOT`・`TileNote`・`TileHeading`・`TileChoice` | ホームに置く面の、土台の class と中の部品 |
| `Hero.tsx` | `Hero`・`Clock`・`useMinute` | ホームのいちばん上の大きな面と時計。**使っているのは `useMinute` だけ**（`Hero`・`Clock` は、どこからも使っていない。あいさつの `greetingAt` は、2026-12-02 に消した） |

### 押す物・入力

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Button.tsx` | `Button`・`buttonClass` | ボタン。`buttonClass` は、`<a>`・`<Link>` をボタンに見せる時の class |
| `Field.tsx` | `TextField`・`CodeField`・`SelectField`・`SwitchField`・`FieldError` | 入力欄（1 行・番号・選ぶ・入切）と、誤りの吹き出し |
| `FieldGroup.tsx` | `FieldGroup` | 入力の組（`<fieldset>`） |
| `CheckChips.tsx` | `CheckChips` | いくつでも選べる札の並び |
| `PictureChoices.tsx` | `PictureChoices`・型 `PictureChoice`・`ChoiceCell`・`ChoiceWaiting` | 絵の候補を、細い線の格子（2 列）に並べて、1 つ選ぶ。選ぶ格子の升 1 つ（`ChoiceCell`）と、待っている間の 1 言（`ChoiceWaiting`）は、`BoardChoices` も使う |
| `Tabs.tsx` | `Tabs`・`TabPanels`・型 `TabDef` | 横に並ぶタブと、その中身。**いまは、どこからも使っていない**（いまの行き先は、キオスクは `Rail`、クライアントは `TopBar` で選ぶ） |

### 知らせ・様子

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Notice.tsx` | `Notice` | 面の中の、1〜2 行の知らせ（訳・失敗・うまくいった） |
| `Callout.tsx` | `Callout` | 気づいてほしい知らせの面。丸い印・見出し・様子・押す所 |
| `BigNotice.tsx` | `BigNotice` | 画面のまん中に 1 つ出す、大きな知らせ |
| `EmptyState.tsx` | `EmptyState` | 何も無い時の案内（クライアントでは、細い線の箱に、左に小さな絵の升・右に一言） |
| `Toast.tsx` | `ToastProvider`・`useToast` | 終わった事を、画面の下に 4 秒だけ出す知らせ |
| `Status.tsx` | `StatusLamp`・`StatusChip`・`StatusWord`・`SmallChip` | いまの様子の 1 言（灯り・札・言葉） |
| `StatusPill.tsx` | `StatusPill` | 様子を 1 行で言う、押せる札 |
| `Plate.tsx` | `Plate`・`Lamp`・`RoomName`・型 `PlateLamp` | 部屋の表札と、表札に載せる灯り。`RoomName` は、キオスクでは表札、クライアントでは、ふつうの太い字 |
| `Spinner.tsx` | `Spinner` | 待っている印（輪の上を丸が回る） |
| `Waiting.tsx` | `WaitingDots` | 待っている印（3 つの点が順に跳ねる） |

### ダイアログ・画面の枠・行き先

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `Dialog.tsx` | `Dialog`・`DialogLead`・`DialogActions`・`DialogBar`・`DialogNote`・`DialogRow` | 前に出る画面（ブラウザの `<dialog>`）と、上の絵と一言・下のボタンの列・中の道具の段・添え書き・横の並び |
| `DialogFooter.tsx` | `DialogFooter` | ダイアログの下に、付いたままの段 |
| `Shell.tsx` | `Shell`・`AppShell` | 画面の枠。`Shell` はタブの無い画面、`AppShell` は「のれん＋まど」 |
| `Rail.tsx` | `Rail`・`RailItem`・`RailButton`・`RailChip`・`RailLamp` | 広い画面の左のレール（のれん）と、その中の部品 |
| `TopBar.tsx` | `TopBar`・型 `TopBarItem` | 上の帯の行き先（Web のヘッダーの形）。クライアントが使う |
| `WebPage.tsx` | `WebShell`・`WebFrame`・`PageHead`・`PageSection`・`PageActions`・`PageStage`・`PageBand`・`PageGrid`・`PageCell`・`PageNote`・`PageBody`・`PageHero` | クライアント（ふつうの Web の形）の、画面の枠と、面を組む部品（見出し・段・升・並べたボタン・大きな 1 つの物を置く所・余白） |
| `LineList.tsx` | `LineList`・`LineRow` | 細い線で区切った、ひと続きの一覧（クライアントの、どの面の行も。ホーム・部屋の一覧・部屋の面・人・管理） |
| `Heading.tsx` | `PageHeading`・`SectionHeading` | 面の見出し（`h1`）と、段の見出し（`h2`） |
| `Wordmark.tsx` | `Wordmark` | 「comu」の字と、右肩の灯り。大きさは `size`（`bar`＝クライアントの上の帯。既定｜`rail`＝キオスクの上の帯） |
| `RoomsTalking.tsx` | `RoomsTalking` | 名札と名札の間を、声が行き来する絵（ログインの画面の顔。`from`・`to` は例の部屋の名前） |
| `AppBuild.tsx` | `AppBuild` | タブレットのアプリの版と、「つなぐ先を変える」 |

- `TopBar`（`label`・`brand`・`items`・`value`・`onChange`）: `<header>`（送っても、上に付いたまま）の中に、`brand` の升と、`<nav aria-label={label}>`。`items` は `{ id, label, badge?, badgeLabel?, end? }`。升は、細い線で区切り、選んである升は、骨組みの色で塗る（`aria-current="page"`）。`end` の物は、`md` から、右の端に寄せる。狭い画面では、升が、残りの幅を等しく分け合う。文字サイズ「大」の狭い画面では、`brand` を出さない（名前を切らないため）。絵は付けない（言葉だけ）。
- `WebShell`（`header`・`notice`・`page`）: クライアントの画面の枠。`header`（`TopBar`）の下に、まん中の柱（幅は 76rem まで。それより広い画面では、柱の左右に細い線）。`notice` は、どの行き先でも、帯のすぐ下に出す知らせの段（サーバーとつながっていない時の `ConnectionNotice`）。中身が何も無ければ、段ごと出ない（`empty:hidden`）。行き先を選び直しても、出直さない（`page` の鍵の外）。**ページの全体を送る**（`AppShell` と違い、`<main>` だけを送らない）。`page` が変わると、中身が、すっと出直す（`animate-fade`）。
- `WebFrame`（`brand`・`bottom`）: 行き先の無い画面（ログイン）の枠。上の帯に `brand` だけ、下の帯に `bottom`。
- 面を組む部品（どれも、柱の中の左右の余白をそろえる）: `PageHead`（`title`・`note`・`action`・`back`。大きな `<h1>` と、右に操作。下に細い線。`back`＝`{ label, aria-label?, onClick }` は、見出しの上の、1 つ上の面へ戻る道。枠の無い、字だけの小さなボタンで、押す所は 48px。部屋の面の「部屋」・カメラの面の「〈部屋〉」。見出しは、字を大きくした狭い画面では、1 段小さくする）・`PageSection`（`title`・`aside`。`<h2>` と中身。下に細い線）・`PageActions`（並べたボタン。面の頭の操作と、段の見出しの右。入らなければ次の段へ回り、狭い画面では、幅いっぱいの段になる）・`PageStage`（`tools`・`note`・`notice`。大きな 1 つの物＝カメラの映像を置く所。幅は、16:9 の物が、見えている高さに入る所まで。物と、その下の細い帯が、細い線の 1 つの枠になる。帯の左に道具＝小さなボタン（`tools`）、右に静かな 1 言（`note`）。`notice` は、枠の下の知らせ）・`PageBand`（知らせの帯。中身が何も無ければ、帯ごと出ない＝`empty:hidden`）・`PageGrid` と `PageCell`（`lg` から 2 列の升。升の間は細い線。`PageCell` の `aside` は、見出しの右の小さな操作＝管理の部屋の「変更」。`picture` は、その手前の小さな絵＝部屋の画像）・`PageNote`（静かな 1 行）・`PageBody`（段にしない中身＝取っている間の様子・まだ何も無い時の案内を、柱の中に置く時の余白）・`PageHero`（`title`・`note`・`notice`・`actions`・`picture`。入口のページの顔）。
- `LineList`・`LineRow`（`title`・`detail`・`hint`・`action`・`stack`・`off`・`note`・`onOpen`・`label`・`aside`）: 全体で 1 つの枠になり、行の間は細い線。行は `article`（名前は `title`、説明は `detail`＝いまの様子。読み上げと e2e が、これで行を探す）。`hint` は、様子の下の、うすい 1 行（押せない訳）。`stack` は、狭い画面で、名前と様子を上の段に、`action`（ボタン）を下の段に回す（ボタンが 2 つある行。ボタンは、段の幅を分け合う。`md` からは、行の右）。`stack="always"` は、広い画面でも下の段のまま（ボタンが 3 つある行・幅の決まったダイアログの中の行。家の音の行）。`note` は、行のすぐ下の知らせ（失敗の訳）。`onOpen` を渡すと、行の全部が 1 つのボタンになり、右に「進む」の印が出る（部屋の一覧の部屋・管理の端末とカメラと設定の項目）。読み上げの名前は `label`（無ければ、行の中身）で、`detail` が、その説明。名前は、1 行に収め、入らなければ「…」で切る。`aside` は、「進む」の印の手前に置く小さな物（部屋の画像＝`RoomThumb`）。`action`・`stack`・`note` は、一緒には使わない。`LineList` は、行を順に出す（`Stagger`）ので、行には、動かない行でも `key` を付ける。1 件ずつがカードになる `ListRow` とは、別の型。

### 絵

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `icons.tsx` | 44 個の `〇〇Icon` | 24px の線のアイコン |
| `Picture.tsx` | `Picture`・型 `PictureKind` | 部屋ではない物の絵（端末・照明・人・足す・削除など 20 種） |
| `RoomPicture.tsx` | `RoomPicture` | 部屋の絵（名前から 11 種のどれかを選ぶ） |
| `room-picture.ts` | `PICTURE_FILL`・`roomPictureKind`・型 `RoomPictureKind` | 絵の塗りの色と、部屋の名前から絵を選ぶ決まり |
| `room-picture.test.ts` | — | `roomPictureKind` の試験 |
| `RoomPhoto.tsx` | `RoomPhoto`・`RoomThumb` | 管理者が入れた、部屋の画像（`RoomThumb` は、クライアントの行に置く、小さな四角） |
| `WeatherPicture.tsx` | `WeatherPicture` | 天気の絵（8 種。晴れは、夜に月になる） |

### 動き・設定・道具

| ファイル | 出している物 | すること |
| --- | --- | --- |
| `motion.tsx` | `MotionRoot`・`Stagger`・`Item`・`Swap`・`Presence`・`PopIn`・`Glide`・`SlidingPill`・`Roll`・`SPRING`・`LEAVE`・`useReducedMotion` | React の動きの部品（`motion/react`） |
| `Segmented.tsx` | `Segmented` | 2〜4 つから 1 つを選ぶ、横並びの切り替え（名前が左、選ぶ所が右。選んだ方へ、印が滑る）。文字サイズ・画面の色・色合いが使う |
| `TextSize.tsx` | `TextSizeSwitch`・`applyStoredTextSize`・型 `TextSize` | 文字サイズ（標準・大） |
| `Theme.tsx` | `ThemeSwitch`・`PaletteSwitch`・`applyStoredTheme`・型 `ThemeChoice`・`Palette` | 画面の色（自動・明・暗）と、色合い（茶・紺・紫・灰） |
| `use-wide.ts` | `useWide`・`useRoomy` | 画面の広さを、JavaScript から見る |
| `use-tap-sound.ts` | `useTapSound` | 押した時の小さな音（キオスクだけ） |
| `cx.ts` | `cx` | class の名前をつなぐ（`false`・`null`・`undefined` は捨てる） |

値は、`ui/` の外の `apps/web/src/index.css`（920 行）にある。中は、上から順に: `@theme`（色・字・角丸・間隔・影・動き）→ `:root[data-theme="dark"]`（暗い時の色）→ `@layer base`（スクロールの棒・`html`・`body`・フォーカスの枠）→ `@layer components`（`.chunky`・`.tone-*`・`.shine`・`.pressable`・`.dialog-panel`）→ 動きを減らす設定 → `large-text:` と `page-gutter`。頭で `./calls/call.css`（通話の画面だけの動きと形）を読み込む。

## 外との約束

### `Button`（`Button.tsx`）

`<button>` の属性をそのまま受ける。`type` の既定は `"button"`（フォームを送るボタンは、`type="submit"` を書く）。

| prop | 値 | 意味 |
| --- | --- | --- |
| `variant` | `primary` | 黄（`.tone-sun`）。その面でいちばんしてほしい事。1 つの面に 1 つ |
| | `secondary`（既定） | 白（`.tone-surface`）。そのほかの操作（やめる・もう一度） |
| | `frame` | 骨組みの色（`.tone-frame`）。次へ進む・選ぶ |
| | `quiet` | 厚みの無い、細い枠のボタン。行の端の操作（変更） |
| | `danger` | 赤（`.tone-danger`）。「削除する」の確かめだけ |
| | `danger-quiet` | 厚みの無い、赤い字のボタン。削除へ進む入口 |
| | `lamp` | 灯りの色（`.tone-lamp`）。気づいてほしい状態の物。**いまは、`Button` としては使っていない**（通話の画面の丸いキー（`calls/call-parts.tsx` の `RoundKey`）は、止めてある時に、`chunky tone-lamp` を直に付けている） |
| | `answer`・`hangup` | 緑・赤。通話の「出る・入る」「切る・出ない」だけ（`calls/CallLayer.tsx`・`calls/call-parts.tsx`） |
| `size` | `md`（既定） | スマホ 3rem（`min-h-touch`）・広い画面 4rem（`md:min-h-touch-lg`） |
| | `lg` | どの幅でも 4rem |
| | `big` | その面の主役。スマホ 4rem・広い画面 5.5rem（`md:min-h-touch-xl`）。**中の `svg` の大きさも決める**（`size-7`、広い画面は `size-9`） |
| | `xl` | どの幅でも 5.5rem。通話の「出る」「切る」 |
| `block` | 真偽 | 幅いっぱい |
| `busy` | 真偽 | 返事を待つ間。押せなくして、`Spinner` を出す（`aria-busy`） |
| `shine` | 真偽 | 黄のボタンの上を、ときどき、つやが走る（`.shine`）。その画面の主役 1 つだけ。`disabled`・`busy` の間は出ない |

`primary`・`secondary`・`frame`・`danger`・`lamp`・`answer`・`hangup` は、厚みのあるボタン（`.chunky`。台の分だけ、下に margin を持つ）。`quiet`・`danger-quiet` は、平らなボタン（`.pressable`）。

使っている所の例: `kiosk/room/TabletCard.tsx`（`size="big"`。`honey` の時だけ `primary` で、ほかは `secondary`。`honey` は、`RoomScreen.tsx` が、その部屋で呼べるタブレットが 1 台だけの時の、その 1 台に付ける。黄を、面に 1 つにするため）・`client/manage/RoomDialog.tsx`（保存）・`client/Manage.tsx`（行の端の `quiet`）。`buttonClass` は `kiosk/Pair.tsx` と `kiosk/room/RoomScreen.tsx`。

### 面・行・カード

**`CARD`・`Card`・`Panel`（`Card.tsx`）**

- `CARD` = `rounded-lg border border-line bg-surface shadow-[var(--shadow-card)]`。下の縁は、うすい線だけ。厚い台は付けない（台は「押せる」の印なので）。
- `Card` は、`CARD` を付けた `<div>`。中の余白は、置く側が決める。**いま、`Card` そのものを使っている所は無い**（どこも、`CARD` を `cx` で足している）。
- `Panel`: `title`（必ず）・`titleId`・`icon`・`tone`（`band`｜`frame`。既定は `band`）・`footer`（下の、くぼみの色の欄）。使っているのは `kiosk/Pair.tsx` の「登録のしかた」だけ。

**`ListRow`（`ListRow.tsx`）** — 自分で `<li>`（`motion.tsx` の `Item`）を出すので、`<ul>`（ふつうは `<Stagger as="ul">`）の中に並べる。

| prop | 意味 |
| --- | --- |
| `title`（必ず） | 名前。部屋は `Plate` を渡す |
| `icon` | 左の印か、小さな絵 |
| `detail` | 様子の 1 言か、補足 |
| `badge` | 名前の横の印（「この端末」など）。幅が足りなければ、名前の下に回る。いまは、渡している所が無い |
| `action` | 右の操作 1 つ。`onOpen` がある時は、出ない。いまは、渡している所が無い（どの行も、`onOpen` か、操作なし） |
| `tone` | `well`（既定。カードの中に並べる、くぼみの色の行）｜`surface`（地の上に並べる、`CARD` の行） |
| `off` | できない物。形は同じで、印が薄く、`detail` がうすい字になる |
| `onOpen`・`label` | 渡すと、行の全部が 1 つの `<button>` になり、右に「進む」の印（`ChevronRightIcon`）が出る。`label` がボタンの名前、`detail` がその説明（`aria-describedby`） |

例: `kiosk/NowPanel.tsx`・`client/manage/AddDeviceDialog.tsx`。

**`ObjectCard`（`ObjectCard.tsx`）** — `<article>`。名前がカードの名前（`aria-labelledby`）、様子がカードの説明（`aria-describedby`）になる。e2e は、これを使って「カードの説明が『呼べる』」と確かめる。

| prop | 意味 |
| --- | --- |
| `nameId`・`statusId`（必ず） | 名前と様子の `id`（置く側が `useId()` で作る） |
| `name`（必ず） | 名前（2 行まで。`line-clamp-2`） |
| `picture`（必ず） | 絵。大きさは、窓の高さに対する割合で書く（`h-[60%] w-auto`）。窓の大きさは、この型が決める |
| `lit`（必ず） | つながっている・映せる。窓が `WARM_WELL` の色になる。消えている間は、絵が薄い。**点いた時に 1 度だけ絵が跳ねる**（最初から点いている時は、動かさない） |
| `status`（必ず） | 様子の 1 言（`StatusWord`） |
| `actions`（必ず） | 押す所。横に並ぶ |
| `note` | 押せない訳など、短い 1 行 |
| `alert` | 押した結果の、失敗の知らせ。出たら、見える所まで自分で送る（`scrollIntoView`） |
| `overlay` | 絵の上に重ねる物。**広い画面の窓にだけ出る** |
| `wide` | 広い画面（`lg` から）で、絵を左、言葉と押す所を右に並べる。その面に、物が 1 つだけの時 |
| `window` | 既定は `true`。`false` にすると、広い画面でも、絵を小さな印（6rem）のままにする |

形は、スマホが「左に 4.5rem の絵（`size-18`）・右に名前と様子・下の段に押す所」、広い画面（`md` から）が「上に高さ 14rem の絵の窓・下に名前・様子・押す所」。
例: `kiosk/room/TabletCard.tsx`・`kiosk/room/CameraCard.tsx`（`overlay` に、ファインダーの角）・`screens/PeopleList.tsx`（人の絵はどれも同じなので `window={false}`）。

**`ChoiceRow`（`ChoiceRow.tsx`）** — 本物の `<input>` を、見えないまま行に重ねてある。キーボードと読み上げは、ふつうのラジオ・チェックと同じ。

| prop | 意味 |
| --- | --- |
| `checked`・`onChoose`（必ず） | 選んであるか・選んだ時 |
| `as` | `li`（既定）｜`div`（`<ul>` の中に並べない時） |
| `type` | `radio`（既定）｜`checkbox` |
| `group` | ラジオの組の名前（`name`） |
| `label` | 入力の名前（読み上げる）。`detail` は、その説明になる |
| `title` | 見せる名前（`label` と違う時。部屋は表札） |
| `detail` | 名前の下の 1 言（様子・選べない訳） |
| `pictureOn` | `both`（既定）｜`kiosk`（絵を、キオスクだけに出す。名前から選んだ部屋の絵は、クライアントには置かない決まり） |
| `disabled` | 選べない。形は変えず、薄くする。訳は `detail` で言う |
| `picture`・`lit` | 小さな絵の窓（スマホ 3rem 角、広い画面 5rem×3.5rem）と、つながっている時の、あたたかい色 |
| `action` | 行の右の、選ぶのとは別の操作（「聞く」） |

例: `calls/StartCallDialog.tsx`（部屋を選ぶ）・`client/manage/HomeAssistantForm.tsx`（HA の機器を選ぶ）・`client/manage/QuakeSettingsDialog.tsx`。

**`ChoiceList`**（`as`: `div`（既定）｜`ul`・`columns`: `1`（既定）｜`2`・`className`・`children`）— `ChoiceRow` を並べる入れ物。キオスクは、行の間にすき間。クライアントは、すき間を無くし、隣どうしの線を重ねて、1 つの細い線の表にする（選んだ行の線は、上に出す）。`columns={2}` は、`sm` から 2 列。並びを動かす時（`Stagger`）は、同じ class を `choiceList(columns)` で取って、`Stagger` に渡す（`StartCallDialog`）。

**`Tile`（`Tile.tsx`）** — `label`・`picture`・`title`・`status`・`current`（縁を骨組みの色に）・`onOpen`。いまは使っていない。

**ホームの面（`HomeTile.tsx`）**

- `TILE` = `CARD`＋`flex h-full min-h-0 flex-col overflow-hidden [container-type:size]`。面の広さに合わせて、中身を出し分けるための入れ物（コンテナクエリ）。
- `TileHeading`（`icon`・`aside`・`children`）: 面の上の、うすい字の見出し。狭い面（幅 24rem まで）では `aside` を出さない。
- `TileNote`（`icon`・`title`・`children`）: まだ出せる物が無い時の、面の中身。
- `TILE_FOOT`: 区切りの線から下の class。
- `TileChoice`（`chosen`・`onChoose`・`shape`: `chip`｜`card`）: 面の中で、分野や日を選ぶ札（`aria-pressed`）。
- 例: `kiosk/home/WeatherWidget.tsx`・`NewsWidget.tsx`・`PhotoWidget.tsx`・`kiosk/NowPanel.tsx`。

### 知らせ

| 部品 | props | 使い所 |
| --- | --- | --- |
| `Notice` | `tone`: `info`（既定）｜`ok`｜`danger`、`picture`（丸い印の代わりの絵） | 面の中の 1〜2 行。`danger` は失敗だけで、`role="alert"` になる（ほかは `role="status"`）。「うまくいった」は緑でなく、はちみつ色（緑は、通話の「出る」のために空けてある） |
| `Callout` | `tone`: `sun`（してほしい事がある）｜`lamp`（いま起きている）、`badge`・`badgeMotion`、`title`・`titleId`、`big`、`status`、`detail`、`actions`、`stacked`、`as`（`div`｜`section`）、`role`・`aria-label`・`aria-labelledby` | 出られなかった呼び出し（`screens/MissedCalls.tsx`。`sun`）・続いている通話（`screens/OngoingCalls.tsx`。`lamp`）・つなぎ直している（`realtime/ConnectionNotice.tsx`。`lamp`）。スマホは、上に印と言葉・下に押す所。広い画面は、横に並ぶ（`stacked` で、縦のまま） |
| `BigNotice` | `picture`・`title`（その画面の `h1` になる）・`tone`: `plain`（既定。`CARD` の面）｜`warm`（うまくいった時。面を敷かない）・`action`・`footer`・`children` | 画面のまん中に 1 つ。`entry/Status.tsx`（「いまは使えません」）・`kiosk/Pair.tsx`（登録できた・期限切れ） |
| `EmptyState` | `title`（`h2`）・`picture`（無ければ、灯りの点いた家の絵）・`children`（短い 1 行）・`action` | 何も無い時。キオスクは、あたたかい色の窓の中で絵が浮き沈みするカード。クライアントは、細い線の箱に、左に小さな絵の升（高さ 3rem。窓の色・光の輪・浮き沈みは無い）、右に見出し・1 行・ボタン（左に寄せる。ダイアログの頭と同じ形）。`client/Manage.tsx`・`client/ClientApp.tsx`（部屋が無い時の案内）・`screens/PeopleList.tsx`・`kiosk/room/RoomScreen.tsx`・`kiosk/home/HomeBoard.tsx` |
| `useToast()` | 返る関数に、言葉を渡す: `toast("保存しました")` | 終わった事を、4 秒だけ。`ToastProvider` は `App.tsx` に 1 つ。管理のダイアログの全部（`client/manage/` の 11 個）と、`kiosk/Pair.tsx`・`sound-panel/SoundPanel.tsx`・`kiosk/use-sound-effect-receiver.ts` が使う |

`Callout` は、細い入れ物（幅 17rem まで）の中では、印を上に、言葉をまん中に寄せる（`@container`）。これが効くのは、先祖にコンテナ（`TILE` など）がある時だけ。

### 様子（`Status.tsx`・`StatusPill.tsx`・`Plate.tsx`）

| 部品 | props | 形 |
| --- | --- | --- |
| `StatusLamp` | `state`: `lit`（点いている）｜`off`（輪だけ）｜`dim`（分からない。うすい丸）、`breathe` | 字の大きさに合わせた丸（0.62em）。`breathe` は、点いている時だけ、光の輪が息をする（`animate-breathe`）。その面でいちばん見てほしい灯り 1 つだけ |
| `StatusWord` | `id`・`quiet`・`after`・`children` | 様子の 1 言。`id` が変わると、新しい言葉が、すぐに下から短く出る（`Swap`）。灯りと言葉は離れない（`whitespace-nowrap`）。`quiet` は、できない様子の、うすい字。`after` は、後ろに小さく添える物（「18:40 から」） |
| `StatusChip` | `tone`: `lamp`（通話中・呼び出し中・放送中）｜`plate`（この端末）、`icon`、`children` | 小さな札 |
| `SmallChip` | `icon`・`children` | 言葉の後ろに添える、白い小さな札（カメラの「首振り」・タブレットの「自動で出る」・音の「入れた音」）。クライアントでは、枠と地を付けず、絵と、うすい字だけ（四角いボタンの隣で、押せる物に見えるため） |
| `StatusPill` | `lit`・`aside`・`<button>` の属性 | 様子を 1 行で言う、押せる札。`lit` で、灯りが点いて息をする。右は `aside` か「進む」の印。使っているのは `kiosk/NowPanel.tsx` |
| `Plate` | `size`: `md`（既定）｜`lg`｜`hero`（部屋の面とカメラの面の、いちばん上の部屋の名前。`kiosk/room/RoomScreen.tsx`・`CameraScreen.tsx`。`Plate.tsx` の注釈は「ホームのいちばん上の面」のまま）｜`xl`（通話で、相手の部屋）、`lamp`: `lit`｜`unlit`｜`unknown`、`className` | 部屋の表札。**折れない**（長い名前は、札の中で「…」）。`lamp` を渡すと、名前の左に灯り（`Lamp`）が付く |
| `Lamp` | `state`: `PlateLamp` | 表札の灯り。点く時に、跳ねて、光の輪が 1 度だけ広がる。`Plate` の中でだけ使っている |
| `RoomName` | `size`・`lamp`・`className`（`Plate` と同じ） | 選ぶ行・ダイアログ・通話の画面に出す、部屋の名前。キオスクでは `Plate` そのもの、クライアントでは、板・角・影の無い、ふつうの太い字（クライアントの面には、表札を置かない決まり）。灯りは、どちらでも付く |

言葉そのものは `apps/web/src/status-words.ts` の `STATUS_WORDS`（呼べる・つながらない・分からない・ここ・この端末・端末なし・映せる・映せない・アプリが古い）。通話の様子は `calls/ongoing.ts` の `ACTIVITY_WORDS`。部品は、言葉を持たない。

### 入力（`Field.tsx`・`FieldGroup.tsx`・`CheckChips.tsx`・`PictureChoices.tsx`・`Board.tsx` の `BoardChoices`）

どの欄も、`label`（必ず）・`hint`（助けの 1 言）・`error`（誤り。枠が赤く太くなり、下に吹き出しが出て、1 度だけ左右に揺れる）を受ける。`id`・`aria-invalid`・`aria-describedby` は、部品が付ける。

| 部品 | 追加の props | 形 |
| --- | --- | --- |
| `TextField` | `<input>` の属性、`digits`（番号を入れる欄。大きい数字・`inputMode="numeric"`） | スマホ 3rem・広い画面 4rem の高さ。くぼみの色。選ぶと、枠が `frame` になり、うすい光の輪 |
| `CodeField` | `value`（必ず）・`length`（既定 6）・`<input>` の属性 | 1 桁ずつの札（半分の所で、すき間を広げる）。本物の入力は 1 つで、見えないまま札に重ねてある。**数字だけにする・桁数で切るのは、呼ぶ側の `onChange` がする**。使っているのは `client/manage/AddDeviceDialog.tsx`（登録の番号） |
| `SelectField` | `<select>` の属性、`children`（`<option>`） | 端末に備わった選び方を、そのまま使う |
| `SwitchField` | `checked`・`onChange`（`error` は無い） | 入・切のスイッチ（`role="switch"`）。みぞの中に「入」「切」の字。使っているのは `client/manage/DeviceDialog.tsx` |
| `FieldGroup` | `legend`（必ず。読み上げる）・`showLegend`・`hint`・`error`・`tone`: `well`（既定）｜`lamp`｜`plain` | `<fieldset>`。`plain` は面にしない（中に行やくぼみを並べる時。面を 3 段に重ねないため） |
| `CheckChips` | `label`・`hint`・`choices`（`{ id, name }` の並び）・`value`（`Set`）・`onChange` | いくつでも選べる札。使っているのは `client/manage/HomeSettingsDialog.tsx`（ニュースの分野） |
| `PictureChoices` | `label`（並びの名前。読み上げる）・`pictures`（`{ id, label, src }` の並び。`label` は「候補 1」）・`value`・`onChange`・`waiting`（待っている間の 1 言）・`cells`（待っている間の、空の升の数。既定 4） | 絵の候補の格子（2 列。升は 4:3。全体で 1 つの枠、升の間は細い線。平らで、角は立てる）。中は、本物のラジオボタン（矢印キーで動かせる）。絵は `<img>`。選んである升は、濃い縁と、角のチェックの印（絵の地は、明るい時も暗い時もクリームなので、縁は、どちらでも濃い `band` の色）。`waiting` がある間は、候補の代わりに、空の升と、まん中に、その 1 言（`role="status"`）と `Spinner`。候補が奇数の時は、最後に空の升。使っているのは `client/manage/RoomPictureStep.tsx`（部屋の絵の候補）。升 1 つは `ChoiceCell`（`name`・`label`・`description`＝読み上げだけの中身の言葉・`selected`・`onSelect`・`className`＝升の比）、待っている間の 1 言は `ChoiceWaiting`（`note`＝その下の小さな 1 行） |
| `BoardChoices`（`Board.tsx`） | `label`・`columns`・`rows`（盤のます目）・`choices`（`{ id, label, description, pieces }` の並び。`label` は「案 1」、`description` は物の名前と場所の言葉、`pieces` は `{ key, x, y, w, h, icon, name }`）・`value`・`onChange`・`waiting`・`waitingNote`（その下の小さな 1 行。「10 秒ほどかかります」） | 配置の案を、盤の小さな見本（`BoardPreview`。平らな板に、小さな印と名前。入らない名前は「…」。読み上げには出さない）にして並べる。升は盤と同じ 3:2。スマホは 1 列、`md` から 2 列、`lg` から 3 列（見本の中の名前が読める幅を保つ。作った側が決めた。2026-12-02）。升の間は細い線（升の周りの 1 本の線＝`ring`。案が列に足りない時も、空の升は置かない）。選んである升・ラジオボタンは `PictureChoices` と同じ（`ChoiceCell`）。`waiting` の間は、1 段ぶんの空の升（スマホ 1・`md` 2・`lg` 3）と、まん中に、その 1 言。使っているのは `client/manage/LayoutProposalStep.tsx`（ホームの配置の案） |

`Dialog` は、開いた時に、`data-autofocus` を付けた欄へ行く（`client/manage/RoomDialog.tsx`・`client/manage/AddDeviceDialog.tsx`）。

### ダイアログ（`Dialog.tsx`・`DialogFooter.tsx`）

| prop（`Dialog`） | 意味 |
| --- | --- |
| `title`・`onClose`（必ず） | 見出しと、閉じる時。**開け閉めは親が決める**（親が出している間だけ開く）。`onClose` は、閉じるボタン・Esc・外側（幕）を押した時に呼ばれる |
| `tone` | `band`（既定）｜`danger`（削除を確かめる時だけ。帯が赤） |
| `size` | `md`（既定。幅 36rem まで）｜`wide`（64rem まで。並べて見る物） |
| `away` | いったん引っ込める。中身と、入れかけの値は、そのまま持つ。`client/manage/QuakeSettingsDialog.tsx` が、地震情報の知らせを試しに出す間に使う |

- `DialogLead`（`picture`・`tone`: `plain`｜`danger`・`action`）: いちばん上の、絵と一言。クライアントでは、塗らずに、細い線の枠に、左の絵の升と、右の言葉の升。`action` は、一言の右に置くボタン（同じ事を、別のやり方でする時。`sm` から右の升、スマホは下の段。クライアントでは、細い線で区切る）。使っているのは `client/manage/HomeLayoutDialog.tsx`（「配置の案を作る」。盤の下に段を足すと、1280×800 で「保存する」が送らないと見えなくなるので、頭に置いた。作った側が決めた。2026-12-02）。
- `DialogBar`（`lead`・`note`・`live`・`children`）: 中の道具の段。左に、いまの数かしていること（「いま 3 枚」「1 枚を選んでいます」）と、うすい添え書き、右にボタン。入りきらなければ、ボタンが下の段へ。`live` は、変わるたびに読み上げる。使っているのは `client/manage/HomePhotosDialog.tsx`。
- `DialogNote`（`icon`・`boxed`・`status`・`children`）: 小さな、うすい字の添え書き。`status` は、いま起きた事を読み上げる所（空でも高さを取る。ホームの配置の盤の下）。`boxed` は、まだ何も無い所の点線の枠（写真が無い時）。
- `DialogRow`: ボタンや札を、横に並べる（入りきらなければ、次の段へ）。
- `DialogActions`: 下のボタンの列。スマホは縦に積み（主なボタンが上）、`sm` から横（`flex-row-reverse`。**主なボタンを先に書く**と、右に来る）。
- `DialogFooter`: 中身を送っても、下に付いたままの段（`sticky`）。置くのは、主役のボタンと「やめる」まで。使っているのは `calls/StartCallDialog.tsx`。
- クライアントの形: 枠は角を立て、影を付けない（細い線だけ）。見出しは帯にせず、面と同じ地に字と下の細い線（削除の確かめ＝`tone="danger"` だけは、赤い帯のまま）。スマホの、つまみの印は出さない。

### 画面の枠・行き先（`Shell.tsx`・`Rail.tsx`）

- `Shell`（`aside`・`bottom`・`className`）: 行き先の無い画面の枠。上に、レールと同じ色の帯（`Wordmark` と `aside`。出る時に、のれんが下りる `animate-curtain`）、中身、下の帯（`bottom`）。使うのは `kiosk/Pair.tsx`・`entry/Status.tsx`（ログインの画面は、`WebFrame`）。
- `AppShell`（`rail`・`fit`・`page`）: 「のれん＋まど」（キオスクの枠）。高さは `h-dvh` で、**ページは送らず、`<main>` だけが送る**。どの幅でも、左に `rail`（下のタブは、2026-12-02 に無くした。`ui/BottomTabs.tsx` も消した）。枠は、768px（`md` の境目と同じ。px で書く: rem で書くと、文字サイズ「大」の時に、縦に置いたタブレットの幅を越える）より狭くならず、それより狭い画面では、枠ごと横に送れる。`fit` は、中身を見えている広さに収める（送らない。ホームの配置）。`page` が変わると、中身が出直す（`key`。`animate-page`）。地震情報の帯が出ている間は、その高さ（`--alert-space`。`alerts/AlertProvider.tsx` が根に入れる）の分だけ、全体を下げる。使うのは `kiosk/KioskApp.tsx`（クライアントは、`WebShell`）。
- `Rail`（`label`・`footer`）と `RailItem`（`name`・`icon`・`status`・`selected`・`off`・`size`: `sm`｜`md`・`onSelect`）: 選んだ項目は、地の色になって右の中身とつながり、名前が表札の色になる。選び直すと、その形が滑って移る。`off` は、つながらない部屋（点線の縁）。`RailButton` は、下の「その他」。`RailChip`（`tone`: `lamp`｜`plate`）と `RailLamp`（`state`: `lit`｜`off`）は、様子の行に置く。
- レールは、選んである物に `aria-current="page"` を付ける。組み立てるのは `kiosk/KioskNav.tsx` だけ（キオスクの物。クライアントの行き先は `TopBar`）。行き先の中身は [両方が使う面](screens.md)。

### 絵

- **`icons.tsx`** — どれも `className` だけを受ける。既定は `size-6 shrink-0`。**`className` を渡すと既定が消える**ので、大きさも一緒に書く（`className="size-7 shrink-0"`）。線の太さ 2.2・丸い端。`aria-hidden`（読み上げない）。
  - 行き先・物: `HomeIcon`・`RoomsIcon`・`PeopleIcon`・`GearIcon`（管理）・`MoreIcon`（その他）・`TabletIcon`（`screen`: `lit`｜`off`｜`unknown`）・`BoardIcon`（配置）・`NewsIcon`・`WeatherIcon`・`ImageIcon`・`ClockIcon`・`PinIcon`（ここ）
  - 通話・音・カメラ: `PhoneIcon`・`PhoneDownIcon`・`MicIcon`（`off`）・`CameraIcon`（`off`）・`MegaphoneIcon`（放送）・`SpeakerIcon`・`SpeakerOffIcon`・`PlayIcon`・`StopIcon`・`PulseIcon`（いまの様子）・`PanTiltIcon`（首振り）・`RecenterIcon`（元の向き）
  - 照明・スイッチ: `LightIcon`（電球。照明の「点ける」「消す」）・`PowerIcon`（電源の印。スイッチの「入れる」「切る」）
  - 操作: `PencilIcon`（変更）・`PlusIcon`・`TrashIcon`・`CloseIcon`・`CheckIcon`・`RetryIcon`・`LogoutIcon`・`GripIcon`（つかんで動かす）・`ResizeIcon`（大きさを変える角）・`ExpandIcon`（広げる）
  - 向き: `ChevronRightIcon`・`ChevronLeftIcon`・`ChevronUpIcon`・`ChevronDownIcon`
  - 知らせ: `AlertIcon`・`InfoIcon`（丸つき）・`BangIcon`・`InfoMarkIcon`（「！」「i」だけ。丸い地の上に置く時）
- **`Picture`**（`kind`・`lit`（既定 `true`）・`className`）— 80×64 の線画。`kind` は `devices`・`tablet`・`tablet-code`・`tablet-done`・`tablet-expired`・`tablet-add`・`camera`・`light`（吊るした照明）・`switch`（壁のスイッチ）・`home-devices`・`phone-code`・`person`・`room-add`・`server`・`bell`・`board`・`sky`・`photo`・`quake`・`bin`。`lit` で、絵の中の灯りの所（画面・印）が、はちみつ色に点く（`light` は、`lit` の時だけ、光の線も描く）。
- **`RoomPicture`**（`name`・`lit`（既定 `false`）・`className`）— 部屋の名前から、絵を選ぶ（下の「動き」）。
- **`RoomPhoto`**（`src`・`lit`・`className`）— 入れ物をいっぱいに埋める（`absolute inset-0`・`object-cover`）。**入れ物の側に `relative` と `overflow-hidden` が要る**。`lit` でない時は薄くなる。**`RoomThumb`**（`src`）は、その入れ物まで付けた、小さな四角（3rem。細い線の枠）。クライアントの、線で区切る一覧の行（`LineRow` の `aside`）と、管理の部屋の見出しの右（`PageCell` の `picture`）に置く。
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
| `SlidingPill`（`group`） | 選んである印。同じ `group` の印を 1 つだけ出しておくと、選び直した時に、前の所から滑って移る（`layoutId`）。`Rail`・`Tabs`・`TextSizeSwitch`・`ThemeSwitch` |
| `Roll`（`value`） | 数字が 1 字ずつ、めくれて変わる。`tabular-nums` の書体で使う。読み上げには出さない |
| `SPRING` | `snap`（場所が移る）・`bounce`（跳ねて出る）・`soft`（ゆっくり落ち着く） |
| `LEAVE` | 消える時（0.14 秒・跳ねない） |
| `useReducedMotion` | `motion/react` の物を、そのまま出している（いまは、使っている所が無い） |

### 設定と道具

- `TextSizeSwitch`・`ThemeSwitch`・`PaletteSwitch`: どれも `role="radiogroup"`（形は `Segmented`）。名前は「文字サイズ」「画面の色」「色合い」、選ぶ物は「標準・大」「自動・明・暗」「茶・紺・紫・灰」（e2e は、この名前で探す）。色合いの選ぶ所には、見本の丸（半分が濃い色、半分が薄い色）と、色の名前の両方を出す（色だけで伝えない）。
- `applyStoredTextSize()`・`applyStoredTheme()`: `main.tsx` が、最初の描画の前に 1 度ずつ呼ぶ。
- `useRoomy()`: `(min-width: 64rem) and (min-height: 36rem)`。ホームの配置を、送らずに 1 画面に収められる広さか。`client/ClientApp.tsx`・`kiosk/KioskApp.tsx` が、`AppShell` の `fit` を決めるのに使う。`useWide()`（`(min-width: 64rem)`）は、いまは使っていない。
- `useTapSound(enabled)`: `document` の `click` を 1 か所で聞き（capture）、押せる物（`button`・`a[href]`・`select`・`summary`・チェック・ラジオ・ファイルの入力・`[role="button"]`・`[data-pressable]`）を押した時に、`playUiSound("tap")` を鳴らす。`role="tab"` は `"tab"` の音。押せなくしてある物（`:disabled`・`aria-disabled="true"`）は鳴らさない。呼んでいるのは `kiosk/KioskApp.tsx` だけ（端末の設定 `tapSound` が入で、通話の途中でない間だけ）。クライアント（スマホ・パソコン）では、鳴らさない（利用者が決めた。2026-12-01）。
- `AppBuild`: タブレットのアプリの版（`appBuild`）と「つなぐ先を変える」（`canOpenAppSettings` の時）。ブラウザでは、何も出さない。`kiosk/MoreDialog.tsx`・`kiosk/Pair.tsx`・`client/Settings.tsx`。

### `index.css` の値

Tailwind の既定の色・字の大きさ・角丸・影は、`--color-*: initial` などで**消してある**。ここに無い名前（`bg-blue-500`・`rounded-2xl`・`shadow-md`・`text-xs`）は、class にならない。

**色**（役目つき。右の 2 列は、明るい時・暗い時の値）

| 名前（`--color-…`） | 役目 | 明 | 暗 |
| --- | --- | --- | --- |
| `ground`・`ground-deep` | 画面の地（クリーム）と、地の上の一段へこんだ所 | `#fff8ec`・`#f4e6d2` | `#1e1914`・`#15110d` |
| `surface` | 地の上に載る面（カード・ダイアログ・入力欄） | `#ffffff` | `#2b231b` |
| `well` | 面の中の、一段へこんだ所（絵の窓・行） | `#f4e6d2` | `#15110d` |
| `ink`・`ink-soft` | 字（ココア）と、うすい字 | `#2b2119`・`#6e5646` | `#f6ebda`・`#cdbba4` |
| `line`・`line-strong` | 区切り・カードの縁・入力欄の枠 | `#eadbc6`・`#a08670` | `#4d4134`・`#8a7660` |
| `frame`・`frame-deep`・`on-frame`・`frame-ink`・`frame-wash` | **骨組み**: 選んである物・次へ進む・入力の枠。`frame` は塗り、`frame-deep` は台、`frame-ink` は面の上の字、`frame-wash` は選んだ行の地 | `#3d2b1f` ほか（ココア） | `#f6ebda` ほか（クリーム） |
| `band`・`on-band` | 面の見出しの帯・下の知らせ | `#3d2b1f`・`#fff8ec` | `#15110d`・`#f6ebda` |
| `plate`・`on-plate` | **表札**（部屋の名前） | `#3d2b1f`・`#fff8ec` | `#f6ebda`・`#2a1c0e` |
| `key`・`key-low`・`key-edge`・`key-ledge` | ふつうの押す所（白いボタン）の面・縁・台 | `#ffffff` ほか | `#3a3026` ほか |
| `rail`・`rail-item`・`rail-edge`・`rail-ledge`・`on-rail`・`on-rail-soft`・`rail-off`・`rail-off-line` | **レール**（のれん）と、その項目・つながらない項目 | `#3d2b1f` ほか | `#15110d` ほか |
| `sun`・`sun-light`・`sun-deep`・`on-sun`・`sun-wash` | **黄（はちみつ）**: その面でいちばんしてほしい事。1 つの面に 1 つ | `#f5b83d` ほか | 同じ（`sun-wash` だけ `#45311b`） |
| `lamp`・`on-lamp`・`lamp-wash` | **灯りの橙**: つながっている・点いている・いま起きている | `#ff9416` ほか | 同じ（`lamp-wash` だけ `#43301a`） |
| `danger`・`danger-deep`・`on-danger`・`danger-wash` | **赤**: 削除・失敗の知らせ | `#c2362f` ほか | `#ff8f7a` ほか |
| `answer`・`answer-deep`・`on-answer` | **緑**: 通話に出る・入るだけ | `#1e7f45` ほか | `#3dba6e` ほか |
| `hangup`・`hangup-deep`・`on-hangup` | **赤**: 通話を切る・出ないだけ | `#d33f3a` ほか | 同じ |
| `focus` | キーボードで動かした時の枠 | `#1e1914` | `#f5b83d` |
| `night`・`on-night` | 暗くしている間の、真っ黒な画面と時計の字。明暗で変わらない | `#000000`・`#a8957e` | 同じ |
| `scrim` | ダイアログの後ろの幕 | `rgb(43 33 25 / 0.55)` | `rgb(0 0 0 / 0.7)` |
| `ledge-shade`・`ledge-haze`・`raised-shade` | 影の色（下の「影」） | — | — |

`on-〇〇` は、「〇〇 の地の上の字」。色だけで伝えず、言葉か形も添える。

**字**

- 書体: `--font-sans` と `--font-display` は、どちらも「M PLUS Rounded 1c」（丸ゴシック）から始まる同じ並び。字のファイルは、`main.tsx` が `@fontsource/m-plus-rounded-1c` の 500・700・800 を読み込む（外からは読まない）。本文は 500、見出し・ボタン・表札・数字は `font-display font-extrabold`（800）。
- 大きさ（およそ 1.25 倍ずつ。行間つき）: `text-sm` 0.9375rem／`text-base` 1.0625rem／`text-lg` 1.25rem／`text-xl` 1.5rem／`text-2xl` 1.875rem／`text-3xl` 2.5rem／`text-4xl` 3.5rem／`text-5xl` 5rem／`text-6xl` 7.5rem（ホームの大きな時計）。**`text-xs` は無い**（`text-sm` より小さくしない）。
- `body`: `line-break: strict`・`word-break: auto-phrase`（日本語を、文節の切れ目で折る。対応している環境だけ）・`overflow-wrap: anywhere`。`h1`〜`h3` は `text-wrap: balance`、`p` は `text-wrap: pretty`。

**角丸**: `rounded-sm` 0.75rem（小さい印・入力欄）／`rounded-md` 1.25rem（くぼみ・知らせ・レールの項目）／`rounded-lg` 2.25rem（カード）／`rounded-xl` 2.5rem（ダイアログ）／`rounded-full`（ボタン・灯り）。

**間隔**（`--spacing-…`。`min-h-touch`・`size-touch`・`min-h-bar`・`w-rail` のように使う）

| 名前 | 値 | 使い所 |
| --- | --- | --- |
| `touch` | 3rem | 指で押す物の、いちばん小さい高さ（48px） |
| `touch-lg` | 4rem | 広い画面の押す所 |
| `touch-xl` | 5.5rem | 壁のタブレットで、離れた所から押す物（出る・切る・その面の主役） |
| `bar` | 4.5rem | 上の帯の高さ |
| `rail` | 15.5rem | レールの幅 |

**影**

| 名前 | 使い所 |
| --- | --- |
| `--shadow-card` | カードの下の縁（うすい線） |
| `--shadow-ledge` | 押せる面の台（厚み） |
| `--shadow-ledge-frame`・`--shadow-ledge-sun`・`--shadow-ledge-plate` | 骨組みの色の札・黄の丸い印・登録の番号の 1 桁、の台 |
| `--shadow-raised` | 浮いている物（ダイアログ・下の知らせ） |
| `--shadow-knob` | スイッチのつまみ |

**動き（`animate-*`）**

| class | 動き | くり返す | 使っている所 |
| --- | --- | --- | --- |
| `animate-rise`・`animate-fade`・`animate-pop` | 下から出る・現れる・跳ねて出る | — | あちこち |
| `animate-swap`・`animate-roll`・`animate-slide` | 言葉・数字・面が入れ替わる（`--slide-from` が 1 なら右から、-1 なら左から） | — | `motion.tsx`・`Field.tsx`・`Tabs.tsx`・`kiosk/room/CameraScreen.tsx` |
| `animate-hop` | その場で 1 度だけ跳ねる（点いた灯り・選んだ印） | — | `ObjectCard`・`ChoiceRow`・`Notice`・`Wordmark` ほか |
| `animate-wiggle` | 左右に 1 度だけ揺れる（入力の誤り・気づいてほしい印） | — | `FieldError`・`screens/MissedCalls.tsx` |
| `animate-drop` | 上から落ちて、はまる（登録の番号。`animation-delay` でずらす） | — | `kiosk/Pair.tsx` |
| `animate-confetti` | 紙ふぶきの 1 枚（`--dx`・`--dy`・`--turn` を渡す） | — | `kiosk/Pair.tsx`・`sound-panel/SoundPanel.tsx` |
| `animate-countdown` | 残りの時間の線が、左へ縮む（長さは `animation-duration`） | — | `Toast`・`kiosk/Pair.tsx` |
| `animate-curtain` | のれんが、上から下りて止まる | — | `Shell`・`calls/call-parts.tsx` |
| `animate-page` | 行き先を選んだ時、中身が下からふわっと出る | — | `AppShell` |
| `animate-spring-in` | ホームの面が、順に、ばねで出る | — | `kiosk/home/HomeBoard.tsx` |
| `animate-photo-in` | 写真が、少し寄った所から、ゆっくり現れる | — | `kiosk/home/PhotoWidget.tsx` |
| `animate-nudge` | 押した向きへ少し寄って、戻る（`--nudge-x`・`--nudge-y`） | — | `cameras/PanTiltPad.tsx` |
| `animate-breathe` | 灯りの光の輪が、息をする | ○ | `StatusLamp`・`calls/call-parts.tsx`・`cameras/CameraView.tsx` |
| `animate-sway` | のれんが、ゆっくり揺れる | ○ | `calls/call-parts.tsx`（呼ばれた時の画面） |
| `animate-shine` | つやが走る（`.shine` が使う。`<Button shine>`） | ○ | `Button` |
| `animate-voice`・`animate-ring` | 声・電波（明滅・輪が広がって消える） | ○ | `client/Login.tsx`・`kiosk/Pair.tsx`・`entry/Status.tsx` ほか |
| `animate-blink` | ゆっくり点滅（時計の「:」・入力の棒） | ○ | `kiosk/home/ClockWidget.tsx`・`CodeField` |
| `animate-bob` | ゆっくり浮き沈み（絵の中の、生きている物） | ○ | `EmptyState`・`kiosk/home/WeatherWidget.tsx` |
| `animate-wait` | 3 つの点が順に跳ねる | ○ | `WaitingDots` |
| `animate-drift` | 背景が、ゆっくり漂う | ○ | `Hero`（使っていない） |
| `animate-develop` | 写真が、ゆっくり現れる | — | 決めてあるだけで、使っている所が無い（`animate-photo-in` が代わり） |
| `animate-spin` | 回る（Tailwind の既定の物。`--animate-*` は消していない） | ○ | `Spinner` |

ばねの曲線は `--ease-spring`（行きすぎてから戻る）と `--ease-settle`。

**部品の class（`@layer components`）**

- `.chunky`: 厚みのある押す所。面（`::after`）が台（`::before`）の上に載っていて、押すと台へ沈み、離すと跳ねて戻る。台の厚みは `--depth`。色は `.tone-surface`・`.tone-sun`・`.tone-frame`・`.tone-answer`・`.tone-hangup`・`.tone-danger`・`.tone-lamp` が、`--face`・`--face-low`・`--ledge`・`--edge`・`--gloss` を決める。`:disabled` と `aria-disabled="true"` は、薄くして押せなくする。`Button` のほか、`Choice`・`Tile`・`Tabs`、`sound-panel/SoundPanel.tsx`・`calls/call-parts.tsx` が直に付けている。
- `.pressable`: 厚みの無い押す所。押している間、少し縮む（`scale(0.96)`）。
- `.dialog-panel`: ダイアログの出入り（下の「動き」）。
- `large-text:`（`@custom-variant`）: 文字サイズ「大」の時だけ効く。
- `page-gutter`（`@utility`）: 画面の左右の余白（`clamp(1rem, 2.4vw, 2rem)`。ノッチより内側）。`Shell`・`AppShell` と、通話・地震の知らせの面が使う。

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
6. 色は、`:root[data-theme="dark"]` が、`@theme` の変数（`--color-…`）を上書きして入れ替わる。形（角丸・大きさ・影の形）は、明るい時と同じ。押す所の上の縁の光（`--key-shine`）だけ、暗い時は弱くする。

切り替えを置いてあるのは、キオスクの「その他」（`kiosk/MoreDialog.tsx`）と、クライアントの「設定」（`client/Settings.tsx`）。ログインの画面（`WebFrame` の下の帯）と登録の画面（`Shell` の下の帯）には、文字サイズだけがある。

### 色合い（茶・紺・紫・灰）

2026-12-01 に、利用者が「配色のテーマを、何パターンか選べるようにしたい」と言い、足した。明・暗とは別に選ぶ（どの色合いにも、明と暗がある）。

1. 選んだ物は `localStorage` の `comu.palette`（`cocoa`｜`navy`｜`plum`｜`gray`）。ブラウザ（タブレットのアプリでは端末）ごとに覚える。サーバーには置かない。
2. 茶（`cocoa`）が初めの物で、`html` に何も付けない。ほかの時は `html[data-palette]` に名前が入る（`index.html` の頭の script が、最初に描く前に当て、`applyStoredTheme()` がもう 1 度当てる）。
3. 色は `apps/web/src/palettes.css`（`index.css` が読み込む）。`:root[data-palette="navy"]:not([data-theme="dark"])` と `:root[data-palette="navy"][data-theme="dark"]` が、茶の色の変数を上書きする。
4. **`palettes.css` は、手で書かない。**`apps/web/scripts/palettes.ts` が、茶の色（`index.css` の `@theme` と、暗い時の塗り替え）から作る（`bun run --filter '@comu/web' palettes`）。茶の色の 1 つずつを OKLCH に直し、**明るさはそのまま**、色相と彩度だけを替える。明るさが同じなので、字と地の明るさの差（読みやすさ）は、茶と同じに保たれる。茶を変えた時・色合いを足す時（道具の `PALETTES` に 1 行）は、作り直す。
5. **役目の色は、替えない**: 黄（`sun`）・灯りの橙（`lamp`）・赤（`danger`・`hangup`）・緑（`answer`）と、その薄い地、夜の画面（`night`）。暗い時の、押す所の輪（`focus`）も、黄のまま。緑や赤の色合いを作らないのも、同じ訳（「出る」の緑・「切る」の赤と紛れる）。
6. 見本の丸の色（`--palette-<名前>-deep`・`-pale`・`-edge`）は、`palettes.css` の `:root` にある（いまの色合いが何でも、同じ色で出すため）。
7. `<meta name="theme-color">` は、いまの地の色（`--color-ground` の値）を読んで合わせる。

### クライアントの見た目（`html[data-side="client"]`。`src/client.css`）

クライアント（`/ui`）は、「ふつうの Web」の形にする（利用者が頼んだ。2026-12-01。手本は mistral.ai）: 平ら・四角・細い線の格子・角のあるゴシック・控えめな動き。**部品は、キオスクと同じ物**。形だけを、次の 3 つで変える。

1. **印**: `client/ClientSide.tsx` が、出ている間、`html` に `data-side="client"` を付ける（`index.html` も、道が `/ui` の時に、最初の描画の前に付ける）。キオスク（`/kiosk`）には、付かない。
2. **変数の塗り替え**（`src/client.css`。レイヤーに入れず、Tailwind の utilities より後に効かせる）:

| 変数 | クライアントでの値 | 効く所 |
| --- | --- | --- |
| `--font-sans`・`--font-display` | M PLUS 1p（角のあるゴシック。丸ゴシックの兄弟で、字の幅が同じ。`@fontsource/m-plus-1p` の 400・500・700 を、`main.tsx` が読む） | 全部の字 |
| `--font-weight-extrabold`・`--font-weight-bold` | 700・500（本文は 400） | `font-extrabold`・`font-bold` |
| `--radius-sm`〜`--radius-xl`・`--radius-full` | 0.125〜0.375rem・0 | 角。`rounded-full` は、四角になる（灯り・印・名札も） |
| `--color-ledge-shade`・`--color-ledge-haze` | 透明 | カードの下の縁・台の影 |
| `--ease-spring`・`--animate-hop`・`--animate-breathe`・`--animate-shine` | 弾まない曲線・無し | 跳ねる・息をする・つやが走る動き |
| `--spacing-bar` | 3.5rem | 上の帯の高さ |
| `--spacing-touch-lg`・`--spacing-touch-xl`・`--text-lg`〜`--text-4xl`（`md` から） | 3rem・3.5rem・1 段小さい字 | パソコンでは、押す所を 48px、字を 1 段小さく（壁のタブレットほど、大きくしない） |

3. **押す所（`.chunky`）の形**（同じ `src/client.css`）: 台（`::before`）と、つやを無くし、面（`::after`）を、平らな塗りと 1px の縁にする。押している間は、沈めずに、少し暗くする。

| 色（`tone-*`） | クライアントでの形 |
| --- | --- |
| `tone-surface`（白） | 細い線の枠。指すと、骨組みの色で塗りつぶす（字は、その上の色） |
| `tone-sun`（いちばんしてほしい事） | 骨組みの色の塗りつぶしに、左の端の黄の帯（黄の役目は、同じ） |
| `tone-frame`・`tone-answer`・`tone-hangup`・`tone-danger` | 塗りつぶし |
| `tone-lamp` | 灯りの薄い色の面に、灯りの色の縁 |

部品の中で、形を少しだけ変える時は、`client:` の class を使う（`index.css` の `@custom-variant client`。例: `Plate` の `client:rounded-none`・`Button` の `quiet` の `client:border`）。色（役目の色・色合い・明暗）は、変えない。

4. **部品ごとの、クライアントの形**（どれも、部品の中の `client:` の class。2026-12-02 に、ダイアログと通話の画面と案内を、そろえた）:

| 部品 | クライアントでの形 |
| --- | --- |
| `Dialog`・`DialogLead` | 見出しは帯にしない（面の地に、字と下の線）。頭は、細い線の枠に、絵の升と言葉の升 |
| `TextField`・`SelectField`・`FieldGroup` | 欄は、角の立った細い線の枠に、面の色。組は、塗らずに細い線の枠（見出しは太字） |
| `ChoiceRow`（`ChoiceList` の中） | 1 つの細い線の表。選んだ行は、骨組みの色の縁。名前から選んだ部屋の絵は出さない（`pictureOn="kiosk"`） |
| `RoomName` | 板の無い、ふつうの太い字 |
| `EmptyState` | 細い線の箱に、左に小さな絵の升・右に一言（浮き沈み・窓の色・光の輪は無い） |
| 通話の画面（`calls/`） | のれんの布・皿の輪・「出る」の光は出さない。名札は、ふつうの字。皿は、白い縁の無い、細い線の四角。上の段と下の段は、細い線で区切る。キーと「切る」は、ふつうの大きさ（高さ 3.5rem）。詳しくは [通話](calls.md) の「通話の画面」 |

### 文字サイズ

1. 選んだ物は `localStorage` の `comu.textSize`（`large` か `standard`。選んだ事が無ければ、何も無く、標準になる）。読めないブラウザでは、覚えないだけ。
2. `applyStoredTextSize()`（`main.tsx`）と `TextSizeSwitch` が、「大」の時だけ `html` に `data-text-size="large"` を付ける（標準の時は、属性を外す）。
3. `index.css` の `html[data-text-size="large"] { font-size: 120% }` が、根の字を 1.2 倍にする。大きさは全部 rem で書いてあるので、字・ボタン・余白が、同じ割合で大きくなる。
4. **画面の幅で分ける `sm:`・`md:` は、字の大きさが変わっても、同じ幅で切り替わる**。だから、狭い画面で「大」にした時の詰まりは、`large-text:` で直す（いま使っているのは `TopBar.tsx`・`client/Login.tsx`・`client/Manage.tsx`・`kiosk/room/RoomScreen.tsx`・`calls/CallLayer.tsx`）。

### ダイアログの開け閉め

1. 親が `{開いている && <Dialog …>}` を、`<Presence>` で包んで出す。
2. `Dialog` は、出た時に `showModal()` する（後ろは押せない）。`data-autofocus` の欄があれば、初めの 1 度だけ、そこへ行く。
3. スマホ（`sm` より狭い）では、下から出るシート（`sheet-in`）。`sm`（40rem）からは、まん中に跳ねて出る（`pop`）。高さは `92dvh` まで。
4. 見出しの帯は動かさず、中身（`overflow-y-auto`）だけが送る。スクロールの棒が、帯や角の丸みにかからない。`title` が変わった時（同じダイアログの中で、次の手順へ進んだ・戻った時。部屋の変更 → 削除の確かめ・絵を作る所）は、中身を、頭から見せ直す（送った所が、残らないように）。
5. Esc（`onCancel`）・閉じるボタン・外側（幕）で、`onClose` が呼ばれる。親が消すと、`data-closing` が付いて、短く引っ込み（140ms。`CLOSE_MS` と `index.css` を合わせてある）、それから本当に消える（`usePresence`）。
6. `away` が `true` の間は `close()` し、`false` に戻すと、また `showModal()` する。中身は消えない。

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

- CSS: `@media (prefers-reduced-motion: reduce)` が、全部の `animation` を止める。出入りの動き（`animate-rise`・`animate-page`・`animate-pop`・`.dialog-panel` など）だけ、短いフェードに置き換える。`transition` は、色と opacity だけにする。押した時は、沈ませずに、薄くする。この決まりは、レイヤーの外に書いてあるので、Tailwind のユーティリティより強い。
- React: `MotionRoot` の `reducedMotion="user"` が、同じ設定を見て、位置の動きを止める。

## 決まりと、その訳

- **見た目は 2 つ（キオスクと、クライアント）。部品は 1 つ。** クライアントの形は、`src/client.css` の変数と、部品の中の `client:` の class で変える。クライアントのために、同じ働きの部品を、もう 1 つ作らない（型が増えると、また統一が崩れる）。クライアントにしか無い型（上の帯・面を組む部品・線で区切る一覧）は、`TopBar.tsx`・`WebPage.tsx`・`LineList.tsx`。
- **どの見た目でも丸い物は、`rounded-[50%]` と書く。** `rounded-full` は、クライアントでは四角になる（`Spinner` の輪が、その例）。

- **見た目は `ui/` に、画面は並べるだけ。** 画面のファイルに書いてよいのは、並べ方（`flex`・`grid`・`gap`・幅・順番・出す／隠す）だけ。色・角丸・影・枠・字の大きさ・太さを書きたくなったら、型が足りない合図。`ui/` に足すか、部品の props にする。足した・変えた時は、[patterns.md](../../.claude/skills/comu-screen/references/patterns.md) も直す（表が古いと、次の人が、また別の形を作る）。作る順番は、スキル `comu-screen` の `SKILL.md`。
- **色は、役目で選ぶ。** 黄は 1 つの面に 1 つ。緑は通話に出る・入るだけ。赤は切る・出ない・削除だけ。灯りの橙は、つながっている・いま起きている。「うまくいった」は緑にしない（`Notice` の `ok` と `Toast` は、はちみつ色）。訳: 高齢の人が、色の意味を 1 度覚えれば、どの画面でも同じに読める。
- **`@theme` に無い値は、書かない。** Tailwind の既定の色などは消してあるので、書いても効かない。
- **影は、`shadow-[var(--shadow-card)]` のように、変数を直に書く。** Tailwind は、影の値を、使う所へ書き写す。`Card.tsx` の注釈は、「`shadow-card` と書くと、明るい時の値が書き込まれ、暗い時の値に替わらない」としている。`CARD`・`StatusPill`（`--shadow-card`）と `Dialog`・`Toast`（`--shadow-raised`）が、この書き方。暗い時に替わるのは、影の**色**の変数（`--color-ledge-shade`・`--color-ledge-haze`・`--color-raised-shade`）で、影の形は、明るい時と同じ。一方、`shadow-knob`（`Field.tsx`）・`shadow-ledge-frame`（`Choice.tsx`・`Tabs.tsx`）・`shadow-ledge-sun`（`Choice.tsx`・`Toast.tsx`）は、ふつうの class のまま書いてある。この書き方で、暗い時に色が替わるかは、未確認（写真で確かめていない）。新しく書く時は、変数を直に書く方に揃える。
- **絵の窓の地は `WARM_WELL`。** `sun-wash` は、暗い時に緑がかって見えるので、絵の窓には使わない（`Card.tsx` の注釈）。
- **大きさは rem。** 「文字サイズ」が、根の字を変える。灯り・札・表札の中は em（字に合わせて大きくなる）。
- **押す所の高さ**: スマホ 3rem 以上、広い画面 4rem 以上、主役は 5.5rem。`Button` の `size` が、これを守る。押せない時も、ボタンは同じ所に置いたまま押せなくし、訳を言葉で言う（`ObjectCard` の `note`・`ChoiceRow` と `ListRow` の `detail`）。
- **表札（`Plate`）は、部屋の名前にだけ使う。** 文の途中に置かない。折れない。
- **カードの中に、カードを置かない。** 面の重ね方は、地（`ground`）→ カード（`surface`）→ くぼみ（`well`）の 2 段まで。カードの中の行は `ListRow` の `tone="well"`、入力の組は `FieldGroup`（3 段目になる時は `tone="plain"`）。
- **動かすのは、transform と opacity。** 壁のタブレットは速くない。くり返す動きは、1 画面に 3 つまで（上の表の「くり返す」）。`animate-breathe` は、その面でいちばん大事な様子の 1 つだけ。`animate-sway` は、呼ばれた時の画面。
- **言葉・数字・面の中身は、動きを待たずに変える。** `Swap`・`Roll`・`TabPanels` は、CSS の動きだけで、古い物が消えるのを待たない。訳: 動きが止まっても（裏のタブ・試験の作り物の時計）、出ている言葉が正しいままになる。
- **「最初から出ている物は、動かさない」。** `ObjectCard`・`ChoiceRow`・`Swap`・`Roll` は、出した時からの変化を `useRef` で覚え、変わった時だけ動かす。画面を開くたびに、全部が跳ねるのを防ぐ。
- **画面で `motion` を直に組まない。** `motion.tsx` の部品を使う。消える動きは 0.15 秒まで（次の操作のじゃまをしない）。
- **スクロールの棒は、`index.css` の頭で、全部の所に同じ形を付けてある。** 丸いつまみだけ（溝と、矢印のボタンは出さない）。Chrome・Safari は `::-webkit-scrollbar` で形まで決める。**`scrollbar-color`・`scrollbar-width` を Chrome に効く所へ書くと、Chrome は形の指定を捨てて、OS の棒（矢印つき）に戻す**。だから、この 2 つは `@supports not selector(::-webkit-scrollbar)`（Firefox など）の中にだけ書いてある。部品ごとに付け直さない。
  - タブレットのアプリ（`main.tsx` が `html` に `data-tablet-app` を付ける）では、棒を出さない（指で送るので要らず、出たまま残る端末がある）。
  - `Rail` の列だけは、棒を隠している（`[scrollbar-width:none] [&::-webkit-scrollbar]:hidden`）。「付け直さない」の外にある、ただ 1 つの所。
  - Playwright は、棒を隠して撮る。見た目を確かめる時は `ignoreDefaultArgs: ["--hide-scrollbars"]` で起動する。
- **フォーカスの枠は、`:focus-visible` で、どの部品も同じ形**（3px の `focus` の色）。見えない `<input>` を重ねた部品（`ChoiceRow`・`CheckChips`・`SwitchField`・`TextSizeSwitch`・`ThemeSwitch`）は、`has-focus-visible:` か `peer-focus-visible:` で、外の形に枠を出す。
- **見えない本物の入力を、重ねる。** ラジオ・チェック・スイッチ・番号の札は、見た目を自分で描き、本物の `<input>` を `opacity-0` で全体に重ねてある。キーボード・読み上げ・e2e（`getByRole("radio")`）が、ふつうの入力と同じに動く。
- **押した時の音は、部品に付けない。** `useTapSound` が、画面の全部を 1 か所で聞く（キオスクだけ。クライアントは、鳴らさない）。ラベル（`<label>`）は、聞く相手に入れていない（ラベルを押すと、中の入力にも「押した」が届き、2 度鳴る）。ボタンでない面を鳴らしたい時は、`data-pressable` を付ける（`kiosk/home/HomeBoard.tsx`）。通話の途中は鳴らさない（マイクが音を拾う）。
- **アイコンに `className` を渡す時は、大きさも書く。** 既定の `size-6 shrink-0` が消える。`Button` の `size="big"`・`Callout` の印・`RailItem` は、中の `svg` の大きさを自分で決める（`[&>svg]:size-…`）ので、何も書かなくてよい。
- **絵文字は使わない。** 絵は、`icons.tsx`・`Picture`・`RoomPicture`・`WeatherPicture`。線の太さと角は、ある物に合わせる。絵の塗りの 2 色（テラコッタ `#d9774a`・クリーム `#fff8ec`）は、`@theme` の外の色だが、絵の中だけの色として `room-picture.ts` の `PICTURE_FILL` にまとめてある（明暗で変えない）。

### 踏みやすい穴

- **広い・狭いの境目が、3 つある。** キオスクの枠がそれより狭くならない幅・ボタンの大きさ・`ObjectCard` の形は `md`（48rem）。ダイアログ（シートか、まん中か）・`DialogActions` は `sm`（40rem）。`ObjectCard` の `wide` と `useRoomy` は `lg`（64rem）。
- `ListRow` は `<li>` を出す。`<ul>` の外に置かない。`ChoiceRow` は、`as="div"` にできる。
- `ObjectCard` の `overlay` は、スマホでは出ない。スマホでも要る物は、`status` か `note` に入れる。
- `RoomPhoto` は `absolute`。入れ物に `relative overflow-hidden` が無いと、はみ出す。
- `Callout` の「細い面では、まん中に寄せる」は、先祖がコンテナの時だけ効く。
- `DialogActions` は、`sm` から `flex-row-reverse`。主なボタンを先に書く。
- `CodeField` は、字を数字だけにしない。呼ぶ側の `onChange` で、数字だけにして、桁数で切る。
- `Dialog` の `title` は、文字だけ（`ReactNode` ではない）。
- コードの注釈に、「青い札」「青い印」「紺の札」「骨組みの青」という言葉が残っている（`index.css`・`Button.tsx`・`Tabs.tsx`・`CheckChips.tsx`・`TextSize.tsx`）。指しているのは、骨組みの色（`frame`）と表札の色（`plate`）。いまの値は、明るい時がココア、暗い時がクリームで、青ではない（注釈の言葉が、値と合っていない）。

## 試験

| 試験 | 確かめている事 |
| --- | --- |
| `apps/web/src/ui/room-picture.test.ts` | 部屋の名前から絵を選ぶ（言葉ごと・半角カナと全角英字・2 つの言葉が入る時は上にある方・当たらなければ家） |
| `apps/web/e2e/shell.spec.ts`「文字サイズを『大』にすると…」 | 「その他」の「文字サイズ」で「大」を選ぶと、根の字が 1.2 倍になり、見出しが大きくなる。読み込み直しても覚えている。「標準」に戻せる |
| `apps/web/e2e/shell.spec.ts`「『その他』の画面の色で…」 | 「暗」「明」で `html[data-theme]` が変わり、`localStorage` の `comu.theme` に入り、読み込み直しても同じ。「自動」は、端末の明暗の設定に従う |
| `apps/web/e2e/shell.spec.ts`「『その他』の色合いで…」 | 「紺」「紫」「灰」で `html[data-palette]` と地の色が変わり、`localStorage` の `comu.palette` に入り、読み込み直しても同じ。暗い時も、その色合いの暗い色になる。「茶」で、初めの色に戻る |
| `apps/web/src/ui/palettes.test.ts` | `palettes.css` が、いまの茶から作った物と同じ（作り直し忘れを見つける）・どの色合いでも、字と地の明るさの差が、茶の 9 割を下回らない・役目の色を替えていない |
| `apps/web/e2e/shell.spec.ts` の、レールの試験 | キオスクは、横・縦のタブレットでも、スマホの幅でも、左のレールで、行き先を選べる（狭い幅では、枠ごと横に送れる） |
| `apps/web/e2e/tablet-app.spec.ts`「アプリで登録すると…」 | タブレットのアプリでは、スクロールの棒が出ない（`html` と `<main>` の `scrollbar-width` が `none`） |

- 部品だけを描いて確かめる試験（コンポーネントの試験）は、無い。部品の見た目は、写真と検査で確かめる: `apps/web/e2e/design-preview/shoot.ts` が、作り物のデータで、全部の大きさ × 明暗 × 文字サイズ「大」の写真を撮り、`inspect.ts` が崩れを数える（[画面を通した試験](e2e.md)）。`ui/` を変えたら、触った部品を使う画面を撮り、崩れを 0 件にして、スマホの写真を自分で見る。
- 単体の試験は、リポジトリの直下で `bun run test`（`apps/web` では `bun test src`）。
- e2e は、役割・名前・文言で部品を探す（CSS の class には頼らない）。部品の役割（`radiogroup`・`switch`・`article` の名前と説明・`aria-current`）や、部品が持つ言葉（「閉じる」「入」「切」「標準」「大」「自動」「明」「暗」）を変えると、e2e が落ちる。変える前に、`grep -rn "その文言" apps/web/e2e/*.ts`。

## つながり

- [web の全体](README.md) — `main.tsx`・`App.tsx`（`MotionRoot`・`ToastProvider` を置く所）・`status-words.ts`
- [両方が使う面](screens.md) — 部品を並べる側（部屋・カメラ・人・キオスクのホームの面）
- [入口](entry.md)（`Shell`・`BigNotice` の使い手）・[キオスク](kiosk.md)（`AppShell`・`Rail` を置く側。登録の画面は `Shell`・`BigNotice`・`Panel`）・[クライアント](client.md)（`WebShell`・`TopBar` を置く側。ログインの画面は `WebFrame`・`PageHero`）
- [管理の操作](manage.md) — ダイアログと入力の、いちばん多い使い手
- [通話](calls.md) — `answer`・`hangup`・`animate-sway`・`call.css`（暗い地の、特別な面）
- [カメラの映像](cameras.md)・[地震の知らせ](alerts.md)・[サウンドパネル](sound-panel.md)・[合図の受け取り](realtime.md)
- [画面を通した試験](e2e.md) — 写真と検査の道具（`design-preview/`）
- [エージェントの道具](../operations/agents.md) — スキル `comu-screen`
- [型の表（patterns.md）](../../.claude/skills/comu-screen/references/patterns.md)・`.claude/skills/comu-screen/SKILL.md`・`.claude/skills/comu-screen/references/slop.md`
- リポジトリの直下の `CLAUDE.md` の「決まり」（色・部品・動き・スクロールの棒）

## まだの事

- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。作る順は 4 つ）。
  1 つ目は済んだ（2026-12-01）: 側だけのファイルを、`apps/web/src/entry/`・`kiosk/`・`client/` へ移した。両方が使う面は、まだ `screens/` にある。見た目と動きは、変えていない。
  道も分けた（2026-12-01）: キオスクは `/kiosk`、クライアントは `/ui`、`/` は振り分けるだけ。タブレットの登録は `kiosk/`、ログインの画面は `client/` へ移し、`entry/` に残るのは `Status.tsx`（確かめている間・届かない時）だけ。
  まだの事: 2 つ目（それぞれの側から、相手の側のための枝分かれを消す）・3 つ目（側ごとに、その大きさに合わせて作り直す。キオスクは壁のタブレットで、レールだけ。クライアントはスマホから）・4 つ目（クライアントに「設定」を足す）。
  部品に関わるのは、3 つ目。キオスクの枠（`AppShell`・`Rail`）は、壁のタブレットの形だけになった（2026-12-02。下のタブは消した）。両方の側が使う部品（`Button`・`ObjectCard`・`Dialog` など）は、いまも、1 つの部品が、幅（`md:` など）で、スマホの形と壁のタブレットの形を出し分けている。作り直す時に、部品をどう持つかは、まだ決まっていない。作り直したら、このページと patterns.md の「スマホ／広い画面」を、「クライアント／キオスク」に書き直す。→ [開発計画](../plan.md) の 9 章
- **使っていない物が残っている**: `Tile.tsx`・`Tabs.tsx`（`Tabs`・`TabPanels`）・`Hero.tsx` の `Hero` と `Clock`・`Card.tsx` の `Card`（`CARD` は使う）・`use-wide.ts` の `useWide`・`motion.tsx` の `useReducedMotion`・`Button` の `variant="lamp"`・`index.css` の `--animate-develop`。消すか、使うかを決めていない。
- **`ListRow` は、リンク（`<a>`）にできず、下にいくつかのボタンと知らせを置けない。** 音の行（`client/manage/SoundsDialog.tsx`・`client/manage/SoundEffectsDialog.tsx`）は、2026-12-02 に `LineRow`（`stack`・`note`）へ移したので、いま困っている所は無い。
- **`Button` で、中の絵の大きさを決めるのは `size="big"` だけ。** ほかの大きさでは、画面が `className="size-7 shrink-0"` のように書いている（patterns.md の「いまの借り」にも、ある）。
- **その場の値（`-[…]`）が、`ui/` の中にも残っている**: 枠の太さ（`border-[0.12rem]`・`border-[0.09rem]` など）に、名前が付いていない。patterns.md は「同じ値を 2 度書きたくなったら、`@theme` か `ui/` に名前を付ける」としている。
- **広い画面で、4rem に届かない押す所がある**: `Dialog` の閉じるボタン（3.5rem）、`CheckChips` の札・`TileChoice` の `chip`・`TextSizeSwitch` と `ThemeSwitch` の選ぶ所・`SwitchField` の行（どれも 3rem）。
- **色が変わる動き（transition）がある**: `.pressable` の `background-color`、入力欄の枠と光の輪、絵の灯りの `fill`、選んだ行の色。「動かすのは transform と opacity だけ」の外にある（小さな面の、短い色の変化）。
- 見た目の class が、`ui/` の外に多く残る所: 通話（`calls/call-parts.tsx`・`CallLayer.tsx`。2026-12-02 に、クライアントの形の `client:` を足したので、増えた: 183 → 210）・地震の知らせ（`alerts/`）。ホームの配置の盤と写真は、`ui/Board.tsx`・`ui/PhotoGrid.tsx` へ移した（`client/` の中は、`HomeSettingsDialog.tsx` の 1 つだけ）。数え方は `bash .claude/skills/comu-screen/scripts/visual-classes.sh`。
