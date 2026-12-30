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

    internal fun parseRows(raw: String): List<TdtRow> {
        val root = JSONObject(raw)
        val countries = root.optJSONArray("countries") ?: return emptyList()
        // España primero y después el resto de países (Internacional).
        val ordered = ArrayList<JSONObject>()
        for (i in 0 until countries.length()) {
            val c = countries.optJSONObject(i) ?: continue
            val name = c.optString("name")
            if (name.equals("Spain", ignoreCase = true) || name.equals("España", ignoreCase = true)) ordered.add(0, c) else ordered.add(c)
        }
        val ambits = org.json.JSONArray()
        for (c in ordered) {
            val arr = c.optJSONArray("ambits") ?: continue
            for (i in 0 until arr.length()) ambits.put(arr.optJSONObject(i))
        }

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
                val options = ch.optJSONArray("options")
                val m3u8 = ArrayList<String>()
                val youtube = ArrayList<String>()
                val stream = ArrayList<String>()
                for (k in 0 until (options?.length() ?: 0)) {
                    val opt = options?.optJSONObject(k) ?: continue
                    val fmt = opt.optString("format").lowercase()
                    val url = opt.optString("url").trim()
                    if (!url.startsWith("http")) continue
                    when {
                        fmt == "m3u8" || url.contains(".m3u8", ignoreCase = true) -> m3u8.add(url)
                        fmt == "youtube" || url.contains("youtu") -> youtube.add(YT_PREFIX + url)
                        else -> stream.add(WEB_PREFIX + url)
                    }
                }
                // Sin m3u8, YouTube ni stream: la web oficial del canal (Cuatro, Telecinco, La 7 de Murcia...).
                val web = ch.optString("web").trim()
                if (m3u8.isEmpty() && youtube.isEmpty() && stream.isEmpty() && web.startsWith("http")) {
                    stream.add(WEB_PREFIX + web)
                }
                // Preferencia: m3u8 primero; si falla, se pasa a la siguiente fuente.
                val urls = m3u8 + youtube + stream
                if (urls.isNotEmpty()) {
                    channels.add(
                        TdtChannel(
                            id = "$ambitName::$name",
                            name = name,
                            logoUrl = logo,
                            category = ambitName,
                            streamUrls = urls.distinct(),
                            badge = when {
                                m3u8.isNotEmpty() -> null
                                youtube.isNotEmpty() -> "YouTube"
                                else -> "Web"
                            },
                        ),
                    )
                }
            }
            if (channels.isNotEmpty()) byAmbit[ambitName] = channels
        }

        // Antena 3, laSexta, Neox, Nova, Mega y Atreseries ya no están en TDTChannels: se abren en su directo oficial.
        byAmbit["Generalistas"] = withAtresmedia(byAmbit["Generalistas"].orEmpty())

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

        // El resto de ambitos (otras comunidades, internacionales...) para que salgan todos los canales.
        for ((ambitName, list) in byAmbit) {
            if (ambitName == "Generalistas") continue
            val rest = list.filter { it.id !in usedIds }
            if (rest.isEmpty() || rows.any { it.id == "tdt_$ambitName" }) continue
            rest.forEach { usedIds.add(it.id) }
            rows.add(TdtRow("tdt_$ambitName", "En directo — " + ambitName.removePrefix("Int. "), rest))
        }

        return rows
    }

    private fun withAtresmedia(generalistas: List<TdtChannel>): List<TdtChannel> {
        val out = generalistas.toMutableList()
        for ((name, slug) in ATRESMEDIA) {
            if (out.any { it.name.equals(name, ignoreCase = true) }) continue
            out.add(
                TdtChannel(
                    id = "Generalistas::$name",
                    name = name,
                    logoUrl = null,
                    category = "Generalistas",
                    streamUrls = listOf(WEB_PREFIX + "https://www.atresplayer.com/directos/$slug/"),
                    badge = "Web",
                ),
            )
        }
        return out
    }

    companion object {
        private fun normalized(name: String): String =
            java.text.Normalizer.normalize(name, java.text.Normalizer.Form.NFD)
                .replace(Regex("\\p{M}+"), "")
                .lowercase(java.util.Locale.ROOT)
                .replace("+", "mas")
                .replace(Regex("[^a-z0-9]"), "")

        private val HIDDEN_MAIN = setOf(
            "Squirrel", "Squirrel 2", "El Toro TV", "Real Madrid TV", "Euronews", "La Séptima", "RNE Accesible",
        ).map(::normalized).toSet()

        private val MURCIA_KEEP = setOf("La 7+", "La 7 Más", "7 Más", "7+", "La siete más").map(::normalized).toSet()

        private val MAIN_BROADCASTERS = listOf(
            "Antena 3", "laSexta", "Neox", "Nova", "Mega", "Atreseries",
            "Cuatro", "Telecinco", "FDF", "Energy", "Divinity", "Be Mad", "Boing",
        ).map(::normalized)

        fun showAll(context: Context): Boolean =
            context.getSharedPreferences(DISPLAY_PREFS, Context.MODE_PRIVATE).getBoolean(DISPLAY_KEY, false)

        const val DISPLAY_PREFS = "tdt_display"
        const val DISPLAY_KEY = "show_all"

        /** Vista por defecto: Principales seleccionados, La 7+ de Murcia e Infantiles. */
        fun curated(rows: List<TdtRow>): List<TdtRow> {
            val main = rows.firstOrNull { it.id == "tdt_main" }?.channels.orEmpty()
                .filter { normalized(it.name) !in HIDDEN_MAIN }.toMutableList()
            val murcia = rows.firstOrNull { it.id == "tdt_R. de Murcia" }?.channels.orEmpty()
            val murciaKeep = (murcia.firstOrNull { normalized(it.name) in MURCIA_KEEP }
                ?: murcia.firstOrNull { ch ->
                    val n = normalized(ch.name)
                    ("7" in n || "siete" in n) && n.endsWith("mas")
                })
            val kids = rows.firstOrNull { it.id == "tdt_Infantiles" }?.channels.orEmpty()

            // Si una cadena cambia de categoría en TDTChannels, se mantiene visible en Principales.
            for (name in MAIN_BROADCASTERS) {
                if (main.any { normalized(it.name) == name } || kids.any { normalized(it.name) == name }) continue
                val found = rows.asSequence().flatMap { it.channels.asSequence() }
                    .firstOrNull { normalized(it.name) == name }
                if (found != null) main.add(found)
            }
            return listOf(
                TdtRow("tdt_main", "En directo — Principales", main),
                TdtRow("tdt_R. de Murcia", "En directo — Región de Murcia", listOfNotNull(murciaKeep)),
                TdtRow("tdt_Infantiles", "En directo — Infantiles", kids),
            ).filter { it.channels.isNotEmpty() }
        }

        const val YT_PREFIX = "yt:"
        const val WEB_PREFIX = "web:"

        private val ATRESMEDIA = listOf(
            "Antena 3" to "antena3",
            "laSexta" to "lasexta",
            "Neox" to "neox",
            "Nova" to "nova",
            "Mega" to "mega",
            "Atreseries" to "atreseries",
        )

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
