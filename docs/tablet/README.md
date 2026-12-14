# タブレットのアプリ（`apps/tablet/`）

> 壁に掛ける Android タブレットのための APK。Capacitor 8 の殻で、中の WebView が、サーバーの画面（`apps/web`）を開く。
> ここにあるのは、WebView の外の事（つなぐ先・全画面・許可・音量・署名）と、APK を作る・入れる道具だけ。

## 役目

受け持つ事:

- **殻**: WebView を 1 枚持ち、サーバーの画面を開く。画面そのものは持たない（アプリの id は `io.github.chacchan.comu`）。
- **つなぐ先のサーバー**を覚える・変える（`ShellSettings.java` と、APK の中の 1 枚のページ `shell/index.html`）。
- **サーバーに届かない時**の画面（同じ `shell/index.html`。戻るのを待って、ひとりでに開き直す）。
- **キオスクとしての振る舞い**: 画面を消さない・上下のバーを隠す・ホームアプリになれる・触らなくても音を鳴らす・カメラとマイクの許可を起動の時に聞く。
- **タブレットにしかない働き**の口: 端末トークンの保存（`@capacitor/preferences`）・ディスプレイの明るさ（`@capacitor-community/screen-brightness`）・通話の音量（自前の `CallAudioPlugin`）。
- **APK を作る・入れる道具**（`scripts/apk.ts`・`scripts/install.ts`）。

受け持たない事:

- 画面（登録・ホーム・通話など）。全部 `apps/web` にあり、サーバーが配る → [web の全体](../web/README.md)。
- いつ暗くするか・どの音量にするか、の判断。決めるのは画面のキオスクの側（`apps/web/src/kiosk/use-dim-when-idle.ts`・`KioskApp.tsx`。[キオスク](../web/kiosk.md)）で、値は端末ごとの設定（`devices` テーブル）→ [devices](../api/modules/devices.md)。
- 画面を本当に消す・着信で点ける・ほかのアプリへ出られなくする（Lock Task）。作っていない（「まだの事」）。

**なぜ殻か**（2026-11-28 に、利用者が決めて変えた）: 初めは、画面を APK の中に入れていた。そうすると、画面を直すたびに、全部のタブレットへ APK を入れ直すことになる。殻にすれば、サーバーに出すだけで、壁のタブレットに届く。APK を作り直すのは、WebView の外の事（`android/`・プラグイン・`shell/`）を変えた時だけ。画面の origin がサーバーと同じになるので、api を別の origin から呼ぶ事も無い。

## 中身

| ファイル | すること |
| --- | --- |
| `package.json` | `@comu/tablet`。`version`（開発の時の、アプリの版の名前。いまは `0.1.0`）と、コマンド `apk`・`apk:release`・`apk:install`・`typecheck`。依存は Capacitor 8（`@capacitor/core`・`@capacitor/android`・`@capacitor/cli` は `8.6.3`、`@capacitor/preferences` は `8.0.1`、`@capacitor-community/screen-brightness` は `8.0.0`。版は固定）と、`@comu/shared`（`scripts/apk.ts` が `TABLET_APP_USER_AGENT` を使う） |
| `capacitor.config.json` | Capacitor の設定。`appId`＝`io.github.chacchan.comu`、`appName`＝`comu`、`webDir`＝`shell`（APK に入れるページの場所）、`server.errorPath`＝`index.html`（サーバーに届かない時に出すページ）。**`server.url` は、ここには書かない**（`scripts/apk.ts` が、Android のプロジェクトへ写した後の設定に書く） |
| `tsconfig.json` | `scripts/` の型の検査（`types: ["bun"]`） |
| `.gitignore` | git に入れない物: `dist/`・`out/`（できた APK）、`android/capacitor.settings.gradle`・`android/app/capacitor.build.gradle`（`cap sync` が毎回作り直す。中の道がマシンごとに変わる）、`android/app/src/debug/`（デバッグ用の APK にだけ入る、開発の入口の証明書）、`.keys/`（デバッグ用の署名の鍵） |
| `shell/index.html` | APK の中に入る、ただ 1 枚のページ。つなぐ先を決める・変える画面と、「サーバーにつながりません」の画面。CSS も JavaScript も、このファイルの中に書く（APK の中から読めるのは、このファイルだけ）。見た目は、サーバーの画面の入口と同じ形・同じ色（下の「`shell/index.html`」） |
| `scripts/apk.ts` | APK を作る（下の「動き」） |
| `scripts/install.ts` | 作った APK を、adb でつないだタブレットへ入れる |
| `android/` | Android のプロジェクト（下の表） |
| `.keys/debug.keystore` | デバッグ用の署名の鍵（git には入らない。無ければ `scripts/apk.ts` が作る） |
| `out/` | できた APK（git には入らない）。デバッグ用は `out/comu-debug.apk`、本番用は `out/comu-<版>.apk` |

