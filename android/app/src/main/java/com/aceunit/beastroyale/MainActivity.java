package com.aceunit.beastroyale;
import android.os.Bundle;
import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
    private void immersive() {
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#111827"));
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
    @Override public void onCreate(Bundle state) { super.onCreate(state); getBridge().getWebView().getSettings().setSupportZoom(false); getBridge().getWebView().getSettings().setBuiltInZoomControls(false); getBridge().getWebView().getSettings().setDisplayZoomControls(false); immersive(); }
    @Override public void onWindowFocusChanged(boolean focused) { super.onWindowFocusChanged(focused); if (focused) immersive(); }
}
