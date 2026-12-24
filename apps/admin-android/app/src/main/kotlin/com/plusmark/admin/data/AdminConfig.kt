package com.plusmark.admin.data

import com.plusmark.admin.BuildConfig
import java.net.URI

object AdminConfig {
  val ADMIN_BASE_URL: String = BuildConfig.ADMIN_BASE_URL.trimEnd('/')
  val SUPABASE_URL: String = BuildConfig.SUPABASE_URL.trimEnd('/')
  val SUPABASE_ANON_KEY: String = BuildConfig.SUPABASE_ANON_KEY

  val ADMIN_HOST: String by lazy {
    runCatching { URI(ADMIN_BASE_URL).host?.lowercase().orEmpty() }.getOrDefault("")
  }

  val SUPABASE_PROJECT_REF: String by lazy {
    runCatching {
      URI(SUPABASE_URL).host?.substringBefore('.')?.lowercase().orEmpty()
    }.getOrDefault("")
  }

  const val EXTRA_TARGET_PATH = "com.plusmark.admin.EXTRA_TARGET_PATH"

  /** Ensures notification deep-links and redirects only ever open trusted `/admin` paths. */
  fun sanitizeAdminPath(raw: String?): String {
    if (raw.isNullOrBlank()) return "/admin/orders"
    val trimmed = raw.trim()
    if (trimmed.startsWith("/admin") && !trimmed.contains("://") && !trimmed.startsWith("//")) {
      return trimmed
    }
    val parsed = runCatching { URI(trimmed) }.getOrNull() ?: return "/admin/orders"
    if (parsed.scheme.equals("https", ignoreCase = true) &&
      parsed.host.equals(ADMIN_HOST, ignoreCase = true) &&
      (parsed.path.orEmpty() == "/admin" || parsed.path.orEmpty().startsWith("/admin/"))
    ) {
      val query = if (!parsed.query.isNullOrBlank()) "?${parsed.query}" else ""
      return "${parsed.path}$query"
    }
    return "/admin/orders"
  }

  fun adminUrl(path: String): String = "$ADMIN_BASE_URL${sanitizeAdminPath(path)}"

  fun isTrustedAdminHost(host: String?): Boolean =
    !host.isNullOrBlank() && host.equals(ADMIN_HOST, ignoreCase = true)
}
