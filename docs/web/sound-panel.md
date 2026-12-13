# サウンドパネル（`apps/web/src/sound-panel/`）

> 効果音を、選んだタブレットで鳴らす所。鳴らす側の並び（`SoundPanel`）。キオスクとクライアントの、両方の側が使う。
> 鳴らされる側の受け口（`useSoundEffectReceiver`）は、壁のタブレットだけの物なので、`apps/web/src/kiosk/` にある（[キオスク](kiosk.md)）。

## 役目

受け持つ事:

- 効果音の、大きな升のボタン（角の丸い、色の付いたガラス）の並びを出す。押すと、選んだタブレット 1 台で鳴るように、api へ頼む。
- 鳴らせた時の手ごたえ（紙ふぶき・隅の印・下の知らせ）と、鳴らせなかった時の訳。

受け持たない事:

- タブレットの側で、合図 `soundEffect` を受けて、音を鳴らし、誰が鳴らしたかを出す事 → `apps/web/src/kiosk/use-sound-effect-receiver.ts`（[キオスク](kiosk.md) の「効果音を受ける」。2026-12-01 に、ここから移した）。
- 並びを開く所（「音を鳴らす」のダイアログ） → `apps/web/src/screens/room/SoundDialog.tsx`。入口は、タブレットのカードの「音」（[両方が使う面](screens.md)）。
- 音を作る・鳴らす・止める → `apps/web/src/calls/sounds.ts` の `playSoundEffect`（[通話](calls.md) の「音」と同じファイル）。
- 効果音を入れる・外す・試しに聞く（管理者） → `apps/web/src/client/manage/SoundEffectsDialog.tsx`（[管理の操作](manage.md)）。
- 効果音の一覧・鳴らす頼み・ファイルを取る、の api の呼び出し → `apps/web/src/queries.ts`（`useSoundEffects`・`usePlaySoundEffect`・`fetchSoundEffectFile`）。
- どのタブレットへ届けるか → api の [sounds](../api/modules/sounds.md)。

## 中身

| ファイル | すること |
| --- | --- |
| `SoundPanel.tsx` | 効果音の並び。音ごとの絵（`SoundPicture`）とガラスの色（`lookOf`）、鳴らせた時の紙ふぶき（`Burst`）も、この中 |

このディレクトリに、試験のファイル（`*.test.ts`）は無い。確かめているのは e2e（下の「試験」）。

## 外との約束

### 出している物

| 物 | 形 | 使う所 |
| --- | --- | --- |
| `SoundPanel` | `{ device: Device }`（鳴らす先のタブレット） | `screens/room/SoundDialog.tsx` |

### 使う api

| 道 | 使う所 | 中身 |
| --- | --- | --- |
| `GET /api/sounds/effects` | `useSoundEffects()` | 効果音の一覧。初めから入っている 4 つが先、管理者が入れた物は、入れた順（30 個まで） |
| `POST /api/sounds/effects/:id/play` | `usePlaySoundEffect()` | 本文は宛先。`{ deviceId }`（タブレット 1 台）か `{ roomId }`（その部屋の全部）。返事は `{ played }`（鳴らした台数） |
| `GET /api/sounds/effects/:id/file?v=<版>` | `fetchSoundEffectFile(effect)` | 管理者が入れた効果音の中身。`SoundPanel` は使わない（受ける側の `kiosk/use-sound-effect-receiver.ts` が、鳴らす時に取る） |

**画面が使う宛先は、いまは `{ deviceId }` だけ**（`SoundPanel` は、いつも 1 台へ頼む）。api は `{ roomId }` も受ける。

効果音の形（`packages/shared/src/sounds.ts` の `soundEffectSchema`）:

- `{ kind: "built-in", id, name }` … 初めから入っている物。`id` は `pinpon`（ピンポン）・`chime`（チャイム）・`fanfare`（ファンファーレ）・`boo`（ブッブー）。ファイルを持たず、画面が、その場で作る。
- `{ kind: "file", id, name, version }` … 管理者が入れた物。`id` は uuid。

### 鳴らした後に届く合図（受けるのは、キオスク）

