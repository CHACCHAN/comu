# 型の表

画面に物を置く前に、ここから選ぶ。合う型が無い時は、画面のファイルで組まずに、`apps/web/src/ui/` に足してから使い、この表を直す。
色・動きの決まりは `CLAUDE.md`、値は `apps/web/src/index.css` の `@theme` と、それを塗り替える `src/web.css`（ふつうの Web の見た目）。部品の中身（props）は `docs/web/ui.md`。

## 物 → 型

| 出す物 | 型（`ui/`） | 形 |
| --- | --- | --- |
| 一覧の 1 件（部屋・人・端末・設定の項目・手順）と、その場で操作する物（部屋の面のタブレット・カメラ・照明とスイッチ、「人」の 1 人） | `LineList`・`LineRow`。タブレット・カメラ・照明とスイッチ・人の行は `screens/rows.tsx` の `TabletRow`・`CameraRow`・`SwitchRow`・`PersonRow`（両方の側）、部屋の行は `client/rows.tsx` の `RoomRow`（クライアントの部屋の一覧だけ） | 全体で 1 つの枠。左に名前と様子、右に、その行の操作。ボタンが 2 つある行は `stack`（狭い所では、ボタンを下の段へ。クライアントは `md`、キオスクは `lg` から右に並ぶ）。押せない訳は `hint`。押して次の面・ダイアログへ進む行は `onOpen`（行の全部がボタン。右に「進む」の印。読み上げの名前は `label`。印の手前に、小さな物＝部屋の画像 `RoomThumb` を置く時は `aside`）。できない物は `off`（形は同じで、薄い）。キオスクでは、字と上下の余白が 1 段大きい（部品が自分でする）。狭い升の中（キオスクのホーム）は `LineList` の `dense`。動かない行にも `key` を付ける |
| 2〜4 つから 1 つを選ぶ、小さな切り替え（文字サイズ・画面の色） | `Segmented` | 名前が左、選ぶ所が右。印（`mark`）を付けられる。画面ごとに、同じ形を書き直さない |
| 色合い（24） | `PaletteSwitch`（`ui/Theme.tsx`） | 見本の絵（`PaletteArt`）と名前の升（`ChoiceCell`）を、細い線の格子に並べる。キオスクの「その他」とクライアントの「この画面」で同じ物 |
| 飾りの絵（写真がまだ無い時の写真の面など） | `ArtCell`・`PaletteArt`（`ui/PaletteArt.tsx`） | いまの色合いの、ざらっとした絵。字は、上の平らな札に置く（絵の上に直に置かない）。画面の地・字の後ろには敷かない。飾りの所を足す時は、利用者に見せてから |
| 選ぶ並びの 1 件（ラジオ・チェック） | `ChoiceRow`（並べる入れ物は `ChoiceList`。`Stagger` で動かす時は `choiceList(columns)` の class） | 左に選んだ印の丸。`picture` で小さな絵の升。選べない物は `disabled`（訳は `detail`）。並びは、1 つの細い線の表になる |
| 押す物 | `Button` | `primary`（その面でいちばんしてほしい事。面に 1 つ。形は、骨組みの色の塗りに黄の帯）・`secondary`（白）・`frame`（進む・選ぶ）・`quiet`（脇の操作: 変更）・`danger`／`danger-quiet`（削除）・`answer`／`hangup`（通話だけ）。大きさ `md`・`lg`・`big`（入口の顔の主役。スマホは lg・広い画面は xl。中の絵の大きさも決まる）・`xl`（通話の出る・切る）。キオスクでは、`primary` は、どの大きさでも 5.5rem 以上（部品がする） |
| 部屋の名前 | `RoomName`（選ぶ行・ダイアログ・通話の画面。板の無い、ふつうの太い字）・`Plate`（札にして出す所＝出られなかった呼び出し・音のダイアログ・通話。平らな四角い札）。面の見出しでは、`PageHead` の `title` に、名前をそのまま | 部屋の名前にだけ使う。文の途中に置かない。折れない（長い名前は「…」） |
| いまの様子の 1 言 | `ui/Status.tsx` の `StatusWord`＋`StatusLamp`（灯り）か `StatusChip`（通話中・この端末）。添える小さな札は `SmallChip` | 灯りと言葉は離れない。できない様子は `quiet`。言葉は `src/status-words.ts` |
| 1 行で様子を言う、押せる札 | `StatusPill` | 細い線の白い四角（押して進む行と同じ形）。キオスクの「いまの様子」の札（`NowPill`。縦に置いたタブレットのホームの上・部屋の面の下の帯） |
| 気づいてほしい知らせの面（出られなかった呼び出し・続いている通話・つながらない） | `Callout` | 丸い印・見出し・様子・押す所。`tone="sun"｜"lamp"` |
| 行き先の無い画面の顔（ログイン・登録できた・番号の期限切れ・番号を出せない・api に届かない） | `WebFrame`＋`PageHero`（2026-12-02 に `BigNotice` から替えた） | 大きな見出し・1 行・押す所（`Button size="big"`）。広い画面では、右に絵の升 |
| 数字を 1 字ずつ升に入れて出す（登録の番号） | `DigitBoxes` | 平らな四角の升。3 字ずつまとめ、入れ物の幅に合わせて大きくなる。読み上げは 1 つの物（`label`） |
| 減っていく残りの時間 | `DrainLine` | 細い線が、左へ縮む（`left` で割合、`ms` でひとりでに）。どの画面でも、この形（登録の番号の残り・呼び出しの残り・ひとりでに進むまで・終わった知らせ）。残りは、言葉でも添える |
| 知らせ・失敗・訳（面の中） | `Notice` | 1 行か 2 行。`danger` は失敗だけ |
| 何も無い時 | `EmptyState`（面いっぱいの案内）・`PageNote`（段や升の中の、静かな 1 行） | 見出し 1 行と、できる事が 1 つあればボタン 1 つ。細い線の箱に、左に小さな絵の升 |
| 見出し | `PageHead`（面の h1）・`PageSection`・`PageCell` の `title`（h2） | 画面で字の大きさを書かない |
| 面 | `PageSection`（段）・`PageGrid`＋`PageCell`（升）・`LineList`（一覧の枠）。`Card.tsx` の `CARD` は、`ui/` の部品の土台 | カードを並べない。カードの中にカードを置かない。区切りは、細い線 |
| ダイアログ | `Dialog`・`DialogLead`（`action` で、一言の右にボタン 1 つ）・`DialogActions`・`DialogFooter`（下に付く段）・`DialogBar`（中の道具の段: 左に数・右にボタン）・`DialogNote`（うすい添え書き。`status`・`boxed`）・`DialogRow`（ボタンの横の並び） | 見出しの帯は動かさず、中身だけ送る。下の段は、画面の高さの 1/3 まで。見出しは帯にしない（削除の確かめだけ、赤い帯） |
| 写真を並べて選ぶ | `PhotoGrid`・`PhotoTile` | すき間なく 3〜6 列。押して選ぶ時は、枠と角の印 |
| キオスクのホームの配置を変える盤 | `ui/Board.tsx`（`Board`・`BoardPiece`・`BoardGhost`・`BoardLabel`…） | ます目・置いた物・つまみ・点線の枠。働きは置く側 |
| 配置の案から 1 つを選ぶ（LLM が作ったホームの配置） | `BoardChoices`（`ui/Board.tsx`。見本 1 つは `BoardPreview`） | 盤の小さな見本（3:2。平らな板に、小さな印と名前）を、スマホ 1 列・`md` 2 列・`lg` 3 列に並べる。選んだ升・待っている間は `PictureChoices` と同じ（`ChoiceCell`・`ChoiceWaiting`）。物の名前と場所は、読み上げの説明（`description`）で言う |
| 部屋の見本（名前と絵か画像） | `RoomPreview` | 部屋の変更の頭 |
| 入力 | `Field.tsx` の `TextField`・`SelectField`・`SwitchField`・`CodeField`、`CheckChips`、まとまりは `FieldGroup` | 枠は `frame` |
| 絵の候補から 1 つを選ぶ（LLM が作った部屋の絵） | `PictureChoices` | 細い線で区切った、2 列の格子（升は 4:3。平らで、角は立てる）。選んだ升は、濃い縁と、角のチェック。待っている間は、空の升と、まん中に 1 言。絵は `<img>` で出す |
| 画面の枠・行き先（キオスク） | `AppShell`・`Rail`（どの幅でも左のレール。下のタブは無い。2026-12-02） | 変えない。行き先の 1 つは `NavButton` |
| 画面の枠・行き先（クライアント） | `WebShell`・`WebFrame`（行き先の無い画面。ログイン・登録の番号・入口も）・`TopBar` | 上の帯に行き先。ページの全体を送る。変えない。行き先の 1 つは `NavButton` |
| 行き先の 1 つ（上の帯とレールの両方） | `ui/NavItem.tsx` の型 `NavItem`（`id`・`label`・`icon`・`badge`／`badgeLabel`・`status`・`off`・`end`）と `NavButton`（`layout="bar"｜"rail"`） | 選んである物は、骨組みの色で塗りつぶす（`aria-current="page"`）。数の札は灯りの色。レールの行だけ、名前の下に、いまの様子の 1 行（`status`）。道具の物（設定・その他）は `end`。行き先を並べる画面は、`items` を組むだけ |
| 面を組む（両方の側） | `ui/WebPage.tsx` の `PageHead`（h1 と操作。`back` は、見出しの上の、字だけの戻り道）・`PageSection`（h2 の段。`aside` に、段の操作）・`PageActions`（並べたボタン）・`PageBand`（知らせの帯）・`PageGrid`＋`PageCell`（2 列の升。`aside` に、升の小さな操作）・`PageStage`（大きな 1 つの物＝カメラの映像・広げた写真と、その下の細い帯。1 つの枠になる。帯の左に道具、右に 1 言。`wide` は、広げた時の大きさ）・`PageStageSection`（`PageStage` を置く段。`wide` の時は、見出しを外した面で、上に戻るボタン 1 つ。中身を作り直さない）・`PageFoot`（面の終わりの帯。左に操作、右に `aside`。広い画面では、下に付いたまま。キオスクの部屋の面の「放送・まとめて呼ぶ」といまの様子の札）・`PageNote`・`PageBody`（段にしない中身の余白）・`PageHero`（入口の顔） | 段と升の間は、細い線。画面で、余白や線を書かない。キオスクでも、クライアントでも、面は、この部品と `LineList` で組む（クライアントは、利用者が頼んだ。2026-12-01。キオスクも同じ形にした。2026-12-02。大きなカード・絵の窓・表札の見出しは置かない） |
| キオスクのホームの盤（掲示板） | `ui/HomeTile.tsx` の `HomeGrid`・`HOME_CELL`・`HOME_CELL_DENSE`・`HOME_OPENED`・`HomeCellAside`・`HomeArea`、中身の字 `HOME_FIGURE`〜`HOME_NOTE`、時間ごとの表 `HomeTable`・`HOME_TABLE_*`、時計 `Hero.tsx` の `HomeClock` | 升そのものは `PageCell`・`LineList`（`dense`）・`PageNote`・`Button` で組む。ここにあるのは、盤の線（升の外の縁を 1px の隙間に引き、隣どうしは 1 本に重なる）・升の詰め方・広げる印・字の大きさだけ。動きはフェードだけ |
| どの行き先でも出す知らせ（クライアント。サーバーとつながっていない時） | `WebShell` の `notice` | 上の帯のすぐ下に 1 つ。面ごとには置かない |
| 絵 | `Picture`・`RoomPicture`・`RoomPhoto`・`WeatherPicture`・`icons.tsx` | 線の太さと角は、ある物に合わせる。絵文字は使わない |
| 動き | `ui/motion.tsx`・`index.css` の `animate-*` | 画面で `motion` を直に組まない |

