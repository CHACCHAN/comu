# 型の表

画面に物を置く前に、ここから選ぶ。合う型が無い時は、画面のファイルで組まずに、`apps/web/src/ui/` に足してから使い、この表を直す。
色・動きの決まりは `CLAUDE.md`、値は `apps/web/src/index.css` の `@theme`。

## 物 → 型

| 出す物 | 型（`ui/`） | 形 |
| --- | --- | --- |
| 一覧の 1 件（部屋・人・端末・設定の項目・手順） | `ListRow` | 左に小さな印か絵、中に名前と様子の 1 言、右に操作 1 つ。`onOpen` で行の全部が押せて「進む」の印。`tone="surface"` は地の上、`"well"` はカードの中。できない物は `off`（形は同じで、薄い） |
| その場で操作する物（部屋の面のタブレット・カメラ、「人」の 1 人） | `ObjectCard` | スマホは、左に小さな絵・右に名前と様子、下に押す所。広い画面は、上に絵の窓。絵がどれも同じ物（人）は `window={false}`（広い画面でも、小さな印のまま） |
| 2〜4 つから 1 つを選ぶ、小さな切り替え（文字サイズ・画面の色・色合い） | `Segmented` | 名前が左、選ぶ所が右。印（`mark`）を付けられる。画面ごとに、同じ形を書き直さない |
| 選ぶ並びの 1 件（ラジオ・チェック） | `ChoiceRow`（並べる入れ物は `ChoiceList`。`Stagger` で動かす時は `choiceList(columns)` の class） | `ListRow` と同じ形で、左に選んだ印の丸。`picture` で小さな絵の窓（名前から選んだ部屋の絵は `pictureOn="kiosk"`）。選べない物は `disabled`。クライアントでは、並びが 1 つの細い線の表になる |
| 押す物 | `Button` | `primary`（黄。面に 1 つ）・`secondary`（白）・`frame`（進む・選ぶ）・`quiet`（脇の操作: 変更）・`danger`／`danger-quiet`（削除）・`answer`／`hangup`（通話だけ）。大きさ `md`・`lg`・`big`（その面の主役。スマホは lg・広い画面は xl。中の絵の大きさも決まる）・`xl`（通話の出る・切る） |
| 部屋の名前 | `Plate`（キオスクの面）・`RoomName`（両方の側が使う所＝選ぶ行・ダイアログ・通話の画面。クライアントでは、ふつうの太い字） | 表札。部屋の名前にだけ使う。文の途中に置かない。折れない（長い名前は、札の中で「…」） |
| いまの様子の 1 言 | `ui/Status.tsx` の `StatusWord`＋`StatusLamp`（灯り）か `StatusChip`（通話中・この端末）。添える小さな札は `SmallChip` | 灯りと言葉は離れない。できない様子は `quiet`。言葉は `src/status-words.ts` |
| 1 行で様子を言う、押せる札 | `StatusPill` | スマホのいちばん上の「いまの様子」 |
| 気づいてほしい知らせの面（出られなかった呼び出し・続いている通話・つながらない） | `Callout` | 丸い印・見出し・様子・押す所。`tone="sun"｜"lamp"` |
| まん中に 1 つ出す大きな知らせ（登録できた・期限切れ・使えない） | `BigNotice` | 絵・見出し・1 行・押す所 |
| 知らせ・失敗・訳（面の中） | `Notice` | 1 行か 2 行。`danger` は失敗だけ |
| 何も無い時 | `EmptyState` | 見出し 1 行と、できる事が 1 つあればボタン 1 つ。クライアントでは、細い線の箱に、左に小さな絵の升 |
| 見出し | `Heading.tsx` の `PageHeading`（h1）・`SectionHeading`（h2） | 画面で字の大きさを書かない |
| 面 | `Card.tsx` の `CARD`（平らな白い面の class。厚い台は付けない。`ui/` の部品が使う）・`Panel`（見出しの帯つき）・`HomeTile.tsx`（ホームの面） | カードの中にカードを置かない |
| ダイアログ | `Dialog`・`DialogLead`（`action` で、一言の右にボタン 1 つ）・`DialogActions`・`DialogFooter`（下に付く段）・`DialogBar`（中の道具の段: 左に数・右にボタン）・`DialogNote`（うすい添え書き。`status`・`boxed`）・`DialogRow`（ボタンの横の並び） | 見出しの帯は動かさず、中身だけ送る。下の段は、画面の高さの 1/3 まで。クライアントでは、見出しを帯にしない |
| 写真を並べて選ぶ | `PhotoGrid`・`PhotoTile` | すき間なく 3〜6 列。押して選ぶ時は、枠と角の印 |
| ホームの配置を変える盤 | `ui/Board.tsx`（`Board`・`BoardPiece`・`BoardGhost`・`BoardLabel`…） | ます目・置いた物・つまみ・点線の枠。働きは置く側 |
| 配置の案から 1 つを選ぶ（LLM が作ったホームの配置） | `BoardChoices`（`ui/Board.tsx`。見本 1 つは `BoardPreview`） | 盤の小さな見本（3:2。平らな板に、小さな印と名前）を、スマホ 1 列・`md` 2 列・`lg` 3 列に並べる。選んだ升・待っている間は `PictureChoices` と同じ（`ChoiceCell`・`ChoiceWaiting`）。物の名前と場所は、読み上げの説明（`description`）で言う |
| 部屋の見本（名前と絵か画像） | `RoomPreview` | 部屋の変更の頭 |
| 入力 | `Field.tsx` の `TextField`・`SelectField`・`SwitchField`・`CodeField`、`CheckChips`、まとまりは `FieldGroup` | 枠は `frame` |
| 絵の候補から 1 つを選ぶ（LLM が作った部屋の絵） | `PictureChoices` | 細い線で区切った、2 列の格子（升は 4:3。平らで、角は立てる）。選んだ升は、濃い縁と、角のチェック。待っている間は、空の升と、まん中に 1 言。絵は `<img>` で出す |
| 画面の枠・行き先（キオスク） | `AppShell`・`Rail`（どの幅でも左のレール。下のタブは無い。2026-12-02） | 変えない |
| 画面の枠・行き先（クライアント） | `WebShell`・`WebFrame`（行き先の無い画面）・`TopBar` | 上の帯に行き先。ページの全体を送る。変えない |
| 面を組む（クライアント） | `ui/WebPage.tsx` の `PageHead`（h1 と操作。`back` は、見出しの上の、字だけの戻り道）・`PageSection`（h2 の段。`aside` に、段の操作）・`PageActions`（並べたボタン）・`PageBand`（知らせの帯）・`PageGrid`＋`PageCell`（2 列の升。`aside` に、升の小さな操作）・`PageStage`（大きな 1 つの物＝カメラの映像と、その下の細い帯。1 つの枠になる。帯の左に道具、右に 1 言）・`PageNote`・`PageBody`（段にしない中身の余白）・`PageHero`（入口の顔） | 段と升の間は、細い線。画面で、余白や線を書かない。クライアントの面は、どれも、この部品と下の `LineList` で組む（利用者が頼んだ。2026-12-01。カード・絵・表札は置かない） |
| 線で区切る一覧の 1 行（クライアントの、どの面の行も: タブレット・カメラ・人・部屋・管理の項目） | `LineList`・`LineRow`。タブレット・カメラ・人・部屋の行は `client/rows.tsx` の `TabletRow`・`CameraRow`・`PersonRow`・`RoomRow` | 全体で 1 つの枠。左に名前と様子、右に、その行の操作。ボタンが 2 つある行は `stack`（狭い画面では、ボタンを下の段へ）。押せない訳は `hint`。押して次の面・ダイアログへ進む行は `onOpen`（行の全部がボタン。右に「進む」の印。読み上げの名前は `label`。印の手前に、小さな物＝部屋の画像 `RoomThumb` を置く時は `aside`）。動かない行にも `key` を付ける |
| どの行き先でも出す知らせ（クライアント。サーバーとつながっていない時） | `WebShell` の `notice` | 上の帯のすぐ下に 1 つ。面ごとには置かない |
| 絵 | `Picture`・`RoomPicture`・`RoomPhoto`・`WeatherPicture`・`icons.tsx` | 線の太さと角は、ある物に合わせる。絵文字は使わない |
| 動き | `ui/motion.tsx`・`index.css` の `animate-*` | 画面で `motion` を直に組まない |

