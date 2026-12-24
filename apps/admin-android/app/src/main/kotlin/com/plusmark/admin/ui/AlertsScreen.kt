package com.plusmark.admin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.data.AdminNotification
import com.plusmark.admin.data.AlertSettings
import com.plusmark.admin.ui.theme.PlusmarkAmber
import com.plusmark.admin.ui.theme.PlusmarkBorder
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkGreen
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkOrange
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
fun AlertsScreen(
  hasSession: Boolean,
  hasNotificationPermission: Boolean,
  notifications: List<AdminNotification>,
  settings: AlertSettings,
  isSyncing: Boolean,
  lastCheckedLabel: String,
  statusMessage: String?,
  fcmStatus: String,
  onRefresh: () -> Unit,
  onRequestPermission: () -> Unit,
  onToggleLiveMonitor: (Boolean) -> Unit,
  onToggleBackgroundPolling: (Boolean) -> Unit,
  onToggleSound: (Boolean) -> Unit,
  onSendTestAlert: () -> Unit,
  onMarkAllRead: () -> Unit,
  onOpenNotification: (AdminNotification) -> Unit,
  modifier: Modifier = Modifier
) {
  var showSettingsSheet by remember { mutableStateOf(false) }
  var showAllSheet by remember { mutableStateOf(false) }
  var unreadOnly by remember { mutableStateOf(false) }

  val unreadCount = notifications.count { it.isUnread }
  val filtered = if (unreadOnly) notifications.filter { it.isUnread } else notifications

  Column(modifier = modifier.fillMaxSize().background(PlusmarkSurface)) {
    CompactTopBar(
      title = "Order Alerts",
      subtitle = if (unreadCount > 0) "$unreadCount unread · Checked $lastCheckedLabel" else "All caught up · Checked $lastCheckedLabel",
      loading = isSyncing,
      onRefresh = onRefresh,
      trailing = {
        OutlinedButton(
          onClick = { showSettingsSheet = true },
          shape = RoundedCornerShape(999.dp),
          contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
          modifier = Modifier.height(30.dp)
        ) {
          Text("Settings", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkNavy)
        }
      }
    )

    LazyColumn(
      modifier = Modifier.fillMaxSize(),
      contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(9.dp)
    ) {
      if (!hasNotificationPermission) {
        item {
          Card(
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF7ED))
          ) {
            Row(
              modifier = Modifier.fillMaxWidth().padding(12.dp),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.SpaceBetween
            ) {
              Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
                Text("Allow phone alerts", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF9A3412))
                Text("Turn on notifications so new orders pop up with sound.", fontSize = 11.sp, color = Color(0xFFC2410C))
              }
              Button(
                onClick = onRequestPermission,
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PlusmarkOrange),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                modifier = Modifier.height(32.dp)
              ) { Text("Allow", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
            }
          }
        }
      }

      if (!statusMessage.isNullOrBlank() || !hasSession) {
        item {
          Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF1F2))) {
            Text(
              statusMessage ?: "Admin session required — please sign in again.",
              modifier = Modifier.padding(12.dp),
              fontSize = 12.sp,
              color = PlusmarkRose
            )
          }
        }
      }

      // Compact monitoring status pill row + filter chips
      item {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(
              selected = !unreadOnly,
              onClick = { unreadOnly = false },
              label = { Text("All (${notifications.size})", fontSize = 11.sp) },
              modifier = Modifier.height(30.dp),
              colors = FilterChipDefaults.filterChipColors(selectedContainerColor = PlusmarkNavy, selectedLabelColor = Color.White)
            )
            FilterChip(
              selected = unreadOnly,
              onClick = { unreadOnly = true },
              label = { Text("Unread ($unreadCount)", fontSize = 11.sp) },
              modifier = Modifier.height(30.dp),
              colors = FilterChipDefaults.filterChipColors(selectedContainerColor = PlusmarkNavy, selectedLabelColor = Color.White)
            )
          }
          if (unreadCount > 0) {
            TextButton(
              onClick = onMarkAllRead,
              contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp),
              modifier = Modifier.height(30.dp)
            ) {
              Text("Mark read", color = PlusmarkNavy, fontWeight = FontWeight.SemiBold, fontSize = 11.sp)
            }
          }
        }
      }

      // Actual order alerts immediately visible above the fold!
      if (filtered.isEmpty()) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(
              modifier = Modifier.fillMaxWidth().padding(24.dp),
              horizontalAlignment = Alignment.CenterHorizontally
            ) {
              Text(if (unreadOnly) "No unread alerts" else "No alerts yet", fontWeight = FontWeight.Bold, color = PlusmarkInk, fontSize = 14.sp)
              Spacer(modifier = Modifier.height(3.dp))
              Text("New orders, cancellations, and courier failures appear here.", color = PlusmarkMuted, fontSize = 12.sp)
            }
          }
        }
      } else {
        items(filtered.take(8), key = { it.id }) { item ->
          NotificationRow(item = item, compact = true, onClick = { onOpenNotification(item) })
        }
        if (filtered.size > 8) {
          item {
            OutlinedButton(
              onClick = { showAllSheet = true },
              modifier = Modifier.fillMaxWidth().height(40.dp),
              shape = RoundedCornerShape(999.dp)
            ) {
              Text("See all (${filtered.size} alerts)", color = PlusmarkNavy, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
            }
          }
        }
      }

      // Compact delivery mode footer
      item {
        Card(
          shape = RoundedCornerShape(12.dp),
          colors = CardDefaults.cardColors(containerColor = Color(0xFFF1F5F9)),
          modifier = Modifier.fillMaxWidth().clickable { showSettingsSheet = true }
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
          ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
              Box(
                modifier = Modifier
                  .size(8.dp)
                  .clip(CircleShape)
                  .background(if (settings.liveMonitorEnabled) PlusmarkGreen else if (settings.backgroundPollingEnabled) PlusmarkNavy else PlusmarkAmber)
              )
              Text(
                text = when {
                  settings.liveMonitorEnabled -> "Live monitor ON (15s poll)"
                  settings.backgroundPollingEnabled -> "Background checks ON (15m poll)"
                  else -> "Auto-checks paused"
                } + if (settings.soundEnabled) " · Sound ON" else " · Muted",
                fontSize = 11.sp,
                color = PlusmarkInk,
                fontWeight = FontWeight.Medium
              )
            }
            Text("Edit →", fontSize = 11.sp, color = PlusmarkNavy, fontWeight = FontWeight.Bold)
          }
        }
      }

      item { Spacer(modifier = Modifier.height(8.dp)) }
    }
  }

  if (showSettingsSheet) {
    SeeAllSheet(
      title = "Alert & Notification Settings",
      subtitle = "Control polling, sound, and test alerts",
      onDismiss = { showSettingsSheet = false }
    ) {
      Column(modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        ToggleRow(
          title = "Instant Live Monitor (15s)",
          subtitle = "Polls every 15s while active (shows silent notification icon).",
          checked = settings.liveMonitorEnabled,
          onCheckedChange = onToggleLiveMonitor
        )
        HorizontalDivider(color = PlusmarkBorder)
        ToggleRow(
          title = "Background Checks (15 min)",
          subtitle = "Runs via WorkManager after closing app or rebooting.",
          checked = settings.backgroundPollingEnabled,
          onCheckedChange = onToggleBackgroundPolling
        )
        HorizontalDivider(color = PlusmarkBorder)
        ToggleRow(
          title = "Sound & Vibration",
          subtitle = "Loud heads-up alerts for new orders & failures.",
          checked = settings.soundEnabled,
          onCheckedChange = onToggleSound
        )
        Spacer(modifier = Modifier.height(8.dp))
        OutlinedButton(
          onClick = onSendTestAlert,
          modifier = Modifier.fillMaxWidth(),
          shape = RoundedCornerShape(999.dp)
        ) {
          Text("Send Test Alert", fontWeight = FontWeight.SemiBold, color = PlusmarkNavy)
        }
        Spacer(modifier = Modifier.height(8.dp))
        Card(shape = RoundedCornerShape(10.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkSurface)) {
          Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Firebase Cloud Messaging (ecomm-9935d)", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PlusmarkNavy)
            Text(fcmStatus, fontSize = 11.sp, color = PlusmarkMuted)
          }
        }
      }
    }
  }

  if (showAllSheet) {
    SeeAllSheet(
      title = if (unreadOnly) "All Unread Alerts" else "All Alerts",
      subtitle = "${filtered.size} loaded (latest 50)",
      onDismiss = { showAllSheet = false }
    ) {
      LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
        items(filtered, key = { it.id }) { item ->
          NotificationRow(item = item, compact = false, onClick = {
            showAllSheet = false
            onOpenNotification(item)
          })
        }
      }
    }
  }
}

