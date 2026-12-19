"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Plus, RefreshCw } from "lucide-react";
import {
  AreaTrendChart,
  CHART_PALETTE,
  ChartCard,
  DonutChart,
  FunnelChart,
  HorizontalBarsChart,
  TimePatternHeatmap,
  type BarItem,
  type DonutSlice,
  type TrendPoint
} from "@/components/admin/AdminCharts";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { SupabaseProReadinessCard } from "@/components/admin/SupabaseProReadinessCard";
import { ErrorLine, Loading, Pill, SimpleTable, statusTone } from "@/components/admin/kit";
import { ButtonLink } from "@/components/ui/Button";
import { categories } from "@/lib/catalog";
import { inr, rpc, when } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";

type RangePreset = "7d" | "30d" | "90d" | "365d";
type TrendGroup = "day" | "week" | "month";

const RANGE_OPTIONS: { id: RangePreset; label: string; days: number; defaultGroup: TrendGroup }[] = [
  { id: "7d", label: "7D", days: 7, defaultGroup: "day" },
  { id: "30d", label: "30D", days: 30, defaultGroup: "day" },
  { id: "90d", label: "90D", days: 90, defaultGroup: "week" },
  { id: "365d", label: "12M", days: 365, defaultGroup: "month" }
];

interface DashboardSummary {
  orders_today: number;
  revenue_today_inr: number;
  to_ship: number;
  in_transit: number;
  awaiting_payment: number;
  needs_attention: number;
  open_returns: number;
  pending_refunds: number;
  low_stock_variants: number;
  emails_failed: number;
}

interface SalesRow {
  period: string;
  orders: number;
  units: number;
  gross_inr: number;
  discounts_inr: number;
  shipping_inr: number;
  taxable_inr: number;
  gst_inr: number;
  total_inr: number;
  refunded_inr: number;
  net_inr: number;
  avg_order_value_inr: number;
}

interface TopProductRow {
  product_id: string;
  name: string;
  units: number;
  revenue_inr: number;
  orders: number;
  returned_units: number;
}

interface CategorySalesRow {
  category_id: string;
  units: number;
  revenue_inr: number;
  orders: number;
}

interface PaymentReport {
  by_method_status: { provider: string; method: string; status: string; payments: number; amount_inr: number }[];
  refunds: { status: string; refunds: number; amount_inr: number }[];
  failure_rate_pct: number | null;
  awaiting_payment: number;
  needs_attention: { order_number: string; reason: string }[];
}

interface FulfilmentReport {
  placed: number;
  paid: number;
  dispatched: number;
  delivered: number;
  cancelled: number;
  payment_abandoned: number;
  avg_hours_paid_to_dispatch: number | null;
  avg_hours_dispatch_to_delivery: number | null;
  overdue_to_ship_over_48h: number;
}

interface CustomerReport {
  top_customers: {
    customer_key: string;
    email: string;
    name: string | null;
    registered: boolean;
    orders: number;
    spend_inr: number;
  }[];
  new_vs_returning: { new_customers: number; returning_customers: number };
  signups: number;
  guest_order_share_pct: number | null;
}

interface GeoRow {
  state: string | null;
  city: string | null;
  orders: number;
  revenue_inr: number;
}

interface InventoryRow {
  variant_id: string;
  product: string;
  variant: string;
  sku: string;
  stock: number;
  out_of_stock: boolean;
  low: boolean;
  stock_value_at_cost_inr: number;
  stock_value_at_price_inr: number;
  sold_30d: number;
  days_of_cover: number | null;
}

interface TimeCell {
  weekday_1_mon: number;
  hour_ist: number;
  orders: number;
  revenue_inr: number;
}

interface DashboardBundle {
  summary: DashboardSummary | null;
  sales: SalesRow[];
  categories: CategorySalesRow[];
  topByRev: TopProductRow[];
  topByUnits: TopProductRow[];
  payments: PaymentReport | null;
  fulfilment: FulfilmentReport | null;
  customers: CustomerReport | null;
  geo: GeoRow[];
  inventory: InventoryRow[];
  timePatterns: TimeCell[];
  recentOrders: Record<string, string>[];
}

