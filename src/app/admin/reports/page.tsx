"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  AreaTrendChart,
  ChartCard,
  HorizontalBarsChart,
  TimePatternHeatmap,
  type BarItem,
  type TrendPoint
} from "@/components/admin/AdminCharts";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { GstReportPanel } from "@/components/admin/GstReportPanel";
import { ErrorLine, Input, Loading, Section, SimpleTable } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { downloadText, inr, rpc, toCsv, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";

type ReportCategory = "sales" | "catalogue" | "orders" | "customers";

interface ReportDef {
  id: string;
  group: ReportCategory;
  label: string;
  fn: string;
  dates: boolean;
  extra?: Record<string, unknown>;
  note: string;
}

const GROUPS: { id: ReportCategory; label: string }[] = [
  { id: "sales", label: "Sales & GST" },
  { id: "catalogue", label: "Products & Stock" },
  { id: "orders", label: "Orders, Payments & Geo" },
  { id: "customers", label: "Customers & Offers" }
];

const REPORTS: ReportDef[] = [
  { id: "sales_day", group: "sales", label: "Sales by day", fn: "report_sales", dates: true, extra: { p_group: "day" }, note: "Orders, goods value, discounts, shipping, GST, refunds and net." },
  { id: "sales_week", group: "sales", label: "Sales by week", fn: "report_sales", dates: true, extra: { p_group: "week" }, note: "Weekly rollup of orders and net revenue." },
  { id: "sales_month", group: "sales", label: "Sales by month", fn: "report_sales", dates: true, extra: { p_group: "month" }, note: "Monthly rollup of orders and net revenue." },
  { id: "gst", group: "sales", label: "GST Report (State & SKU)", fn: "report_gst_detailed", dates: true, note: "GSTR-1 ready Sales Register, State-wise (B2CS), SKU/HSN (Table 12), B2B (Table 4A), and Credit Notes with State & SKU filters and Excel/CSV download." },
  { id: "top", group: "catalogue", label: "Best selling products", fn: "report_top_products", dates: true, extra: { p_limit: 50 }, note: "By revenue, with units, orders and returned units." },
  { id: "category", group: "catalogue", label: "Sales by category", fn: "report_category_sales", dates: true, note: "Units and revenue per category." },
  { id: "options", group: "catalogue", label: "Sizes & options sold", fn: "report_variant_options", dates: true, note: "Which sizes and colours sell best." },
  { id: "inventory", group: "catalogue", label: "Stock & cover", fn: "report_inventory", dates: false, note: "Stock value, 30d velocity and days of cover." },
  { id: "inventory_low", group: "catalogue", label: "Low stock only", fn: "report_inventory", dates: false, extra: { p_only_low: true }, note: "Items at or below low stock threshold." },
  { id: "payments", group: "orders", label: "Payments", fn: "report_payments", dates: true, note: "By method and status, refunds, failure rate and attention items." },
  { id: "fulfilment", group: "orders", label: "Fulfilment funnel", fn: "report_fulfilment", dates: true, note: "Placed to delivered speed and overdue orders." },
  { id: "geo", group: "orders", label: "States & cities", fn: "report_geo", dates: true, note: "Order volume and revenue by state and city." },
  { id: "time", group: "orders", label: "Busy days & hours", fn: "report_time_patterns", dates: true, note: "Orders by weekday and hour (IST)." },
  { id: "returns", group: "orders", label: "Returns", fn: "report_returns", dates: true, note: "Return rate, reasons and most returned products." },
  { id: "customers", group: "customers", label: "Top customers", fn: "report_customers", dates: true, note: "Top buyers, new vs returning, sign ups and guest share." },
  { id: "coupons", group: "customers", label: "Coupons", fn: "report_coupons", dates: true, note: "Discount given and order value per promo code." },
  { id: "cohorts", group: "customers", label: "Customer cohorts", fn: "report_cohorts", dates: false, extra: { p_months: 12 }, note: "Retention cohorts by month since first purchase." }
];

const isRows = (v: unknown): v is Json[] => Array.isArray(v) && v.every((x) => x && typeof x === "object" && !Array.isArray(x));
const label = (k: string) => k.replace(/_/g, " ");
const show = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

function Table({ rows }: { rows: Json[] }) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return (
    <SimpleTable
      head={cols.map(label)}
      rows={rows.map((r) => cols.map((c) => <span key={c} className="tabular whitespace-nowrap">{show(r[c])}</span>))}
      empty="No data for this period."
    />
  );
}

