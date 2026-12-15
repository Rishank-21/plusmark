import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOGISTICS_SETTINGS,
  type ParcelDimensions
} from "../src/lib/logistics/types";
import {
  createOrderOnlyWithProvider,
  type ProviderConfigRecord
} from "../src/lib/server/logistics/providers";
import { evaluateSupabaseProReadiness } from "../src/lib/system-capacity";

afterEach(() => {
  vi.restoreAllMocks();
});

const SAMPLE_PARCEL: ParcelDimensions = {
  weightGrams: 3500,
  lengthCm: 95,
  breadthCm: 65,
  heightCm: 8
};

describe("Shiprocket Shared Token Caching, 429 Retry & Zero-Balance Order Push", () => {
  it("persists JWT token & pickup location cleanly so subsequent Worker requests make 1 single adhoc push call", async () => {
    const persistedCreds: Record<string, string> = {
      email: "cache-test@plusmark.in",
      password: "secret-password-1"
    };

    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(url);
        if (url.endsWith("/auth/login")) {
          return new Response(JSON.stringify({ token: "jwt_cached_token_123" }), { status: 200 });
        }
        if (url.endsWith("/settings/company/pickup")) {
          return new Response(
            JSON.stringify({
              data: { shipping_address: [{ pickup_location: "Plusmark Warehouse", pin_code: "382405", status: 1 }] }
            }),
            { status: 200 }
          );
        }
        if (url.endsWith("/orders/create/adhoc")) {
          return new Response(JSON.stringify({ order_id: 9001, shipment_id: 7001 }), { status: 200 });
        }
        throw new Error(`Unexpected endpoint called: ${url}`);
      })
    );

    const makeCfg = (): ProviderConfigRecord => ({
      id: "shiprocket",
      adapterType: "shiprocket",
      name: "Shiprocket",
      enabled: true,
      mode: "live",
      priority: 1,
      credentials: { ...persistedCreds },
      webhook_secret: null,
      persistInternalCreds: async (patch) => {
        Object.assign(persistedCreds, patch);
      }
    });

    const input = {
      orderId: "ord-1",
      orderNumber: "PM-2612-101",
      placedAt: "2026-12-15T05:00:00Z",
      paymentMethod: "razorpay" as const,
      totalInr: 2499,
      customerEmail: "buyer@example.com",
      shippingAddress: {
        recipientName: "Ramesh Shah",
        phone: "9876543210",
        line1: "SG Highway",
        city: "Ahmedabad",
        state: "Gujarat",
        pincode: "380015"
      },
      items: [{ name: "White Board 2x3 ft", sku: "WB-23", quantity: 1, unitPriceInr: 2499 }],
      parcel: SAMPLE_PARCEL
    };

    // Call 1: authenticates, discovers pickup warehouse, pushes adhoc order (NO AWB assigned -> zero balance)
    const out1 = await createOrderOnlyWithProvider(makeCfg(), input, DEFAULT_LOGISTICS_SETTINGS);
    expect(out1.providerOrderId).toBe("9001");
    expect(out1.awb).toBe("");
    expect(persistedCreds._cachedToken).toBe("jwt_cached_token_123");
    expect(persistedCreds._cachedPickupLocation).toBe("Plusmark Warehouse");

    // Simulate a fresh Worker isolate holding only persisted DB credentials
    const out2 = await createOrderOnlyWithProvider(
      makeCfg(),
      { ...input, orderId: "ord-2", orderNumber: "PM-2612-102" },
      DEFAULT_LOGISTICS_SETTINGS
    );
    expect(out2.providerOrderId).toBe("9001");

    expect(calls.filter((u) => u.endsWith("/auth/login"))).toHaveLength(1);
    expect(calls.filter((u) => u.endsWith("/settings/company/pickup"))).toHaveLength(1);
    expect(calls.filter((u) => u.endsWith("/orders/create/adhoc"))).toHaveLength(2);
    expect(calls.some((u) => u.includes("assign/awb") || u.includes("generate/pickup"))).toBe(false);
  });

  it("retries 429 rate-limit responses and refreshes expired 401 tokens cleanly", async () => {
    const creds: Record<string, string> = {
      email: "retry-test@plusmark.in",
      password: "secret-password-2",
      pickupLocation: "Primary",
      _cachedToken: "stale_jwt_old",
      _cachedTokenExpiresAt: String(Date.now() + 86_400_000)
    };
    // Ensure hash matches so stale_jwt_old is tried first
    let authCount = 0;
    let adhocCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/auth/login")) {
          authCount += 1;
          return new Response(JSON.stringify({ token: `fresh_jwt_${authCount}` }), { status: 200 });
        }
        if (url.endsWith("/orders/create/adhoc")) {
          adhocCount += 1;
          if (adhocCount === 1) {
            return new Response(JSON.stringify({ message: "Too many requests" }), {
              status: 429,
              headers: { "retry-after": "0.05" }
            });
          }
          if (adhocCount === 2) {
            return new Response(JSON.stringify({ message: "Token expired" }), { status: 401 });
          }
          return new Response(JSON.stringify({ order_id: 9002, shipment_id: 7002 }), { status: 200 });
        }
        throw new Error(`Unexpected endpoint: ${url}`);
      })
    );

    const cfg: ProviderConfigRecord = {
      id: "shiprocket",
      adapterType: "shiprocket",
      name: "Shiprocket",
      enabled: true,
      mode: "live",
      priority: 1,
      credentials: creds,
      webhook_secret: null
    };

    const out = await createOrderOnlyWithProvider(
      cfg,
      {
        orderId: "ord-3",
        orderNumber: "PM-2612-103",
        placedAt: "2026-12-15T05:00:00Z",
        paymentMethod: "razorpay",
        totalInr: 1999,
        customerEmail: "buyer@example.com",
        shippingAddress: {
          recipientName: "Asha Mehta",
          phone: "9898989898",
          line1: "Navrangpura",
          city: "Ahmedabad",
          state: "Gujarat",
          pincode: "380009"
        },
        items: [{ name: "Notice Board", sku: "NB-23", quantity: 1, unitPriceInr: 1999 }],
        parcel: SAMPLE_PARCEL
      },
      DEFAULT_LOGISTICS_SETTINGS
    );

    expect(out.providerOrderId).toBe("9002");
    expect(adhocCount).toBe(3); // 1st -> 429 retry, 2nd -> 401 refresh + retry, 3rd -> 200 OK
    expect(authCount).toBeGreaterThanOrEqual(1);
  });
});

