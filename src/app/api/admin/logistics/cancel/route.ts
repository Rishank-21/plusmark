import { NextResponse } from "next/server";
import type { LogisticsProviderId } from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { clearOrderOnlySync, readOrderOnlySync } from "@/lib/server/logistics/order-sync";
import { cancelWithProvider } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as {
    shipmentId?: string;
    orderId?: string;
    mode?: "cancel" | "rto";
    reason?: string;
  };
  if (!body.shipmentId && !body.orderId) {
    return NextResponse.json({ error: "shipmentId or orderId is required." }, { status: 400 });
  }

  const client = adminBearerClient(bearerFromRequest(request));

  if (!body.shipmentId && body.orderId) {
    const syncRec = await readOrderOnlySync(client, body.orderId);
    if (!syncRec) {
      return NextResponse.json({ error: "Synced Shiprocket order record not found." }, { status: 404 });
    }
    const state = await loadLogisticsState(client);
    const provCfg = state.providers.find((p) => p.id === syncRec.provider);
    if (provCfg && syncRec.providerOrderId && !syncRec.sandbox) {
      try {
        await cancelWithProvider(provCfg, "", syncRec.providerShipmentId, {
          action: "cancel",
          reason: body.reason || "Cancelled synced order before AWB assignment",
          providerOrderId: syncRec.providerOrderId
        });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Could not cancel order in Shiprocket." },
          { status: 400 }
        );
      }
    }
    await clearOrderOnlySync(client, body.orderId);
    return NextResponse.json({
      ok: true,
      activity: syncRec.sandbox
        ? "Removed sandbox Shiprocket order sync."
        : `Cancelled Shiprocket Order #${syncRec.providerOrderId || syncRec.orderNumber}.`
    });
  }

  const { data: sh, error: shErr } = await client
    .from("shipments")
    .select("*")
    .eq("id", body.shipmentId!)
    .maybeSingle();

  if (shErr || !sh) {
    return NextResponse.json({ error: shErr?.message || "Shipment not found." }, { status: 404 });
  }

  const row = sh as {
    id: string;
    order_id: string;
    status: string;
    tracking_number: string | null;
    provider: string | null;
    provider_order_id: string | null;
    provider_shipment_id: string | null;
    carrier_id: string | null;
    carrier_name: string | null;
  };

  const isTransit = ["dispatched", "in_transit", "out_for_delivery"].includes(row.status);
  const actionMode: "cancel" | "rto" = body.mode === "rto" ? "rto" : body.mode === "cancel" ? "cancel" : isTransit ? "rto" : "cancel";
  const reason = (body.reason ?? "").trim() || (actionMode === "rto" ? "Admin signalled RTO on the way" : "Admin cancelled shipment before pickup");
  const isManualOnly = !row.provider || row.provider === "manual";

  const state = await loadLogisticsState(client);
  const provCfg = !isManualOnly
    ? state.providers.find((p) => p.id === (row.provider as LogisticsProviderId))
    : undefined;

  if (!isManualOnly && row.tracking_number && provCfg) {
    try {
      await cancelWithProvider(provCfg, row.tracking_number, row.provider_shipment_id, {
        action: actionMode,
        reason,
        providerOrderId: row.provider_order_id
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : `Could not ${actionMode} AWB with courier.` },
        { status: 400 }
      );
    }
  }

  const carrierLabel = provCfg?.name ?? row.carrier_name ?? row.carrier_id ?? "Courier";
  const activity =
    actionMode === "rto"
      ? isManualOnly
        ? `Manual RTO requested (${carrierLabel}): ${reason}`
        : `RTO / Return to Origin signalled via ${carrierLabel}${provCfg?.mode === "sandbox" ? " (Sandbox)" : ""}`
      : isManualOnly
        ? `Manual shipment cancelled: ${reason}`
        : `Shipment cancelled via ${carrierLabel}${provCfg?.mode === "sandbox" ? " (Sandbox)" : ""}`;

  const { error: rtoErr } = await client.rpc("admin_mark_shipment_rto" as never, {
    p_shipment_id: row.id,
    p_status: actionMode === "rto" ? "returned" : "failed",
    p_activity: activity,
    p_provider_status: isManualOnly ? "manual_rto_noted" : `${provCfg?.id ?? "3pl"}_${actionMode}_sent`,
    p_raw: { actionMode, reason, signalledAt: new Date().toISOString() }
  } as never);
  if (rtoErr) {
    return NextResponse.json({ error: rtoErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, mode: actionMode, status: actionMode === "rto" ? "returned" : "failed", activity });
}
