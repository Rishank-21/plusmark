package com.plusmark.admin.alerts

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Optional foreground monitor polling Supabase every 15 seconds for near-instant
 * new order, cancellation, and courier-failure alerts during business hours.
 */
class OrderAlertService : Service() {
  private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var pollJob: Job? = null

  override fun onCreate() {
    super.onCreate()
    NotificationHelper.ensureChannels(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopSelf()
      return START_NOT_STICKY
    }

    val notification = NotificationHelper.buildServiceNotification(this)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NotificationHelper.SERVICE_NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
      )
    } else {
      startForeground(NotificationHelper.SERVICE_NOTIFICATION_ID, notification)
    }

    if (pollJob?.isActive != true) {
      pollJob = serviceScope.launch {
        while (isActive) {
          runCatching { AlertPoller.poll(applicationContext, notifyNew = true) }
          delay(POLL_INTERVAL_MS)
        }
      }
    }

    return START_STICKY
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    // Gracefully yield to periodic WorkManager if Android enforces the daily dataSync budget.
    OrderAlertWorker.schedule(applicationContext)
    stopSelf(startId)
  }

  override fun onDestroy() {
    pollJob?.cancel()
    serviceScope.cancel()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    private const val ACTION_STOP = "com.plusmark.admin.ACTION_STOP_MONITOR"
    private const val POLL_INTERVAL_MS = 15_000L

    fun start(context: Context) {
      val intent = Intent(context, OrderAlertService::class.java)
      runCatching { ContextCompat.startForegroundService(context, intent) }
    }

    fun stop(context: Context) {
      val intent = Intent(context, OrderAlertService::class.java).apply { action = ACTION_STOP }
      runCatching { context.stopService(intent) }
    }
  }
}
