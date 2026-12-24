package com.plusmark.admin.data

data class AdminSessionTokens(
  val accessToken: String,
  val refreshToken: String,
  val expiresAtEpochSec: Long
) {
  fun isExpiringSoon(nowEpochSec: Long = System.currentTimeMillis() / 1000L): Boolean =
    expiresAtEpochSec > 0L && nowEpochSec >= (expiresAtEpochSec - 60L)
}

data class AdminNotification(
  val id: String,
  val orderId: String?,
  val kind: String,
  val title: String,
  val body: String?,
  val actionHref: String,
  val readAt: String?,
  val createdAt: String
) {
  val isUnread: Boolean get() = readAt.isNullOrBlank()
  val isUrgent: Boolean get() = kind == "new_order" || kind == "auto_failed" || kind == "order_cancelled"
}

data class AlertSettings(
  val liveMonitorEnabled: Boolean = false,
  val backgroundPollingEnabled: Boolean = true,
  val soundEnabled: Boolean = true
)

enum class AdminTab(val label: String) {
  DASHBOARD("Home"),
  ORDERS("Orders"),
  LIVE("Live"),
  ALERTS("Alerts"),
  MORE("More")
}

data class OrderFilterRequest(
  val key: String = "all",
  val statuses: List<String> = emptyList(),
  val needsAttentionOnly: Boolean = false,
  val hasReturnOnly: Boolean = false,
  val nonce: Int = 0
)

sealed class PollResult {
  data class Ok(
    val items: List<AdminNotification>,
    val newlyAlerted: List<AdminNotification>
  ) : PollResult()

  data object NotSignedIn : PollResult()
  data object NotAdminOrMfaRequired : PollResult()
  data class Error(val message: String) : PollResult()
}

data class AuthUserSummary(
  val id: String,
  val email: String,
  val aal: String,
  val verifiedTotpFactorId: String?
)

data class DashboardSummary(
  val ordersToday: Int = 0,
  val revenueTodayInr: Double = 0.0,
  val toShip: Int = 0,
  val readyToDispatch: Int = 0,
  val inTransit: Int = 0,
  val awaitingPayment: Int = 0,
  val needsAttention: Int = 0,
  val openReturns: Int = 0,
  val pendingRefunds: Int = 0,
  val lowStockVariants: Int = 0,
  val emailsFailed: Int = 0
)

data class OrderListRow(
  val id: String,
  val orderNumber: String,
  val placedAt: String,
  val status: String,
  val paymentStatus: String,
  val paymentMethod: String,
  val email: String,
  val phone: String,
  val customerName: String?,
  val totalInr: Double,
  val city: String,
  val state: String,
  val needsAttention: String?,
  val units: Int,
  val items: String,
  val trackingNumber: String?,
  val carrierName: String?
)

data class OrderItemDetail(
  val id: String,
  val name: String,
  val variantLabel: String?,
  val sku: String?,
  val quantity: Int,
  val unitPriceInr: Double,
  val discountInr: Double,
  val gstInr: Double,
  val lineTotalInr: Double
)

data class PaymentDetail(
  val id: String,
  val provider: String,
  val method: String?,
  val reference: String?,
  val amountInr: Double,
  val status: String,
  val createdAt: String
)

data class RefundDetail(
  val id: String,
  val amountInr: Double,
  val status: String,
  val reason: String?,
  val error: String?,
  val providerRefundId: String?,
  val createdAt: String
)

data class ShipmentDetail(
  val id: String,
  val carrierName: String?,
  val trackingNumber: String?,
  val trackingUrl: String?,
  val status: String
)

data class OrderFullDetail(
  val id: String,
  val orderNumber: String,
  val status: String,
  val paymentStatus: String,
  val paymentMethod: String,
  val placedAt: String,
  val invoiceNumber: String?,
  val email: String,
  val phone: String,
  val customerName: String?,
  val subtotalInr: Double,
  val discountInr: Double,
  val gstInr: Double,
  val shippingInr: Double,
  val totalInr: Double,
  val refundedInr: Double,
  val needsAttention: String?,
  val stockReleased: Boolean,
  val customerNote: String?,
  val adminNotes: String,
  val shippingAddressText: String,
  val billingAddressText: String,
  val gstin: String?,
  val businessName: String?,
  val items: List<OrderItemDetail>,
  val payments: List<PaymentDetail>,
  val refunds: List<RefundDetail>,
  val shipments: List<ShipmentDetail>
)

data class LiveOverviewStats(
  val totalRegisteredUsers: Int = 0,
  val newUsers24h: Int = 0,
  val liveVisitors15m: Int = 0,
  val liveLoggedIn15m: Int = 0,
  val uniqueVisitorsWindow: Int = 0,
  val pageViewsWindow: Int = 0,
  val productViewsWindow: Int = 0,
  val addToCartWindow: Int = 0,
  val checkoutStartsWindow: Int = 0,
  val ordersWindow: Int = 0,
  val revenueWindowInr: Double = 0.0,
  val activeUserCarts: Int = 0,
  val activeGuestCarts: Int = 0,
  val activeCartValueInr: Double = 0.0,
  val totalWishlistSaves: Int = 0
)

