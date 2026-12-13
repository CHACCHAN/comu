# 地震の知らせ（`apps/web/src/alerts/`）

> タブレットが P2P地震情報に直につないで受けた知らせと、合図 `{ type: "alert", alert }`（ほかのタブレットが受けて api に渡した物）から、緊急地震速報（画面いっぱいの赤い面と、くり返す音）と、地震情報（上の帯）を出す所。
> 地震の知らせは、タブレットだけの働き。

## 役目

受け持つ事:

- タブレット（端末トークンの画面）が、P2P地震情報に直につなぐ（`useQuakeFeed.ts`・`feed.ts`）。受けた物を、ホームの設定で絞って出し、api にも渡す（`POST /api/home/quake`）。
- 同じ知らせが、自分の口と合図の両方から届いた時に、1 度だけ出す。
- 緊急地震速報（`eew`）を、どの画面の上にも、画面いっぱいに出す。音を、くり返す。続報・取り消しを扱う。
- 地震情報（`quake`）を、画面の上に、帯で、しばらく出す。音は 1 度。
- 管理者が、見え方と音を、その画面だけで試す口（`useAlertPreview`）。
- 知らせの中身を、画面の言葉に直す（`words.ts`）。
- 「緊急地震速報が、いま出ているか」を、ほかの所に知らせる（`useAlertShowing`。暗くしている画面を起こすため）。

受け持たない事:

- 絞り方そのもの（`toAlert`） → `packages/shared/src/quake.ts`（[shared](../packages/shared.md)。api と同じ物）。
- タブレットが渡した物を、家じゅうで 1 度だけにして、つなげなかったタブレットへ配る → api の [home](../api/modules/home.md)。
- 誰に送るか → api の [realtime](../api/modules/realtime.md)。**api は、端末（タブレット）にだけ送る**（`only: "devices"`）。
- 設定の画面（受けるか・場所・震度の下限・音を選ぶ・「試す」のボタン） → `apps/web/src/client/manage/QuakeSettingsDialog.tsx`（[管理の操作](manage.md)）。
- 音そのもの → `apps/web/src/calls/sounds.ts` の `playAlarm`・`playUiSound`（[通話](calls.md) の「音」）。

## 中身

| ファイル | すること |
| --- | --- |
| `AlertProvider.tsx` | 知らせ（自分の口と合図）を受けて、出す・消す・鳴らす・止める。同じ知らせは 1 度だけ（出した物の中身を 50 まで覚える）。`EewScreen`（速報の画面）と `QuakeBanner`（地震情報の帯）も、この中にある |
| `useQuakeFeed.ts` | 端末トークンの画面だけが、`GET /api/home/quake` で聞いた口へ、直につなぐ（`null` の間は、つながない）。届いた物を、ホームの設定（`quakeSettingsOf`）で絞って出し、知らせになりうる物（`quakeIdOf`）を api に渡す（`relayQuake`） |
| `feed.ts` | P2P地震情報に、つなぎ続ける口（`createQuakeFeed`）。切れた・断られたら 2 秒後から、倍にして 5 分まで空けて、つなぎ直す。何かが届いたら 2 秒に戻す。10 分黙ったら、つなぎ直す |
| `feed.test.ts` | `feed.ts` の試験 |
| `words.ts` | 言葉に直す関数（震度・震度の幅・津波の 1 行・いつどこで・震度と大きさ）。React にも、ブラウザにも頼らない |
| `words.test.ts` | `words.ts` の試験 |

## 外との約束

### 出している物

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `AlertProvider` | 子を包む | `apps/web/src/App.tsx`（`CallProvider` の内側） |
| `useAlertShowing()` | `boolean`。緊急地震速報が、いま画面に出ているか | `kiosk/KioskApp.tsx`（`useDimWhenIdle` に渡す。出ている間は、暗くしない・暗ければ戻す。[キオスク](kiosk.md)） |
| `useAlertPreview()` | `{ previewing, preview }`。`preview(kind, { sound, local })` | `client/manage/QuakeSettingsDialog.tsx` |
| `AlertPreview` | `"eew" \| "quake"` | 同上 |
| `words.ts` の関数と型 | `scaleText`・`scaleRangeText`・`tsunamiText`・`tsunamiTone`・`quakeHeadline`・`quakeDetail`・`EewAlert`・`QuakeAlert` | `AlertProvider.tsx` |

