# リリースの出し方

GitHub でリリースを出すと、GitHub Actions（`.github/workflows/release.yml`）が、試験を通してから 3 つを作る。版は、どれもリリースのタグと同じ。

| できる物 | 置き場所 |
| --- | --- |
| 本番のイメージ | `ghcr.io/chacchan/comu:<版>` |
| Helm のチャート | `oci://ghcr.io/chacchan/charts/comu`（版は同じ）。リリースにも `comu-<版>.tgz` が付く |
| タブレットの APK | リリースに `comu-<版>.apk` が付く |

## 初めの 1 回だけ

### 1. APK の署名の鍵を作る

Android は、同じ鍵で署名した APK だけを、入っている APK に上書きできる。鍵を無くすか変えると、全部のタブレットで、入れ直しと登録のやり直しになる。**鍵のファイルと合言葉は、GitHub の Secret とは別に、自分でも控えを持つ**（GitHub の Secret は、あとから読み出せない）。

鍵は、リポジトリの外で作る（リポジトリには入れない）。JDK の `keytool` を使う（開発コンテナに入っている）:

```sh
keytool -genkeypair -keystore comu-release.keystore -alias comu \
  -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=comu"
# 合言葉を聞かれるので、決めて入れる

base64 -w0 comu-release.keystore   # この出力を、下の ANDROID_KEYSTORE_BASE64 に入れる
```

### 2. リポジトリに設定を入れる

GitHub の Settings → Secrets and variables → Actions。

| 種類 | 名前 | 中身 |
| --- | --- | --- |
| Variable | `COMU_TABLET_SERVER` | タブレットの、初めのつなぐ先（例: `https://comu.example.com`。チャートの `publicOrigin` と同じ）。入れなくてもよい: 無い時は、アプリを初めて起こした時に、タブレットで入れる。どちらでも、後から、タブレットの「つなぐ先を変える」で変えられる |
| Secret | `ANDROID_KEYSTORE_BASE64` | 鍵のファイルを base64 にした物 |
| Secret | `ANDROID_KEYSTORE_PASSWORD` | 鍵のファイルの合言葉 |
| Secret | `ANDROID_KEY_ALIAS` | 鍵の名前（上の例では `comu`） |
| Secret | `ANDROID_KEY_PASSWORD` | 鍵の合言葉（`keytool` で分けて決めていなければ、ファイルの合言葉と同じ） |

これが無い間は、リリースの `apk` の仕事だけが失敗する（イメージとチャートは、できる）。入れた後に、失敗した仕事をやり直せば、APK が付く。

### 3. ghcr のパッケージを、クラスタから取れるようにする

初めて push したパッケージ（`comu` と `charts/comu`）は、非公開で始まることがある。GitHub のパッケージの設定で公開にするか、クラスタに取るための鍵（`imagePullSecrets`）を渡す。

## 毎回

1. `main` で CI が通っていることを見る。
2. GitHub で、タグ `v1.2.3` の形のリリースを出す（タグは「数.数.数」。2 つ目と 3 つ目は 99 まで）。
3. Actions の「Release」が終わると、イメージ・チャート・APK がそろう。
4. k3s へは、infrastructure のロールから入れる（チャートの版を上げる）。DB の migration は、api の Pod が起きる前にひとりでに流れる。
5. タブレットは、新しい画面が出たことに気づいて、自分で読み込み直す（通話の間は待つ）。APK の入れ直しは要らない。APK を入れ直すのは、WebView の外の事（`apps/tablet/android/`・プラグイン）を変えたリリースの時だけ。サーバーを移した時は、タブレットの「つなぐ先を変える」で、新しい URL を入れる（APK は、そのまま）。

## チャートに渡す値

全部の値と説明は `helm/comu/values.yaml`。要るのは:

```yaml
publicOrigin: https://comu.example.com
oidc:
  issuer: https://auth.example.com/application/o/comu/
  clientId: comu
  adminGroup: comu-admins
livekit:
  url: http://livekit-server.livekit.svc.cluster.local   # api から
  publicUrl: wss://livekit.example.com                    # 端末から
homeAssistant:                                            # カメラを使う時だけ
  url: http://home-assistant.home-assistant.svc.cluster.local:8123
llm:                                                      # 部屋の絵を LLM に作らせる時だけ
  url: http://litellm.litellm.svc.cluster.local:4000      # api から見た LiteLLM
  model: <LiteLLM に登録してある、モデルの名前>
secret:
  values:
    databaseUrl: postgresql://comu:<パスワード>@comu-rw.comu-db.svc.cluster.local:5432/comu
    oidcClientSecret: <Authentik と同じ値>
    livekitApiKey: <LiveKit と同じ鍵の名前>
    livekitApiSecret: <LiveKit と同じ値。32 文字以上>
    homeAssistantToken: <HA の「長期間有効なアクセストークン」。homeAssistant.url を入れる時だけ>
    llmApiKey: <LiteLLM の鍵。llm.url を入れ、LiteLLM に鍵が要る時だけ>
```

ほかの所で要る設定:

- **Authentik**: OIDC クライアント。リダイレクト先は `<publicOrigin>/api/auth/callback`、スコープは `openid profile email`、ID トークンに `groups` を入れる。
- **LiveKit**: 参加・退出を api に知らせる webhook（`http://comu.<namespace>.svc.cluster.local/api/calls/livekit/webhook`）。鍵は、チャートに渡した組と同じ。
- **Home Assistant**（カメラを使う時）: comu とは別に入れる（LiveKit と同じ）。カメラは、HA の画面で足す（ONVIF の連携など）。comu のための利用者を HA に作り、その「長期間有効なアクセストークン」を `homeAssistantToken` に渡す。映像は HA の go2rtc から端末へ直に WebRTC で流れるので、go2rtc の WebRTC の口（8555。TCP と UDP）を、LAN の端末から届くように開ける（LiveKit と同じく hostNetwork など）。
- **LiteLLM**（部屋の絵を LLM に作らせる時）: comu とは別に入れる。モデルを登録し、comu のための鍵を作って `llmApiKey` に渡す。費用の上限は、LiteLLM の側で掛ける（comu は、頼む回数を数えていない）。つなぐのは api だけ（端末からは、届かなくてよい）。
- **NetworkPolicy**: infrastructure の表（`helm_network_policies`）に comu の namespace を足し、LiveKit の namespace を「追加で通す namespace」に入れる（webhook のため）。チャートの `networkPolicy.enabled` は false のまま。

## 手元で確かめる

```sh
docker build -t comu .                                           # 本番のイメージ
helm lint --strict helm/comu -f helm/comu/ci/test-values.yaml    # チャート
helm template comu helm/comu -f helm/comu/ci/test-values.yaml
```

本番用の APK を手元で作る時は、`apps/tablet/scripts/apk.ts` の頭に書いた環境変数を付けて `bun run --filter '@comu/tablet' apk:release`。