const CAT_NAME = new Map(categories.map((c) => [c.id, c.name]));

async function safeRpc<T>(fn: string, args: Record<string, unknown>, fallback: T): Promise<T> {
  try {
    const res = await rpc<T>(fn, args);
    return res ?? fallback;
  } catch {
    return fallback;
  }
}

export function DashboardAnalytics() {
  const [range, setRange] = useState<RangePreset>("30d");
  const [group, setGroup] = useState<TrendGroup>("day");
  const [trendMode, setTrendMode] = useState<"revenue" | "orders" | "aov">("revenue");
  const [topMode, setTopMode] = useState<"revenue" | "units">("revenue");
  const [geoMode, setGeoMode] = useState<"state" | "city">("state");
  const [data, setData] = useState<DashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const days = RANGE_OPTIONS.find((r) => r.id === range)?.days ?? 30;
    const pTo = new Date().toISOString();
    const pFrom = new Date(Date.now() - days * 86_400_000).toISOString();

    try {
      const [
        summary,
        sales,
        catSales,
        topByRev,
        topByUnits,
        payments,
        fulfilment,
        customers,
        geo,
        inventory,
        timePatterns,
        recentRes
      ] = await Promise.all([
        rpc<DashboardSummary>("admin_dashboard"),
        safeRpc<SalesRow[]>("report_sales", { p_from: pFrom, p_to: pTo, p_group: group }, []),
        safeRpc<CategorySalesRow[]>("report_category_sales", { p_from: pFrom, p_to: pTo }, []),
        safeRpc<TopProductRow[]>("report_top_products", { p_from: pFrom, p_to: pTo, p_limit: 8, p_by: "revenue" }, []),
        safeRpc<TopProductRow[]>("report_top_products", { p_from: pFrom, p_to: pTo, p_limit: 8, p_by: "units" }, []),
        safeRpc<PaymentReport | null>("report_payments", { p_from: pFrom, p_to: pTo }, null),
        safeRpc<FulfilmentReport | null>("report_fulfilment", { p_from: pFrom, p_to: pTo }, null),
        safeRpc<CustomerReport | null>("report_customers", { p_from: pFrom, p_to: pTo, p_limit: 6 }, null),
        safeRpc<GeoRow[]>("report_geo", { p_from: pFrom, p_to: pTo }, []),
        safeRpc<InventoryRow[]>("report_inventory", { p_only_low: false }, []),
        safeRpc<TimeCell[]>("report_time_patterns", { p_from: pFrom, p_to: pTo }, []),
        safeRpc<{ rows: Record<string, string>[] }>("admin_list_orders", { p_filters: { limit: 8 } }, { rows: [] })
      ]);

      setData({
        summary,
        sales: Array.isArray(sales) ? sales : [],
        categories: Array.isArray(catSales) ? catSales : [],
        topByRev: Array.isArray(topByRev) ? topByRev : [],
        topByUnits: Array.isArray(topByUnits) ? topByUnits : [],
        payments,
        fulfilment,
        customers,
        geo: Array.isArray(geo) ? geo : [],
        inventory: Array.isArray(inventory) ? inventory : [],
        timePatterns: Array.isArray(timePatterns) ? timePatterns : [],
        recentOrders: recentRes?.rows ?? []
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load analytics dashboard.");
    } finally {
      setLoading(false);
    }
  }, [range, group]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRangeChange = (next: RangePreset) => {
    setRange(next);
    const preset = RANGE_OPTIONS.find((r) => r.id === next);
    if (preset) setGroup(preset.defaultGroup);
  };

  const periodTotals = useMemo(() => {
    const rows = data?.sales ?? [];
    let revenue = 0;
    let net = 0;
    let gst = 0;
    let discounts = 0;
    let orders = 0;
    let units = 0;
    let refunded = 0;
    for (const r of rows) {
      revenue += Number(r.total_inr ?? 0);
      net += Number(r.net_inr ?? 0);
      gst += Number(r.gst_inr ?? 0);
      discounts += Number(r.discounts_inr ?? 0);
      refunded += Number(r.refunded_inr ?? 0);
      orders += Number(r.orders ?? 0);
      units += Number(r.units ?? 0);
    }
    return {
      revenue,
      net,
      gst,
      discounts,
      refunded,
      orders,
      units,
      aov: orders > 0 ? revenue / orders : 0
    };
  }, [data?.sales]);

  const trendPoints = useMemo<TrendPoint[]>(
    () =>
      (data?.sales ?? []).map((r) => ({
        label: r.period,
        revenueInr: Number(r.total_inr ?? 0),
        netInr: Number(r.net_inr ?? 0),
        orders: Number(r.orders ?? 0),
        units: Number(r.units ?? 0),
        aovInr: Number(r.avg_order_value_inr ?? 0),
        gstInr: Number(r.gst_inr ?? 0),
        discountsInr: Number(r.discounts_inr ?? 0)
      })),
    [data?.sales]
  );

  const categorySlices = useMemo<DonutSlice[]>(
    () =>
      (data?.categories ?? []).slice(0, 7).map((c, idx) => ({
        id: c.category_id,
        label: CAT_NAME.get(c.category_id) ?? c.category_id.replace(/-/g, " "),
        value: Number(c.revenue_inr ?? 0),
        sublabel: `${c.units} units`,
        color: CHART_PALETTE[idx % CHART_PALETTE.length]
      })),
    [data?.categories]
  );

  const topProductBars = useMemo<BarItem[]>(() => {
    const list = topMode === "units" ? data?.topByUnits ?? [] : data?.topByRev ?? [];
    return list.map((p, idx) => ({
      id: `${p.product_id}-${idx}`,
      label: p.name,
      value: topMode === "units" ? Number(p.units ?? 0) : Number(p.revenue_inr ?? 0),
      displayValue: topMode === "units" ? `${p.units} units` : inr(p.revenue_inr),
      meta: topMode === "units" ? inr(p.revenue_inr) : `${p.units} units · ${p.orders} orders`
    }));
  }, [data?.topByRev, data?.topByUnits, topMode]);

  const paymentSlices = useMemo<DonutSlice[]>(() => {
    const rows = data?.payments?.by_method_status ?? [];
    const grouped = new Map<string, { label: string; amount: number; count: number }>();
    for (const r of rows) {
      const key = `${r.provider || "other"}:${r.status}`;
      const cur = grouped.get(key) ?? {
        label: `${r.provider === "razorpay" ? "Razorpay" : r.provider.toUpperCase()} (${r.status})`,
        amount: 0,
        count: 0
      };
      cur.amount += Number(r.amount_inr ?? 0);
      cur.count += Number(r.payments ?? 0);
      grouped.set(key, cur);
    }
    return [...grouped.entries()].map(([id, item], idx) => ({
      id,
      label: item.label,
      value: item.amount,
      sublabel: `${item.count} txns`,
      color: id.includes("failed")
        ? "#dc2626"
        : id.includes("pending") || id.includes("created")
          ? "#d97706"
          : CHART_PALETTE[idx % CHART_PALETTE.length]
    }));
  }, [data?.payments]);

  const inventoryStats = useMemo(() => {
    const rows = data?.inventory ?? [];
    let healthy = 0;
    let low = 0;
    let out = 0;
    let valuePrice = 0;
    let valueCost = 0;
    for (const r of rows) {
      if (r.out_of_stock) out += 1;
      else if (r.low) low += 1;
      else healthy += 1;
      valuePrice += Number(r.stock_value_at_price_inr ?? 0);
      valueCost += Number(r.stock_value_at_cost_inr ?? 0);
    }
    const lowWatchlist = rows.filter((r) => r.low || r.out_of_stock).slice(0, 5);
    return { healthy, low, out, total: rows.length, valuePrice, valueCost, lowWatchlist };
  }, [data?.inventory]);

  const geoBars = useMemo<BarItem[]>(() => {
    const rows = data?.geo ?? [];
    if (geoMode === "city") {
      return rows.slice(0, 7).map((r, i) => ({
        id: `city-${i}`,
        label: `${r.city || "Unknown"}${r.state ? `, ${r.state}` : ""}`,
        value: Number(r.revenue_inr ?? 0),
        displayValue: inr(r.revenue_inr),
        meta: `${r.orders} orders`
      }));
    }
    const byState = new Map<string, { revenue: number; orders: number }>();
    for (const r of rows) {
      const state = (r.state || "Unknown").trim();
      const cur = byState.get(state) ?? { revenue: 0, orders: 0 };
      cur.revenue += Number(r.revenue_inr ?? 0);
      cur.orders += Number(r.orders ?? 0);
      byState.set(state, cur);
    }
    return [...byState.entries()]
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .slice(0, 7)
      .map(([state, agg]) => ({
        id: state,
        label: state,
        value: agg.revenue,
        displayValue: inr(agg.revenue),
        meta: `${agg.orders} orders`
      }));
  }, [data?.geo, geoMode]);

  const customerSlices = useMemo<DonutSlice[]>(() => {
    const c = data?.customers?.new_vs_returning;
    if (!c) return [];
    return [
      { id: "new", label: "New customers", value: Number(c.new_customers ?? 0), color: "#0f766e" },
      { id: "ret", label: "Returning", value: Number(c.returning_customers ?? 0), color: "#1d4ed8" }
    ];
  }, [data?.customers]);

  const s = data?.summary;
  const f = data?.fulfilment;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Dashboard & Analytics"
        lede="Live overview of sales, orders, category demand, stock cover, payments and customer activity."
        crumbs={[{ label: "Admin" }, { label: "Dashboard" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-subtle p-0.5" role="group" aria-label="Date range">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleRangeChange(opt.id)}
                  className={classNames(
                    "h-8 rounded-full px-3 text-caption font-semibold transition-colors",
                    range === opt.id ? "bg-ink text-page" : "text-muted hover:text-ink"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              aria-label="Refresh analytics"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-subtle px-3 text-caption font-medium text-ink transition-colors hover:bg-hair disabled:opacity-50"
            >
              <RefreshCw className={classNames("size-3.5", loading && "animate-spin")} aria-hidden />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <ButtonLink href="/admin/live" variant="secondary" size="sm" className="rounded-full">
              <Activity className="size-3.5" aria-hidden />
              Live Store &amp; Carts
            </ButtonLink>
            <ButtonLink href="/admin/products/new" size="sm" className="rounded-full">
              <Plus className="size-4" aria-hidden />
              New product
            </ButtonLink>
          </div>
        }
      />

      {error && <ErrorLine message={error} onRetry={load} />}
      {loading && !data ? (
        <Loading what="Loading dashboard charts and analytics" />
      ) : data && (
        <>
          {/* 1. Primary 4 KPI cards */}
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-line/70 bg-surface p-4 sm:p-5">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                Revenue ({range.toUpperCase()})
              </dt>
              <dd className="tabular mt-2 font-display text-[1.5rem] font-extrabold leading-none text-ink sm:text-[1.75rem]">
                {inr(periodTotals.revenue)}
              </dd>
              <p className="mt-2 text-caption text-muted">
                Today: <strong className="tabular text-ink">{inr(s?.revenue_today_inr ?? 0)}</strong> · Net {inr(periodTotals.net)}
              </p>
            </div>

            <div className="rounded-2xl border border-line/70 bg-surface p-4 sm:p-5">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                Orders &amp; Units ({range.toUpperCase()})
              </dt>
              <dd className="tabular mt-2 font-display text-[1.5rem] font-extrabold leading-none text-ink sm:text-[1.75rem]">
                {periodTotals.orders.toLocaleString("en-IN")}
              </dd>
              <p className="mt-2 text-caption text-muted">
                Today: <strong className="tabular text-ink">{s?.orders_today ?? 0}</strong> · {periodTotals.units.toLocaleString("en-IN")} units sold
              </p>
            </div>

            <div className="rounded-2xl border border-line/70 bg-surface p-4 sm:p-5">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                Avg Order Value
              </dt>
              <dd className="tabular mt-2 font-display text-[1.5rem] font-extrabold leading-none text-ink sm:text-[1.75rem]">
                {inr(periodTotals.aov)}
              </dd>
              <p className="mt-2 text-caption text-muted">
                GST: <strong className="tabular text-ink">{inr(periodTotals.gst)}</strong> · Disc. {inr(periodTotals.discounts)}
              </p>
            </div>

            <div className="rounded-2xl border border-line/70 bg-surface p-4 sm:p-5">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                Live Action Queue
              </dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                <ActionChip label="To ship" count={s?.to_ship ?? 0} href="/admin/orders?status=confirmed" tone="blue" />
                <ActionChip label="Returns" count={s?.open_returns ?? 0} href="/admin/returns" tone="amber" />
                <ActionChip label="Low stock" count={s?.low_stock_variants ?? 0} href="/admin/inventory?low=1" tone="amber" />
                <ActionChip label="Attention" count={s?.needs_attention ?? 0} href="/admin/orders?attention=1" tone="red" />
              </dd>
            </div>
          </dl>

          <SupabaseProReadinessCard />

          {/* 2. Trend + Funnel */}
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title="Revenue & Order Trend"
              subtitle="Confirmed / active orders (excluding cancelled or failed payments, IST)"
              kpis={[
                { label: "Gross", value: inr(periodTotals.revenue) },
                { label: "Net", value: inr(periodTotals.net), tone: "good" },
                { label: "Refunded", value: inr(periodTotals.refunded), tone: periodTotals.refunded > 0 ? "warn" : "default" }
              ]}
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex rounded-full bg-subtle p-0.5">
                    {(["revenue", "orders", "aov"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTrendMode(m)}
                        className={classNames(
                          "h-7 rounded-full px-2.5 text-[0.6875rem] font-semibold transition-colors",
                          trendMode === m ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                        )}
                      >
                        {m === "revenue" ? "Revenue" : m === "orders" ? "Orders" : "AOV"}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-full bg-subtle p-0.5">
                    {(["day", "week", "month"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGroup(g)}
                        className={classNames(
                          "h-7 rounded-full px-2.5 text-[0.6875rem] font-semibold capitalize transition-colors",
                          group === g ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                        )}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              }
            >
              <AreaTrendChart data={trendPoints} mode={trendMode} />
            </ChartCard>

            <ChartCard
              title="Fulfilment Funnel & Speed"
              subtitle="Order progression & dispatch turnaround"
              action={
                <Link href="/admin/orders" className="text-caption font-medium text-primary hover:underline">
                  View orders →
                </Link>
              }
            >
              <FunnelChart
                stages={[
                  { label: "Placed", count: Number(f?.placed ?? 0), color: "#0f766e" },
                  { label: "Paid", count: Number(f?.paid ?? 0), color: "#1d4ed8" },
                  { label: "Dispatched", count: Number(f?.dispatched ?? 0), color: "#7c3aed" },
                  { label: "Delivered", count: Number(f?.delivered ?? 0), color: "#059669" }
                ]}
                footnotes={[
                  { label: "Paid → Dispatch", value: f?.avg_hours_paid_to_dispatch != null ? `${f.avg_hours_paid_to_dispatch}h` : "—" },
                  { label: "Dispatch → Deliv.", value: f?.avg_hours_dispatch_to_delivery != null ? `${f.avg_hours_dispatch_to_delivery}h` : "—" },
                  {
                    label: "Overdue (>48h)",
                    value: String(f?.overdue_to_ship_over_48h ?? 0),
                    tone: (f?.overdue_to_ship_over_48h ?? 0) > 0 ? "bad" : "default"
                  },
                  {
                    label: "Cancelled",
                    value: String(f?.cancelled ?? 0),
                    tone: (f?.cancelled ?? 0) > 0 ? "warn" : "default"
                  }
                ]}
              />
            </ChartCard>
          </div>

          {/* 3. Category Sales + Top Products + Payments */}
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Sales by Category"
              subtitle="Revenue share across product categories"
              action={
                <Link href="/admin/categories" className="text-caption font-medium text-primary hover:underline">
                  Categories
                </Link>
              }
            >
              <DonutChart
                slices={categorySlices}
                centerTitle="Total"
                centerValue={inr(categorySlices.reduce((sum, x) => sum + x.value, 0))}
                valueFormatter={(n) => inr(n)}
                emptyLabel="No category sales in this period yet."
              />
            </ChartCard>

            <ChartCard
              title="Top Selling Products"
              subtitle="Best performing boards & supplies"
              action={
                <div className="inline-flex rounded-full bg-subtle p-0.5">
                  {(["revenue", "units"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTopMode(m)}
                      className={classNames(
                        "h-7 rounded-full px-2.5 text-[0.6875rem] font-semibold transition-colors",
                        topMode === m ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                      )}
                    >
                      {m === "revenue" ? "Revenue ₹" : "Units"}
                    </button>
                  ))}
                </div>
              }
            >
              <HorizontalBarsChart items={topProductBars} emptyLabel="No product sales recorded in this range yet." />
            </ChartCard>

            <ChartCard
              title="Payment Mix & Gateway Health"
              subtitle="Razorpay / COD attempts and settlement status"
              kpis={[
                { label: "Awaiting pay", value: String(data.payments?.awaiting_payment ?? 0) },
                {
                  label: "Rzp failure rate",
                  value: data.payments?.failure_rate_pct != null ? `${data.payments.failure_rate_pct}%` : "0%",
                  tone: (data.payments?.failure_rate_pct ?? 0) > 10 ? "warn" : "good"
                }
              ]}
              action={
                <Link href="/admin/payments" className="text-caption font-medium text-primary hover:underline">
                  Payments
                </Link>
              }
            >
              <DonutChart
                slices={paymentSlices}
                centerTitle="Volume"
                centerValue={inr(paymentSlices.reduce((sum, x) => sum + x.value, 0))}
                valueFormatter={(n) => inr(n)}
                emptyLabel="No payment transactions in this period yet."
              />
            </ChartCard>
          </div>

          {/* 4. Stock Health + Customer Insights + Top States/Cities */}
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Inventory & Stock Cover"
              subtitle={`${inventoryStats.total} tracked SKUs · Valuation ${inr(inventoryStats.valuePrice)}`}
              kpis={[
                { label: "At selling price", value: inr(inventoryStats.valuePrice) },
                { label: "Low/Out", value: String(inventoryStats.low + inventoryStats.out), tone: inventoryStats.low + inventoryStats.out > 0 ? "warn" : "good" }
              ]}
              action={
                <Link href="/admin/inventory" className="text-caption font-medium text-primary hover:underline">
                  Manage stock
                </Link>
              }
            >
              <DonutChart
                slices={[
                  { id: "healthy", label: "Healthy stock", value: inventoryStats.healthy, color: "#059669" },
                  { id: "low", label: "Low stock", value: inventoryStats.low, color: "#d97706" },
                  { id: "out", label: "Out of stock", value: inventoryStats.out, color: "#dc2626" }
                ]}
                centerTitle="Tracked SKUs"
                centerValue={String(inventoryStats.total)}
                emptyLabel="No tracked inventory SKUs found."
              />
              {inventoryStats.lowWatchlist.length > 0 && (
                <div className="mt-4 border-t border-line/70 pt-3">
                  <p className="mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                    Needs restock
                  </p>
                  <ul className="flex flex-col gap-1 text-caption">
                    {inventoryStats.lowWatchlist.map((v) => (
                      <li key={v.variant_id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-ink">{v.product} ({v.variant})</span>
                        <Pill tone={v.out_of_stock ? "red" : "amber"}>{v.stock} left</Pill>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </ChartCard>

            <ChartCard
              title="Customer Acquisition & Mix"
              subtitle="New vs returning buyers & sign-up share"
              kpis={[
                { label: "New signups", value: String(data.customers?.signups ?? 0) },
                {
                  label: "Guest share",
                  value: data.customers?.guest_order_share_pct != null ? `${data.customers.guest_order_share_pct}%` : "0%"
                }
              ]}
              action={
                <Link href="/admin/customers" className="text-caption font-medium text-primary hover:underline">
                  Customers
                </Link>
              }
            >
              <DonutChart
                slices={customerSlices}
                centerTitle="Buyers"
                centerValue={String(customerSlices.reduce((s1, x) => s1 + x.value, 0))}
                emptyLabel="No active buyer breakdown for this period yet."
              />
              {(data.customers?.top_customers ?? []).length > 0 && (
                <div className="mt-4 border-t border-line/70 pt-3">
                  <p className="mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                    Top buyers
                  </p>
                  <ul className="flex flex-col gap-1.5 text-caption">
                    {(data.customers?.top_customers ?? []).slice(0, 4).map((c) => (
                      <li key={c.customer_key} className="flex items-center justify-between gap-2">
                        <span className="truncate text-ink">{c.name || c.email}</span>
                        <span className="tabular shrink-0 font-semibold text-ink">
                          {inr(c.spend_inr)} ({c.orders})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </ChartCard>

            <ChartCard
              title="Sales by Geography"
              subtitle="Where across India orders ship"
              action={
                <div className="inline-flex rounded-full bg-subtle p-0.5">
                  {(["state", "city"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setGeoMode(m)}
                      className={classNames(
                        "h-7 rounded-full px-2.5 text-[0.6875rem] font-semibold capitalize transition-colors",
                        geoMode === m ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              }
            >
              <HorizontalBarsChart items={geoBars} emptyLabel="No state/city dispatch data yet." />
            </ChartCard>
          </div>

          {/* 5. Busy Days & Hours Heatmap */}
          <ChartCard
            title="Peak Ordering Days & Hours"
            subtitle="Identify highest converting windows in IST (Monday–Sunday × 00:00–23:00)"
            action={
              <Link href="/admin/reports" className="text-caption font-medium text-primary hover:underline">
                Full reports →
              </Link>
            }
          >
            <TimePatternHeatmap cells={data.timePatterns} />
          </ChartCard>

          {/* 6. Latest Orders Quick View */}
          <section className="rounded-2xl border border-line/70 bg-surface p-4 sm:p-5">
            <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-h4 font-bold text-ink">Latest orders</h2>
                <p className="text-caption text-muted">Most recent 8 orders received on the storefront</p>
              </div>
              <Link
                href="/admin/orders"
                className="inline-flex items-center gap-1 text-caption font-semibold text-primary hover:underline"
              >
                Open all orders <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </header>
            <SimpleTable
              head={["Order", "Placed", "Customer", "Total", "Order Status", "Payment"]}
              empty="No orders placed yet."
              rows={data.recentOrders.map((o) => [
                <Link key="n" href={`/admin/orders/${o.id}`} className="font-semibold text-primary hover:underline">
                  {o.order_number}
                </Link>,
                <span key="w" className="whitespace-nowrap text-caption text-muted">{when(o.placed_at)}</span>,
                <span key="c" className="text-body-sm text-ink">{o.customer_name || o.email}</span>,
                <span key="t" className="tabular font-semibold">{inr(o.total_inr)}</span>,
                <Pill key="s" tone={statusTone(o.status)}>{o.status.replace(/_/g, " ")}</Pill>,
                <Pill key="p" tone={statusTone(o.payment_status)}>{o.payment_status.replace(/_/g, " ")}</Pill>
              ])}
            />
          </section>
        </>
      )}
    </div>
  );
}

function ActionChip({
  label,
  count,
  href,
  tone
}: {
  label: string;
  count: number;
  href: string;
  tone: "blue" | "amber" | "red";
}) {
  const cls =
    count === 0
      ? "bg-subtle/75 text-muted"
      : tone === "red"
        ? "bg-red-50 text-red-900 ring-1 ring-red-200"
        : tone === "amber"
          ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
          : "bg-sky-50 text-sky-900 ring-1 ring-sky-200";
  return (
    <Link
      href={href}
      className={classNames(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-medium transition-opacity hover:opacity-85",
        cls
      )}
    >
      <span>{label}</span>
      <span className="tabular font-bold">{count}</span>
    </Link>
  );
}
