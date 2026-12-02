# 開発環境（`.devcontainer/`）

> VS Code の「Reopen in Container」で入る開発コンテナ（`app`）と、一緒に上がるサービス（PostgreSQL・Redis・LiveKit・Home Assistant・go2rtc・作り物のカメラ・Caddy）。
> 作業は、全部この中（`/comu`）で行う。このページの終わりに、リポジトリの直下の設定ファイル（Biome・TypeScript・Bun）も書く。

## 役目

受け持つ事:

- **開発コンテナ**（`app`）: Bun・Node・Helm・kubectl・JDK 21・Android SDK・psql・redis-cli・Playwright の Chromium が入った所。`bun dev`・試験・e2e・APK 作りを、ここで動かす。
- **相手のサービス**を、本物で上げる（試験も e2e も、PostgreSQL・Redis・LiveKit はモックにしない）。
- **入口を 1 つにする**（Caddy。`https://<COMU_DEV_HOST_IP>:8443`）。カメラとマイクは HTTPS でしか使えないので、タブレットなど別の端末からも、ここで開く。
- **開発の Home Assistant を、手を使わずに使える所まで整える**（`homeassistant/setup.ts`）。

受け持たない事:

- 本番の形。本番のイメージは [本番のイメージ](docker.md)、k3s への入れ方は [Helm のチャート](helm.md)。PostgreSQL・LiveKit・Home Assistant・Authentik は、本番では comu の外に、別に入れる。
- api・web・試験用の IdP の起動。これは `bun dev`（コンテナの中で、手で動かす）。compose は `app` を `sleep infinity` で待たせるだけ。

## 中身

| ファイル | すること |
| --- | --- |
| `devcontainer.json` | 開発コンテナの定義（下の表） |
| `devcontainer-lock.json` | features の版と digest の控え（devcontainer の道具が書く。手では直さない）。直に書いた 4 つのほか、それらが連れて来る物（`agents`・`docker-outside-of-docker`・`apt-packages`・`python`）も載っている |
| `Dockerfile` | `app` のイメージ。`mcr.microsoft.com/devcontainers/base:trixie` に、`postgresql-client`・`redis-tools`（compose の DB と Redis を中から調べる）・`fonts-noto-cjk`（Playwright が、日本語を Android のタブレットと同じ書体で描く）を足し、`install-android.sh` を流す。`ANDROID_HOME=/opt/android-sdk` と `PATH` も、ここで決める |
| `compose.yaml` | 全部のサービス（下の表）。プロジェクトの名前は `comu-dev` |
| `init-host.sh` | `initializeCommand`。ホストの側で、コンテナを作る前に毎回走る |
| `post-create.sh` | `postCreateCommand`。コンテナを作った直後に、中で 1 回走る |
| `install-android.sh` | JDK と Android SDK を入れる（root で動かす） |
| `caddy/Caddyfile` | 入口（Caddy）の設定 |
| `caddy/data/` | Caddy が書く物（内部の認証局と、その秘密鍵）。git には入らない。Caddy（root）が作る |
| `livekit.yaml` | 開発の LiveKit の設定 |
| `go2rtc.yaml` | 開発の go2rtc の設定 |
| `homeassistant/configuration.yaml` | 開発の HA の設定（読むだけで渡す） |
| `homeassistant/setup.ts` | 開発の HA を整えるスクリプト |
| `data/` | サービスが書くデータ（git には入らない。秘密を含む）。下に `postgres/`・`homeassistant/`・`go2rtc/`・`comu-dev/` |

### `devcontainer.json`