### `android/`（Android のプロジェクト）

Capacitor が作る形のままの所と、comu が書いた所がある。**comu が書いたのは、太字の物**。

| ファイル | すること |
| --- | --- |
| **`app/src/main/java/io/github/chacchan/comu/MainActivity.java`** | アプリの入口（`BridgeActivity`）。つなぐ先を決める・画面を消さない・全画面・触らなくても音を鳴らす・スクロールの棒を出さない・許可を聞く・`CallAudioPlugin` を入れる・`window.comuShell` を入れる |
| **`app/src/main/java/io/github/chacchan/comu/ShellSettings.java`** | アプリの設定（つなぐ先のサーバー）。`SharedPreferences`（名前 `comu-shell`・鍵 `server`）に覚え、WebView に `window.comuShell` として口を出す |
| **`app/src/main/java/io/github/chacchan/comu/CallAudioPlugin.java`** | 自前の Capacitor プラグイン `CallAudio`。通話の音量（`AudioManager.STREAM_VOICE_CALL`）を決める |
| **`app/src/main/AndroidManifest.xml`** | 権限・ホームアプリの名乗り・`allowBackup=false`・network security config の指定 |
| **`app/src/main/res/xml/network_security_config.xml`** | 通信の決まり。平文（http）は通さない。信頼する証明書は、端末に入っている物（`system`）だけ |
| **`app/build.gradle`** | アプリの id・版（`-PcomuVersionName`・`-PcomuVersionCode` でもらう）・署名の設定（`debug` と `release`） |
| `app/src/main/res/values/colors.xml`・`styles.xml`・`strings.xml` | アイコンの地と起動の時の画面の色（`comu_blue`）、テーマ（起動の時は `AppTheme.NoActionBarLaunch`＝色の地にアイコンの絵。WebView が出たら `AppTheme.NoActionBar`）、アプリの名前 |
| `app/src/main/res/drawable/ic_launcher_foreground.xml`・`mipmap-anydpi*/ic_launcher*.xml` | アイコン（3 つの点の絵。`apps/web/public/favicon.svg` と同じ絵） |
| `app/src/main/res/layout/activity_main.xml` | WebView が 1 枚あるだけの配置 |
| `variables.gradle` | `minSdkVersion = 24`（Android 7）・`compileSdkVersion = 36`・`targetSdkVersion = 36` と、androidx の版 |
| `build.gradle`・`settings.gradle`・`gradle.properties`・`gradle/wrapper/`・`gradlew`・`gradlew.bat` | Gradle の設定（Android Gradle Plugin 8.13.0・Gradle 8.14.3・`org.gradle.jvmargs=-Xmx1536m`・`android.useAndroidX=true`）。comu が書き足した所は無い |
| `app/proguard-rules.pro` | 中身は、説明の行だけ（`app/build.gradle` が `minifyEnabled false` なので、縮める働きは使っていない） |
| `capacitor.settings.gradle`・`app/capacitor.build.gradle` | `cap sync` が作る（git には入らない）。npm のプラグイン（screen-brightness・preferences）を Gradle につなぐ。Java は 21 |
| `app/src/main/assets/public/`・`assets/capacitor.config.json`・`assets/capacitor.plugins.json` | `cap sync` が写す物（git には入らない）。`shell/` の中身と、設定。`scripts/apk.ts` が、この `capacitor.config.json` に `server.url` と `appendUserAgent` を書き足す |
| `app/src/debug/res/` | デバッグ用の APK にだけ入る物（git には入らない）。`scripts/apk.ts` が毎回作り直す: `raw/comu_dev_ca.crt`（開発の入口の認証局の証明書）と、それも信頼する `xml/network_security_config.xml` |

### AndroidManifest の権限と、その訳

