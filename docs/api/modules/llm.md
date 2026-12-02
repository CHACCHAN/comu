# llm（`apps/api/src/modules/llm/`）

> api と、言葉のモデル（LLM）のつながり。窓口は LiteLLM（OpenAI と同じ形の API）。LLM に触るのは、このモジュールだけ。
> テーブルは持たない。いまある働きは 2 つ: 管理の「部屋の変更」で、部屋の名前から、部屋の絵（SVG）の候補を作る。管理の「キオスクのホーム」の「配置を変える」で、キオスクのホームの配置の案を作る。

## 役目

受け持つ事:

- LiteLLM の `POST /v1/chat/completions` に頼む（鍵は、api だけが持つ）。
- 部屋の絵の候補を作る: 頼み方（絵の決まり）を決め、候補の数（`ROOM_PICTURE_COUNT`＝4）だけ、同時に頼む。
- 返ってきた字から、絵（SVG）を取り出し、**決まった要素と属性だけで組み直す**（そのままでは通さない）。
- 使えるか（接続先が入れてあるか）を、画面に答える。

受け持たない事:

- 絵を保存する事。候補は、どこにも置かない。選んだ絵は、画面が、画像（WebP か JPEG）に焼いて、部屋の画像として送る（[rooms](rooms.md) の `PUT /api/rooms/:id/image`。写真と同じ道）。
- LiteLLM そのもの（モデルの登録・鍵・費用の上限）。comu の外に、別に入れる。
- 画面を、その場で作る事（HTML や部品を LLM に書かせる事）。していない（[開発計画](../../plan.md) の 9 章）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createLlm` と、型 `LlmOptions` |
| `routes.ts` | `createLlm(options)`。HTTP の道（下）。`LlmError` の `code` を、status に直す |
| `chat.ts` | LiteLLM へ、1 回、頼む（`chat`）。URL の作り方（`completionsUrl`）。失敗の型 `LlmError` |
| `room-pictures.ts` | 部屋の絵の頼み方（絵の決まり `RULES`・案ごとの違い `ANGLES`）と、候補をまとめる `drawRoomPictures` |
| `svg.ts` | `sanitizeSvg`。返事の字から、絵を取り出して、組み直す |
| `limit.ts` | `takeTurn`。頼んだ回数を、1 時間ごとに数える（Redis。絵と配置の案を合わせて） |
| `home-layouts.ts` | ホームの配置の案の頼み方（`RULES`・`ANGLES`）と、返事を読む `parseHomeLayout`、案をまとめる `proposeHomeLayouts` |
| `candidates.ts` | `collect`。候補を同時に頼んで、使える物だけを集める（絵と配置の案で同じ） |
| `routes.test.ts`・`svg.test.ts`・`home-layouts.test.ts` | 試験 |

## 外との約束

### `createLlm(options)`

`options`（`LlmOptions`）は `{ baseUrl?, apiKey?, model?, effort?, timeoutMs? }`。`apps/api/src/app.ts` が、`env.LLM_BASE_URL`・`env.LLM_API_KEY`・`env.LLM_MODEL`・`env.LLM_EFFORT` を渡して 1 つ作る。返すのは `{ routes }`（`/api/llm` に載る）。ports は無い（ほかのモジュールの物を使わない）。裏で動く仕事も無い（`startApp`・`stopApp` には出てこない）。

- **使えるのは、`baseUrl` と `model` の両方がある時だけ。** 片方でも無ければ、LLM には頼まない。
- `apiKey` は、無くてよい（鍵の要らない LiteLLM）。ある時は、`Authorization: Bearer …` で付ける。
- `effort`（`LLM_EFFORT`）は、モデルに、どれだけ考えさせるか。ある時は、頼みに `reasoning_effort` として、そのまま付ける（利用者が頼んだ。2026-12-02。「モデルとエフォートを env から変えられるように」）。無ければ、付けない（モデルの既定）。使える値（`low`・`medium`・`high`・`max` など）は、モデルと LiteLLM が決めるので、api は、値を確かめない（受け付けない値なら、LiteLLM が断り、`llm_failed` になる）。
- `baseUrl` は、`http://litellm:4000` でも、`…/v1` まで書いてあってもよい（終わりの `/` も、あってよい）。どれも `…/v1/chat/completions` になる。
- `timeoutMs` は、1 回の頼みを待つ長さ。省けば 90 秒。

