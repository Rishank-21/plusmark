import { NextResponse } from "next/server";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { adminBearerClient, bearerFromRequest } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const client = adminBearerClient(bearerFromRequest(request));
  const [shipmentsRes, webhooksRes, pendingOrdersRes] = await Promise.all([
    client
      .from("shipments")
      .select("*, orders!inner(id,order_number,status,payment_method,total_inr,shipping_address,placed_at)")
      .order("created_at", { ascending: false })
      .limit(200),
    client
      .from("shipment_webhook_events")
      .select("id,provider,event_type,tracking_number,processed,error,received_at")
      .order("received_at", { ascending: false })
      .limit(60),
    client
      .from("orders")
      .select(
        "id,order_number,status,payment_method,total_inr,shipping_address,placed_at,fulfilment_mode,auto_dispatch_state,auto_dispatch_eligible_at,auto_dispatch_error"
      )
      .in("status", ["placed", "confirmed", "processing"])
      .order("placed_at", { ascending: true })
      .limit(100)
  ]);

  if (shipmentsRes.error) {
    return NextResponse.json({ error: shipmentsRes.error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      shipments: shipmentsRes.data ?? [],
      webhooks: webhooksRes.error ? [] : webhooksRes.data ?? [],
      readyToShip: pendingOrdersRes.error ? [] : pendingOrdersRes.data ?? []
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
