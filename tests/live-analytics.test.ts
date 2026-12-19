import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

describe("Live Store Analytics & Carts — security and schema invariants", () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20270101000035_live_store_analytics.sql"),
    "utf8"
  );
  const analyticsSrc = fs.readFileSync(path.join(ROOT, "src/lib/analytics.ts"), "utf8");
  const cartSrc = fs.readFileSync(path.join(ROOT, "src/state/cart.tsx"), "utf8");
  const trackerSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/AnalyticsTracker.tsx"), "utf8");

  it("closes raw analytics and guest cart tables with RLS and revokes direct client grants", () => {
    expect(migrationSql).toContain("alter table public.store_analytics_events enable row level security;");
    expect(migrationSql).toContain("revoke all on public.store_analytics_events from anon, authenticated;");
    expect(migrationSql).toContain("alter table public.guest_cart_snapshots enable row level security;");
    expect(migrationSql).toContain("revoke all on public.guest_cart_snapshots from anon, authenticated;");
  });

  it("gates admin_live_stats strictly behind require_admin() and revokes anon/public execute", () => {
    expect(migrationSql).toContain("perform public.require_admin();");
    expect(migrationSql).toContain("revoke all on function public.admin_live_stats(text) from public, anon;");
    expect(migrationSql).toContain("grant execute on function public.admin_live_stats(text) to authenticated, service_role;");
  });

  it("rate-limits public ingest RPCs, skips /admin paths, and prunes old rows probabilistically", () => {
    expect(migrationSql).toContain("public._rate_ok('ev:ip:' || v_ip, 120, 60)");
    expect(migrationSql).toContain("public._rate_ok('gcart:ip:' || v_ip, 40, 60)");
    expect(migrationSql).toContain("v_path = '/admin' or v_path like '/admin/%'");
    expect(migrationSql).toContain("interval '45 days'");
    expect(migrationSql).toContain("interval '30 days'");
    expect(migrationSql).toContain("grant execute on function public.sync_guest_cart_snapshot(text, jsonb) to anon;");
    expect(migrationSql).toContain("revoke all on function public.sync_guest_cart_snapshot(text, jsonb) from public, authenticated;");
  });

  it("skips empty guest cart sync RPCs, ignores /admin routes, and stays non-blocking on the storefront", () => {
    expect(analyticsSrc).toContain('if (path === "/admin" || path.startsWith("/admin/")) return;');
    expect(trackerSrc).toContain('if (pathname === "/admin" || pathname.startsWith("/admin/")) return;');
    expect(analyticsSrc).toContain("isLikelyBot()");
    expect(cartSrc).toContain("if (lines.length === 0 && !guestCartSyncedRef.current) return;");
  });
});
