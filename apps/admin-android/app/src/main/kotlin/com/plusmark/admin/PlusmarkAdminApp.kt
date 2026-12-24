package com.plusmark.admin

import android.app.Application
import com.plusmark.admin.alerts.NotificationHelper
import com.plusmark.admin.alerts.OrderAlertWorker
import com.plusmark.admin.data.AlertPreferences

class PlusmarkAdminApp : Application() {
  lateinit var prefs: AlertPreferences
    private set

  override fun onCreate() {
    super.onCreate()
    prefs = AlertPreferences(this)
    NotificationHelper.ensureChannels(this)
    if (prefs.getSettings().backgroundPollingEnabled) {
      OrderAlertWorker.schedule(this)
    }
  }
}