### 受ける合図

`{ type: "alert", alert }`。`alert` は `packages/shared/src/home.ts` の `homeAlertSchema`（`HomeAlert`）:

- `kind: "eew"` … 緊急地震速報。`id`・`eventId`（同じ地震の続報は、同じ）・`cancelled`・`issuedAt`・`hypocenter`（震源。無ければ null）・
  `areas`（`name`・`scaleFrom`・`scaleTo`・`mine`＝選んだ場所の都道府県か）。
- `kind: "quake"` … 地震情報。`id`・`occurredAt`・`hypocenter`・`magnitude`・`maxScale`・`localScale`・`localName`・
  `tsunami`（`none`・`unknown`・`checking`・`slight`・`watch`・`warning`）。

### ほかから読む物

- `useHome(signedIn).data?.settings.quakeAlarmSound` … 管理者が選んだ、速報の音。どの面を開いていても、鳴らす前に分かっているように、ここで持っておく。
- 根の要素の `--alert-space` … 地震情報の帯の高さ（px）。`QuakeBanner` が入れ、画面の枠（キオスクは `ui/Shell.tsx` の `AppShell`、クライアントは `ui/WebPage.tsx` の `WebShell`）と、ホームの広げた面（`kiosk/home/HomeBoard.tsx`）が、その分だけ空ける。

## 動き

### 長さ（`AlertProvider.tsx` の頭の値）

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `EEW_SHOW_MS` | 180,000 ms（3 分） | 緊急地震速報を、出しておく長さ（人が閉じなければ） |
| `EEW_SOUND_MS` | 30,000 ms | 速報の音を、鳴らしておく長さ |
| `CANCEL_SHOW_MS` | 20,000 ms | 「取り消されました」を、出しておく長さ |
| `QUAKE_SHOW_MS` | 120,000 ms（2 分） | 地震情報を、出しておく長さ |
| `MAX_AREAS` | 10 | 一覧に出す地域の数。越えた分は「ほか n 地域」 |
| `PREVIEW_MS` | 画面 30,000・音 10,000・地震情報 10,000 ms | 試しに出す時の長さ（本番より短い） |

### 緊急地震速報（`eew`）

1. 合図が届く。いま出している速報と `eventId` が違えば、前の音を止めて、`playAlarm(EEW_SOUND_MS, alarmSound)` で鳴らし始める。
2. `EewScreen` を出す。`<dialog>` を `showModal()` で開くので、もう開いている画面（通話・ダイアログ）の上に出る。`role="alertdialog"`、名前は「緊急地震速報」。開いた時のフォーカスは、画面そのもの（`tabIndex={-1}`。初めから「閉じる」に枠が付いていると、選んであるように見えるため）。
3. 3 分のタイマーを、掛け直す。
4. **続報**（同じ `eventId`）は、中身を入れ替えるだけ。**音は、鳴らし直さない。** タイマーは、掛け直す。
5. **取り消し**（`cancelled: true`）:
   - いま出している速報と `eventId` が同じ時だけ、受ける。**出していない速報の取り消しは、捨てる。**
   - 音を止め、赤い面をやめて（ふつうの面の色）、「さきほどの緊急地震速報は、取り消されました。」と出す。20 秒で消える。
6. 「閉じる」か Esc（`onCancel`）で、閉じる。閉じると、音も止まる。通話の画面と違って、Esc で閉じられる。

形（iOS の緊急速報の形。2026-12-13）: 後ろの画面を暗くして隠し、その上に、画面いっぱいに近い、大きな赤い丸い板（`rounded-pane`。まわりに 0.5〜1rem の余白）を 1 枚。見出しは、太く大きく。取り消された時は、板が、ふつうの面の色になる。板はガラスにしない（字が、後ろに左右されない）。ガラスは「閉じる」だけ。入りきらない時は、板ごと送れる。

板に出す物（上から）:

