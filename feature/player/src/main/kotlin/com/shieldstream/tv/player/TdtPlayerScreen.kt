package com.shieldstream.tv.player

import android.view.KeyEvent
import androidx.activity.compose.BackHandler
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import com.shieldstream.tv.domain.TdtSelectionHolder
import com.shieldstream.tv.ui.theme.AppColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

@OptIn(UnstableApi::class)
@Composable
fun TdtPlayerScreen(
    tdtHolder: TdtSelectionHolder,
    onBack: () -> Unit,
) {
    val channel by tdtHolder.selected.collectAsState()
    val current = channel
    if (current == null || current.streamUrls.isEmpty()) {
        LaunchedEffect(Unit) { onBack() }
        return
    }

    var urlIndex by remember(current.id) { mutableIntStateOf(0) }
    var officialRetries by remember(current.id, urlIndex) { mutableIntStateOf(0) }
    val source = current.streamUrls.getOrElse(urlIndex) { current.streamUrls.first() }
    // YouTube: primero se intenta sacar el HLS del directo (Media3); si no, el embebido oficial.
    var youtubeHls by remember(current.id, urlIndex) { mutableStateOf<String?>(null) }
    var youtubeFailed by remember(current.id, urlIndex) { mutableStateOf(false) }
    var referer by remember(current.id, urlIndex) { mutableStateOf<String?>(null) }
    val officialWeb = OfficialLiveResolver.isOfficial(source)
    if (source.startsWith("yt:") || officialWeb) {
        LaunchedEffect(source) {
            if (officialWeb) {
                val r = withContext(Dispatchers.IO) { OfficialLiveResolver.resolve(source) }
                if (r != null) {
                    referer = r.referer
                    youtubeHls = r.url
                } else {
                    youtubeFailed = true
                }
            } else {
                val hls = withContext(Dispatchers.IO) { YoutubeLiveResolver.resolveHls(source.removePrefix("yt:")) }
                if (hls != null) youtubeHls = hls else youtubeFailed = true
            }
        }
        if (youtubeHls == null) {
            if (youtubeFailed) {
                TdtWebPlayer(channelName = current.name, source = source, onBack = onBack)
            } else {
                BackHandler(onBack = onBack)
                Box(Modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = AppColors.Accent)
                }
            }
            return
        }
    } else if (isTdtWebSource(source)) {
        TdtWebPlayer(channelName = current.name, source = source, onBack = onBack)
        return
    }

    val context = LocalContext.current
    var isBuffering by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showOverlay by remember { mutableStateOf(true) }
    val rootFocus = remember { FocusRequester() }

    val httpFactory = remember(context) {
        DefaultHttpDataSource.Factory()
            .setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15_000)
            .setReadTimeoutMs(15_000)
    }
    val player = remember(context) {
        val renderers = DefaultRenderersFactory(context)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER)
        ExoPlayer.Builder(context, renderers)
            .setMediaSourceFactory(DefaultMediaSourceFactory(httpFactory))
            .build()
    }

    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                isBuffering = playbackState == Player.STATE_BUFFERING
                if (playbackState == Player.STATE_READY) {
                    errorMessage = null
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                // CDN de Atresmedia: 492 intermitente; se reintenta la misma fuente unas veces.
                if (officialWeb && officialRetries < 4) {
                    officialRetries += 1
                    player.prepare()
                    player.playWhenReady = true
                    return
                }
                if (urlIndex + 1 < current.streamUrls.size) {
                    urlIndex += 1
                } else {
                    isBuffering = false
                    errorMessage = "No se pudo reproducir ${current.name} (${error.errorCodeName})"
                    showOverlay = true
                }
            }
        }
        player.addListener(listener)
        onDispose {
            player.removeListener(listener)
            player.release()
        }
    }

    LaunchedEffect(current.id, urlIndex) {
        isBuffering = true
        errorMessage = null
        val url = youtubeHls ?: current.streamUrls[urlIndex]
        httpFactory.setDefaultRequestProperties(referer?.let { mapOf("Referer" to it) } ?: emptyMap())
        player.setMediaItem(MediaItem.fromUri(url))
        player.prepare()
        player.playWhenReady = true
    }

    LaunchedEffect(showOverlay, errorMessage) {
        if (showOverlay && errorMessage == null) {
            delay(4500)
            showOverlay = false
        }
    }

    LaunchedEffect(Unit) {
        runCatching { rootFocus.requestFocus() }
    }

    BackHandler(onBack = onBack)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .focusRequester(rootFocus)
            .focusable()
            .onPreviewKeyEvent { ev ->
                if (ev.nativeKeyEvent.action == KeyEvent.ACTION_DOWN) {
                    when (ev.nativeKeyEvent.keyCode) {
                        KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> {
                            showOverlay = !showOverlay
                            true
                        }
                        KeyEvent.KEYCODE_DPAD_RIGHT -> {
                            if (current.streamUrls.size > 1) {
                                urlIndex = (urlIndex + 1) % current.streamUrls.size
                                showOverlay = true
                                true
                            } else false
                        }
                        else -> false
                    }
                } else false
            },
    ) {
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    this.player = player
                    useController = false
                    keepScreenOn = true
                }
            },
            modifier = Modifier.fillMaxSize(),
        )

        if (isBuffering && errorMessage == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = AppColors.Accent)
            }
        }

        if (errorMessage != null) {
            Box(
                Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.72f)),
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = errorMessage.orEmpty(),
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Pulsa Atrás para volver a TDT",
                        color = Color.White.copy(alpha = 0.7f),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = showOverlay,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.BottomStart).fillMaxWidth(),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.85f)),
                        ),
                    )
                    .padding(horizontal = 48.dp, vertical = 28.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .background(AppColors.Accent, RoundedCornerShape(6.dp))
                            .padding(horizontal = 10.dp, vertical = 4.dp),
                    ) {
                        Box(Modifier.size(7.dp).background(Color.White, CircleShape))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "EN DIRECTO",
                            color = Color.White,
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        )
                    }
                    Text(
                        text = current.name,
                        color = Color.White,
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                    )
                    if (current.streamUrls.size > 1) {
                        Text(
                            text = "Fuente ${urlIndex + 1}/${current.streamUrls.size} (→ cambiar)",
                            color = Color.White.copy(alpha = 0.7f),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
        }
    }
}
