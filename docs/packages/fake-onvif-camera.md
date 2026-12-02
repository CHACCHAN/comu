# fake-onvif-camera（`packages/fake-onvif-camera/`）

> 開発と試験のための、作り物の ONVIF のカメラ。Tapo のような、首を振れるカメラの代わり。
> 開発の本物の Home Assistant（HA）が、ONVIF の連携で、本物のカメラと同じように足せて、パン・チルトを動かせる。本番では使わない。

## 役目

受け持つ事:

- **ONVIF（SOAP 1.2）の 3 つのサービス**（機器・映像の配信・パン/チルト）。HA の ONVIF の連携が呼ぶ分だけ。
- **映像**（`/video.y4m`）。大きな「部屋の見晴らし」の、いま向いている所を切り出して流す。首を振ると、見える所が動く。
- **いまの向き**を確かめる口（`/position`）。

受け持たない事:

- H.264 への変換と、RTSP・WebRTC。開発では、別のコンテナの go2rtc が、ここの絵（y4m）を ffmpeg で H.264 にして出す → [開発環境](../operations/devcontainer.md)。
- ONVIF のイベント（動きの検知など）・画質（Imaging）・ズーム・プリセット・静止画（SnapshotUri）・自動で探される働き（WS-Discovery）。
- 試験と e2e の HA の相手。そちらは [fake-home-assistant](fake-home-assistant.md)（HA の側を作り物にする。カメラは要らない）。

