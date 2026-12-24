package com.plusmark.admin.alerts

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.plusmark.admin.MainActivity
import com.plusmark.admin.R
import com.plusmark.admin.data.AdminConfig
import com.plusmark.admin.data.AdminNotification

object NotificationHelper {
  const val CHANNEL_NEW_ORDERS = "plusmark_new_orders"
  const val CHANNEL_ORDER_ALERTS = "plusmark_order_alerts"
  const val CHANNEL_ORDER_UPDATES = "plusmark_order_updates"
  const val CHANNEL_MONITOR_SERVICE = "plusmark_monitor_service"

  const val SERVICE_NOTIFICATION_ID = 4100
  private const val TEST_NOTIFICATION_ID = 4101
  private const val GROUP_KEY_ORDERS = "com.plusmark.admin.ORDER_ALERTS"

  fun ensureChannels(context: Context) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val defaultSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    val audioAttrs = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    val newOrders = NotificationChannel(
      CHANNEL_NEW_ORDERS,
      "New Orders",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Urgent sound and vibration alerts whenever a customer places an order."
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 280, 140, 280)
      setSound(defaultSound, audioAttrs)
      enableLights(true)
      setShowBadge(true)
    }

    val alerts = NotificationChannel(
      CHANNEL_ORDER_ALERTS,
      "Cancellations & Dispatch Alerts",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Alerts for cancelled orders, RTOs, and failed automatic courier bookings."
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 200, 120, 200)
      setSound(defaultSound, audioAttrs)
      setShowBadge(true)
    }

    val updates = NotificationChannel(
      CHANNEL_ORDER_UPDATES,
      "Courier & Dispatch Updates",
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = "Updates when couriers are auto-assigned to orders."
      setShowBadge(true)
    }

    val service = NotificationChannel(
      CHANNEL_MONITOR_SERVICE,
      "Live Order Monitor",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Silent status notification while live 15-second order monitoring is active."
      setShowBadge(false)
      setSound(null, null)
      enableVibration(false)
    }

    manager.createNotificationChannels(listOf(newOrders, alerts, updates, service))
  }

  fun hasPostPermission(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
    return ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
  }

  fun postOrderNotification(
    context: Context,
    item: AdminNotification,
    soundEnabled: Boolean
  ) {
    if (!hasPostPermission(context)) return
    ensureChannels(context)

    val channelId = when (item.kind) {
      "new_order" -> CHANNEL_NEW_ORDERS
      "order_cancelled", "auto_failed" -> CHANNEL_ORDER_ALERTS
      else -> CHANNEL_ORDER_UPDATES
    }

    val safePath = AdminConfig.sanitizeAdminPath(item.actionHref)
    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(AdminConfig.EXTRA_TARGET_PATH, safePath)
    }
    val reqCode = item.id.hashCode()
    val pending = PendingIntent.getActivity(
      context,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val bodyText = item.body?.takeIf { it.isNotBlank() } ?: "Tap to open this order in Plusmark Admin."
    val builder = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(R.drawable.ic_stat_plusmark)
      .setColor(0xFF04296B.toInt())
      .setContentTitle(item.title)
      .setContentText(bodyText)
      .setStyle(NotificationCompat.BigTextStyle().bigText(bodyText))
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(
        if (item.isUrgent) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT
      )
      .setAutoCancel(true)
      .setContentIntent(pending)
      .setGroup(GROUP_KEY_ORDERS)

    if (!soundEnabled) {
      builder.setSilent(true)
    } else if (item.isUrgent) {
      builder.setDefaults(NotificationCompat.DEFAULT_ALL)
    }

    runCatching {
      NotificationManagerCompat.from(context).notify(reqCode, builder.build())
    }
  }

  fun postTestAlert(context: Context, soundEnabled: Boolean) {
    if (!hasPostPermission(context)) return
    ensureChannels(context)

    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(AdminConfig.EXTRA_TARGET_PATH, "/admin/orders")
    }
    val pending = PendingIntent.getActivity(
      context,
      TEST_NOTIFICATION_ID,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = NotificationCompat.Builder(context, CHANNEL_NEW_ORDERS)
      .setSmallIcon(R.drawable.ic_stat_plusmark)
      .setColor(0xFFFB5B00.toInt())
      .setContentTitle("Test Alert: New Order on Plusmark")
      .setContentText("Notifications & sound are working! Tap to open Orders.")
      .setStyle(
        NotificationCompat.BigTextStyle()
          .bigText("Notifications & sound are working! Real new orders, cancellations, and dispatch failures will alert you here.")
      )
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(pending)

    if (!soundEnabled) {
      builder.setSilent(true)
    } else {
      builder.setDefaults(NotificationCompat.DEFAULT_ALL)
    }

    runCatching {
      NotificationManagerCompat.from(context).notify(TEST_NOTIFICATION_ID, builder.build())
    }
  }

  fun buildServiceNotification(context: Context): Notification {
    ensureChannels(context)
    val openIntent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(AdminConfig.EXTRA_TARGET_PATH, "/admin/orders")
    }
    val pending = PendingIntent.getActivity(
      context,
      SERVICE_NOTIFICATION_ID,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return NotificationCompat.Builder(context, CHANNEL_MONITOR_SERVICE)
      .setSmallIcon(R.drawable.ic_stat_plusmark)
      .setColor(0xFF04296B.toInt())
      .setContentTitle("Plusmark Order Monitor Active")
      .setContentText("Watching for new orders and dispatch alerts every 15 seconds.")
      .setOngoing(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setContentIntent(pending)
      .build()
  }
}
