package com.plusmark.admin.alerts

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.plusmark.admin.data.AlertPreferences

class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
    val settings = AlertPreferences(context).getSettings()
    if (settings.backgroundPollingEnabled) {
      OrderAlertWorker.schedule(context)
    }
    if (settings.liveMonitorEnabled && AlertPreferences(context).getSession() != null) {
      OrderAlertService.start(context)
    }
  }
}