**なぜ要るか**: 首振り（`onvif.ptz`）を、本物の Tapo と同じ道（ONVIF → HA → `onvif.ptz`）で確かめるため（[開発計画](../plan.md#6-技術) の「開発環境」）。開発の HA の仮想のカメラは、前は generic カメラだった（`.devcontainer/homeassistant/setup.ts` が、前の形を消して、ONVIF のカメラとして足し直す）。

## 中身

| ファイル | すること |
| --- | --- |
| `package.json` | `@comu/fake-onvif-camera`。入口は `src/index.ts`。`dev`（`bun --watch src/main.ts`）・`typecheck`・`test`。**依存は 1 つも無い**（Bun と `node:` だけ） |
| `src/main.ts` | compose の `camera` の入口。環境変数を読んで、`0.0.0.0` で起こす |
| `src/index.ts` | `startFakeOnvifCamera`。HTTP の口（ONVIF・映像・向き）と、SOAP の受け方（読む → 認証 → 操作 → 封筒） |
| `src/onvif.ts` | ONVIF の操作ごとの答え（機器・映像の配信・パン/チルト） |
| `src/soap.ts` | SOAP 1.2 の封筒と誤り（Fault）、WS-Security の UsernameToken（PasswordDigest） |
| `src/xml.ts` | 小さな XML の読み書き（依存を持たないために、自分で書いた物。DOCTYPE は断る） |
| `src/pan-tilt.ts` | カメラの向き（`PanTilt`）。パン・チルトとも -1〜1。決まった速さで、少しずつ進む |
| `src/picture.ts` | カメラの絵（`Picture`）。見晴らしを 1 度描いておき、こまごとに、向きに合う所を切り出す。YUV 4:2:0 |
| `src/font.ts` | 絵に字を書くための、5×7 のビットマップの書体（英大文字・数字・記号・矢印） |
| `src/index.test.ts` | ONVIF のカメラのように答えるかの試験 |
| `tsconfig.json` | 型の検査 |

## 外との約束

### `src/index.ts` が出している物

| 名前 | 中身 |
| --- | --- |
| `startFakeOnvifCamera(options)` | 起動する。返すのは `FakeOnvifCamera`（`url`・`port`・`position()`・`moving()`・`picture`・`stop()`） |
| `FakeOnvifCameraOptions` | `port`（0 なら空いている所）・`hostname`（省けば `127.0.0.1`）・`username`・`password`（**両方とも空なら、認証しない**）・`streamUri`（`GetStreamUri` が返す URL。省けば、このカメラの `/video.y4m`）・`width`・`height`・`fps`（省けば 640×360・10 こま）・`profileName`（省けば `mainStream`。Tapo と同じ）・`device`（機器の情報の差し替え）・`maxSpeed`（省けば 0.5＝端から端まで 4 秒）・`defaultTimeoutMs`（省けば 10 秒）・`now`（試験で、時を進めるための時計）・`log` |
| `PROFILE_TOKEN` | 映像の配信の設定（profile）の token（`profile_1`） |
| `passwordDigest(nonce, created, password)` | PasswordDigest の作り方（試験が使う） |
| `Vector` | 向きの型（`pan`・`tilt`） |

### HTTP の口

| 口 | すること |
| --- | --- |
| `POST /onvif/device_service`・`/onvif/media_service`・`/onvif/ptz_service` | ONVIF（SOAP 1.2。`application/soap+xml`）。どの口に来ても、操作の名前空間で、3 つのサービスのどれかを決める |
| `GET /video.y4m` | 映像（YUV4MPEG2。`video/x-yuv4mpeg`）。終わらない流れ。初めの塊は、頭の行と 1 こま目 |
| `GET /position` | いまの向き（JSON: `pan`・`tilt`・`moving`）。確かめるための物 |
| ほか | 404 |

### 持っている ONVIF の操作

| サービス | 操作 |
| --- | --- |
| 機器（device） | `GetSystemDateAndTime`・`SetSystemDateAndTime`（合わせた振り）・`GetDeviceInformation`・`GetServices`・`GetServiceCapabilities`・`GetCapabilities`（`All`・`Device`・`Media`・`PTZ`）・`GetNetworkInterfaces`・`GetScopes`・`GetHostname`・`SystemReboot`（何もしない） |
| 映像の配信（media） | `GetServiceCapabilities`・`GetProfiles`・`GetProfile`・`GetStreamUri`・`GetVideoSources`・`GetVideoSourceConfigurations`・`GetVideoEncoderConfigurations` |
| パン/チルト（ptz） | `GetServiceCapabilities`・`GetNodes`・`GetNode`・`GetConfigurations`・`GetConfiguration`・`GetConfigurationOptions`・`GetPresets`（空）・`GetStatus`・`AbsoluteMove`・`RelativeMove`・`ContinuousMove`・`Stop` |

- profile は 1 つ（H.264・PTZ の設定つき）。パン・チルトの空間は、ONVIF の Generic（位置・移動・速さとも -1〜1。速さの割合は 0〜1）。
- 無い profile への頼みは `NoProfile`、持たない操作は `ActionNotSupported` の誤り（Fault）で断る。頼み方の誤り（Sender）は HTTP 400、カメラの側の誤り（Receiver）は 500。
- 機器の情報の初めの値: メーカー `comu`・型番 `Fake PTZ`・名前 `comu fake camera`・MAC は作り物の固定の値。HA は、MAC を、機器の一意の印にする。

### 認証

WS-Security の UsernameToken。`PasswordDigest`（`Base64(SHA-1(nonce + created + password))`）と、そのままのパスワード（PasswordText）の、どちらでも通る。認証が無くても答える操作（ONVIF の決まりの PRE_AUTH）は、`GetSystemDateAndTime`・`GetCapabilities`・`GetServices`・`GetServiceCapabilities`・`GetHostname`・`GetWsdlUrl`。ほかは、合わなければ `NotAuthorized` で断る。

### `src/main.ts` が読む環境変数

| 名前 | 意味 | 無い時 |
| --- | --- | --- |
| `PORT` | 待つ所 | 8080 |
| `ONVIF_USERNAME`・`ONVIF_PASSWORD` | ONVIF のアカウント | `main.ts` に書いてある、開発専用の値 |
| `STREAM_URI` | `GetStreamUri` が返す URL | このカメラの `/video.y4m` |

## 動き

### 開発での位置（compose の `camera`）

```mermaid
flowchart LR
  HA[homeassistant<br>ONVIF の連携] -- ONVIF（SOAP）<br>camera:8080 --> C[camera<br>fake-onvif-camera]
  C -- GetStreamUri の答え<br>rtsp://go2rtc:8554/comu_dev_camera --> HA
  G[go2rtc<br>ffmpeg] -- GET /video.y4m --> C
  HA -- 映像の元（RTSP） --> G
  G -. WebRTC（8555） .-> T[端末の画面]
```

- compose の `camera` は、素の Bun のイメージ（`oven/bun:1.4.5-alpine`）に、このディレクトリだけを読むだけで入れて（`/camera`）、`bun /camera/src/main.ts` で動かす。依存を持たないのは、このため（`bun install` をしなくても動く）。
- `STREAM_URI` を `rtsp://go2rtc:8554/comu_dev_camera` にしてある。HA が「映像はどこか」と尋ねると、カメラは go2rtc の RTSP を答える。go2rtc は、その流れの元として、カメラの `/video.y4m` を ffmpeg で H.264 にする（`.devcontainer/go2rtc.yaml` の `streams`）。
- HA への足し方は、`.devcontainer/homeassistant/setup.ts` が、HA の ONVIF の連携の設定の流れを、手の代わりに通す（つなぐ先 `camera:8080`・アカウントは compose と同じ組）。できるエンティティは `camera.comu_dev_camera`（「テスト用 カメラ」）。
- ホストにも LAN にも、口を出していない（compose の中だけ）。
- コンテナは `src/` を読むだけなので、ここのコードを直したら、`camera` のコンテナを起こし直す（`--watch` では動かしていない）。

### 首振り

- `RelativeMove`（今の向きから、これだけ）・`AbsoluteMove`（その向きへ）・`ContinuousMove`（その速さで、`Timeout` まで回り続ける。無ければ 10 秒。長くても 60 秒）・`Stop`。
- 向きは、頼まれた瞬間に飛ばず、決まった速さで、目当てへ少しずつ進む（見ている人に、カメラが回っているのが分かるように）。範囲（-1〜1）の外は、端で止まる。
- 時刻は、問われた時に進める（タイマーは使わない）。だから、試験は、時計（`now`）を差し替えて、時を進められる。

### 絵

- 見晴らしは、こまの縦横 3 倍。3×3 の区画（色が違い、真ん中に「^ UP」「< LEFT」「CENTER」などの大きな字）と、方眼（細い線は 0.1 ごと、太い線は 0.5 ごと。交わる所に、そこへ向けた時のパン・チルトの数字）。
- パン +1 が右、チルト +1 が上。
- こまの上には、動かない物を重ねる: 真ん中の十字・下の帯（向きの数字・動いている印・時刻・動き続ける点）。時刻と点があるので、止まった絵と、流れている絵の区別が付く。
- こまは、時刻に合わせて作る。受ける側が 1 秒より遅れたら、遅れを取り戻そうとまとめて流さず、今に合わせる。

## 決まりと、その訳

- **依存を持たない。** compose が、素の Bun のイメージで、このディレクトリだけを入れて動かすため。XML も SOAP も、要る分だけ自分で書いてある。パッケージを足したくなったら、compose の `camera` の動かし方から変える事になる。
- **XAddr（サービスの URL）は、頼みの `Host` から作る。** どの名前で来ても（`camera:8080` でも `127.0.0.1:<ポート>` でも）、合う URL を返すため。
- **アカウントは、開発専用の決まった値。** `main.ts`・compose の `camera`・`setup.ts` の 3 か所に、同じ組が書いてある。変える時は、3 つとも変える。LAN に出さない物なので、秘密としては扱っていないが、本物のカメラのアカウントを、ここに書かない。
- **本物の相手（HA の ONVIF の連携）で確かめてある所だけを持つ。** 持たない操作は、黙って成功にせず、`ActionNotSupported` で断る（HA が、できない事をできると思い込まないように）。
- **パスワードは、ログに出さない。** `log` に渡すのは、操作の名前・向きの数字・認証できなかった訳（「認証が無い」か「利用者かパスワードが違う」）だけ。

## 試験

`src/index.test.ts`（`bun test`。時計を差し替えて、時を進める）:

- 時刻は、認証が無くても答える／正しいアカウントなら答え、違えば `NotAuthorized`
- XAddr は、頼みの `Host` から作る。イベントと画質は出さない
- 配信の設定は H.264 の 1 つで、パン・チルトの空間を持つ。映像の URL は `streamUri`
- `RelativeMove`（決まった速さで進み、-1〜1 に収まる）・`AbsoluteMove`（範囲の外は端）・`GetStatus`・`ContinuousMove`（`Stop` か `Timeout` まで）
- 無い profile は `NoProfile`、持たない操作は `ActionNotSupported`
- 映像は y4m（頭の行・`FRAME`・YUV 4:2:0 の 1 こま）で、時と共に変わる。パンを変えると、切り出す所が変わる
- `/position`

回し方: `bun run test`（全部）か、`packages/fake-onvif-camera` で `bun test`。本物の HA との通しは、開発の HA で確かめる（`setup.ts` が足せるか → 画面で映るか・十字のボタンで絵が動くか）。e2e は、このカメラを使わない。

## つながり

- [開発環境](../operations/devcontainer.md) — compose の `camera`・`go2rtc`・`homeassistant` と、`setup.ts`
- [fake-home-assistant](fake-home-assistant.md) — 試験と e2e の、作り物の HA
- [homeassistant](../api/modules/homeassistant.md)・[cameras](../api/modules/cameras.md) — 首振り（`onvif.ptz`）と、首振りできるかの見分け方
- [カメラの映像](../web/cameras.md) — 十字のボタン（`PanTiltPad`）
- [開発計画](../plan.md) の 7 章「カメラ」

## まだの事

- ズーム・プリセット・ホームの位置（`HomeSupported` は false）・イベント・静止画は無い。comu の「元の向き」は、`AbsoluteMove` で真ん中（0, 0）へ動かす形なので、ホームの位置が無くても動く。
- 本番のイメージの依存を入れる所（`Dockerfile` の `manifests`）に、このパッケージの `package.json` は写していない（[本番のイメージ](../operations/docker.md) の「まだの事」）。
