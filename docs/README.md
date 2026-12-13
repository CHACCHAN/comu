# comu の wiki

comu の仕様書。**ディレクトリごとに 1 ページ**あり、そこに何があって、何をして、なぜそうなっているかを書く。
コードを読む前に、ここで場所と約束をつかむ。コードを変えたら、同じ変更の中で、対応するページを直す。

- 何を作っているか・なぜそう決めたか・作る順番 → [開発計画](plan.md)
- どこに何があるか・どう動くか → この wiki（下の目次）
- エージェント（Claude）が守る決まり → リポジトリの直下の `CLAUDE.md`（短い決まりだけ。詳しい事は、この wiki に書く）

## 初めて読む順番

1. [開発計画](plan.md) の 1〜2 章（作るもの・全体の形）
2. [リポジトリの地図](repository.md)（直下に何があるか）
3. [api の全体](api/README.md) と [web の全体](web/README.md)
4. 触るディレクトリのページ

## 目次

### 全体

| ページ | 書いてある事 |
| --- | --- |
| [開発計画](plan.md) | 作るもの・全体の形・認証・通話・技術・作る順番・決まったこと |
| [リポジトリの地図](repository.md) | 直下のファイルとディレクトリ・コマンド・どこを見ればよいかの逆引き |
| [リリース](release.md) | リリースの出し方と、要る設定 |

### api（`apps/api`）

| ページ | 場所 | 書いてある事 |
| --- | --- | --- |
| [api の全体](api/README.md) | `apps/api/` | 起動・`app.ts` の組み立て・送り主の決定・道（URL）の一覧・試験の道具 |
| [土台](api/platform.md) | `apps/api/src/platform/` | env・db・redis・http・principal・events など |
| [データ](api/data.md) | `apps/api/prisma/`・Redis | 表と持ち主・migration・Redis の鍵 |
| [auth](api/modules/auth.md) | `…/modules/auth/` | ログイン（OIDC）・セッション・人の一覧 |
| [devices](api/modules/devices.md) | `…/modules/devices/` | タブレットの登録（ペアリング）・端末トークン・端末の設定 |
| [rooms](api/modules/rooms.md) | `…/modules/rooms/` | 部屋 |
| [sounds](api/modules/sounds.md) | `…/modules/sounds/` | 家の音・効果音・サウンドパネル |
| [realtime](api/modules/realtime.md) | `…/modules/realtime/` | WebSocket・在席・画面への合図 |
| [calls](api/modules/calls.md) | `…/modules/calls/` | 通話・放送・LiveKit・不在着信 |
| [cameras](api/modules/cameras.md) | `…/modules/cameras/` | 部屋に置いたカメラ・映像の取り次ぎ・首振り |
| [switches](api/modules/switches.md) | `…/modules/switches/` | 部屋に置いた照明とスイッチ・点ける・消す |
| [homeassistant](api/modules/homeassistant.md) | `…/modules/homeassistant/` | Home Assistant とのつながり |
| [llm](api/modules/llm.md) | `…/modules/llm/` | LLM（LiteLLM）とのつながり・部屋の絵の候補を作る |
| [vision](api/modules/vision.md) | `…/modules/vision/` | 絵の特徴ベクトルを取る（ONNX Runtime。DINOv3） |
| [car](api/modules/car.md) | `…/modules/car/` | 車が家にあるか（選んだカメラの絵を、覚えた見本と比べて決める） |
| [home](api/modules/home.md) | `…/modules/home/` | ホームの画面・天気・ニュース・写真・地震の知らせ |

### web（`apps/web`）

| ページ | 場所 | 書いてある事 |
| --- | --- | --- |
| [web の全体](web/README.md) | `apps/web/` | 起動の流れ（道 `/kiosk`・`/ui` で側を分ける）・`src/` の直下のファイル・`public/`・`scripts/`・ビルド |
| [部品](web/ui.md) | `apps/web/src/ui/` | 共通の部品（型）と `index.css` の値・色合い・Liquid Glass の見た目（`glass.css` と、写したライブラリ `liquid-glass/`。両方の側）・どの物をどの型で出すかの表 |
| [入口](web/entry.md) | `apps/web/src/entry/` | 送り主が、まだ分からない時: 確かめている間・api に届かない時 |
| [キオスク](web/kiosk.md) | `apps/web/src/kiosk/` | 壁のタブレットの側（`/kiosk`）: タブレットの登録・組み立て・行き先（左のレール）・「その他」・暗い画面・通話の音量・効果音を受ける・キオスクのホーム（`home/` の掲示板）・いまの様子。部屋の面・カメラの面・人は、両方が使う面を置く |
| [クライアント](web/client.md) | `apps/web/src/client/` | スマホ・パソコンの側（`/ui`）: ログインの画面・組み立て・行き先（上の帯）・ホーム（すぐ呼べる一覧）・部屋の一覧・設定・管理の面。部屋の面・カメラの面・人は、両方が使う面を置く |
| [管理の操作](web/manage.md) | `apps/web/src/client/manage/` | 管理のダイアログ |
| [両方が使う面](web/screens.md) | `apps/web/src/screens/` | 両方の側が使う物: 部屋の面・カメラの面・人の面と、その行・部屋とタブレットの様子の決め方・カメラの面の働き・人の一覧・続いている通話・出られなかった呼び出し・音のダイアログ・ホームに置ける物の名前 |
| [通話](web/calls.md) | `apps/web/src/calls/` | 通話の状態・映像と音声・通話の画面 |
| [カメラの映像](web/cameras.md) | `apps/web/src/cameras/` | WebRTC で映す・首振り |
| [地震の知らせ](web/alerts.md) | `apps/web/src/alerts/` | 緊急地震速報・地震情報の出し方 |
| [合図の受け取り](web/realtime.md) | `apps/web/src/realtime/` | WebSocket・取り直し・つながらない時 |
| [サウンドパネル](web/sound-panel.md) | `apps/web/src/sound-panel/` | 効果音を鳴らす（受けるのは、キオスク） |
| [画面を通した試験](web/e2e.md) | `apps/web/e2e/` | spec の一覧・試験の土台・写真と検査の道具 |

