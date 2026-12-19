package com.shieldstream.tv.model

data class TdtChannel(
    val id: String,
    val name: String,
    val logoUrl: String?,
    val category: String,
    val streamUrls: List<String>,
)

data class TdtRow(
    val id: String,
    val title: String,
    val channels: List<TdtChannel>,
)