### 道

どれも、管理者だけ（`requireAdmin`。頼むたびに、LLM の費用がかかる）。形は `packages/shared/src/llm.ts`。

| 道 | すること | 返す物 |
| --- | --- | --- |
| `GET /api/llm` | 使えるか | `{ llm: { available } }`（`llmStatusResponseSchema`） |
| `POST /api/llm/home-layouts` | ホームの配置の案を作る。本文は `{ hint? }`（`homeLayoutProposalsRequestSchema`。60 字までの希望） | `{ layouts: [[{ kind, x, y, w, h }]] }`（1〜3 つ。`homeLayoutProposalsResponseSchema`。どれも、配置の決まり `homeLayoutSchema` に合う物） |
| `POST /api/llm/room-pictures` | 部屋の絵の候補を作る。本文は `{ name, hint? }`（`roomPicturesRequestSchema`。`name` は部屋の名前、`hint` は 60 字までの希望） | `{ pictures: [{ svg }] }`（1〜4 枚。`roomPicturesResponseSchema`） |

失敗の `code`:

| code | status | いつ |
| --- | --- | --- |
| `llm_unavailable` | 503 | 接続先（URL かモデルの名前）が、入れてない |
| `llm_failed` | 502 | LiteLLM に、つながらない・断られた（鍵が違う・モデルが無い）・返事が読めない |
| `llm_timeout` | 504 | 返事を、待ちきれなかった |
| `llm_no_picture` | 502 | 返事はあったが、使える絵が 1 枚も無かった |
| `llm_no_layout` | 502 | 返事はあったが、使える配置が 1 つも無かった |
| `llm_too_many` | 429 | この 1 時間に頼める回数（`LLM_REQUESTS_PER_HOUR`＝20。家じゅうで）を越えた（LLM には頼まない） |
| `invalid_request` | 400 | 名前が無い・希望が長すぎる（LLM には頼まない） |

LiteLLM が断った時の本文（向こうの言い分）は、画面へは返さない（鍵やモデルの名前を含むことがある）。api のログに、status と、頭の 300 字だけを書く。

### 返す SVG の形

`svg` は、いつも `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…">` で始まり、`</svg>` で終わる（画面の `client/manage/room-picture.ts` が、この頭を当てにしている）。中に入るのは、下の物だけ:

- 要素: `g`・`path`・`rect`・`circle`・`ellipse`・`line`・`polyline`・`polygon`。
- 属性: 形（`d`・`x`・`y`・`width`・`height`・`rx`・`ry`・`cx`・`cy`・`r`・`x1`・`y1`・`x2`・`y2`・`points`）、色と線（`fill`・`stroke`・`stroke-width`・`stroke-linecap`・`stroke-linejoin`・`stroke-dasharray`・`opacity`・`fill-opacity`・`stroke-opacity`・`fill-rule`・`clip-rule`）、置き方（`transform`）。
- 属性の値: 数・色・`rotate(…)` のような置き方に使う字だけ（英数字・空白・`#.,()%+-`）。`url` を含む値は、落とす。
- 長さは `ROOM_PICTURE_SVG_MAX`（20,000 字）まで、形は 80 個まで。

## 動き

### 候補を作る（`POST /api/llm/room-pictures`）