型に無い見た目（点線の枠・黄の枠・色の付いた行・自分で作った札）を、画面で足さない。要るなら、型の props にする。
使い方の実例: `screens/room/RoomFace.tsx`（`PageHead`・`PageBand`・`LineList` と `screens/rows.tsx` の行・キオスクの `PageFoot`。両方の側）・`screens/room/CameraFace.tsx`（`PageStage`）・`screens/PeopleFace.tsx`（`PersonRow`）・`client/Manage.tsx`（`PageGrid`・`PageCell`・押して開く `LineRow`）・`kiosk/KioskNav.tsx`（`Rail` の `items` を組むだけ）・`kiosk/home/NewsWidget.tsx`（`PageCell`＋`HomeCellAside`＋`LineList dense`）・`kiosk/Pair.tsx`（`WebFrame`・`PageHead`・`PageGrid`・`DigitBoxes`・`DrainLine`・`PageHero`）・`calls/StartCallDialog.tsx`（`ChoiceRow`）。

## 見た目は 1 つ（部品も 1 つ。側で違うのは、大きさと並べ方）

- どちらの側も、ふつうの Web の形（平ら・四角・細い線の格子・角のあるゴシック M PLUS 1p・控えめな動き）。クライアント（`/ui`）は、利用者が頼んだ（2026-12-01。手本は mistral.ai）。キオスク（`/kiosk`）も、2026-12-02 に同じ形にした（利用者が頼んだ:「キオスクの UI が古い、/ui と同じようなデザインに」「見た目だけ /ui に」「ボタンなどの部品は共通、キオスクと /ui で違うのはレイアウトと項目数」）。
- **キオスク**: のれん＋まど（左のレールと、右の面）・ホームの掲示板。壁のタブレットの大きさ（押す所 4rem・主役 5.5rem・2 m 離れても読める字）。項目は少なく。
- **クライアント**: 上の帯・すぐ呼べる一覧。パソコンでは、押す所は 3rem、字は 1 段小さい。
- 形は、`src/web.css`（`html[data-side]` の下で、@theme の変数と `.chunky` を塗り替える）と、部品の中の `web:` の class が作る。側で大きさだけを変える時は、部品の中の `kiosk:`・`client:` の class（画面のファイルには書かない）。**側のために、同じ働きの部品を、もう 1 つ作らない。** 色の役目・言葉は、両方で同じ。
- `rounded-full` は四角になる。丸い物は `rounded-[50%]`。
- 写真は、両方の側で撮る（クライアントの場面と、`tablet-*` の場面）。`ui/` の部品を直したら、両方を見る。キオスクの場面は、壁のタブレットの大きさ（`portrait`＝縦 800×1280・`tablet`＝横 1280×800・`desktop`）で撮る。

