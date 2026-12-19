package com.shieldstream.tv.home

import android.content.Context
import com.shieldstream.tv.model.TdtChannel
import com.shieldstream.tv.model.TdtRow
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class TdtRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    @Volatile private var memoryRows: List<TdtRow>? = null
    @Volatile private var memoryAt: Long = 0L
    private val refreshScope = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + Dispatchers.IO)
    @Volatile private var refreshing = false

    /**
     * Nunca se queda colgado: memoria -> copia en filesDir -> copia incluida en la app (res/raw).
     * La descarga de tdtchannels.com (Cloudflare, a veces bloqueado por operadoras en partidos) va en segundo plano.
     */
    suspend fun loadRows(forceRefresh: Boolean = false): List<TdtRow> = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val cached = memoryRows
        if (!forceRefresh && cached != null && now - memoryAt < CACHE_MS) return@withContext cached
        val cacheFile = File(context.filesDir, CACHE_FILE)
        if (forceRefresh) {
            fetchRemote()?.let { body -> runCatching { cacheFile.writeText(body) } }
        }
        val raw = (if (cacheFile.exists()) runCatching { cacheFile.readText() }.getOrNull() else null)
            ?.takeIf { it.isNotBlank() }
            ?: context.resources.openRawResource(com.shieldstream.tv.home.R.raw.tdt_tv).bufferedReader().use { it.readText() }
        val rows = runCatching { parseRows(raw) }.getOrElse {
            parseRows(context.resources.openRawResource(com.shieldstream.tv.home.R.raw.tdt_tv).bufferedReader().use { r -> r.readText() })
        }
        memoryRows = rows
        memoryAt = now
        if (!forceRefresh && (!cacheFile.exists() || now - cacheFile.lastModified() > CACHE_MS)) refreshInBackground(cacheFile)
        rows
    }

    private fun refreshInBackground(cacheFile: File) {
        if (refreshing) return
        refreshing = true
        refreshScope.launch {
            try {
                fetchRemote()?.let { body ->
                    cacheFile.writeText(body)
                    memoryRows = parseRows(body)
                    memoryAt = System.currentTimeMillis()
                }
            } catch (_: Exception) {
            } finally {
                refreshing = false
            }
        }
    }

    private fun fetchRemote(): String? {
        for (url in TDT_JSON_URLS) {
            try {
                val req = Request.Builder().url(url).header("User-Agent", "MiRincon-TV/1.0.9").build()
                client.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (resp.isSuccessful && body.contains("\"countries\"")) return body
                }
            } catch (e: Exception) {
                android.util.Log.w("TdtRepository", "TDT " + url + " fallo: " + e.message)
            }
        }
        return null
    }

    private fun parseRows(raw: String): List<TdtRow> {
        val root = JSONObject(raw)
        val countries = root.optJSONArray("countries") ?: return emptyList()
        var spain: JSONObject? = null
        for (i in 0 until countries.length()) {
            val c = countries.optJSONObject(i) ?: continue
            val name = c.optString("name")
            if (name.equals("Spain", ignoreCase = true) || name.equals("España", ignoreCase = true)) {
                spain = c
                break
            }
        }
        val ambits = spain?.optJSONArray("ambits") ?: return emptyList()

        val byAmbit = LinkedHashMap<String, List<TdtChannel>>()
        for (i in 0 until ambits.length()) {
            val ambit = ambits.optJSONObject(i) ?: continue
            val ambitName = ambit.optString("name").trim()
            val arr = ambit.optJSONArray("channels") ?: continue
            val channels = ArrayList<TdtChannel>()
            for (j in 0 until arr.length()) {
                val ch = arr.optJSONObject(j) ?: continue
                val name = ch.optString("name").trim()
                if (name.isBlank()) continue
                val logo = ch.optString("logo").takeIf { it.startsWith("http") }
                val options = ch.optJSONArray("options") ?: continue
                val urls = ArrayList<String>()
                for (k in 0 until options.length()) {
                    val opt = options.optJSONObject(k) ?: continue
                    val fmt = opt.optString("format").lowercase()
                    val url = opt.optString("url").trim()
                    if (url.startsWith("http") && (fmt == "m3u8" || url.contains(".m3u8", ignoreCase = true))) {
                        urls.add(url)
                    }
                }
                if (urls.isNotEmpty()) {
                    channels.add(
                        TdtChannel(
                            id = "$ambitName::$name",
                            name = name,
                            logoUrl = logo,
                            category = ambitName,
                            streamUrls = urls.distinct(),
                        ),
                    )
                }
            }
            if (channels.isNotEmpty()) byAmbit[ambitName] = channels
        }

        val allChannels = byAmbit.values.flatten()
        val mainChannels = ArrayList<TdtChannel>()
        val usedIds = HashSet<String>()

        for (priorityName in MAIN_PRIORITY) {
            val match = allChannels.firstOrNull {
                it.name.equals(priorityName, ignoreCase = true) && it.id !in usedIds
            }
            if (match != null) {
                mainChannels.add(match)
                usedIds.add(match.id)
            }
        }
        byAmbit["Generalistas"].orEmpty().forEach { ch ->
            if (usedIds.add(ch.id)) mainChannels.add(ch)
        }

        val rows = ArrayList<TdtRow>()
        if (mainChannels.isNotEmpty()) {
            rows.add(TdtRow("tdt_main", "En directo — Principales", mainChannels))
        }

        val extraAmbits = listOf(
            "R. de Murcia" to "En directo — Región de Murcia",
            "Informativos" to "En directo — Informativos",
            "Deportivos" to "En directo — Deportes",
            "Infantiles" to "En directo — Infantiles",
        )
        for ((ambitKey, rowTitle) in extraAmbits) {
            val list = byAmbit[ambitKey].orEmpty().filter { it.id !in usedIds }
            if (list.isNotEmpty()) {
                rows.add(TdtRow("tdt_$ambitKey", rowTitle, list))
            }
        }

        return rows
    }

    companion object {
        private val TDT_JSON_URLS = listOf("https://www.tdtchannels.com/lists/tv.json", "https://tdtchannels.com/lists/tv.json")
        private const val CACHE_FILE = "tdtchannels_tv.json"
        private const val CACHE_MS = 24L * 60L * 60L * 1000L

        private val MAIN_PRIORITY = listOf(
            "La 1",
            "La 2",
            "Antena 3",
            "Cuatro",
            "Telecinco",
            "laSexta",
            "24h",
            "Teledeporte",
            "Clan",
            "TRECE",
            "BOM Cine",
            "Squirrel",
            "Squirrel2",
            "El Toro TV",
            "Real Madrid TV",
            "Euronews",
        )
    }
}
