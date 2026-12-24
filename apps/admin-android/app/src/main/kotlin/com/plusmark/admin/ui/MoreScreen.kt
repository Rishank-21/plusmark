package com.plusmark.admin.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.data.AdminConfig
import com.plusmark.admin.data.AdminSessionRunner
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.CancelRefundPolicy
import com.plusmark.admin.data.CancellationChargeRule
import com.plusmark.admin.data.LowStockRow
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.formatDecimalInput
import com.plusmark.admin.ui.theme.PlusmarkBorder
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkOrange
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val STAGE_CHOICES = listOf(
  "all" to "Any stage",
  "placed" to "Order placed",
  "confirmed" to "Confirmed",
  "ready_to_pack" to "Ready to pack",
  "packed" to "Packed",
  "ready_to_dispatch" to "Ready to dispatch",
  "dispatched" to "Dispatched (RTO)"
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MoreScreen(
  prefs: AlertPreferences,
  openLowStockTrigger: Int = 0,
  onSignOut: () -> Unit,
  onAuthLost: () -> Unit
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val api = remember { SupabaseAdminApi() }

  var codEnabled by remember { mutableStateOf(false) }
  var policy by remember { mutableStateOf(CancelRefundPolicy()) }
  var lowStock by remember { mutableStateOf<List<LowStockRow>>(emptyList()) }
  var loading by remember { mutableStateOf(true) }
  var saving by remember { mutableStateOf(false) }
  var error by remember { mutableStateOf<String?>(null) }
  var showAllLowStock by remember { mutableStateOf(false) }
  var tick by remember { mutableIntStateOf(0) }

  LaunchedEffect(openLowStockTrigger) {
    if (openLowStockTrigger > 0) showAllLowStock = true
  }

  LaunchedEffect(tick) {
    loading = true
    error = null
    val (polRes, codRes, stockRes) = withContext(Dispatchers.IO) {
      val p = AdminSessionRunner.execute(prefs, api) { api.fetchCancelPolicy(it) }
      val c = AdminSessionRunner.execute(prefs, api) { api.fetchCodEnabled(it) }
      val s = AdminSessionRunner.execute(prefs, api) { api.fetchLowStock(it) }
      Triple(p, c, s)
    }
    if ((polRes is ApiResponse.HttpError && polRes.code == 401) ||
      (codRes is ApiResponse.HttpError && codRes.code == 401)
    ) {
      onAuthLost()
      return@LaunchedEffect
    }
    val errs = mutableListOf<String>()
    when (polRes) {
      is ApiResponse.Success -> policy = polRes.value
      is ApiResponse.HttpError -> errs.add("Policy: ${polRes.message}")
      is ApiResponse.NetworkError -> errs.add("Policy: ${polRes.message}")
    }
    when (codRes) {
      is ApiResponse.Success -> codEnabled = codRes.value
      is ApiResponse.HttpError -> errs.add("COD: ${codRes.message}")
      is ApiResponse.NetworkError -> errs.add("COD: ${codRes.message}")
    }
    when (stockRes) {
      is ApiResponse.Success -> lowStock = stockRes.value
      is ApiResponse.HttpError -> errs.add("Stock: ${stockRes.message}")
      is ApiResponse.NetworkError -> errs.add("Stock: ${stockRes.message}")
    }
    error = errs.takeIf { it.isNotEmpty() }?.joinToString("\n")
    loading = false
  }

  fun saveSettings() {
    saving = true
    scope.launch {
      val (pRes, cRes) = withContext(Dispatchers.IO) {
        val p = AdminSessionRunner.execute(prefs, api) { api.saveCancelPolicy(it, policy) }
        val c = AdminSessionRunner.execute(prefs, api) { api.saveCodEnabled(it, codEnabled) }
        p to c
      }
      saving = false
      if (pRes is ApiResponse.Success && cRes is ApiResponse.Success) {
        Toast.makeText(context, "Settings saved live!", Toast.LENGTH_SHORT).show()
      } else {
        val msg = (pRes as? ApiResponse.HttpError)?.message
          ?: (cRes as? ApiResponse.HttpError)?.message
          ?: "Could not save settings."
        Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
      }
    }
  }

  Column(modifier = Modifier.fillMaxSize().background(PlusmarkSurface)) {
    CompactTopBar(
      title = "Settings & Tools",
      subtitle = "Store controls synced to Supabase",
      loading = loading,
      onRefresh = { tick += 1 }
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

      if (loading && lowStock.isEmpty()) {
        item {
          Row(modifier = Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.Center) {
            CircularProgressIndicator(color = PlusmarkNavy)
          }
        }
      } else {
        // Low Stock SKUs first-class compact preview + See all (N)
        item {
          Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
              SectionHeader(
                title = "Low Stock SKUs",
                count = lowStock.size,
                actionLabel = if (lowStock.isNotEmpty()) "See all (${lowStock.size})" else null,
                onAction = if (lowStock.isNotEmpty()) ({ showAllLowStock = true }) else null
              )
              if (lowStock.isEmpty()) {
                Text("All tracked SKUs are above threshold.", fontSize = 12.sp, color = PlusmarkMuted)
              } else {
                lowStock.take(5).forEach { row -> LowStockRowView(row) }
              }
            }
          }
        }

        // Cancel, Refunds & COD
        item {
          Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
              Text("Cancel, Refunds & Payments", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = PlusmarkInk)

              SettingSwitchRow(
                title = "Auto-refund via Razorpay",
                subtitle = "ON = auto-refund · OFF = manual review",
                checked = policy.autoRefundOnCancel,
                onCheckedChange = { policy = policy.copy(autoRefundOnCancel = it) }
              )
              HorizontalDivider(color = PlusmarkBorder)
              SettingSwitchRow(
                title = "Online customer cancel",
                subtitle = "Allow buyers to cancel from their account.",
                checked = policy.customerCancelEnabled,
                onCheckedChange = { policy = policy.copy(customerCancelEnabled = it) }
              )
              HorizontalDivider(color = PlusmarkBorder)
              SettingSwitchRow(
                title = "Cancel after packed / dispatched",
                subtitle = "Triggers RTO request to courier.",
                checked = policy.allowCancelAfterDispatch,
                onCheckedChange = { policy = policy.copy(allowCancelAfterDispatch = it) }
              )
              HorizontalDivider(color = PlusmarkBorder)
              SettingSwitchRow(
                title = "Cash on Delivery (COD)",
                subtitle = "OFF = Razorpay prepaid only.",
                checked = codEnabled,
                onCheckedChange = { codEnabled = it }
              )
            }
          }
        }

        // Cancellation Charges
        item {
          Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
              ) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                  Text("Cancellation Charges", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = PlusmarkInk)
                  Text(
                    if (policy.charges.none { it.enabled }) "None active = 100% full refund" else "${policy.charges.count { it.enabled }} active rule(s)",
                    fontSize = 11.sp,
                    color = PlusmarkMuted
                  )
                }
                OutlinedButton(
                  onClick = {
                    val nextId = "chg-${System.currentTimeMillis()}"
                    policy = policy.copy(
                      charges = policy.charges + CancellationChargeRule(nextId, "Cancellation Fee", 0.0, "all", true)
                    )
                  },
                  shape = RoundedCornerShape(999.dp),
                  contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                  modifier = Modifier.height(32.dp)
                ) { Text("+ Add", color = PlusmarkNavy, fontWeight = FontWeight.Bold, fontSize = 11.sp) }
              }

              policy.charges.forEachIndexed { idx, rule ->
                ChargeRuleEditor(
                  rule = rule,
                  onChange = { updated ->
                    policy = policy.copy(
                      charges = policy.charges.mapIndexed { i, r -> if (i == idx) updated else r }
                    )
                  },
                  onDelete = {
                    policy = policy.copy(charges = policy.charges.filterIndexed { i, _ -> i != idx })
                  }
                )
              }

              Button(
                onClick = { saveSettings() },
                enabled = !saving,
                modifier = Modifier.fillMaxWidth().height(44.dp),
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
              ) {
                if (saving) {
                  CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                } else {
                  Text("Save Cancel & Payment Settings", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
              }
            }
          }
        }
      }

      // Account & Web Desk
      item {
        Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
          Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
              onClick = {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(AdminConfig.adminUrl("/admin/payments?tab=keys")))
                try { context.startActivity(intent) } catch (_: ActivityNotFoundException) {}
              },
              modifier = Modifier.fillMaxWidth().height(42.dp),
              shape = RoundedCornerShape(999.dp)
            ) {
              Text("Razorpay Keys (TOTP Secure)", color = PlusmarkNavy, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
            }
            OutlinedButton(
              onClick = {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(AdminConfig.adminUrl("/admin")))
                try { context.startActivity(intent) } catch (_: ActivityNotFoundException) {}
              },
              modifier = Modifier.fillMaxWidth().height(42.dp),
              shape = RoundedCornerShape(999.dp)
            ) {
              Text("Open Web Desk (Excel / SEO / Hero / Email)", color = PlusmarkNavy, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
            }
            Button(
              onClick = onSignOut,
              modifier = Modifier.fillMaxWidth().height(42.dp),
              shape = RoundedCornerShape(999.dp),
              colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFFE4E6), contentColor = PlusmarkRose)
            ) {
              Text("Sign Out", fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
          }
        }
      }

      item { Spacer(modifier = Modifier.height(10.dp)) }
    }
  }

  if (showAllLowStock) {
    SeeAllSheet(
      title = "All Low Stock SKUs",
      subtitle = "${lowStock.size} tracked variants at or below threshold",
      onDismiss = { showAllLowStock = false }
    ) {
      if (lowStock.isEmpty()) {
        Text("All tracked SKUs are stocked above threshold.", fontSize = 13.sp, color = PlusmarkMuted, modifier = Modifier.padding(bottom = 20.dp))
      } else {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(lowStock, key = { "${it.sku}|${it.variantLabel}" }) { row ->
            Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkSurface)) {
              Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                LowStockRowView(row, showThreshold = true)
              }
            }
          }
        }
      }
    }
  }
}

