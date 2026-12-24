package com.plusmark.admin.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.data.AdminConfig
import com.plusmark.admin.data.AdminSessionRunner
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.DashboardSummary
import com.plusmark.admin.data.OrderFilterRequest
import com.plusmark.admin.data.OrderListRow
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.formatAdminTime
import com.plusmark.admin.data.formatInr
import com.plusmark.admin.ui.theme.PlusmarkAmber
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkGreen
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkOrange
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val TO_SHIP_STATUSES = listOf("confirmed", "ready_to_pack", "packed", "ready_to_dispatch", "processing")

@Composable
fun DashboardScreen(
  prefs: AlertPreferences,
  onOpenOrder: (String) -> Unit,
  onOpenOrdersFilter: (OrderFilterRequest) -> Unit,
  onOpenLowStock: () -> Unit,
  onOpenLiveTab: () -> Unit,
  onAuthLost: () -> Unit
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val api = remember { SupabaseAdminApi() }

  var summary by remember { mutableStateOf<DashboardSummary?>(null) }
  var recentOrders by remember { mutableStateOf<List<OrderListRow>>(emptyList()) }
  var totalOrders by remember { mutableIntStateOf(0) }
  var loading by remember { mutableStateOf(true) }
  var error by remember { mutableStateOf<String?>(null) }

  fun load() {
    loading = true
    error = null
    scope.launch {
      val (dashRes, ordRes) = withContext(Dispatchers.IO) {
        val d = AdminSessionRunner.execute(prefs, api) { api.fetchDashboard(it) }
        val o = AdminSessionRunner.execute(prefs, api) { api.listOrders(it, limit = 6, offset = 0) }
        d to o
      }
      if ((dashRes is ApiResponse.HttpError && dashRes.code == 401) ||
        (ordRes is ApiResponse.HttpError && ordRes.code == 401)
      ) {
        onAuthLost()
        return@launch
      }
      when (dashRes) {
        is ApiResponse.Success -> summary = dashRes.value
        is ApiResponse.HttpError -> error = dashRes.message
        is ApiResponse.NetworkError -> error = dashRes.message
      }
      if (ordRes is ApiResponse.Success) {
        totalOrders = ordRes.value.first
        recentOrders = ordRes.value.second
      }
      loading = false
    }
  }

  LaunchedEffect(Unit) { load() }

  Column(modifier = Modifier.fillMaxSize().background(PlusmarkSurface)) {
    CompactTopBar(
      title = "Plusmark Admin",
      subtitle = "Today's snapshot & action queue",
      loading = loading,
      onRefresh = { load() }
    )

    LazyColumn(
      modifier = Modifier.fillMaxSize(),
      contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
      error?.let { msg ->
        item {
          Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF1F2))) {
            Text(msg, modifier = Modifier.padding(12.dp), color = PlusmarkRose, fontSize = 12.sp)
          }
        }
      }

      val s = summary ?: DashboardSummary()

      // Compact Hero Revenue Card — all 3 stats are clickable
      item {
        Card(
          modifier = Modifier.fillMaxWidth(),
          shape = RoundedCornerShape(18.dp),
          colors = CardDefaults.cardColors(containerColor = PlusmarkNavy)
        ) {
          Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              Text(
                "TODAY'S REVENUE",
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFFBFDBFE),
                letterSpacing = 0.7.sp
              )
              Text(
                "Live store →",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFFBFDBFE),
                modifier = Modifier.clickable(onClick = onOpenLiveTab)
              )
            }
            Spacer(modifier = Modifier.height(3.dp))
            Text(formatInr(s.revenueTodayInr), fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
            Spacer(modifier = Modifier.height(12.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
              HeroStatChip(
                label = "Orders today",
                value = s.ordersToday.toString(),
                modifier = Modifier.weight(1f),
                onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "all")) }
              )
              HeroStatChip(
                label = "To ship",
                value = s.toShip.toString(),
                modifier = Modifier.weight(1f),
                onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "to_ship", statuses = TO_SHIP_STATUSES)) }
              )
              HeroStatChip(
                label = "Attention",
                value = s.needsAttention.toString(),
                highlight = s.needsAttention > 0,
                modifier = Modifier.weight(1f),
                onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "attention", needsAttentionOnly = true)) }
              )
            }
          }
        }
      }

      // Compact 3x2 action KPI grid — every tile routes to its real destination
      item {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CompactKpiTile(
              title = "In transit",
              value = s.inTransit.toString(),
              accent = PlusmarkNavy,
              modifier = Modifier.weight(1f),
              onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "dispatched", statuses = listOf("dispatched"))) }
            )
            CompactKpiTile(
              title = "Awaiting pay",
              value = s.awaitingPayment.toString(),
              accent = if (s.awaitingPayment > 0) PlusmarkAmber else PlusmarkMuted,
              modifier = Modifier.weight(1f),
              onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "payment_pending", statuses = listOf("payment_pending"))) }
            )
            CompactKpiTile(
              title = "Refunds",
              value = s.pendingRefunds.toString(),
              accent = if (s.pendingRefunds > 0) PlusmarkRose else PlusmarkGreen,
              modifier = Modifier.weight(1f),
              onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "cancelled", statuses = listOf("cancelled"))) }
            )
          }
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CompactKpiTile(
              title = "Low stock",
              value = s.lowStockVariants.toString(),
              accent = if (s.lowStockVariants > 0) PlusmarkOrange else PlusmarkGreen,
              modifier = Modifier.weight(1f),
              onClick = onOpenLowStock
            )
            CompactKpiTile(
              title = "Returns",
              value = s.openReturns.toString(),
              accent = if (s.openReturns > 0) PlusmarkAmber else PlusmarkMuted,
              modifier = Modifier.weight(1f),
              onClick = { onOpenOrdersFilter(OrderFilterRequest(key = "has_return", hasReturnOnly = true)) }
            )
            CompactKpiTile(
              title = "Failed mail",
              value = s.emailsFailed.toString(),
              accent = if (s.emailsFailed > 0) PlusmarkRose else PlusmarkGreen,
              modifier = Modifier.weight(1f),
              onClick = {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(AdminConfig.adminUrl("/admin/emails")))
                try { context.startActivity(intent) } catch (_: ActivityNotFoundException) {}
              }
            )
          }
        }
      }

      // Recent orders — top 4 compact cards + "See all (N)"
      item {
        SectionHeader(
          title = "Recent Orders",
          count = if (totalOrders > 0) totalOrders else null,
          actionLabel = if (totalOrders > 4) "See all ($totalOrders)" else "See all",
          onAction = { onOpenOrdersFilter(OrderFilterRequest(key = "all")) }
        )
      }

      if (recentOrders.isEmpty() && !loading) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Text("No orders yet.", modifier = Modifier.padding(16.dp), color = PlusmarkMuted, fontSize = 13.sp)
          }
        }
      } else {
        items(recentOrders.take(4), key = { it.id }) { row ->
          CompactDashboardOrderCard(row = row, onClick = { onOpenOrder(row.id) })
        }
      }

      item { Spacer(modifier = Modifier.height(6.dp)) }
    }
  }
}

