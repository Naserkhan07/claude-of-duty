package game.claudeofduty;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/** Shows the game, read from inside the app. It needs no internet permission. */
public class MainActivity extends Activity {
  private static final String HOST = "claudeofduty.game";
  private WebView web;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (android.os.Build.VERSION.SDK_INT >= 28) {
      getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    }
    web = new WebView(this);
    web.setBackgroundColor(0xff07090c);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true); // progress and loadouts
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        String path = u.getPath();
        if (HOST.equals(u.getHost()) && path != null) {
          try {
            String f = path.length() <= 1 ? "index.html" : path.substring(1);
            return new WebResourceResponse(mime(f), null, getAssets().open("game/" + f));
          } catch (IOException e) { /* not in the app */ }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
      }

      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        return !HOST.equals(r.getUrl().getHost());
      }
    });
    setContentView(web);
    web.loadUrl("https://" + HOST + "/?touch=1");
  }

  private static String mime(String f) {
    if (f.endsWith(".html")) return "text/html";
    if (f.endsWith(".js")) return "text/javascript";
    if (f.endsWith(".css")) return "text/css";
    if (f.endsWith(".json")) return "application/json";
    if (f.endsWith(".wasm")) return "application/wasm";
    if (f.endsWith(".webp")) return "image/webp";
    return "application/octet-stream";
  }

  @Override
  public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    if (focus) {
      web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
  }

  @Override
  protected void onPause() {
    super.onPause();
    web.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    web.onResume();
  }

  /** Back opens the pause menu, like Escape does on a computer. */
  @Override
  public void onBackPressed() {
    web.evaluateJavascript("for (const t of ['keydown','keyup']) dispatchEvent(new KeyboardEvent(t,{code:'Escape'}))", null);
  }
}