- 「緊急地震速報」と「強い揺れに、警戒してください」。
- 自分の地域（`mine` の、初めの 1 つ）と、予想される震度の幅（`scaleRangeText`）。`mine` が 2 つ以上なら、名前の後ろに「など」。
- 震源（`hypocenter` がある時だけ）。
- 「強い揺れが予想される地域」の一覧（10 まで）。地域ごとに、細い線の丸薬の札。自分の地域には、塗った札と「ここ」の印（色だけで見分けさせない）。
- 板が開いている間、下に隠れているページを、画面の外へよける（`<dialog>` に `data-covers-page`。決まりは `calls/call.css` の終わり。訳は、[通話](calls.md) の「形」）。
- 速報の画面は、開いているダイアログ（管理者の「地震の知らせを決める」・キオスクの「その他」など）の上の物だと、UI SDK に知らせる（`ui/over-layers.ts` の `useOverLayers`。知らせないと、「閉じる」を押した時に、下のダイアログが閉じて、速報の画面が残る。[通話](calls.md) の画面と同じ）。
- 「閉じる」（共通の `Button`）。画面をおおう `<dialog>` の中なので、`OnPane`（`ui/on-pane.ts`）で包み、すっかり覆ったガラスにする（うすい透明なガラスのままだと、下に隠れているページが、ガラスに写る。[通話](calls.md) の「形」と同じ訳）。
- 断り書き:「気象庁の緊急地震速報（警報）を、P2P地震情報から受けています。届くのが遅れる・届かないことがあります。」

音（`calls/sounds.ts` の `playAlarm` → `loopAlarm`）:

- 管理者が選んだ音（comu の 4 つの音 `two-tone`・`hi-lo`・`buzzer`・`bell` のどれか、または `custom`＝自分で入れた音）を、止めるまで、長くても 30 秒、くり返す。
- 知らない名前（新しい api が足した音）と、`custom` なのに入れた音が無い・開けていない時は、初めの音（`DEFAULT_QUAKE_ALARM_SOUND`）で代える。**音が鳴らないままにはしない。**
- ブラウザが、まだ音を出させない時（人が 1 度も触っていない）は、速報の間、1,000 ms ごとに、出せるようになるのを試す。
- 通話の途中でも鳴らす。

### 地震情報（`quake`）

1. 合図が届く。前に知らせた地震と `id` が違えば、`playUiSound("notice")` を 1 度鳴らす。**同じ地震の続きの情報は、中身だけを入れ替える**（音は、初めの 1 度だけ）。
2. `QuakeBanner` を、画面のいちばん上に出す（`role="status"`）。2 分のタイマーを、掛け直す。
3. 帯は、下の画面に重ねない: 帯の高さを、根の要素の `--alert-space` に入れ（`ResizeObserver` で追いかける）、画面の枠が、その分だけ上を空ける。消えたら、元に戻す。
4. 下の画面は、そのまま使える（帯の外は、押すのを通す）。
5. **緊急地震速報が出ている間は、帯を出さない**（`quake !== null && eew === null` の時だけ）。速報が消えると、残っていれば出る。
6. 「地震情報を閉じる」で閉じる（共通の `Button`＝ガラスの丸薬。狭い画面では、印だけを見せ、「閉じる」の字は読み上げだけ）。

帯の形（iOS の、上から出る知らせの形。2026-12-13）: 画面の上の端から少し離した、角の丸い面（`rounded-card`。幅は 80rem まで）。灯りの色のうすい地に、灯りの色の縁（影は付けない・ガラスにしない）。左に、濃い茶の丸に載せた「！」（跳ねない）。津波の 1 行は、角の丸い札（海から離れる時は赤）。狭い画面では、上の段に「！」・いつどこで・「閉じる」、その下に、震度と津波の 1 行を、幅いっぱいに。広い画面では、「！」の右に全部を縦に並べ、震度と津波の 1 行は、「閉じる」の下まで使う（縦に置いたタブレットでも、折れないように）。

帯に出す言葉（`words.ts`）:

| 行 | 関数 | 例 |
| --- | --- | --- |
| 1 行目 | `quakeHeadline` | 「21 時 28 分ごろ、和歌山県北部で地震がありました」（震源が無ければ「…ごろ、地震がありました」）。時刻は、端末の時計の時と分 |
| 2 行目 | `quakeDetail` | 「千葉は 震度 3・最大 震度 4・マグニチュード 4.3」。分からない物は、言わない |
| 津波の 1 行 | `tsunamiText`・`tsunamiTone` | 下の表。`unknown` の時は、1 行そのものを出さない |