## 面の重ね方

地（`ground`）→ カード（`surface`）→ くぼみ（`well`）の 2 段まで。カードの中にカードを置かない。
組を分けるのは、まず余白、次に線（`line`）、最後に面。

## 大きさ

クライアントは、スマホ（何も付けない）から組み、`md:` から広い画面にする。キオスクは、壁のタブレット（どちらも `md` より広い）だけ。部品が、`kiosk:` で、キオスクの大きさに上げる所がある（下の右の列）。

| | スマホ（何も付けない） | 広い画面（`md:` から） | キオスク（部品が `kiosk:` で上げる） |
| --- | --- | --- | --- |
| 押す所 | 3rem（`min-h-touch`）以上 | 4rem（`min-h-touch-lg`）以上。クライアントのパソコンでは 3rem に塗り替える | 4rem 以上。主役（`Button` の `primary`）は 5.5rem（`min-h-touch-xl`） |
| 面の見出し（`PageHead`） | `text-3xl` | `text-4xl` | 同じ（上の余白は 0） |
| 一覧の行の名前・様子・訳（`LineRow`） | `text-lg`・`text-base`・`text-base` | 同じ | `text-2xl`・`text-xl`・`text-lg`（`LineList dense` の中は、クライアントと同じ） |
| 段の見出し（`PageSection`・`PageCell`） | `text-xl` | `text-2xl` | 同じ |
| 小さい字（時刻・補足） | `text-sm`（これより小さくしない） | `text-base` | 同じ |
| 一覧の絵 | 行の中の小さな印（部屋の画像は 3rem の `RoomThumb`） | 同じ | 同じ |
| 画面の左右の余白 | 1rem（`WebPage.tsx` の段） | 2.5rem | `AppShell` の `page-gutter`（段は、重ねて空けない） |