| 項目 | 中身 |
| --- | --- |
| `name`・`service`・`workspaceFolder` | 「COMU Dev」。compose の `app` に入り、作業の場所は `/comu` |
| `remoteUser`・`updateRemoteUserUID` | `vscode` で動く。ホストの利用者と UID を合わせる（バインドしたファイルの持ち主がずれないように） |
| `features` | `ghcr.io/devcontainers-extra/features/bun:1`（Bun）、`ghcr.io/devcontainers/features/node:1`（Node の LTS。Bun で動かない道具のための控え）、`ghcr.io/devcontainers/features/kubectl-helm-minikube:1`（Helm と kubectl。minikube は入れない）、`ghcr.io/chacchan/devcontainer-features/my-assets:latest`（lock を見ると、`agents`・`docker-outside-of-docker`・`apt-packages` を連れて来る） |
| `initializeCommand` | `bash .devcontainer/init-host.sh` |
| `postCreateCommand` | `bash .devcontainer/post-create.sh` |
| `forwardPorts`・`portsAttributes` | `homeassistant:8123` を転送する（VS Code の「ポート」に「Home Assistant」と出る。ひとりでには開かない） |
| `customizations.vscode.extensions` | Bun・Biome・Prisma・Tailwind CSS・Error Lens・Pretty TS Errors・YAML・Kubernetes・GitLens・Git Graph・EditorConfig・Code Spell Checker・ShellCheck・dotenv・Material Icon Theme |
| `customizations.vscode.settings` | 保存の時に Biome で整える（import の並べ替えと、直せる所の手直しも）。Prisma と YAML だけ、それぞれの拡張で整える。TypeScript は、リポジトリの版（`node_modules/typescript/lib`）を使う。改行は LF・終わりに改行・行末の空白を落とす。`**/.devcontainer/data/**` は、変わりを見張らない |

### `compose.yaml` のサービス

| サービス | イメージ | 口（ホストから見て） | なぜ要るか・何をするか |
| --- | --- | --- | --- |
| `app` | `Dockerfile` | `127.0.0.1:5173`（Vite）・`127.0.0.1:3000`（api）。デバッグ用で、このマシンからだけ | 開発コンテナ。リポジトリを `/comu` にバインドする。`postgres` と `redis` が健康になってから上がる。環境変数は、下の「app に渡る環境変数」 |
| `postgres` | `postgres:17` | 出さない（中から `postgres:5432`） | DB。本番（CloudNativePG）と同じメジャーバージョン。データは `data/postgres/`。DB の名前・利用者は `comu`。開発（`comu`）・試験（`comu_test`）・e2e（`comu_e2e`）の DB が、同じ所に入る |
| `redis` | `redis:8-alpine` | 出さない（中から `redis:6379`） | セッション・在席・合図。ボリュームは無い（消えてよい物だけ）。開発は 0 番、試験は 1 番から、e2e は 15 番を使う |
| `livekit` | `livekit/livekit-server:v1.13` | `127.0.0.1:7880`（API と WebSocket。デバッグ用）・`7881`（映像・音声の TCP。UDP が通らない時の控え）・`7882/udp`（映像・音声） | 通話の映像・音声。`--node-ip` に、ホストの LAN の IP（`.env` の `COMU_DEV_HOST_IP`）を渡す |
| `homeassistant` | `ghcr.io/home-assistant/home-assistant:2026.11` | `127.0.0.1:8123`（HA の画面。このマシンからだけ） | 部屋のカメラの元。データは `data/homeassistant/`（`/config`）。`configuration.yaml` だけ、リポジトリの物を読むだけで重ねる。`TZ=Asia/Tokyo`。`go2rtc` の後に上がる |
| `go2rtc` | `alexxit/go2rtc:1.9.15` | `8555`（TCP と UDP。映像） | カメラの映像を、WebRTC で端末へ直に送る。書く設定は `data/go2rtc/`、読む設定は `go2rtc.yaml`。API（1984）と RTSP（8554）は、compose の中だけ |
| `camera` | `oven/bun:1.4.5-alpine` | 出さない（中から `camera:8080`） | 作り物の ONVIF カメラ（`packages/fake-onvif-camera` を、読むだけで入れて動かす）。HA が ONVIF でつなぎ、go2rtc が絵（`/video.y4m`）を H.264 にする → [fake-onvif-camera](../packages/fake-onvif-camera.md) |
| `caddy` | `caddy:2-alpine` | `8443`（入口。HTTPS） | 入口。自己署名の HTTPS で受けて、1 つの origin にまとめる。`Caddyfile` を読むだけで渡し、`caddy/data/` に認証局を書く |

LAN に出ている口は、`8443`（入口）・`7881`／`7882/udp`（LiveKit）・`8555`（go2rtc）だけ。どれも、タブレットなど別の端末から届かないと困る物。ほかは、`127.0.0.1` か、compose の中だけ。

### 入口（`caddy/Caddyfile`）

`https://localhost:8443` と `https://<COMU_DEV_HOST_IP>:8443` で受ける（`tls internal`＝Caddy の内部の認証局の証明書）。