describe("Supabase Pro Readiness Evaluator", () => {
  it("reports stay_free for low initial store traffic", () => {
    const res = evaluateSupabaseProReadiness({
      dbSizeBytes: 32 * 1024 * 1024,
      ordersTotal: 14,
      orders30d: 14,
      orders24h: 2,
      ordersPeakHour7d: 2,
      lastOrderAt: new Date().toISOString(),
      emailOutboxPending: 0,
      rateLimitBlocks24h: 0,
      telemetryMode: "full_rpc"
    });
    expect(res.status).toBe("stay_free");
    expect(res.metrics.dbSizeMb).toBe(32);
  });

  it("reports upgrade_soon at moderate commercial growth and upgrade_now near Free limits", () => {
    const warn = evaluateSupabaseProReadiness({
      dbSizeBytes: 320 * 1024 * 1024,
      ordersTotal: 500,
      orders30d: 180,
      orders24h: 25,
      ordersPeakHour7d: 8,
      lastOrderAt: new Date().toISOString(),
      emailOutboxPending: 1,
      rateLimitBlocks24h: 0,
      telemetryMode: "full_rpc"
    });
    expect(warn.status).toBe("upgrade_soon");

    const crit = evaluateSupabaseProReadiness({
      dbSizeBytes: 430 * 1024 * 1024,
      ordersTotal: 3500,
      orders30d: 1200,
      orders24h: 210,
      ordersPeakHour7d: 48,
      lastOrderAt: new Date().toISOString(),
      emailOutboxPending: 4,
      rateLimitBlocks24h: 55,
      telemetryMode: "full_rpc"
    });
    expect(crit.status).toBe("upgrade_now");
  });
});

describe("Checkout Auth-Aware Rate Limit Migration (Part 31)", () => {
  it("enforces IP limit only for guests and phone/email limits for signed-in users while keeping quote_cart IP-based", () => {
    const sql31 = fs.readFileSync(
      path.resolve("supabase/migrations/20270101000031_traffic_rate_limits_and_pro_metrics.sql"),
      "utf8"
    );
    const sql3 = fs.readFileSync(
      path.resolve("supabase/migrations/20270101000003_pricing_orders.sql"),
      "utf8"
    );

    // Guests only for order:ip (migration 31 -> updated in migration 32 with guest_rate_limited)
    const sql32 = fs.readFileSync(
      path.resolve("supabase/migrations/20270101000032_guest_ip_login_prompt.sql"),
      "utf8"
    );
    expect(sql31).toMatch(/if v_uid is null and p_ip is not null and not public\._rate_ok\('order:ip:' \|\| p_ip, 8, 600\)/);
    expect(sql32).toMatch(/guest_rate_limited/);
    expect(sql32).toMatch(/'login_required', true/);
    // Signed-in users get phone + email rate limits instead of IP
    expect(sql31).toMatch(/if v_uid is not null then[\s\S]*_rate_ok\('order:phone:' \|\| v_phone, 8, 600\)[\s\S]*_rate_ok\('order:email:' \|\| lower\(v_email\), 8, 600\)/);
    // Pro readiness metrics RPC requires admin
    expect(sql31).toMatch(/create or replace function public\.admin_system_health_metrics\(\)[\s\S]*perform public\.require_admin\(\);/);
    // Cart quotes remain IP-based (300/min) for all callers
    expect(sql3).toMatch(/public\._rate_ok\('quote:ip:' \|\| v_ip, 300, 60\)/);
  });
});
