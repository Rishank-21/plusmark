package com.plusmark.admin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.data.ActiveCartSummary
import com.plusmark.admin.data.AdminSessionRunner
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.LiveStatsSnapshot
import com.plusmark.admin.data.MostCartedStat
import com.plusmark.admin.data.PurchasedProductStat
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.TrendingProductStat
import com.plusmark.admin.data.formatAdminTime
import com.plusmark.admin.data.formatInr
import com.plusmark.admin.ui.theme.PlusmarkBorder
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkGreen
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkOrange
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val LIVE_WINDOWS = listOf("15m" to "15M", "24h" to "24H", "7d" to "7D", "30d" to "30D")

private enum class LiveSheetType { TRENDING, CARTED, PURCHASED, ACTIVE_CARTS, WISHLISTED }

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LiveScreen(
  prefs: AlertPreferences,
  onAuthLost: () -> Unit
) {
  val context = LocalContext.current
  val api = remember { SupabaseAdminApi() }

  var window by remember { mutableStateOf("24h") }
  var stats by remember { mutableStateOf<LiveStatsSnapshot?>(null) }
  var loading by remember { mutableStateOf(true) }
  var error by remember { mutableStateOf<String?>(null) }
  var tick by remember { mutableIntStateOf(0) }
  var activeSheet by remember { mutableStateOf<LiveSheetType?>(null) }

  LaunchedEffect(window, tick) {
    loading = true
    error = null
    val res = withContext(Dispatchers.IO) {
      AdminSessionRunner.execute(prefs, api) { api.fetchLiveStats(it, window) }
    }
    when (res) {
      is ApiResponse.Success -> stats = res.value
      is ApiResponse.HttpError -> {
        if (res.code == 401) { onAuthLost(); return@LaunchedEffect }
        error = res.message
      }
      is ApiResponse.NetworkError -> error = res.message
    }
    loading = false
  }

  Column(modifier = Modifier.fillMaxSize().background(PlusmarkSurface)) {
    CompactTopBar(
      title = "Live Store & Carts",
      subtitle = "Real-time demand, funnel & shopper carts",
      loading = loading,
      onRefresh = { tick += 1 },
      leading = {
        Box(
          modifier = Modifier
            .padding(start = 10.dp, end = 6.dp)
            .size(8.dp)
            .clip(CircleShape)
            .background(PlusmarkGreen)
        )
      }
    )

    Row(
      modifier = Modifier
        .fillMaxWidth()
        .background(Color.White)
        .horizontalScroll(rememberScrollState())
        .padding(horizontal = 14.dp, vertical = 6.dp),
      horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
      LIVE_WINDOWS.forEach { (key, label) ->
        val active = window == key
        FilterChip(
          selected = active,
          onClick = { window = key },
          label = { Text(label, fontWeight = FontWeight.Bold, fontSize = 11.sp, maxLines = 1) },
          modifier = Modifier.height(30.dp),
          colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = PlusmarkNavy,
            selectedLabelColor = Color.White
          )
        )
      }
    }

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

      val snap = stats
      if (snap != null) {
        val ov = snap.overview
        item {
          Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = PlusmarkNavy)
          ) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LiveMetric("Live Now (15m)", ov.liveVisitors15m.toString(), "${ov.liveLoggedIn15m} signed in", Modifier.weight(1f))
                LiveMetric(
                  "Active Carts",
                  (ov.activeUserCarts + ov.activeGuestCarts).toString(),
                  "${ov.activeUserCarts} user · ${ov.activeGuestCarts} guest · ${formatInr(ov.activeCartValueInr)}",
                  Modifier.weight(1f)
                )
              }
              Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LiveMetric("Visitors ($window)", ov.uniqueVisitorsWindow.toString(), "${ov.pageViewsWindow} views", Modifier.weight(1f))
                LiveMetric("Orders ($window)", ov.ordersWindow.toString(), formatInr(ov.revenueWindowInr), Modifier.weight(1f))
              }
              FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                CompactTag("${ov.totalRegisteredUsers} users", Color(0x26FFFFFF), Color.White)
                CompactTag("+${ov.newUsers24h} in 24h", Color(0x26FFFFFF), Color(0xFFBFDBFE))
                CompactTag("${ov.totalWishlistSaves} wishlists", Color(0x26FFFFFF), Color(0xFFBFDBFE))
              }
            }
          }
        }

        // Compact Funnel with step-by-step %
        item {
          Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
              Text("Conversion Funnel ($window)", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = PlusmarkInk)
              val max = maxOf(1, snap.funnelVisitors, snap.funnelProductViews)
              FunnelBar("Visitors", snap.funnelVisitors, max, null, PlusmarkNavy)
              FunnelBar("Product views", snap.funnelProductViews, max, snap.funnelVisitors, Color(0xFF2563EB))
              FunnelBar("Add to cart", snap.funnelAddToCart, max, snap.funnelProductViews, PlusmarkOrange)
              FunnelBar("Checkout started", snap.funnelCheckout, max, snap.funnelAddToCart, Color(0xFFD97706))
              FunnelBar("Orders placed", snap.funnelOrders, max, snap.funnelCheckout, PlusmarkGreen)
            }
          }
        }

        // Top 3 Trending + See all (N)
        if (snap.trending.isNotEmpty()) {
          item {
            SectionHeader(
              title = "Trending",
              count = snap.trending.size,
              actionLabel = if (snap.trending.size > 3) "See all (${snap.trending.size})" else "Details",
              onAction = { activeSheet = LiveSheetType.TRENDING }
            )
          }
          items(snap.trending.take(3), key = { "tr-${it.slug}" }) { p ->
            TrendingCard(p, compact = true)
          }
        }

        // Top 3 Most Added to Cart + See all (N)
        if (snap.mostCarted.isNotEmpty()) {
          item {
            SectionHeader(
              title = "Most in Carts",
              count = snap.mostCarted.size,
              actionLabel = if (snap.mostCarted.size > 3) "See all (${snap.mostCarted.size})" else "Details",
              onAction = { activeSheet = LiveSheetType.CARTED }
            )
          }
          items(snap.mostCarted.take(3), key = { "mc-${it.slug}" }) { c ->
            MostCartedCard(c, compact = true)
          }
        }

        // Top 3 Purchased + See all (N)
        if (snap.topPurchased.isNotEmpty()) {
          item {
            SectionHeader(
              title = "Top Purchased",
              count = snap.topPurchased.size,
              actionLabel = if (snap.topPurchased.size > 3) "See all (${snap.topPurchased.size})" else "Details",
              onAction = { activeSheet = LiveSheetType.PURCHASED }
            )
          }
          items(snap.topPurchased.take(3), key = { "bp-${it.slug}" }) { p ->
            PurchasedCard(p)
          }
        }

        // Top 3 Active Carts + See all (N)
        item {
          SectionHeader(
            title = "Active Carts",
            count = snap.activeCarts.size,
            actionLabel = if (snap.activeCarts.isNotEmpty()) "See all (${snap.activeCarts.size})" else null,
            onAction = if (snap.activeCarts.isNotEmpty()) ({ activeSheet = LiveSheetType.ACTIVE_CARTS }) else null
          )
        }
        if (snap.activeCarts.isEmpty()) {
          item {
            Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
              Text("No active carts right now.", modifier = Modifier.padding(14.dp), color = PlusmarkMuted, fontSize = 12.sp)
            }
          }
        } else {
          items(snap.activeCarts.take(3), key = { "ac-${it.key}" }) { ac ->
            ActiveCartCard(context, ac, expanded = false)
          }
        }

        if (snap.mostWishlisted.isNotEmpty()) {
          item {
            SectionHeader(
              title = "Wishlisted",
              count = snap.mostWishlisted.size,
              actionLabel = "See all (${snap.mostWishlisted.size})",
              onAction = { activeSheet = LiveSheetType.WISHLISTED }
            )
          }
        }
      }

      item { Spacer(modifier = Modifier.height(10.dp)) }
    }
  }

  val snap = stats
  if (activeSheet != null && snap != null) {
    when (activeSheet!!) {
      LiveSheetType.TRENDING -> SeeAllSheet(
        title = "Trending Products",
        subtitle = "Full demand & score breakdown ($window) · ${snap.trending.size} products",
        onDismiss = { activeSheet = null }
      ) {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(snap.trending, key = { it.slug }) { p -> TrendingCard(p, compact = false) }
        }
      }

      LiveSheetType.CARTED -> SeeAllSheet(
        title = "Most Added to Cart",
        subtitle = "User vs guest carts & wishlist count · ${snap.mostCarted.size} products",
        onDismiss = { activeSheet = null }
      ) {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(snap.mostCarted, key = { it.slug }) { c -> MostCartedCard(c, compact = false) }
        }
      }

      LiveSheetType.PURCHASED -> SeeAllSheet(
        title = "Top Purchased Products",
        subtitle = "Paid/active orders ($window) · ${snap.topPurchased.size} products",
        onDismiss = { activeSheet = null }
      ) {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(snap.topPurchased, key = { it.slug }) { p -> PurchasedCard(p) }
        }
      }

      LiveSheetType.ACTIVE_CARTS -> SeeAllSheet(
        title = "All Active Carts",
        subtitle = "${snap.activeCarts.size} live carts · full item lists & contact",
        onDismiss = { activeSheet = null }
      ) {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(snap.activeCarts, key = { it.key }) { ac -> ActiveCartCard(context, ac, expanded = true) }
        }
      }

      LiveSheetType.WISHLISTED -> SeeAllSheet(
        title = "Most Wishlisted Products",
        subtitle = "${snap.mostWishlisted.size} saved items",
        onDismiss = { activeSheet = null }
      ) {
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 16.dp)) {
          items(snap.mostWishlisted, key = { it.slug }) { wl ->
            Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkSurface)) {
              Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
              ) {
                Text(wl.name, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkInk, modifier = Modifier.weight(1f).padding(end = 8.dp))
                CompactTag("${wl.saves} saves", Color(0xFFE8EEF8), PlusmarkNavy)
              }
            }
          }
        }
      }
    }
  }
}

