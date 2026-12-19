package com.shieldstream.tv

import com.shieldstream.tv.model.Lang
import com.shieldstream.tv.model.AppLanguage
import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import com.shieldstream.tv.data.security.TokenStore
import androidx.work.Configuration
import androidx.hilt.work.HiltWorkerFactory
import com.shieldstream.tv.domain.ApiService
import com.shieldstream.tv.domain.EpisodeTrackingRepository
import com.shieldstream.tv.watchnext.WatchNextManager
import dagger.hilt.android.HiltAndroidApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltAndroidApp
class App : Application(), ImageLoaderFactory, Configuration.Provider {

    // Perezoso: Coil no hace falta hasta la primera imagen y así no retrasa el arranque.
    @Inject
    lateinit var imageLoader: dagger.Lazy<ImageLoader>

    @Inject
    lateinit var tokenStore: TokenStore

    @Inject
    lateinit var workerFactory: HiltWorkerFactory

    @Inject
    lateinit var episodeTracking: EpisodeTrackingRepository

    @Inject
    lateinit var watchNext: WatchNextManager

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder().setWorkerFactory(workerFactory).build()

    override fun onCreate() {
        StartupTrace.mark("App.onCreate")
        Lang.current = AppLanguage.fromName(
            getSharedPreferences(AppLanguage.PREFS, MODE_PRIVATE).getString(AppLanguage.PREF_KEY, null),
        ) ?: AppLanguage.default()
        super.onCreate()
        StartupTrace.mark("App inyectada")
        tokenStore.seedOnce(TokenStore.RD_TOKEN, BuildConfig.RD_TOKEN)
        tokenStore.seedOnce(TokenStore.TMDB_KEY, BuildConfig.TMDB_API_KEY)
        tokenStore.seedOnce(TokenStore.SUBDL_KEY, BuildConfig.SUBDL_API_KEY)
        tokenStore.seedOnce(TokenStore.OPENSUBTITLES_KEY, BuildConfig.OPENSUBTITLES_API_KEY)
        // Solo en Bambi Pruebas: si no hay ningún addon, se deja preconfigurado Torrentio (código abierto) limitado
        // a las webs españolas, para tener una sección solo con fuentes en castellano. Se quita desde Ajustes → Addons.
        if (BuildConfig.DEBUG) {
            tokenStore.seedOnce(TokenStore.keyNameFor(ApiService.AIOSTREAMS), DEBUG_SPANISH_ADDON)
        }
        StartupTrace.mark("App claves")
        watchNext.start()
        StartupTrace.mark("App watchNext")
        dailyCacheCleanup()
        CoroutineScope(SupervisorJob() + Dispatchers.Default).launch {
            episodeTracking.notificationsEnabled.collect { enabled ->
                EpisodeNotificationScheduler.sync(this@App, enabled)
            }
        }
    }

    /** Limpieza automatica cada 24 h (en segundo plano): temporales de cacheDir y cache de posters de Coil. Nunca toca filesDir. */
    private fun dailyCacheCleanup() {
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            runCatching {
                val prefs = getSharedPreferences("mirincon_maintenance", MODE_PRIVATE)
                val now = System.currentTimeMillis()
                val last = prefs.getLong("last_cache_cleanup_ms", 0L)
                if (last == 0L) { prefs.edit().putLong("last_cache_cleanup_ms", now).apply(); return@runCatching }
                if (now - last < 24L * 60L * 60L * 1000L) return@runCatching
                kotlinx.coroutines.delay(20_000)
                listOf("subs", "updates").forEach { java.io.File(cacheDir, it).deleteRecursively() }
                cacheDir.listFiles()?.forEach { f ->
                    if (f.isFile && (f.name.endsWith(".tmp") || f.name.startsWith("tmp") || now - f.lastModified() > 3L * 24L * 60L * 60L * 1000L)) f.delete()
                }
                runCatching { imageLoader.get().diskCache?.clear() }
                prefs.edit().putLong("last_cache_cleanup_ms", now).apply()
                android.util.Log.i("MiRinconCache", "Limpieza diaria de cache hecha")
            }
        }
    }

    override fun newImageLoader(): ImageLoader = imageLoader.get()

    private companion object {
        const val DEBUG_SPANISH_ADDON =
            "https://torrentio.strem.fun/providers=mejortorrent,wolfmax4k,cinecalidad|language=spanish/manifest.json"
    }
}

