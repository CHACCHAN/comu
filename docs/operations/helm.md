# Helm のチャート（`helm/comu/`）

> comu を、Kubernetes（家の k3s）へ入れるためのチャート。入っているのは、comu（api と画面。1 つのイメージ）と Redis。
> PostgreSQL・LiveKit・Home Assistant・Authentik は入っていない。URL と秘密を、値で渡す。

## 役目

受け持つ事:

- **comu の Pod を起こす**（[本番のイメージ](docker.md)。root でなく、ファイルを書けない設定で）。起こす前に、DB の migration を流す。
- **Redis を起こす**（消えてよい物だけを置く。ボリュームは持たない）。
- **入口を作る**（Service と、Traefik の Ingress）。
- **環境変数を、値から組み立てる**（秘密は Secret から）。
- **入れ間違いを、入れる時に止める**（要る値が無い・`publicOrigin` が https でない、など）。

受け持たない事:

- **PostgreSQL**。infrastructure リポジトリの CloudNativePG で、別の namespace に作り、接続先（`DATABASE_URL`）を秘密で渡す。
- **LiveKit**。公式のチャートで、別に入れる。映像・音声の口を LAN へ出すのも、あちらの仕事。
- **Home Assistant**。別に入れる。チャートには、URL とトークンを渡すだけ。
- **Authentik**（OIDC クライアントの宣言）。
- **k3s へ入れる作業そのもの**。infrastructure リポジトリのロールが、このチャート（`oci://ghcr.io/chacchan/charts/comu`）を、版を書いて入れる。**k3s には、まだ入れていない**（[開発計画](../plan.md#6-技術) の「本番（k3s）」）。
- リリースの出し方と、渡す値の例 → [リリース](../release.md)（ここでは、くり返さない）。

## 中身

| ファイル | すること |
| --- | --- |
| `Chart.yaml` | チャートの名乗り。`name: comu`・`type: application`・`version: 0.1.0`・`appVersion: "0.1.0"`（どちらも、開発の時の仮の物。リリースの workflow が、タグの版で上書きして包む） |
| `values.yaml` | 値と、その説明。「必須」と書いた所は、入れないと `helm install` が止まる |
| `.helmignore` | 包む時に入れない物（`.git`・`*.tgz`・`ci/`） |
| `ci/test-values.yaml` | `helm lint`・`helm template` で確かめる時の値（CI が使う。本物の値ではない） |
| `templates/_helpers.tpl` | 名前・ラベル・イメージ・origin・Redis の URL・コンテナの権限を作る、名前付きのテンプレート |
| `templates/deployment.yaml` | comu の Deployment（initContainer `migrate` と、コンテナ `api`） |
| `templates/service.yaml` | comu の Service |
| `templates/ingress.yaml` | Ingress（`ingress.enabled` の時） |
| `templates/redis.yaml` | Redis の Deployment と Service（`redis.enabled` の時） |
| `templates/secret.yaml` | Secret（`secret.existingSecret` が空の時） |
| `templates/networkpolicy.yaml` | NetworkPolicy（`networkPolicy.enabled` の時。既定では作らない） |
| `templates/NOTES.txt` | 入れた後に出る案内（ほかの所で要る設定） |

### できる物

`helm template comu helm/comu -f helm/comu/ci/test-values.yaml` で出る物（リリースの名前が `comu` の時）:

| 種類 | 名前 | いつ |
| --- | --- | --- |
| Deployment | `comu` | いつも |
| Service | `comu` | いつも |
| Ingress | `comu` | `ingress.enabled`（既定は true） |
| Secret | `comu` | `secret.existingSecret` が空の時 |
| Deployment・Service | `comu-redis` | `redis.enabled`（既定は true） |
| NetworkPolicy | `comu`・`comu-redis` | `networkPolicy.enabled`（既定は false。`comu-redis` は、Redis も入れる時だけ） |

名前は `comu.fullname`: リリースの名前に `comu` が入っていれば、リリースの名前のまま。入っていなければ `<リリースの名前>-comu`。`fullnameOverride` で決め打ちにできる。Redis は、その後ろに `-redis`。

### 値（`values.yaml`）

| 値 | 既定 | 中身 |
| --- | --- | --- |
| `image.repository`・`image.tag`・`image.pullPolicy` | `ghcr.io/chacchan/comu`・空・`IfNotPresent` | イメージ。`tag` が空なら、チャートの `appVersion`（リリースの版） |
| `imagePullSecrets` | `[]` | イメージを取るための Secret |
| `nameOverride`・`fullnameOverride` | 空 | 名前を変える |
| `replicaCount` | `1` | api の台数。何台でも動くが、家の中で使う分には 1 台で足りる |
| `publicOrigin` | 空（**必須**） | 利用者のブラウザとタブレットから見た comu の URL。**`https://` で始める**（カメラとマイクは、https でしか使えない。違えば、入れる時に止まる）。末尾の `/` は落とす。ログインの戻り先（`<publicOrigin>/api/auth/callback`）と、Ingress のホスト名になる |
| `oidc.issuer` | 空（**必須**） | Authentik のプロバイダーの URL |
| `oidc.clientId` | `comu` | OIDC のクライアントの ID |
| `oidc.adminGroup` | `comu-admins` | このグループの利用者を、comu の管理者にする（ID トークンの `groups`） |
| `livekit.url` | 空（**必須**） | api から見た LiveKit（クラスタの中の名前） |
| `livekit.publicUrl` | 空（**必須**） | 端末から見た LiveKit（`wss://…`） |
| `homeAssistant.url` | 空 | api から見た Home Assistant。**必ず要る**（天気・ニュース・カメラの窓口。空なら、テンプレートが止まる）。秘密の `HOME_ASSISTANT_TOKEN` も要る |
| `llm.url`・`llm.model` | 空 | api から見た LiteLLM（OpenAI と同じ形の API。`…/v1` まで書いてもよい）と、そこに登録してあるモデルの名前。**両方を入れた時だけ**、api が LLM を使う（管理の「部屋の変更」に「絵を作る」が出る）。LiteLLM は、このチャートの外に、別に入れる |
| `llm.effort` | 空 | モデルに、どれだけ考えさせるか（`low`・`medium`・`high`・`max` など。使える値は、モデルと LiteLLM が決める）。空なら、入れない（モデルの既定） |
| `vision.modelPath` | 空 | Pod の中の、絵の特徴を取るモデル（ONNX のファイル）の場所（例: `/models/dinov3-vits16/model.onnx`）。**入れた時だけ**、api が「車が家にあるか」を見る（管理に、その設定が出る）。モデルは、イメージに入っていない |
| `vision.volume` | `{}` | モデルを置いてあるボリューム（Kubernetes の volume の中身を、そのまま書く。例: `{ persistentVolumeClaim: { claimName: comu-models } }`・`{ hostPath: { path: /srv/comu/models } }`）。入れると、`vision.mountPath` に、読むだけで付ける。ファイル（`model.onnx` と、同じ場所の `model.onnx_data`）は、先に置いておく |
| `vision.mountPath` | `/models` | 上のボリュームを付ける所。`vision.modelPath` は、この下の道にする |
| `car.checkSeconds` | `60` | 車が家にあるかを確かめる間（秒）。`vision.modelPath` を入れた時だけ働く |
| `secret.existingSecret` | 空 | 先に作ってある Secret の名前。入れると、`secret.values` は使わない |
| `secret.values.databaseUrl`・`oidcClientSecret`・`livekitApiKey`・`livekitApiSecret` | 空（`existingSecret` が空なら **必須**） | チャートが Secret を作る時の値。**値は、Helm のリリース情報にも残る** |
| `secret.values.homeAssistantToken` | 空 | HA の「長期間有効なアクセストークン」（管理者の物。ニュースの記事の知らせを受けるのに要る）。必須（`secret.existingSecret` を使う時は、そちらに `HOME_ASSISTANT_TOKEN`） |
| `secret.values.llmApiKey` | 空 | LiteLLM の鍵。`llm.url` を入れ、LiteLLM に鍵が要る時だけ |
| `migration.enabled` | `true` | api を起こす前に、migration を流す |
| `extraEnv` | `[]` | そのほかの環境変数（`[{ name, value }]`） |
| `service.type`・`service.port` | `ClusterIP`・`80` | Service |
| `ingress.enabled`・`className`・`annotations` | `true`・`traefik`・`{}` | Ingress |
| `ingress.host` | 空 | 空なら、`publicOrigin` のホスト名 |
| `ingress.tls.enabled`・`secretName` | `true`・空 | HTTPS の Ingress にする。`secretName` が空なら、Traefik の既定の証明書を使う |
| `resources` | requests: cpu `50m`・memory `192Mi`／limits: memory `512Mi` | api（と、migration）の取り分 |
| `podAnnotations`・`podLabels`・`nodeSelector`・`tolerations`・`affinity` | 空 | api の Pod に足す物 |
| `redis.enabled` | `true` | Redis を、チャートで入れる |
| `redis.image.*` | `redis`・`8-alpine`・`IfNotPresent` | Redis のイメージ（開発の compose と同じ） |
| `redis.resources` | requests: cpu `20m`・memory `32Mi`／limits: memory `256Mi` | Redis の取り分 |
| `redis.url` | 空 | `redis.enabled` が false の時に使う、外の Redis（その時は必須） |
| `networkPolicy.enabled` | `false` | Pod が受ける通信を絞る |
| `networkPolicy.ingressNamespaces` | `[kube-system]` | 同じ namespace のほかに、通す namespace（Traefik のいる所と、LiveKit のいる所） |

### 秘密（Secret のキー）

| キー | 値の元 | 使う所 |
| --- | --- | --- |
| `DATABASE_URL` | `secret.values.databaseUrl` | `migrate` と `api` |
| `OIDC_CLIENT_SECRET` | `secret.values.oidcClientSecret` | `api` |
| `LIVEKIT_API_KEY` | `secret.values.livekitApiKey` | `api`（LiveKit の側の `keys` と同じ組） |
| `LIVEKIT_API_SECRET` | `secret.values.livekitApiSecret` | `api`（32 文字以上） |
| `HOME_ASSISTANT_TOKEN` | `secret.values.homeAssistantToken` | `api` |
| `LLM_API_KEY` | `secret.values.llmApiKey` | `api`（`llm.url` と `llm.model` を入れ、LiteLLM に鍵が要る時だけ。無くてもよいキー＝`optional`） |

`secret.existingSecret` を使う時は、同じキーの Secret を、先に作っておく（`LLM_API_KEY` は、無くてもよい）。

### api に渡る環境変数

| 環境変数 | 元 |
| --- | --- |
| `DATABASE_URL` | Secret |
| `REDIS_URL` | `redis.enabled` なら `redis://<名前>-redis:6379`、違えば `redis.url` |
| `PUBLIC_ORIGIN` | `publicOrigin` |
| `OIDC_ISSUER`・`OIDC_CLIENT_ID`・`OIDC_ADMIN_GROUP` | `oidc.*` |
| `OIDC_CLIENT_SECRET` | Secret |
| `LIVEKIT_URL`・`LIVEKIT_PUBLIC_URL` | `livekit.*` |
| `LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET` | Secret |
| `HOME_ASSISTANT_URL`・`HOME_ASSISTANT_TOKEN` | いつも（`homeAssistant.url`。トークンは Secret） |
| `LLM_BASE_URL`・`LLM_MODEL`・`LLM_API_KEY`・`LLM_EFFORT` | `llm.url` と `llm.model` の両方を入れた時だけ（鍵は Secret。Secret にキーが無ければ、入らない。`LLM_EFFORT` は、`llm.effort` も入れた時だけ） |
| `VISION_MODEL_PATH`・`CAR_CHECK_SECONDS` | `vision.modelPath` を入れた時だけ（`vision.modelPath` と `car.checkSeconds`） |
| そのほか | `extraEnv` |

`NODE_ENV`・`PORT`・`WEB_DIST` は、イメージに焼いてある（[本番のイメージ](docker.md)）。それぞれの意味は [環境変数](env.md)。

## 外との約束

- **入口**: Ingress は、`/`（Prefix）の 1 本だけ。画面・api・合図の WebSocket（`/api/realtime/ws`）を、まとめて受ける。Service は、`service.port`（80）→ Pod の `http`（3000）。
- **LiveKit の webhook**: LiveKit が、参加・退出を api に知らせる先は、クラスタの中の `http://<名前>.<namespace>.svc.cluster.local/api/calls/livekit/webhook`（`service.port` が 80 でなければ、ポートを付ける）。入れた後の案内（`NOTES.txt`）に、そのまま出る。
- **Authentik**: リダイレクト先は `<publicOrigin>/api/auth/callback`。スコープは `openid profile email`。ID トークンに `groups` を入れる。
- **タブレットの APK**: つなぐ先を `publicOrigin` にして作った物を入れる。
- **LAN の端末から、直に届かなければならない所**（チャートの外の仕事）:
  - comu の入口（Ingress。HTTPS）。
  - LiveKit の合図（`livekit.publicUrl`）と、映像・音声の口（[開発計画](../plan.md#6-技術) では、UDP 1 つと控えの TCP を、MetalLB の専用の IP で LAN に出す）。
  - カメラを使う時は、Home Assistant の go2rtc の WebRTC の口（8555。TCP と UDP）。映像は、HA から端末へ直に流れ、api も Ingress も通らない。
- **家の外へ出る通信**: api（Pod）は、家の外へ直にはつながない。天気予報とニュースは、Home Assistant から取る（外へ尋ねるのは、HA の天気の連携と feedreader。2026-12-02 に Open-Meteo と Google ニュースから載せ替えた）。地震の知らせは、管理者が「受ける」にした時だけ、壁のタブレットが `api.p2pquake.net`（WebSocket。443）へ直につなぐ（2026-12-02 に、api から移した。家の LAN から外へ出る通信を絞っている所では、タブレットから、これを通す）。

## 動き

### Pod が起きるまで

```mermaid
sequenceDiagram
  participant K as Kubernetes
  participant M as initContainer migrate
  participant A as コンテナ api
  participant DB as PostgreSQL
  participant R as Redis
  K->>M: 起こす（bun --bun prisma migrate deploy）
  M->>DB: まだの migration を当てる
  M-->>K: 終わり（失敗なら、ここで止まる）
  K->>A: 起こす（bun src/index.ts）
  loop startupProbe（2 秒ごと・30 回まで）
    K->>A: GET /api/health
    A->>DB: 届くか
    A->>R: 届くか
  end
  A-->>K: 200（Service に入る）
```

- **migration**（`migration.enabled`）: 同じイメージで流す。済んでいれば、何もしない。失敗すると、api は起きない（古い Pod が動き続ける）。渡すのは、`DATABASE_URL` と `HOME=/tmp` だけ。
- **startupProbe**: `GET /api/health` を、2 秒ごとに 30 回まで（最長 1 分）。
- **readinessProbe**: `GET /api/health` を、10 秒ごと（3 秒で打ち切る）。DB か Redis に届かない間（503）は、リクエストを回さない。
- **livenessProbe**: ポートが開いているかだけ（20 秒ごと）。作り直すのは、api そのものが答えなくなった時だけ。DB や Redis が止まっても、api は作り直さない。
- **Secret を変えた時**: チャートが作る Secret なら、Pod の注釈 `checksum/secret` が変わり、Pod が作り直される。`secret.existingSecret` の時は、この注釈が付かないので、**Secret を変えても、Pod はそのまま**（自分で作り直す）。

### Pod の絞り方

| 設定 | 値 | 訳 |
| --- | --- | --- |
| `runAsNonRoot`・`runAsUser`・`runAsGroup`・`fsGroup` | `true`・`1000`・`1000`・`1000` | root で動かさない。イメージの `USER bun`（uid 1000）と同じ |
| `seccompProfile` | `RuntimeDefault` | 使える system call を絞る |
| `allowPrivilegeEscalation` | `false` | 権限を上げさせない |
| `readOnlyRootFilesystem` | `true` | ファイルを書かせない。書けるのは、`/tmp`（`emptyDir`）だけ |
| `capabilities.drop` | `ALL` | 権限を全部落とす |
| `automountServiceAccountToken` | `false` | Kubernetes の API は使わない |

`migrate`・`api`・`redis` のコンテナの全部に、同じ `comu.containerSecurityContext` を付ける。

モデルのボリューム（`vision.modelPath` と `vision.volume` の両方を入れた時だけ。名前は `models`）は、`api` のコンテナにだけ、`readOnly` で付ける（`migrate` には付けない）。uid 1000 が読めるファイルにしておく。

**モデルを使う時は、`resources.limits.memory` を上げる**（既定は `512Mi`）。DINOv3 ViT-S/16 を読み込むと、メモリを 250 MB ほど使う（初めて特徴を取る時に読む）。`1Gi` ほどにする。推論は CPU だけ（2 スレッドまで。1 枚 0.1 秒ほどを、既定では 60 秒に 1 度）。

### Redis

- 公式のイメージ（`redis:8-alpine`）を、`--save "" --appendonly no` で起こす。**ディスクには残さない**。`/data` は `emptyDir`。
- 置いてあるのは、ログインのセッション・ペアリングの番号・在席・合図（[データ](../api/data.md)）。**止まると、ログインしている人は、ログインし直しになる**。タブレットの登録は DB にあるので、残る。
- `strategy: Recreate`。ボリュームは無いが、2 つ同時には動かさない（api が、古い方につないだままにならないように）。
- 利用者は 999・グループは 1000（公式のイメージの `redis`）。
- **合言葉は掛けていない。** 届くのは、クラスタの中（Service は `ClusterIP`）だけ。`networkPolicy.enabled` の時は、api の Pod からだけに絞る。
- 外の Redis を使う時は、`redis.enabled: false` と `redis.url`。

### NetworkPolicy

`networkPolicy.enabled` の時:

- **api**: 受けるのは、同じ namespace の Pod と、`ingressNamespaces` に挙げた namespace（`kubernetes.io/metadata.name` のラベルで選ぶ）から、ポート `http` へ。
- **Redis**: 受けるのは、api の Pod から、ポート `redis` へだけ。

絞るのは、受ける側（Ingress）だけ。出る側は絞らない。

## 決まりと、その訳

- **チャートに入れるのは、comu と Redis だけ。** PostgreSQL・LiveKit・HA・Authentik は、それぞれの持ち主（infrastructure のロール・公式のチャート）が入れる。Redis を入れるのは、クラスタに、まだ無いから。
- **要る値は、テンプレートで確かめて、入れる時に止める**（`required`・`fail`。止まった訳は、日本語で出る）。
- **`publicOrigin` は https だけ。** カメラとマイクは、https でしか使えない。
- **証明書は、個別に持たない**（Traefik の既定の証明書。infrastructure の決まり）。個別にする時だけ `ingress.tls.secretName`。
- **`networkPolicy.enabled` は、infrastructure の k3s では false のまま。** あちらは、NetworkPolicy を自分の表（`helm_network_policies`）で宣言する（宣言を 1 か所にする）。そこでは、LiveKit の namespace を「追加で通す namespace」に入れる（webhook のため）。
- **秘密は、Secret にだけ置く。** `secret.values` で渡すと、値が Helm のリリース情報にも残るので、気になる所では `secret.existingSecret` を使う。
- **環境変数を足す時は、`values.yaml` と `templates/deployment.yaml` の両方に足す**（秘密なら、`secret.yaml` と `values.yaml` の `secret.values`、キーの説明も）。順番の全体は [環境変数](env.md)。
- **api は、`/tmp` のほかにファイルを書かない。** ここで `readOnlyRootFilesystem` にしているので、書くと落ちる。
- **uid は、イメージと合わせる**（1000）。イメージの利用者を変えたら、ここも変える。
- **版は、リリースのタグが元。** `Chart.yaml` の `version`・`appVersion` は、手で上げない（リリースの workflow が、`helm package --version --app-version` で入れる）。
- **`ci/test-values.yaml` は、値を足したら一緒に足す。** CI は、この値でしか、テンプレートを通さない。分かれ道（`llm.url`・`vision.modelPath` と `vision.volume`・`networkPolicy.enabled`）は、通る側に倒してある。

## 試験

```sh
helm lint --strict helm/comu -f helm/comu/ci/test-values.yaml
helm template comu helm/comu -f helm/comu/ci/test-values.yaml
```

- CI の `chart` の仕事が、この 2 つを回す（`helm template` は、`--namespace comu` を付けて、出た物を捨てる。通るかだけを見る）→ [CI とリリースの仕事](ci.md)。
- このページを書く時（Helm v4.3.2）に、手元で回した: `helm lint --strict` は「1 chart(s) linted, 0 chart(s) failed」（アイコンが無い、という知らせだけ）。`helm template` は、上の「できる物」の 8 つを出した。`networkPolicy.enabled=false`・`redis.enabled=false`（`redis.url` を付けて）にすると、Deployment・Service・Ingress・Secret の 4 つになる。
- クラスタへ入れて確かめる試験は、無い（k3s には、まだ入れていない）。イメージの側の絞り方（ファイルを書けない・root でない）は、CI の `image` の仕事が、`docker run` で、同じ形にして確かめる。

## つながり

- [本番のイメージ](docker.md) — このチャートが動かす物
- [環境変数](env.md) — 渡す環境変数の意味
- [CI とリリースの仕事](ci.md) — チャートを確かめる・包む・出す
- [リリース](../release.md) — 渡す値の例と、ほかの所で要る設定
- [データ](../api/data.md) — migration と、Redis に置く物
- [calls](../api/modules/calls.md) — LiveKit と webhook
- [homeassistant](../api/modules/homeassistant.md)・[cameras](../api/modules/cameras.md) — HA とカメラ
- [開発計画](../plan.md#6-技術) の 6 章「本番（k3s）」

## まだの事

- **k3s には、まだ入れていない。** infrastructure の側の作業（ロール `k3s_comu`・OIDC クライアント・LiveKit・LiveKit 用の IP・DNS・NetworkPolicy の表）は、あちらのリポジトリで行う（[開発計画](../plan.md#6-技術)）。
- Home Assistant は、必須にした（2026-12-02。`homeAssistant.url` と `HOME_ASSISTANT_TOKEN`）。
- **Home Assistant の WebRTC の口の出し方は、決まっていない。** `values.yaml` と [リリース](../release.md) は「LiveKit と同じく hostNetwork など」と書き、[開発計画](../plan.md#6-技術) は、LiveKit の映像・音声を「MetalLB の専用 IP」で出すと書いている。どちらにするかは、infrastructure の側で決める。
- チャートのアイコンは無い（`helm lint` が、知らせだけ出す）。
