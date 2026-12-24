package com.plusmark.admin.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val PlusmarkNavy = Color(0xFF04296B)
val PlusmarkNavyDeep = Color(0xFF021A46)
val PlusmarkOrange = Color(0xFFFB5B00)
val PlusmarkSurface = Color(0xFFF6F8FC)
val PlusmarkCard = Color(0xFFFFFFFF)
val PlusmarkBorder = Color(0xFFE2E8F0)
val PlusmarkInk = Color(0xFF0F172A)
val PlusmarkMuted = Color(0xFF64748B)
val PlusmarkGreen = Color(0xFF047857)
val PlusmarkRose = Color(0xFFBE123C)
val PlusmarkAmber = Color(0xFFB45309)

private val PlusmarkColorScheme = lightColorScheme(
  primary = PlusmarkNavy,
  onPrimary = Color.White,
  secondary = PlusmarkOrange,
  onSecondary = Color.White,
  background = PlusmarkSurface,
  onBackground = PlusmarkInk,
  surface = PlusmarkCard,
  onSurface = PlusmarkInk,
  surfaceVariant = Color(0xFFEEF2F7),
  onSurfaceVariant = PlusmarkMuted,
  outline = PlusmarkBorder,
  error = PlusmarkRose,
  onError = Color.White
)

@Composable
fun PlusmarkAdminTheme(content: @Composable () -> Unit) {
  MaterialTheme(
    colorScheme = PlusmarkColorScheme,
    content = content
  )
}
