# switches（照明とスイッチ）

`apps/api/src/modules/switches/`。部屋に置いた照明とスイッチ（Home Assistant にある `light.*`・`switch.*` のエンティティ）と、点ける・消すの取り次ぎ。持つテーブルは `switches`。

フェーズ 5「自宅内サービス」の最初の物（2026-12-02。利用者が「照明とスイッチ」を選んだ）。

## 役目

受け持つ事:

- 管理者が、HA にある照明とスイッチを選んで、部屋に置く・名前と部屋を変える・外す。
- 誰が見ても同じ一覧（`GET /api/switches`）。いま操作できるか（`available`）・点いているか（`on`）・操作できない訳（`unavailableReason`）を、HA の様子から付ける。
- 点ける・消す（`POST /api/switches/:id/state`）を、HA へ取り次ぐ。部屋を見られる人と端末の全部が操作できる。
- HA のつながりか、照明とスイッチの様子が変わったら、`switches.changed` を出す（画面が取り直す）。

受け持たない事:

- HA とつなぐ事（`homeassistant`。ここは `ports.ts` の形で頼むだけ）。
- 照明の明るさ・色（いまは、点ける・消すだけ）。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`createSwitches`・型 `SwitchesOptions`・`SwitchPorts`・`SourceSwitch` |
| `ports.ts` | ほかのモジュールに頼む事（HA の照明とスイッチ・点ける・消す）と、断る時の訳 |
| `routes.ts` | `createSwitches(options)`。HTTP の道（下）と、`start()`・`stop()`（HA を見る・見るのをやめる） |
| `routes.test.ts` | 試験（手で書いた HA の代わり） |

`apps/api/src/app.ts` が、`createSwitches({ homeAssistant: … })` で 1 つ作り、`/api/switches` に載せる。ports の中身は、[homeassistant](homeassistant.md) の同じ名前の物（`onChange` だけは、`onSwitchesChange`）。作った時から HA を見ている。`stopApp()` で `stop()`、その後の `startApp()` で `start()`（また見始める。試験で、api を止めて、また始めるため）。

## 外との約束

### ports（`ports.ts`）

`homeAssistant`:

| 名前 | すること |
| --- | --- |
| `status` | api と HA のつながり（`HomeAssistantStatus`） |
| `switches()` | HA にある照明とスイッチ（`{ entityId, name, available, on }`） |
| `onChange(listener)` | つながりか、照明とスイッチ（一覧・点いているか）が変わった時に呼ぶ。`app.ts` は、`homeassistant` の `onSwitchesChange` を渡す（カメラやホームの `onChange` とは別。点ける・消すたびに、カメラやホームの画面を取り直させないため） |
| `turn(entityId, on)` | 点ける・消す。HA が受け取るのを待つ（10 秒まで）。断る時は `code` を持つ Error（`home_assistant_unavailable`・`switch_not_in_home_assistant`・`switch_failed`。HA で使えない物も `switch_failed`） |

### HTTP の道（`/api/switches` の下）

形は `packages/shared/src/switches.ts`。

| 道 | 誰が | すること |
| --- | --- | --- |
| `GET /` | 送り主のある全部 | 一覧（`{ switches }`。置いた順） |
| `GET /sources` | 管理者 | HA にある照明とスイッチ（`{ status, sources }`。置いてある物には `switchId`） |
| `POST /` | 管理者 | 部屋に置く（`{ name, roomId, entityId }`。HA にある物だけ） |
| `PATCH /:id` | 管理者 | 名前・部屋を変える（置く物そのものを替える時は、外して置き直す） |
| `DELETE /:id` | 管理者 | 外す |
| `POST /:id/state` | 送り主のある全部 | 点ける・消す（`{ on }`）。HA が受け取るのを待ってから、いまの様子を返す（HA は、状態が変わった知らせを、受け取った答えより先に送るので、返す `on` は、もう新しい。後から変わる物は、`switches.changed` で届く）。HA を 10 秒まで待つので、Bun が黙った頼みを切る長さを、20 秒に延ばす（`allowSlowReply`） |

失敗の `code`: `switch_not_found`（404）・`switch_not_in_home_assistant`（422）・`switch_failed`（502）・`home_assistant_unavailable`（503）・`switch_already_placed`（409。1 つの物は、1 つの部屋にだけ）・`room_not_found`（400）。

