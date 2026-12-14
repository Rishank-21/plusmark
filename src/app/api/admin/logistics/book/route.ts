import { NextResponse } from "next/server";
import {
  estimateParcelForItems,
  type LogisticsProviderId,
  type ParcelDimensions
} from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { persistOrderOnlySyncShipment } from "@/lib/server/logistics/order-sync";
import { bookWithProvider, createOrderOnlyWithProvider } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, fetchVariantDimensionsMap, loadLogisticsState } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    orderId?: string;
    provider?: LogisticsProviderId;
    courierCode?: string;
    serviceName?: string;
    parcel?: Partial<ParcelDimensions>;
    schedulePickup?: boolean;
    notes?: string;
    shipmentId?: string;
    orderOnly?: boolean;
  };

  if (!body.orderId || !body.provider) {
    return NextResponse.json({ error: "orderId and provider are required." }, { status: 400 });
  }

  const client = adminBearerClient(bearerFromRequest(request));
  const state = await loadLogisticsState(client);
  const provCfg = state.providers.find((p) => p.id === body.provider);
  if (!provCfg || !provCfg.enabled) {
    return NextResponse.json({ error: "Selected 3PL provider is not enabled." }, { status: 400 });
  }

  const { data: orderData, error: ordErr } = await client.rpc("admin_get_order", {
    p_order_id: body.orderId
  });
  if (ordErr || !orderData) {
    return NextResponse.json({ error: ordErr?.message || "Order not found." }, { status: 404 });
  }

  const d = orderData as {
    order: {
      id: string;
      order_number: string;
      placed_at: string;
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
    };
    items: {
      name: string;
      sku?: string | null;
      quantity: number;
      variant_id?: string | null;
      variant_label?: string | null;
      unit_price_inr?: number;
      line_total_inr?: number;
      hsn_code?: string | null;
    }[];
    shipments?: {
      id: string;
      status: string;
      provider?: string | null;
      provider_order_id?: string | null;
      provider_shipment_id?: string | null;
      tracking_number?: string | null;
    }[];
  };

  if (body.orderOnly) {
    if (
      [
        "cancelled",
        "delivered",
        "return_requested",
        "returned",
        "refund_processing",
        "refunded",
        "payment_pending",
        "payment_failed"
      ].includes(d.order.status)
    ) {
      return NextResponse.json(
        { error: `Cannot sync an order in "${d.order.status.replace(/_/g, " ")}" status to Shiprocket.` },
        { status: 400 }
      );
    }
  } else if (!["ready_to_dispatch", "processing", "dispatched"].includes(d.order.status)) {
    return NextResponse.json(
      { error: `Mark order as "Ready to dispatch" first before assigning a delivery partner (current: "${d.order.status.replace(/_/g, " ")}").` },
      { status: 400 }
    );
  }

  const variantIds = (d.items ?? []).map((i) => i.variant_id).filter(Boolean) as string[];
  const boxByVar = await fetchVariantDimensionsMap(client, variantIds);

  const estimated = estimateParcelForItems(
    (d.items ?? []).map((it) => {
      const box = it.variant_id ? boxByVar.get(it.variant_id) : undefined;
      return {
        quantity: it.quantity,
        variant_label: it.variant_label,
        weight_g: box?.weight_g ?? null,
        length_cm: box?.length_cm ?? null,
        breadth_cm: box?.breadth_cm ?? null,
        height_cm: box?.height_cm ?? null
      };
    }),
    state.settings
  );

  const parcel: ParcelDimensions = {
    weightGrams: Math.max(200, Number(body.parcel?.weightGrams) || estimated.weightGrams),
    lengthCm: Math.max(10, Number(body.parcel?.lengthCm) || estimated.lengthCm),
    breadthCm: Math.max(10, Number(body.parcel?.breadthCm) || estimated.breadthCm),
    heightCm: Math.max(2, Number(body.parcel?.heightCm) || estimated.heightCm)
  };

  const addr = d.order.shipping_address ?? {};
  if (!/^[1-9][0-9]{5}$/.test(String(addr.pincode ?? ""))) {
    return NextResponse.json({ error: "Order shipping address is missing a valid 6-digit PIN code." }, { status: 400 });
  }

  try {
    const baseInput = {
      orderId: d.order.id,
      orderNumber: d.order.order_number,
      placedAt: d.order.placed_at,
      paymentMethod: (d.order.payment_method === "cod" ? "cod" : "razorpay") as "cod" | "razorpay",
      totalInr: Number(d.order.total_inr ?? 0),
      customerEmail: d.order.email,
      shippingAddress: {
        recipientName: addr.recipient_name || addr.recipientName || "Customer",
        phone: addr.phone || state.settings.phone,
        line1: addr.line1 || "",
        line2: addr.line2 || null,
        city: addr.city || "",
        state: addr.state || "",
        pincode: String(addr.pincode)
      },
      items: (d.items ?? []).map((it) => ({
        name: it.name,
        sku: it.sku || "BOARD",
        quantity: it.quantity,
        unitPriceInr: Number(it.unit_price_inr ?? 0) || Math.round(Number(it.line_total_inr ?? 0) / Math.max(1, it.quantity)),
        hsnCode: it.hsn_code ?? null
      })),
      parcel,
      courierCode: body.courierCode,
      serviceName: body.serviceName,
      schedulePickup: body.schedulePickup !== false,
      notes: body.notes
    };

    if (body.orderOnly) {
      const booked = await createOrderOnlyWithProvider(provCfg, baseInput, state.settings);
      const shipmentId = await persistOrderOnlySyncShipment({
        orderId: d.order.id,
        orderNumber: d.order.order_number,
        booked,
        parcel,
        note: body.notes,
        actorUserId: auth.userId,
        existingShipmentId: body.shipmentId || null
      });
      return NextResponse.json({
        ok: true,
        orderOnly: true,
        shipmentId,
        mode: provCfg.mode,
        booked
      });
    }

    const pendingOrderSync = (d.shipments ?? []).find(
      (sh) =>
        (body.shipmentId ? sh.id === body.shipmentId : true) &&
        sh.status === "pending" &&
        !sh.tracking_number &&
        sh.provider === body.provider &&
        sh.provider_shipment_id
    );

    const booked = await bookWithProvider(
      provCfg,
      {
        ...baseInput,
        existingProviderOrderId: pendingOrderSync?.provider_order_id ?? null,
        existingProviderShipmentId: pendingOrderSync?.provider_shipment_id ?? null
      },
      state.settings
    );

    const { data: shipmentId, error: rpcErr } = await client.rpc("admin_upsert_3pl_shipment", {
      p_order_id: d.order.id,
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
      p_note: body.notes?.trim() || (provCfg.mode === "sandbox" ? "Booked via 3PL Sandbox" : `Booked via ${provCfg.name}`),
      p_provider_payload: booked.raw,
      p_shipment_id: pendingOrderSync?.id || body.shipmentId || null
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      orderOnly: false,
      shipmentId,
      mode: provCfg.mode,
      booked
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to book shipment with 3PL provider." },
      { status: 400 }
    );
  }
}
