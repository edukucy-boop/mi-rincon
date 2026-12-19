package com.shieldstream.tv.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shieldstream.tv.model.TdtRow
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

sealed interface TdtUiState {
    data object Loading : TdtUiState
    data class Content(val rows: List<TdtRow>) : TdtUiState
    data class Error(val message: String) : TdtUiState
}

@HiltViewModel
class TdtViewModel @Inject constructor(
    private val repo: TdtRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow<TdtUiState>(TdtUiState.Loading)
    val uiState: StateFlow<TdtUiState> = _uiState.asStateFlow()

    init {
        load(forceRefresh = false)
    }

    fun refresh() = load(forceRefresh = true)

    private fun load(forceRefresh: Boolean) {
        viewModelScope.launch {
            if (_uiState.value !is TdtUiState.Content) {
                _uiState.value = TdtUiState.Loading
            }
            runCatching { repo.loadRows(forceRefresh) }
                .onSuccess { rows ->
                    if (rows.isEmpty()) {
                        _uiState.value = TdtUiState.Error("No se encontraron canales disponibles.")
                    } else {
                        _uiState.value = TdtUiState.Content(rows)
                    }
                }
                .onFailure { e ->
                    _uiState.value = TdtUiState.Error(e.message ?: "Error al cargar canales TDT")
                }
        }
    }
}