export default function AdminReportsPage() {
  const [group, setGroup] = useState<ReportCategory>("sales");
  const [id, setId] = useState(REPORTS[0].id);
  const [from, setFrom] = useState(() => new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [gstReloadNonce, setGstReloadNonce] = useState(0);

  const def = REPORTS.find((r) => r.id === id) ?? REPORTS[0];
  const groupReports = useMemo(() => REPORTS.filter((r) => r.group === group), [group]);

  const run = useCallback(async () => {
    if (def.id === "gst") {
      setGstReloadNonce((n) => n + 1);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const args: Record<string, unknown> = { ...(def.extra ?? {}) };
      if (def.dates) {
        args.p_from = new Date(`${from}T00:00:00+05:30`).toISOString();
        args.p_to = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
      }
      setData(await rpc(def.fn, args));
    } catch (e) {
      setError((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [def, from, to]);

  useEffect(() => {
    void run();
  }, [run]);

  const selectGroup = (nextGroup: ReportCategory) => {
    setGroup(nextGroup);
    const first = REPORTS.find((r) => r.group === nextGroup);
    if (first) setId(first.id);
  };

  const csv = () => {
    const rows = isRows(data) ? data : data && typeof data === "object" ? Object.values(data).find(isRows) : null;
    if (rows) downloadText(`${def.id}-${from}-to-${to}.csv`, toCsv(rows));
  };

  const chartNode = useMemo(() => {
    if (!isRows(data) || data.length === 0) return null;

    if (def.fn === "report_sales") {
      const pts: TrendPoint[] = data.map((r) => ({
        label: String(r.period ?? ""),
        revenueInr: Number(r.total_inr ?? 0),
        netInr: Number(r.net_inr ?? 0),
        orders: Number(r.orders ?? 0),
        units: Number(r.units ?? 0)
      }));
      return (
        <ChartCard title={`${def.label} — Visual Trend`} subtitle={def.note}>
          <AreaTrendChart data={pts} mode="revenue" />
        </ChartCard>
      );
    }

    if (def.fn === "report_time_patterns") {
      const cells = data.map((r) => ({
        weekday_1_mon: Number(r.weekday_1_mon ?? 1),
        hour_ist: Number(r.hour_ist ?? 0),
        orders: Number(r.orders ?? 0),
        revenue_inr: Number(r.revenue_inr ?? 0)
      }));
      return (
        <ChartCard title="Peak Ordering Windows (IST)" subtitle={def.note}>
          <TimePatternHeatmap cells={cells} />
        </ChartCard>
      );
    }

    if (def.id === "top" || def.id === "category" || def.id === "geo" || def.id === "coupons") {
      const bars: BarItem[] = data.slice(0, 10).map((r, i) => {
        const val = Number(r.revenue_inr ?? r.order_value_inr ?? r.discount_given_inr ?? r.orders ?? 0);
        const name =
          String(
            r.name ??
              r.category_id ??
              r.code ??
              (`${r.city || ""} ${r.state || ""}`.trim() || `Row ${i + 1}`)
          );
        return {
          id: `${i}-${name}`,
          label: name,
          value: val,
          displayValue: inr(val),
          meta: r.units !== undefined ? `${r.units} units` : r.orders !== undefined ? `${r.orders} orders` : undefined
        };
      });
      return (
        <ChartCard title={`${def.label} — Chart`} subtitle={def.note}>
          <HorizontalBarsChart items={bars} />
        </ChartCard>
      );
    }

    return null;
  }, [data, def]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Reports & CSV Exports"
        lede="Visual charts and downloadable CSV sheets for GST filing, inventory cover and sales performance."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Reports" }]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
              onClick={() => void run()}
              disabled={loading}
            >
              <RefreshCw className={classNames("size-3.5", loading && "animate-spin")} aria-hidden />
              Refresh
            </Button>
            {def.id !== "gst" && (
              <Button size="sm" className="rounded-full" onClick={csv} disabled={!data || loading}>
                Export CSV
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Report category">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              onClick={() => selectGroup(g.id)}
              className={classNames(
                "h-8 rounded-full px-3.5 text-caption font-semibold transition-colors",
                group === g.id ? "bg-ink text-page" : "bg-subtle/75 text-ink-soft hover:bg-subtle hover:text-ink"
              )}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {groupReports.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setId(r.id)}
              className={classNames(
                "h-8 rounded-xl px-3 text-caption font-medium transition-colors",
                id === r.id
                  ? "bg-primary/10 font-semibold text-primary ring-1 ring-primary/25"
                  : "bg-subtle/45 text-muted hover:bg-subtle hover:text-ink"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line/60 pt-3">
          <p className="text-caption text-muted">{def.note}</p>
          <div className="grid grid-cols-2 gap-3 sm:w-auto">
            <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} disabled={!def.dates} />
            <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} disabled={!def.dates} />
          </div>
        </div>
      </div>

      {def.id === "gst" ? (
        <GstReportPanel from={from} to={to} reloadNonce={gstReloadNonce} />
      ) : (
        <>
          {error && <ErrorLine message={error} onRetry={run} />}
          {loading && <Loading what={`Loading ${def.label}`} />}

          {!loading && data !== null && (
            <>
              {chartNode}
              {isRows(data) ? (
                <div className="rounded-2xl border border-line/70 bg-surface p-3">
                  <Table rows={data} />
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {Object.entries(data as Json).map(([key, value]) => (
                    <Section key={key} title={label(key)}>
                      {isRows(value) ? (
                        <Table rows={value} />
                      ) : value && typeof value === "object" ? (
                        <dl className="grid gap-2 text-body-sm sm:grid-cols-2">
                          {Object.entries(value as Json).map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-4 rounded-xl bg-surface px-3 py-2">
                              <dt className="text-muted">{label(k)}</dt>
                              <dd className="tabular font-medium">{show(v)}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="tabular text-h3 font-bold">{show(value) || "—"}</p>
                      )}
                    </Section>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
