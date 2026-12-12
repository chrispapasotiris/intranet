package app.intranet.mobile;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
  private float density = 1f;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
      try {
        java.io.PrintWriter pw = new java.io.PrintWriter(new java.io.File(getFilesDir(), "crash.txt"));
        e.printStackTrace(pw);
        pw.close();
      } catch (Exception ignored) {}
      System.exit(1);
    });
    registerPlugin(ImporterPlugin.class);
    registerPlugin(ExporterPlugin.class);
    registerPlugin(ShareInPlugin.class);
    registerPlugin(OcrPlugin.class);
    registerPlugin(LinkBridge.class);
    registerPlugin(SafeListenPlugin.class);
    registerPlugin(KeepAlivePlugin.class);
    registerPlugin(IntranetUpdaterPlugin.class);
    registerPlugin(IntranetSyncServerPlugin.class);
    ShareInPlugin.pending = getIntent();
    captureDeepLink(getIntent());
    super.onCreate(savedInstanceState);
        try { java.io.File bf = new java.io.File(getFilesDir(), "boot_native.txt"); java.nio.file.Files.write(bf.toPath(), String.valueOf(System.currentTimeMillis()).getBytes()); } catch (Exception ignored) {}
    bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
    density = getResources().getDisplayMetrics().density;
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    if (Build.VERSION.SDK_INT >= 28) {
      getWindow().getAttributes().layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    }
    View decor = getWindow().getDecorView();
    WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), decor);
    c.setAppearanceLightStatusBars(false);
    c.setAppearanceLightNavigationBars(false);
    ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
      Insets i = insets.getInsets(
          WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
      applyInsets(i.top, i.bottom, i.left, i.right);
      return insets;
    });
    bridge.getWebView().setWebViewClient(new BridgeWebViewClient(bridge) {
      @Override
      public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
        view.reload();
        return true;
      }
      @Override
      public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);
        ViewCompat.requestApplyInsets(decor);
      }
    });
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    ShareInPlugin.pending = intent;
    captureDeepLink(intent);
  }

  private void captureDeepLink(Intent i) {
    if (i == null || i.getData() == null) return;
    android.net.Uri u = i.getData();
    if ("intranet".equals(u.getScheme()) && "item".equals(u.getHost()))
      LinkBridge.pendingId = u.getLastPathSegment();
  }

  private void applyInsets(int t, int b, int l, int r) {
    WebView wv = bridge.getWebView();
    if (wv == null) return;
    String js = "var s=document.documentElement.style;"
        + "s.setProperty('--sat','" + (t / density) + "px');"
        + "s.setProperty('--sab','" + (b / density) + "px');"
        + "s.setProperty('--sal','" + (l / density) + "px');"
        + "s.setProperty('--sar','" + (r / density) + "px');";
    wv.post(() -> wv.evaluateJavascript(js, null));
  }
}