型に無い見た目（点線の枠・黄の枠・色の付いた行・自分で作った札）を、画面で足さない。要るなら、型の props にする。
使い方の実例: `kiosk/room/TabletCard.tsx`（`ObjectCard`）・`client/ClientRoom.tsx`（`PageHead`・`PageBand`・`LineList`）・`client/ClientCamera.tsx`（`PageStage`）・`client/Manage.tsx`（`PageGrid`・`PageCell`・押して開く `LineRow`）・`kiosk/NowPanel.tsx`（`ListRow`。キオスク）・`calls/StartCallDialog.tsx`（`ChoiceRow`）。

## 見た目は 2 つ（部品は 1 つ）

- **キオスク**（`/kiosk`）: のれん＋まど。ぷっくりした丸いボタン・白いカード・豪華な動き。下の「大きさ」の表は、キオスクの物。
- **クライアント**（`/ui`）: ふつうの Web の形（利用者が頼んだ。手本は mistral.ai）。上の帯・四角く平らなボタン・細い線の格子・角のあるゴシック・控えめな動き。パソコンでは、押す所は 3rem、字は 1 段小さい。
- 形の違いは、`src/client.css`（`html[data-side="client"]` の下で、@theme の変数と `.chunky` を塗り替える）と、部品の中の `client:` の class が作る。**クライアントのために、同じ働きの部品を、もう 1 つ作らない。** 色の役目・言葉は、両方で同じ。
- クライアントで `rounded-full` は四角になる。どの見た目でも丸い物は `rounded-[50%]`。
- 写真は、両方の側で撮る（クライアントの場面と、`tablet-*` の場面）。`ui/` の部品を直したら、両方を見る。