data class TrendingProductStat(
  val slug: String,
  val name: String,
  val views: Int,
  val uniqueViewers: Int = 0,
  val addToCart: Int,
  val activeCarts: Int = 0,
  val wishlists: Int = 0,
  val purchasedUnits: Int,
  val revenueInr: Double,
  val trendScore: Int = 0
)

data class MostCartedStat(
  val slug: String,
  val name: String,
  val userCarts: Int = 0,
  val guestCarts: Int = 0,
  val totalCarts: Int,
  val totalQty: Int,
  val wishlistCount: Int = 0,
  val cartValueInr: Double
)

data class PurchasedProductStat(
  val slug: String,
  val name: String,
  val units: Int,
  val orders: Int,
  val revenueInr: Double
)

data class WishlistedProductStat(
  val slug: String,
  val name: String,
  val saves: Int
)

data class ActiveCartItemDetail(
  val name: String,
  val variantLabel: String?,
  val colour: String?,
  val sku: String?,
  val quantity: Int,
  val unitPriceInr: Double,
  val lineTotalInr: Double,
  val inStock: Boolean
)

data class ActiveCartSummary(
  val key: String,
  val label: String,
  val email: String?,
  val phone: String?,
  val couponCode: String?,
  val isGuest: Boolean,
  val itemCount: Int,
  val totalQty: Int,
  val valueInr: Double,
  val updatedAt: String,
  val items: List<ActiveCartItemDetail>
) {
  val previewItems: String
    get() = items.take(2).joinToString(", ") { "${it.name} ×${it.quantity}" } +
      if (items.size > 2) " +${items.size - 2} more" else ""
}

data class LiveStatsSnapshot(
  val window: String,
  val overview: LiveOverviewStats,
  val funnelVisitors: Int,
  val funnelProductViews: Int,
  val funnelAddToCart: Int,
  val funnelCheckout: Int,
  val funnelOrders: Int,
  val trending: List<TrendingProductStat>,
  val mostCarted: List<MostCartedStat>,
  val topPurchased: List<PurchasedProductStat> = emptyList(),
  val mostWishlisted: List<WishlistedProductStat> = emptyList(),
  val activeCarts: List<ActiveCartSummary>
)

data class CancellationChargeRule(
  val id: String,
  val label: String,
  val amountInr: Double,
  val stage: String,
  val enabled: Boolean
)

data class CancelRefundPolicy(
  val customerCancelEnabled: Boolean = true,
  val allowCancelAfterDispatch: Boolean = true,
  val autoRefundOnCancel: Boolean = true,
  val charges: List<CancellationChargeRule> = emptyList()
)

data class LowStockRow(
  val sku: String,
  val productName: String,
  val variantLabel: String,
  val stock: Int,
  val threshold: Int
)

fun formatInr(value: Double): String {
  val rounded = kotlin.math.round(value * 100.0) / 100.0
  val isWhole = rounded % 1.0 == 0.0
  val negative = rounded < 0
  val absVal = kotlin.math.abs(rounded)
  val intPart = absVal.toLong()
  val formattedInt = formatIndianDigits(intPart.toString())
  val suffix = if (isWhole) {
    ""
  } else {
    val dec = kotlin.math.round((absVal - intPart) * 100.0).toInt().toString().padStart(2, '0')
    ".$dec"
  }
  return "${if (negative) "−" else ""}₹$formattedInt$suffix"
}

private fun formatIndianDigits(digits: String): String {
  if (digits.length <= 3) return digits
  val last3 = digits.takeLast(3)
  val rest = digits.dropLast(3)
  val sb = StringBuilder()
  var i = rest.length
  while (i > 0) {
    val start = (i - 2).coerceAtLeast(0)
    if (sb.isNotEmpty()) sb.insert(0, ',')
    sb.insert(0, rest.substring(start, i))
    i = start
  }
  return "$sb,$last3"
}

fun formatAdminTime(iso: String?): String {
  if (iso.isNullOrBlank()) return ""
  return runCatching {
    val instant = java.time.Instant.parse(iso)
    java.time.format.DateTimeFormatter.ofPattern("d MMM, h:mm a")
      .withZone(java.time.ZoneId.of("Asia/Kolkata"))
      .format(instant)
  }.getOrDefault(iso.take(16))
}

fun formatDecimalInput(value: Double): String {
  if (value == 0.0) return ""
  return if (value % 1.0 == 0.0) value.toLong().toString()
  else value.toBigDecimal().stripTrailingZeros().toPlainString()
}

fun extractOrderIdFromHref(href: String): String? {
  val match = Regex("""/admin/orders/([0-9a-fA-F-]{36})""").find(href)
  return match?.groupValues?.get(1)
}
