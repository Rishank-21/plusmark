/**
 * Safe Live Traffic & Zero-Balance Shiprocket Push Capacity Checker.
 *
 * Benchmarks read-only storefront, catalog, cart-pricing, and pincode routes.
 * Optionally pass --shiprocket-push-check with SHIPROCKET_EMAIL & SHIPROCKET_PASSWORD
 * to test unconfirmed `/orders/create/adhoc` pushes + immediate `/orders/cancel` (Rs 0 balance used).
 *
 * Usage:
 *   node scripts/test-traffic-capacity.mjs
 *   $env:SHIPROCKET_EMAIL="..."; $env:SHIPROCKET_PASSWORD="..."; node scripts/test-traffic-capacity.mjs --shiprocket-push-check --pushes=5
 */
import fs from "node:fs";

const envFile = fs.existsSync(".env.local") ? fs.readFileSync(".env.local", "utf8") : "";
const env = Object.fromEntries(
  envFile
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const args = new Map(
  process.argv.slice(2).map((a) => {
    const clean = a.replace(/^--/, "");
    const eq = clean.indexOf("=");
    return eq >= 0 ? [clean.slice(0, eq), clean.slice(eq + 1)] : [clean, "true"];
  })
);

const storeBase = env.NEXT_PUBLIC_SITE_URL || "https://plusmark-storefront.palhariom698.workers.dev";
const adminBase = env.NEXT_PUBLIC_ADMIN_APP_URL || "https://plusmark-admin.palhariom698.workers.dev";
const sbUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const sbKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const pick = (q) => s[Math.min(s.length - 1, Math.floor((s.length - 1) * q))] ?? 0;
  return { count: s.length, minMs: s[0] ?? 0, p50Ms: pick(0.5), p95Ms: pick(0.95), maxMs: s[s.length - 1] ?? 0 };
}

async function bench(label, total, concurrency, fn) {
  const lat = [];
  const codes = {};
  let idx = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (idx < total) {
        const i = idx++;
        const s = Date.now();
        try {
          const st = await fn(i);
          codes[st] = (codes[st] || 0) + 1;
        } catch (err) {
          const k = `ERR:${err instanceof Error ? err.message : "unknown"}`;
          codes[k] = (codes[k] || 0) + 1;
        } finally {
          lat.push(Date.now() - s);
        }
      }
    })
  );
  const wallMs = Date.now() - t0;
  const rps = Number((total / Math.max(0.001, wallMs / 1000)).toFixed(1));
  console.log(label, { total, concurrency, wallMs, rps, codes, ...stats(lat) });
}

await bench("Storefront Static Pages", 120, 40, async (i) => {
  const paths = ["/", "/shop/", "/shop/white-boards/", "/product/eco-premium-white-board/"];
  const r = await fetch(`${storeBase}${paths[i % paths.length]}`);
  await r.arrayBuffer();
  return r.status;
});

await bench("Admin Worker Health & Guard", 40, 20, async (i) => {
  const r = await fetch(`${adminBase}${i % 2 === 0 ? "/admin/login" : "/api/admin/logistics/config"}`);
  await r.arrayBuffer();
  return r.status;
});

if (sbUrl && sbKey) {
  let variantId = null;
  await bench("Supabase Catalog Listing", 40, 20, async () => {
    const r = await fetch(`${sbUrl}/rest/v1/product_listing?select=id,slug,min_price_inr&limit=24`, {
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }
    });
    const j = await r.json().catch(() => []);
    if (Array.isArray(j) && j[0]?.id && !variantId) {
      const vr = await fetch(`${sbUrl}/rest/v1/product_variants?product_id=eq.${j[0].id}&select=id&limit=1`, {
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }
      });
      const vj = await vr.json().catch(() => []);
      if (Array.isArray(vj) && vj[0]?.id) variantId = vj[0].id;
    }
    return r.status;
  });

  if (variantId) {
    await bench("Supabase Cart Quote RPC (IP Rate-Limited)", 25, 10, async () => {
      const r = await fetch(`${sbUrl}/rest/v1/rpc/quote_cart`, {
        method: "POST",
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          p_items: [{ variant_id: variantId, quantity: 1 }],
          p_state: "Gujarat",
          p_payment_method: "razorpay"
        })
      });
      await r.arrayBuffer();
      return r.status;
    });
  }

  await bench("Supabase Edge Pincode Lookup (Read-Only)", 10, 5, async (i) => {
    const r = await fetch(`${sbUrl}/functions/v1/pincode-lookup`, {
      method: "POST",
      headers: { apikey: sbKey, "Content-Type": "application/json" },
      body: JSON.stringify({ pincode: i % 2 === 0 ? "382405" : "400001" })
    });
    await r.arrayBuffer();
    return r.status;
  });
}

if (args.get("shiprocket-push-check") === "true") {
  const srEmail = (process.env.SHIPROCKET_EMAIL || "").trim();
  const srPass = (process.env.SHIPROCKET_PASSWORD || "").trim();
  const pushes = Math.min(20, Math.max(1, Number(args.get("pushes")) || 3));
  if (!srEmail || !srPass) {
    console.error("Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD to run --shiprocket-push-check.");
    process.exit(1);
  }
  const srBase = "https://apiv2.shiprocket.in/v1/external";
  const authRes = await fetch(`${srBase}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: srEmail, password: srPass })
  });
  const authJson = await authRes.json();
  if (!authJson.token) throw new Error("Shiprocket auth failed.");
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${authJson.token}` };
  const pkpRes = await fetch(`${srBase}/settings/company/pickup`, { headers });
  const pkpJson = await pkpRes.json();
  const pickupLoc = pkpJson?.data?.shipping_address?.[0]?.pickup_location || "Primary";

  const createdIds = [];
  await bench("Shiprocket Push-Order-Only Burst (No AWB, Rs 0)", pushes, Math.min(3, pushes), async (i) => {
    const r = await fetch(`${srBase}/orders/create/adhoc`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        order_id: `PM-LOAD-${Date.now().toString().slice(-6)}-${i}`,
        order_date: new Date().toISOString().slice(0, 16).replace("T", " "),
        pickup_location: pickupLoc,
        billing_customer_name: "LoadTest",
        billing_last_name: "Buyer",
        billing_address: "Test Warehouse Road",
        billing_city: "Ahmedabad",
        billing_pincode: "382405",
        billing_state: "Gujarat",
        billing_country: "India",
        billing_email: "loadtest@example.com",
        billing_phone: "9898000000",
        shipping_is_billing: true,
        order_items: [{ name: "Plusmark Load Check Board", sku: "TEST-BOARD", units: 1, selling_price: "2500", hsn: 96100000 }],
        payment_method: "Prepaid",
        sub_total: 2500,
        length: 96,
        breadth: 66,
        height: 8,
        weight: 3.5
      })
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.order_id) createdIds.push(j.order_id);
    return r.status;
  });

  if (createdIds.length > 0) {
    await fetch(`${srBase}/orders/cancel`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ids: createdIds })
    });
    console.log(`Cleaned up ${createdIds.length} test orders in Shiprocket (Rs 0 spent).`);
  }
}
