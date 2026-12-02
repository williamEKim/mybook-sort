package dev.wkim.mybooksort

import android.app.Activity
import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import java.io.File

// Replaces the generated MainActivity (scripts/android-build.sh copies it in after `tauri android init`).
// Besides the stock edge-to-edge setup it lets the web layer tell Android whether the app background is
// dark, so the status/navigation bar icons stay readable when the app's colour mode differs from the
// system theme (e.g. app set to Light while the phone is in Dark mode).
// It also exposes FileBridge: open the Android share sheet for a CSV file, or save one to Downloads,
// because the WebView has no working Web Share API and no download handler.
class MainActivity : TauriActivity() {
  private var page: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // Back button: ask the page first (close a window, leave selection, back to the library, "press again to exit").
    // The page answers "handled" or "exit"; only "exit" (or no answer) finishes the app. This callback is added after
    // the stock one, so it runs first.
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val wv = page
        if (wv == null) {
          this@MainActivity.finish()
          return
        }
        wv.evaluateJavascript("(window.__mybooksortBack ? window.__mybooksortBack() : 'exit')") { answer ->
          if (answer == null || answer.contains("exit")) this@MainActivity.finish()
        }
      }
    })
  }

  override fun onWebViewCreate(webView: WebView) {
    page = webView
    webView.addJavascriptInterface(AppearanceBridge(this), "MybooksortAndroid")
    webView.addJavascriptInterface(FileBridge(this), "MybooksortFiles")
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

  /** Tells the page that the activity owns the back button (see MainActivity), so it must not use history entries. */
  @JavascriptInterface
  fun handlesBack(): Boolean = true
}

class FileBridge(private val activity: Activity) {
  private fun safeName(name: String): String = name.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "mybooksort.csv" }

  /** Writes the CSV to the app cache and opens the system share sheet for it. True if the sheet was opened. */
  /** CSV exports and JSON backups go through the same two functions; the file name tells which. */
  private fun mimeOf(name: String): String = if (name.endsWith(".json", ignoreCase = true)) "application/json" else "text/csv"

  @JavascriptInterface
  fun shareCsv(name: String, text: String, @Suppress("UNUSED_PARAMETER") note: String): Boolean {
    return try {
      val dir = File(activity.cacheDir, "share")
      dir.mkdirs()
      dir.listFiles()?.forEach { it.delete() } // keep only the file being shared
      val file = File(dir, safeName(name))
      file.writeText(text, Charsets.UTF_8)
      val uri = FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", file)
      val send = Intent(Intent.ACTION_SEND).apply {
        type = mimeOf(name)
        putExtra(Intent.EXTRA_STREAM, uri)
        putExtra(Intent.EXTRA_SUBJECT, "mybooksort")
        // No EXTRA_TEXT on purpose: with both a stream and text, apps such as Quick Share send only the text.
        clipData = ClipData.newRawUri("", uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      activity.runOnUiThread { activity.startActivity(Intent.createChooser(send, null)) }
      true
    } catch (e: Exception) {
      false
    }
  }

  /** Saves the CSV into the public Downloads folder (Android 10+). True on success. */
  @JavascriptInterface
  fun saveCsv(name: String, text: String): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
    return try {
      val values = ContentValues().apply {
        put(MediaStore.Downloads.DISPLAY_NAME, safeName(name))
        put(MediaStore.Downloads.MIME_TYPE, mimeOf(name))
        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        put(MediaStore.Downloads.IS_PENDING, 1)
      }
      val resolver = activity.contentResolver
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
      val out = resolver.openOutputStream(uri) ?: return false
      out.use { it.write(text.toByteArray(Charsets.UTF_8)) }
      values.clear()
      values.put(MediaStore.Downloads.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
      true
    } catch (e: Exception) {
      false
    }
  }
}