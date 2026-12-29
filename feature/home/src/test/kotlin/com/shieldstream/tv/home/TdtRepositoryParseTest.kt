package com.shieldstream.tv.home

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class TdtRepositoryParseTest {
    private val json = """
    {"countries":[
      {"name":"Spain","ambits":[
        {"name":"Generalistas","channels":[
          {"name":"La 1","options":[{"format":"m3u8","url":"https://a/la1.m3u8"},{"format":"youtube","url":"https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaaa/live"}]},
          {"name":"Cuatro","web":"https://www.mediasetinfinity.es/directo/cuatro/","options":[]},
          {"name":"La Séptima","options":[{"format":"youtube","url":"https://www.youtube.com/channel/UCbbbbbbbbbbbbbbbbbbbbbb/live"}]}
        ]},
        {"name":"Deportivos","channels":[
          {"name":"Replay","options":[{"format":"stream","url":"https://geo.dailymotion.com/player/x.html"},{"format":"youtube","url":"https://www.youtube.com/live/abcdefghijk"}]}
        ]},
        {"name":"Andalucía","channels":[
          {"name":"Canal Sur","options":[{"format":"m3u8","url":"https://a/cs.m3u8"}]}
        ]}
      ]},
      {"name":"International","ambits":[
        {"name":"Int. Europa","channels":[{"name":"BBC","options":[{"format":"youtube","url":"https://www.youtube.com/live/bbcbbcbbcb1"}]}]}
      ]}
    ]}
    """

    @Test
    fun keepsAllChannelsAndPrefersM3u8() {
        val repo = TdtRepository(ApplicationProvider.getApplicationContext<Context>())
        val rows = repo.parseRows(json)
        val all = rows.flatMap { it.channels }
        val names = all.map { it.name }
        // Antes solo salían los m3u8 y solo de unos pocos ámbitos.
        for (n in listOf("La 1", "Cuatro", "La Séptima", "Replay", "Canal Sur", "BBC", "Antena 3", "laSexta")) {
            assertTrue("falta $n", n in names)
        }
        assertTrue(rows.any { it.title == "En directo — Andalucía" })
        assertTrue(rows.any { it.title == "En directo — Europa" })

        val la1 = all.first { it.name == "La 1" }
        assertEquals("https://a/la1.m3u8", la1.streamUrls.first())
        assertEquals(null, la1.badge)

        val cuatro = all.first { it.name == "Cuatro" }
        assertEquals(listOf("web:https://www.mediasetinfinity.es/directo/cuatro/"), cuatro.streamUrls)
        assertEquals("Web", cuatro.badge)

        val septima = all.first { it.name == "La Séptima" }
        assertTrue(septima.streamUrls.first().startsWith("yt:"))
        assertEquals("YouTube", septima.badge)

        // YouTube antes que stream cuando no hay m3u8.
        val replay = all.first { it.name == "Replay" }
        assertTrue(replay.streamUrls[0].startsWith("yt:"))
        assertTrue(replay.streamUrls[1].startsWith("web:"))
    }
}
