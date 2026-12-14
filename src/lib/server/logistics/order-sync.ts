import type { SupabaseClient } from "@supabase/supabase-js";
import {
  normalizeShiprocketOrderSync,
  shiprocketOrderSyncKey,
  type ParcelDimensions,
  type ProviderMode,
  type ShiprocketOrderSyncRecord
} from "@/lib/logistics/types";
import type { BookedShipmentOutput, ShiprocketOrderSyncOutput } from "@/lib/server/logistics/providers";

export interface OrderOnlySyncParams {
  orderId: string;
  orderNumber: string;
  mode: ProviderMode;
  booked: BookedShipmentOutput;
  parcel: ParcelDimensions;
  note?: string | null;
}

/**
 * Reads an Amazon-style "Order-Only" Shiprocket sync state from `site_content`
 * using the verified Admin Bearer client (zero dependency on SUPABASE_SECRET_KEY).
 */
export async function readOrderOnlySync(
  client: SupabaseClient,
  orderId: string
): Promise<ShiprocketOrderSyncRecord | null> {
  const { data, error } = await client
    .from("site_content")
    .select("value")
    .eq("key", shiprocketOrderSyncKey(orderId))
    .maybeSingle();
  if (error || !data) return null;
  return normalizeShiprocketOrderSync(data.value);
}

/**
 * Stores an Amazon-style "Order-Only" Shiprocket sync state in `site_content`
 * via the Admin Bearer client so any Admin session can push orders into Shiprocket's
 * Orders tab regardless of packing status or server service-key rotation.
 */
export async function persistOrderOnlySyncShipment(
  client: SupabaseClient,
  params: OrderOnlySyncParams
): Promise<ShiprocketOrderSyncRecord> {
  const { data: existingShipments, error: shErr } = await client
    .from("shipments")
    .select("id,tracking_number")
    .eq("order_id", params.orderId)
    .neq("status", "failed")
    .limit(1);
  if (shErr) throw new Error(shErr.message);
  if (existingShipments && existingShipments.length > 0 && existingShipments[0]?.tracking_number) {
    throw new Error("Order already has an assigned AWB shipment.");
  }

  const nowIso = new Date().toISOString();
  const rawObj = params.booked.raw && typeof params.booked.raw === "object"
    ? (params.booked.raw as { sandbox?: boolean })
    : {};

  const record: ShiprocketOrderSyncRecord = {
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    provider: params.booked.provider,
    providerOrderId: params.booked.providerOrderId,
    providerShipmentId: params.booked.providerShipmentId,
    carrierName: params.booked.carrierName,
    serviceName: params.booked.serviceName,
    mode: params.mode,
    sandbox: rawObj.sandbox === true || params.mode === "sandbox",
    parcel: params.parcel,
    syncedAt: nowIso,
    note: params.note?.trim() || "Pushed to Shiprocket Orders tab (awaiting AWB / label)"
  };

  const { error: upsertErr } = await client.from("site_content").upsert(
    {
      key: shiprocketOrderSyncKey(params.orderId),
      value: record,
      updated_at: nowIso
    },
    { onConflict: "key" }
  );
  if (upsertErr) throw new Error(upsertErr.message);

  return record;
}

/**
 * Clears the pending Order-Only sync marker once the shipment is booked with an AWB
 * or cancelled inside Shiprocket.
 */
export async function clearOrderOnlySync(client: SupabaseClient, orderId: string): Promise<void> {
  await client.from("site_content").delete().eq("key", shiprocketOrderSyncKey(orderId));
}

/**
 * When `GET /orders/show/{id}` discovers an AWB assigned inside Shiprocket's UI,
 * advances the order via Admin RPC (`ready_to_dispatch` -> `admin_upsert_3pl_shipment`)
 * cleanly using the Admin Bearer client.
 */
export async function promoteSyncedShiprocketOrder(
  client: SupabaseClient,
  params: {
    syncRec: ShiprocketOrderSyncRecord;
    synced: ShiprocketOrderSyncOutput;
    orderStatus: string;
  }
): Promise<{ awbAssigned: boolean; shipmentId: string | null }> {
  const { syncRec, synced, orderStatus } = params;
  if (!synced.awb) {
    return { awbAssigned: false, shipmentId: null };
  }

  if (!["ready_to_dispatch", "processing", "dispatched"].includes(orderStatus)) {
    const { error: moveErr } = await client.rpc("admin_update_order_status", {
      p_order_id: syncRec.orderId,
      p_status: "ready_to_dispatch",
      p_note: `Synced Shiprocket AWB ${synced.awb}`,
      p_notify: false
    });
    if (moveErr) throw new Error(moveErr.message);
  }

  const { data: shipmentId, error: rpcErr } = await client.rpc("admin_upsert_3pl_shipment", {
    p_order_id: syncRec.orderId,
    p_provider: syncRec.provider,
    p_carrier_id: syncRec.provider,
    p_carrier_name: synced.courierName || "Shiprocket",
    p_service_name: "Booked inside Shiprocket",
    p_tracking_number: synced.awb,
    p_tracking_url: synced.trackingUrl,
    p_provider_order_id: synced.providerOrderId || syncRec.providerOrderId,
    p_provider_shipment_id: synced.providerShipmentId || syncRec.providerShipmentId,
    p_label_url: synced.labelUrl,
    p_manifest_url: null,
    p_pickup_token: null,
    p_shipping_cost_inr: null,
    p_weight_grams: syncRec.parcel.weightGrams,
    p_length_cm: syncRec.parcel.lengthCm,
    p_breadth_cm: syncRec.parcel.breadthCm,
    p_height_cm: syncRec.parcel.heightCm,
    p_eta_from: null,
    p_eta_to: null,
    p_note: `Synced AWB ${synced.awb} from Shiprocket Orders tab`,
    p_provider_payload: synced.raw
  });
  if (rpcErr) throw new Error(rpcErr.message);

  await clearOrderOnlySync(client, syncRec.orderId);
  return { awbAssigned: true, shipmentId: shipmentId ? String(shipmentId) : null };
}