@Composable
private fun ToggleRow(
  title: String,
  subtitle: String,
  checked: Boolean,
  onCheckedChange: (Boolean) -> Unit
) {
  Row(
    modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.SpaceBetween
  ) {
    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
      Text(title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkInk)
      Text(subtitle, fontSize = 11.sp, color = PlusmarkMuted, lineHeight = 15.sp)
    }
    Switch(
      checked = checked,
      onCheckedChange = onCheckedChange,
      colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = PlusmarkNavy)
    )
  }
}

@Composable
private fun NotificationRow(
  item: AdminNotification,
  compact: Boolean,
  onClick: () -> Unit
) {
  val accent = when (item.kind) {
    "new_order" -> PlusmarkOrange
    "auto_failed" -> PlusmarkRose
    "order_cancelled" -> PlusmarkAmber
    else -> PlusmarkGreen
  }
  val tag = when (item.kind) {
    "new_order" -> "NEW ORDER"
    "auto_failed" -> "FAILED"
    "order_cancelled" -> "CANCELLED"
    "auto_assigned" -> "COURIER"
    else -> "ALERT"
  }

  Card(
    modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
    shape = RoundedCornerShape(12.dp),
    colors = CardDefaults.cardColors(
      containerColor = if (item.isUnread) Color(0xFFEFF6FF) else if (compact) PlusmarkCard else PlusmarkSurface
    )
  ) {
    Row(
      modifier = Modifier.fillMaxWidth().padding(12.dp),
      verticalAlignment = Alignment.Top
    ) {
      Box(
        modifier = Modifier
          .padding(top = 4.dp)
          .size(8.dp)
          .clip(CircleShape)
          .background(accent)
      )
      Spacer(modifier = Modifier.width(10.dp))
      Column(modifier = Modifier.weight(1f)) {
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically
        ) {
          Text(tag, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = accent, letterSpacing = 0.4.sp)
          Text(formatTimestamp(item.createdAt), fontSize = 10.sp, color = PlusmarkMuted)
        }
        Spacer(modifier = Modifier.height(1.dp))
        Text(
          text = item.title,
          fontSize = 13.sp,
          fontWeight = if (item.isUnread) FontWeight.Bold else FontWeight.SemiBold,
          color = PlusmarkInk,
          maxLines = if (compact) 1 else 3,
          overflow = TextOverflow.Ellipsis
        )
        if (!item.body.isNullOrBlank()) {
          Text(
            text = item.body,
            fontSize = 11.sp,
            color = PlusmarkMuted,
            maxLines = if (compact) 1 else 4,
            overflow = TextOverflow.Ellipsis
          )
        }
      }
    }
  }
}

private val TIME_FMT: DateTimeFormatter =
  DateTimeFormatter.ofPattern("d MMM, h:mm a").withZone(ZoneId.systemDefault())

private fun formatTimestamp(iso: String): String =
  runCatching { TIME_FMT.format(Instant.parse(iso)) }.getOrDefault(iso.take(16))