1. 接続先が無ければ、503 `llm_unavailable`。
1. 頼んだ回数を数える（`limit.ts` の `takeTurn`。Redis の、時計の「何時台」ごとの鍵 `llm:requests:<時>`）。この 1 時間に、上限（`options.hourlyLimit`。省けば `LLM_REQUESTS_PER_HOUR`＝20 回＝LLM への頼みは 80 回）を越えていたら、429 `llm_too_many`（LLM には頼まない）。本文のおかしな頼み（400）は、数えない。断った分は、数える。上限は、作った側が決めた（利用者が決めた数ではない。2026-12-02）。
2. `allowSlowReply`（[土台](../platform.md) の `http.ts`）で、この頼みを、サーバーに切らせない（Bun は、何も流れない頼みを 10 秒で切る。LLM の返事は、それより遅いことがある）。
3. `drawRoomPictures` が、候補の数だけ、同時に `chat` を呼ぶ。頼みは 2 つの言葉: 絵の決まり（`system`。英語）と、「部屋の名前・希望・案 n の頼み方」（`user`）。案ごとに頼み方を変える（いちばん分かりやすい物・別の家具・小さな物・正面から見た単純な形）ので、同じ絵が 4 枚にならない。
4. 返事ごとに `sanitizeSvg` を通し、使える絵だけを、頼んだ順に並べる。同じ絵は 1 枚にする。
5. 1 枚でもあれば、それを返す（頼みの一部が失敗していても）。1 枚も無ければ: 全部の頼みが失敗していたら、最初の失敗の訳（`llm_failed` か `llm_timeout`）。返事はあったのに絵が無ければ `llm_no_picture`。

### 配置の案を作る（`POST /api/llm/home-layouts`）

絵と同じ流れ（接続先 → 回数 → `allowSlowReply` → 同時に頼む → 使える物だけ。道の共通の所は `routes.ts` の `answer`、集め方は `candidates.ts` の `collect`）。違う所:

- 頼みは、ます目の決まり（`home-layouts.ts` の `RULES`。英語）: 12 列×8 行・置ける物 5 つと、その意味・いちばん小さい大きさ（`packages/shared` の `HOME_GRID`・`HOME_WIDGET_MIN` から書く）・重ねない・はみ出さない・すき間を作らない・返事は JSON の並びだけ。案ごとに、頼み方を変える（`ANGLES`: 写真を大きく／時計と天気を大きく／いまの様子とニュースを大きく）。
- 返事は、`parseHomeLayout` が、最初の `[` から最後の `]` までを JSON として読み、`homeLayoutSchema`（同じ物は 1 つ・はみ出さない・小さすぎない・重ならない）で確かめる。合わない物は、使わない。通った物は、決まった項目（`kind`・`x`・`y`・`w`・`h`）だけにして、左上から並べる。
- 何も保存しない。画面（管理の「キオスクのホーム」の「配置を変える」の「配置の案を作る」。[管理の操作](../../web/manage.md) の `LayoutProposalStep`）が、選んだ案を盤に置き、管理者が「保存する」を押した時に、ホームの配置（`PUT /api/home/layout`。`home` モジュール）として送る。
- 本物の LLM（`deepseek-v4.1-flash`）で、1 度、頼んだ（2026-12-02）: 3 つのうち 2 つが、決まりどおり。1 つは、同じ物を 2 つ置いていて、落ちた。

### 絵の決まり（`room-pictures.ts` の `RULES`）

comu の部屋の絵（`apps/web/src/ui/RoomPicture.tsx`）と、同じ色・同じ線にそろえる: `viewBox="0 0 96 96"`、色は 4 つ（線 `#2b2119`・主な面 `#d9774a`・明るい面 `#fff8ec`・小さな差し色 `#f5b83d`）、線は太さ 3 の丸い線、物は 1 つ・まん中・地は無し・形は 14 個まで。使える要素は、`svg.ts` が通す物と同じ。

### 絵を取り出す（`svg.ts` の `sanitizeSvg`）

