# 入口（`apps/web/src/entry/`）

> 送り主が、まだ分からない時に出る画面。送り主を確かめている間（`Starting`）と、api に届かない時（`Unreachable`）。
> 送り主が分かると、道に合わせて、[キオスク](kiosk.md)（`/kiosk`）か、[クライアント](client.md)（`/ui`）の画面になる。

## 役目

受け持つ事:

- 送り主が、まだ 1 度も分かっていない時の画面（`Status.tsx` の `Starting`・`Unreachable`）。どちらの側でもない物なので、ここに置く。

受け持たない事:

- どの画面を出すかを決める事は、`apps/web/src/App.tsx` の `Dispatch`（道 `/`）・`apps/web/src/kiosk/KioskSide.tsx`（道 `/kiosk`）・`apps/web/src/client/ClientSide.tsx`（道 `/ui`）。[web の全体](README.md) の「最初の画面の出し分け」。ここの部品は、出されるだけ。
- ログインの画面（`Login`）は `apps/web/src/client/`（[クライアント](client.md)）。2026-12-01 までは、ここに「ようこそ」（`Welcome.tsx`。ログインか、タブレットの登録かを選ぶ）があった。
- タブレットの登録（`Pair`）は `apps/web/src/kiosk/`（[キオスク](kiosk.md)）。2026-12-01 までは、ここにあった。
- 送り主が分かった後で、合図が切れた時の知らせ（`ConnectionNotice`）は `apps/web/src/realtime/`（[合図の受け取り](realtime.md)）。
- 見た目の型（枠 `WebFrame`・画面の顔 `PageHero`。どちらも `ui/WebPage.tsx`）は `apps/web/src/ui/`（[部品](ui.md)）。
- アプリの殻の「つながりません」（画面そのものを読めない時）と、つなぐ先を決めるページは `apps/tablet`（[タブレットのアプリ](../tablet/README.md)）。

## 中身

| ファイル | すること |
| --- | --- |
| `Status.tsx` | `Starting`（送り主を確かめている間）・`Unreachable`（api に届かない） |

このディレクトリに、試験のファイル（`*.test.ts`）は無い。

## 外との約束

| 部品 | props | 出る時 |
| --- | --- | --- |
| `Starting` | なし | 送り主を確かめている間（`useMe` が、まだ 1 度も答えていない） |
| `Unreachable` | `error`・`onRetry` | api に届かない（1 度も送り主が分かっていない時） |

使う所は 3 つ: `App.tsx` の `Dispatch`（`/`）・`kiosk/KioskSide.tsx`（`/kiosk`）・`client/ClientSide.tsx`（`/ui`）。どれも、同じ形で出す（`me.data === undefined` の時に、待っていれば `Starting`、失敗していれば `Unreachable`。`onRetry` は `me.refetch()`）。

`entry/` は、`kiosk/`・`client/`・`screens/` を import しない。使うのは `ui/` と、`src/` の直下の `messages.ts`（`errorMessage`）。

## 動き

- `Starting`: 枠（`WebFrame`。上に「comu」、下に文字サイズ。線は引かない。後ろは、どの画面とも同じ地＝`src/glass.css` の、うすいグラデーション）だけを出す。待っている印（3 つの点）は、350ms 遅れて出る（すぐに済む時は、何も出ない）。読み上げには「読み込んでいます」。
- `Unreachable`: 同じ枠に、入口の顔（`PageHero`。ログインの画面と同じ形）。大きな見出し「いまは使えません」・訳（`errorMessage(error)`。届かない時は「サーバーに届きません。Wi-Fi を確かめて、もう一度試してください。」）・主役のボタン「もう一度試す」（黄のガラス。`Button` の `primary`）と、その横に静かな 1 行「つながるまで、自動で試し続けます」（`useMe` が 5 秒ごとに試す）。広い画面では、右の、角の丸い面（`PANEL`）の升に絵（タブレットからサーバーへ、点が向かっていく。くり返す動きは、その点だけ）。スマホでは、絵は下に回る。
- サーバーが止まっていても、タブレットにはこれが出る（アプリの殻の「つながりません」は、画面そのものを読めない時の物。[タブレットのアプリ](../tablet/README.md)）。
- 1 度でも送り主が分かった後は、確かめ直しに失敗しても、これらは出ない（それぞれの側が、分かっている送り主の画面を出し続ける）。
- アプリの中で `/` を開いた時は、`Dispatch` が、送り主を待たずに `/kiosk` へ移す。そこで、`KioskSide` が、`Starting`・`Unreachable` を出す。

## 決まりと、その訳

- **こわがらせない。** `Unreachable` に、赤は使わない。「いま、つなごうとしている」ことを、絵で見せる。
- **枠は `WebFrame`**（行き先の無い画面の枠。`ui/WebPage.tsx`）。次に出る画面（ログインの画面・登録の番号）も同じ枠なので、上と下の帯が同じ場所に出て、替わる時に、がたつかない。2026-12-02 に、ココアの帯の `Shell` と `ui/BigNotice.tsx` から替えた（どちらも消した）。
- **くり返す動きは、`Unreachable` の点の 1 つだけ。**
- **側だけの物は、ここに置かない。** ここに置くのは、送り主が分かる前の、どちらの側でもない物だけ。ログインは `client/`、登録は `kiosk/`。

## 試験

小さな試験は無い。画面を通した試験（`apps/web/e2e/*.spec.ts`。[画面を通した試験](e2e.md)）にも、`Starting`・`Unreachable` の言葉（「いまは使えません」）を見ている spec は、無い。`e2e/tablet-app.spec.ts` の「サーバーに届かない間は…」が見ているのは、アプリの殻の「つながりません」（別の物）。

見た目（[エージェントの道具](../operations/agents.md) の「画面を作る・直す時」）: `apps/web` で `SHOOT_SIZES=small,phone SHOOT_SCROLL=1 bun e2e/design-preview/shoot.ts unreachable`。場面（`shoot.ts` の `SCENES`）は `unreachable` の 1 つ。`Starting` には、場面が無い。

## つながり

- [web の全体](README.md)（起動の流れ・道・最初の画面の出し分け）
- [キオスク](kiosk.md)（`/kiosk`。`KioskSide`・タブレットの登録）・[クライアント](client.md)（`/ui`。`ClientSide`・ログインの画面）
- [部品](ui.md)（`WebFrame`・`PageHero`・文字サイズ）
- [合図の受け取り](realtime.md)（送り主が分かった後の、つながらない時の知らせ）
- [タブレットのアプリ](../tablet/README.md)（つなぐ先・アプリの殻）
- [画面を通した試験](e2e.md)・[開発計画](../plan.md)

## まだの事

- **道を分けた時に、ここは `Status.tsx` だけになった**（2026-12-01）。ログインの画面は `client/Login.tsx`、タブレットの登録は `kiosk/Pair.tsx` へ移した。→ [開発計画](../plan.md) の 9 章
- `Status.tsx` に残る class は、並べ方と大きさと、遅れて出す動き（`animate-fade`・`[animation-delay:350ms]`）だけ（`className` は 7 つ。2026-12-13。色・角・線は、`WebFrame`・`PageHero`・`Button` が持つ）。数える道具だった、スキルの `visual-classes.sh` は、スキルと一緒に消えた（2026-12-13）。