大きさは rem（「文字サイズ」で、根の字が変わる）。`text-[…]`・`rounded-[…]`・`border-[…]` のような、その場の値は書かない
（同じ値を 2 度書きたくなったら、`@theme` か `ui/` に名前を付ける。細い枠の `border-[0.09rem]`・`border-[0.12rem]` は、まだ名前が無く、`ui/` に 20 回、画面に 4 回書かれている）。

## 言葉（様子の 1 言）

灯りの横・行・札に出す 1 言は、短い形。`src/status-words.ts` の `STATUS_WORDS` から取る（照明・スイッチのボタンの言葉は、同じファイルの `SWITCH_WORDS`。通話の様子は `calls/ongoing.ts` の `ACTIVITY_WORDS`）。
文で言う所（知らせ・押せない訳）は「です・ます」。同じ様子は、どの画面でも同じ言葉にする。

| 様子 | 1 言 | 文で言う時 |
| --- | --- | --- |
| 呼べる（つながっていて、通話していない。タブレット・人・部屋） | 呼べる | — |
| つながっていない | つながらない | つながると、呼べます |
| サーバーとつながらず、分からない | 分からない | — |
| 通話の途中 | 通話中 | 終わると、呼べます |
| 呼び出している・放送している | 呼び出し中・放送中 | — |
| この画面のタブレットの部屋／そのタブレット | ここ／この端末 | 自分は呼べません |
| 部屋に端末が無い | 端末なし | — |
| カメラが映せる／映せない | 映せる／映せない | — |
| 照明が点いている／消えている | 点いている／消えている（ボタンは「点ける」「消す」。待つ間は「点けています」「消しています」） | — |
| スイッチが入っている／切れている | 入っている／切れている（ボタンは「入れる」「切る」） | — |
| 照明・スイッチを、HA で操作できない | 使えない | Home Assistant につながっていません／機器が応答しません |
| 部屋に、照明・スイッチだけがある | 照明／スイッチ | — |

