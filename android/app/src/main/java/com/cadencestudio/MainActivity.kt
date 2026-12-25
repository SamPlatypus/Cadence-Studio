package com.cadencestudio

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Offline launcher Activity hosting the bundled Cadence Studio workspace from
 * app assets via a strict local host interceptor (no INTERNET permission required).
 * Also provides SAF file picking and chunked saving of exports to Downloads/CadenceStudio.
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private val activeExports = ConcurrentHashMap<String, ActiveExport>()

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFileCallback
            pendingFileCallback = null
            if (callback == null) return@registerForActivityResult

            val uris = extractResultUris(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Ensure dark studio system bars and clean Android 15 edge-to-edge inset handling
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(STUDIO_BG_COLOR)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = WebView(this).apply {
            setBackgroundColor(STUDIO_BG_COLOR)
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            overScrollMode = WebView.OVER_SCROLL_NEVER
        }

        configureWebView(webView)
        root.addView(webView)
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        )

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(APP_BASE_URL)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(target: WebView) {
        target.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = false
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        target.addJavascriptInterface(AndroidExportBridge(), "AndroidBridge")

        target.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val uri = request.url
                if (uri.scheme == "https" && uri.host == APP_HOST) {
                    return serveLocalAsset(uri.path ?: "/")
                }
                // Strictly offline: block external HTTP/HTTPS requests immediately
                if (uri.scheme == "http" || uri.scheme == "https") {
                    return WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        403,
                        "Offline Mode",
                        emptyMap(),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }
                return null
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url
                return !(uri.scheme == "https" && uri.host == APP_HOST)
            }
        }

        target.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                pendingFileCallback?.onReceiveValue(null)
                pendingFileCallback = filePathCallback

                return try {
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        val acceptTypes = fileChooserParams.acceptTypes
                            ?.filter { it.isNotBlank() }
                            .orEmpty()
                        type = if (acceptTypes.size == 1 && acceptTypes[0].contains('/')) {
                            acceptTypes[0]
                        } else {
                            "*/*"
                        }
                        if (acceptTypes.size > 1) {
                            val mimeTypes = acceptTypes.filter { it.contains('/') }.toTypedArray()
                            if (mimeTypes.isNotEmpty()) {
                                putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes)
                            }
                        }
                        if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                    }
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Select media"))
                    true
                } catch (_: Exception) {
                    pendingFileCallback = null
                    filePathCallback.onReceiveValue(null)
                    false
                }
            }
        }
    }

    private fun serveLocalAsset(rawPath: String): WebResourceResponse {
        val cleaned = rawPath.removePrefix("/").ifEmpty { "index.html" }
        // Guard against path traversal
        if (cleaned.contains("..")) {
            return notFoundResponse()
        }

        val assetPath = "$ASSET_ROOT/$cleaned"
        return try {
            val stream = assets.open(assetPath)
            WebResourceResponse(mimeTypeFor(cleaned), "UTF-8", stream)
        } catch (_: Exception) {
            // Fall back to SPA entry point for extension-less routes
            if (!cleaned.substringAfterLast('/').contains('.')) {
                try {
                    WebResourceResponse("text/html", "UTF-8", assets.open("$ASSET_ROOT/index.html"))
                } catch (_: Exception) {
                    notFoundResponse()
                }
            } else {
                notFoundResponse()
            }
        }
    }

    private fun notFoundResponse(): WebResourceResponse =
        WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            emptyMap(),
            ByteArrayInputStream(ByteArray(0))
        )

    private fun mimeTypeFor(path: String): String {
        return when (path.substringAfterLast('.', "").lowercase()) {
            "html", "htm" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "json" -> "application/json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "gif" -> "image/gif"
            "ico" -> "image/x-icon"
            "woff" -> "font/woff"
            "woff2" -> "font/woff2"
            "ttf" -> "font/ttf"
            "wasm" -> "application/wasm"
            "mp3" -> "audio/mpeg"
            "wav" -> "audio/wav"
            "mp4" -> "video/mp4"
            "webm" -> "video/webm"
            "txt", "srt", "vtt" -> "text/plain"
            else -> "application/octet-stream"
        }
    }

    private fun extractResultUris(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != RESULT_OK || data == null) return null
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            return Array(clip.itemCount) { index -> clip.getItemAt(index).uri }
        }
        val single = data.data
        return if (single != null) arrayOf(single) else null
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        activeExports.values.forEach { it.abortSilently() }
        activeExports.clear()
        webView.destroy()
        super.onDestroy()
    }

    private inner class ActiveExport(
        val displayName: String,
        val stream: OutputStream,
        val mediaUri: Uri?,
        val locationLabel: String
    ) {
        fun closeAndFinalize(): String {
            stream.flush()
            stream.close()
            if (mediaUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.IS_PENDING, 0)
                }
                contentResolver.update(mediaUri, values, null, null)
            }
            return locationLabel
        }

        fun abortSilently() {
            try {
                stream.close()
            } catch (_: Exception) {
            }
            if (mediaUri != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    contentResolver.delete(mediaUri, null, null)
                } catch (_: Exception) {
                }
            }
        }
    }

    private inner class AndroidExportBridge {
        @JavascriptInterface
        fun hasNativeMedia3Engine(): Boolean = true

        @JavascriptInterface
        fun beginSave(rawFilename: String, rawMimeType: String?): String {
            val safeName = sanitizeFilename(rawFilename)
            val mimeType = rawMimeType?.takeIf { it.isNotBlank() } ?: "application/octet-stream"
            val exportId = UUID.randomUUID().toString()

            val active = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(
                        MediaStore.Downloads.RELATIVE_PATH,
                        "${Environment.DIRECTORY_DOWNLOADS}/CadenceStudio"
                    )
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Could not create MediaStore entry for $safeName")
                val out = contentResolver.openOutputStream(uri)
                    ?: throw IllegalStateException("Could not open MediaStore stream for $safeName")
                ActiveExport(safeName, out, uri, "Downloads/CadenceStudio/$safeName")
            } else {
                val dir = File(
                    getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir,
                    "CadenceStudio"
                )
                dir.mkdirs()
                val target = File(dir, safeName)
                ActiveExport(safeName, FileOutputStream(target), null, target.absolutePath)
            }

            activeExports[exportId] = active
            return exportId
        }

        @JavascriptInterface
        fun appendSaveChunk(exportId: String, base64Chunk: String): Boolean {
            val active = activeExports[exportId] ?: return false
            return try {
                val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
                active.stream.write(bytes)
                true
            } catch (_: Exception) {
                abortSave(exportId)
                false
            }
        }

        @JavascriptInterface
        fun finishSave(exportId: String): String {
            val active = activeExports.remove(exportId) ?: return ""
            return try {
                val savedPath = active.closeAndFinalize()
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        "Saved to $savedPath",
                        Toast.LENGTH_LONG
                    ).show()
                }
                savedPath
            } catch (e: Exception) {
                active.abortSilently()
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        "Save failed: ${e.message ?: "Unknown error"}",
                        Toast.LENGTH_LONG
                    ).show()
                }
                ""
            }
        }

        @JavascriptInterface
        fun abortSave(exportId: String) {
            activeExports.remove(exportId)?.abortSilently()
        }

        private fun sanitizeFilename(name: String): String {
            val trimmed = name.trim().ifEmpty { "cadence-export" }
            return trimmed.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        }
    }

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val APP_BASE_URL = "https://$APP_HOST/"
        private const val ASSET_ROOT = "www"
        private val STUDIO_BG_COLOR = Color.parseColor("#0D0F12")
    }
}
