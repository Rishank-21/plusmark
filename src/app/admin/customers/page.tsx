"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Download, LayoutGrid, List, ShieldBan, ShieldCheck, UserCheck } from "lucide-react";
import {
  AreaTrendChart,
  CHART_PALETTE,
  ChartCard,
  DonutChart,
  HorizontalBarsChart,
  type BarItem,
  type TrendPoint
} from "@/components/admin/AdminCharts";
import { AdminPageHeader, StatStrip } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, Pill } from "@/components/admin/kit";
import { Button } from "@/components/ui/Button";
import { downloadText, inr, rpc, toCsv, when, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { useToast } from "@/state/toast";

interface CustomerRow {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: string;
  blocked: boolean;
  marketing_opt_in: boolean;
  created_at: string;
  orders: number;
  lifetime_value_inr: number;
  last_order_at: string | null;
}

interface ReportCustomersRes {
  top_customers: {
    customer_key: string;
    email: string;
    phone: string | null;
    name: string | null;
    registered: boolean;
    orders: number;
    spend_inr: number;
    avg_order_inr: number;
    last_order_at: string;
  }[];
  new_vs_returning: {
    new_customers: number;
    returning_customers: number;
  };
  signups: number;
  guest_order_share_pct: number | null;
}

type SegmentFilter = "all" | "repeat" | "one_order" | "zero_orders" | "blocked" | "admins";

const PAGE = 25;

function initials(name?: string | null, email?: string | null): string {
  const src = (name || email || "?").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function AdminCustomersPage() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<SegmentFilter>("all");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [showCharts, setShowCharts] = useState(true);
  const [reportDays, setReportDays] = useState<30 | 90 | 365>(90);
  const [page, setPage] = useState(0);

  const [data, setData] = useState<{ total: number; rows: CustomerRow[] } | null>(null);
  const [analyticsRows, setAnalyticsRows] = useState<CustomerRow[]>([]);
  const [repData, setRepData] = useState<ReportCustomersRes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [search, segment]);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      rpc<{ total: number; rows: CustomerRow[] }>("admin_list_customers", {
        p_search: search || null,
        p_limit: segment === "all" ? PAGE : 200,
        p_offset: segment === "all" ? page * PAGE : 0
      })
        .then((r) => {
          if (!alive) return;
          setData(r);
          setError(null);
        })
        .catch((e: Error) => alive && setError(e.message));
    }, 220);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [search, page, segment, nonce]);

  useEffect(() => {
    let alive = true;
    const fromIso = new Date(Date.now() - reportDays * 86_400_000).toISOString();
    const toIso = new Date().toISOString();
    Promise.all([
      rpc<{ total: number; rows: CustomerRow[] }>("admin_list_customers", {
        p_search: null,
        p_limit: 200,
        p_offset: 0
      }).catch(() => ({ total: 0, rows: [] as CustomerRow[] })),
      rpc<ReportCustomersRes>("report_customers", {
        p_from: fromIso,
        p_to: toIso,
        p_limit: 12
      }).catch(() => null)
    ]).then(([allSample, rep]) => {
      if (!alive) return;
      setAnalyticsRows(allSample.rows ?? []);
      setRepData(rep);
    });
    return () => {
      alive = false;
    };
  }, [reportDays, nonce]);

  const summary = useMemo(() => {
    const sample = analyticsRows;
    const repeatCount = sample.filter((c) => Number(c.orders) >= 2).length;
    const oneOrderCount = sample.filter((c) => Number(c.orders) === 1).length;
    const zeroOrderCount = sample.filter((c) => Number(c.orders) <= 0).length;
    const blockedCount = sample.filter((c) => c.blocked).length;
    const adminCount = sample.filter((c) => c.role === "admin").length;
    const sampleLtv = sample.reduce((sum, c) => sum + Number(c.lifetime_value_inr || 0), 0);
    const marketingCount = sample.filter((c) => c.marketing_opt_in).length;
    return {
      repeatCount,
      oneOrderCount,
      zeroOrderCount,
      blockedCount,
      adminCount,
      sampleLtv,
      marketingCount
    };
  }, [analyticsRows]);

  const signupTrend: TrendPoint[] = useMemo(() => {
    const monthBuckets = new Map<string, { signups: number; ltv: number }>();
    for (const c of analyticsRows) {
      if (!c.created_at) continue;
      const dt = new Date(c.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const cur = monthBuckets.get(key) ?? { signups: 0, ltv: 0 };
      cur.signups += 1;
      cur.ltv += Number(c.lifetime_value_inr || 0);
      monthBuckets.set(key, cur);
    }
    return Array.from(monthBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([ym, v]) => {
        const [yr, mo] = ym.split("-");
        const d = new Date(Number(yr), Number(mo) - 1, 1);
        return {
          label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
          orders: v.signups,
          revenueInr: Math.round(v.ltv)
        };
      });
  }, [analyticsRows]);

  const topSpenderBars: BarItem[] = useMemo(() => {
    const fromReport = repData?.top_customers ?? [];
    if (fromReport.length > 0) {
      return fromReport.slice(0, 8).map((tc, i) => ({
        id: tc.customer_key || String(i),
        label: tc.name || tc.email,
        value: Number(tc.spend_inr || 0),
        displayValue: inr(tc.spend_inr || 0),
        meta: `${tc.orders} orders · ${tc.registered ? "Registered" : "Guest"}`
      }));
    }
    return analyticsRows
      .filter((c) => Number(c.lifetime_value_inr) > 0)
      .sort((a, b) => Number(b.lifetime_value_inr) - Number(a.lifetime_value_inr))
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        label: c.full_name || c.email,
        value: Number(c.lifetime_value_inr),
        displayValue: inr(c.lifetime_value_inr),
        meta: `${c.orders} orders`
      }));
  }, [analyticsRows, repData?.top_customers]);

  const visibleRows = useMemo(() => {
    const base = data?.rows ?? [];
    if (segment === "all") return base;
    return base.filter((c) => {
      if (segment === "repeat") return Number(c.orders) >= 2;
      if (segment === "one_order") return Number(c.orders) === 1;
      if (segment === "zero_orders") return Number(c.orders) <= 0;
      if (segment === "blocked") return Boolean(c.blocked);
      if (segment === "admins") return c.role === "admin";
      return true;
    });
  }, [data?.rows, segment]);

  const block = async (c: CustomerRow) => {
    try {
      await rpc("admin_set_customer_blocked", { p_user_id: c.id, p_blocked: !c.blocked });
      toast.push(
        c.blocked ? "Customer unblocked." : "Customer blocked from ordering and reviewing.",
        "success"
      );
      setNonce((n) => n + 1);
    } catch (e) {
      toast.push((e as Error).message, "error");
    }
  };

  const exportAll = async () => {
    const all: Json[] = [];
    for (let o = 0; o < 5000; o += 200) {
      const r = await rpc<{ total: number; rows: Json[] }>("admin_list_customers", {
        p_search: search || null,
        p_limit: 200,
        p_offset: o
      });
      all.push(...r.rows);
      if (all.length >= r.total) break;
    }
    downloadText("customers.csv", toCsv(all));
  };

  const pages = segment === "all" ? Math.max(1, Math.ceil((data?.total ?? 0) / PAGE)) : 1;

  return (
    <>
      <AdminPageHeader
        title="Customers & Users"
        lede="Analyze buyer loyalty, repeat spend, registration trends, and individual account activity."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Customers" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-subtle p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={classNames(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
                  viewMode === "list" ? "bg-ink text-page" : "text-muted hover:text-ink"
                )}
              >
                <List className="size-3.5" aria-hidden />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={classNames(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
                  viewMode === "cards" ? "bg-ink text-page" : "text-muted hover:text-ink"
                )}
              >
                <LayoutGrid className="size-3.5" aria-hidden />
                Cards
              </button>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setShowCharts((v) => !v)}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <BarChart3 className="size-3.5" aria-hidden />
              {showCharts ? "Hide graphs" : "Show graphs"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
              onClick={() => void exportAll().catch((e: Error) => setError(e.message))}
            >
              <Download className="size-3.5" aria-hidden />
              Export CSV
            </Button>
          </div>
        }
      />

      {data && (
        <div className="mb-5 flex flex-col gap-4">
          <StatStrip
            items={[
              {
                label: "Registered users",
                value: data.total.toLocaleString("en-IN"),
                note: `${summary.adminCount} admin · ${summary.blockedCount} blocked`
              },
              {
                label: `New signups (${reportDays}d)`,
                value: String(repData?.signups ?? analyticsRows.length),
                note: "Accounts created"
              },
              {
                label: "Repeat buyers",
                value: String(summary.repeatCount),
                note: `${summary.oneOrderCount} single-order buyers`
              },
              {
                label: `Returning (${reportDays}d)`,
                value: String(repData?.new_vs_returning.returning_customers ?? 0),
                note: `${repData?.new_vs_returning.new_customers ?? 0} first-time buyers`
              },
              {
                label: "Guest checkout share",
                value: repData?.guest_order_share_pct != null ? `${repData.guest_order_share_pct}%` : "—",
                note: `Orders in last ${reportDays}d`
              },
              {
                label: "Buyer lifetime value",
                value: inr(summary.sampleLtv),
                note: `${summary.marketingCount} opted in to emails`
              }
            ]}
          />

          {showCharts && (
            <div className="grid gap-4 lg:grid-cols-3">
              <ChartCard
                title="Buyer Loyalty Segments"
                subtitle="Registered user purchase depth"
                kpis={[
                  { label: "Repeat", value: String(summary.repeatCount), tone: "good" },
                  { label: "1 Order", value: String(summary.oneOrderCount) }
                ]}
              >
                <DonutChart
                  centerTitle="Users"
                  centerValue={String(analyticsRows.length)}
                  emptyLabel="No registered users yet."
                  slices={[
                    { id: "repeat", label: "Repeat Buyers (2+)", value: summary.repeatCount, color: CHART_PALETTE[0] },
                    { id: "single", label: "1 Completed Order", value: summary.oneOrderCount, color: CHART_PALETTE[1] },
                    { id: "none", label: "Browse / 0 Orders", value: summary.zeroOrderCount, color: CHART_PALETTE[7] }
                  ]}
                />
              </ChartCard>

              <ChartCard
                title={`Top Buyers (${reportDays}D)`}
                subtitle="Net lifetime spend across registered & guest orders"
                action={
                  <div className="inline-flex rounded-full bg-subtle p-0.5 text-[0.6875rem]">
                    {([30, 90, 365] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setReportDays(d)}
                        className={classNames(
                          "rounded-full px-2 py-0.5 font-semibold transition-colors",
                          reportDays === d ? "bg-surface text-ink shadow-2xs" : "text-muted hover:text-ink"
                        )}
                      >
                        {d === 365 ? "12M" : `${d}D`}
                      </button>
                    ))}
                  </div>
                }
              >
                <HorizontalBarsChart
                  items={topSpenderBars}
                  emptyLabel="Completed buyer orders will appear here."
                />
              </ChartCard>

              <ChartCard
                title="Monthly User Signups"
                subtitle="New account registrations by month"
              >
                <AreaTrendChart
                  data={signupTrend}
                  mode="orders"
                  emptyLabel="No user signups recorded yet."
                />
              </ChartCard>
            </div>
          )}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="User segment filter">
          {(
            [
              ["all", "All users", data?.total ?? analyticsRows.length],
              ["repeat", "Repeat buyers (2+)", summary.repeatCount],
              ["one_order", "1 order", summary.oneOrderCount],
              ["zero_orders", "No orders yet", summary.zeroOrderCount],
              ["admins", "Admins", summary.adminCount],
              ["blocked", "Blocked", summary.blockedCount]
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSegment(key)}
              className={classNames(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
                segment === key ? "bg-ink text-page" : "bg-subtle/75 text-ink-soft hover:bg-subtle hover:text-ink"
              )}
            >
              <span>{label}</span>
              <span className={classNames("tabular text-[0.6875rem]", segment === key ? "text-page/80" : "text-muted")}>
                {count}
              </span>
            </button>
          ))}
        </div>
        <div className="max-w-md">
          <Input
            label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, email or phone"
          />
        </div>
      </div>

      {error && <ErrorLine message={error} />}

      {!data ? (
        <Loading what="Loading customers" />
      ) : visibleRows.length === 0 ? (
        <div className="rounded-2xl bg-subtle/45 py-12 text-center">
          <p className="text-body font-medium text-ink">No matching users found</p>
        </div>
      ) : viewMode === "cards" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleRows.map((c) => {
            const aov = Number(c.orders) > 0 ? Number(c.lifetime_value_inr || 0) / Number(c.orders) : 0;
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-line/70 bg-surface p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--pm-paper-tint)] text-caption font-bold text-[var(--pm-paper-ink)]">
                      {initials(c.full_name, c.email)}
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={`/admin/customers/${c.id}`}
                        className="block truncate font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {c.full_name || c.email}
                      </Link>
                      <p className="truncate text-caption text-muted">{c.email}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {c.role === "admin" && <Pill tone="blue">Admin</Pill>}
                    {c.blocked && <Pill tone="red">Blocked</Pill>}
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-2 rounded-xl bg-subtle/50 p-2.5 text-center">
                  <div>
                    <dt className="text-[0.625rem] uppercase tracking-[0.06em] text-muted">Orders</dt>
                    <dd className="tabular text-body-sm font-bold text-ink">{c.orders}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.625rem] uppercase tracking-[0.06em] text-muted">Lifetime</dt>
                    <dd className="tabular text-body-sm font-bold text-ink">{inr(c.lifetime_value_inr)}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.625rem] uppercase tracking-[0.06em] text-muted">Avg Order</dt>
                    <dd className="tabular text-body-sm font-bold text-ink">{aov > 0 ? inr(aov) : "—"}</dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[0.75rem] text-muted">
                  <span>{c.phone || "No phone"}</span>
                  <span>Joined {when(c.created_at)}</span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-2.5">
                  <Link
                    href={`/admin/customers/${c.id}`}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-subtle px-3 text-caption font-semibold text-ink hover:bg-hair"
                  >
                    <UserCheck className="size-3.5" aria-hidden />
                    View analytics
                  </Link>
                  {c.role !== "admin" && (
                    <Button size="sm" variant="quiet" className="rounded-full" onClick={() => void block(c)}>
                      {c.blocked ? (
                        <>
                          <ShieldCheck className="size-3.5" aria-hidden /> Unblock
                        </>
                      ) : (
                        <>
                          <ShieldBan className="size-3.5" aria-hidden /> Block
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-subtle/50 p-3">
          <div className="overflow-x-auto rounded-xl bg-surface">
            <table className="w-full min-w-[54rem] border-collapse text-left text-body-sm">
              <thead>
                <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                  <th className="px-3 py-3">User</th>
                  <th className="px-3 py-3">Phone</th>
                  <th className="px-3 py-3">Orders</th>
                  <th className="px-3 py-3">Lifetime Value</th>
                  <th className="px-3 py-3">Avg Order</th>
                  <th className="px-3 py-3">Last Order</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {visibleRows.map((c) => {
                  const aov = Number(c.orders) > 0 ? Number(c.lifetime_value_inr || 0) / Number(c.orders) : 0;
                  return (
                    <tr key={c.id} className="transition-colors hover:bg-subtle/40">
                      <td className="px-3 py-3 align-middle">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--pm-paper-tint)] text-caption font-bold text-[var(--pm-paper-ink)]">
                            {initials(c.full_name, c.email)}
                          </span>
                          <div className="min-w-0">
                            <Link
                              href={`/admin/customers/${c.id}`}
                              className="font-semibold text-ink hover:text-primary hover:underline"
                            >
                              {c.full_name || c.email}
                            </Link>
                            <div className="truncate text-caption text-muted">{c.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 align-middle text-caption text-ink-soft">{c.phone ?? "—"}</td>

                      <td className="tabular px-3 py-3 align-middle font-semibold text-ink">
                        <Pill tone={Number(c.orders) >= 2 ? "green" : Number(c.orders) === 1 ? "blue" : "neutral"}>
                          {c.orders}
                        </Pill>
                      </td>

                      <td className="tabular px-3 py-3 align-middle font-semibold text-ink">
                        {inr(c.lifetime_value_inr)}
                      </td>

                      <td className="tabular px-3 py-3 align-middle text-caption text-ink-soft">
                        {aov > 0 ? inr(aov) : "—"}
                      </td>

                      <td className="px-3 py-3 align-middle text-caption text-muted">
                        <div>{c.last_order_at ? when(c.last_order_at) : "—"}</div>
                        <div className="text-[0.6875rem]">Joined {when(c.created_at)}</div>
                      </td>

                      <td className="px-3 py-3 align-middle">
                        <div className="flex flex-wrap gap-1">
                          {c.role === "admin" && <Pill tone="blue">Admin</Pill>}
                          {c.blocked ? (
                            <Pill tone="red">Blocked</Pill>
                          ) : (
                            <Pill tone="green">Active</Pill>
                          )}
                          {c.marketing_opt_in && <Pill>Emails on</Pill>}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right align-middle">
                        <div className="flex justify-end gap-1.5">
                          <Link
                            href={`/admin/customers/${c.id}`}
                            className="inline-flex h-8 items-center rounded-full bg-subtle px-3 text-caption font-semibold text-ink hover:bg-hair"
                          >
                            Details
                          </Link>
                          {c.role !== "admin" && (
                            <Button size="sm" variant="quiet" className="rounded-full" onClick={() => void block(c)}>
                              {c.blocked ? "Unblock" : "Block"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-2 pt-3 text-body-sm">
            <span className="text-muted">
              Showing {visibleRows.length} of {data.total.toLocaleString("en-IN")} users
            </span>
            {segment === "all" && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <span>
                  Page {page + 1} of {pages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-full !border-0 !bg-surface !text-ink hover:!bg-hair"
                  disabled={page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
