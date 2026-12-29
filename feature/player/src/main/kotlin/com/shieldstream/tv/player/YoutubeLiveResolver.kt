package com.shieldstream.tv.player

import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.channel.ChannelInfo
import org.schabi.newpipe.extractor.channel.tabs.ChannelTabInfo
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.stream.StreamInfo
import org.schabi.newpipe.extractor.stream.StreamInfoItem
import org.schabi.newpipe.extractor.stream.StreamType
import java.util.concurrent.TimeUnit

/**
 * Canales de YouTube: obtiene el manifiesto HLS del directo con NewPipeExtractor (GPL-3.0)
 * para reproducirlo en Media3. Devuelve null si no se puede (entonces se usa el embebido web).
 */
internal object YoutubeLiveResolver {
    private const val UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    @Volatile private var initialized = false

    private fun init() {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            NewPipe.init(object : Downloader() {
                override fun execute(request: Request): Response {
                    val b = okhttp3.Request.Builder().url(request.url()).header("User-Agent", UA)
                    request.headers().forEach { (k, v) ->
                        b.removeHeader(k)
                        v.forEach { b.addHeader(k, it) }
                    }
                    val data = request.dataToSend()
                    b.method(request.httpMethod(), data?.toRequestBody())
                    client.newCall(b.build()).execute().use { r ->
                        return Response(
                            r.code,
                            r.message,
                            r.headers.toMultimap(),
                            r.body?.string(),
                            r.request.url.toString(),
                        )
                    }
                }
            })
            initialized = true
        }
    }

    /** [youtubeUrl] es la URL de TDTChannels sin el prefijo "yt:". */
    fun resolveHls(youtubeUrl: String): String? = runCatching {
        init()
        val videoUrl = Regex("""youtube\.com/channel/(UC[\w-]{22})""").find(youtubeUrl)?.let { m ->
            currentLiveOfChannel(m.groupValues[1])
        } ?: youtubeUrl
        StreamInfo.getInfo(videoUrl).hlsUrl?.takeIf { it.isNotBlank() }
    }.getOrNull()

    private fun currentLiveOfChannel(channelId: String): String? {
        val channel = ChannelInfo.getInfo("https://www.youtube.com/channel/$channelId")
        val tab = channel.tabs.firstOrNull { it.contentFilters.contains("livestreams") } ?: return null
        val items = ChannelTabInfo.getInfo(ServiceList.YouTube, tab).relatedItems
        return items.filterIsInstance<StreamInfoItem>()
            .firstOrNull { it.streamType == StreamType.LIVE_STREAM }
            ?.url
    }
}
