package com.plusmark.admin.data

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.Base64

sealed class ApiResponse<out T> {
  data class Success<T>(val value: T) : ApiResponse<T>()
  data class HttpError(val code: Int, val message: String) : ApiResponse<Nothing>()
  data class NetworkError(val message: String) : ApiResponse<Nothing>()
}

data class TotpEnrollment(
  val factorId: String,
  val secret: String,
  val uri: String
)

class SupabaseAdminApi(
  private val supabaseUrl: String = AdminConfig.SUPABASE_URL,
  private val anonKey: String = AdminConfig.SUPABASE_ANON_KEY
) {
  // ---------------- AUTH & MFA ----------------

  fun signInWithPassword(email: String, password: String): ApiResponse<AdminSessionTokens> {
    if (anonKey.isBlank()) return ApiResponse.NetworkError("Missing Supabase public key")
    val body = JSONObject()
      .put("email", email.trim().lowercase())
      .put("password", password)
      .toString()
    val res = request("POST", "$supabaseUrl/auth/v1/token?grant_type=password", null, body)
    return parseSessionResponse(res, fallbackRefresh = "")
  }

  fun refreshSession(refreshToken: String): ApiResponse<AdminSessionTokens> {
    if (anonKey.isBlank()) return ApiResponse.NetworkError("Missing Supabase public key")
    val body = JSONObject().put("refresh_token", refreshToken).toString()
    val res = request("POST", "$supabaseUrl/auth/v1/token?grant_type=refresh_token", null, body)
    return parseSessionResponse(res, fallbackRefresh = refreshToken)
  }

  fun signOut(accessToken: String): ApiResponse<Unit> {
    return when (val r = request("POST", "$supabaseUrl/auth/v1/logout", accessToken, "{}")) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun getUserSummary(accessToken: String): ApiResponse<AuthUserSummary> {
    val res = request("GET", "$supabaseUrl/auth/v1/user", accessToken, null)
    return when (res) {
      is ApiResponse.Success -> {
        val obj = runCatching { JSONObject(res.value) }.getOrNull()
          ?: return ApiResponse.NetworkError("Invalid user response")
        val id = obj.optString("id")
        val email = obj.optString("email")
        val aal = decodeJwtClaim(accessToken, "aal") ?: "aal1"
        val factors = obj.optJSONArray("factors")
        var verifiedTotpId: String? = null
        if (factors != null) {
          for (i in 0 until factors.length()) {
            val f = factors.optJSONObject(i) ?: continue
            if (f.optString("factor_type") == "totp" && f.optString("status") == "verified") {
              verifiedTotpId = f.optString("id").takeIf { it.isNotBlank() }
              break
            }
          }
        }
        ApiResponse.Success(AuthUserSummary(id, email, aal, verifiedTotpId))
      }
      is ApiResponse.HttpError -> res
      is ApiResponse.NetworkError -> res
    }
  }

  fun getProfileRole(accessToken: String, userId: String): ApiResponse<String?> {
    val url = "$supabaseUrl/rest/v1/profiles?select=role&id=eq.$userId&limit=1"
    val res = request("GET", url, accessToken, null)
    return when (res) {
      is ApiResponse.Success -> {
        val arr = runCatching { JSONArray(res.value) }.getOrNull()
        val role = arr?.optJSONObject(0)?.optString("role")?.takeIf { it.isNotBlank() }
        ApiResponse.Success(role)
      }
      is ApiResponse.HttpError -> res
      is ApiResponse.NetworkError -> res
    }
  }

  fun enrollTotp(accessToken: String): ApiResponse<TotpEnrollment> {
    val body = JSONObject()
      .put("factor_type", "totp")
      .put("friendly_name", "Plusmark Admin Android")
      .toString()
    val res = request("POST", "$supabaseUrl/auth/v1/factors", accessToken, body)
    return when (res) {
      is ApiResponse.Success -> {
        val obj = runCatching { JSONObject(res.value) }.getOrNull()
          ?: return ApiResponse.NetworkError("Invalid factor response")
        val id = obj.optString("id")
        val totp = obj.optJSONObject("totp")
        val secret = totp?.optString("secret").orEmpty()
        val uri = totp?.optString("uri").orEmpty()
        if (id.isBlank() || secret.isBlank()) {
          ApiResponse.NetworkError("Could not start authenticator setup.")
        } else {
          ApiResponse.Success(TotpEnrollment(id, secret, uri))
        }
      }
      is ApiResponse.HttpError -> res
      is ApiResponse.NetworkError -> res
    }
  }

  fun challengeAndVerifyTotp(
    accessToken: String,
    factorId: String,
    code: String
  ): ApiResponse<AdminSessionTokens> {
    val challengeRes = request(
      "POST",
      "$supabaseUrl/auth/v1/factors/$factorId/challenge",
      accessToken,
      "{}"
    )
    val challengeId = when (challengeRes) {
      is ApiResponse.Success -> runCatching { JSONObject(challengeRes.value).optString("id") }.getOrNull().orEmpty()
      is ApiResponse.HttpError -> return challengeRes
      is ApiResponse.NetworkError -> return challengeRes
    }
    if (challengeId.isBlank()) return ApiResponse.NetworkError("Missing MFA challenge id")

    val verifyBody = JSONObject()
      .put("challenge_id", challengeId)
      .put("code", code.trim())
      .toString()
    val verifyRes = request(
      "POST",
      "$supabaseUrl/auth/v1/factors/$factorId/verify",
      accessToken,
      verifyBody
    )
    return parseSessionResponse(verifyRes, fallbackRefresh = "")
  }

  // ---------------- NOTIFICATIONS ----------------

  fun fetchNotifications(accessToken: String, limit: Int = 50): ApiResponse<List<AdminNotification>> {
    val safeLimit = limit.coerceIn(1, 50)
    val url = "$supabaseUrl/rest/v1/admin_notifications" +
      "?select=id,order_id,kind,title,body,action_href,read_at,created_at" +
      "&order=created_at.desc&limit=$safeLimit"
    val res = request("GET", url, accessToken, null)
    return when (res) {
      is ApiResponse.Success -> {
        val parsed = runCatching {
          val arr = JSONArray(res.value)
          buildList {
            for (i in 0 until arr.length()) {
              val o = arr.getJSONObject(i)
              val id = o.optString("id")
              if (id.isBlank()) continue
              add(
                AdminNotification(
                  id = id,
                  orderId = o.optNullableString("order_id"),
                  kind = o.optString("kind", "new_order"),
                  title = o.optString("title", "Order update"),
                  body = o.optNullableString("body"),
                  actionHref = AdminConfig.sanitizeAdminPath(o.optString("action_href")),
                  readAt = o.optNullableString("read_at"),
                  createdAt = o.optString("created_at")
                )
              )
            }
          }
        }.getOrElse { return ApiResponse.NetworkError("Could not parse notifications") }
        ApiResponse.Success(parsed)
      }
      is ApiResponse.HttpError -> res
      is ApiResponse.NetworkError -> res
    }
  }

  fun markNotificationsRead(accessToken: String, ids: List<String>? = null): ApiResponse<Unit> {
    val body = JSONObject().apply {
      if (ids != null) put("p_ids", JSONArray(ids))
    }.toString()
    return when (val r = rpcRaw(accessToken, "admin_mark_notifications_read", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun registerPushToken(
    accessToken: String,
    fcmToken: String,
    deviceLabel: String
  ): ApiResponse<Unit> {
    val body = JSONObject()
      .put("p_token", fcmToken.trim())
      .put("p_device_label", deviceLabel.take(100))
      .toString()
    return when (val r = rpcRaw(accessToken, "admin_register_push_token", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun unregisterPushToken(accessToken: String, fcmToken: String): ApiResponse<Unit> {
    val body = JSONObject()
      .put("p_token", fcmToken.trim())
      .toString()
    return when (val r = rpcRaw(accessToken, "admin_unregister_push_token", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  // ---------------- DASHBOARD ----------------

  fun fetchDashboard(accessToken: String): ApiResponse<DashboardSummary> {
    return when (val r = rpcRaw(accessToken, "admin_dashboard", "{}")) {
      is ApiResponse.Success -> {
        val o = runCatching { JSONObject(r.value) }.getOrNull()
          ?: return ApiResponse.NetworkError("Invalid dashboard response")
        ApiResponse.Success(
          DashboardSummary(
            ordersToday = o.optInt("orders_today"),
            revenueTodayInr = o.optDouble("revenue_today_inr", 0.0),
            toShip = o.optInt("to_ship"),
            readyToDispatch = o.optInt("ready_to_dispatch"),
            inTransit = o.optInt("in_transit"),
            awaitingPayment = o.optInt("awaiting_payment"),
            needsAttention = o.optInt("needs_attention"),
            openReturns = o.optInt("open_returns"),
            pendingRefunds = o.optInt("pending_refunds"),
            lowStockVariants = o.optInt("low_stock_variants"),
            emailsFailed = o.optInt("emails_failed")
          )
        )
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  // ---------------- ORDERS ----------------

  fun listOrders(
    accessToken: String,
    search: String = "",
    statusFilters: List<String> = emptyList(),
    needsAttentionOnly: Boolean = false,
    hasReturnOnly: Boolean = false,
    limit: Int = 25,
    offset: Int = 0
  ): ApiResponse<Pair<Int, List<OrderListRow>>> {
    val filters = JSONObject()
      .put("limit", limit)
      .put("offset", offset)
    if (search.isNotBlank()) filters.put("search", search.trim())
    if (statusFilters.isNotEmpty()) {
      val arr = JSONArray()
      statusFilters.forEach { arr.put(it) }
      filters.put("status", arr)
    }
    if (needsAttentionOnly) filters.put("needs_attention", true)
    if (hasReturnOnly) filters.put("has_return", true)

    val body = JSONObject().put("p_filters", filters).toString()
    return when (val r = rpcRaw(accessToken, "admin_list_orders", body)) {
      is ApiResponse.Success -> {
        val obj = runCatching { JSONObject(r.value) }.getOrNull()
          ?: return ApiResponse.NetworkError("Invalid orders response")
        val total = obj.optInt("total", 0)
        val arr = obj.optJSONArray("rows") ?: JSONArray()
        val rows = buildList {
          for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val ships = o.optJSONArray("shipments")
            val firstShip = ships?.optJSONObject(0)
            add(
              OrderListRow(
                id = o.optString("id"),
                orderNumber = o.optString("order_number"),
                placedAt = o.optString("placed_at"),
                status = o.optString("status"),
                paymentStatus = o.optString("payment_status"),
                paymentMethod = o.optString("payment_method"),
                email = o.optString("email"),
                phone = o.optString("phone"),
                customerName = o.optNullableString("customer_name"),
                totalInr = o.optDouble("total_inr", 0.0),
                city = o.optString("city"),
                state = o.optString("state"),
                needsAttention = o.optNullableString("needs_attention"),
                units = o.optInt("units", 0),
                items = o.optString("items"),
                trackingNumber = firstShip?.optNullableString("tracking"),
                carrierName = firstShip?.optNullableString("carrier")
              )
            )
          }
        }
        ApiResponse.Success(total to rows)
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun getOrderDetail(accessToken: String, orderId: String): ApiResponse<OrderFullDetail> {
    val body = JSONObject().put("p_order_id", orderId).toString()
    return when (val r = rpcRaw(accessToken, "admin_get_order", body)) {
      is ApiResponse.Success -> {
        val root = runCatching { JSONObject(r.value) }.getOrNull()
          ?: return ApiResponse.NetworkError("Invalid order detail")
        val o = root.optJSONObject("order") ?: return ApiResponse.NetworkError("Order not found")
        val shipAddr = o.optJSONObject("shipping_address")
        val billAddr = o.optJSONObject("billing_address")

        val items = parseArray(root.optJSONArray("items")) { it ->
          OrderItemDetail(
            id = it.optString("id"),
            name = it.optString("name"),
            variantLabel = it.optNullableString("variant_label"),
            sku = it.optNullableString("sku"),
            quantity = it.optInt("quantity", 1),
            unitPriceInr = it.optDouble("unit_price_inr", 0.0),
            discountInr = it.optDouble("discount_inr", 0.0),
            gstInr = it.optDouble("gst_inr", 0.0),
            lineTotalInr = it.optDouble("line_total_inr", 0.0)
          )
        }
        val payments = parseArray(root.optJSONArray("payments")) { it ->
          PaymentDetail(
            id = it.optString("id"),
            provider = it.optString("provider"),
            method = it.optNullableString("method"),
            reference = it.optNullableString("provider_payment_id"),
            amountInr = it.optDouble("amount_inr", 0.0),
            status = it.optString("status"),
            createdAt = it.optString("created_at")
          )
        }
        val refunds = parseArray(root.optJSONArray("refunds")) { it ->
          RefundDetail(
            id = it.optString("id"),
            amountInr = it.optDouble("amount_inr", 0.0),
            status = it.optString("status"),
            reason = it.optNullableString("reason"),
            error = it.optNullableString("error"),
            providerRefundId = it.optNullableString("provider_refund_id"),
            createdAt = it.optString("created_at")
          )
        }
        val shipments = parseArray(root.optJSONArray("shipments")) { it ->
          ShipmentDetail(
            id = it.optString("id"),
            carrierName = it.optNullableString("carrier_name") ?: it.optNullableString("carrier_id"),
            trackingNumber = it.optNullableString("tracking_number"),
            trackingUrl = it.optNullableString("tracking_url"),
            status = it.optString("status")
          )
        }

        ApiResponse.Success(
          OrderFullDetail(
            id = o.optString("id"),
            orderNumber = o.optString("order_number"),
            status = o.optString("status"),
            paymentStatus = o.optString("payment_status"),
            paymentMethod = o.optString("payment_method"),
            placedAt = o.optString("placed_at"),
            invoiceNumber = o.optNullableString("invoice_number"),
            email = o.optString("email"),
            phone = o.optString("phone"),
            customerName = o.optNullableString("customer_name") ?: shipAddr?.optNullableString("recipientName"),
            subtotalInr = o.optDouble("subtotal_inr", 0.0),
            discountInr = o.optDouble("discount_inr", 0.0),
            gstInr = o.optDouble("gst_inr", 0.0),
            shippingInr = o.optDouble("shipping_inr", 0.0),
            totalInr = o.optDouble("total_inr", 0.0),
            refundedInr = o.optDouble("refunded_inr", 0.0),
            needsAttention = o.optNullableString("needs_attention"),
            stockReleased = o.optBoolean("stock_released", false),
            customerNote = o.optNullableString("notes"),
            adminNotes = o.optString("admin_notes", ""),
            shippingAddressText = formatAddress(shipAddr),
            billingAddressText = formatAddress(billAddr),
            gstin = billAddr?.optNullableString("gstin") ?: billAddr?.optNullableString("gst_number"),
            businessName = billAddr?.optNullableString("businessName") ?: billAddr?.optNullableString("business_name"),
            items = items,
            payments = payments,
            refunds = refunds,
            shipments = shipments
          )
        )
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun updateOrderStatus(
    accessToken: String,
    orderId: String,
    status: String,
    note: String? = null,
    notify: Boolean = true
  ): ApiResponse<Unit> {
    val body = JSONObject()
      .put("p_order_id", orderId)
      .put("p_status", status)
      .put("p_note", note?.takeIf { it.isNotBlank() } ?: JSONObject.NULL)
      .put("p_notify", notify)
      .toString()
    return when (val r = rpcRaw(accessToken, "admin_update_order_status", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun saveOrderNotes(accessToken: String, orderId: String, notes: String): ApiResponse<Unit> {
    val body = JSONObject()
      .put("p_order_id", orderId)
      .put("p_admin_notes", notes)
      .toString()
    return when (val r = rpcRaw(accessToken, "admin_set_order_notes", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun resolveAttention(accessToken: String, orderId: String): ApiResponse<Unit> {
    val body = JSONObject().put("p_order_id", orderId).toString()
    return when (val r = rpcRaw(accessToken, "admin_resolve_attention", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun confirmRtoRestock(accessToken: String, orderId: String): ApiResponse<Unit> {
    val body = JSONObject()
      .put("p_order_id", orderId)
      .put("p_note", "Verified at warehouse via Android Admin")
      .toString()
    return when (val r = rpcRaw(accessToken, "admin_confirm_rto_restock", body)) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun callEdgeFunction(accessToken: String, name: String, payload: JSONObject): ApiResponse<String> =
    request("POST", "$supabaseUrl/functions/v1/$name", accessToken, payload.toString())

  fun callAdminApi(accessToken: String, path: String, payload: JSONObject): ApiResponse<String> {
    val cleanPath = if (path.startsWith("/")) path else "/$path"
    return request("POST", "${AdminConfig.ADMIN_BASE_URL}$cleanPath", accessToken, payload.toString())
  }

  fun downloadInvoicePdf(accessToken: String, orderId: String): ApiResponse<ByteArray> {
    var conn: HttpURLConnection? = null
    return try {
      val body = JSONObject().put("order_id", orderId).toString()
      conn = (URL("$supabaseUrl/functions/v1/invoice").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 15_000
        readTimeout = 25_000
        doOutput = true
        setRequestProperty("apikey", anonKey)
        setRequestProperty("Authorization", "Bearer $accessToken")
        setRequestProperty("Content-Type", "application/json")
        outputStream.use { it.write(body.toByteArray(StandardCharsets.UTF_8)) }
      }
      val code = conn.responseCode
      if (code in 200..299) {
        val out = ByteArrayOutputStream()
        conn.inputStream.use { it.copyTo(out) }
        ApiResponse.Success(out.toByteArray())
      } else {
        val err = conn.errorStream?.let { BufferedReader(InputStreamReader(it)).use { r -> r.readText() } }.orEmpty()
        ApiResponse.HttpError(code, err.take(200))
      }
    } catch (e: Exception) {
      ApiResponse.NetworkError(e.message ?: "Could not download PDF")
    } finally {
      conn?.disconnect()
    }
  }

  // ---------------- LIVE STORE & CARTS ----------------

  fun fetchLiveStats(accessToken: String, window: String = "24h"): ApiResponse<LiveStatsSnapshot> {
    val body = JSONObject().put("p_window", window).toString()
    return when (val r = rpcRaw(accessToken, "admin_live_stats", body)) {
      is ApiResponse.Success -> {
        val root = runCatching { JSONObject(r.value) }.getOrNull()
          ?: return ApiResponse.NetworkError("Invalid live stats")
        val ov = root.optJSONObject("overview") ?: JSONObject()
        val fn = root.optJSONObject("funnel") ?: JSONObject()

        val trending = parseArray(root.optJSONArray("trending_products")) { it ->
          TrendingProductStat(
            slug = it.optString("product_slug"),
            name = it.optString("name"),
            views = it.optInt("views"),
            uniqueViewers = it.optInt("unique_viewers"),
            addToCart = it.optInt("add_to_cart"),
            activeCarts = it.optInt("active_carts"),
            wishlists = it.optInt("wishlists"),
            purchasedUnits = it.optInt("purchased_units"),
            revenueInr = it.optDouble("revenue_inr", 0.0),
            trendScore = it.optInt("trend_score")
          )
        }
        val mostCarted = parseArray(root.optJSONArray("most_carted_products")) { it ->
          MostCartedStat(
            slug = it.optString("product_slug"),
            name = it.optString("name"),
            userCarts = it.optInt("user_carts"),
            guestCarts = it.optInt("guest_carts"),
            totalCarts = it.optInt("total_carts"),
            totalQty = it.optInt("total_qty"),
            wishlistCount = it.optInt("wishlist_count"),
            cartValueInr = it.optDouble("cart_value_inr", 0.0)
          )
        }
        val topPurchased = parseArray(root.optJSONArray("top_purchased_products")) { it ->
          PurchasedProductStat(
            slug = it.optString("product_slug"),
            name = it.optString("name"),
            units = it.optInt("units"),
            orders = it.optInt("orders"),
            revenueInr = it.optDouble("revenue_inr", 0.0)
          )
        }
        val mostWishlisted = parseArray(root.optJSONArray("most_wishlisted_products")) { it ->
          WishlistedProductStat(
            slug = it.optString("product_slug"),
            name = it.optString("name"),
            saves = it.optInt("saves")
          )
        }
        val carts = parseArray(root.optJSONArray("active_carts")) { it ->
          val itemsArr = it.optJSONArray("items")
          val cartItems = parseArray(itemsArr) { item ->
            ActiveCartItemDetail(
              name = item.optString("name").ifBlank { item.optString("product_slug") },
              variantLabel = item.optNullableString("variant_label"),
              colour = item.optNullableString("colour"),
              sku = item.optNullableString("sku"),
              quantity = item.optInt("quantity", 1),
              unitPriceInr = item.optDouble("unit_price_inr", 0.0),
              lineTotalInr = item.optDouble("line_total_inr", 0.0),
              inStock = item.optBoolean("in_stock", true)
            )
          }
          val kind = it.optString("kind")
          val isGuest = kind.equals("guest", ignoreCase = true) || it.optBoolean("is_guest", false)
          val label = it.optNullableString("display_name")
            ?: it.optNullableString("customer_name")
            ?: it.optNullableString("email")
            ?: if (isGuest) "Guest shopper" else "Customer"
          ActiveCartSummary(
            key = it.optString("cart_key", it.optString("id", label)),
            label = label,
            email = it.optNullableString("email"),
            phone = it.optNullableString("phone"),
            couponCode = it.optNullableString("coupon_code"),
            isGuest = isGuest,
            itemCount = it.optInt("item_count", cartItems.size),
            totalQty = it.optInt("total_qty", cartItems.sumOf { ci -> ci.quantity }),
            valueInr = it.optDouble("cart_value_inr", it.optDouble("subtotal_inr", 0.0)),
            updatedAt = it.optString("updated_at"),
            items = cartItems
          )
        }

        ApiResponse.Success(
          LiveStatsSnapshot(
            window = root.optString("window", window),
            overview = LiveOverviewStats(
              totalRegisteredUsers = ov.optInt("total_registered_users"),
              newUsers24h = ov.optInt("new_users_24h"),
              liveVisitors15m = ov.optInt("live_visitors_15m"),
              liveLoggedIn15m = ov.optInt("live_logged_in_15m"),
              uniqueVisitorsWindow = ov.optInt("unique_visitors_window"),
              pageViewsWindow = ov.optInt("page_views_window"),
              productViewsWindow = ov.optInt("product_views_window"),
              addToCartWindow = ov.optInt("add_to_cart_events_window"),
              checkoutStartsWindow = ov.optInt("checkout_starts_window"),
              ordersWindow = ov.optInt("orders_window"),
              revenueWindowInr = ov.optDouble("revenue_window_inr", 0.0),
              activeUserCarts = ov.optInt("active_user_carts_count"),
              activeGuestCarts = ov.optInt("active_guest_carts_count"),
              activeCartValueInr = ov.optDouble("active_cart_value_inr", 0.0),
              totalWishlistSaves = ov.optInt("total_wishlist_saves")
            ),
            funnelVisitors = fn.optInt("visitors"),
            funnelProductViews = fn.optInt("product_views"),
            funnelAddToCart = fn.optInt("add_to_cart"),
            funnelCheckout = fn.optInt("checkout_starts"),
            funnelOrders = fn.optInt("orders"),
            trending = trending,
            mostCarted = mostCarted,
            topPurchased = topPurchased,
            mostWishlisted = mostWishlisted,
            activeCarts = carts
          )
        )
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  // ---------------- SETTINGS & LOW STOCK ----------------

  fun fetchCancelPolicy(accessToken: String): ApiResponse<CancelRefundPolicy> {
    val url = "$supabaseUrl/rest/v1/site_content?select=value&key=eq.prepaid_cancellation_policy&limit=1"
    return when (val r = request("GET", url, accessToken, null)) {
      is ApiResponse.Success -> {
        val obj = runCatching { JSONArray(r.value).optJSONObject(0)?.optJSONObject("value") }.getOrNull()
          ?: return ApiResponse.Success(CancelRefundPolicy())
        val charges = parseArray(obj.optJSONArray("charges")) { c ->
          CancellationChargeRule(
            id = c.optString("id").ifBlank { "chg-${System.nanoTime()}" },
            label = c.optString("label", "Cancellation Charge"),
            amountInr = c.optDouble("amountInr", 0.0),
            stage = c.optString("stage", "all"),
            enabled = c.optBoolean("enabled", true)
          )
        }
        ApiResponse.Success(
          CancelRefundPolicy(
            customerCancelEnabled = obj.optBoolean("customerCancelEnabled", true),
            allowCancelAfterDispatch = obj.optBoolean("allowCancelAfterDispatch", true),
            autoRefundOnCancel = obj.optBoolean("autoRefundOnCancel", true),
            charges = charges
          )
        )
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun saveCancelPolicy(accessToken: String, policy: CancelRefundPolicy): ApiResponse<Unit> {
    val arr = JSONArray()
    policy.charges.forEach { c ->
      arr.put(
        JSONObject()
          .put("id", c.id)
          .put("label", c.label.trim().ifBlank { "Cancellation Charge" })
          .put("amountInr", c.amountInr.coerceAtLeast(0.0))
          .put("stage", c.stage)
          .put("enabled", c.enabled)
      )
    }
    val valueObj = JSONObject()
      .put("customerCancelEnabled", policy.customerCancelEnabled)
      .put("allowCancelAfterDispatch", policy.allowCancelAfterDispatch)
      .put("autoRefundOnCancel", policy.autoRefundOnCancel)
      .put("charges", arr)
    val payload = JSONObject()
      .put("key", "prepaid_cancellation_policy")
      .put("value", valueObj)
    val url = "$supabaseUrl/rest/v1/site_content?on_conflict=key"
    return when (
      val r = request(
        "POST",
        url,
        accessToken,
        payload.toString(),
        extraHeaders = mapOf("Prefer" to "resolution=merge-duplicates,return=minimal")
      )
    ) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun fetchCodEnabled(accessToken: String): ApiResponse<Boolean> {
    val url = "$supabaseUrl/rest/v1/store_settings?select=cod_enabled&limit=1"
    return when (val r = request("GET", url, accessToken, null)) {
      is ApiResponse.Success -> {
        val enabled = runCatching { JSONArray(r.value).optJSONObject(0)?.optBoolean("cod_enabled", false) }
          .getOrNull() ?: false
        ApiResponse.Success(enabled)
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun saveCodEnabled(accessToken: String, enabled: Boolean): ApiResponse<Unit> {
    val url = "$supabaseUrl/rest/v1/store_settings?id=eq.1"
    val body = JSONObject().put("cod_enabled", enabled).toString()
    return when (
      val r = request("PATCH", url, accessToken, body, mapOf("Prefer" to "return=minimal"))
    ) {
      is ApiResponse.Success -> ApiResponse.Success(Unit)
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  fun fetchLowStock(accessToken: String): ApiResponse<List<LowStockRow>> {
    val body = JSONObject().put("p_only_low", true).toString()
    return when (val r = rpcRaw(accessToken, "report_inventory", body)) {
      is ApiResponse.Success -> {
        val arr = runCatching { JSONArray(r.value) }.getOrNull() ?: JSONArray()
        val rows = parseArray(arr) { o ->
          LowStockRow(
            sku = o.optString("sku"),
            productName = o.optString("product_name", o.optString("name")),
            variantLabel = o.optString("variant_title", o.optString("title")),
            stock = o.optInt("stock"),
            threshold = o.optInt("threshold", o.optInt("low_stock_threshold", 5))
          )
        }
        ApiResponse.Success(rows)
      }
      is ApiResponse.HttpError -> r
      is ApiResponse.NetworkError -> r
    }
  }

  // ---------------- HELPERS ----------------

  private fun rpcRaw(accessToken: String, fn: String, jsonBody: String): ApiResponse<String> =
    request("POST", "$supabaseUrl/rest/v1/rpc/$fn", accessToken, jsonBody)

  private fun parseSessionResponse(
    res: ApiResponse<String>,
    fallbackRefresh: String
  ): ApiResponse<AdminSessionTokens> = when (res) {
    is ApiResponse.Success -> {
      val obj = runCatching { JSONObject(res.value) }.getOrNull()
        ?: return ApiResponse.NetworkError("Invalid auth response")
      val access = obj.optString("access_token").takeIf { it.isNotBlank() }
        ?: return ApiResponse.HttpError(401, "Missing access token")
      val nextRefresh = obj.optString("refresh_token").takeIf { it.isNotBlank() } ?: fallbackRefresh
      val expiresAt = obj.optLong("expires_at", 0L).let { existing ->
        if (existing > 0L) existing else (System.currentTimeMillis() / 1000L) + obj.optLong("expires_in", 3600L)
      }
      ApiResponse.Success(AdminSessionTokens(access, nextRefresh, expiresAt))
    }
    is ApiResponse.HttpError -> res
    is ApiResponse.NetworkError -> res
  }

  private fun request(
    method: String,
    url: String,
    bearer: String?,
    jsonBody: String?,
    extraHeaders: Map<String, String> = emptyMap()
  ): ApiResponse<String> {
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL(url).openConnection() as HttpURLConnection).apply {
        requestMethod = method
        connectTimeout = 12_000
        readTimeout = 15_000
        useCaches = false
        setRequestProperty("apikey", anonKey)
        setRequestProperty("Accept", "application/json")
        if (!bearer.isNullOrBlank()) {
          setRequestProperty("Authorization", "Bearer $bearer")
        }
        extraHeaders.forEach { (k, v) -> setRequestProperty(k, v) }
        if (jsonBody != null) {
          doOutput = true
          setRequestProperty("Content-Type", "application/json")
          outputStream.use { os -> os.write(jsonBody.toByteArray(StandardCharsets.UTF_8)) }
        }
      }
      val code = conn.responseCode
      val stream = if (code in 200..299) conn.inputStream else conn.errorStream
      val text = stream?.let { BufferedReader(InputStreamReader(it, StandardCharsets.UTF_8)).use { r -> r.readText() } }
        .orEmpty()
      if (code in 200..299) {
        ApiResponse.Success(text)
      } else {
        val friendly = runCatching {
          val o = JSONObject(text)
          o.optString("msg")
            .ifBlank { o.optString("error_description") }
            .ifBlank { o.optString("message") }
            .ifBlank { o.optString("error") }
        }.getOrNull()?.takeIf { it.isNotBlank() } ?: text.take(220)
        ApiResponse.HttpError(code, friendly)
      }
    } catch (e: Exception) {
      ApiResponse.NetworkError(e.message ?: "Network error")
    } finally {
      conn?.disconnect()
    }
  }

  private fun decodeJwtClaim(jwt: String, claim: String): String? = runCatching {
    val parts = jwt.split('.')
    if (parts.size < 2) return null
    val padded = parts[1].replace('-', '+').replace('_', '/').let { s ->
      val rem = s.length % 4
      if (rem == 0) s else s + "=".repeat(4 - rem)
    }
    val payload = String(Base64.getDecoder().decode(padded), StandardCharsets.UTF_8)
    JSONObject(payload).optString(claim).takeIf { it.isNotBlank() }
  }.getOrNull()

  private fun <T> parseArray(arr: JSONArray?, mapper: (JSONObject) -> T): List<T> {
    if (arr == null) return emptyList()
    return buildList {
      for (i in 0 until arr.length()) {
        val item = arr.optJSONObject(i) ?: continue
        add(mapper(item))
      }
    }
  }

  private fun JSONObject.optNullableString(key: String): String? {
    if (isNull(key)) return null
    val v = optString(key)
    return if (v.isBlank() || v == "null") null else v
  }

  private fun formatAddress(obj: JSONObject?): String {
    if (obj == null) return "—"
    return listOfNotNull(
      obj.optNullableString("recipientName") ?: obj.optNullableString("name"),
      obj.optNullableString("line1"),
      obj.optNullableString("line2"),
      obj.optNullableString("landmark"),
      listOfNotNull(obj.optNullableString("city"), obj.optNullableString("state")).joinToString(", ").takeIf { it.isNotBlank() },
      obj.optNullableString("pincode")
    ).joinToString("\n").ifBlank { "—" }
  }
}