### 知らせ

置く・変える・外す・HA の様子が変わった時に `switches.changed`。`realtime` が、全部の画面へ `changed`（topic `switches`）を送る。

### テーブル

`switches`（モデル `Switch`）: `id`・`name`・`roomId`（`rooms` への外部キー・Restrict。照明やスイッチが残っている部屋は消せない）・`entityId`（一意）・`createdAt`・`updatedAt`。

## 決まりと、その訳

- **HA に触るのは `homeassistant` だけ。** ここは、ports で頼む（`cameras` と同じ形）。
- **`available` と `on` は、HA の様子から、その時に付ける**（テーブルには置かない）。HA につながっていない・HA が使えないと言う物は、`available: false`・`on: false`。
- **操作できない訳（`unavailableReason`）も付ける**: `home_assistant`＝api が HA につながっていない、`entity`＝HA が、その物を使えないと言っている（HA から消えた時も）。操作できる時は `null`。画面は、押せない訳を言葉で言う決まりなので、どちらなのかが要る（2026-12-02。画面を作る時に足した。HA のつながりの様子 `GET /sources` は管理者だけなので、家族とタブレットには、ここでしか分からない）。
- **HA の様子が変わるたびに `switches.changed`**（点いた・消えた、も）。家じゅうの画面が `GET /api/switches` を取り直す。知らせは、照明とスイッチだけの物（`onSwitchesChange`）なので、カメラやホームの画面は、取り直さない。

## 試験

| ファイル | 確かめる事 |
| --- | --- |
| `routes.test.ts` | 管理者が置き、誰でも一覧を見られる（知らせが出る）／置けるのは管理者だけ・HA に無い物・つながっていない時・置いてある物・無い部屋は断る／名前と部屋を変え、外せる・残っている部屋は消せない／誰でも点ける・消すことができ、HA に頼む／HA が断った訳を返す／つながっていない・使えない物は `available: false` で、訳（`unavailableReason`）が `home_assistant`・`entity`／HA の様子が変わると知らせる（止めた後は、知らせない。`start()` で、また知らせる）／HA にある物の一覧（管理者だけ。置いてある物に id） |
| `src/switches.acceptance.test.ts`（api の直下） | `app.ts` を通した通し。試験の準備の作り物の HA の照明を、管理者が置き、家族とタブレットが消す・点ける。HA まで届き、タブレットの画面に `switches` の `changed` が届く |

HA との本当のやり取り（`light.turn_on` などを呼ぶ・一覧を作る・知らせる）は、[homeassistant](homeassistant.md) の試験が、作り物の HA を相手に確かめる。

## つながり

- [homeassistant](homeassistant.md) — HA とのつながり（照明とスイッチの一覧・`onSwitchesChange`・`turn`）
- [cameras](cameras.md) — 同じ形の、部屋に置く HA の物
- [fake-home-assistant](../../packages/fake-home-assistant.md) — 試験と e2e の作り物の HA（照明とスイッチ・`light.turn_on` など）
- [開発計画](../../plan.md) の 7 章（フェーズ 5）

## まだの事

- 画面は、できた（2026-12-02）: 管理の「端末を追加」→「Home Assistant の機器」で置く（[管理の操作](../../web/manage.md)）・部屋の面で点ける・消す（[キオスク](../../web/kiosk.md)・[クライアント](../../web/client.md)）。確かめるのは e2e の `switches.spec.ts`（[画面を通した試験](../../web/e2e.md)）。
- 照明の明るさ・色は、まだ扱わない（点ける・消すだけ）。
- クライアントのホーム（すぐ呼べる一覧）には、照明・スイッチを出していない（部屋の面からだけ。ホームに出すかは、まだ決めていない）。
- HA とのつながりが切れた時の画面（「Home Assistant につながっていません」）は、小さな試験（api の `routes.test.ts`・web の `switch-state.test.ts`）と、写真（`shoot.ts` の `*-ha-off`）でだけ確かめている。作り物の HA は、切ってもすぐにつなぎ直すので、e2e では、その間を保てない。
- `GET /sources` の物に、どの HA の機器の物か（機器の id）は付けていない。管理の「Home Assistant の機器」の一覧で、機器ごとにまとめる時に要るなら、足す。
- 本物の HA の照明とスイッチでは、まだ試していない（作り物の HA で確かめている）。