文言を変える時は、先に `grep -rn "その文言" apps/web/e2e/*.ts`（e2e は、役割と名前と文言で書いてある）。

## いまの借り（揃っていない所。直したら消す）

2026-12-01 に、全部の画面を型に載せ替えた（スマホの崩れ 161 件 → 0 件。`ui/` の外の見た目の class 1150 → 670）。残り:

- 言葉: いまの様子の端末の行「つながっています／つながっていません／いまは分かりません」（管理の端末の行も）、
  放送で選べない訳「いまは、つながりません／端末がありません」は、e2e が見ているので、まだ `STATUS_WORDS` に揃えていない（管理の部屋の様子は、2026-12-02 に「呼べる／つながらない／分からない」に揃えた）。
- 使っていない部品（`ListRow`・`Card`・`Panel`・`Heading.tsx`・`Tabs.tsx` など）は、2026-12-02 に消した。前の型の名前を、新しい画面に使わない。
- `ui/` の部品の中に、`@theme` の前の形（丸み・厚み・窓の色）の class と、その上に重ねた `web:` の class が、両方残っている（2026-12-02 に、どちらの側も `web:` が効くようにしただけ）。触る部品から、前の形の class を消して、`web:` を外す（写真で、両方の側が変わらない事を確かめる）。
- 広い画面で 4rem に足りない押す所: ダイアログの「閉じる」（3.5rem）、`CheckChips`・文字サイズ・画面の色・`SwitchField` の行（3rem）。
- 色が変わる動き（`transition` で色・枠・塗り）が、`.pressable`・入力の枠・絵の灯りに残っている（決まりは「動かすのは transform と opacity だけ」）。
- 影の書き方が 2 つある: `shadow-[var(--shadow-card)]`（暗い時に塗り替わる）と、そのままの `shadow-*`。
- コードの注釈に、前の見た目の「青」が残っている（`index.css`・`ui/Button.tsx` など）。
- `Button`: 中の絵の大きさを決めるのは `big` だけ。ほかの大きさでは、画面が `className="size-7 shrink-0"` のように書いている。
- 見た目の class が多く残る所（2026-12-02 の数）: 通話（`calls/CallLayer.tsx` 81・`calls/call-parts.tsx` 76。暗い地の特別な面）・地震の知らせ（`alerts/AlertProvider.tsx` 60）・カメラの映像（`cameras/CameraView.tsx` 27）。`kiosk/` と `client/` の中は、どれも 6 以下。
- 通話: 360×640 で 3 人より多い時、自分の窓が下に回って、場面の中を送る。文字サイズ「大」の 360 では、呼ばれた時の「出ない」が、送らないと見えない。
- 検査（`inspect.ts`）が拾わない物: 「…」で切れた字（わざとと数える）・英字の途中で折れた字。写真で見る。
- `shoot.ts` に場面が無いダイアログ: 天気とニュース（`HomeSettingsDialog`）。
- まだ形をそろえていない物: 「音を鳴らす」（`screens/room/SoundDialog.tsx`。部屋の名前を `Plate` で、字の大きさを画面で書いている）。
- キオスク（`kiosk/`）とクライアント（`client/`）は、別のコンポーネント（利用者が決めた。2026-12-01）。2026-12-02 に、キオスクも、クライアントと同じ部品と見た目にし、部屋の面・カメラの面・人の面は、両方の側が同じ物を置く（`screens/room/RoomFace.tsx`・`CameraFace.tsx`・`screens/PeopleFace.tsx`）。側で違うのは、並べ方と項目の数（キオスク: レール・ホームの掲示板・部屋の面の下の帯。クライアント: 上の帯・すぐ呼べる一覧・部屋の一覧・設定）と、部品が決める大きさだけ。片方の側だけの物を `screens/`・`ui/` に足さない（`Rail`・`TopBar`・`HomeTile.tsx` は、片方の側だけが使う型だが、前から `ui/` にある。どう持つかは、まだ決めていない）。
