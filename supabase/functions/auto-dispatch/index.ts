// Cron / Background worker: Auto-assigns 3PL delivery partners for orders
// whose customer cancellation period has ended (when order is NOT set to Manual).
import { adminClient, callerClient, json, preflight, timingSafeEqual } from "../_shared/common.ts";

interface DueOrderBundle {
  order: {
    id: string;
    order_number: string;
    placed_at: string;
    payment_method: string;
    total_inr: number;
    email: string;
    shipping_address: {
      recipient_name?: string;
      recipientName?: string;
      phone?: string;
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      pincode?: string;
    };
  };
  items: {
    name: string;
    sku?: string;
    quantity: number;
    variant_id?: string | null;
    variant_label?: string;
    unit_price_inr?: number;
    line_total_inr?: number;
    hsn_code?: string;
  }[];
}

interface VariantDimRow {
  id: string;
  weight_g?: number | null;
  length_cm?: number | null;
  breadth_cm?: number | null;
  height_cm?: number | null;
}

function cleanPhone(raw: string | undefined, fb: string): string {
  const d = String(raw ?? fb).replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : "9898000000";
}

function addDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function parseLabelSizeCm(lbl: string): { lCm: number; bCm: number } | null {
  const m = lbl.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(mm|millimeters?|cm|centimeters?|in(?:ch(?:es)?)?|ft|feet|foot|["'])?/i);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return null;
  const u = (m[3] || "").toLowerCase();
  const factor = u.startsWith("mm") ? 0.1 : u.startsWith("cm") ? 1 : (u.startsWith("in") || u === "\"") ? 2.54 : 30.48;
  return { lCm: Math.max(a, b) * factor, bCm: Math.min(a, b) * factor };
}

function estimateParcel(
  items: DueOrderBundle["items"],
  settings: Record<string, unknown>,
  boxByVar: Map<string, VariantDimRow>
): { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number } {
  const defL = Number(settings.defaultLengthCm) || 95;
  const defB = Number(settings.defaultBreadthCm) || 65;
  const defH = Number(settings.defaultHeightCm) || 8;
  const defW = Number(settings.defaultWeightGrams) || 3500;
  const pad = Number(settings.packagePaddingCm) || 5;
  if (!items || items.length === 0) return { weightGrams: defW, lengthCm: defL, breadthCm: defB, heightCm: defH };

  let totalWeightG = 0;
  let largestArea = -1;
  let largestMaxSide = -1;
  let largestL = 0;
  let largestB = 0;
  let totalH = 0;

  for (const it of items) {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const box = it.variant_id ? boxByVar.get(it.variant_id) : undefined;
    const parsed = parseLabelSizeCm(String(it.variant_label ?? ""));
    const estL = parsed ? Math.max(15, Math.round(parsed.lCm + pad)) : defL;
    const estB = parsed ? Math.max(15, Math.round(parsed.bCm + pad)) : defB;
    const estSqFt = parsed ? (parsed.lCm * parsed.bCm) / 929.03 : (60 * 90) / 929.03;
    const estW = Math.max(850, Math.round(estSqFt * 650 + 450));

    const itemL = box?.length_cm && Number(box.length_cm) > 0 ? Number(box.length_cm) : estL;
    const itemB = box?.breadth_cm && Number(box.breadth_cm) > 0 ? Number(box.breadth_cm) : estB;
    const itemH = box?.height_cm && Number(box.height_cm) > 0 ? Number(box.height_cm) : 6;
    const itemW = box?.weight_g && Number(box.weight_g) > 0 ? Number(box.weight_g) : estW;

    const area = itemL * itemB;
    const maxSide = Math.max(itemL, itemB);
    if (area > largestArea || (area === largestArea && maxSide > largestMaxSide)) {
      largestArea = area;
      largestMaxSide = maxSide;
      largestL = itemL;
      largestB = itemB;
    }

    totalH += itemH * qty;
    totalWeightG += itemW * qty;
  }

  return {
    weightGrams: Math.max(500, Math.round(totalWeightG || defW)),
    lengthCm: Math.max(15, Math.round((largestL || defL) * 100) / 100),
    breadthCm: Math.max(15, Math.round((largestB || defB) * 100) / 100),
    heightCm: Math.max(2, Math.round(totalH * 100) / 100)
  };
}

// deno-lint-ignore no-explicit-any
async function dispatchSingleOrder(bundle: DueOrderBundle, prov: any, settings: Record<string, unknown>, boxByVar: Map<string, VariantDimRow>) {
  const o = bundle.order;
  const addr = o.shipping_address ?? {};
  const dropPin = String(addr.pincode ?? "").trim();
  const originPin = String(settings.pincode ?? "382405").trim();
  const parcel = estimateParcel(bundle.items ?? [], settings, boxByVar);
  const weightKg = Math.max(0.5, Math.round((parcel.weightGrams / 1000) * 100) / 100);
  const creds = (prov.credentials ?? {}) as Record<string, string>;
  const adapter = String(prov.adapter_type || prov.id || "custom");
  const schedulePickup = settings.autoSchedulePickup !== false;

  if (!/^[1-9][0-9]{5}$/.test(dropPin)) {
    throw new Error("Order shipping address is missing a valid 6-digit PIN code.");
  }

  // Sandbox mode simulation
  if (prov.mode !== "live") {
    const prefix = adapter === "shiprocket" ? "SR" : adapter === "delhivery" ? "DLV" : adapter === "amazon_shipping" ? "AMZ" : "C3P";
    const suffix = `${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 899)}`;
    const awb = `${prefix}${suffix}`;
    const customTpl = String(creds.trackingUrlTemplate ?? "").trim();
    const tpl =
      adapter === "shiprocket"
        ? `https://shiprocket.co/tracking/${awb}`
        : adapter === "delhivery"
          ? `https://www.delhivery.com/track/package/${awb}`
          : adapter === "amazon_shipping"
            ? `https://track.amazon.in/tracking/${awb}`
            : customTpl
              ? customTpl.replace(/\{tracking\}/g, encodeURIComponent(awb))
              : `https://track.example.com/${awb}`;
    const factor = originPin.slice(0, 2) === dropPin.slice(0, 2) ? 1 : 1.35;
    const rate = Math.round((78 + weightKg * 46) * factor + (o.payment_method === "cod" ? 45 : 0));

    return {
      provider: prov.id,
      carrierId: prov.id,
      carrierName: `${creds.displayName || prov.name} (Sandbox)`,
      serviceName: "Auto Assigned",
      awb,
      trackingUrl: tpl,
      providerOrderId: `${prefix}-${o.order_number}`,
      providerShipmentId: `${prefix}-SHP-${suffix}`,
      labelUrl: null,
      pickupToken: schedulePickup ? `PKP-${suffix.slice(-5)}` : null,
      shippingCostInr: rate,
      parcel,
      etaFrom: addDays(2),
      etaTo: addDays(5),
      raw: { sandbox: true, autoDispatchedAt: new Date().toISOString() }
    };
  }

  if (adapter === "shiprocket") {
    const email = (creds.email || Deno.env.get("SHIPROCKET_EMAIL") || "").trim();
    const password = (creds.password || Deno.env.get("SHIPROCKET_PASSWORD") || "").trim();
    if (!email || !password) throw new Error("Shiprocket Live credentials missing.");

    const authRes = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const authJson = await authRes.json().catch(() => ({}));
    if (!authRes.ok || !authJson.token) throw new Error(`Shiprocket auth failed: ${authRes.status}`);

    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${authJson.token}` };
    const createRes = await fetch("https://apiv2.shiprocket.in/v1/external/orders/create/adhoc", {
      method: "POST",
      headers,
      body: JSON.stringify({
        order_id: o.order_number,
        order_date: new Date(o.placed_at).toISOString().slice(0, 16).replace("T", " "),
        pickup_location: creds.pickupLocation || settings.pickupName || "Primary",
        billing_customer_name: (addr.recipient_name || addr.recipientName || "Customer").split(" ")[0],
        billing_last_name: (addr.recipient_name || addr.recipientName || "").split(" ").slice(1).join(" ") || ".",
        billing_address: addr.line1 || "",
        billing_address_2: addr.line2 || "",
        billing_city: addr.city || "",
        billing_pincode: dropPin,
        billing_state: addr.state || "",
        billing_country: "India",
        billing_email: o.email,
        billing_phone: cleanPhone(addr.phone, String(settings.phone ?? "")),
        shipping_is_billing: true,
        order_items: (bundle.items ?? []).map((it) => ({
          name: it.name.slice(0, 180),
          sku: it.sku || "BOARD",
          units: it.quantity,
          selling_price: String(Math.max(1, Math.round(it.unit_price_inr ?? 500))),
          hsn: Number(String(it.hsn_code ?? "96100000").replace(/\D/g, "")) || 96100000
        })),
        payment_method: o.payment_method === "cod" ? "COD" : "Prepaid",
        sub_total: Math.max(1, Math.round(o.total_inr)),
        length: parcel.lengthCm,
        breadth: parcel.breadthCm,
        height: parcel.heightCm,
        weight: weightKg
      })
    });
    const created = await createRes.json().catch(() => ({}));
    if (!createRes.ok || !created.shipment_id) {
      throw new Error(`Shiprocket create failed: ${created.message || createRes.status}`);
    }

    const awbRes = await fetch("https://apiv2.shiprocket.in/v1/external/courier/assign/awb", {
      method: "POST",
      headers,
      body: JSON.stringify({ shipment_id: created.shipment_id })
    });
    const awbJson = await awbRes.json().catch(() => ({}));
    const awb = awbJson?.response?.data?.awb_code;
    if (!awbRes.ok || !awb) {
      throw new Error(`Shiprocket AWB assign failed: ${awbJson.message || awbRes.status}`);
    }

    if (schedulePickup) {
      await fetch("https://apiv2.shiprocket.in/v1/external/courier/generate/pickup", {
        method: "POST",
        headers,
        body: JSON.stringify({ shipment_id: [created.shipment_id] })
      }).catch(() => null);
    }

    const [lblRes, invRes] = await Promise.all([
      fetch("https://apiv2.shiprocket.in/v1/external/courier/generate/label", {
        method: "POST",
        headers,
        body: JSON.stringify({ shipment_id: [created.shipment_id] })
      }).catch(() => null),
      created.order_id
        ? fetch("https://apiv2.shiprocket.in/v1/external/orders/print/invoice", {
            method: "POST",
            headers,
            body: JSON.stringify({ ids: [Number(created.order_id) || created.order_id] })
          }).catch(() => null)
        : Promise.resolve(null)
    ]);
    const lblJson = lblRes?.ok ? await lblRes.json().catch(() => ({})) : {};
    const invJson = invRes?.ok ? await invRes.json().catch(() => ({})) : {};
    const labelUrl = typeof lblJson?.label_url === "string" ? lblJson.label_url : null;
    const invoiceUrl = typeof invJson?.invoice_url === "string" ? invJson.invoice_url : null;

    return {
      provider: prov.id,
      carrierId: prov.id,
      carrierName: `${prov.name} · ${awbJson.response.data.courier_name || "Auto"}`,
      serviceName: "Auto Assigned",
      awb,
      trackingUrl: `https://shiprocket.co/tracking/${awb}`,
      providerOrderId: String(created.order_id ?? o.order_number),
      providerShipmentId: String(created.shipment_id),
      labelUrl,
      pickupToken: schedulePickup ? "SCHEDULED" : null,
      shippingCostInr: awbJson.response.data.freight_charges ?? null,
      parcel,
      etaFrom: null,
      etaTo: null,
      raw: { created, awb: awbJson, label_url: labelUrl, invoice_url: invoiceUrl }
    };
  }

  if (adapter === "delhivery") {
    const token = (creds.apiToken || Deno.env.get("DELHIVERY_API_TOKEN") || "").trim();
    if (!token) throw new Error("Delhivery Live token missing.");
    const host = String(creds.useStaging ?? "").toLowerCase() === "true" ? "https://staging-express.delhivery.com" : "https://track.delhivery.com";
    const cmuData = {
      shipments: [
        {
          name: addr.recipient_name || addr.recipientName || "Customer",
          add: `${addr.line1 || ""}${addr.line2 ? `, ${addr.line2}` : ""}`,
          pin: dropPin,
          city: addr.city || "",
          state: addr.state || "",
          country: "India",
          phone: cleanPhone(addr.phone, String(settings.phone ?? "")),
          order: o.order_number,
          payment_mode: o.payment_method === "cod" ? "COD" : "Prepaid",
          return_pin: originPin,
          products_desc: (bundle.items ?? []).map((i) => `${i.name} x${i.quantity}`).join(", ").slice(0, 200),
          cod_amount: o.payment_method === "cod" ? String(Math.round(o.total_inr)) : "0",
          total_amount: String(Math.round(o.total_inr)),
          weight: String(parcel.weightGrams),
          shipping_mode: "Surface"
        }
      ],
      pickup_location: { name: creds.pickupLocation || String(settings.pickupName ?? "Primary") }
    };
    const res = await fetch(`${host}/api/cmu/create.json`, {
      method: "POST",
      headers: { Authorization: `Token ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ format: "json", data: JSON.stringify(cmuData) }).toString()
    });
    const j = await res.json().catch(() => ({}));
    const awb = j?.packages?.[0]?.waybill;
    if (!res.ok || !j.success || !awb) throw new Error(`Delhivery manifest failed: ${j.rmk || res.status}`);
    return {
      provider: prov.id,
      carrierId: prov.id,
      carrierName: prov.name || "Delhivery Surface",
      serviceName: "Surface",
      awb,
      trackingUrl: `https://www.delhivery.com/track/package/${awb}`,
      providerOrderId: o.order_number,
      providerShipmentId: awb,
      labelUrl: null,
      pickupToken: null,
      shippingCostInr: null,
      parcel,
      etaFrom: null,
      etaTo: null,
      raw: j
    };
  }

  if (adapter === "custom") {
    const bookUrl = String(creds.bookUrl ?? "").trim();
    if (!bookUrl) throw new Error(`${prov.name || prov.id} live Book Shipment URL is missing.`);
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    if (String(creds.extraHeadersJson ?? "").trim()) {
      try {
        const parsed = JSON.parse(String(creds.extraHeadersJson).trim()) as Record<string, unknown>;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string" && k.trim()) headers[k.trim()] = v;
          }
        }
      } catch {
        /* ignore malformed extraHeadersJson */
      }
    }
    if (String(creds.authHeader ?? "").trim()) headers.Authorization = String(creds.authHeader).trim();

    const res = await fetch(bookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        order: {
          orderId: o.id,
          orderNumber: o.order_number,
          paymentMethod: o.payment_method,
          declaredValueInr: o.total_inr,
          deliveryAddress: addr,
          items: bundle.items ?? [],
          parcel
        },
        pickup: settings
      })
    });
    const j = await res.json().catch(() => ({}));
    const awb = j?.awb || j?.tracking_number || j?.waybill;
    if (!res.ok || !awb) throw new Error(`${prov.name || prov.id} live book failed (${res.status}).`);
    const customTpl = String(creds.trackingUrlTemplate ?? "").trim();
    return {
      provider: prov.id,
      carrierId: prov.id,
      carrierName: String(j.carrier_name || creds.displayName || prov.name),
      serviceName: "Auto Assigned",
      awb: String(awb),
      trackingUrl: String(
        j.tracking_url ||
          (customTpl ? customTpl.replace(/\{tracking\}/g, encodeURIComponent(String(awb))) : `https://track.example.com/${awb}`)
      ),
      providerOrderId: o.order_number,
      providerShipmentId: String(j.shipment_id || awb),
      labelUrl: j.label_url ? String(j.label_url) : null,
      pickupToken: null,
      shippingCostInr: typeof j.rate === "number" ? j.rate : null,
      parcel,
      etaFrom: null,
      etaTo: null,
      raw: j
    };
  }

  throw new Error(`Provider ${prov.name || prov.id} live background auto-booking requires manual booking or Admin trigger.`);
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("NOTIFICATION_JOB_SECRET") ?? "";
  const provided = req.headers.get("x-job-secret") ?? "";
  let authorised = secret.length >= 16 && provided.length > 0 && timingSafeEqual(secret, provided);
  if (!authorised) {
    const { data } = await callerClient(req).rpc("is_admin");
    authorised = data === true;
  }
  if (!authorised) return json(req, { error: "forbidden" }, 403);

  const db = adminClient();
  const [{ data: dueRaw, error: dueErr }, { data: provsRaw }, { data: cfgRaw }] = await Promise.all([
    db.rpc("claim_due_auto_dispatch_orders", { p_limit: 10 }),
    db.from("logistics_providers").select("*").eq("enabled", true).order("priority"),
    db.from("site_content").select("value").eq("key", "logistics_settings").maybeSingle()
  ]);

  if (dueErr) return json(req, { ok: false, error: dueErr.message }, 500);
  const dueOrders = (Array.isArray(dueRaw) ? dueRaw : []) as DueOrderBundle[];
  if (dueOrders.length === 0) return json(req, { ok: true, processed: 0, assigned: 0, failed: 0 });

  const settings = (cfgRaw?.value && typeof cfgRaw.value === "object" ? cfgRaw.value : {}) as Record<string, unknown>;
  const providers = (provsRaw ?? []) as { id: string; adapter_type?: string | null; name: string; priority: number }[];
  if (providers.length === 0) return json(req, { ok: true, processed: 0, message: "no_enabled_providers" });

  const preferredId = String(settings.defaultProvider ?? "shiprocket");
  const primaryProv = providers.find((p) => p.id === preferredId) ?? providers[0];

  const allVarIds = Array.from(
    new Set(
      dueOrders.flatMap((b) => (b.items ?? []).map((it) => it.variant_id).filter(Boolean) as string[])
    )
  );
  const boxByVar = new Map<string, VariantDimRow>();
  if (allVarIds.length > 0) {
    const dimRes = await db
      .from("product_variants")
      .select("id,weight_g,length_cm,breadth_cm,height_cm")
      .in("id", allVarIds);
    if (!dimRes.error) {
      for (const r of (dimRes.data ?? []) as VariantDimRow[]) {
        boxByVar.set(r.id, r);
      }
    } else {
      const wtRes = await db.from("product_variants").select("id,weight_g").in("id", allVarIds);
      for (const r of (wtRes.data ?? []) as VariantDimRow[]) {
        boxByVar.set(r.id, r);
      }
    }
  }

  let assigned = 0;
  let failed = 0;

  for (const bundle of dueOrders) {
    try {
      const booked = await dispatchSingleOrder(bundle, primaryProv, settings, boxByVar);
      await db.rpc("complete_auto_dispatch_order", {
        p_order_id: bundle.order.id,
        p_ok: true,
        p_provider: booked.provider,
        p_carrier_id: booked.carrierId,
        p_carrier_name: booked.carrierName,
        p_service_name: booked.serviceName,
        p_tracking_number: booked.awb,
        p_tracking_url: booked.trackingUrl,
        p_provider_order_id: booked.providerOrderId,
        p_provider_shipment_id: booked.providerShipmentId,
        p_label_url: booked.labelUrl,
        p_pickup_token: booked.pickupToken,
        p_shipping_cost_inr: booked.shippingCostInr,
        p_weight_grams: booked.parcel.weightGrams,
        p_length_cm: booked.parcel.lengthCm,
        p_breadth_cm: booked.parcel.breadthCm,
        p_height_cm: booked.parcel.heightCm,
        p_eta_from: booked.etaFrom,
        p_eta_to: booked.etaTo,
        p_raw: booked.raw
      });
      assigned++;
    } catch (err) {
      await db.rpc("complete_auto_dispatch_order", {
        p_order_id: bundle.order.id,
        p_ok: false,
        p_error: (err as Error).message
      });
      failed++;
    }
  }

  return json(req, { ok: true, processed: dueOrders.length, assigned, failed });
});