| 書いてある物 | 訳 |
| --- | --- |
| `android.permission.INTERNET` | api と LiveKit につなぐ |
| `android.permission.CAMERA`・`RECORD_AUDIO` | 通話のカメラとマイク。許可は、初めて起動した時に 1 度だけ聞く（`MainActivity.requestMediaPermissions`） |
| `android.permission.MODIFY_AUDIO_SETTINGS` | 通話の音。マニフェストでは、カメラとマイクと同じ組として書いてある（個別の訳は、ファイルに書いていない） |
| `uses-feature`（`camera`・`camera.autofocus`・`microphone`）を `required="false"` | カメラの無い端末にも入れられるようにする（声だけで使える） |
| `allowBackup="false"` | 端末トークン（アプリの設定の領域）を、クラウドのバックアップや別の端末へ写させない |
| `networkSecurityConfig="@xml/network_security_config"` | つなぐ先は HTTPS だけ。信頼する証明書を絞る |
| `MAIN` + `LAUNCHER` の intent-filter | ふつうのアプリとして、一覧から起こせる |
| `MAIN` + `HOME` + `DEFAULT` の intent-filter | ホームアプリにもなれる。タブレットの「設定 → アプリ → 標準のアプリ → ホームアプリ」で comu を選ぶと、ホームボタンで comu に戻り、電源を入れた時もひとりでに起きる。選ばなければ、ふつうのアプリのまま |
| `launchMode="singleTask"` | アプリの画面を 1 つだけにする |
| `configChanges="orientation\|keyboardHidden\|…"` | 向きや大きさが変わっても、Activity を作り直さない |

位置情報・通知・起動の時に動く許可（`RECEIVE_BOOT_COMPLETED`）・`WAKE_LOCK` などは、書いていない（使っていない）。

## 外との約束

### 画面（`apps/web`）が、Android の側に求める物（橋の約束）

画面は、ブラウザでも、古い APK でも動くように書く。下の口が無い時は、黙って何もしない。**口を足す・変える時は、画面の側を「無くても動く」形にしてから、APK を出す**（古い APK が、壁に残るため）。

| 口 | Android の側 | 画面の側（`apps/web/src/`） | 無い時（ブラウザ・古い APK） |
| --- | --- | --- | --- |
| `Capacitor.isNativePlatform()` が true | Capacitor の橋（`native-bridge.js`。WebView に入る） | `tablet-app.ts` の `isTabletApp`。true なら、人のログインを出さず、`/` でも `/ui` でも、キオスク（`/kiosk`）へ送る（`App.tsx` の `Dispatch`・`client/ClientSide.tsx`）。登録していなければ、登録の番号から始まる。`main.tsx` が `<html data-tablet-app>` を付け、`index.css` がスクロールの棒を消す | `false`。ふつうのブラウザとして動く |
| ブラウザの名乗り（User-Agent）の後ろの `ComuTablet/<版> (<作った時>)` | `scripts/apk.ts` が、写した設定の `appendUserAgent` に書き、`MainActivity` が引き継ぐ。印の名前は `packages/shared/src/tablet.ts` の `TABLET_APP_USER_AGENT` | `tablet-app.ts` の `appBuild`（`tabletAppBuildOf` で読む。例: 「0.1.0・11/26 23:59」）。`ui/AppBuild.tsx` が「アプリ 0.1.0・11/26 23:59」と出す（登録の画面の下と、「その他」のダイアログ） | `appBuild` が `null`。何も出さない |
| プラグイン `Preferences` の `get`・`set`・`remove` | `@capacitor/preferences`（アプリの設定の領域。WebView のデータを消されても残る） | `device-token.ts`。端末トークンを、鍵 `comu.deviceToken@<サーバーの origin>` で置く。起動の時に 1 度読み（`loadDeviceToken`。`main.tsx` が、描く前に待つ）、あとは手元の写しを使う | ブラウザでは `localStorage` の鍵 `comu.deviceToken` |
| プラグイン `ScreenBrightness` の `setBrightness({ brightness })` | `@capacitor-community/screen-brightness`。`brightness` は 0〜1。`-1` は「端末の設定の明るさに戻す」 | `kiosk/screen-brightness.ts` の `setDisplayBrightness(percent \| null)`。呼ぶのは `kiosk/use-dim-when-idle.ts` だけ | 何もしない（ブラウザは、明るさを変えられない） |
| プラグイン `CallAudio` の `setVolume({ percent })` → `{ index, max }` | 自前の `CallAudioPlugin.java`。`percent`（0〜100）を、その端末の「通話の音量」の段（いちばん小さい値〜いちばん大きい値）に直して決める。`percent` が無ければ断る | `kiosk/call-volume.ts` の `setCallVolume(percent)`。呼ぶのは `kiosk/KioskApp.tsx` だけ（通話でつながった時に、端末ごとの設定 `callVolume`。無ければ `DEFAULT_CALL_VOLUME`＝80） | ブラウザでは何もしない。プラグインの無い古い APK では、警告を console に出すだけ |
| `window.comuShell.openSettings()` | `ShellSettings.java`（`@JavascriptInterface`）。印（`settingsRequested`）を立てて、APK の中のページ（`https://localhost/index.html`）を開く | `app-settings.ts` の `canOpenAppSettings`・`openAppSettings`。`ui/AppBuild.tsx` の「つなぐ先を変える」 | `canOpenAppSettings` が false。ボタンを出さない |
| `window.comuShell.getServer()`・`takeSettingsRequest()`・`setServer(url)` | `ShellSettings.java`。**`setServer` は、いま開いているページが `https://localhost/` の時にだけ聞く** | 使うのは `shell/index.html` だけ（サーバーの画面は、使わない） | `shell/index.html` をブラウザで開いた時は、「このアプリでは、つなぐ先を変えられません」 |
| `GET /api/health`（`https://localhost` からの CORS） | — | `shell/index.html` が、サーバーが動いているかを確かめる。api は、この道だけ、origin `https://localhost`（`TABLET_APP_ORIGIN`）からの GET を許す（`apps/api/src/app.ts`） | — |

