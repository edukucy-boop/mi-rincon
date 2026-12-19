package com.shieldstream.tv.domain

import com.shieldstream.tv.model.TdtChannel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class TdtSelectionHolder {
    private val _selected = MutableStateFlow<TdtChannel?>(null)
    val selected: StateFlow<TdtChannel?> = _selected.asStateFlow()

    fun select(channel: TdtChannel) {
        _selected.value = channel
    }
}
