package com.shieldstream.tv.player

import android.annotation.SuppressLint
import android.graphics.Color as AndroidColor
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

private const val DESKTOP_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

/** Convierte una fuente "yt:" / "web:" en la URL que se carga en el WebView. */
internal fun tdtWebUrl(source: String): String {
    if (source.startsWith("web:")) return source.removePrefix("web:")
    val url = source.removePrefix("yt:")
    Regex("""youtube\.com/channel/(UC[\w-]{22})""").find(url)?.let {
        return "https://www.youtube.com/embed/live_stream?channel=" + it.groupValues[1] + "&autoplay=1&playsinline=1"
    }
    Regex("""(?:youtube\.com/(?:live/|watch\?v=)|youtu\.be/)([\w-]{11})""").find(url)?.let {
        return "https://www.youtube.com/embed/" + it.groupValues[1] + "?autoplay=1&playsinline=1"
    }
    return url
}

internal fun isTdtWebSource(source: String): Boolean = source.startsWith("yt:") || source.startsWith("web:")

/**
 * Canales sin m3u8: YouTube (reproductor embebido oficial) o la web/reproductor oficial del canal.
 * Atrás: primero sale de pantalla completa o vuelve atrás en la web; después cierra el canal.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun TdtWebPlayer(channelName: String, source: String, onBack: () -> Unit) {
    val target = remember(source) { tdtWebUrl(source) }
    val isYoutube = source.startsWith("yt:")
    var webView by remember { mutableStateOf<WebView?>(null) }
    var customView by remember { mutableStateOf<View?>(null) }
    var customCallback by remember { mutableStateOf<WebChromeClient.CustomViewCallback?>(null) }

    fun closeCustomView() {
        customCallback?.onCustomViewHidden()
        customView = null
        customCallback = null
    }

    BackHandler {
        val wv = webView
        when {
            customView != null -> closeCustomView()
            wv != null && wv.canGoBack() -> wv.goBack()
            else -> onBack()
        }
    }

    Box(Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView(
            factory = { ctx ->
                val container = FrameLayout(ctx).apply { setBackgroundColor(AndroidColor.BLACK) }
                val wv = WebView(ctx).apply {
                    setBackgroundColor(AndroidColor.BLACK)
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.mediaPlaybackRequiresUserGesture = false
                    settings.userAgentString = DESKTOP_UA
                    settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                    settings.loadWithOverviewMode = true
                    settings.useWideViewPort = true
                    webViewClient = WebViewClient()
                    webChromeClient = object : WebChromeClient() {
                        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                            customView = view
                            customCallback = callback
                        }

                        override fun onHideCustomView() {
                            customView = null
                            customCallback = null
                        }
                    }
                }
                container.addView(wv, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                webView = wv
                if (isYoutube) {
                    // El embebido de YouTube exige un origen (Referer) desde 2025.
                    val html = "<html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>" +
                        "<body style=\"margin:0;background:#000;overflow:hidden\">" +
                        "<iframe src=\"" + target + "\" style=\"position:fixed;inset:0;width:100%;height:100%;border:0\" " +
                        "allow=\"autoplay; encrypted-media; fullscreen\" allowfullscreen></iframe></body></html>"
                    wv.loadDataWithBaseURL("https://com.mirincon.tv/", html, "text/html", "utf-8", null)
                } else {
                    wv.loadUrl(target)
                }
                container
            },
            modifier = Modifier.fillMaxSize(),
        )

        customView?.let { view ->
            AndroidView(
                factory = { ctx ->
                    FrameLayout(ctx).apply {
                        setBackgroundColor(AndroidColor.BLACK)
                        (view.parent as? ViewGroup)?.removeView(view)
                        addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
                    }
                },
                modifier = Modifier.fillMaxSize(),
            )
        }

        Text(
            text = channelName,
            color = Color.White.copy(alpha = 0.85f),
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(16.dp)
                .background(Color.Black.copy(alpha = 0.55f))
                .padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }

    DisposableEffect(Unit) {
        onDispose {
            webView?.apply {
                loadUrl("about:blank")
                stopLoading()
                destroy()
            }
            webView = null
        }
    }
}