`{ type: "soundEffect", effect, from }`。`from` は `{ kind: "user" | "device", name }`（鳴らした人・端末）。
api は、鳴らす先の、いまつながっているタブレットにだけ送る。**鳴らした端末自身には、送らない。** 受けて鳴らすのは `kiosk/use-sound-effect-receiver.ts`（[キオスク](kiosk.md)）。

## 動き

### 鳴らす側（`SoundPanel`）

1. `useSoundEffects()` で一覧を取る。取れるまでは、回る印。取れなければ、訳（`errorMessage`）。
2. 効果音ごとに、升のボタンを 1 つ（iOS のコントロールセンターの升の形: 角の丸い升に、絵と名前。`ui/PadButton.tsx`＝Liquid Glass の `GlassButton` の、色の付いたガラス。2026-12-13）。読み上げの名前は「「<名前>」を鳴らす」。並びの名前は「効果音」、面の名前は「サウンドパネル」。
   スマホは 2 列、広い画面は、幅に合わせて並ぶ。
3. 押すと `usePlaySoundEffect().mutate({ effectId, target: { deviceId: device.id } })`。
4. 頼んでいる間は、**どのボタンも押せない**（押した物だけは、薄くしないで、回る印を出す）。
5. 鳴らせたら:
   - 紙ふぶきが、真ん中から 1 度だけ弾ける（`Burst`。10 枚）。絵は、跳ねない（押した手応えは、ガラスが、ふくらんで見せる）。
   - ボタンの隅に、鳴らせた印（黄の丸にチェック）。次の音を鳴らすまで、残る。
   - 下に、知らせ（`useToast`）:「「<タブレットの名前>」で「<効果音の名前>」を鳴らしました」。
   - 同じ音を続けて押しても、数（`played.count`）が進むので、動きは出し直される。
6. **並びは開いたまま。** 続けて鳴らせる（`SoundDialog` も、鳴らしても閉じない）。
7. 鳴らせなかったら、並びの下に、訳を出す。`nobody_reachable`（つながっていない）は、「いま、このタブレットはつながっていません。」と、ここだけの言葉で言う。ほかは `errorMessage`。

**鳴らした画面では、音は鳴らない。** 鳴るのは、選んだタブレットだけ。だから、手ごたえを、動きと言葉で返す。

絵と色（`lookOf`）:

| 効果音 | 絵（`SoundKind`） | ガラスの色（class。ライブラリが、地の色を読む） |
| --- | --- | --- |
| ピンポン | 玄関の呼び鈴 | `bg-sun-wash` |
| チャイム | 吊るした 3 本の鐘 | `bg-lamp-wash` |
| ファンファーレ | ラッパと旗 | `bg-frame-wash` |
| ブッブー | 吹き出しに × | `bg-surface` |
| 管理者が入れた物 | 音符（どれも同じ） | 上の 4 色を、並びの順に回す |

字が読めなくても、絵で分かるようにするため。絵は、部屋の絵（`ui/RoomPicture.tsx`）と同じ描き方（80×64・同じ線）。

### 鳴らされる側（`kiosk/` の `useSoundEffectReceiver`）

選ばれたタブレットは、合図 `soundEffect` を受けて、音を鳴らし、知らせ「<誰>が「<効果音の名前>」を鳴らしました」を、少しの間だけ出す。
受けるのは、キオスク（`KioskApp`。端末トークンで開いた画面）だけ。クライアント（`ClientApp`）には、置いていない。くわしくは [キオスク](kiosk.md) の「効果音を受ける」。

### どのタブレットで鳴るか（api の側。画面が頼っている事）

`apps/api/src/modules/sounds/effects.ts` の `POST /:id/play`:

- 宛先のうち、**いまつながっていて、鳴らした端末自身でない**タブレットにだけ、合図を送る。
- 1 台も無ければ、409 `nobody_reachable`。
- 効果音が無ければ 404 `sound_effect_not_found`、端末・部屋が無ければ 404 `device_not_found`・`room_not_found`。
- 通話の途中のタブレットにも、送る（止めていない）。

## 決まりと、その訳