## 面の重ね方

地（`ground`）→ カード（`surface`）→ くぼみ（`well`）の 2 段まで。カードの中にカードを置かない。
組を分けるのは、まず余白、次に線（`line`）、最後に面。

## 大きさ

| | スマホ（何も付けない） | 広い画面（`md:` から） |
| --- | --- | --- |
| 押す所 | 3rem（`min-h-touch`）以上 | 4rem（`min-h-touch-lg`）以上。主役は 5.5rem（`min-h-touch-xl`） |
| 面の見出し | `text-2xl` | `text-3xl` |
| 名前・ボタン | `text-lg` | `text-xl` |
| 様子・本文 | `text-base` | `text-lg` |
| 小さい字（時刻・補足） | `text-sm`（これより小さくしない） | `text-base` |
| 一覧の絵 | 4.5rem までの印 | 絵の窓 |
| 画面の左右の余白 | 1rem | `AppShell` が決める |

大きさは rem（「文字サイズ」で、根の字が変わる）。`text-[…]`・`rounded-[…]`・`border-[…]` のような、その場の値は書かない
（同じ値を 2 度書きたくなったら、`@theme` か `ui/` に名前を付ける。細い枠の `border-[0.09rem]`・`border-[0.12rem]` は、まだ名前が無く、`ui/` に 20 回、画面に 4 回書かれている）。

## 言葉（様子の 1 言）