| `tsunami` | 言葉 | 出し方（`tsunamiTone`） |
| --- | --- | --- |
| `none` | 「この地震による津波の心配は、ありません。」 | `safe`（チェックの印） |
| `slight` | 「海面が少し変わるかもしれませんが、被害の心配はありません。」 | `safe` |
| `checking` | 「津波があるかは、調べている所です。」 | `check` |
| `watch` | 「津波注意報が出ています。海や川から離れてください。」 | `warn`（赤） |
| `warning` | 「津波の予報が出ています。テレビやラジオで、確かめてください。」 | `warn` |
| `unknown` | （出さない） | `null` |

震度の言葉は、`packages/shared` の `quakeScaleWord`（`45` →「5 弱」など）。`scaleRangeText(from, to)` は、
「震度 5 弱」「震度 4 から 5 弱」、上限が 99 なら「震度 5 弱 程度以上」。下限が分からなければ、上限だけ。どちらも分からなければ null。

### 試す（`useAlertPreview`）

管理の「地震の知らせを決める」が、`preview(kind, { sound, local })` を呼ぶ。**この画面だけに出す。家じゅうには、出さない・鳴らさない**（api を通らない）。

- `sound` は、速報で鳴らす音。まだ保存していない、選びかけの音でも確かめられる。`local` は、絞っている都道府県の名前（無ければ null）。
- `eew`: 作り物の速報（`id`・`eventId` は `preview`。地名に「試し」と入る）を出し、音を 10 秒、画面を 30 秒。
- `quake`: 作り物の地震情報を、10 秒。音（`notice`）は 1 度。
- 試しの間は、「これは、試しの表示です。地震は、起きていません。」と添える（`trial`）。
- **本物が届いたら、本物に替わる**（`previewing` を外して、届いた知らせを出す）。
- 地震情報の帯は、後ろの画面に出る。だから、試している間、設定のダイアログは引っ込む（`QuakeSettingsDialog.tsx` の `away`）。

人の画面（スマホ・パソコン）に、地震の知らせが出るのは、この「試す」の時だけ。

### 暗くしている画面を起こす

タブレットのアプリは、しばらく触らないと、ディスプレイを暗くする。`kiosk/KioskApp.tsx` は、`useAlertShowing()` を `useDimWhenIdle` に渡す。
緊急地震速報が出ている間は、暗くしない。暗ければ、戻す。地震情報（帯）では、起こさない（`showing` は、`eew` だけを見る）。

## 決まりと、その訳

- **地震の知らせは、タブレットだけ**（利用者が決めた）。この `AlertProvider` は、人の画面にも置いてあるが、api が端末にしか送らないので、
  人の画面では、合図が届かない。出るのは「試す」だけ。画面の側で「タブレットか」を見て分けては、いない。
- **届いた時に開いていた画面にしか、出ない。** あとから開いた画面には、出し直さない（合図は、取っておかれない）。
- **速報の続報で、音を鳴らし直さない。** 続報は、数秒おきに何度も来る。そのたびに頭から鳴らすと、音が途切れて聞こえる。
- **出していない速報の取り消しは、捨てる。** 「取り消されました」だけが出ると、何の事か分からない。
- **色だけで伝えない。** 自分の地域は「ここ」の印、津波は言葉、安心してよい時はチェックの印。
- **形は、iOS の知らせの形**（キオスクもクライアントも同じ。2026-12-13 に、Liquid Glass へ移した）: 速報は、暗くした画面の上の、大きな赤い丸い板。地震情報は、上から出る、角の丸い面。**板と面は、ガラスにしない**（いちばん読みやすさが要る。後ろの画面が透けると、字が読みにくくなる）。ガラスは、押す所（「閉じる」）だけ。赤は、危ない知らせ（速報・海から離れる）だけ。跳ねる「！」・影は、付けない。
- **決まった報知音（NHK のチャイム音など）は、使わない・まねもしない**（`sounds.ts` の `ALARMS` の注意書き。権利を持つ所の許しが要る）。
- **P2P地震情報は、無保証。** スマホやテレビの緊急地震速報の代わりには、ならない。だから、速報の画面に、断り書きを出す（[開発計画](../plan.md)）。
- 踏みやすい穴:
  - `quakeHeadline` の時刻は、端末の時計（`Date#getHours`）で出す。端末の時刻帯が日本でないと、ずれる。
  - 帯の高さは、字の大きさと幅で変わる。固定の値で空けずに、`--alert-space` を使う。
  - 速報の画面も、通話の画面も、`<dialog>` の `showModal()`。上になるのは、後から開いた方。通話の途中に速報が届けば、速報が上に出る。
    速報が出ている間に、呼び出しが届いた時の重なりは、未確認。