| 道 | 回す先 |
| --- | --- |
| `/rtc`・`/rtc/*`・`/twirp/*` | `livekit:7880`（LiveKit の合図と API） |
| `/api/*` | `app:3000`（api。合図の WebSocket も） |
| `/dev-oidc/*` | `app:3001`（試験用の IdP → [fake-oidc](../packages/fake-oidc.md)） |
| ほか | `app:5173`（Vite。HMR の WebSocket も、ここを通る） |

- `default_sni` に `COMU_DEV_HOST_IP` を入れてある。IP で開くと SNI が付かないので、その時に出す証明書を決めておく。
- `auto_https disable_redirects`（http からの付け替えの口は作らない）。
- 初めて開く端末では、証明書の警告が出る。そのまま進む。

### `livekit.yaml`・`go2rtc.yaml`・`homeassistant/configuration.yaml`

| ファイル | 中身 |
| --- | --- |
| `livekit.yaml` | 1 台・Redis なし。ポートは 7880（API）・7881（TCP）・7882（UDP）。`use_external_ip: false`（STUN で外の IP を調べない。知らせる IP は compose の `--node-ip`）。`keys` は開発専用の組（compose の `LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET` と同じ）。`webhook` は、参加・退出を `http://app:3000/api/calls/livekit/webhook`（開発の api）と `http://app:3100/…`（e2e の api）へ知らせる。動いていない方には、届かないだけ |
| `go2rtc.yaml` | `api`（`:1984`。HA が使う。アカウントは開発専用の組）・`rtsp`（`:8554`。compose の中だけ）・`streams` の `comu_dev_camera`（`ffmpeg:http://camera:8080/video.y4m#video=h264`。見る人がいる間だけ動く）・`webrtc`（`:8555`。`candidates` は `${COMU_DEV_HOST_IP}:8555`、`ice_servers` は空＝STUN を使わない） |
| `homeassistant/configuration.yaml` | `default_config:` と、`go2rtc:`（`url: http://go2rtc:1984` と、`go2rtc.yaml` と同じアカウント）。HA に入っている go2rtc でなく、別のコンテナの go2rtc を使わせる |

### app に渡る環境変数

compose の `environment`（値が決まっている物）と、`env_file: ../.env`（このマシンだけの値）の 2 つから来る。名前と意味の全部は [環境変数](env.md)。

| 来る所 | 名前 |
| --- | --- |
| compose の `environment` | `DATABASE_URL`・`REDIS_URL`・`LIVEKIT_URL`・`LIVEKIT_API_KEY`・`LIVEKIT_API_SECRET`・`HOME_ASSISTANT_URL` |
| `.env`（元は `.env.example`） | `COMU_DEV_HOST_IP`・`PUBLIC_ORIGIN`・`LIVEKIT_PUBLIC_URL`・`OIDC_ISSUER`・`OIDC_CLIENT_ID`・`OIDC_CLIENT_SECRET`・`OIDC_ADMIN_GROUP`・`HOME_ASSISTANT_TOKEN`（`setup.ts` が入れる） |

`livekit`・`go2rtc`・`caddy` も、`.env` を `env_file` で読む（`COMU_DEV_HOST_IP` が要るため）。

## 動き

### コンテナを作る時

1. **ホストで `init-host.sh`**（毎回）: `data/postgres`・`data/homeassistant`・`data/go2rtc` を作る（先に自分で作っておくと、Docker が root で作らない）。`.env` が無ければ、`.env.example` から作り、`COMU_DEV_HOST_IP` に、このマシンの LAN の IP（`ip -4 route get 1.1.1.1` の `src`。分からなければ `127.0.0.1`）を入れる。**もうある `.env` には触らない。**
2. **compose が、全部のサービスを上げる。** `app` のイメージは、`Dockerfile`（と features）から作る。
3. **中で `post-create.sh`**（作った直後に 1 回）:
   1. `bun install`（直下の `postinstall` が、Prisma の client も作る）
   2. `bun run --filter '@comu/api' db:deploy`（開発の DB を、最新の migration に合わせる）
   3. `bun .devcontainer/homeassistant/setup.ts`（できなくても、コンテナは作る。後から手で走らせてよい）
   4. Playwright の Chromium と、その OS の依存を入れる（`apps/web` で `playwright install-deps chromium` → `playwright install chromium`）
4. 中の端末で `bun dev`（api は 3000、web は 5173、試験用の IdP は 3001）。ブラウザで、入口を開く。