1. 返事の字の、最初の `<svg` から、最後の `</svg>` まで（閉じていなければ、終わりまで）を取り出す。説明の字や Markdown の囲みは、ここで落ちる。
2. タグを順に読む。最初は、根の `svg`（`viewBox` は、数 4 つの形の時だけ使う。違えば `0 0 96 96`。大きさ・位置は捨てる）。
3. 通す要素（形と `g`）だけを、通す属性だけで、書き直す。通さない要素（`script`・`style`・`a`・`image`・`text`・`defs`・`foreignObject` など）は、**その中の形ごと**落とす。形の中身も、落とす。
4. 閉じ忘れた `g` は、閉じる（途中で切れた返事も、残った形で絵にする）。
5. 形が 1 つも残らない・多すぎる・長すぎる時は、使わない（`null`）。

LLM の返した字は、1 文字も、そのままでは出ていかない（出ていくのは、表にある名前と、確かめた値を、こちらで並べ直した物）。

## 決まりと、その訳

- **LLM に触るのは、このモジュールだけ。つなぐのは api だけ**（利用者が決めた。2026-12-01。窓口は LiteLLM）。鍵（`LLM_API_KEY`）は、画面には渡さず、DB にも Redis にも置かない（環境変数だけ）。
- **管理者だけ。** 頼むたびに費用がかかる。家の人の誰もが押せる所には、置かない。
- **接続先が無くても、api は止めない。** 無ければ、画面に「絵を作る」「配置の案を作る」が出ないだけ（`GET /api/llm` が `available: false`）。
- **LLM の返事を、信じない。** 返事は、外から来た字。SVG には、スクリプトや、外を指す物を書ける。だから、api で組み直し（上）、画面は `<img>` でだけ見せ（中の物は動かない）、保存する時は、画像に焼く（SVG のままでは置かない）。3 つの段のどれかが破れても、残りが止める。
- **候補は、保存しない。** 選ばなかった絵を、持っておく訳が無い。
- **LiteLLM の言い分を、画面へ返さない。** ログにだけ。
- 踏みやすい穴:
  - 考える時間の長いモデルでは、1 回が 10 秒を越える。この道は `allowSlowReply` で待つが、api の前に置く物（Ingress など）が、先に切るかもしれない（待てるのは、`timeoutMs`＝90 秒まで）。
  - モデルによっては、絵でない字だけを返す・決まりを守らない。その時は `llm_no_picture` か、枚数が減る。絵の質は、モデルで大きく変わる。
  - 返事の `content` が、字でなく、部品の並び（`[{ type: "text", text }]`）のモデルもある。`chat` は、字の部品をつないで読む。

## 試験

相手は、作り物の LLM の口（`@comu/fake-llm`。[fake-llm](../../packages/fake-llm.md)）。試験ごとに起こして、止める。DB も Redis も使わない。

| ファイル | 確かめている事 |
| --- | --- |
| `routes.test.ts` | 使えるかは、接続先で決まる／1 時間に頼める回数を越えると、LLM に頼まずに断る（`llm_too_many`。本文のおかしな頼みは、数えない）／管理者だけ／候補を 4 枚作り、鍵・モデルの名前・部屋の名前・希望を付けて、案ごとに違う頼みをする／鍵が無ければ `Authorization` を付けない／`effort` を入れてあれば `reasoning_effort` を付け、無ければ付けない／説明の字に包まれた絵・部品の並びの返事も読む／遅い LLM でも、サーバーが途中で切らない（本物の `Bun.serve` を通す）／危ない物は落とし、同じ絵は 1 枚にする／`llm_no_picture`・`llm_failed`（向こうの言い分は返さない）・つながらない・`llm_timeout`・`llm_unavailable`／名前の無い頼み・長すぎる希望は、LLM に頼まずに断る／URL の作り方 |
| `home-layouts.test.ts` | 配置の案を 3 つ作り、希望を伝えて、案ごとに違う頼みをする（ます目の決まりを書いてある）／希望が無くても作れる／管理者だけ／決まりに合わない配置・配置でない返事は使わない（`llm_no_layout`）／失敗・長すぎる希望・頼みすぎ（絵と同じ数え方）／`parseHomeLayout`: 包まれた返事を読む・知らない項目を落とす・重なる・はみ出す・小さすぎる・同じ物が 2 つ・知らない物・空・JSON でない物は使わない |
| `svg.test.ts` | 決まりどおりの絵は、そのまま通る／説明の字と囲みから取り出す／`script`・`style`・リンク・画像・字・イベントの属性・外を指す値を落とす／通さない要素の中の形も通さない／属性の値に引用符や山かっこを入れても、属性ごと落ちる／根の大きさと、おかしな `viewBox` を直す／閉じ忘れを閉じる／絵が無い・形が残らない・多すぎる・長すぎる返事は使わない |

