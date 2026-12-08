"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MapPin, Mail, Phone, ShieldBan, ShieldCheck, Star } from "lucide-react";
import {
  AreaTrendChart,
  CHART_PALETTE,
  ChartCard,
  DonutChart,
  type TrendPoint
} from "@/components/admin/AdminCharts";
import { AdminPageHeader, StatStrip } from "@/components/admin/Metrics";
import { ErrorLine, Loading, Pill, Section, SimpleTable, statusTone } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { db, inr, rpc, when, type Json } from "@/lib/backend/admin";
import { useToast } from "@/state/toast";

interface CustomerOrderRow {
  id: string;
  order_number: string;
  placed_at: string;
  total_inr: number;
  refunded_inr?: number;
  status: string;
  payment_status: string;
  payment_method?: string;
}

interface CustomerReviewRow {
  id: string;
  rating: number;
  title: string;
  status: string;
  created_at: string;
}

export default function AdminCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();

  const q = useAdminQuery(async () => {
    const [profile, addresses, orders, consent, reviews] = await Promise.all([
      db().from("profiles").select("*").eq("id", id).maybeSingle(),
      db().from("addresses").select("*").eq("user_id", id),
      rpc<{ rows: CustomerOrderRow[]; total: number }>("admin_list_orders", {
        p_filters: { user_id: id, limit: 150 }
      }),
      db()
        .from("consents")
        .select("analytics,marketing,preferences,created_at")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(1),
      db()
        .from("product_reviews")
        .select("id,rating,title,status,created_at")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(20)
    ]);
    if (!profile.data) throw new Error("That customer was not found.");
    const stats = await rpc<{ rows: Json[] }>("admin_list_customers", {
      p_search: (profile.data as Json).email,
      p_limit: 20,
      p_offset: 0
    });
    return {
      stats: stats.rows.find((r) => r.id === id) as Json | undefined,
      p: profile.data as Json,
      addresses: (addresses.data ?? []) as Json[],
      orders: (orders.rows ?? []) as CustomerOrderRow[],
      consent: (consent.data ?? [])[0] as Json | undefined,
      reviews: (reviews.data ?? []) as CustomerReviewRow[]
    };
  });

  const orders = useMemo(() => q.data?.orders ?? [], [q.data?.orders]);

  const analytics = useMemo(() => {
    const completedStatuses = new Set(["confirmed", "processing", "dispatched", "delivered", "return_requested", "refund_processing", "refunded"]);
    const delivered = orders.filter((o) => o.status === "delivered").length;
    const inFlight = orders.filter((o) => ["placed", "confirmed", "processing", "dispatched"].includes(o.status)).length;
    const cancelled = orders.filter((o) => o.status === "cancelled").length;
    const failed = orders.filter((o) => o.status === "payment_failed" || o.status === "payment_pending").length;
    const returnedOrRefunded = orders.filter((o) => ["return_requested", "refund_processing", "refunded"].includes(o.status)).length;
    const paidOnline = orders.filter((o) => o.payment_method === "razorpay").length;
    const codOrders = orders.filter((o) => o.payment_method === "cod").length;
    const completedOrders = orders.filter((o) => completedStatuses.has(o.status));
    const totalRefunded = orders.reduce((s, o) => s + Number(o.refunded_inr || 0), 0);

    const monthMap = new Map<string, { revenue: number; count: number }>();
    for (const o of orders) {
      if (o.status === "cancelled" || o.status === "payment_failed") continue;
      const dt = new Date(o.placed_at);
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const cur = monthMap.get(key) ?? { revenue: 0, count: 0 };
      cur.revenue += Math.max(0, Number(o.total_inr || 0) - Number(o.refunded_inr || 0));
      cur.count += 1;
      monthMap.set(key, cur);
    }

    const spendTrend: TrendPoint[] = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, v]) => {
        const [yr, mo] = ym.split("-");
        const d = new Date(Number(yr), Number(mo) - 1, 1);
        return {
          label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
          revenueInr: Math.round(v.revenue),
          orders: v.count
        };
      });

    return {
      delivered,
      inFlight,
      cancelled,
      failed,
      returnedOrRefunded,
      paidOnline,
      codOrders,
      completedCount: completedOrders.length,
      totalRefunded,
      spendTrend
    };
  }, [orders]);

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (!q.data) return <Loading what="Loading customer" />;
  const { p, addresses, consent, stats, reviews } = q.data;

  const netSpend = Number(stats?.lifetime_value_inr ?? 0);
  const completedCount = Number(stats?.orders ?? analytics.completedCount);
  const aov = completedCount > 0 ? netSpend / completedCount : 0;

  const toggleBlock = async () => {
    try {
      await rpc("admin_set_customer_blocked", { p_user_id: p.id, p_blocked: !p.blocked });
      toast.push(p.blocked ? "Customer unblocked." : "Customer blocked.", "success");
      q.reload();
    } catch (e) {
      toast.push((e as Error).message, "error");
    }
  };

  return (
    <>
      <AdminPageHeader
        title={p.full_name || p.email}
        lede={`Member since ${when(p.created_at)} · ${p.email}`}
        crumbs={[
          { label: "Admin", href: "/admin" },
          { label: "Customers", href: "/admin/customers" },
          { label: p.email }
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {p.role === "admin" && <Pill tone="blue">Admin</Pill>}
            {p.blocked ? <Pill tone="red">Blocked</Pill> : <Pill tone="green">Active</Pill>}
            {p.role !== "admin" && (
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => void toggleBlock()}>
                {p.blocked ? (
                  <>
                    <ShieldCheck className="size-3.5" aria-hidden /> Unblock user
                  </>
                ) : (
                  <>
                    <ShieldBan className="size-3.5" aria-hidden /> Block user
                  </>
                )}
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-5 flex flex-col gap-4">
        <StatStrip
          items={[
            { label: "Net lifetime spend", value: inr(netSpend), note: analytics.totalRefunded > 0 ? `Refunded: ${inr(analytics.totalRefunded)}` : "Net of refunds" },
            { label: "Completed orders", value: String(completedCount), note: `${orders.length} total placed` },
            { label: "Avg order value", value: aov > 0 ? inr(aov) : "—", note: "Per completed sale" },
            { label: "Last order", value: stats?.last_order_at ? when(stats.last_order_at) : "Never", note: `${analytics.inFlight} active now` },
            { label: "Saved addresses", value: String(addresses.length), note: "Checkout book" },
            { label: "Product reviews", value: String(reviews.length), note: reviews.length > 0 ? `Avg ${(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)}★` : "None yet" }
          ]}
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            title="Customer Spend Timeline"
            subtitle="Monthly net order spend by this customer"
            kpis={[
              { label: "Prepaid", value: String(analytics.paidOnline), tone: "good" },
              { label: "COD", value: String(analytics.codOrders) }
            ]}
          >
            <AreaTrendChart
              data={analytics.spendTrend}
              mode="revenue"
              emptyLabel="No non-cancelled orders to plot yet."
            />
          </ChartCard>

          <ChartCard
            title="Order Lifecycle Mix"
            subtitle="Fulfilment & cancellation breakdown across placed orders"
          >
            <DonutChart
              centerTitle="Orders"
              centerValue={String(orders.length)}
              emptyLabel="This customer has not placed any orders yet."
              slices={[
                { id: "delivered", label: "Delivered", value: analytics.delivered, color: CHART_PALETTE[4] },
                { id: "inflight", label: "In Progress / Dispatched", value: analytics.inFlight, color: CHART_PALETTE[1] },
                { id: "returned", label: "Returns / Refunds", value: analytics.returnedOrRefunded, color: CHART_PALETTE[2] },
                { id: "cancelled", label: "Cancelled", value: analytics.cancelled, color: "#dc2626" },
                { id: "failed", label: "Pending / Failed Payment", value: analytics.failed, color: CHART_PALETTE[7] }
              ]}
            />
          </ChartCard>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[21rem_1fr]">
        <div className="flex flex-col gap-4">
          <Section title="Profile & Consents">
            <dl className="grid gap-2 text-body-sm">
              <dd className="flex items-center gap-2 text-ink">
                <Mail className="size-4 shrink-0 text-muted" aria-hidden />
                <span className="truncate">{p.email}</span>
              </dd>
              <dd className="flex items-center gap-2 text-ink">
                <Phone className="size-4 shrink-0 text-muted" aria-hidden />
                <span>{p.phone ?? "No phone saved"}</span>
              </dd>
              <dd className="pt-1 text-caption text-muted">Joined {when(p.created_at)}</dd>
              <dd className="flex flex-wrap gap-1.5 pt-1">
                <Pill tone={p.marketing_opt_in ? "green" : "neutral"}>
                  Marketing emails: {p.marketing_opt_in ? "Yes" : "No"}
                </Pill>
                {consent && (
                  <>
                    <Pill tone={consent.analytics ? "blue" : "neutral"}>
                      Analytics cookies: {consent.analytics ? "On" : "Off"}
                    </Pill>
                    <Pill tone={consent.marketing ? "blue" : "neutral"}>
                      Ads cookies: {consent.marketing ? "On" : "Off"}
                    </Pill>
                  </>
                )}
              </dd>
            </dl>
          </Section>

          <Section title={`Saved Addresses (${addresses.length})`}>
            {addresses.length === 0 ? (
              <p className="text-body-sm text-muted">No saved addresses.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {addresses.map((a) => (
                  <div key={a.id} className="rounded-xl bg-subtle/45 p-3 text-caption">
                    <div className="flex items-center gap-1.5 font-semibold text-ink">
                      <MapPin className="size-3.5 text-primary" aria-hidden />
                      <span>{a.label} · {a.recipient_name}</span>
                    </div>
                    <p className="mt-1 text-muted">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}
                      <br />
                      {a.city}, {a.state} {a.pincode}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title={`Reviews (${reviews.length})`}>
            {reviews.length === 0 ? (
              <p className="text-body-sm text-muted">No reviews submitted yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-xl bg-subtle/45 p-2.5 text-caption">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-semibold text-ink">
                        <Star className="size-3.5 fill-amber-400 text-amber-500" aria-hidden />
                        {r.rating}/5
                      </span>
                      <Pill tone={r.status === "published" ? "green" : r.status === "rejected" ? "red" : "amber"}>
                        {r.status}
                      </Pill>
                    </div>
                    <p className="mt-1 font-medium text-ink">{r.title}</p>
                    <p className="text-[0.6875rem] text-muted">{when(r.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <Section title={`Order History · ${orders.length} placed · ${inr(netSpend)} net spent`}>
          <SimpleTable
            head={["Order", "Placed", "Payment", "Total", "Refunded", "Status", "Payment Status"]}
            empty="No orders yet."
            rows={orders.map((o) => [
              <Link key="n" href={`/admin/orders/${o.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                {o.order_number}
              </Link>,
              when(o.placed_at),
              o.payment_method ? o.payment_method.toUpperCase() : "—",
              <span key="t" className="tabular font-semibold">{inr(o.total_inr)}</span>,
              <span key="r" className="tabular text-muted">{Number(o.refunded_inr || 0) > 0 ? inr(o.refunded_inr) : "—"}</span>,
              <Pill key="s" tone={statusTone(o.status)}>{o.status.replace(/_/g, " ")}</Pill>,
              <Pill key="p" tone={statusTone(o.payment_status)}>{o.payment_status.replace(/_/g, " ")}</Pill>
            ])}
          />
        </Section>
      </div>
    </>
  );
}
