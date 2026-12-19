package com.shieldstream.tv.intro

import android.net.Uri
import android.view.TextureView
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.shieldstream.tv.R
import com.shieldstream.tv.ui.component.ProfileAvatar
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val IntroRed = Color(0xFFE50914)
private val Emphasized = CubicBezierEasing(0.2f, 0f, 0f, 1f)
private val Accelerate = CubicBezierEasing(0.4f, 0f, 1f, 1f)

private const val FADE_IN_MS = 250
private const val FADE_OUT_MS = 850
private const val FADE_OUT_LEAD_MS = 900L

@Composable
fun IntroScreen(
    onStartPreload: () -> Unit,
    awaitReady: suspend (timeoutMs: Long) -> Boolean,
    onFinished: () -> Unit,
    quick: Boolean = false,
    onReveal: (Float) -> Unit = {},
    fadeFromBlack: Boolean = true,
    holdStart: Boolean = false,
    onAnimationStart: () -> Unit = {},
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val currentOnReveal by rememberUpdatedState(onReveal)
    val currentOnFinished by rememberUpdatedState(onFinished)
    val currentOnAnimationStart by rememberUpdatedState(onAnimationStart)

    val fadeInAlpha = remember { Animatable(0f) }
    val overlayAlpha = remember { Animatable(1f) }
    var firstFrameRendered by remember { mutableStateOf(false) }
    var exitStarted by remember { mutableStateOf(false) }
    var finished by remember { mutableStateOf(false) }

    val player = remember(context) {
        ExoPlayer.Builder(context).build().apply {
            repeatMode = Player.REPEAT_MODE_OFF
            val uri = Uri.parse("android.resource://" + context.packageName + "/" + R.raw.mirincon_intro_3d)
            setMediaItem(MediaItem.fromUri(uri))
            prepare()
        }
    }

    fun finishOnce() {
        if (finished) return
        finished = true
        currentOnReveal(1f)
        currentOnFinished()
    }

    fun startSmoothExit(durationMs: Int = FADE_OUT_MS) {
        if (exitStarted) return
        exitStarted = true
        currentOnAnimationStart()
        scope.launch {
            overlayAlpha.animateTo(
                targetValue = 0f,
                animationSpec = tween(durationMillis = durationMs, easing = FastOutSlowInEasing),
            ) {
                val revealProgress = (1f - value).coerceIn(0f, 1f)
                currentOnReveal(revealProgress)
                runCatching { player.volume = value.coerceIn(0f, 1f) }
            }
            finishOnce()
        }
    }

    // Inicia la precarga del Inicio inmediatamente mientras se reproduce la intro 3D.
    LaunchedEffect(Unit) {
        onStartPreload()
    }

    // Si quick=true (deep link "Seguir viendo"), acorta la salida suavemente.
    LaunchedEffect(quick) {
        if (quick) {
            delay(1_200)
            startSmoothExit(500)
        }
    }

    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onRenderedFirstFrame() {
                firstFrameRendered = true
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) {
                    startSmoothExit(FADE_OUT_MS)
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                android.util.Log.w("MiRinconIntro", "Intro video error, skipping: " + error.errorCodeName, error)
                finishOnce()
            }
        }
        player.addListener(listener)
        IntroKeyGate.onKey = { startSmoothExit(550) }
        onDispose {
            IntroKeyGate.onKey = null
            player.removeListener(listener)
            player.release()
        }
    }

    // Arranca reproducción en cuanto el host debajo está montado.
    LaunchedEffect(holdStart) {
        if (!holdStart) {
            player.playWhenReady = true
            currentOnAnimationStart()
        }
    }

    // Fundido suave de entrada desde negro (~250 ms) al llegar el primer fotograma.
    LaunchedEffect(firstFrameRendered) {
        if (firstFrameRendered) {
            fadeInAlpha.animateTo(1f, tween(FADE_IN_MS, easing = FastOutSlowInEasing))
        }
    }

    // Vigila el progreso del vídeo para iniciar el crossfade durante los últimos ~900 ms
    // (con respaldo de seguridad por si la duración no se informa).
    LaunchedEffect(player) {
        val startedAt = System.currentTimeMillis()
        while (!exitStarted && !finished) {
            val dur = player.duration
            val pos = player.currentPosition
            if (dur != C.TIME_UNSET && dur > FADE_OUT_LEAD_MS && pos >= dur - FADE_OUT_LEAD_MS) {
                startSmoothExit(FADE_OUT_MS)
                break
            }
            if (System.currentTimeMillis() - startedAt > 8_500L) {
                startSmoothExit(FADE_OUT_MS)
                break
            }
            delay(30)
        }
    }

    BackHandler(enabled = !finished) {
        startSmoothExit(550)
    }

    // TextureView (NO SurfaceView) para que graphicsLayer { alpha } haga crossfade real en Fire TV (API 25).
    Box(
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer { alpha = overlayAlpha.value },
    ) {
        AndroidView(
            factory = { ctx ->
                TextureView(ctx).also { tv ->
                    player.setVideoTextureView(tv)
                }
            },
            modifier = Modifier.fillMaxSize(),
        )
        // Primer fotograma estatico encima hasta que ExoPlayer pinta el suyo: cero negro.
        if (!firstFrameRendered) {
            Image(
                painter = painterResource(R.drawable.intro_first_frame),
                contentDescription = null,
                contentScale = ContentScale.FillBounds,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

/**
 * Transición suave de revelado del contenido bajo la intro 3D (zoom sutil 0.96 -> 1.0 sin corte ni salto).
 */
object IntroReveal {
    fun scale(p: Float): Float {
        val t = p.coerceIn(0f, 1f)
        val eased = t * t * (3f - 2f * t)
        return 0.96f + 0.04f * eased
    }

    fun advance(p: Float): Float = p.coerceIn(0f, 1f)

    fun pitch(p: Float): Float = scale(p)

    fun appOffset(p: Float): Float = 0f
}

/**
 * Tras elegir perfil, si el Inicio aún no está listo: el avatar en el centro con un anillo rojo girando, y al terminar
 * se funde con el Inicio. Si ya estaba listo, esta pantalla ni se ve.
 */
@Composable
fun ProfileLoadingScreen(
    initial: String,
    avatar: Int,
    image: String? = null,
    awaitReady: suspend (timeoutMs: Long) -> Boolean,
    onReady: () -> Unit,
) {
    val appear = remember { Animatable(0f) }
    val leave = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        launch { appear.animateTo(1f, tween(420, easing = Emphasized)) }
        val started = System.currentTimeMillis()
        awaitReady(10_000)
        val shown = System.currentTimeMillis() - started
        if (shown < 600) delay(600 - shown)
        leave.animateTo(1f, tween(320, easing = Accelerate))
        onReady()
    }
    val spin = rememberInfiniteTransition(label = "spin")
    val angle by spin.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(950, easing = LinearEasing)),
        label = "angle",
    )
    val sweep by spin.animateFloat(
        initialValue = 40f,
        targetValue = 40f,
        animationSpec = infiniteRepeatable(
            keyframes {
                durationMillis = 1_400
                40f at 0
                250f at 700 using FastOutSlowInEasing
                40f at 1_400 using FastOutSlowInEasing
            },
        ),
        label = "sweep",
    )
    BackHandler { /* se espera a que cargue */ }
    Box(Modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.graphicsLayer {
                val a = appear.value
                val l = leave.value
                alpha = a * (1f - l)
                val sc = (0.86f + 0.14f * a) * (1f + 0.12f * l)
                scaleX = sc
                scaleY = sc
            },
        ) {
            Canvas(Modifier.size(232.dp)) {
                val stroke = 4.dp.toPx()
                drawCircle(Color.White.copy(alpha = 0.08f), style = Stroke(stroke))
                drawArc(
                    color = IntroRed,
                    startAngle = angle - 90f,
                    sweepAngle = sweep,
                    useCenter = false,
                    style = Stroke(stroke, cap = StrokeCap.Round),
                )
            }
            ProfileAvatar(initial = initial, avatar = avatar, size = 140.dp, shape = RoundedCornerShape(12.dp), image = image)
        }
    }
}