@Composable
private fun LiveMetric(label: String, value: String, sub: String, modifier: Modifier = Modifier) {
  Column(
    modifier = modifier
      .background(Color(0x1FFFFFFF), RoundedCornerShape(12.dp))
      .padding(horizontal = 10.dp, vertical = 8.dp)
  ) {
    Text(label, fontSize = 10.sp, color = Color(0xFFBFDBFE), maxLines = 1, overflow = TextOverflow.Ellipsis)
    Text(value, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = Color.White, maxLines = 1)
    Text(sub, fontSize = 10.sp, color = Color(0xFFDBEAFE), maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}

@Composable
private fun FunnelBar(label: String, count: Int, max: Int, prevCount: Int?, color: Color) {
  val fraction = (count.toFloat() / max.toFloat()).coerceIn(0f, 1f)
  val pctText = if (prevCount != null && prevCount > 0) " (${((count * 100f) / prevCount).toInt()}%)" else ""
  Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
      Text(label, fontSize = 11.sp, color = PlusmarkInk, fontWeight = FontWeight.Medium)
      Text("$count$pctText", fontSize = 11.sp, color = PlusmarkNavy, fontWeight = FontWeight.Bold)
    }
    Box(
      modifier = Modifier
        .fillMaxWidth()
        .height(7.dp)
        .clip(RoundedCornerShape(999.dp))
        .background(Color(0xFFEEF2F7))
    ) {
      Box(
        modifier = Modifier
          .fillMaxWidth(fraction.coerceAtLeast(if (count > 0) 0.04f else 0f))
          .fillMaxHeight()
          .clip(RoundedCornerShape(999.dp))
          .background(color)
      )
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TrendingCard(p: TrendingProductStat, compact: Boolean) {
  Card(
    shape = RoundedCornerShape(12.dp),
    colors = CardDefaults.cardColors(containerColor = if (compact) PlusmarkCard else PlusmarkSurface)
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Text(
          p.name,
          fontWeight = FontWeight.SemiBold,
          fontSize = 13.sp,
          color = PlusmarkInk,
          maxLines = if (compact) 1 else 2,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier.weight(1f).padding(end = 8.dp)
        )
        if (p.revenueInr > 0) {
          Text(formatInr(p.revenueInr), fontWeight = FontWeight.Bold, fontSize = 12.sp, color = PlusmarkGreen)
        } else if (p.trendScore > 0) {
          CompactTag("Score ${p.trendScore}", Color(0xFFE8EEF8), PlusmarkNavy)
        }
      }
      if (compact) {
        Text("${p.views} views · ${p.addToCart} ATC · ${p.purchasedUnits} sold", fontSize = 11.sp, color = PlusmarkMuted)
      } else {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
          CompactTag("${p.views} views", Color(0xFFF1F5F9), PlusmarkInk)
          CompactTag("${p.uniqueViewers} unique", Color(0xFFF1F5F9), PlusmarkMuted)
          CompactTag("${p.addToCart} ATC", Color(0xFFFFF7ED), PlusmarkOrange)
          CompactTag("${p.activeCarts} carts", Color(0xFFE8EEF8), PlusmarkNavy)
          CompactTag("${p.wishlists} wishlists", Color(0xFFF1F5F9), PlusmarkMuted)
          CompactTag("${p.purchasedUnits} sold", Color(0xFFD1FAE5), PlusmarkGreen)
        }
      }
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MostCartedCard(c: MostCartedStat, compact: Boolean) {
  Card(
    shape = RoundedCornerShape(12.dp),
    colors = CardDefaults.cardColors(containerColor = if (compact) PlusmarkCard else PlusmarkSurface)
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Text(
          c.name,
          fontWeight = FontWeight.SemiBold,
          fontSize = 13.sp,
          color = PlusmarkInk,
          maxLines = if (compact) 1 else 2,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier.weight(1f).padding(end = 8.dp)
        )
        Text(formatInr(c.cartValueInr), fontWeight = FontWeight.Bold, fontSize = 12.sp, color = PlusmarkNavy)
      }
      if (compact) {
        Text("${c.totalCarts} carts (${c.userCarts} user, ${c.guestCarts} guest) · ${c.totalQty} units", fontSize = 11.sp, color = PlusmarkMuted)
      } else {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
          CompactTag("${c.totalCarts} total carts", Color(0xFFE8EEF8), PlusmarkNavy)
          CompactTag("${c.userCarts} signed-in", Color(0xFFD1FAE5), PlusmarkGreen)
          CompactTag("${c.guestCarts} guest", Color(0xFFF1F5F9), PlusmarkMuted)
          CompactTag("${c.totalQty} units", Color(0xFFFFF7ED), PlusmarkOrange)
          if (c.wishlistCount > 0) CompactTag("${c.wishlistCount} wishlists", Color(0xFFF1F5F9), PlusmarkMuted)
        }
      }
    }
  }
}