- **鳴るのは、選んだタブレット 1 台だけ**（利用者が決めた）。同じ部屋のほかのタブレット・ほかの部屋・人の画面・鳴らした画面では、鳴らない。
- **誰が鳴らしたかを、必ず出す。** 誰もいない所で、ひとりでに音が鳴ると、こわい。
- **鳴らしても、閉じない。** 続けて鳴らして遊ぶ物なので。
- **押せない時は、訳を言葉で。** つながっていないタブレットには、「いま、このタブレットはつながっていません。」。
- **紙ふぶきは、動きを減らす設定の端末では出さない**（`motion-reduce:hidden`）。
- 効果音は、家の音（呼び出し音など。`SOUND_SLOTS`）とは別の物。置き場（表）も、管理の画面も、別。
- 踏みやすい穴:
  - 効果音の一覧は、合図 `changed` の `sounds` で取り直す（`refreshSounds` が、`sounds` と `sound-effects` の両方を古くする）。
    効果音だけの topic は、無い。
  - `SoundPanel.tsx` には、見た目の class（絵・紙ふぶき・鳴らせた印）が、まだ書いてある。升の形そのものは `ui/PadButton.tsx`。「画面は並べるだけ」（[部品](ui.md)）から見ると、借り（「まだの事」）。

## 試験

| 試験 | 確かめる事 |
| --- | --- |
| `apps/web/e2e/sound-panel.spec.ts`（3 件） | 選んだタブレットで鳴り、誰が鳴らしたかが出る。同じ部屋のほかのタブレット・ほかの部屋では鳴らない／管理者が入れた効果音を、タブレットから、ほかの部屋で鳴らせる。外すと、並びから消える／家族の利用者には、効果音を入れる所は出ない |
| `apps/web/e2e/design-preview/shoot.ts` の `rooms-sounds`・`rooms-sound-played` | 見た目（並び・鳴らせた後） |

音そのものは、試験では聞けない。画面が「どの音を鳴らし始めたか」を、ページの中で書き留めて確かめる
（`e2e/home-support.ts` の `HEAR_SOUNDS`: その場で作る音は、波の形と高さ。ファイルの音は、長さ）。
人が触っていなくても鳴るように、Chromium を `--autoplay-policy=no-user-gesture-required` で起こす。くわしくは [画面を通した試験](e2e.md)。

## つながり

- [api の sounds](../api/modules/sounds.md) … 効果音の表・鳴らす頼み・届け先
- [shared](../packages/shared.md) … `SoundEffect`・`SoundEffectSender`・`playSoundEffectRequestSchema`（`packages/shared/src/sounds.ts`）
- [通話](calls.md) … `sounds.ts`（`playSoundEffect`・`previewSoundEffect`・`EFFECTS`）
- [合図の受け取り](realtime.md) … `soundEffect` が届く道・`sounds` の取り直し
- [キオスク](kiosk.md) … 鳴らされる側（`useSoundEffectReceiver`）
- [両方が使う面](screens.md) … タブレットのカードの「音」・`SoundDialog`
- [管理の操作](manage.md) … 「効果音を入れる」
- [部品](ui.md) … `PadButton`・`Toast`・`Notice`・`Spinner`・動き（`Stagger`・`animate-pop`・`animate-confetti`）
- [開発計画](../plan.md#5-通話) … サウンドパネルを足した訳（2026-11-30）

## まだの事

- 部屋あて（`{ roomId }`。その部屋のタブレットの全部）は、api にはあるが、画面からは使っていない。
- **キオスクとクライアントを分ける**（2026-12-01 に、利用者が決めた。[開発計画の 9 章](../plan.md#9-決まったこと決めてほしいこと)）は、ここの分は済んだ: 受ける側（`use-sound-effect-receiver.ts`）は、2026-12-01 に `apps/web/src/kiosk/` へ移し、ここに残ったのは `SoundPanel.tsx` だけ。`SoundPanel` は、両方の側が、部屋の面の「音」（`screens/room/SoundDialog.tsx`）から、同じ物を使う（部品は共通。利用者が頼んだ。2026-12-02）。
- **升の中身（絵・名前・紙ふぶき・鳴らせた印）は、`ui/` の型になっていない。** 升の形（色の付いたガラスの升）は `ui/PadButton.tsx` にしたが、中の並べ方の class は、`SoundPanel.tsx` に残る。
