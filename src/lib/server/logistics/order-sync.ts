import { createClient } from "@supabase/supabase-js";
import type { ParcelDimensions } from "@/lib/logistics/types";
import type { BookedShipmentOutput, ShiprocketOrderSyncOutput } from "@/lib/server/logistics/providers";
import { serverSupabaseSecret } from "@/lib/server/supabase-admin";
import { SUPABASE_URL } from "@/lib/supabase/config";

function untypedServiceClient() {
  const secret = serverSupabaseSecret();
  if (!SUPABASE_URL || !secret) {
    throw new Error("Server Supabase service key (SUPABASE_SECRET_KEY) is required for Order-Only sync.");
  }
  return createClient(SUPABASE_URL, secret, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export interface OrderOnlySyncParams {
  orderId: string;
  orderNumber: string;
  booked: BookedShipmentOutput;
  parcel: ParcelDimensions;
  note?: string | null;
  actorUserId?: string | null;
  existingShipmentId?: string | null;
}

/**
 * Persists an Amazon-style "Order-Only" Shiprocket sync row (`status = 'pending'`, no AWB yet)
 * so the order appears inside Shiprocket's Orders tab without moving Plusmark order status to dispatched.
 */
export async function persistOrderOnlySyncShipment(params: OrderOnlySyncParams): Promise<string> {
  const db = untypedServiceClient();
  const nowIso = new Date().toISOString();

  const { data: existingList, error: exErr } = await db
    .from("shipments")
    .select("id,status,tracking_number")
    .eq("order_id", params.orderId)
    .neq("status", "failed")
    .order("created_at", { ascending: false });
  if (exErr) throw new Error(exErr.message);

  const alreadyAwb = (existingList ?? []).find((s) => Boolean(s.tracking_number));
  if (alreadyAwb) {
    throw new Error("Order already has an assigned AWB shipment.");
  }

  const targetId =
    params.existingShipmentId ||
    (existingList ?? []).find((s) => s.status === "pending" && !s.tracking_number)?.id ||
    null;

  const { data: carrierRow } = await db
    .from("carriers")
    .select("id")
    .eq("id", params.booked.carrierId || params.booked.provider)
    .maybeSingle();
  const carrierId = carrierRow?.id ? String(carrierRow.id) : "shiprocket";

  const rowValues = {
    carrier_id: carrierId,
    carrier_name: params.booked.carrierName,
    service_name: params.booked.serviceName,
    tracking_number: null,
    tracking_url: null,
    status: "pending",
    provider: params.booked.provider,
    provider_order_id: params.booked.providerOrderId,
    provider_shipment_id: params.booked.providerShipmentId,
    weight_grams: Math.round(params.parcel.weightGrams),
    length_cm: params.parcel.lengthCm,
    breadth_cm: params.parcel.breadthCm,
    height_cm: params.parcel.heightCm,
    note: params.note?.trim() || "Pushed to Shiprocket Orders tab (awaiting AWB / label)",
    last_tracked_at: nowIso,
    provider_payload: params.booked.raw
  };

  let shipmentId: string;
  if (targetId) {
    const { data: updated, error: updErr } = await db
      .from("shipments")
      .update(rowValues)
      .eq("id", targetId)
      .eq("order_id", params.orderId)
      .select("id")
      .single();
    if (updErr || !updated) throw new Error(updErr?.message || "Could not update pending Shiprocket order row.");
    shipmentId = String(updated.id);
  } else {
    const { data: inserted, error: insErr } = await db
      .from("shipments")
      .insert({ order_id: params.orderId, ...rowValues })
      .select("id")
      .single();
    if (insErr || !inserted) throw new Error(insErr?.message || "Could not save synced Shiprocket order row.");
    shipmentId = String(inserted.id);
  }

  await db
    .from("order_events")
    .insert({
      order_id: params.orderId,
      status: null,
      title: "Order pushed to Shiprocket Orders tab",
      note: `Shiprocket Order #${params.booked.providerOrderId || params.orderNumber} (Shipment #${params.booked.providerShipmentId || "—"}) · Awaiting courier/AWB`,
      customer_visible: false,
      created_by: params.actorUserId ?? null
    })
    .then(() => undefined);

  return shipmentId;
}

/**
 * Updates a pending Shiprocket order-sync shipment after querying `GET /orders/show/{id}`.
 * When Admin assigns an AWB inside the Shiprocket dashboard, saves AWB/label/courier and advances order status.
 */
export async function applySyncedShiprocketOrder(params: {
  shipmentRow: {
    id: string;
    order_id: string;
    provider_shipment_id?: string | null;
    shipped_at?: string | null;
    status: string;
  };
  synced: ShiprocketOrderSyncOutput;
  actorUserId?: string | null;
}): Promise<{ awbAssigned: boolean }> {
  const db = untypedServiceClient();
  const nowIso = new Date().toISOString();
  const { shipmentRow, synced } = params;

  if (!synced.awb) {
    await db
      .from("shipments")
      .update({
        last_tracked_at: nowIso,
        provider_shipment_id: synced.providerShipmentId ?? shipmentRow.provider_shipment_id ?? null,
        provider_payload: synced.raw
      })
      .eq("id", shipmentRow.id);
    return { awbAssigned: false };
  }

  const nextStatus = synced.status === "pending" ? "dispatched" : synced.status;
  await db
    .from("shipments")
    .update({
      tracking_number: synced.awb,
      tracking_url: synced.trackingUrl,
      carrier_name: synced.courierName || "Shiprocket",
      service_name: "Booked inside Shiprocket",
      label_url: synced.labelUrl,
      provider_shipment_id: synced.providerShipmentId ?? shipmentRow.provider_shipment_id ?? null,
      status: nextStatus,
      shipped_at: shipmentRow.shipped_at || nowIso,
      delivered_at: nextStatus === "delivered" ? nowIso : null,
      last_tracked_at: nowIso,
      provider_payload: synced.raw
    })
    .eq("id", shipmentRow.id);

  const { data: ord } = await db
    .from("orders")
    .select("id,status,dispatched_at")
    .eq("id", shipmentRow.order_id)
    .maybeSingle();

  if (ord) {
    const canAdvanceToDispatched = [
      "placed",
      "confirmed",
      "ready_to_pack",
      "packed",
      "processing",
      "ready_to_dispatch"
    ].includes(String(ord.status));
    if (nextStatus === "delivered" && (canAdvanceToDispatched || ord.status === "dispatched")) {
      await db
        .from("orders")
        .update({
          status: "delivered",
          dispatched_at: ord.dispatched_at || nowIso,
          delivered_at: nowIso,
          auto_dispatch_state: "assigned",
          auto_dispatch_error: null
        })
        .eq("id", ord.id);
    } else if (canAdvanceToDispatched) {
      await db
        .from("orders")
        .update({
          status: "dispatched",
          dispatched_at: ord.dispatched_at || nowIso,
          auto_dispatch_state: "assigned",
          auto_dispatch_error: null
        })
        .eq("id", ord.id);
    }
  }

  await db
    .from("order_events")
    .insert({
      order_id: shipmentRow.order_id,
      status: nextStatus === "delivered" ? "delivered" : "dispatched",
      title: `Dispatched via ${synced.courierName || "Shiprocket"}`,
      note: `AWB: ${synced.awb} · Synced from Shiprocket dashboard`,
      customer_visible: true,
      created_by: params.actorUserId ?? null
    })
    .then(() => undefined);

  return { awbAssigned: true };
}
