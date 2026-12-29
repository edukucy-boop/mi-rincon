package com.shieldstream.tv.model

data class TdtChannel(
    val id: String,
    val name: String,
    val logoUrl: String?,
    val category: String,
    val streamUrls: List<String>,
    /** "YouTube" o "Web" si el canal no tiene m3u8 directo; null si se reproduce por m3u8. */
    val badge: String? = null,
)

data class TdtRow(
    val id: String,
    val title: String,
    val channels: List<TdtChannel>,
)