- api の試験の準備（`apps/api/test/setup.ts`）は、`LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`・`LLM_EFFORT` を消す。ほかの試験の api は、LLM に頼まない。
- 画面を通した試験は `apps/web/e2e/rooms.spec.ts`（部屋の絵）と `home.spec.ts`（ホームの配置の案）（[画面を通した試験](../../web/e2e.md)）。
- **本物の LLM で、1 度、確かめた**（2026-12-02。利用者の LiteLLM・モデル `deepseek-v4.1-flash`・`LLM_EFFORT=max`。利用者が、試しのための鍵を渡した）: 開発の入口（Caddy）を通して、360×640 と 1280×800 で、「絵を作る」→ 候補 4 枚（7〜8 秒）→ 希望「観葉植物」で「作り直す」（8 秒）→「これにする」で、部屋の画像の所に入る所まで（保存は押していない）。頼んだ 12 回は、全部、決まりどおりの SVG だけが返り、組み直しで落ちた絵は無かった。絵は、頼んだ「升の 7 割」より小さめに描かれる（升の 4〜5 割）ので、画面の側で、周りの余白を切り詰めて見せるようにした（`trimPicture`。[管理の操作](../../web/manage.md)。同じ日に、同じモデルで、もう 1 度、入口から確かめた）。`reasoning_effort: "max"` は、LiteLLM が受け取った（200）が、このモデルの返事の `reasoning_tokens` は 0 のままで、付けた時と付けない時の違いは、見えなかった。ほかのモデル・ほかの値は、試していない。

## つながり

- [管理の操作](../../web/manage.md) — 「部屋の変更」の「絵を作る」（`RoomDialog.tsx`・`RoomPictureStep.tsx`）と、「キオスクのホーム」の「配置を変える」の「配置の案を作る」（`HomeLayoutDialog.tsx`・`LayoutProposalStep.tsx`）
- [rooms](rooms.md) — 選んだ絵を保存する道（部屋の画像）
- [土台](../platform.md) — `allowSlowReply`・`requireAdmin`・`env`
- [環境変数](../../operations/env.md) — `LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`・`LLM_EFFORT`
- [Helm のチャート](../../operations/helm.md) — `llm.url`・`llm.model`・`llm.effort`・Secret の `LLM_API_KEY`
- [fake-llm](../../packages/fake-llm.md)・[shared](../../packages/shared.md)（`llm.ts`）
- [開発計画](../../plan.md) の 9 章

## まだの事

- 費用の見積もり。
- ほかの使い道（効果音の絵など）は、作っていない。足す時も、このモジュールに道を足し、返事は、決まった形（スキーマ）に直してから出す。
- 頼む回数の上限は、家じゅうで 1 時間に 20 回（`llm_too_many`）。人ごと・1 日ごとの上限は、無い。費用の上限は、LiteLLM の側で決める。
- 候補が 1 枚ずつ出る形（流れで返す）には、していない。全部がそろうまで、待つ。