@Composable
private fun HeroStatChip(
  label: String,
  value: String,
  highlight: Boolean = false,
  modifier: Modifier = Modifier,
  onClick: () -> Unit
) {
  Column(
    modifier = modifier
      .background(Color(0x1FFFFFFF), RoundedCornerShape(12.dp))
      .clickable(onClick = onClick)
      .padding(horizontal = 10.dp, vertical = 7.dp)
  ) {
    Text(
      text = value,
      fontSize = 18.sp,
      fontWeight = FontWeight.ExtraBold,
      color = if (highlight) Color(0xFFFDBA74) else Color.White,
      maxLines = 1
    )
    Text(
      text = label,
      fontSize = 10.sp,
      color = Color(0xFFBFDBFE),
      maxLines = 1,
      overflow = TextOverflow.Ellipsis
    )
  }
}

@Composable
private fun CompactKpiTile(
  title: String,
  value: String,
  accent: Color,
  modifier: Modifier = Modifier,
  onClick: () -> Unit
) {
  Card(
    modifier = modifier.clickable(onClick = onClick),
    shape = RoundedCornerShape(14.dp),
    colors = CardDefaults.cardColors(containerColor = PlusmarkCard)
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 11.dp, vertical = 10.dp)) {
      Text(value, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = accent, maxLines = 1)
      Text(
        text = title,
        fontSize = 11.sp,
        color = PlusmarkMuted,
        fontWeight = FontWeight.Medium,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
      )
    }
  }
}

@Composable
private fun CompactDashboardOrderCard(row: OrderListRow, onClick: () -> Unit) {
  Card(
    modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
    shape = RoundedCornerShape(14.dp),
    colors = CardDefaults.cardColors(containerColor = PlusmarkCard)
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Text(
          text = row.orderNumber,
          fontWeight = FontWeight.ExtraBold,
          fontSize = 14.sp,
          color = PlusmarkInk,
          maxLines = 1
        )
        Text(
          text = formatInr(row.totalInr),
          fontWeight = FontWeight.ExtraBold,
          fontSize = 14.sp,
          color = PlusmarkNavy,
          maxLines = 1
        )
      }
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
      ) {
        StatusPill(row.status)
        PaymentBadge(row.paymentStatus, row.paymentMethod)
        Spacer(modifier = Modifier.weight(1f))
        Text(formatAdminTime(row.placedAt), fontSize = 10.sp, color = PlusmarkMuted, maxLines = 1)
      }
      if (!row.needsAttention.isNullOrBlank()) {
        Text(
          text = "⚠ ${row.needsAttention}",
          fontSize = 10.sp,
          fontWeight = FontWeight.SemiBold,
          color = PlusmarkAmber,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis
        )
      }
      Text(
        text = listOfNotNull(
          row.customerName?.takeIf { it.isNotBlank() } ?: row.email,
          row.city.takeIf { it.isNotBlank() },
          "${row.units} item${if (row.units == 1) "" else "s"}"
        ).joinToString(" · "),
        fontSize = 11.sp,
        color = PlusmarkMuted,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
      )
    }
  }
}
