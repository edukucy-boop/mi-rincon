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

    @Test
    fun curatedViewKeepsOnlySelectedChannelsAndTogglePersists() {
        fun channel(name: String) = org.json.JSONObject()
            .put("name", name)
            .put("options", org.json.JSONArray().put(org.json.JSONObject()
                .put("format", "m3u8").put("url", "https://a/live.m3u8")))
        fun ambit(name: String, vararg names: String) = org.json.JSONObject()
            .put("name", name)
            .put("channels", org.json.JSONArray(names.map { channel(it) }))
        val ambits = org.json.JSONArray(listOf(
            ambit("Generalistas", "La 1", "SQUIRREL", "Squirrel 2", "El Toro TV", "Real Madrid TV", "Euronews", "LA SEPTIMA", "RNE Accésible", "BOM Cine"),
            ambit("R. de Murcia", "La 7", "La 7+", "Popular TV Murcia"),
            ambit("Infantiles", "Clan", "Boing", "Disney Channel"),
            ambit("Informativos", "Telecinco", "Informativo local"),
            ambit("Deportivos", "Replay"),
            ambit("Andalucía", "Canal Sur"),
            ambit("Int. Europa", "BBC"),
        ))
        val raw = org.json.JSONObject().put("countries", org.json.JSONArray().put(
            org.json.JSONObject().put("name", "Spain").put("ambits", ambits))).toString()
        val context = ApplicationProvider.getApplicationContext<Context>()
        val all = TdtRepository(context).parseRows(raw)
        val curated = TdtRepository.curated(all)
        assertEquals(
            listOf("En directo — Principales", "En directo — Región de Murcia", "En directo — Infantiles"),
            curated.map { it.title },
        )
        assertEquals(
            listOf("La 1", "Antena 3", "Telecinco", "laSexta", "Clan", "BOM Cine", "Neox", "Nova", "Mega", "Atreseries"),
            curated[0].channels.map { it.name },
        )
        assertEquals(listOf("La 7+"), curated[1].channels.map { it.name })
        // Clan sigue en Principales por prioridad; el resto de Infantiles se conserva.
        assertEquals(listOf("Boing", "Disney Channel"), curated[2].channels.map { it.name })

        assertEquals(false, TdtRepository.showAll(context))
        val prefs = context.getSharedPreferences(TdtRepository.DISPLAY_PREFS, Context.MODE_PRIVATE)
        try {
            prefs.edit().putBoolean(TdtRepository.DISPLAY_KEY, true).commit()
            assertTrue(TdtRepository.showAll(context))
            assertTrue(all.any { it.title == "En directo — Andalucía" })
        } finally {
            prefs.edit().clear().commit()
        }
    }
}
