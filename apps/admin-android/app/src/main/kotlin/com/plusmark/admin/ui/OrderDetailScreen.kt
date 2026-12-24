package com.plusmark.admin.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.core.content.FileProvider
import com.plusmark.admin.R
import com.plusmark.admin.data.AdminSessionRunner
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.OrderFullDetail
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.formatAdminTime
import com.plusmark.admin.data.formatInr
import com.plusmark.admin.ui.theme.PlusmarkAmber
import com.plusmark.admin.ui.theme.PlusmarkBorder
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkGreen
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File

private val NEXT_STATUSES: Map<String, List<String>> = mapOf(
  "placed" to listOf("confirmed", "ready_to_pack", "packed", "ready_to_dispatch", "cancelled"),
  "payment_pending" to listOf("cancelled"),
  "payment_failed" to listOf("cancelled"),
  "confirmed" to listOf("ready_to_pack", "packed", "ready_to_dispatch", "cancelled"),
  "ready_to_pack" to listOf("packed", "ready_to_dispatch", "cancelled"),
  "packed" to listOf("ready_to_dispatch", "cancelled"),
  "processing" to listOf("packed", "ready_to_dispatch", "cancelled"),
  "ready_to_dispatch" to listOf("cancelled"),
  "dispatched" to listOf("cancelled")
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OrderDetailScreen(
  prefs: AlertPreferences,
  orderId: String,
  onBack: () -> Unit,
  onAuthLost: () -> Unit
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val api = remember { SupabaseAdminApi() }

  var detail by remember { mutableStateOf<OrderFullDetail?>(null) }
  var loading by remember { mutableStateOf(true) }
  var busy by remember { mutableStateOf(false) }
  var error by remember { mutableStateOf<String?>(null) }
  var notesDraft by remember { mutableStateOf("") }
  var cancelConfirmOpen by remember { mutableStateOf(false) }
  var showAllItemsSheet by remember { mutableStateOf(false) }
  var showBillingSheet by remember { mutableStateOf(false) }
  var showCourierPicker by remember { mutableStateOf(false) }
  var loadingRates by remember { mutableStateOf(false) }
  var courierQuotes by remember { mutableStateOf<List<JSONObject>>(emptyList()) }
  var ratesError by remember { mutableStateOf<String?>(null) }
  var tick by remember { mutableIntStateOf(0) }

  LaunchedEffect(orderId, tick) {
    loading = true
    error = null
    val res = withContext(Dispatchers.IO) {
      AdminSessionRunner.execute(prefs, api) { api.getOrderDetail(it, orderId) }
    }
    when (res) {
      is ApiResponse.Success -> {
        detail = res.value
        notesDraft = res.value.adminNotes
      }
      is ApiResponse.HttpError -> {
        if (res.code == 401) { onAuthLost(); return@LaunchedEffect }
        error = res.message
      }
      is ApiResponse.NetworkError -> error = res.message
    }
    loading = false
  }

  fun runAction(successMessage: String, block: (String) -> ApiResponse<*>) {
    busy = true
    scope.launch {
      val res = withContext(Dispatchers.IO) { AdminSessionRunner.execute(prefs, api, block) }
      busy = false
      when (res) {
        is ApiResponse.Success -> {
          Toast.makeText(context, successMessage, Toast.LENGTH_SHORT).show()
          tick += 1
        }
        is ApiResponse.HttpError -> Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
        is ApiResponse.NetworkError -> Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
      }
    }
  }

  fun openCourierPicker() {
    val o = detail ?: return
    showCourierPicker = true
    loadingRates = true
    ratesError = null
    courierQuotes = emptyList()
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        AdminSessionRunner.execute(prefs, api) { token ->
          api.callAdminApi(token, "/api/admin/logistics/rates", JSONObject().put("orderId", o.id))
        }
      }
      loadingRates = false
      when (res) {
        is ApiResponse.Success -> {
          val arr = runCatching { JSONObject(res.value).optJSONArray("quotes") }.getOrNull()
          val list = buildList {
            if (arr != null) {
              for (i in 0 until arr.length()) {
                arr.optJSONObject(i)?.let { add(it) }
              }
            }
          }
          courierQuotes = list
          if (list.isEmpty()) ratesError = "No serviceable couriers found for this PIN code."
        }
        is ApiResponse.HttpError -> ratesError = res.message
        is ApiResponse.NetworkError -> ratesError = res.message
      }
    }
  }

  fun openInvoice() {
    val o = detail ?: return
    busy = true
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        AdminSessionRunner.execute(prefs, api) { api.downloadInvoicePdf(it, o.id) }
      }
      busy = false
      when (res) {
        is ApiResponse.Success -> {
          runCatching {
            val dir = File(context.cacheDir, "invoices").apply { mkdirs() }
            val file = File(dir, "${o.orderNumber}.pdf")
            file.writeBytes(res.value)
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
              setDataAndType(uri, "application/pdf")
              addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(intent)
          }.onFailure {
            Toast.makeText(context, "No PDF viewer installed on this phone.", Toast.LENGTH_LONG).show()
          }
        }
        is ApiResponse.HttpError -> Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
        is ApiResponse.NetworkError -> Toast.makeText(context, res.message, Toast.LENGTH_LONG).show()
      }
    }
  }

  Column(modifier = Modifier.fillMaxSize().background(PlusmarkSurface)) {
    CompactTopBar(
      title = detail?.orderNumber ?: "Order",
      subtitle = detail?.let { formatAdminTime(it.placedAt) },
      loading = loading || busy,
      onRefresh = { tick += 1 },
      leading = {
        IconButton(onClick = onBack, modifier = Modifier.size(40.dp)) {
          Icon(
            painter = painterResource(R.drawable.ic_arrow_back),
            contentDescription = "Back",
            tint = PlusmarkInk,
            modifier = Modifier.size(20.dp)
          )
        }
      }
    )

    if (loading && detail == null) {
      Column(
        modifier = Modifier.fillMaxSize().navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
      ) {
        CircularProgressIndicator(color = PlusmarkNavy)
      }
      return
    }

    val o = detail
    if (o == null) {
      Text(
        error ?: "Could not load order.",
        modifier = Modifier.padding(20.dp).navigationBarsPadding(),
        color = PlusmarkRose,
        fontSize = 14.sp
      )
      return
    }

    val activeShipments = o.shipments.filter { it.status !in listOf("delivered", "failed", "returned") }
    val billingDiffers = o.billingAddressText != "—" && o.billingAddressText != o.shippingAddressText

    LazyColumn(
      modifier = Modifier.fillMaxSize().navigationBarsPadding().imePadding(),
      contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
      // Compact Summary Header
      item {
        Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
          Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically
            ) {
              FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.weight(1f).padding(end = 8.dp)
              ) {
                StatusPill(o.status)
                PaymentBadge(o.paymentStatus, o.paymentMethod)
              }
              Text(formatInr(o.totalInr), fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = PlusmarkNavy)
            }
            FlowRow(
              horizontalArrangement = Arrangement.spacedBy(8.dp),
              verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
              CopyValueChip(context, "Order number", o.orderNumber, o.orderNumber)
              if (!o.invoiceNumber.isNullOrBlank()) {
                CopyValueChip(context, "Invoice number", o.invoiceNumber, o.invoiceNumber)
              }
              if (!o.invoiceNumber.isNullOrBlank() || o.status == "cancelled") {
                OutlinedButton(
                  onClick = { openInvoice() },
                  enabled = !busy,
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(30.dp)
                ) {
                  Text(
                    if (o.status == "cancelled") "Cancelled Bill PDF" else "Invoice PDF",
                    color = if (o.status == "cancelled") PlusmarkRose else PlusmarkNavy,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 11.sp
                  )
                }
              }
            }
          }
        }
      }

      // Needs attention / RTO banner
      if (!o.needsAttention.isNullOrBlank() || (o.status == "cancelled" && (!o.stockReleased || activeShipments.isNotEmpty()))) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF3C7))) {
            Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Text(
                text = "⚠ ${o.needsAttention ?: "Cancelled in transit — send RTO signal & restock when returned."}",
                color = PlusmarkAmber,
                fontWeight = FontWeight.SemiBold,
                fontSize = 12.sp
              )
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (o.status == "cancelled" && activeShipments.isNotEmpty()) {
                  Button(
                    onClick = {
                      runAction("RTO signal sent") { token ->
                        api.callEdgeFunction(
                          token,
                          "logistics-rto",
                          JSONObject().put("order_id", o.id).put("reason", "Cancelled in transit")
                        )
                      }
                    },
                    enabled = !busy,
                    shape = RoundedCornerShape(999.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    modifier = Modifier.height(32.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
                  ) { Text("Send RTO Signal", fontSize = 11.sp) }
                }
                if (o.status == "cancelled" && !o.stockReleased) {
                  OutlinedButton(
                    onClick = { runAction("Restocked!") { api.confirmRtoRestock(it, o.id) } },
                    enabled = !busy,
                    shape = RoundedCornerShape(999.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    modifier = Modifier.height(32.dp)
                  ) { Text("Confirm RTO Restock", fontSize = 11.sp, color = PlusmarkNavy) }
                }
                if (!o.needsAttention.isNullOrBlank()) {
                  OutlinedButton(
                    onClick = { runAction("Marked handled") { api.resolveAttention(it, o.id) } },
                    enabled = !busy,
                    shape = RoundedCornerShape(999.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    modifier = Modifier.height(32.dp)
                  ) { Text("Mark handled", fontSize = 11.sp, color = PlusmarkInk) }
                }
              }
            }
          }
        }
      }

      // Stage actions
      val actions = NEXT_STATUSES[o.status].orEmpty()
      if (actions.isNotEmpty()) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Text("Update Status", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PlusmarkInk)
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                actions.forEach { target ->
                  val isCancel = target == "cancelled"
                  val label = target.replace('_', ' ').replaceFirstChar { it.uppercase() }
                  if (isCancel) {
                    OutlinedButton(
                      onClick = { cancelConfirmOpen = true },
                      enabled = !busy,
                      shape = RoundedCornerShape(999.dp),
                      contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                      modifier = Modifier.height(32.dp)
                    ) { Text("Cancel order", color = PlusmarkRose, fontWeight = FontWeight.SemiBold, fontSize = 11.sp) }
                  } else {
                    Button(
                      onClick = {
                        runAction("Moved to $label") { token ->
                          val r = api.updateOrderStatus(token, o.id, target, notify = target == "packed")
                          if (r is ApiResponse.Success && (target == "packed" || target == "ready_to_dispatch")) {
                            api.callAdminApi(
                              token,
                              "/api/admin/logistics/auto-dispatch",
                              JSONObject().put("orderId", o.id).put("forceImmediate", false)
                            )
                          }
                          r
                        }
                      },
                      enabled = !busy,
                      shape = RoundedCornerShape(999.dp),
                      contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                      modifier = Modifier.height(32.dp),
                      colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
                    ) { Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                  }
                }
              }
            }
          }
        }
      }

      // 3-Option Delivery Partner Card unlocked at Packed
      val hasActiveAwb = o.shipments.any { !it.trackingNumber.isNullOrBlank() && it.status != "failed" }
      val dispatchUnlocked = o.status in listOf("packed", "ready_to_dispatch", "processing")
      if (dispatchUnlocked && !hasActiveAwb) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Text("Assign Delivery Partner (Shiprocket)", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PlusmarkInk)
              Text(
                "Order is packed — auto-assign a courier, pick one here, or push order only to Shiprocket.",
                fontSize = 11.sp,
                color = PlusmarkMuted
              )
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Button(
                  onClick = {
                    runAction("Shiprocket auto-assign triggered") { token ->
                      api.callAdminApi(
                        token,
                        "/api/admin/logistics/auto-dispatch",
                        JSONObject().put("orderId", o.id).put("forceImmediate", true)
                      )
                    }
                  },
                  enabled = !busy,
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(34.dp),
                  colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
                ) { Text("Auto-Assign Courier", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }

                OutlinedButton(
                  onClick = { openCourierPicker() },
                  enabled = !busy,
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(34.dp)
                ) { Text("Choose Courier Here", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkNavy) }

                OutlinedButton(
                  onClick = {
                    runAction("Sent to Shiprocket Orders tab") { token ->
                      api.callAdminApi(
                        token,
                        "/api/admin/logistics/book",
                        JSONObject().put("orderId", o.id).put("provider", "shiprocket").put("orderOnly", true)
                      )
                    }
                  },
                  enabled = !busy,
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(34.dp)
                ) { Text("Send to Shiprocket", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkInk) }
              }
            }
          }
        }
      }

      // Customer & Delivery
      item {
        Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
          Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionHeader(
              title = "Customer & Delivery",
              actionLabel = if (billingDiffers) "See billing" else null,
              onAction = if (billingDiffers) ({ showBillingSheet = true }) else null
            )
            Text(o.customerName ?: o.email, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = PlusmarkInk)
            Text(
              listOfNotNull(o.phone.takeIf { it.isNotBlank() }, o.email.takeIf { it.isNotBlank() }).joinToString(" · "),
              fontSize = 12.sp,
              color = PlusmarkMuted
            )
            if (o.phone.isNotBlank()) {
              FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.padding(top = 2.dp)
              ) {
                OutlinedButton(
                  onClick = {
                    val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${o.phone}"))
                    try { context.startActivity(intent) } catch (_: ActivityNotFoundException) {}
                  },
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(32.dp)
                ) {
                  Icon(painter = painterResource(R.drawable.ic_phone), contentDescription = null, modifier = Modifier.size(14.dp), tint = PlusmarkNavy)
                  Spacer(modifier = Modifier.size(5.dp))
                  Text("Call", fontSize = 11.sp, color = PlusmarkNavy)
                }
                OutlinedButton(
                  onClick = {
                    val cleanPhone = o.phone.filter { it.isDigit() }.takeLast(10)
                    val msg = Uri.encode("Hello regarding Plusmark order ${o.orderNumber}.")
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/91$cleanPhone?text=$msg"))
                    try { context.startActivity(intent) } catch (_: ActivityNotFoundException) {}
                  },
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(32.dp)
                ) {
                  Text("WhatsApp", fontSize = 11.sp, color = PlusmarkGreen, fontWeight = FontWeight.SemiBold)
                }
                CopyValueChip(context, "Phone", o.phone, "Phone")
              }
            }
            HorizontalDivider(color = PlusmarkBorder, modifier = Modifier.padding(vertical = 2.dp))
            Text(o.shippingAddressText, fontSize = 12.sp, color = PlusmarkInk, lineHeight = 17.sp)
            if (!o.gstin.isNullOrBlank()) {
              Text(
                "B2B GSTIN: ${o.gstin}${if (!o.businessName.isNullOrBlank()) " · ${o.businessName}" else ""}",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = PlusmarkNavy
              )
            }
            if (!o.customerNote.isNullOrBlank()) {
              Text(
                "Customer note: ${o.customerNote}",
                fontSize = 11.sp,
                color = PlusmarkInk,
                modifier = Modifier
                  .fillMaxWidth()
                  .background(Color(0xFFF8FAFC), RoundedCornerShape(8.dp))
                  .padding(8.dp)
              )
            }
          }
        }
      }

      // Items & Totals (shows compact 3 rows + "See all (N)" for full GST/discount/SKU breakdown)
      item {
        Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
          Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionHeader(
              title = "Items",
              count = o.items.sumOf { it.quantity },
              actionLabel = "See all (${o.items.size})",
              onAction = { showAllItemsSheet = true }
            )
            o.items.take(3).forEach { item ->
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                  Text(item.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
                  Text(
                    listOfNotNull(item.variantLabel, "Qty ${item.quantity}").joinToString(" · "),
                    fontSize = 11.sp,
                    color = PlusmarkMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                  )
                }
                Text(formatInr(item.lineTotalInr), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PlusmarkInk)
              }
            }
            if (o.items.size > 3) {
              Text("+${o.items.size - 3} more item(s) — tap See all for SKUs & GST breakup.", fontSize = 11.sp, color = PlusmarkMuted)
            }
            HorizontalDivider(color = PlusmarkBorder)
            TotalRow("Subtotal", formatInr(o.subtotalInr))
            if (o.discountInr > 0) TotalRow("Discount", "−${formatInr(o.discountInr)}")
            TotalRow("Included GST", formatInr(o.gstInr))
            TotalRow("Shipping", formatInr(o.shippingInr))
            TotalRow("Total", formatInr(o.totalInr), bold = true)
            if (o.refundedInr > 0) TotalRow("Refunded", formatInr(o.refundedInr), accent = PlusmarkRose)
          }
        }
      }

      // Payments (previously fetched and silently dropped!)
      if (o.payments.isNotEmpty()) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              SectionHeader(title = "Payments", count = o.payments.size)
              o.payments.forEach { pm ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                  Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                  ) {
                    Text(
                      "${pm.provider.replaceFirstChar { it.uppercase() }}${if (!pm.method.isNullOrBlank()) " · ${pm.method}" else ""}",
                      fontWeight = FontWeight.SemiBold,
                      fontSize = 12.sp,
                      color = PlusmarkInk
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                      Text(formatInr(pm.amountInr), fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PlusmarkNavy)
                      StatusPill(pm.status)
                    }
                  }
                  FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (!pm.reference.isNullOrBlank()) {
                      CopyValueChip(context, "Payment ID", pm.reference, pm.reference)
                    }
                    if (pm.createdAt.isNotBlank()) {
                      Text(formatAdminTime(pm.createdAt), fontSize = 10.sp, color = PlusmarkMuted)
                    }
                  }
                }
              }
            }
          }
        }
      }

      // Refunds
      if (o.refunds.isNotEmpty()) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
              SectionHeader(title = "Refunds", count = o.refunds.size)
              o.refunds.forEach { r ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(formatInr(r.amountInr), fontWeight = FontWeight.Bold, fontSize = 14.sp, color = PlusmarkInk)
                    StatusPill(r.status)
                  }
                  if (!r.reason.isNullOrBlank()) Text(r.reason, fontSize = 12.sp, color = PlusmarkMuted)
                  FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (!r.providerRefundId.isNullOrBlank()) {
                      CopyValueChip(context, "Refund ID", r.providerRefundId, r.providerRefundId)
                    }
                    if (r.createdAt.isNotBlank()) {
                      Text(formatAdminTime(r.createdAt), fontSize = 10.sp, color = PlusmarkMuted)
                    }
                  }
                  if (!r.error.isNullOrBlank()) Text("Error: ${r.error}", fontSize = 11.sp, color = PlusmarkRose)
                  if (r.status == "pending" || r.status == "failed") {
                    Button(
                      onClick = {
                        runAction("Refund sent to Razorpay!") { token ->
                          api.callEdgeFunction(token, "admin-refund", JSONObject().put("refund_id", r.id))
                        }
                      },
                      enabled = !busy,
                      shape = RoundedCornerShape(999.dp),
                      contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                      modifier = Modifier.height(32.dp),
                      colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
                    ) { Text("Process Razorpay Refund", fontSize = 11.sp) }
                  }
                }
              }
            }
          }
        }
      }

      // Shipments
      if (o.shipments.isNotEmpty()) {
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              SectionHeader(title = "Shipments", count = o.shipments.size)
              o.shipments.forEach { sh ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(sh.carrierName ?: "Courier", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = PlusmarkInk)
                    StatusPill(sh.status)
                  }
                  FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (!sh.trackingNumber.isNullOrBlank()) {
                      CopyValueChip(context, "AWB", sh.trackingNumber, "AWB ${sh.trackingNumber}")
                    }
                    if (!sh.trackingUrl.isNullOrBlank()) {
                      OutlinedButton(
                        onClick = {
                          val intent = Intent(Intent.ACTION_VIEW, Uri.parse(sh.trackingUrl))
                          try { context.startActivity(intent) } catch (_: ActivityNotFoundException) {}
                        },
                        shape = RoundedCornerShape(999.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                        modifier = Modifier.height(28.dp)
                      ) { Text("Track →", fontSize = 10.sp, color = PlusmarkNavy, fontWeight = FontWeight.SemiBold) }
                    }
                  }
                }
              }
            }
          }
        }
      }

      // Team notes
      item {
        Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
          Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Internal Team Notes", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PlusmarkInk)
            OutlinedTextField(
              value = notesDraft,
              onValueChange = { notesDraft = it },
              minLines = 2,
              modifier = Modifier.fillMaxWidth(),
              shape = RoundedCornerShape(12.dp)
            )
            OutlinedButton(
              onClick = { runAction("Notes saved") { api.saveOrderNotes(it, o.id, notesDraft) } },
              enabled = !busy,
              shape = RoundedCornerShape(999.dp),
              contentPadding = PaddingValues(horizontal = 14.dp, vertical = 4.dp),
              modifier = Modifier.height(34.dp)
            ) { Text("Save notes", color = PlusmarkNavy, fontWeight = FontWeight.SemiBold, fontSize = 12.sp) }
          }
        }
      }

      item { Spacer(modifier = Modifier.height(12.dp)) }
    }
  }

  if (showAllItemsSheet && detail != null) {
    val o = detail!!
    SeeAllSheet(
      title = "All Order Items",
      subtitle = "${o.orderNumber} · ${o.items.sumOf { it.quantity }} units",
      onDismiss = { showAllItemsSheet = false }
    ) {
      LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
        items(o.items, key = { it.id }) { item ->
          Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkSurface)) {
            Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(item.name, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PlusmarkInk, modifier = Modifier.weight(1f).padding(end = 8.dp))
                Text(formatInr(item.lineTotalInr), fontWeight = FontWeight.ExtraBold, fontSize = 13.sp, color = PlusmarkNavy)
              }
              if (!item.variantLabel.isNullOrBlank()) {
                Text(item.variantLabel, fontSize = 11.sp, color = PlusmarkMuted)
              }
              FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (!item.sku.isNullOrBlank()) CopyValueChip(context, "SKU", item.sku, item.sku)
                CompactTag("Qty ${item.quantity}", Color(0xFFE8EEF8), PlusmarkNavy)
                CompactTag("Unit ${formatInr(item.unitPriceInr)}", Color(0xFFF1F5F9), PlusmarkInk)
                if (item.discountInr > 0) CompactTag("Disc −${formatInr(item.discountInr)}", Color(0xFFD1FAE5), PlusmarkGreen)
                if (item.gstInr > 0) CompactTag("GST ${formatInr(item.gstInr)}", Color(0xFFF1F5F9), PlusmarkMuted)
              }
            }
          }
        }
      }
    }
  }

  if (showCourierPicker && detail != null) {
    val o = detail!!
    SeeAllSheet(
      title = "Choose Delivery Partner",
      subtitle = "Live rates for ${o.orderNumber}",
      onDismiss = { showCourierPicker = false }
    ) {
      if (loadingRates) {
        Row(
          modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
          horizontalArrangement = Arrangement.Center
        ) {
          CircularProgressIndicator(color = PlusmarkNavy)
        }
      } else if (!ratesError.isNullOrBlank()) {
        Text(ratesError!!, color = PlusmarkRose, fontSize = 12.sp, modifier = Modifier.padding(bottom = 18.dp))
      } else {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(courierQuotes.size) { idx ->
            val qObj = courierQuotes[idx]
            val provider = qObj.optString("provider", "shiprocket")
            val courierCode = qObj.optString("courierCode")
            val courierName = qObj.optString("courierName", "Courier")
            val serviceName = qObj.optString("serviceName")
            val rateInr = qObj.optDouble("rateInr", 0.0)
            val estDays = qObj.optInt("estimatedDays", 0)
            Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkSurface)) {
              Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
              ) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                  Text(courierName, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PlusmarkInk)
                  Text(
                    listOfNotNull(serviceName.takeIf { it.isNotBlank() }, if (estDays > 0) "${estDays}d ETA" else null).joinToString(" · "),
                    fontSize = 11.sp,
                    color = PlusmarkMuted
                  )
                }
                Button(
                  onClick = {
                    showCourierPicker = false
                    runAction("Booked $courierName") { token ->
                      api.callAdminApi(
                        token,
                        "/api/admin/logistics/book",
                        JSONObject()
                          .put("orderId", o.id)
                          .put("provider", provider)
                          .put("courierCode", courierCode)
                          .put("serviceName", serviceName)
                          .put("schedulePickup", true)
                      )
                    }
                  },
                  enabled = !busy,
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(32.dp),
                  colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
                ) {
                  Text(formatInr(rateInr), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
              }
            }
          }
        }
      }
    }
  }

  if (showBillingSheet && detail != null) {
    val o = detail!!
    SeeAllSheet(
      title = "Billing & Delivery Addresses",
      subtitle = o.orderNumber,
      onDismiss = { showBillingSheet = false }
    ) {
      Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.padding(bottom = 18.dp)) {
        Text("Delivery Address", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = PlusmarkNavy)
        Text(o.shippingAddressText, fontSize = 13.sp, color = PlusmarkInk, lineHeight = 19.sp)
        HorizontalDivider(color = PlusmarkBorder)
        Text("Billing Address", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = PlusmarkNavy)
        Text(o.billingAddressText, fontSize = 13.sp, color = PlusmarkInk, lineHeight = 19.sp)
        if (!o.gstin.isNullOrBlank()) {
          Text("GSTIN: ${o.gstin}${if (!o.businessName.isNullOrBlank()) " · ${o.businessName}" else ""}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkNavy)
        }
      }
    }
  }

  if (cancelConfirmOpen && detail != null) {
    val o = detail!!
    AlertDialog(
      onDismissRequest = { cancelConfirmOpen = false },
      title = { Text("Cancel ${o.orderNumber}?") },
      text = {
        Text(
          "This cancels the order and releases reserved stock. For paid orders, any configured cancellation fee is deducted server-side, and Razorpay auto-refund fires automatically when Auto-refund is ON."
        )
      },
      confirmButton = {
        Button(
          onClick = {
            cancelConfirmOpen = false
            runAction("Order cancelled") { token ->
              val res = api.updateOrderStatus(token, o.id, "cancelled", "Cancelled by admin (Android)", true)
              if (res is ApiResponse.Success && o.paymentStatus == "paid") {
                api.callEdgeFunction(token, "auto-refund", JSONObject().put("order_id", o.id))
              }
              res
            }
          },
          colors = ButtonDefaults.buttonColors(containerColor = PlusmarkRose)
        ) { Text("Confirm cancel") }
      },
      dismissButton = {
        TextButton(onClick = { cancelConfirmOpen = false }) { Text("Keep order") }
      }
    )
  }
}

@Composable
private fun TotalRow(label: String, value: String, bold: Boolean = false, accent: Color? = null) {
  Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
    Text(label, fontSize = if (bold) 13.sp else 12.sp, fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal, color = if (bold) PlusmarkInk else PlusmarkMuted)
    Text(value, fontSize = if (bold) 14.sp else 12.sp, fontWeight = if (bold) FontWeight.ExtraBold else FontWeight.SemiBold, color = accent ?: PlusmarkInk)
  }
}
