import { NextResponse } from "next/server";
import {
  estimateParcelForItems,
  type LogisticsSettings,
  type ParcelDimensions,
  type ServiceabilityQuote
} from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import {
  bookWithProvider,
  fetchProviderRates,
  type ProviderConfigRecord
} from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

function selectQuoteForRule(
  quotes: ServiceabilityQuote[],
  settings: LogisticsSettings,
  providers: ProviderConfigRecord[]
): ServiceabilityQuote | null {
  if (quotes.length === 0) return null;
  if (settings.autoCourierRule === "fastest") {
    return [...quotes].sort((a, b) => (a.estimatedDays ?? 99) - (b.estimatedDays ?? 99) || a.rateInr - b.rateInr)[0];
  }
  if (settings.autoCourierRule === "default_provider") {
    const forDef = quotes.filter((q) => q.provider === settings.defaultProvider);
    if (forDef.length > 0) return [...forDef].sort((a, b) => a.rateInr - b.rateInr)[0];
    for (const p of providers) {
      const hit = quotes.filter((q) => q.provider === p.id);
      if (hit.length > 0) return [...hit].sort((a, b) => a.rateInr - b.rateInr)[0];
    }
  }
  return [...quotes].sort((a, b) => (a.rateInr || 999999) - (b.rateInr || 999999))[0];
}

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    orderId?: string;
    forceImmediate?: boolean;
  };

  const client = adminBearerClient(bearerFromRequest(request));
  const state = await loadLogisticsState(client);
  const enabledProviders = state.providers.filter((p) => p.enabled);

  if (enabledProviders.length === 0) {
    return NextResponse.json({ error: "No active 3PL providers enabled in Logistics & 3PL." }, { status: 400 });
  }

  let query = client
    .from("orders")
    .select(
      "id,order_number,placed_at,paid_at,status,payment_method,total_inr,email,shipping_address,fulfilment_mode,auto_dispatch_state,auto_dispatch_eligible_at"
    );

  if (body.orderId) {
    query = query.eq("id", body.orderId);
  } else {
    query = query
      .in("status", ["ready_to_dispatch", "processing"])
      .neq("fulfilment_mode", "manual")
      .in("auto_dispatch_state", ["waiting_window", "ready"])
      .lte("auto_dispatch_eligible_at", new Date().toISOString())
      .limit(10);
  }

  const { data: candidates, error: qErr } = await query;
  if (qErr) return NextResponse.json({ error: qErr.message }, { status: 400 });

  const orders = (candidates ?? []) as {
    id: string;
    order_number: string;
    placed_at: string;
    paid_at: string | null;
    status: string;
    payment_method: string;
    total_inr: number;
    email: string;
    shipping_address: {
      recipient_name?: string;
      recipientName?: string;
      phone?: string;
      line1?: string;
      line2?: string | null;
      city?: string;
      state?: string;
      pincode?: string;
    };
    fulfilment_mode: string;
    auto_dispatch_state: string;
    auto_dispatch_eligible_at: string | null;
  }[];

  if (orders.length === 0) {
    return NextResponse.json({ ok: true, processed: 0, assigned: [], failed: [] });
  }

  const assigned: { orderId: string; orderNumber: string; awb: string; carrier: string }[] = [];
  const failed: { orderId: string; orderNumber: string; error: string }[] = [];

  for (const o of orders) {
    try {
      if (!["ready_to_dispatch", "processing"].includes(o.status)) {
        const msg = `Mark order as "Ready to dispatch" before assigning a 3PL courier (current: ${o.status.replace(/_/g, " ")}).`;
        if (body.orderId) {
          return NextResponse.json({ error: msg }, { status: 400 });
        }
        continue;
      }

      if (!body.forceImmediate && o.fulfilment_mode === "manual") {
        continue;
      }

      if (!body.forceImmediate && o.fulfilment_mode === "inherit" && state.settings.defaultFulfilmentMode === "manual") {
        await client.rpc("admin_set_order_fulfilment", { p_order_id: o.id, p_mode: "manual", p_assign_now: false });
        continue;
      }

      // Skip if already has active shipment
      const { data: existingSh } = await client
        .from("shipments")
        .select("id")
        .eq("order_id", o.id)
        .neq("status", "failed")
        .limit(1);
      if (existingSh && existingSh.length > 0) {
        continue;
      }

      const { data: itemsRaw } = await client
        .from("order_items")
        .select("name,sku,quantity,variant_id,variant_label,unit_price_inr,line_total_inr,hsn_code")
        .eq("order_id", o.id);
      const items = (itemsRaw ?? []) as {
        name: string;
        sku?: string | null;
        quantity: number;
        variant_id?: string | null;
        variant_label?: string | null;
        unit_price_inr?: number;
        line_total_inr?: number;
        hsn_code?: string | null;
      }[];

      const varIds = items.map((i) => i.variant_id).filter(Boolean) as string[];
      const wMap = new Map<string, number>();
      if (varIds.length > 0) {
        const { data: vRows } = await client.from("product_variants").select("id,weight_g").in("id", varIds);
        for (const vr of (vRows ?? []) as { id: string; weight_g: number | null }[]) {
          if (vr.weight_g && vr.weight_g > 0) wMap.set(vr.id, vr.weight_g);
        }
      }

      const parcel: ParcelDimensions = estimateParcelForItems(
        items.map((it) => ({
          quantity: it.quantity,
          variant_label: it.variant_label,
          weight_g: it.variant_id ? wMap.get(it.variant_id) ?? null : null
        })),
        state.settings
      );

      const addr = o.shipping_address ?? {};
      const deliveryPin = String(addr.pincode ?? "").trim();
      if (!/^[1-9][0-9]{5}$/.test(deliveryPin)) {
        throw new Error("Missing valid 6-digit shipping PIN code.");
      }

      const rateInput = {
        pickupPincode: state.settings.pincode,
        deliveryPincode: deliveryPin,
        parcel,
        isCod: o.payment_method === "cod",
        declaredValueInr: Number(o.total_inr ?? 1000)
      };

      const rateResults = await Promise.allSettled(
        enabledProviders.map((prov) => fetchProviderRates(prov, rateInput, state.settings))
      );
      const allQuotes: ServiceabilityQuote[] = [];
      for (const r of rateResults) {
        if (r.status === "fulfilled") allQuotes.push(...r.value);
      }

      const chosen = selectQuoteForRule(allQuotes, state.settings, enabledProviders);
      const provCfg =
        (chosen ? enabledProviders.find((p) => p.id === chosen.provider) : null) ??
        enabledProviders.find((p) => p.id === state.settings.defaultProvider) ??
        enabledProviders[0];

      const booked = await bookWithProvider(
        provCfg,
        {
          orderId: o.id,
          orderNumber: o.order_number,
          placedAt: o.placed_at,
          paymentMethod: o.payment_method === "cod" ? "cod" : "razorpay",
          totalInr: Number(o.total_inr ?? 0),
          customerEmail: o.email,
          shippingAddress: {
            recipientName: addr.recipient_name || addr.recipientName || "Customer",
            phone: addr.phone || state.settings.phone,
            line1: addr.line1 || "",
            line2: addr.line2 || null,
            city: addr.city || "",
            state: addr.state || "",
            pincode: deliveryPin
          },
          items: items.map((it) => ({
            name: it.name,
            sku: it.sku || "BOARD",
            quantity: it.quantity,
            unitPriceInr: Number(it.unit_price_inr ?? 0) || Math.round(Number(it.line_total_inr ?? 0) / Math.max(1, it.quantity)),
            hsnCode: it.hsn_code ?? null
          })),
          parcel,
          courierCode: chosen?.courierCode,
          serviceName: chosen?.serviceName,
          schedulePickup: state.settings.autoSchedulePickup
        },
        state.settings
      );

      await client.rpc("admin_upsert_3pl_shipment", {
        p_order_id: o.id,
        p_provider: booked.provider,
        p_carrier_id: booked.carrierId,
        p_carrier_name: booked.carrierName,
        p_service_name: booked.serviceName,
        p_tracking_number: booked.awb,
        p_tracking_url: booked.trackingUrl,
        p_provider_order_id: booked.providerOrderId,
        p_provider_shipment_id: booked.providerShipmentId,
        p_label_url: booked.labelUrl,
        p_manifest_url: booked.manifestUrl,
        p_pickup_token: booked.pickupToken,
        p_shipping_cost_inr: booked.shippingCostInr,
        p_weight_grams: parcel.weightGrams,
        p_length_cm: parcel.lengthCm,
        p_breadth_cm: parcel.breadthCm,
        p_height_cm: parcel.heightCm,
        p_eta_from: booked.etaFrom,
        p_eta_to: booked.etaTo,
        p_note: body.forceImmediate
          ? `Assigned via 3PL (${provCfg.name})`
          : `Auto-assigned via ${provCfg.name} after cancellation window`,
        p_provider_payload: booked.raw
      });

      assigned.push({ orderId: o.id, orderNumber: o.order_number, awb: booked.awb, carrier: booked.carrierName });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Auto-dispatch failed";
      await client
        .from("orders")
        .update({
          auto_dispatch_state: "failed",
          auto_dispatch_error: message.slice(0, 400),
          needs_attention: `3PL Auto-Assign failed: ${message.slice(0, 180)}`
        })
        .eq("id", o.id);
      failed.push({ orderId: o.id, orderNumber: o.order_number, error: message });
    }
  }

  return NextResponse.json({
    ok: true,
    processed: orders.length,
    assigned,
    failed
  });
}