タブレットは Cookie を使わない。api へは、端末トークンをヘッダ（`Authorization: Bearer <端末トークン>`）で送る（`apps/web/src/api.ts`）。

### `scripts/apk.ts` の入力と出力

| 入力（環境変数・引数） | 意味 |
| --- | --- |
| `--release` | 本番用（本番の鍵で署名する）。無ければデバッグ用 |
| `COMU_TABLET_SERVER` | 初めのつなぐ先（`https://…` だけ。origin に直して使う）。デバッグ用は、無ければ `PUBLIC_ORIGIN`（開発の入口）。本番用は、無ければ「決めない」（初めて起こした時に、タブレットで入れる） |
| `COMU_TABLET_VERSION` | 版の名前（例: `1.2.3`）。無ければ `package.json` の `version` |
| `COMU_TABLET_KEYSTORE`・`COMU_TABLET_KEYSTORE_PASSWORD`・`COMU_TABLET_KEY_ALIAS`・`COMU_TABLET_KEY_PASSWORD` | 本番の署名の鍵（`--release` の時は必須。値は出さない）。`android/app/build.gradle` の `signingConfigs.release` が読む |
| `ANDROID_HOME` | Android SDK の場所。無ければ `/opt/android-sdk` |

出力: デバッグ用は `apps/tablet/out/comu-debug.apk`、本番用は `apps/tablet/out/comu-<版>.apk`。

版の番号（versionCode。Android が新旧を比べる数）は、名前から作る: `major × 10000 + minor × 100 + patch`（`1.2.3` → `10203`）。名前は「数.数.数」だけ。2 つ目と 3 つ目は 99 まで（越えると止まる）。

## 動き

### アプリが起きる時（`MainActivity`）

1. APK に入っている設定（`assets/capacitor.config.json`）から、初めの先（`server.url`）と、名乗りに足す字（`appendUserAgent`）を読む。
2. つなぐ先を決める（`ShellSettings.serverFor`）: アプリの設定で覚えた先 → APK を作った時の先 → どちらも無ければ `null`。
3. その先で、Capacitor の設定を作り直す（`server.url`＝決めた先、`errorPath`＝`index.html`、名乗りは引き継ぐ）。
4. `CallAudioPlugin` を入れる（アプリの中に書いたプラグインは、`cap sync` では入らないので、ここで入れる）。
5. 画面を消さない（`FLAG_KEEP_SCREEN_ON`）・触らなくても音を鳴らす（`setMediaPlaybackRequiresUserGesture(false)`）・WebView が自分で描くスクロールの棒を出さない・カメラとマイクの許可を、足りない分だけ聞く。
6. 最初のページを開く前に、`window.comuShell` を WebView に入れる（`load()`）。
7. 窓が前に来るたびに、上と下のバーを隠す（端からなぞると少しの間だけ出て、また隠れる）。

先が `null` の時は、APK の中のページ（つなぐ先を決める画面）から始まる。先がある時は、サーバーの画面（`<先>/`）が開き、画面の側が、キオスク（`/kiosk`）へ送って、登録していなければ登録の番号、していればホームを出す。APK が開くのは `/` のままなので、道を `/kiosk`・`/ui` に分けた時（2026-12-01）も、APK は作り直していない。

### `shell/index.html`（APK の中の 1 枚のページ）

出るのは 3 つの時。どの形で出すかは、`comuShell.getServer()`（いまの先）と `takeSettingsRequest()`（サーバーの画面から来た印。読むと消える）で決める。