### `homeassistant/setup.ts` が整える事

開発専用（本番と k3s では使わない）。**何度走らせてもよい**（済んでいる事は、しない）。使い方は `bun .devcontainer/homeassistant/setup.ts [.env の場所]`。トークンとパスワードは、出力にも出さない。

1. **HA が立ち上がるのを待つ**（長くて 10 分。初めての起動は遅い）。
2. **HA の初めの設定**（onboarding）: 持ち主のアカウント `comu-dev` を作る。パスワードは、ここでランダムに作り、先に `data/comu-dev/homeassistant-owner.json`（持ち主だけが読める）へ置いてから使う。続けて、地域（日本・日本語・`Asia/Tokyo`・円・メートル法）・分析・連携の所を済ませる。もう済んでいる HA では、置いてあるパスワードでログインする。
3. **api のトークン**: `.env` の `HOME_ASSISTANT_TOKEN` が、もう入っていて、HA が受け付けるなら、作らない。無いか、断られたら、持ち主として「長期間有効なアクセストークン」（名前は「comu の api（開発 …）」。3650 日）を作り、`.env` の `HOME_ASSISTANT_TOKEN=` の行に入れる（ほかの行には触らない）。
4. **仮想のカメラ**: HA の ONVIF の連携で、compose の `camera`（`camera:8080`）を足し、エンティティを `camera.comu_dev_camera` にする。名前は「テスト用 カメラ」（機器の名前「テスト用」＋エンティティの名前「カメラ」。HA の画面で名前を変えてあれば、触らない）。前の形（generic カメラ）や、つなぐ先の違う ONVIF のカメラは、消してから足し直す。
5. **天気**: comu の天気予報は、HA の天気（`weather.*`）から取るので、鍵の要らない Met.no の連携を足す（Met.no の連携が、もうあれば、足さない）。HA の家の場所が入っていなければ（緯度・経度が 0）、先に東京（都庁のあたり。だれでも知っている所）を入れる（日の出・日の入り＝`sun.sun` が、HA の家の場所から決まるため）。家の場所が入っていれば、触らない。できなくても、ほかの事は続ける（HA の画面で足せる）。comu の管理の「天気・ニュース」で、その天気を選ぶと、ホームに出る（選ぶのは、人の手で）。
6. **ニュース**: comu のニュースは、HA の feedreader の連携が読んだフィードから取るので、Google ニュースの主なニュース（`https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja`。鍵は要らない）を足す（feedreader の連携が、1 つでもあれば、足さない）。できなくても、ほかの事は続ける。comu の管理の「天気・ニュース」で、そのフィードを選ぶと、HA が次に読んだ時（1 時間ごと）から、見出しがたまって、ホームに出る。
7. **片付け**: 前にここで作って、もう使わないトークンを消す。

持ち主のファイルが無いのに、HA の初めの設定がもう済んでいる（ほかの人が済ませた）時は、止まって、「HA の画面でトークンを作り、`.env` に入れてください」と言う。

読む環境変数: `HOME_ASSISTANT_URL`（無ければ `http://homeassistant:8123`）・`COMU_DEV_CAMERA_HOST`（無ければ `camera`）・`COMU_DEV_CAMERA_PORT`（無ければ `8080`）。

### カメラの映像の道（開発）

```mermaid
flowchart LR
  C[camera<br>作り物の ONVIF カメラ] -- /video.y4m --> G[go2rtc<br>ffmpeg で H.264]
  HA[homeassistant] -- ONVIF --> C
  HA -- go2rtc の API（1984）--> G
  A[app の api] -- WebSocket の API --> HA
  G -. WebRTC（ホストの IP:8555）.-> T[端末の画面]
  T -- offer（入口 → api）--> A
```

HA の中にも go2rtc が入っているが、使わない。HA の中の go2rtc は、コンテナの IP を宛先として端末に知らせるので、LAN の端末から届かない。別のコンテナにすれば、宛先をホストの IP（`COMU_DEV_HOST_IP`）にできる（LiveKit の `--node-ip` と同じ考え）。HA の版と go2rtc の版は、組にして上げる（HA が勧める go2rtc の版がある）。

### `install-android.sh`

`Dockerfile` が、開発コンテナを作る時に 1 回流す。入れる物:

- `openjdk-21-jdk-headless`・`unzip`
- Android の command line tools（URL と SHA-256 を、スクリプトに固定してある。版を上げる時は、2 つを一緒に変える）
- 使用許諾への同意
- `platform-tools`（adb）・`platforms;android-36`・`build-tools;36.0.0`
- 終わりに、`$ANDROID_HOME` を、誰でも書けるようにする（開発の利用者 `vscode` が、Gradle から足りない部品を足せるように）

`android-36` は、`apps/tablet/android/variables.gradle` の `compileSdkVersion` と合わせる。コンテナを作り直さずに、今のコンテナへ足す時は `sudo bash .devcontainer/install-android.sh`。

## 決まりと、その訳

- **サービスが書くデータは、名前付きボリュームにせず、`.devcontainer/data/` の下にバインドする**（2026-11-30 に、利用者が決めた）。サービスを足す時も同じ。置き場は、`init-host.sh` の `mkdir` にも足す。
  - git には入れない（`.gitignore`）。HA の `.storage`（トークン・カメラのアカウント）や、go2rtc の設定（カメラの URL）など、**秘密を含むので、外へ出さない・中身を見ない・貼らない**。
  - 消すと、そのサービスは初めからになる（DB は空、HA は持ち主を作り直す）。
  - Biome（`biome.json`）と VS Code の見張り（`files.watcherExclude`）からも、外してある。
- **持ち主のパスワード（`data/comu-dev/homeassistant-owner.json`）は、見ない・出さない。** HA の画面に入りたい時は、利用者が自分で開く。
- **HA の画面は、LAN に出さない**（`127.0.0.1:8123` だけ）。HA は、初めて開いた人が持ち主になるため。見るのは、VS Code のポート転送か、ホストの `http://127.0.0.1:8123`。
- **compose は、`.env` を自分では読まない。** `compose.yaml` の中で `${…}` の埋め込みは使わず、要るサービスに `env_file` で渡す。`livekit` の `command` の `$$COMU_DEV_HOST_IP` は、compose に埋めさせず、コンテナの中の `sh` に読ませるための書き方。
- **ホストの LAN の IP（入口の URL）は、コンテナの中からは届かない。** 中から入口を通す時は、`caddy:8443` へ向ける。映像・音声は、入口を通しては、中から確かめられないので、e2e（`ws://livekit:7880` へ直に）で確かめる。
- **LiveKit と go2rtc には、ホストの IP を教える。** どちらも、映像・音声の宛先を、端末に知らせる。コンテナの IP を知らせると、LAN の端末から届かない。だから、**マシンの IP が変わったら、`.env` の `COMU_DEV_HOST_IP` を直して、コンテナを作り直す**（入口の証明書も、その IP で出し直される）。
- **`.devcontainer/` を変えたら、コンテナの作り直しが要る。** 作り直すと、中のセッション（エージェントも）は切れるので、先に利用者へ伝える。
- **開発専用の鍵と合言葉は、ファイルに書いてあってよい**（LiveKit の `keys`・go2rtc の API・作り物のカメラ・PostgreSQL）。どれも「開発専用」と書いてあり、LAN に出ない口の物。**同じ組を、2 か所以上に書いている**ので、変える時は、そろえる: LiveKit は `livekit.yaml` と `compose.yaml`、go2rtc は `go2rtc.yaml` と `homeassistant/configuration.yaml`、カメラは `compose.yaml`・`homeassistant/setup.ts`・`packages/fake-onvif-camera/src/main.ts`。本番の値を、ここに書かない。
- **Caddy の認証局（`caddy/data/`）は、マシンごとに作られ、秘密鍵を含む。** git に入れない。デバッグ用の APK は、この認証局の証明書（`root.crt`。秘密鍵ではない）を読んで、信頼させる（`apps/tablet/scripts/apk.ts`。root の持ち物なので、読めなければ `sudo` で読む）。`caddy/data/` を消すと、認証局が変わり、入れてある APK は、開発の入口につながらなくなる（APK を作り直す）。
- **Android の実機も、仮想の端末も、コンテナの中には無い。** アプリの中の画面は e2e で、WebView の外の事は実機で確かめる → [タブレットのアプリ](../tablet/README.md)。

### 何を変えたら、何が要るか

