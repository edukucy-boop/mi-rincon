package com.shieldstream.tv.player

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Directos oficiales gratuitos de Atresmedia y Mediaset (los mismos que abre su web).
 * Sus streams llevan un token que caduca, así que se piden al abrir el canal.
 * Devuelve el manifiesto HLS y el Referer que exige su CDN, o null si no se puede.
 */
internal object OfficialLiveResolver {
    private const val UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    private const val ATRES_REFERER = "https://www.atresplayer.com/"
    private const val MEDIASET_REFERER = "https://www.mediasetinfinity.es/"

    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    data class Resolved(val url: String, val referer: String)

    fun isOfficial(source: String): Boolean =
        source.startsWith("web:") && (atresSlug(source) != null || mediasetSlug(source) != null)

    fun resolve(source: String): Resolved? = runCatching {
        atresSlug(source)?.let { slug -> resolveAtresmedia(slug)?.let { Resolved(it, ATRES_REFERER) } }
            ?: mediasetSlug(source)?.let { slug -> resolveMediaset(slug)?.let { Resolved(it, MEDIASET_REFERER) } }
    }.getOrNull()

    private fun atresSlug(source: String): String? =
        Regex("""atresplayer\.com/directos/([^/?#]+)""").find(source)?.groupValues?.get(1)

    private fun mediasetSlug(source: String): String? =
        Regex("""(?:mediasetinfinity\.es|mitele\.es)/directo/([^/?#]+)""").find(source)?.groupValues?.get(1)

    private fun manifestOk(url: String, referer: String): Boolean = runCatching {
        client.newCall(Request.Builder().url(url).header("User-Agent", UA).header("Referer", referer).build())
            .execute().use { it.isSuccessful }
    }.getOrDefault(false)

    private fun get(url: String): String? =
        client.newCall(Request.Builder().url(url).header("User-Agent", UA).build()).execute().use { r ->
            if (r.isSuccessful) r.body?.string() else null
        }

    private fun resolveAtresmedia(slug: String): String? {
        val page = get("https://api.atresplayer.com/client/v1/url?href=/directos/$slug/") ?: return null
        val href = JSONObject(page).optString("href").takeIf { it.startsWith("http") } ?: return null
        val video = get(href) ?: return null
        val urlVideo = JSONObject(video).optString("urlVideo").takeIf { it.startsWith("http") } ?: return null
        val info = get("$urlVideo?usp=true&device=desktop&NODRM=true") ?: return null
        val sources = JSONObject(info).optJSONArray("sourcesLive") ?: return null
        for (i in 0 until sources.length()) {
            val s = sources.optJSONObject(i) ?: continue
            if (s.optString("type") == "application/vnd.apple.mpegurl") {
                val src = s.optString("src").takeIf { it.startsWith("http") } ?: return null
                // Su CDN devuelve 492 de forma intermitente: se comprueba y, si falla, se pide un token nuevo.
                if (manifestOk(src, ATRES_REFERER)) return src
                repeat(2) {
                    Thread.sleep(700)
                    if (manifestOk(src, ATRES_REFERER)) return src
                }
                return src
            }
        }
        return null
    }

    // Nombre del canal en la web -> código de emisora de Mediaset.
    private val MEDIASET_CODES = mapOf(
        "telecinco" to "T5",
        "cuatro" to "CT",
        "fdf" to "FD",
        "energy" to "EN",
        "divinity" to "DV",
        "bemad" to "BM",
        "boing" to "BO",
    )

    private fun resolveMediaset(slug: String): String? {
        val code = MEDIASET_CODES[slug.lowercase()] ?: return null
        val listings = JSONObject(get("https://services-ott-prod-fe.mediaset.net/esp/static/nownext/v3.0/nownext.json") ?: return null)
            .optJSONObject("response")?.optJSONObject("listings") ?: return null
        val entry = listings.optJSONObject(code) ?: return null
        val stations = entry.optJSONObject("stations") ?: return null
        var key: String? = null
        for (name in stations.keys()) {
            val map = stations.optJSONObject(name)?.optJSONObject("mediasetstation\$daiAssetKeyMap") ?: continue
            val raw = map.optString("*|browser").ifBlank { map.optString("*|mobile") }
            if (raw.isNotBlank()) {
                key = raw.substringAfter('|')
                break
            }
        }
        key ?: return null
        val req = Request.Builder()
            .url("https://pubads.g.doubleclick.net/ssai/event/$key/streams")
            .header("User-Agent", UA)
            .header("Origin", "https://www.mediasetinfinity.es")
            .header("Referer", MEDIASET_REFERER)
            .post("".toRequestBody())
            .build()
        val body = client.newCall(req).execute().use { r -> if (r.isSuccessful) r.body?.string() else null } ?: return null
        return JSONObject(body).optString("stream_manifest").takeIf { it.startsWith("http") }
    }
}
