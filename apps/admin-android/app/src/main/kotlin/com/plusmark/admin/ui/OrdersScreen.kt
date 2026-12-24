package com.plusmark.admin.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.R
import com.plusmark.admin.data.AdminSessionRunner
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.OrderFilterRequest
import com.plusmark.admin.data.OrderListRow
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.formatAdminTime
import com.plusmark.admin.data.formatInr
import com.plusmark.admin.ui.theme.PlusmarkAmber
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val ORDER_FILTER_OPTIONS = listOf(
  OrderFilterRequest(key = "all") to "All",
  OrderFilterRequest(key = "to_ship", statuses = listOf("confirmed", "ready_to_pack", "packed", "ready_to_dispatch", "processing")) to "To ship",
  OrderFilterRequest(key = "attention", needsAttentionOnly = true) to "Attention",
  OrderFilterRequest(key = "placed", statuses = listOf("placed")) to "Placed",
  OrderFilterRequest(key = "payment_pending", statuses = listOf("payment_pending")) to "Awaiting pay",
  OrderFilterRequest(key = "confirmed", statuses = listOf("confirmed")) to "Confirmed",
  OrderFilterRequest(key = "ready_to_pack", statuses = listOf("ready_to_pack")) to "To pack",
  OrderFilterRequest(key = "packed", statuses = listOf("packed")) to "Packed",
  OrderFilterRequest(key = "ready_to_dispatch", statuses = listOf("ready_to_dispatch")) to "Ready",
  OrderFilterRequest(key = "dispatched", statuses = listOf("dispatched")) to "Dispatched",
  OrderFilterRequest(key = "delivered", statuses = listOf("delivered")) to "Delivered",
  OrderFilterRequest(key = "has_return", hasReturnOnly = true) to "Returns",
  OrderFilterRequest(key = "cancelled", statuses = listOf("cancelled")) to "Cancelled"
)

