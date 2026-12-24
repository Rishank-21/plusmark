package com.plusmark.admin

import com.plusmark.admin.data.AdminConfig
import com.plusmark.admin.data.SupabaseCookieParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.Base64

class SupabaseCookieParserTest {
  private val sampleJson =
    """{"access_token":"jwt_access_123","refresh_token":"ref_456","expires_at":1893456000}"""

  @Test
  fun parsesPlainUrlEncodedCookie() {
    val encoded = URLEncoder.encode(sampleJson, StandardCharsets.UTF_8.name())
    val header = "other=1; sb-tlosrpkmkomdxfbjivvu-auth-token=$encoded; foo=bar"
    val parsed = SupabaseCookieParser.parse(header, "tlosrpkmkomdxfbjivvu")
    assertNotNull(parsed)
    assertEquals("jwt_access_123", parsed!!.accessToken)
    assertEquals("ref_456", parsed.refreshToken)
    assertEquals(1893456000L, parsed.expiresAtEpochSec)
  }

  @Test
  fun parsesBase64ChunkedSsrCookies() {
    val b64 = "base64-" + Base64.getUrlEncoder().withoutPadding()
      .encodeToString(sampleJson.toByteArray(StandardCharsets.UTF_8))
    val mid = b64.length / 2
    val header = "sb-tlosrpkmkomdxfbjivvu-auth-token.0=${b64.substring(0, mid)}; " +
      "sb-tlosrpkmkomdxfbjivvu-auth-token.1=${b64.substring(mid)}"
    val parsed = SupabaseCookieParser.parse(header, "tlosrpkmkomdxfbjivvu")
    assertNotNull(parsed)
    assertEquals("jwt_access_123", parsed!!.accessToken)
    assertEquals("ref_456", parsed.refreshToken)
  }

  @Test
  fun returnsNullForInvalidOrMissingCookies() {
    assertNull(SupabaseCookieParser.parse("theme=light; foo=bar", "tlosrpkmkomdxfbjivvu"))
    assertNull(SupabaseCookieParser.parse("sb-tlosrpkmkomdxfbjivvu-auth-token=not-json", "tlosrpkmkomdxfbjivvu"))
  }

  @Test
  fun sanitizesDeepLinkPathsSafely() {
    assertEquals("/admin/orders/abc-123", AdminConfig.sanitizeAdminPath("/admin/orders/abc-123"))
    assertEquals("/admin/orders", AdminConfig.sanitizeAdminPath("https://evil.example/admin/orders"))
    assertEquals("/admin/orders", AdminConfig.sanitizeAdminPath("//evil.example/admin"))
    assertEquals("/admin/orders", AdminConfig.sanitizeAdminPath("javascript:alert(1)"))
  }

  @Test
  fun formatsIndianCurrencyAndExtractsOrderId() {
    assertEquals("₹1,25,000", com.plusmark.admin.data.formatInr(125000.0))
    assertEquals("₹499.50", com.plusmark.admin.data.formatInr(499.5))
    assertEquals(
      "fe9da27f-72c9-4d64-8712-c58b8b662e5c",
      com.plusmark.admin.data.extractOrderIdFromHref("/admin/orders/fe9da27f-72c9-4d64-8712-c58b8b662e5c")
    )
    assertNull(com.plusmark.admin.data.extractOrderIdFromHref("/admin/orders"))
  }
}
