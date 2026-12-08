import { NextResponse } from "next/server";
import type { LogisticsProviderId } from "@/lib/logistics/types";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { cancelWithProvider } from "@/lib/server/logistics/providers";
import { adminBearerClient, bearerFromRequest, loadLogisticsState } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as { shipmentId?: string };
  if (!body.shipmentId) {
    return NextResponse.json({ error: "shipmentId is required." }, { status: 400 });
  }

  const client = adminBearerClient(bearerFromRequest(request));
  const { data: sh, error: shErr } = await client
    .from("shipments")
    .select("*")
    .eq("id", body.shipmentId)
    .maybeSingle();

  if (shErr || !sh) {
    return NextResponse.json({ error: shErr?.message || "Shipment not found." }, { status: 404 });
  }

  const row = sh as {
    id: string;
    order_id: string;
    tracking_number: string | null;
    provider: string | null;
    provider_shipment_id: string | null;
    carrier_id: string | null;
  };
  if (!row.tracking_number) {
    return NextResponse.json({ error: "Shipment has no AWB number." }, { status: 400 });
  }

  const provId = (
    row.provider && row.provider !== "manual"
      ? row.provider
      : row.carrier_id || "shiprocket"
  ) as LogisticsProviderId;

  const state = await loadLogisticsState(client);
  const provCfg = state.providers.find((p) => p.id === provId);
  if (provCfg) {
    try {
      await cancelWithProvider(provCfg, row.tracking_number, row.provider_shipment_id);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not cancel AWB with carrier." },
        { status: 400 }
      );
    }
  }

  const { error: updErr } = await client.rpc("admin_sync_shipment_tracking", {
    p_shipment_id: row.id,
    p_status: "failed",
    p_location: state.settings.city,
    p_activity: `Shipment cancelled via ${provCfg?.name ?? provId}`,
    p_event_time: new Date().toISOString()
  });
  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
