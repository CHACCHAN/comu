# fake-llm（`packages/fake-llm/`）

> 試験と e2e のための、作り物の LLM の口。本物の LiteLLM（OpenAI と同じ形の API）の代わりに、api の `llm` モジュールの相手をする。
> 頼まれると、決まった絵（SVG）を返す。本番では使わない（本番のイメージにも入らない）。開発（`bun dev`）でも、起こさない。

## 役目

受け持つ事:

- OpenAI と同じ形の API のうち、comu の api が使う所（`POST /v1/chat/completions`。`/chat/completions` も同じ）にだけ応える。
- 試験から、返事の仕方を変えられる（絵でない字・失敗・返事をしない・危ない物の混じった絵・遅い返事）。
- 受けた頼み（鍵・モデルの名前・言葉）を覚えて、試験に見せる。

受け持たない事:

- 本物の LLM の働き。頼みの言葉は、読まない（何を頼まれても、決まった絵を順に返す）。
- LiteLLM のほかの口（`/v1/models`・流れで返す `stream`・鍵の管理）。

## 中身

| ファイル | すること |
| --- | --- |
| `package.json` | `@comu/fake-llm`。入口は `src/index.ts`。`typecheck` と `test`。依存は無い（`Bun.serve` だけ） |
| `src/index.ts` | 口そのもの。`startFakeLlm`・`fakePicture`・`UNSAFE_PICTURE` |
| `src/index.test.ts` | 試験 |
| `tsconfig.json` | 型の検査 |

## 外との約束

### `src/index.ts` が出している物

| 名前 | 中身 |
| --- | --- |
| `startFakeLlm({ port?, apiKey? })` | `http://127.0.0.1:<port>` で起こす（`port` を省くと、空いている所）。`apiKey` を入れると、`Authorization: Bearer <apiKey>` でない頼みを 401 で断る。返すのは `FakeLlm` |
| `fakePicture(index)` | 作り物が返す絵（4 種類を、順に）。api の `sanitizeSvg` を通しても、変わらない形（決まりどおりの SVG） |
| `UNSAFE_PICTURE` | 通してはいけない物（`script`・`style`・`onload`・リンク・画像・`foreignObject`・`url(…)`・字）を混ぜた絵。api は、形 2 つだけを残す |
| `fakeLayout(index)`・`BAD_LAYOUT` | 作り物が返す、ホームの配置（3 つを順に。どれも決まりに合う）と、決まりに合わない配置 |
| `FakeLlmReply` | 返事の仕方（下） |
| `FakeLlmRequest` | 受けた頼み（`authorization`・`model`・`messages`・`effort`＝`reasoning_effort`。送られなければ `null`） |

### `FakeLlm`

| 物 | すること |
| --- | --- |
| `url` | api の `LLM_BASE_URL`（`createLlm` の `baseUrl`）に入れる URL |
| `reply(mode)` | これからの返事の仕方を変える |
| `delay(ms)` | これからの返事を、遅らせる（考える時間の長いモデル） |
| `requests()` | 受けた頼み（古い順） |
| `reset()` | 受けた頼みを忘れ、返事の仕方を「絵」に、遅れを 0 に戻す。返事を待たせている頼みも、放す |
| `stop()` | 止める |

`reply` の `mode`:

| mode | 返事 |
| --- | --- |
| `pictures`（初め） | 絵（SVG だけ）。頼まれるたびに、違う絵を順に |
| `wrapped` | 絵を、説明の字と Markdown の囲みで包む |
| `parts` | 絵を、部品の並び（`content: [{ type: "text", text }]`）で返す |
| `unsafe` | `UNSAFE_PICTURE` |
| `layouts` | ホームの配置の案（JSON だけ。`fakeLayout(n)` を順に） |
| `bad-layouts` | 決まりに合わない配置（`BAD_LAYOUT`。重なっている）を、説明の字と一緒に |
| `words` | 絵でない字だけ |
| `error` | 500 |
| `hang` | 返事をしない（頼んだ側がやめるか、`reset`・`stop` まで） |

## 動き

### どこで起こすか

| 所 | 起こし方 |
| --- | --- |
| api の試験 | `apps/api/src/modules/llm/routes.test.ts` が、試験ごとに、空いているポートで起こして、止める |
| e2e | `apps/web/e2e/stack/support.ts` が、3104 番で起こす（値は `stack/env.ts` の `FAKE_LLM`。鍵つき）。試験の前の片付け（`/reset`）で `reset()`。試験からは、`support.ts` の `fakeLlmRequests`・`setFakeLlmReply` |
| 写真の道具 | `design-preview/shoot.ts` は、口を起こさず、`fakePicture` だけを使う（api の返事を、作り物で返す） |
| 開発（`bun dev`） | 起こさない。開発では、利用者が、本物の LiteLLM の接続先を `.env` に入れる |

## 決まりと、その訳

- **返す絵は、api の決まりどおりの形にしてある。** `sanitizeSvg` を通しても同じ字なので、試験は「この絵が返る」と、字で比べられる。
- **本番でも開発でも使わない。** `apps/api`・`apps/web` の `devDependencies` にだけ入れてある。開発の画面で、作り物の絵が「LLM が作った絵」として出ないように、`bun dev` には並べない。
- **`127.0.0.1` でだけ待つ。**

## 試験

`src/index.test.ts`: 頼まれるたびに違う絵を返し、頼みを覚える／返事の仕方を変えられる／「返事をしない」は、頼んだ側がやめるまで返さない／鍵を決めると、違う鍵を断る／ほかの道には応えない。

回し方: `bun run test`（全部）か、`packages/fake-llm` で `bun test`。

## つながり

- [llm](../api/modules/llm.md) — 相手をする api のモジュール
- [画面を通した試験](../web/e2e.md) — e2e の一式（`stack/`）と、`fakeLlmRequests`・`setFakeLlmReply`
- [本番のイメージ](../operations/docker.md) — 依存を入れる時に、`package.json` だけが要る

## まだの事

- 流れで返す形（`stream: true`）は、無い（api が使っていない）。