| 変えた物 | 要る事 |
| --- | --- |
| `devcontainer.json`・`Dockerfile`・`compose.yaml`・features | コンテナの作り直し |
| `caddy/Caddyfile`・`livekit.yaml`・`go2rtc.yaml`・`homeassistant/configuration.yaml` | そのサービスの起こし直し（設定は、起きる時に読む）。決まりでは、`.devcontainer/` を変えたら作り直す |
| `install-android.sh` | 作り直すか、`sudo bash .devcontainer/install-android.sh` |
| `homeassistant/setup.ts` | 作り直さなくてよい。`bun .devcontainer/homeassistant/setup.ts` を走らせ直す |
| `.env` の `COMU_DEV_HOST_IP` | コンテナの作り直し（LiveKit・go2rtc・Caddy が、起きる時に読む） |
| `.env` に、後から足した値（`HOME_ASSISTANT_TOKEN`） | `bun dev` をやり直す。コンテナの環境変数は、作った時の `.env` のままだが、api の `dev` は `bun --env-file=../../.env` で、いまの `.env` も読む（`setup.ts` が、作った後にトークンを入れるため） |
| `.env` の、前からある値（`OIDC_*` など）を変えた | 確かなのは、コンテナの作り直し（`fake-oidc` の `dev` や試験は、コンテナの環境変数だけを読む。api の `--env-file` と、コンテナの環境変数の、どちらが勝つかは未確認） |
| `packages/fake-onvif-camera/src/` | `camera` のサービスの起こし直し |

## 試験

- `.devcontainer/` そのものの試験は無い。
- 確かめ方: コンテナを作り直して、`bun dev` → 入口（`https://<COMU_DEV_HOST_IP>:8443`）で、ログイン・通話・カメラが動くか。`bun run test` と `bun run e2e` が通るか。
- CI は、この compose を使わない。同じ版のイメージ（`postgres:17`・`redis:8-alpine`・`livekit/livekit-server:v1.13`）を、GitHub Actions の `services` で上げる → [CI とリリースの仕事](ci.md)。**版を上げる時は、`compose.yaml` と `ci.yml` を一緒に変える。**
- `setup.ts` が足したカメラは、作り物のカメラの試験（`packages/fake-onvif-camera/src/index.test.ts`）とは別に、開発の HA で、実際に確かめてある（その試験の頭に、そう書いてある）。

## つながり

