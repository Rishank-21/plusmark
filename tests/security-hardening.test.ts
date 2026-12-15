import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function readRel(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("Security Hardening — Secrets & Admin-Only Policies", () => {
  it("restricts site_content_read RLS to public.is_admin() or explicit storefront keys only", () => {
    const sql = readRel("supabase/migrations/20270101000033_security_hardening_secrets.sql");

    expect(sql).toContain("drop policy if exists site_content_read on public.site_content");
    expect(sql).toContain("create policy site_content_read on public.site_content");
    expect(sql).not.toMatch(/create policy site_content_read[\s\S]*for select[\s\S]*using\s*\(\s*true\s*\)/i);
    expect(sql).toContain("public.is_admin()");

    // Public storefront keys must remain allowlisted so SSR & storefront client stay working
    for (const publicKey of [
      "announcement",
      "header_nav",
      "storefront_theme",
      "hero_config",
      "mid_banner_config",
      "collection_series_meta",
      "marketplace_prices",
      "compare_curation",
      "product_review_settings",
      "storefront_checkout_gst",
      "prepaid_cancellation_policy",
      "product_seo_overrides",
      "site_seo_config"
    ]) {
      expect(sql).toContain(`'${publicKey}'`);
    }

    // Internal / PII / admin-only site_content keys must NOT be in the public allowlist array
    const allowlistMatch = sql.match(/key = any \(array\[([\s\S]*?)\]\)/i);
    expect(allowlistMatch).not.toBeNull();
    const allowlistBody = allowlistMatch?.[1] ?? "";
    expect(allowlistBody).not.toContain("logistics_settings");
    expect(allowlistBody).not.toContain("admin_product_presets");
    expect(allowlistBody).not.toContain("shiprocket_order_sync");

    // Sensitive tables remain revoked from anon
    for (const tbl of [
      "public.logistics_providers",
      "public.shipment_webhook_events",
      "public.admin_ai_settings",
      "public.admin_ai_audit_logs",
      "public.admin_notifications",
      "public.variant_costs",
      "public.app_config"
    ]) {
      expect(sql).toContain(tbl);
    }

    // Internal helper RPCs explicitly revoke execute from public, anon, authenticated
    for (const fnName of [
      "_place_order",
      "compute_cart",
      "process_logistics_webhook_update",
      "_set_order_status",
      "_mark_shipment_rto",
      "claim_due_auto_dispatch_orders",
      "complete_auto_dispatch_order"
    ]) {
      expect(sql).toContain(`'${fnName}'`);
    }
    expect(sql).toContain("from public, anon, authenticated");
  });

  it("requires a configured webhook secret via headers only in logistics-webhook Edge Function", () => {
    const fn = readRel("supabase/functions/logistics-webhook/index.ts");

    expect(fn).toContain("webhook_secret_not_configured");
    expect(fn).toContain("invalid_webhook_secret");
    expect(fn).toContain("invalid_provider");
    expect(fn).toContain("payload_too_large");
    expect(fn).toContain("timingSafeEqual(expectedSecret, provided)");
    expect(fn).toContain('req.headers.get("x-api-key")');
    expect(fn).toContain('req.headers.get("x-webhook-secret")');

    // Secret must NEVER be read from URL query parameters (?secret=)
    expect(fn).not.toContain('searchParams.get("secret")');
    // Must not keep optional bypass `if (expectedSecret)`
    expect(fn).not.toMatch(/if\s*\(\s*expectedSecret\s*\)/);
  });

  it("enforces is_admin (role + unblocked) and MFA aal2 in both verifyCallerAdmin and media requestAdmin", () => {
    const adminAuth = readRel("src/lib/server/admin-auth.ts");
    expect(adminAuth).toContain('client.rpc("is_admin")');
    expect(adminAuth).toContain("isAdm !== true");
    expect(adminAuth).toContain('aal?.currentLevel !== "aal2"');

    const mediaAuth = readRel("src/lib/server/media-auth.ts");
    expect(mediaAuth).toContain('client.rpc("is_admin")');
    expect(mediaAuth).toContain("isAdm !== true");
    expect(mediaAuth).toContain('aal?.currentLevel !== "aal2"');
    expect(mediaAuth).not.toContain("serverSupabase()");
  });

  it("gates every /api/admin route with verifyCallerAdmin", () => {
    const adminApiDir = path.join(ROOT, "src", "app", "api", "admin");
    const routeFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name === "route.ts") routeFiles.push(full);
      }
    };
    walk(adminApiDir);
    expect(routeFiles.length).toBeGreaterThan(10);
    for (const file of routeFiles) {
      const src = fs.readFileSync(file, "utf8");
      expect(src, `${file} must call verifyCallerAdmin`).toContain("verifyCallerAdmin(");
    }
  });
});
