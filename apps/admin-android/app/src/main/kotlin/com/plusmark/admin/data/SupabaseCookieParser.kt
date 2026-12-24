package com.plusmark.admin.data

import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.Base64

/**
 * Extracts Supabase `@supabase/ssr` session tokens from the WebView cookie header.
 * Supports plain JSON, URL-encoded JSON, `base64-<base64url>` values, and `.0/.1/...` chunks.
 * Pure Kotlin (no `org.json` stub dependency) so it runs identically on Android and JVM tests.
 */
object SupabaseCookieParser {
  private const val BASE64_PREFIX = "base64-"

  fun parse(cookieHeader: String?, projectRef: String): AdminSessionTokens? {
    if (cookieHeader.isNullOrBlank()) return null

    val cookies = LinkedHashMap<String, String>()
    cookieHeader.split(';').forEach { part ->
      val idx = part.indexOf('=')
      if (idx > 0) {
        val name = part.substring(0, idx).trim()
        val value = part.substring(idx + 1).trim()
        cookies[name] = value
      }
    }

    val targetBase = if (projectRef.isNotBlank()) "sb-${projectRef.lowercase()}-auth-token" else null
    val baseNames = buildList {
      if (targetBase != null) add(targetBase)
      cookies.keys
        .filter { it.startsWith("sb-") && it.contains("-auth-token") }
        .map { it.replace(Regex("\\.\\d+$"), "") }
        .distinct()
        .forEach { if (!contains(it)) add(it) }
    }

    for (baseName in baseNames) {
      val joined = assembleCookieValue(cookies, baseName) ?: continue
      val jsonText = decodeCookiePayload(joined) ?: continue
      val parsed = parseTokenJson(jsonText)
      if (parsed != null) return parsed
    }
    return null
  }

  private fun assembleCookieValue(cookies: Map<String, String>, baseName: String): String? {
    val direct = cookies[baseName]
    if (!direct.isNullOrBlank()) return direct

    val chunks = cookies.entries
      .mapNotNull { (key, value) ->
        if (!key.startsWith("$baseName.")) return@mapNotNull null
        val index = key.substring(baseName.length + 1).toIntOrNull() ?: return@mapNotNull null
        index to value
      }
      .sortedBy { it.first }

    if (chunks.isEmpty()) return null
    return chunks.joinToString(separator = "") { it.second }
  }

  private fun decodeCookiePayload(raw: String): String? {
    val urlDecoded = runCatching {
      URLDecoder.decode(raw, StandardCharsets.UTF_8.name())
    }.getOrDefault(raw).trim().trim('"')

    if (urlDecoded.startsWith("{")) return urlDecoded

    val candidate = if (urlDecoded.startsWith(BASE64_PREFIX)) {
      urlDecoded.removePrefix(BASE64_PREFIX)
    } else {
      urlDecoded
    }

    return runCatching {
      val padded = candidate.replace('-', '+').replace('_', '/').let { s ->
        val rem = s.length % 4
        if (rem == 0) s else s + "=".repeat(4 - rem)
      }
      val decoded = String(Base64.getDecoder().decode(padded), StandardCharsets.UTF_8)
      if (decoded.trimStart().startsWith("{")) decoded else null
    }.getOrNull()
  }

  private fun parseTokenJson(jsonText: String): AdminSessionTokens? {
    val access = extractJsonString(jsonText, "access_token")?.takeIf { it.isNotBlank() } ?: return null
    val refresh = extractJsonString(jsonText, "refresh_token")?.takeIf { it.isNotBlank() } ?: return null
    val expiresAt = extractJsonLong(jsonText, "expires_at") ?: 0L
    return AdminSessionTokens(access, refresh, expiresAt)
  }

  private fun extractJsonString(json: String, key: String): String? {
    val pattern = Regex(""""${Regex.escape(key)}"\s*:\s*"((?:\\.|[^"\\])*)"""")
    val raw = pattern.find(json)?.groupValues?.get(1) ?: return null
    return raw
      .replace("\\\"", "\"")
      .replace("\\\\", "\\")
      .replace("\\/", "/")
  }

  private fun extractJsonLong(json: String, key: String): Long? {
    val pattern = Regex(""""${Regex.escape(key)}"\s*:\s*(\d+)""")
    return pattern.find(json)?.groupValues?.get(1)?.toLongOrNull()
  }
}