### タブレットと、共有のパッケージ

| ページ | 場所 | 書いてある事 |
| --- | --- | --- |
| [タブレットのアプリ](tablet/README.md) | `apps/tablet/` | Capacitor の殻・Android のプロジェクト・APK を作る道具 |
| [shared](packages/shared.md) | `packages/shared/` | api と web の約束（Zod のスキーマと型） |
| [fake-oidc](packages/fake-oidc.md) | `packages/fake-oidc/` | 作り物の IdP |
| [fake-home-assistant](packages/fake-home-assistant.md) | `packages/fake-home-assistant/` | 作り物の Home Assistant |
| [fake-onvif-camera](packages/fake-onvif-camera.md) | `packages/fake-onvif-camera/` | 作り物の ONVIF カメラ |
| [fake-llm](packages/fake-llm.md) | `packages/fake-llm/` | 作り物の LLM の口 |

### 動かす所

| ページ | 場所 | 書いてある事 |
| --- | --- | --- |
| [開発環境](operations/devcontainer.md) | `.devcontainer/` | 開発コンテナと、一緒に上がるサービス |
| [環境変数](operations/env.md) | `.env.example`・`platform/env.ts` | 全部の環境変数と、足す時の順番 |
| [本番のイメージ](operations/docker.md) | `Dockerfile`・`.dockerignore` | イメージの中身と作り方 |
| [Helm のチャート](operations/helm.md) | `helm/comu/` | 値・テンプレート |
| [CI とリリースの仕事](operations/ci.md) | `.github/workflows/` | `ci.yml`・`release.yml` |
| [エージェントの道具](operations/agents.md) | `CLAUDE.md`・`.claude/` | 決まりの置き場所・画面を作る時の手順（スキルは無い） |

## この wiki の書き方

読む人は、初めてこのリポジトリを開く人（と、エージェント）。コードを開かなくても、場所と約束が分かるように書く。

- **1 ディレクトリに 1 ページ。** ディレクトリを足したら、ページを足して、この目次に入れる。
- **コードにある事だけを書く。** 動きは、コードを読んで確かめてから書く。確かめていない事は書かない（書くなら「未確認」と添える）。
  まだ作っていない事は「まだ作っていない」と書き、[開発計画](plan.md) へつなぐ。
- **「なぜ」を書く。** 何をするかは、コードを読めば分かる。なぜそうしたか・何をしてはいけないかは、ここにしか残らない。
- **言葉は、やさしく短く。**「〜する」「〜である」で書く。1 文に 1 つの事。英語のままの名前は、コードの名前（`backticks`）だけ。
- **秘密は書かない。** 鍵・トークン・パスワードの値は書かない（名前と、どこに置くかだけ）。
- **場所は、リポジトリの直下からのパスで書く**（`apps/api/src/app.ts`）。ほかのページへは、相対のリンクでつなぐ。
- **日付の要る事**（決まった日・変わる予定）は、年月日で書く（「先週」と書かない）。

### ページの形

どのページも、この見出しの順に書く（当てはまらない見出しは、省く）。

```markdown
# <名前>（`<パス>`）

> 1〜2 行で、ここが何の場所か。

## 役目            ここが受け持つ事と、受け持たない事
## 中身            ファイル（か下のディレクトリ）ごとの表: ファイル | すること
## 外との約束      外に出している物（index.ts の export・HTTP の道・合図・イベント・props）
## 動き            大事な流れを、順に（必要なら mermaid の図）
## 決まりと、その訳  守る事と、なぜそうなのか・踏みやすい穴
## 試験            どの試験が、何を確かめているか・どう回すか
## つながり        関係するページへのリンク
## まだの事        分かっていて直していない事・変わる予定（計画へのリンク）
```
