package dev.wkim.mybooksort

import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat

// Replaces the generated MainActivity (scripts/android-build.sh copies it in after `tauri android init`).
// Besides the stock edge-to-edge setup it lets the web layer tell Android whether the app background is
// dark, so the status/navigation bar icons stay readable when the app's colour mode differs from the
// system theme (e.g. app set to Light while the phone is in Dark mode).
class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    webView.addJavascriptInterface(AppearanceBridge(this), "MybooksortAndroid")
  }
}

class AppearanceBridge(private val activity: Activity) {
  @JavascriptInterface
  fun setDarkBackground(dark: Boolean) {
    activity.runOnUiThread {
      val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      controller.isAppearanceLightStatusBars = !dark
      controller.isAppearanceLightNavigationBars = !dark
    }
  }
}
