import { NextResponse } from "next/server";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { adminBearerClient, bearerFromRequest } from "@/lib/server/logistics/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const providerFilter = (searchParams.get("provider") ?? "").trim().toLowerCase();

  const client = adminBearerClient(bearerFromRequest(request));
  let shipmentsQuery = client
    .from("shipments")
    .select(
      "*, orders!inner(id,order_number,status,payment_method,total_inr,shipping_address,placed_at,fulfilment_mode,auto_dispatch_state,auto_dispatch_eligible_at,auto_dispatch_error)"
    )
    .order("created_at", { ascending: false })
    .limit(providerFilter ? 500 : 200);
  if (providerFilter) {
    shipmentsQuery = shipmentsQuery.eq("provider", providerFilter);
  }

  let webhooksQuery = client
    .from("shipment_webhook_events")
    .select("id,provider,event_type,tracking_number,processed,error,received_at")
    .order("received_at", { ascending: false })
    .limit(providerFilter ? 100 : 60);
  if (providerFilter) {
    webhooksQuery = webhooksQuery.eq("provider", providerFilter);
  }

  const [shipmentsRes, webhooksRes, pendingOrdersRes] = await Promise.all([
    shipmentsQuery,
    webhooksQuery,
    providerFilter
      ? Promise.resolve({ data: [], error: null })
      : client
          .from("orders")
          .select(
            "id,order_number,customer_name,email,phone,status,payment_method,total_inr,shipping_address,placed_at,fulfilment_mode,auto_dispatch_state,auto_dispatch_eligible_at,auto_dispatch_error"
          )
          .in("status", ["ready_to_dispatch", "processing"])
          .order("placed_at", { ascending: true })
          .limit(100)
  ]);

  if (shipmentsRes.error) {
    return NextResponse.json({ error: shipmentsRes.error.message }, { status: 400 });
  }

  const readyOrders = pendingOrdersRes.error ? [] : (pendingOrdersRes.data ?? []);
  const shipments = shipmentsRes.data ?? [];

  const orderIds = Array.from(
    new Set([
      ...readyOrders.map((o: { id: string }) => o.id),
      ...shipments.map((s: { order_id: string }) => s.order_id)
    ])
  ).filter(Boolean);

  const itemsByOrder = new Map<string, unknown[]>();
  if (orderIds.length > 0) {
    const { data: orderItems } = await client
      .from("order_items")
      .select("id,order_id,product_id,name,slug,sku,variant_label,options,image,quantity")
      .in("order_id", orderIds)
      .order("name");
    for (const item of (orderItems ?? []) as { order_id: string }[]) {
      const list = itemsByOrder.get(item.order_id) ?? [];
      list.push(item);
      itemsByOrder.set(item.order_id, list);
    }
  }

  const readyWithItems = readyOrders.map((o: { id: string }) => ({
    ...o,
    items: itemsByOrder.get(o.id) ?? []
  }));

  const shipmentsWithItems = shipments.map((s: { order_id: string }) => ({
    ...s,
    items: itemsByOrder.get(s.order_id) ?? []
  }));

  return NextResponse.json(
    {
      shipments: shipmentsWithItems,
      webhooks: webhooksRes.error ? [] : webhooksRes.data ?? [],
      readyToShip: readyWithItems
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
