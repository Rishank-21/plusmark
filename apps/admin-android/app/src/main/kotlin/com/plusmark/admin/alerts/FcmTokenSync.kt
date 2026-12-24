package com.plusmark.admin.alerts

import android.content.Context
import android.os.Build
import com.google.firebase.messaging.FirebaseMessaging
import com.plusmark.admin.data.AdminSessionRunner
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.SupabaseAdminApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Coordinates Firebase Cloud Messaging (FCM) device registration with Supabase
 * without ever crashing if Play Services or the backend push migration is not live yet.
 */
object FcmTokenSync {
  private fun deviceLabel(): String =
    listOfNotNull(
      Build.MANUFACTURER?.replaceFirstChar { it.uppercase() },
      Build.MODEL
    ).joinToString(" ").ifBlank { "Android Admin" }

  fun fetchAndRegister(context: Context, onStatusChanged: ((String) -> Unit)? = null) {
    val appCtx = context.applicationContext
    val prefs = AlertPreferences(appCtx)
    runCatching {
      FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
        if (!task.isSuccessful) {
          val status = "FCM token unavailable on this device"
          prefs.setFcmSyncStatus(status)
          onStatusChanged?.invoke(status)
          return@addOnCompleteListener
        }
        val token = task.result?.takeIf { it.isNotBlank() } ?: return@addOnCompleteListener
        prefs.saveFcmToken(token)
        CoroutineScope(Dispatchers.IO).launch {
          val status = registerTokenBlocking(appCtx, token)
          onStatusChanged?.invoke(status)
        }
      }
    }.onFailure {
      val status = "Firebase unavailable"
      prefs.setFcmSyncStatus(status)
      onStatusChanged?.invoke(status)
    }
  }

  fun registerTokenBlocking(context: Context, token: String): String {
    val prefs = AlertPreferences(context.applicationContext)
    prefs.saveFcmToken(token)
    if (prefs.getSession() == null) {
      val status = "Token ready · sign in to register"
      prefs.setFcmSyncStatus(status)
      return status
    }
    val api = SupabaseAdminApi()
    val res = AdminSessionRunner.execute(prefs, api) { accessToken ->
      api.registerPushToken(accessToken, token, deviceLabel())
    }
    val suffix = token.takeLast(6)
    val status = when (res) {
      is ApiResponse.Success -> "Synced (…$suffix)"
      is ApiResponse.HttpError ->
        if (res.code == 404) "Token ready (…$suffix) · run push migration to sync"
        else "Sync failed (${res.code})"
      is ApiResponse.NetworkError -> "Offline · will retry"
    }
    prefs.setFcmSyncStatus(status)
    return status
  }

  fun unregisterBlocking(accessToken: String, token: String?) {
    if (token.isNullOrBlank()) return
    runCatching {
      SupabaseAdminApi().unregisterPushToken(accessToken, token)
    }
  }
}