- [環境変数](env.md) — 全部の環境変数と、開発の値がどこから来るか
- [fake-oidc](../packages/fake-oidc.md)・[fake-onvif-camera](../packages/fake-onvif-camera.md)・[fake-home-assistant](../packages/fake-home-assistant.md)
- [タブレットのアプリ](../tablet/README.md) — JDK・Android SDK・開発の入口の証明書を使う所
- [homeassistant](../api/modules/homeassistant.md)・[cameras](../api/modules/cameras.md) — api の側
- [画面を通した試験](../web/e2e.md) — e2e が、別のポート・別の DB・別の Redis を使う話
- [CI とリリースの仕事](ci.md)・[本番のイメージ](docker.md)・[Helm のチャート](helm.md)
- [リポジトリの地図](../repository.md)・[エージェントの道具](agents.md)
- [開発計画](../plan.md#6-技術) の 6 章「開発環境」

## まだの事

- **Home Assistant は、comu に必ず要る**（2026-12-02 から。→ [開発計画](../plan.md#9-決まったこと決めてほしいこと)）。`setup.ts` が失敗しても、コンテナは作られるが、`.env` に `HOME_ASSISTANT_TOKEN` が無い間は、`bun dev` の api が起きない（「HOME_ASSISTANT_TOKEN が要る」と言って止まる）。その時は、`setup.ts` を走らせ直すか、HA の画面でトークンを作って `.env` に入れる。
- `homeassistant/configuration.yaml` の 1 行目の説明は、「HA の残りの設定は、名前付きボリュームに入る」のまま。いまは `data/homeassistant/` にバインドしている（説明が古い）。
- リポジトリの直下の `README.md` の「開発を始める」は、一緒に上がるサービスを「PostgreSQL・Redis・LiveKit・Caddy」と書いていて、Home Assistant・go2rtc・作り物のカメラと、その口（`8555`・`127.0.0.1:8123`）が載っていない。
- 本物の Authentik での確かめは、開発用のクライアントを作ってから（[開発計画](../plan.md) の 8 章）。それまでは、試験用の IdP。

## 直下の設定ファイル

リポジトリの直下にある、道具の設定。どのワークスペースにも効く。

| ファイル | すること |
| --- | --- |
| `package.json` | 全体の入口。`workspaces` は `apps/*` と `packages/*`（Bun workspaces）。`packageManager` は `bun@1.4.5`（CI は、ここから Bun の版を読む）。直下の依存は、道具だけ（`@biomejs/biome` 2.6.9・`@types/bun` 1.4.5・`typescript` 7.0.2。版は固定） |
| `bun.lock` | 依存の版の控え（字で読める形）。CI と本番のイメージは `bun install --frozen-lockfile` で、ここに書いた版だけを入れる。手では直さない（`bun add`・`bun install` が書く） |
| `biome.json` | 整形と lint（Biome 2）。下の表 |
| `tsconfig.base.json` | 全部のワークスペースが `extends` する、TypeScript の土台。下の表 |
| `.editorconfig` | エディタの決まり: UTF-8・LF・空白 2 つ・終わりに改行・行末の空白を落とす。`Caddyfile` だけタブ。`*.md` は、行末の空白を落とさない |
| `.gitignore` | git に入れない物: `node_modules/`・`dist/`・`.env`（`.env.example` は入れる）・Prisma が作る client（`**/generated/prisma/`）・Playwright の記録・`.devcontainer/caddy/data/`・`.devcontainer/data/`・本番の署名の鍵のファイル |
| `.env.example` | `.env` の元（[環境変数](env.md)） |

### 直下の `package.json` のコマンド

| コマンド | 中身 |
| --- | --- |
| `bun dev` | `@comu/api`・`@comu/web`・`@comu/fake-oidc` の `dev` を、並べて動かす |
| `bun run build` | `@comu/web` の `build`（Vite） |
| `bun run lint`／`bun run format` | `biome check .`／`biome check --write .` |
| `bun run typecheck` | 全部のワークスペースの `typecheck`（`tsc --noEmit`） |
| `bun run test` | 全部のワークスペースの `test`（`test` を持つ物だけ） |
| `bun run e2e` | `@comu/web` の `e2e`（Playwright） |
| `bun run apk`／`bun run apk:install` | `@comu/tablet` の `apk`／`apk:install` |
| `postinstall` | `bun install` の後に、`@comu/api` の `db:generate`（Prisma の client を作る） |

ワークスペースは 8 つ: `apps/api`（`@comu/api`）・`apps/web`（`@comu/web`）・`apps/tablet`（`@comu/tablet`）・`packages/shared`（`@comu/shared`）・`packages/fake-oidc`・`packages/fake-home-assistant`・`packages/fake-onvif-camera`・`packages/fake-llm`。たがいには `"workspace:*"` で頼る。

### `biome.json`

| 項目 | 中身 |
| --- | --- |
| `vcs` | git を使い、`.gitignore` にある物は見ない |
| `files.includes` | 全部（`**`）から、`**/prisma/migrations`（migration）・`**/*.md`・`helm/*/templates`（Helm のテンプレート）を外す。`.devcontainer/caddy/data` と `.devcontainer/data`（サービスが書く所）は、`!` でなく `!!` で外してある |
| `formatter` | 空白 2 つ・1 行 100 字 |
| `linter` | `recommended` の決まり |
| `css.parser.tailwindDirectives` | Tailwind の書き方（`@theme` など）を読めるようにする |
| `assist` | import の並べ替え（`organizeImports`） |

### `tsconfig.base.json`

| 項目 | 訳 |
| --- | --- |
| `target: ESNext`・`module: Preserve`・`moduleResolution: bundler` | 動かすのは Bun と Vite。TypeScript は、形を変えずに渡す |
| `strict`・`noUncheckedIndexedAccess`・`noImplicitOverride`・`noFallthroughCasesInSwitch` | きびしめの検査。配列や `Record` から取った値は、無いかもしれない物として扱う |
| `verbatimModuleSyntax` | 型だけの import は、`import type` と書く |
| `allowImportingTsExtensions`・`noEmit` | `.ts` のまま読む。`tsc` は、検査だけに使い、ファイルは出さない |
| `skipLibCheck` | 依存の型定義は、検査しない |

版は、`bun.lock` で固定している。Prisma は 7 系に固定で、`prisma`・`@prisma/client`・`@prisma/adapter-pg` を同じ版にする（npm の `latest` が 8 の RC を指すので、版を書かずに `bun add prisma` しない）。パッケージの操作は `bun` だけ（`npm`・`yarn`・`pnpm` は使わない）。
