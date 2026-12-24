package com.plusmark.admin.data

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject

class AlertPreferences(context: Context) {
  private val prefs: SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private val _unreadCount = MutableStateFlow(getUnreadCount())
  val unreadCount: StateFlow<Int> = _unreadCount.asStateFlow()

  private val _hasSession = MutableStateFlow(getSession() != null)
  val hasSession: StateFlow<Boolean> = _hasSession.asStateFlow()

  fun getSession(): AdminSessionTokens? {
    val access = prefs.getString(KEY_ACCESS_TOKEN, null)?.takeIf { it.isNotBlank() } ?: return null
    val refresh = prefs.getString(KEY_REFRESH_TOKEN, null)?.takeIf { it.isNotBlank() } ?: return null
    val expires = prefs.getLong(KEY_EXPIRES_AT, 0L)
    return AdminSessionTokens(access, refresh, expires)
  }

  fun saveSession(tokens: AdminSessionTokens) {
    prefs.edit()
      .putString(KEY_ACCESS_TOKEN, tokens.accessToken)
      .putString(KEY_REFRESH_TOKEN, tokens.refreshToken)
      .putLong(KEY_EXPIRES_AT, tokens.expiresAtEpochSec)
      .apply()
    _hasSession.value = true
  }

  fun clearSession() {
    prefs.edit()
      .remove(KEY_ACCESS_TOKEN)
      .remove(KEY_REFRESH_TOKEN)
      .remove(KEY_EXPIRES_AT)
      .apply()
    _hasSession.value = false
  }

  fun getSettings(): AlertSettings = AlertSettings(
    liveMonitorEnabled = prefs.getBoolean(KEY_LIVE_MONITOR, false),
    backgroundPollingEnabled = prefs.getBoolean(KEY_BG_POLLING, true),
    soundEnabled = prefs.getBoolean(KEY_SOUND_ENABLED, true)
  )

  fun setLiveMonitorEnabled(enabled: Boolean) {
    prefs.edit().putBoolean(KEY_LIVE_MONITOR, enabled).apply()
  }

  fun setBackgroundPollingEnabled(enabled: Boolean) {
    prefs.edit().putBoolean(KEY_BG_POLLING, enabled).apply()
  }

  fun setSoundEnabled(enabled: Boolean) {
    prefs.edit().putBoolean(KEY_SOUND_ENABLED, enabled).apply()
  }

  fun isInitialSyncDone(): Boolean = prefs.getBoolean(KEY_INITIAL_SYNC_DONE, false)

  fun markInitialSyncDone() {
    prefs.edit().putBoolean(KEY_INITIAL_SYNC_DONE, true).apply()
  }

  fun getSeenIds(): Set<String> =
    prefs.getStringSet(KEY_SEEN_IDS, emptySet())?.toSet() ?: emptySet()

  fun addSeenIds(ids: Collection<String>) {
    if (ids.isEmpty()) return
    val merged = LinkedHashSet<String>()
    merged.addAll(ids)
    merged.addAll(getSeenIds())
    val capped = merged.take(MAX_SEEN_IDS).toSet()
    prefs.edit().putStringSet(KEY_SEEN_IDS, capped).apply()
  }

  fun getUnreadCount(): Int = prefs.getInt(KEY_UNREAD_COUNT, 0)

  fun setUnreadCount(count: Int) {
    val clean = count.coerceAtLeast(0)
    prefs.edit().putInt(KEY_UNREAD_COUNT, clean).apply()
    _unreadCount.value = clean
  }

  fun getLastCheckedAtMs(): Long = prefs.getLong(KEY_LAST_CHECKED_MS, 0L)

  fun setLastCheckedAtMs(ms: Long) {
    prefs.edit().putLong(KEY_LAST_CHECKED_MS, ms).apply()
  }

  fun getLastError(): String? = prefs.getString(KEY_LAST_ERROR, null)

  fun setLastError(error: String?) {
    prefs.edit().putString(KEY_LAST_ERROR, error).apply()
  }

  fun getFcmToken(): String? = prefs.getString(KEY_FCM_TOKEN, null)?.takeIf { it.isNotBlank() }

  fun saveFcmToken(token: String) {
    prefs.edit().putString(KEY_FCM_TOKEN, token.trim()).apply()
  }

  fun getFcmSyncStatus(): String = prefs.getString(KEY_FCM_SYNC_STATUS, "Initializing…") ?: "Initializing…"

  fun setFcmSyncStatus(status: String) {
    prefs.edit().putString(KEY_FCM_SYNC_STATUS, status).apply()
  }

  fun saveCachedNotifications(items: List<AdminNotification>) {
    val arr = JSONArray()
    items.take(40).forEach { n ->
      arr.put(
        JSONObject().apply {
          put("id", n.id)
          put("order_id", n.orderId ?: JSONObject.NULL)
          put("kind", n.kind)
          put("title", n.title)
          put("body", n.body ?: JSONObject.NULL)
          put("action_href", n.actionHref)
          put("read_at", n.readAt ?: JSONObject.NULL)
          put("created_at", n.createdAt)
        }
      )
    }
    prefs.edit().putString(KEY_CACHED_ITEMS, arr.toString()).apply()
  }

  fun loadCachedNotifications(): List<AdminNotification> {
    val raw = prefs.getString(KEY_CACHED_ITEMS, null) ?: return emptyList()
    return runCatching {
      val arr = JSONArray(raw)
      buildList {
        for (i in 0 until arr.length()) {
          val obj = arr.getJSONObject(i)
          add(
            AdminNotification(
              id = obj.optString("id"),
              orderId = obj.optString("order_id").takeIf { it.isNotBlank() && it != "null" },
              kind = obj.optString("kind", "new_order"),
              title = obj.optString("title", "Order alert"),
              body = obj.optString("body").takeIf { it.isNotBlank() && it != "null" },
              actionHref = AdminConfig.sanitizeAdminPath(obj.optString("action_href")),
              readAt = obj.optString("read_at").takeIf { it.isNotBlank() && it != "null" },
              createdAt = obj.optString("created_at")
            )
          )
        }
      }.filter { it.id.isNotBlank() }
    }.getOrDefault(emptyList())
  }

  companion object {
    private const val PREFS_NAME = "plusmark_admin_alerts_prefs"
    private const val KEY_ACCESS_TOKEN = "access_token"
    private const val KEY_REFRESH_TOKEN = "refresh_token"
    private const val KEY_EXPIRES_AT = "expires_at_epoch_sec"
    private const val KEY_LIVE_MONITOR = "live_monitor_enabled"
    private const val KEY_BG_POLLING = "bg_polling_enabled"
    private const val KEY_SOUND_ENABLED = "sound_enabled"
    private const val KEY_INITIAL_SYNC_DONE = "initial_sync_done"
    private const val KEY_SEEN_IDS = "seen_notification_ids"
    private const val KEY_UNREAD_COUNT = "unread_count"
    private const val KEY_LAST_CHECKED_MS = "last_checked_ms"
    private const val KEY_LAST_ERROR = "last_error"
    private const val KEY_FCM_TOKEN = "fcm_token"
    private const val KEY_FCM_SYNC_STATUS = "fcm_sync_status"
    private const val KEY_CACHED_ITEMS = "cached_notifications_json"
    private const val MAX_SEEN_IDS = 120
  }
}
