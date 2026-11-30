package io.github.chacchan.comu;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;
import java.util.ArrayList;
import java.util.List;

/**
 * 壁に掛けたタブレットのための入れ物（殻）。画面そのもの（apps/web）は、Capacitor の WebView が、サーバーから開く。
 * ここでするのは、WebView の外の事だけ: つなぐ先を決める・画面を消さない・全画面・触らなくても音を鳴らす・
 * スクロールの棒を出さない・カメラとマイクの許可・通話の音量（CallAudioPlugin）。
 */
public class MainActivity extends BridgeActivity {

    private static final int REQUEST_MEDIA = 1;

    /** いま開く先（アプリの設定で決めた先か、APK を作った時の先）。まだ決めていなければ null。 */
    private String server;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // つなぐ先は、アプリの設定で変えられる（ShellSettings）。APK に入っている設定（capacitor.config.json）は、
        // 初めの先と、名乗りに足す版（appendUserAgent）にだけ使い、開く先は、ここで決め直す。
        // 先が無ければ（null）、APK の中のページ（つなぐ先を決める画面）から始まる
        CapConfig builtIn = CapConfig.loadDefault(this);
        server = ShellSettings.serverFor(this, builtIn.getServerUrl());
        config = new CapConfig.Builder(this)
            .setServerUrl(server)
            // サーバーに届かない時に出すページ（APK の中）
            .setErrorPath("index.html")
            .setAppendedUserAgentString(builtIn.getAppendedUserAgentString())
            .create();

        // このアプリの中に書いたプラグイン（npm のプラグインと違い、cap sync では入らないので、ここで入れる）
        registerPlugin(CallAudioPlugin.class);

        super.onCreate(savedInstanceState);

        // 開いている間は、画面を消さない（消えると WebView の通信が絞られ、着信を受けられない）
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // 誰も画面に触っていなくても、呼び出し音と相手の声を鳴らす
        getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);

        // スクロールの棒は出さない（指で送る。WebView が自分で描く棒は、画面の側の CSS では消えない）
        getBridge().getWebView().setVerticalScrollBarEnabled(false);
        getBridge().getWebView().setHorizontalScrollBarEnabled(false);

        requestMediaPermissions();
    }

    @Override
    protected void load() {
        // 画面の側から、アプリの設定を呼べるようにする（window.comuShell）。最初のページを開く前に入れる
        WebView webView = findViewById(com.getcapacitor.android.R.id.webview);
        webView.addJavascriptInterface(new ShellSettings(this, webView, server), "comuShell");
        super.load();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** 上と下のバーを隠す。端からなぞると少しの間だけ出て、また隠れる。 */
    private void hideSystemBars() {
        WindowInsetsControllerCompat bars =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    /**
     * カメラとマイクの許可を、起動の時に聞いておく。
     * 聞かずにおくと、初めての着信の時に許可の窓が出て、自動応答や放送が止まる。
     */
    private void requestMediaPermissions() {
        List<String> missing = new ArrayList<>();
        for (String permission : new String[] { Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO }) {
            if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
                missing.add(permission);
            }
        }
        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toArray(new String[0]), REQUEST_MEDIA);
        }
    }
}
