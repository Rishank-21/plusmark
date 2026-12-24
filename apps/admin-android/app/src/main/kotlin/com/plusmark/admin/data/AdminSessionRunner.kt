package com.plusmark.admin.data

/**
 * Executes an authenticated Supabase call using the saved AAL2 session,
 * transparently refreshing expiring tokens and retrying once on HTTP 401.
 */
object AdminSessionRunner {
  fun <T> execute(
    prefs: AlertPreferences,
    api: SupabaseAdminApi = SupabaseAdminApi(),
    block: (accessToken: String) -> ApiResponse<T>
  ): ApiResponse<T> {
    var session = prefs.getSession() ?: return ApiResponse.HttpError(401, "Not signed in")

    if (session.isExpiringSoon()) {
      when (val refreshed = api.refreshSession(session.refreshToken)) {
        is ApiResponse.Success -> {
          session = refreshed.value
          prefs.saveSession(session)
        }
        is ApiResponse.HttpError -> {
          if (refreshed.code == 400 || refreshed.code == 401) {
            prefs.clearSession()
            return ApiResponse.HttpError(401, "Session expired — please sign in again.")
          }
          return refreshed
        }
        is ApiResponse.NetworkError -> return refreshed
      }
    }

    val first = block(session.accessToken)
    if (first is ApiResponse.HttpError && first.code == 401) {
      when (val refreshed = api.refreshSession(session.refreshToken)) {
        is ApiResponse.Success -> {
          prefs.saveSession(refreshed.value)
          return block(refreshed.value.accessToken)
        }
        is ApiResponse.HttpError -> {
          prefs.clearSession()
          return ApiResponse.HttpError(401, "Session expired — please sign in again.")
        }
        is ApiResponse.NetworkError -> return refreshed
      }
    }
    return first
  }
}
