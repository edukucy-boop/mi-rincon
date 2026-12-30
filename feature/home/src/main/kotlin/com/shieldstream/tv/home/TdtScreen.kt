package com.shieldstream.tv.home

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import coil.compose.AsyncImage
import com.shieldstream.tv.model.TdtChannel
import com.shieldstream.tv.ui.component.tvClickable
import com.shieldstream.tv.ui.theme.AppColors
import com.shieldstream.tv.ui.theme.LocalLightweightUi

@Composable
fun TdtScreen(
    onOpenChannel: (TdtChannel) -> Unit,
    viewModel: TdtViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsState()
    val context = androidx.compose.ui.platform.LocalContext.current
    val prefs = remember(context) {
        context.applicationContext.getSharedPreferences(TdtRepository.DISPLAY_PREFS, android.content.Context.MODE_PRIVATE)
    }
    var showAll by remember(prefs) { mutableStateOf(TdtRepository.showAll(context)) }
    androidx.compose.runtime.DisposableEffect(prefs) {
        val listener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
            if (key == null || key == TdtRepository.DISPLAY_KEY) showAll = TdtRepository.showAll(context)
        }
        prefs.registerOnSharedPreferenceChangeListener(listener)
        showAll = TdtRepository.showAll(context)
        onDispose { prefs.unregisterOnSharedPreferenceChangeListener(listener) }
    }

    when (val s = state) {
        TdtUiState.Loading -> {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = AppColors.Accent)
            }
        }
        is TdtUiState.Error -> {
            Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = s.message,
                        color = Color.White.copy(alpha = 0.85f),
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Spacer(Modifier.height(16.dp))
                    TdtActionButton(label = "Reintentar", onClick = viewModel::refresh)
                }
            }
        }
        is TdtUiState.Content -> {
            val visibleRows = remember(s.rows, showAll) {
                if (showAll) s.rows else TdtRepository.curated(s.rows)
            }
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(top = 12.dp, bottom = 40.dp),
                verticalArrangement = Arrangement.spacedBy(26.dp),
            ) {
                items(visibleRows, key = { it.id }) { row ->
                    Column(Modifier.fillMaxWidth()) {
                        Text(
                            text = row.title,
                            color = Color.White,
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                            modifier = Modifier.padding(start = 48.dp, bottom = 12.dp),
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 48.dp),
                            horizontalArrangement = Arrangement.spacedBy(18.dp),
                        ) {
                            items(row.channels, key = { it.id }) { channel ->
                                TdtChannelCard(
                                    channel = channel,
                                    onClick = { onOpenChannel(channel) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TdtChannelCard(
    channel: TdtChannel,
    onClick: () -> Unit,
) {
    var focused by remember { mutableStateOf(false) }
    val scale = if (LocalLightweightUi.current) {
        if (focused) 1.06f else 1f
    } else {
        animateFloatAsState(if (focused) 1.06f else 1f, label = "tdtCardScale").value
    }

    Column(
        modifier = Modifier
            .width(210.dp)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
            }
            .clip(RoundedCornerShape(14.dp))
            .background(if (focused) AppColors.SurfaceFocused else AppColors.Surface)
            .border(
                width = if (focused) 2.5.dp else 1.dp,
                color = if (focused) Color.White else Color.White.copy(alpha = 0.08f),
                shape = RoundedCornerShape(14.dp),
            )
            .onFocusChanged { focused = it.isFocused }
            .tvClickable(onClick = onClick)
            .padding(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(74.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(Color.Black.copy(alpha = 0.35f)),
        ) {
          Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (!channel.logoUrl.isNullOrBlank()) {
                AsyncImage(
                    model = channel.logoUrl,
                    contentDescription = channel.name,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.size(62.dp).clip(RoundedCornerShape(8.dp)),
                )
            } else {
                Text(
                    text = channel.name.take(3).uppercase(),
                    color = Color.White,
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                )
            }
          }
          channel.badge?.let { badge ->
              Text(
                  text = badge,
                  color = Color.White,
                  style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                  modifier = Modifier
                      .align(Alignment.TopEnd)
                      .padding(4.dp)
                      .background(Color.Black.copy(alpha = 0.7f), RoundedCornerShape(4.dp))
                      .padding(horizontal = 6.dp, vertical = 2.dp),
              )
          }
        }
        Spacer(Modifier.height(10.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box(
                Modifier
                    .size(7.dp)
                    .background(AppColors.Accent, CircleShape),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = channel.name,
                color = Color.White,
                style = MaterialTheme.typography.titleSmall.copy(
                    fontWeight = if (focused) FontWeight.Bold else FontWeight.Medium,
                ),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun TdtActionButton(label: String, onClick: () -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Box(
        modifier = Modifier
            .background(if (focused) Color.White else AppColors.Surface, RoundedCornerShape(50))
            .onFocusChanged { focused = it.isFocused }
            .tvClickable(onClick = onClick)
            .padding(horizontal = 24.dp, vertical = 10.dp),
    ) {
        Text(
            text = label,
            color = if (focused) Color.Black else Color.White,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
        )
    }
}