@Composable
private fun PurchasedCard(p: PurchasedProductStat) {
  Card(shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = PlusmarkCard)) {
    Row(
      modifier = Modifier.fillMaxWidth().padding(12.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically
    ) {
      Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
        Text(p.name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = PlusmarkInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text("${p.units} units · ${p.orders} order${if (p.orders == 1) "" else "s"}", fontSize = 11.sp, color = PlusmarkMuted)
      }
      Text(formatInr(p.revenueInr), fontWeight = FontWeight.Bold, fontSize = 12.sp, color = PlusmarkGreen)
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ActiveCartCard(context: android.content.Context, ac: ActiveCartSummary, expanded: Boolean) {
  Card(
    shape = RoundedCornerShape(12.dp),
    colors = CardDefaults.cardColors(containerColor = if (expanded) PlusmarkSurface else PlusmarkCard)
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Text(
          ac.label,
          fontWeight = FontWeight.Bold,
          fontSize = 13.sp,
          color = PlusmarkInk,
          modifier = Modifier.weight(1f).padding(end = 8.dp),
          maxLines = 1,
          overflow = TextOverflow.Ellipsis
        )
        Text(formatInr(ac.valueInr), fontWeight = FontWeight.ExtraBold, fontSize = 13.sp, color = PlusmarkNavy)
      }
      FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        CompactTag(
          if (ac.isGuest) "Guest" else "Signed-in",
          if (ac.isGuest) Color(0xFFF1F5F9) else Color(0xFFD1FAE5),
          if (ac.isGuest) PlusmarkMuted else PlusmarkGreen
        )
        CompactTag("${ac.totalQty} qty", Color(0xFFE8EEF8), PlusmarkNavy)
        if (!ac.couponCode.isNullOrBlank()) {
          CompactTag("Code ${ac.couponCode}", Color(0xFFFFF7ED), PlusmarkOrange)
        }
        Text(formatAdminTime(ac.updatedAt), fontSize = 10.sp, color = PlusmarkMuted)
      }

      if (!expanded) {
        if (ac.previewItems.isNotBlank()) {
          Text(ac.previewItems, fontSize = 11.sp, color = PlusmarkInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
      } else {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
          if (!ac.phone.isNullOrBlank()) CopyValueChip(context, "Phone", ac.phone, ac.phone)
          if (!ac.email.isNullOrBlank() && ac.email != ac.label) CopyValueChip(context, "Email", ac.email, ac.email)
        }
        HorizontalDivider(color = PlusmarkBorder, modifier = Modifier.padding(vertical = 2.dp))
        ac.items.forEach { item ->
          Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
              Text(item.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PlusmarkInk)
              val meta = listOfNotNull(
                item.variantLabel,
                item.colour,
                item.sku,
                "Qty ${item.quantity}",
                if (!item.inStock) "OUT OF STOCK" else null
              ).joinToString(" · ")
              Text(meta, fontSize = 10.sp, color = if (item.inStock) PlusmarkMuted else PlusmarkRose)
            }
            Text(formatInr(item.lineTotalInr), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PlusmarkInk)
          }
        }
      }
    }
  }
}
