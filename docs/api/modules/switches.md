# switches（照明とスイッチ）

`apps/api/src/modules/switches/`。部屋に置いた照明とスイッチ（Home Assistant にある `light.*`・`switch.*` のエンティティ）と、点ける・消すの取り次ぎ。持つテーブルは `switches`。

フェーズ 5「自宅内サービス」の最初の物（2026-12-02。利用者が「照明とスイッチ」を選んだ）。

## 役目

受け持つ事:

- 管理者が、HA にある照明とスイッチを選んで、部屋に置く・名前と部屋を変える・外す。
- 誰が見ても同じ一覧（`GET /api/switches`）。いま操作できるか（`available`）と、点いているか（`on`）を、HA の様子から付ける。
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
| `routes.ts` | `createSwitches(options)`。HTTP の道（下） |
| `routes.test.ts` | 試験（手で書いた HA の代わり） |

## 外との約束

### ports（`ports.ts`）

`homeAssistant`:

| 名前 | すること |
| --- | --- |
| `status` | api と HA のつながり（`HomeAssistantStatus`） |
| `switches()` | HA にある照明とスイッチ（`{ entityId, name, available, on }`） |
| `onChange(listener)` | つながりか、照明とスイッチ（一覧・点いているか）が変わった時に呼ぶ |
| `turn(entityId, on)` | 点ける・消す。HA が受け取るのを待つ。断る時は `code` を持つ Error（`home_assistant_unavailable`・`switch_not_in_home_assistant`・`switch_failed`） |

**まだ、中身を渡していない**（`app.ts` につないでいない。`homeassistant` の側に、`light.*`・`switch.*` の一覧と `light.turn_on` などを足してから。2026-12-02）。

### HTTP の道（`/api/switches` の下）

形は `packages/shared/src/switches.ts`。

| 道 | 誰が | すること |
| --- | --- | --- |
| `GET /` | 送り主のある全部 | 一覧（`{ switches }`。置いた順） |
| `GET /sources` | 管理者 | HA にある照明とスイッチ（`{ status, sources }`。置いてある物には `switchId`） |
| `POST /` | 管理者 | 部屋に置く（`{ name, roomId, entityId }`。HA にある物だけ） |
| `PATCH /:id` | 管理者 | 名前・部屋を変える（置く物そのものを替える時は、外して置き直す） |
| `DELETE /:id` | 管理者 | 外す |
| `POST /:id/state` | 送り主のある全部 | 点ける・消す（`{ on }`）。HA が受け取るのを待ってから、いまの様子を返す |

失敗の `code`: `switch_not_found`（404）・`switch_not_in_home_assistant`（422）・`switch_failed`（502）・`home_assistant_unavailable`（503）・`switch_already_placed`（409。1 つの物は、1 つの部屋にだけ）・`room_not_found`（400）。

### 知らせ

置く・変える・外す・HA の様子が変わった時に `switches.changed`。`realtime` が、全部の画面へ `changed`（topic `switches`）を送る。

### テーブル

`switches`（モデル `Switch`）: `id`・`name`・`roomId`（`rooms` への外部キー・Restrict。照明やスイッチが残っている部屋は消せない）・`entityId`（一意）・`createdAt`・`updatedAt`。

## 決まりと、その訳

- **HA に触るのは `homeassistant` だけ。** ここは、ports で頼む（`cameras` と同じ形）。
- **`available` と `on` は、HA の様子から、その時に付ける**（テーブルには置かない）。HA につながっていない・HA が使えないと言う物は、`available: false`・`on: false`。

## 試験

| ファイル | 確かめる事 |
| --- | --- |
| `routes.test.ts` | 管理者が置き、誰でも一覧を見られる（知らせが出る）／置けるのは管理者だけ・HA に無い物・つながっていない時・置いてある物・無い部屋は断る／名前と部屋を変え、外せる・残っている部屋は消せない／誰でも点ける・消すことができ、HA に頼む／HA が断った訳を返す／つながっていない・使えない物は `available: false`／HA の様子が変わると知らせる（止めた後は、知らせない）／HA にある物の一覧（管理者だけ。置いてある物に id） |

## つながり

- [homeassistant](homeassistant.md) — HA とのつながり（照明とスイッチの口は、これから）
- [cameras](cameras.md) — 同じ形の、部屋に置く HA の物
- [開発計画](../../plan.md) の 7 章（フェーズ 5）

## まだの事

- `homeassistant` の側（`light.*`・`switch.*` の一覧と、点ける・消す）と、`app.ts` へのつなぎ。
- 画面（管理の「端末を追加」→「Home Assistant の機器」で置く・部屋の面で点ける・消す。キオスクとクライアント）。
- 作り物の HA（`packages/fake-home-assistant`）と、e2e。