| 時 | 出る物 |
| --- | --- |
| つなぐ先を、まだ決めていない（先が空） | 「つなぐ先を決めてください」。URL の欄と「この先につなぐ」。「もどる」は出ない（戻る所が無い） |
| サーバーに届かない（Capacitor が `errorPath` に切り替える） | 「サーバーにつながりません」。5 秒ごとに `GET <先>/api/health` を確かめ（1 回は 4 秒で切る）、返れば「つながりました。画面を開きます。」と出して、サーバーの画面へ移る。「やり直す」で、待たずに確かめる。Wi-Fi が戻った時（`online`）も、待たずに確かめる。「つなぐ先を変える」で、下の画面へ |
| サーバーの画面で「つなぐ先を変える」を押した（`openSettings`） | 「つなぐ先を変える」。いまの先が、欄に入っている。「もどる」で、サーバーの画面へ戻る |

つなぐ先を変える流れ:

1. 入れた字を、origin（`https://名前[:ポート]`）に直す。`https://` を書かなければ、足す。https でなければ「https:// で始まる URL を入れてください」。
2. `GET <入れた先>/api/health` が返るのを確かめる（6 秒で切る）。返らなければ「この先には、つながりませんでした」と出して、覚えない。
3. いまの先と同じなら、そのままサーバーの画面へ戻る。
4. 違えば `comuShell.setServer(origin)`。Android の側が、もう 1 度 https かを確かめ、`SharedPreferences` に覚えて、アプリを開き直す（`activity.recreate()`）。

下に、いまの先（「つなぐ先: …」。無ければ「まだ決めていません」）と、アプリの版（名乗りから読む）が出る。

見た目（2026-12-13 に、サーバーの画面と同じ時に、Liquid Glass の形に寄せて作り直した。ガラス＝WebGL のライブラリは、サーバーに届かない時にも出る 1 枚の HTML には持ち込めないので、CSS だけで寄せる）:

- 並べ方は、サーバーの画面の、初めの設定の面（登録の番号。`apps/web/src/ui/SetupPage.tsx`）と同じ。上に「comu」（`Wordmark` と同じ、右肩の丸い灯り）、まん中の細い柱（40rem）に、大きな見出し・短い 1 行・押す所を、まん中に寄せて並べ、下に、つなぐ先とアプリの版。地は、サーバーの画面と同じ向きの、ゆるいグラデーション。線では区切らない。
- 押す所は、丸薬の形で、縦に並べる: いちばんしてほしい事（「やり直す」「この先につなぐ」）は、黄（`sun`）の塗り（5.5rem）。ほか（「つなぐ先を変える」「もどる」）は、白い面（4rem）。入力も、丸薬の形の白い面で、名前は、その上の左に小さく。
- 色は、`apps/web/src/index.css` の色（クリームの地・ココアの骨組み・はちみつの黄・灯りの橙）と同じ値を、明るい時と暗い時（`prefers-color-scheme`）の両方で書いてある。**`index.css` の色を変えたら、ここも手で直す**（このページは、サーバーの CSS を読めない）。
- 字は、端末の字（`system-ui`）のまま。サーバーに届かない時にも出るので、書体を読み込めない。
- 待っている印（3 つの点）は、動きを減らす設定の端末では、止まる。
- script・要素の id・ラベル・言葉は、前と同じ（`apps/web/e2e/tablet-app.spec.ts` は、そのまま通る）。
- **タブレットに届けるには、APK の作り直し（`bun run apk`）と入れ直しが要る。** このページは APK の中にあり、サーバーに出しても変わらない。

### APK を作る（`bun run apk`＝`scripts/apk.ts`）

1. 初めの先と版を決める（上の表）。本番用は、署名の鍵の 4 つの環境変数とファイルがあるかを、先に確かめる（Gradle の分かりにくい失敗の前に止める）。
2. `android/app/src/debug/` を消す。デバッグ用の時は、開発の入口（Caddy）の認証局の証明書（`.devcontainer/caddy/data/caddy/pki/authorities/local/root.crt`。読めなければ `sudo -n cat` で読む）を `src/debug/res/raw/comu_dev_ca.crt` に置き、それも信頼する network security config を `src/debug/res/xml/` に書く。
3. デバッグ用で、`.keys/debug.keystore` が無ければ、`keytool` で作る。
4. `bunx cap sync android`（`shell/` とプラグインを、Android のプロジェクトへ写す）。
5. 写された `android/app/src/main/assets/capacitor.config.json` に、`server.url`（初めの先。決めない時は書かない）と `appendUserAgent`（`ComuTablet/<版> (<月/日 時:分>)`）を書く。
6. `./gradlew -PcomuVersionName=… -PcomuVersionCode=… assembleDebug`（本番用は `assembleRelease`）。
7. できた APK を `out/` へ写し、場所と大きさを出す。

リポジトリの直下の `bun run apk` は、`bun run --filter '@comu/tablet' apk` と同じ。本番用（`apk:release`）は、直下には無いので `bun run --filter '@comu/tablet' apk:release`（リリースの workflow が呼ぶ → [CI とリリースの仕事](../operations/ci.md)）。

