package com.plusmark.admin.alerts

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.plusmark.admin.data.AdminConfig
import com.plusmark.admin.data.AdminNotification
import com.plusmark.admin.data.AlertPreferences
import java.time.Instant
import java.util.UUID

/**
 * Receives instant Firebase Cloud Messaging push alerts from Supabase (`send-admin-push`)
 * and routes them onto Plusmark's existing notification channels.
 */
class PlusmarkMessagingService : FirebaseMessagingService() {

  override fun onNewToken(token: String) {
    super.onNewToken(token)
    FcmTokenSync.registerTokenBlocking(applicationContext, token)
  }

  override fun onMessageReceived(message: RemoteMessage) {
    super.onMessageReceived(message)
    val data = message.data
    val prefs = AlertPreferences(applicationContext)

    val id = data["notification_id"]?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString()
    val orderId = data["order_id"]?.takeIf { it.isNotBlank() }
    val kind = data["kind"]?.takeIf { it.isNotBlank() } ?: "new_order"
    val title = data["title"]?.takeIf { it.isNotBlank() }
      ?: message.notification?.title?.takeIf { it.isNotBlank() }
      ?: "Plusmark Order Alert"
    val body = data["body"]?.takeIf { it.isNotBlank() }
      ?: message.notification?.body
    val defaultHref = if (orderId != null) "/admin/orders/$orderId" else "/admin/orders"
    val actionHref = AdminConfig.sanitizeAdminPath(data["action_href"] ?: defaultHref)

    val item = AdminNotification(
      id = id,
      orderId = orderId,
      kind = kind,
      title = title,
      body = body,
      actionHref = actionHref,
      readAt = null,
      createdAt = Instant.now().toString()
    )

    NotificationHelper.postOrderNotification(
      context = applicationContext,
      item = item,
      soundEnabled = prefs.getSettings().soundEnabled
    )

    // Keep cached feed and unread badge synced without posting a duplicate notification.
    runCatching {
      AlertPoller.poll(applicationContext, notifyNew = false)
    }
  }
}