@Composable
private fun LowStockRowView(row: LowStockRow, showThreshold: Boolean = false) {
  Row(
    modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
    horizontalArrangement = Arrangement.SpaceBetween,
    verticalAlignment = Alignment.CenterVertically
  ) {
    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
      Text(row.productName.ifBlank { row.sku }, fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = PlusmarkInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
      Text(
        "${row.variantLabel} · ${row.sku}" + if (showThreshold) " (min ${row.threshold})" else "",
        fontSize = 10.sp,
        color = PlusmarkMuted,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
      )
    }
    CompactTag(
      text = "${row.stock} left",
      bg = if (row.stock <= 0) Color(0xFFFFE4E6) else Color(0xFFFFF7ED),
      fg = if (row.stock <= 0) PlusmarkRose else PlusmarkOrange
    )
  }
}

@Composable
private fun SettingSwitchRow(
  title: String,
  subtitle: String,
  checked: Boolean,
  onCheckedChange: (Boolean) -> Unit
) {
  Row(
    modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.SpaceBetween
  ) {
    Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
      Text(title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkInk)
      Text(subtitle, fontSize = 11.sp, color = PlusmarkMuted)
    }
    Switch(
      checked = checked,
      onCheckedChange = onCheckedChange,
      colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = PlusmarkNavy)
    )
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ChargeRuleEditor(
  rule: CancellationChargeRule,
  onChange: (CancellationChargeRule) -> Unit,
  onDelete: () -> Unit
) {
  var amtText by remember(rule.id) { mutableStateOf(formatDecimalInput(rule.amountInr)) }
  var menuOpen by remember { mutableStateOf(false) }
  val stageLabel = STAGE_CHOICES.find { it.first == rule.stage }?.second ?: "Any stage"

  Card(
    shape = RoundedCornerShape(12.dp),
    colors = CardDefaults.cardColors(containerColor = Color(0xFFF8FAFC))
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Checkbox(
          checked = rule.enabled,
          onCheckedChange = { onChange(rule.copy(enabled = it)) },
          modifier = Modifier.size(32.dp)
        )
        OutlinedTextField(
          value = rule.label,
          onValueChange = { onChange(rule.copy(label = it)) },
          label = { Text("Label", fontSize = 11.sp) },
          singleLine = true,
          modifier = Modifier.weight(1f)
        )
        TextButton(onClick = onDelete, contentPadding = PaddingValues(horizontal = 6.dp)) {
          Text("Del", color = PlusmarkRose, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        }
      }
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
          value = amtText,
          onValueChange = {
            amtText = it.filter { c -> c.isDigit() || c == '.' }
            onChange(rule.copy(amountInr = amtText.toDoubleOrNull() ?: 0.0))
          },
          label = { Text("₹ Fee", fontSize = 11.sp) },
          singleLine = true,
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          modifier = Modifier.weight(0.42f)
        )
        ExposedDropdownMenuBox(
          expanded = menuOpen,
          onExpandedChange = { menuOpen = !menuOpen },
          modifier = Modifier.weight(0.58f)
        ) {
          OutlinedTextField(
            value = stageLabel,
            onValueChange = {},
            readOnly = true,
            label = { Text("Stage", fontSize = 11.sp) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = menuOpen) },
            singleLine = true,
            modifier = Modifier.menuAnchor().fillMaxWidth()
          )
          ExposedDropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            STAGE_CHOICES.forEach { (key, label) ->
              DropdownMenuItem(
                text = { Text(label, fontSize = 13.sp) },
                onClick = {
                  onChange(rule.copy(stage = key))
                  menuOpen = false
                }
              )
            }
          }
        }
      }
    }
  }
}