### タブレットへ入れる（`bun run apk:install`＝`scripts/install.ts`）

先に、タブレットを adb（Wi-Fi）でつないでおく。Android 11 から上は、タブレットの「開発者向けオプション → ワイヤレス デバッグ」で:

```sh
adb pair <IP>:<ペア設定のポート>   # 出ている 6 桁の番号を入れる。最初の 1 回だけ
adb connect <IP>:<ポート>
```

スクリプトは、`out/comu-debug.apk` があるかを確かめ（無ければ「先に bun run apk」）、`$ANDROID_HOME/platform-tools/adb install -r` で入れる。`-r` は入れ直しで、登録（端末トークン）は残る。入れるのは、デバッグ用の APK だけ。本番用の APK は、ファイルをタブレットへ渡して、手で入れる。

## 決まりと、その訳

- **つなぐ先は https だけ。** カメラとマイクが、https でしか使えないため。`scripts/apk.ts`・`shell/index.html`・`ShellSettings.originOf` の 3 か所で確かめている。network security config も、平文を通さない。
- **つなぐ先を変えられるのは、APK の中のページからだけ。** `ShellSettings.setServer` は、WebView がいま開いている URL が `https://localhost/` で始まる時にだけ聞く。サーバーの画面や、その中のよその部品からは、設定を「開く」ことしかできない。つなぐ先を書き換えられると、タブレットが、よそのサーバーの画面を開いてしまうため。
- **つなぐ先には、鍵（管理者だけ、など）を付けていない。** 誰でも押せる所にあるが、`/api/health` が返る comu のサーバーの URL を入れないと、変わらない。
- **端末トークンは、つなぐ先ごとに分けて置く**（鍵が `comu.deviceToken@<origin>`）。アプリの保存先は、つなぐ先が変わっても同じ所なので、分けないと、ほかのサーバーへ、この家のトークンを送ってしまう。つなぐ先を戻せば、登録も戻る。分ける前の APK で登録したタブレットは、前の鍵（`comu.deviceToken`）の物を、いまの先の物として 1 度だけ引き継ぐ（`loadDeviceToken`）。
- **端末トークンを WebView の `localStorage` に置かない。** WebView のデータは、端末の掃除などで消されることがあり、消えると登録し直しになる。`allowBackup=false` で、バックアップにも入れない。
- **許可は、起動の時に聞く。** 聞かずにおくと、初めての着信の時に許可の窓が出て、自動応答や放送が止まる。
- **画面を消さない。** Android は、画面が消えると WebView の通信とタイマーを絞るので、消えている間は着信を受けられない。暗くするのは、画面の側（明るさを下げて、真っ黒な画面に時計だけを出す）。
- **`mediaPlaybackRequiresUserGesture=false`。** 無いと、誰かが画面に 1 度触るまで、呼び出し音も相手の声も出ない。
- **通話の音量は、画面からは止められない状態を、後からそろえる。** Android の Chromium（WebView）は、マイクを開くと、エコーを消すために端末を「通話」の状態（`MODE_IN_COMMUNICATION`）にする。声はスピーカーから出るが、音量は「メディアの音量」でなく「通話の音量」になり、低いままのことが多い。止めるとエコーが消えないので、通話でつながった時に、端末ごとの設定の音量にする。通話の音量は、0（消す）にはできない端末が多いので、いちばん小さい値は端末に尋ねる（Android 9 から。それより前は 0）。
- **自前のプラグインは、`MainActivity` で `registerPlugin` する。** npm のプラグインと違い、`cap sync` では入らない。`super.onCreate` の前に呼ぶ。
- **スクロールの棒は、Android の側でも消す。** WebView が自分で描く棒は、画面の CSS では消えない。
- **署名の鍵を変えない。** Android は、同じ鍵で署名した APK だけを、入っている APK に上書きできる。鍵が変わると、入れ直し（＝登録のやり直し）になる。デバッグ用の鍵を `~/.android` でなく `apps/tablet/.keys/` に置くのは、開発コンテナを作り直しても変わらないようにするため。デバッグ用の APK から本番用の APK に替える時も、入れ直しになる。本番の鍵は、リポジトリに置かない（作り方と置き場所は [リリース](../release.md)）。
- **開発の入口の証明書を信頼するのは、デバッグ用の APK だけ。** WebView は、自己署名の証明書を通さない。デバッグ用には、つなぐ先を後から開発の入口に変えられるように、いつも入れておく。本番用には入れない（`src/debug/` は、本番用では作らない）。本番用の APK は、端末に初めから入っている認証局が出した証明書のサーバーにしかつながらない。
- **本番用の APK は、開発の入口には戻らない。** `--release` の時は、`COMU_TABLET_SERVER` が無くても `PUBLIC_ORIGIN` を使わない。うっかり、開発の入口につなぐ APK を配らないため。
- **アプリの id（`io.github.chacchan.comu`）を変えると、別のアプリになる**（入れ直しと、登録のやり直し）。タブレットに配る前に決める（[開発計画](../plan.md#9-決まったこと決めてほしいこと) の「決めてほしいこと」の 0）。
- **`targetSdkVersion` を 37 に上げる時**は、LAN につなぐ許可（`ACCESS_LOCAL_NETWORK`）を聞く所が要る（[開発計画](../plan.md#4-タブレットのアプリcapacitor) の「Android の版」）。
- **`compileSdkVersion` を変えたら、`.devcontainer/install-android.sh` の `ANDROID_PLATFORM`・`ANDROID_BUILD_TOOLS` も合わせる。**

## 試験

- `apps/tablet` には、試験のファイルは無い。`bun run typecheck` が `scripts/` の型を確かめる。
- **アプリの中の画面**は、e2e の `apps/web/e2e/tablet-app.spec.ts` が確かめる。道具は `apps/web/e2e/tablet-app.ts`: Chromium の中に、Capacitor の本物の橋（`native-bridge.js`）と、アプリの名乗りを入れ、橋の向こう（`Preferences`・`ScreenBrightness`・`CallAudio`・`window.comuShell`）を、試験の側の入れ物（`FakeTablet`）で代える。`shell/index.html` は、実機と同じ URL（`https://localhost/index.html`）で開く。確かめている事: 登録の番号から始まる・端末トークンがアプリの保存先に入る・起動し直しても登録が残る・通話の音量・暗くする／戻る・届かない間の「つながりません」と戻った時・つなぐ先を決める／変える・新しい画面での読み込み直し → [画面を通した試験](../web/e2e.md)。
- **名乗りの読み方**（`tabletAppBuildOf`）は `apps/web/src/web-build.test.ts`。
- **リリースの `apk` の仕事**が、本番用の APK が作れることを確かめる（[CI とリリースの仕事](../operations/ci.md)）。ふだんの CI は、APK を作らない。

### 実機でしか確かめられない事

Android の実機も仮想の端末も、開発コンテナの中には無い。下は、タブレットに入れて確かめる。

- カメラとマイクの許可の窓（起動の時に 1 度だけ出るか）。
- 全画面（バーが隠れ、なぞると出て、また隠れるか）・画面が消えないか。
- ホームアプリにした時（ホームボタンで戻る・電源を入れると起きる）。
- 証明書（デバッグ用の APK が、開発の入口につながるか。本番用が、本番のサーバーにつながるか）。
- ディスプレイの明るさが、本当に下がるか・戻るか。
- 通話の音量が、本当に変わるか（`adb logcat` に、タグ `comu` で「通話の音量 → …」が出る。画面の側も `comu: 通話の音量 → …`・`comu: ディスプレイの明るさ → …` を console に出す）。
- 触らなくても、呼び出し音が鳴るか。
- つなぐ先を変えた時に、アプリが開き直って、新しい先を開くか（`activity.recreate()`）。
- APK の上書き（`adb install -r` で、登録が残るか）。

[開発計画](../plan.md#4-タブレットのアプリcapacitor) の記録: 実機で動くことは、2026-11-26 に利用者が確かめた。殻の形とつなぐ先の設定（2026-11-28）・暗くする・ホームアプリは、実機では、まだ確かめていない。

## つながり

- [開発計画](../plan.md#4-タブレットのアプリcapacitor) の 4 章 — なぜ Capacitor か・できている所・やりたい事の表
- [リリース](../release.md) — 本番の署名の鍵の作り方・GitHub に入れる設定・APK を入れ直すのはどんな時か
- [CI とリリースの仕事](../operations/ci.md) — リリースの `apk` の仕事
- [開発環境](../operations/devcontainer.md) — JDK・Android SDK（`install-android.sh`）・開発の入口と、その証明書
- [環境変数](../operations/env.md) — `COMU_TABLET_*`・`ANDROID_HOME`
- [shared](../packages/shared.md) — `tablet.ts`（`TABLET_APP_ORIGIN`・`TABLET_APP_USER_AGENT`・`tabletAppBuildOf`）・端末の設定（`devices.ts`）
- [web の全体](../web/README.md) — `tablet-app.ts`・`device-token.ts`・`app-settings.ts`・`web-build.ts`
- [キオスク](../web/kiosk.md) — タブレットのホーム（`kiosk/KioskApp.tsx`）・暗い画面（`kiosk/use-dim-when-idle.ts`・`kiosk/screen-brightness.ts`）・通話の音量（`kiosk/call-volume.ts`）
- [キオスク](../web/kiosk.md) — アプリが開く側（道は `/kiosk`）。登録の画面も、ここ
- [キオスク](../web/kiosk.md) — 「その他」（`kiosk/MoreDialog.tsx`。アプリの版と「つなぐ先を変える」）・登録の番号（アプリの版と「つなぐ先を変える」は、下の帯にも）
- [devices](../api/modules/devices.md) — 登録（ペアリング）・端末トークン・端末ごとの設定
- [api の全体](../api/README.md) — `GET /api/health` の CORS

## まだの事

- **画面が消えた状態から、着信で点ける**・**画面を本当に消す**・**ほかのアプリへ出られなくする（Lock Task）**は、作っていない。自前の小さいプラグインと、端末を device owner にする事（adb で 1 回）が要る（[開発計画](../plan.md#4-タブレットのアプリcapacitor) の表）。
- **古すぎる APK を見分ける所まで、作った**（2026-12-02）: 画面が要るアプリの版を `@comu/shared` の `TABLET_APP_MIN_VERSION`（いまは `0.1.0`）に置き、api は、端末ごとに、アプリが名乗った版を覚える（`devices` の `appVersion`）。画面にも出す（2026-12-02）: キオスクの「その他」に「アプリが古くなっています。新しいアプリを入れてください」、管理の端末の行に「アプリが古い」、「端末の変更」に版と要る版（[キオスク](../web/kiosk.md)・[クライアント](../web/client.md)）。**画面が、新しいプラグインを使い始めた時は、`TABLET_APP_MIN_VERSION` を、そのプラグインの入った APK の版に上げる。**
- **APK の中のページ（`shell/index.html`）の、新しい見た目は、まだ APK に入っていない**（2026-12-02 に直した。入れたタブレットは、前の空色と青のまま）。`bun run apk` で作り直し、入れ直す。
- **起動の時の画面とアイコンの地の色が、いまの画面と合っていない。** `res/values/colors.xml` の `comu_blue`（`#2F7BE6`）は、「`apps/web/src/index.css` の青と同じ」と書いてあるが、画面は 2026-11-30 に「のれん＋まど」（クリームとココア）に変わった。直すなら、アイコンの絵とあわせて決め、APK の作り直しと入れ直しが要る。
- `android/build.gradle` の `com.google.gms:google-services` と、`app/build.gradle` の末尾の `google-services.json` を探す所は、comu では使っていない。`google-services.json` は無く、通知（Push）は無い（無い時は、その plugin を当てないだけ）。
- アプリの id は、まだ「決めてほしいこと」に残っている（[開発計画](../plan.md#9-決まったこと決めてほしいこと)）。
- 地震の知らせ（緊急地震速報・地震情報）は、タブレットが、P2P地震情報へ直につないで受ける（2026-12-02 に作った。Home Assistant は通さない）。つなぐのは、アプリの中の画面（WebView。`apps/web/src/alerts/useQuakeFeed.ts`）で、アプリの側（`android/`・プラグイン）には、地震のための物は無い。そのため、画面が閉じている・アプリが止まっている間は、受けない。
  - P2P地震情報は、同じ IP からは 2 本までしかつなげない（開発計画の記録）。3 台目からのタブレットは断られ、ほかのタブレットが受けて api に渡した物を、合図（`alert`）で受ける。
- 画面を、キオスク（壁のタブレット）と、クライアント（スマホ・パソコン）に分けている（2026-12-01 に決まった。[開発計画](../plan.md#9-決まったこと決めてほしいこと)）。タブレットだけの働きは `apps/web/src/kiosk/` にまとまり、キオスクは、壁のタブレットの大きさだけに合わせた（2026-12-02）。同じ日に、キオスクの見た目を、クライアントと同じ形にし（部品は共通。違うのは並べ方と項目の数と大きさ）、2026-12-13 に、両方の側を、Liquid Glass の形（iOS・iPadOS に寄せた形。[部品](../web/ui.md) の「見た目」）へ移した。アプリとイメージは、1 つのまま。
- **ガラスを描く速さ（WebGL2）を、壁のタブレットの WebView で、まだ確かめていない**（描けない端末では、ライブラリが、CSS だけの形にする。[部品](../web/ui.md) の「まだの事」）。2026-12-14 に、利用者が、実機で「負荷が高くて動作が重たい」と言い、「その他」に「ガラスの見た目」（あり・なし）を足した。「なし」で、どれだけ軽くなるかは、実機で、まだ確かめていない。