@Composable
fun OrdersScreen(
  prefs: AlertPreferences,
  filterRequest: OrderFilterRequest,
  onFilterChanged: (OrderFilterRequest) -> Unit,
  onOpenOrder: (String) -> Unit,
  onAuthLost: () -> Unit
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val api = remember { SupabaseAdminApi() }

  var search by remember { mutableStateOf("") }
  var rows by remember { mutableStateOf<List<OrderListRow>>(emptyList()) }
  var totalCount by remember { mutableIntStateOf(0) }
  var loading by remember { mutableStateOf(true) }
  var busyOrderId by remember { mutableStateOf<String?>(null) }
  var error by remember { mutableStateOf<String?>(null) }
  var refreshTick by remember { mutableIntStateOf(0) }

  fun fetch(offset: Int, append: Boolean) {
    loading = true
    error = null
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        AdminSessionRunner.execute(prefs, api) {
          api.listOrders(
            accessToken = it,
            search = search,
            statusFilters = filterRequest.statuses,
            needsAttentionOnly = filterRequest.needsAttentionOnly,
            hasReturnOnly = filterRequest.hasReturnOnly,
            limit = 25,
            offset = offset
          )
        }
      }
      when (res) {
        is ApiResponse.Success -> {
          totalCount = res.value.first
          rows = if (append) rows + res.value.second else res.value.second
        }
        is ApiResponse.HttpError -> {
          if (res.code == 401) { onAuthLost(); return@launch }
          error = res.message
        }
        is ApiResponse.NetworkError -> error = res.message
      }
      loading = false
    }
  }

  LaunchedEffect(filterRequest.key, filterRequest.nonce, search, refreshTick) {
    if (search.isNotBlank()) delay(220)
    fetch(offset = 0, append = false)
  }

  fun advanceStage(orderId: String, nextStatus: String, label: String) {
    busyOrderId = orderId
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        AdminSessionRunner.execute(prefs, api) {
          api.updateOrderStatus(it, orderId, nextStatus, notify = nextStatus == "packed")
        }
      }
      busyOrderId = null
      when (res) {
        is ApiResponse.Success -> {
          Toast.makeText(context, "Moved to $label", Toast.LENGTH_SHORT).show()
          refreshTick += 1
        }
        is ApiResponse.HttpError -> Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
        is ApiResponse.NetworkError -> Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
      }
    }
  }

  Column(modifier = Modifier.fillMaxSize().background(PlusmarkSurface)) {
    CompactTopBar(
      title = "Orders",
      subtitle = if (rows.isNotEmpty() && rows.size < totalCount) "Showing ${rows.size} of $totalCount" else "$totalCount matching",
      loading = loading,
      onRefresh = { refreshTick += 1 }
    )

    Column(
      modifier = Modifier
        .fillMaxWidth()
        .background(Color.White)
        .padding(start = 14.dp, end = 14.dp, bottom = 8.dp),
      verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
      OutlinedTextField(
        value = search,
        onValueChange = { search = it },
        placeholder = { Text("Order #, phone, customer, city…", fontSize = 12.sp) },
        leadingIcon = {
          Icon(
            painter = painterResource(R.drawable.ic_search),
            contentDescription = null,
            tint = PlusmarkMuted,
            modifier = Modifier.size(18.dp)
          )
        },
        trailingIcon = if (search.isNotBlank()) {
          {
            TextButton(onClick = { search = "" }, contentPadding = PaddingValues(horizontal = 8.dp)) {
              Text("Clear", fontSize = 11.sp, color = PlusmarkMuted)
            }
          }
        } else null,
        singleLine = true,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth()
      )

      Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
      ) {
        ORDER_FILTER_OPTIONS.forEach { (req, label) ->
          val active = filterRequest.key == req.key
          FilterChip(
            selected = active,
            onClick = { onFilterChanged(req.copy(nonce = filterRequest.nonce + 1)) },
            label = {
              Text(
                label,
                fontSize = 11.sp,
                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                maxLines = 1,
                softWrap = false
              )
            },
            modifier = Modifier.height(32.dp),
            colors = FilterChipDefaults.filterChipColors(
              selectedContainerColor = PlusmarkNavy,
              selectedLabelColor = Color.White
            )
          )
        }
      }
    }

    LazyColumn(
      modifier = Modifier.fillMaxSize(),
      contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(9.dp)
    ) {
      error?.let { msg ->
        item {
          Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF1F2))) {
            Text(msg, modifier = Modifier.padding(12.dp), color = PlusmarkRose, fontSize = 12.sp)
          }
        }
      }

      if (rows.isEmpty() && !loading) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(
              modifier = Modifier.fillMaxWidth().padding(24.dp),
              horizontalAlignment = Alignment.CenterHorizontally,
              verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
              Text("No orders match", fontWeight = FontWeight.Bold, color = PlusmarkInk, fontSize = 14.sp)
              Text("Clear search or tap All to view every order.", color = PlusmarkMuted, fontSize = 12.sp)
            }
          }
        }
      }

      items(rows, key = { it.id }) { row ->
        CompactOrderCard(
          row = row,
          busy = busyOrderId == row.id,
          onOpen = { onOpenOrder(row.id) },
          onQuickStage = { next, lbl -> advanceStage(row.id, next, lbl) }
        )
      }

      if (rows.size < totalCount) {
        item {
          OutlinedButton(
            onClick = { fetch(offset = rows.size, append = true) },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(42.dp),
            shape = RoundedCornerShape(999.dp)
          ) {
            Text(
              "See more orders (${totalCount - rows.size} left)",
              color = PlusmarkNavy,
              fontWeight = FontWeight.SemiBold,
              fontSize = 12.sp
            )
          }
        }
      }

      item { Spacer(modifier = Modifier.height(8.dp)) }
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CompactOrderCard(
  row: OrderListRow,
  busy: Boolean,
  onOpen: () -> Unit,
  onQuickStage: (String, String) -> Unit
) {
  val nextSteps = when (row.status) {
    "placed", "confirmed" -> listOf("ready_to_pack" to "To pack", "ready_to_dispatch" to "Ready")
    "ready_to_pack" -> listOf("packed" to "Mark packed", "ready_to_dispatch" to "Ready")
    "packed", "processing" -> listOf("ready_to_dispatch" to "Ready")
    else -> emptyList()
  }

  Card(
    modifier = Modifier.fillMaxWidth().clickable(onClick = onOpen),
    shape = RoundedCornerShape(14.dp),
    colors = CardDefaults.cardColors(containerColor = PlusmarkCard)
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
          Text(row.orderNumber, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, color = PlusmarkInk, maxLines = 1)
          Text(formatAdminTime(row.placedAt), fontSize = 10.sp, color = PlusmarkMuted, maxLines = 1)
        }
        Text(formatInr(row.totalInr), fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, color = PlusmarkNavy, maxLines = 1)
      }

      FlowRow(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
      ) {
        StatusPill(row.status)
        PaymentBadge(row.paymentStatus, row.paymentMethod)
        if (!row.trackingNumber.isNullOrBlank()) {
          CompactTag("AWB ${row.trackingNumber}", Color(0xFFE8EEF8), PlusmarkNavy)
        }
      }

      if (!row.needsAttention.isNullOrBlank()) {
        Text(
          text = "⚠ ${row.needsAttention}",
          fontSize = 11.sp,
          fontWeight = FontWeight.SemiBold,
          color = PlusmarkAmber,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFFFEF3C7), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 5.dp)
        )
      }

      Text(
        text = listOfNotNull(
          row.customerName?.takeIf { it.isNotBlank() } ?: row.email,
          row.city.takeIf { it.isNotBlank() }
        ).joinToString(" · "),
        fontSize = 12.sp,
        color = PlusmarkMuted,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
      )

      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Text(
          text = if (row.items.isNotBlank()) "${row.units}× · ${row.items}" else "${row.units} item(s)",
          fontSize = 11.sp,
          color = PlusmarkInk,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier.weight(1f).padding(end = 8.dp)
        )
        Text("Details →", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PlusmarkNavy, maxLines = 1)
      }

      if (nextSteps.isNotEmpty()) {
        FlowRow(
          horizontalArrangement = Arrangement.spacedBy(8.dp),
          verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
          nextSteps.forEachIndexed { idx, (target, label) ->
            if (idx == 0) {
              Button(
                onClick = { onQuickStage(target, label) },
                enabled = !busy,
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                modifier = Modifier.height(32.dp)
              ) {
                Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
              }
            } else {
              OutlinedButton(
                onClick = { onQuickStage(target, label) },
                enabled = !busy,
                shape = RoundedCornerShape(999.dp),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                modifier = Modifier.height(32.dp)
              ) {
                Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkNavy, maxLines = 1)
              }
            }
          }
        }
      }
    }
  }
}
