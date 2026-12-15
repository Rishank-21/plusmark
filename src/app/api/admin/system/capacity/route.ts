import { NextResponse } from "next/server";
import { verifyCallerAdmin } from "@/lib/server/admin-auth";
import { adminBearerClient, bearerFromRequest } from "@/lib/server/logistics/store";
import { evaluateSupabaseProReadiness, type RawCapacityMetrics } from "@/lib/system-capacity";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await verifyCallerAdmin(request);
  if (!auth.ok) return auth.response;

  const client = adminBearerClient(bearerFromRequest(request));

  const rpcRes = await client.rpc("admin_system_health_metrics");
  let raw: RawCapacityMetrics;

  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === "object") {
    const d = rpcRes.data as Record<string, unknown>;
    raw = {
      dbSizeBytes: typeof d.db_size_bytes === "number" ? d.db_size_bytes : Number(d.db_size_bytes ?? 0) || null,
      ordersTotal: Number(d.orders_total ?? 0),
      orders30d: Number(d.orders_30d ?? 0),
      orders24h: Number(d.orders_24h ?? 0),
      ordersPeakHour7d: Number(d.orders_peak_hour_7d ?? 0),
      lastOrderAt: typeof d.last_order_at === "string" ? d.last_order_at : null,
      emailOutboxPending: Number(d.email_outbox_pending ?? 0),
      rateLimitBlocks24h:
        d.rate_limit_blocks_24h !== null && d.rate_limit_blocks_24h !== undefined
          ? Number(d.rate_limit_blocks_24h)
          : null,
      telemetryMode: "full_rpc"
    };
  } else {
    const ago30d = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const ago7dMs = Date.now() - 7 * 86_400_000;
    const ago24hMs = Date.now() - 86_400_000;

    const [totalRes, recentOrdersRes, emailRes] = await Promise.all([
      client.from("orders").select("id", { count: "exact", head: true }),
      client
        .from("orders")
        .select("placed_at,status")
        .gte("placed_at", ago30d)
        .neq("status", "payment_failed")
        .order("placed_at", { ascending: false })
        .limit(5000),
      client.from("email_outbox").select("id", { count: "exact", head: true }).in("status", ["pending", "sending"])
    ]);

    const recentRows = (recentOrdersRes.data ?? []) as { placed_at: string; status: string }[];
    let orders24h = 0;
    const hourBuckets = new Map<string, number>();

    for (const row of recentRows) {
      const ms = Date.parse(row.placed_at);
      if (!Number.isFinite(ms)) continue;
      if (ms >= ago24hMs) orders24h += 1;
      if (ms >= ago7dMs) {
        const hrKey = row.placed_at.slice(0, 13);
        hourBuckets.set(hrKey, (hourBuckets.get(hrKey) ?? 0) + 1);
      }
    }

    let peakHour7d = 0;
    for (const c of hourBuckets.values()) {
      if (c > peakHour7d) peakHour7d = c;
    }

    raw = {
      dbSizeBytes: null,
      ordersTotal: totalRes.count ?? recentRows.length,
      orders30d: recentRows.length,
      orders24h,
      ordersPeakHour7d: peakHour7d,
      lastOrderAt: recentRows[0]?.placed_at ?? null,
      emailOutboxPending: emailRes.count ?? 0,
      rateLimitBlocks24h: null,
      telemetryMode: "basic_tables"
    };
  }

  return NextResponse.json(evaluateSupabaseProReadiness(raw), {
    headers: { "Cache-Control": "no-store" }
  });
}
