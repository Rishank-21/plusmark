/**
 * Live Shiprocket Sandbox / API Verification Runner.
 *
 * Usage (read-only Auth, Pickup Warehouses, Pincode & Live Courier Rates):
 *   $env:SHIPROCKET_EMAIL="..."; $env:SHIPROCKET_PASSWORD="..."; node scripts/test-shiprocket-e2e.mjs
 *
 * Optional flags:
 *   --create-order   Creates a synthetic Adhoc order in Shiprocket and cancels it cleanly afterward
 *   --pickup=382405  Origin PIN code (default 382405)
 *   --drop=400001    Destination PIN code (default 400001)
 *   --weight=4.0     Parcel weight in kg (default 4.0)
 */
const email = (process.env.SHIPROCKET_EMAIL || "").trim();
const password = (process.env.SHIPROCKET_PASSWORD || "").trim();
const base = (process.env.SHIPROCKET_BASE_URL || "https://apiv2.shiprocket.in/v1/external").replace(/\/+$/, "");

if (!email || !password) {
  console.error("Missing SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD environment variables.");
  process.exit(1);
}

const args = new Map(
  process.argv.slice(2).map((a) => {
    const clean = a.replace(/^--/, "");
    const eq = clean.indexOf("=");
    return eq >= 0 ? [clean.slice(0, eq), clean.slice(eq + 1)] : [clean, "true"];
  })
);

const pickupPin = args.get("pickup") || "382405";
const dropPin = args.get("drop") || "400001";
const weightKg = args.get("weight") || "4.0";
const doCreateOrder = args.get("create-order") === "true";

async function reqJson(path, init = {}, token = null) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init.headers || {})
  };
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${path} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return json;
}

console.log(`1. Authenticating with Shiprocket (${base})...`);
const auth = await reqJson("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
if (!auth.token) throw new Error("No token returned from Shiprocket.");
const token = auth.token;
console.log("   OK — Token acquired.");

console.log("2. Fetching Pickup Warehouses...");
const pickup = await reqJson("/settings/company/pickup", {}, token);
const addresses = pickup?.data?.shipping_address ?? [];
console.log(`   Found ${addresses.length} pickup locations:`, addresses.map((a) => `${a.pickup_location} (${a.pin_code})`));
const chosenPickup = addresses[0]?.pickup_location || "Primary";

console.log(`3. Checking Pincode Details for ${dropPin}...`);
const pc = await reqJson(`/open/postcode/details?postcode=${encodeURIComponent(dropPin)}`, {}, token).catch((e) => ({ error: e.message }));
console.log("   Pincode details:", pc.postcode_details || pc);

console.log(`4. Fetching Live Rates (${pickupPin} -> ${dropPin}, ${weightKg}kg, Prepaid, 96x66x8cm)...`);
const svc = await reqJson(
  `/courier/serviceability/?pickup_postcode=${encodeURIComponent(pickupPin)}&delivery_postcode=${encodeURIComponent(dropPin)}&weight=${encodeURIComponent(weightKg)}&cod=0&declared_value=2500&length=96&breadth=66&height=8`,
  {},
  token
);
const couriers = svc?.data?.available_courier_companies ?? [];
console.log(`   Available couriers: ${couriers.length} (recommended_id=${svc?.data?.recommended_courier_company_id ?? "none"})`);
for (const c of couriers.slice(0, 6)) {
  console.log(`   - [${c.courier_company_id}] ${c.courier_name} | Rs ${c.rate} | ETD: ${c.etd} (${c.estimated_delivery_days}d) | Rating: ${c.rating}`);
}

if (doCreateOrder) {
  const testOrderId = `PM-TEST-${Date.now().toString().slice(-6)}`;
  console.log(`5. Creating sandbox test Adhoc order ${testOrderId} (pickup=${chosenPickup})...`);
  const created = await reqJson(
    "/orders/create/adhoc",
    {
      method: "POST",
      body: JSON.stringify({
        order_id: testOrderId,
        order_date: new Date().toISOString().slice(0, 16).replace("T", " "),
        pickup_location: chosenPickup,
        billing_customer_name: "Test",
        billing_last_name: "Buyer",
        billing_address: "12 Test Industrial Road",
        billing_city: pc?.postcode_details?.city || "Mumbai",
        billing_pincode: dropPin,
        billing_state: pc?.postcode_details?.state || "Maharashtra",
        billing_country: "India",
        billing_email: "test@example.com",
        billing_phone: "9898000000",
        shipping_is_billing: true,
        order_items: [{ name: "Plusmark 2x3 ft Whiteboard", sku: "TEST-WB-23", units: 1, selling_price: "2500", hsn: 96100000 }],
        payment_method: "Prepaid",
        sub_total: 2500,
        length: 96,
        breadth: 66,
        height: 8,
        weight: Number(weightKg) || 4.0
      })
    },
    token
  );
  console.log("   Created Order ID:", created.order_id, "Shipment ID:", created.shipment_id);

  if (created.order_id) {
    console.log("6. Cancelling test order cleanly so zero balance is deducted...");
    await reqJson("/orders/cancel", { method: "POST", body: JSON.stringify({ ids: [created.order_id] }) }, token);
    console.log("   Test order cancelled cleanly.");
  }
} else {
  console.log("\nRead-only E2E check complete! Pass --create-order to test order creation + cancellation.");
}