灯りの横・行・札に出す 1 言は、短い形。`src/status-words.ts` の `STATUS_WORDS` から取る（通話の様子は `calls/ongoing.ts` の `ACTIVITY_WORDS`）。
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

文言を変える時は、先に `grep -rn "その文言" apps/web/e2e/*.ts`（e2e は、役割と名前と文言で書いてある）。

## いまの借り（揃っていない所。直したら消す）

2026-12-01 に、全部の画面を型に載せ替えた（スマホの崩れ 161 件 → 0 件。`ui/` の外の見た目の class 1150 → 670）。残り:

- 言葉: いまの様子の端末の行「つながっています／つながっていません／いまは分かりません」（管理の端末の行も）、
  放送で選べない訳「いまは、つながりません／端末がありません」は、e2e が見ているので、まだ `STATUS_WORDS` に揃えていない（管理の部屋の様子は、2026-12-02 に「呼べる／つながらない／分からない」に揃えた）。
- `ListRow`: リンク（`<a>`）にできない・下にいくつかのボタンと知らせを置けない（音の行は、`LineRow` に移したので、いま困る所は無い）。
- 使っていない部品が `ui/` に残っている: `Tile.tsx`・`Tabs.tsx`・`Hero.tsx` の `Hero` と `Clock`・`Card.tsx` の `Card`（使っているのは class の `CARD` だけ）・`Button` の `variant="lamp"`・`use-wide.ts` の `useWide`。消すか、使うかを決める。
- 見出し: `PageHeading` を使っているのは管理だけ。人・部屋の一覧・登録（`kiosk/Pair.tsx`）・ホームは、自前の class のまま（クライアントの面は `PageHead`）。
- 広い画面で 4rem に足りない押す所: ダイアログの「閉じる」（3.5rem）、`CheckChips`・文字サイズ・画面の色・`SwitchField` の行（3rem）。
- 色が変わる動き（`transition` で色・枠・塗り）が、`.pressable`・入力の枠・絵の灯りに残っている（決まりは「動かすのは transform と opacity だけ」）。
- 影の書き方が 2 つある: `shadow-[var(--shadow-card)]`（暗い時に塗り替わる）と、そのままの `shadow-*`。
- コードの注釈に、前の見た目の「青」が残っている（`index.css`・`ui/Button.tsx`・`ui/Tabs.tsx` など）。
- `Button`: 中の絵の大きさを決めるのは `big` だけ。ほかの大きさでは、画面が `className="size-7 shrink-0"` のように書いている。
- 見た目の class が多く残る所: 通話（`calls/call-parts.tsx`・`CallLayer.tsx`。暗い地の特別な面。2026-12-02 に、クライアントの形の `client:` を足して、183 → 210 に増えた）・地震の知らせ（`alerts/`）。`client/` の中は `manage/HomeSettingsDialog.tsx` の 1 つだけ。
- 通話: 360×640 で 3 人より多い時、自分の窓が下に回って、場面の中を送る。文字サイズ「大」の 360 では、呼ばれた時の「出ない」が、送らないと見えない。
- 検査（`inspect.ts`）が拾わない物: 「…」で切れた字（わざとと数える）・英字の途中で折れた字。写真で見る。
- `shoot.ts` に場面が無いダイアログ: 天気とニュース（`HomeSettingsDialog`）。
- クライアントで、まだ形をそろえていない物: 「音を鳴らす」（`screens/room/SoundDialog.tsx`）。
- キオスク（`kiosk/`）とクライアント（`client/`）を分ける途中（利用者が決めた。2026-12-01 に、側だけの物を分けた）。キオスクだけの面は、2026-12-02 に `kiosk/` へ移し（キオスクは、壁のタブレットの大きさだけ。どの幅でも左のレール）、`screens/` には、両方の側が使う物だけが残る。側ごとに作り直したら、この表の「スマホ／広い画面」を「クライアント／キオスク」に書き直す。それまでも、片方の側だけの物を `screens/`・`ui/` に足さない。