## 試験

| 試験 | 確かめる事 |
| --- | --- |
| `apps/web/src/alerts/words.test.ts`（4 件） | 震度の幅の言葉・地震情報の 2 行・津波の言葉（分からない時は言わない）・津波の出し方 |
| `apps/web/src/alerts/feed.test.ts`（4 件） | つなぐ・JSON でない物を捨てる・閉じる／切れたら、つなぎ直す・やめた後は、つなぎ直さない／断られ続けると間を倍に・届いたら戻す／黙ったら、つなぎ直す |
| `apps/web/e2e/home.spec.ts`「緊急地震速報を受けると…」 | タブレットの画面が赤くなって音が鳴る・取り消し・地震情報も届く・**人の画面には、どれも出ない**・つなぐのはタブレットだけ・「受けない」にすると、つながない |
| `apps/web/e2e/home.spec.ts`「P2P地震情報につなげなかったタブレットにも…」 | 2 台目が断られても、1 台目が受けた速報が、api から届く・閉じた後に、もう 1 度は出さない |
| `apps/web/e2e/home.spec.ts`「管理者は、緊急地震速報の音を…」 | 音を聞き比べて選べる・自分で入れた音が鳴る |
| `apps/web/e2e/tablet-app.spec.ts`「暗い間に緊急地震速報が届くと…」 | ひとりでに明るくなって、画面に出る。出ている間は、暗くならない |
| `apps/web/src/realtime/client.test.ts` | 合図 `alert` を受けて渡す・形の違う知らせは捨てる |
| `apps/web/e2e/design-preview/shoot.ts` の `quake-eew`・`quake-banner`・`dialog-edit-quake` | 見た目 |

e2e は、本物の P2P地震情報には、つながない。`e2e/stack/support.ts` が、作り物の配信（WebSocket）を立て、タブレットの画面が、そこへつなぐ。
試験が `sendQuake(eew(…))`・`sendQuake(quakeInfo(…))`（`e2e/home-support.ts`）で流す。音は聞けないので、
画面が鳴らし始めた音を、ページの中で数える（`HEAR_SOUNDS`）。くわしくは [画面を通した試験](e2e.md)。

## つながり

- [api の home](../api/modules/home.md) … タブレットが渡した知らせを絞る・1 度だけにする・`home.alert` を出す。つなぐ口（`GET /api/home/quake`）
- [api の realtime](../api/modules/realtime.md) … `alert` を、端末にだけ送る
- [shared](../packages/shared.md) … `HomeAlert`・`quakeScaleWord`・`QuakeAlarmChoice`（`packages/shared/src/home.ts`）・`toAlert`・`quakeIdOf`・`quakeSettingsOf`（`packages/shared/src/quake.ts`）
- [通話](calls.md) … `sounds.ts`（`playAlarm`・`previewAlarm`・`playUiSound`）
- [管理の操作](manage.md) … 「地震の知らせを決める」
- [合図の受け取り](realtime.md) … 合図が届く道
- [キオスク](kiosk.md) … `KioskApp`（暗くする・起こす）
- [両方が使う面](screens.md) … 帯の高さ（`--alert-space`）の分、下がる面
- [開発計画](../plan.md) … 7 章「ホームの画面」の、地震の知らせの決まり

## まだの事

- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。分けるのは、幅ではなく、道＝`/kiosk` と `/ui`。→ [開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)）。
  地震の知らせは、タブレットだけの働きだが、`AlertProvider` は 1 つで、`App.tsx` が、どちらの側の上にも置いている: キオスクでは本物の知らせ、クライアントでは管理者の「試す」（`useAlertPreview`）を受け持つ。2026-12-02 に、置き場所は、いまのままと決めた（作った側が決めた）。
- 届いた時に画面を開いていた相手にしか、出ない（[開発計画](../plan.md#分かっていてまだ直していないこと)）。
