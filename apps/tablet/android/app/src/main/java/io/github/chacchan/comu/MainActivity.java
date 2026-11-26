package io.github.chacchan.comu;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

/**
 * 壁に掛けたタブレットのための入れ物。画面そのもの（apps/web）は Capacitor の WebView が出す。
 * ここでするのは、WebView の外の事だけ: 画面を消さない・全画面・触らなくても音を鳴らす・スクロールの棒を出さない・
 * カメラとマイクの許可。
 */
public class MainActivity extends BridgeActivity {

    private static final int REQUEST_MEDIA = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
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
