package com.plusmark.admin.alerts

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.plusmark.admin.data.PollResult
import java.util.concurrent.TimeUnit

class OrderAlertWorker(
  appContext: Context,
  params: WorkerParameters
) : CoroutineWorker(appContext, params) {

  override suspend fun doWork(): Result {
    return when (AlertPoller.poll(applicationContext, notifyNew = true)) {
      is PollResult.Ok, is PollResult.NotSignedIn, is PollResult.NotAdminOrMfaRequired -> Result.success()
      is PollResult.Error -> Result.retry()
    }
  }

  companion object {
    private const val WORK_NAME = "plusmark_admin_order_alert_worker"

    fun schedule(context: Context) {
      val constraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

      val request = PeriodicWorkRequestBuilder<OrderAlertWorker>(15, TimeUnit.MINUTES)
        .setConstraints(constraints)
        .build()

      WorkManager.getInstance(context).enqueueUniquePeriodicWork(
        WORK_NAME,
        ExistingPeriodicWorkPolicy.KEEP,
        request
      )
    }

    fun cancel(context: Context) {
      WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
    }
  }
}
