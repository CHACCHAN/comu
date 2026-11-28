package io.github.chacchan.comu;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/**
 * アプリの設定（つなぐ先のサーバー）。画面の側からは `window.comuShell` で呼ぶ。
 * 使うのは、APK の中の 1 枚のページ（shell/index.html。つなぐ先を決める・変える）と、
 * サーバーの画面（「アプリの設定」を開くだけ）。
 *
 * つなぐ先は、アプリの設定の領域に置く。無ければ、APK を作った時に決めた先（capacitor.config.json の server.url）、
 * それも無ければ「まだ決めていない」で、APK の中のページから始まる。
 */
public class ShellSettings {

    /** APK の中のページの origin と、その URL（Capacitor が、アプリの中のファイルを出す所）。 */
    static final String LOCAL_ORIGIN = "https://localhost";
    static final String PAGE_URL = LOCAL_ORIGIN + "/index.html";

    private static final String PREFS = "comu-shell";
    private static final String KEY_SERVER = "server";

    private final Activity activity;
    private final WebView webView;
    /** いま開いている先（アプリを起こした時に決まる。変えると、アプリを開き直す）。まだ決めていなければ null。 */
    private final String server;
    /** サーバーの画面から「アプリの設定」を開いた印。APK の中のページが、1 度だけ読む。 */
    private volatile boolean settingsRequested = false;

    ShellSettings(Activity activity, WebView webView, String server) {
        this.activity = activity;
        this.webView = webView;
        this.server = server;
    }

    /** アプリを起こす時に使う、つなぐ先。設定で決めた先 → APK を作った時の先 → null（まだ決めていない）。 */
    static String serverFor(Context context, String builtIn) {
        String saved = prefs(context).getString(KEY_SERVER, null);
        return saved != null ? saved : builtIn;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** いまの、つなぐ先（例: https://comu.example.com）。まだ決めていなければ、空。 */
    @JavascriptInterface
    public String getServer() {
        return server == null ? "" : server;
    }

    /** サーバーの画面から「アプリの設定」を開いたか。読むと、印は消える。 */
    @JavascriptInterface
    public boolean takeSettingsRequest() {
        boolean requested = settingsRequested;
        settingsRequested = false;
        return requested;
    }

    /** APK の中のページを、設定を開いた形で出す（サーバーの画面の「アプリの設定」から呼ぶ）。 */
    @JavascriptInterface
    public void openSettings() {
        activity.runOnUiThread(() -> {
            settingsRequested = true;
            webView.loadUrl(PAGE_URL);
        });
    }

    /**
     * つなぐ先を変えて、アプリを開き直す。聞くのは、APK の中のページからの時だけ
     * （サーバーの画面や、その中のよその部品からは、変えさせない）。https だけ。
     */
    @JavascriptInterface
    public void setServer(String url) {
        String origin = originOf(url);
        if (origin == null) return;
        activity.runOnUiThread(() -> {
            String current = webView.getUrl();
            if (current == null || !current.startsWith(LOCAL_ORIGIN + "/")) return;
            prefs(activity).edit().putString(KEY_SERVER, origin).apply();
            activity.recreate();
        });
    }

    /** `https://名前[:ポート]` だけを取り出す。https でない・名前が無い時は null。 */
    private static String originOf(String url) {
        if (url == null) return null;
        Uri uri = Uri.parse(url.trim());
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getHost().isEmpty()) return null;
        return "https://" + uri.getHost() + (uri.getPort() == -1 ? "" : ":" + uri.getPort());
    }
}
