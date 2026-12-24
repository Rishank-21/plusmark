package com.plusmark.admin.alerts

import android.content.Context
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.PollResult
import com.plusmark.admin.data.SupabaseAdminApi
import java.time.Instant

object AlertPoller {
  private const val RECENT_FIRST_SYNC_WINDOW_SEC = 10L * 60L

  fun poll(context: Context, notifyNew: Boolean = true): PollResult {
    val prefs = AlertPreferences(context)
    val api = SupabaseAdminApi()
    var session = prefs.getSession() ?: return PollResult.NotSignedIn

    if (session.isExpiringSoon()) {
      when (val refreshed = api.refreshSession(session.refreshToken)) {
        is ApiResponse.Success -> {
          session = refreshed.value
          prefs.saveSession(session)
        }
        is ApiResponse.HttpError -> {
          if (refreshed.code == 400 || refreshed.code == 401) {
            prefs.clearSession()
            prefs.setLastError("Admin session expired — please sign in again.")
            return PollResult.NotSignedIn
          }
          prefs.setLastError("Auth refresh failed (${refreshed.code}).")
          return PollResult.Error("Auth refresh failed (${refreshed.code}).")
        }
        is ApiResponse.NetworkError -> {
          prefs.setLastError("Network issue while refreshing session.")
          return PollResult.Error(refreshed.message)
        }
      }
    }

    var res = api.fetchNotifications(session.accessToken, limit = 50)
    if (res is ApiResponse.HttpError && res.code == 401) {
      when (val refreshed = api.refreshSession(session.refreshToken)) {
        is ApiResponse.Success -> {
          session = refreshed.value
          prefs.saveSession(session)
          res = api.fetchNotifications(session.accessToken, limit = 50)
        }
        is ApiResponse.HttpError -> {
          prefs.clearSession()
          prefs.setLastError("Session expired — please sign in again.")
          return PollResult.NotSignedIn
        }
        is ApiResponse.NetworkError -> {
          prefs.setLastError("Network issue while checking alerts.")
          return PollResult.Error(refreshed.message)
        }
      }
    }

    return when (val finalRes = res) {
      is ApiResponse.Success -> {
        val items = finalRes.value
        val unread = items.count { it.isUnread }
        prefs.saveCachedNotifications(items)
        prefs.setUnreadCount(unread)
        prefs.setLastCheckedAtMs(System.currentTimeMillis())
        prefs.setLastError(null)

        val seen = prefs.getSeenIds()
        val firstSync = !prefs.isInitialSyncDone()
        val nowSec = System.currentTimeMillis() / 1000L

        val newlyAlerted = if (!notifyNew) {
          emptyList()
        } else if (firstSync) {
          // On very first sync, only alert for brand-new unread items from the last 10 minutes
          // so the owner is not spammed by historical orders.
          items.filter { item ->
            item.isUnread && isWithinWindow(item.createdAt, nowSec, RECENT_FIRST_SYNC_WINDOW_SEC)
          }
        } else {
          items.filter { item -> item.isUnread && item.id !in seen }
        }

        val soundEnabled = prefs.getSettings().soundEnabled
        newlyAlerted.take(5).asReversed().forEach { item ->
          NotificationHelper.postOrderNotification(context, item, soundEnabled)
        }

        prefs.addSeenIds(items.map { it.id })
        if (firstSync) prefs.markInitialSyncDone()

        PollResult.Ok(items = items, newlyAlerted = newlyAlerted)
      }
      is ApiResponse.HttpError -> {
        if (finalRes.code == 403 || finalRes.code == 401) {
          val msg = "Admin MFA session needed — please sign in again."
          prefs.setLastError(msg)
          PollResult.NotAdminOrMfaRequired
        } else {
          val msg = "Server returned ${finalRes.code}"
          prefs.setLastError(msg)
          PollResult.Error(msg)
        }
      }
      is ApiResponse.NetworkError -> {
        prefs.setLastError("Offline — retrying automatically.")
        PollResult.Error(finalRes.message)
      }
    }
  }

  fun markRead(context: Context, ids: List<String>? = null): Boolean {
    val prefs = AlertPreferences(context)
    val api = SupabaseAdminApi()
    val res = com.plusmark.admin.data.AdminSessionRunner.execute(prefs, api) { token ->
      api.markNotificationsRead(token, ids)
    }
    if (res is ApiResponse.Success) {
      val cached = prefs.loadCachedNotifications().map { item ->
        if (ids == null || item.id in ids) item.copy(readAt = item.readAt ?: Instant.now().toString()) else item
      }
      prefs.saveCachedNotifications(cached)
      prefs.setUnreadCount(cached.count { it.isUnread })
      return true
    }
    return false
  }

  private fun isWithinWindow(isoTimestamp: String, nowEpochSec: Long, windowSec: Long): Boolean {
    val parsed = runCatching { Instant.parse(isoTimestamp).epochSecond }.getOrNull() ?: return false
    return (nowEpochSec - parsed) in 0..windowSec
  }
}
