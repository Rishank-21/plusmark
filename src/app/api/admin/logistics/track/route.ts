import { NextResponse } from "next/server";
import type { LogisticsProviderId } from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { promoteSyncedShiprocketOrder, readOrderOnlySync } from "@/lib/server/logistics/order-sync";
import { syncShiprocketOrderWithProvider, trackWithProvider } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as { shipmentId?: string; orderId?: string };
  if (!body.shipmentId && !body.orderId) {
    return NextResponse.json({ error: "shipmentId or orderId is required." }, { status: 400 });
  }

  const client = adminBearerClient(bearerFromRequest(request));
  const state = await loadLogisticsState(client);

  if (!body.shipmentId && body.orderId) {
    const syncRec = await readOrderOnlySync(client, body.orderId);
    if (!syncRec || !syncRec.providerOrderId) {
      return NextResponse.json({ error: "No pending Shiprocket order sync found for this order." }, { status: 404 });
    }
    const provCfg = state.providers.find((p) => p.id === syncRec.provider);
    if (!provCfg) {
      return NextResponse.json({ error: `Provider "${syncRec.provider}" is not configured.` }, { status: 400 });
    }
    try {
      const synced = await syncShiprocketOrderWithProvider(provCfg, syncRec.providerOrderId);
      let awbAssigned = false;
      if (synced.awb) {
        const { data: ordData } = await client.rpc("admin_get_order", { p_order_id: syncRec.orderId });
        const curStatus = String((ordData as { order?: { status?: string } } | null)?.order?.status ?? "ready_to_dispatch");
        const promoted = await promoteSyncedShiprocketOrder(client, { syncRec, synced, orderStatus: curStatus });
        awbAssigned = promoted.awbAssigned;
      }
      return NextResponse.json({
        ok: true,
        mode: provCfg.mode,
        tracked: {
          status: synced.status,
          activity: synced.activity,
          location: null,
          awbAssigned,
          awb: synced.awb
        }
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not sync order from Shiprocket." },
        { status: 400 }
      );
    }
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
    tracking_number: string | null;
    provider: string | null;
    provider_order_id: string | null;
    provider_shipment_id: string | null;
    carrier_id: string | null;
    shipped_at: string | null;
    status: string;
  };
  const provId = (
    row.provider && row.provider !== "manual"
      ? row.provider
      : row.carrier_id || "delhivery"
  ) as LogisticsProviderId;

  const provCfg = state.providers.find((p) => p.id === provId);
  if (!provCfg) {
    return NextResponse.json({ error: `Provider "${provId}" is not configured for live tracking.` }, { status: 400 });
  }

  try {
    if (!row.tracking_number) {
      return NextResponse.json({ error: "Shipment has no tracking AWB number to sync." }, { status: 400 });
    }

    const tracked = await trackWithProvider(provCfg, row.tracking_number, row.status);
    const { data: syncRes, error: rpcErr } = await client.rpc("admin_sync_shipment_tracking", {
      p_shipment_id: row.id,
      p_status: tracked.status,
      p_location: tracked.location,
      p_activity: tracked.activity,
      p_event_time: tracked.eventTime,
      p_eta_to: tracked.etaTo,
      p_tracking_events: tracked.checkpoints,
      p_raw: tracked.raw
    });
    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, mode: provCfg.mode, tracked, sync: syncRes });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not sync tracking from 3PL." },
      { status: 400 }
    );
  }
}
