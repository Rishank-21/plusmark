"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Heart,
  Monitor,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tablet,
  TrendingUp,
  User,
  Users
} from "lucide-react";
import {
  CHART_PALETTE,
  ChartCard,
  FunnelChart,
  HorizontalBarsChart,
  type BarItem
} from "@/components/admin/AdminCharts";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { ErrorLine, Loading, Pill, SimpleTable } from "@/components/admin/kit";
import { inr, rpc } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { productPath } from "@/lib/product-urls";

type WindowKey = "15m" | "24h" | "7d" | "30d";
type TabKey = "overview" | "trending" | "carts";
type SeriesMetric = "visitors" | "page_views" | "product_views" | "add_to_cart" | "orders";

const WINDOW_OPTIONS: { id: WindowKey; label: string }[] = [
  { id: "15m", label: "15M" },
  { id: "24h", label: "24H" },
  { id: "7d", label: "7D" },
  { id: "30d", label: "30D" }
];

const METRIC_OPTIONS: { id: SeriesMetric; label: string; color: string }[] = [
  { id: "visitors", label: "Visitors", color: "#0f766e" },
  { id: "page_views", label: "Page views", color: "#1d4ed8" },
  { id: "product_views", label: "Product views", color: "#7c3aed" },
  { id: "add_to_cart", label: "Add to cart", color: "#d97706" },
  { id: "orders", label: "Orders", color: "#059669" }
];

interface LiveOverview {
  total_registered_users: number;
  new_users_window: number;
  new_users_24h: number;
  live_visitors_15m: number;
  live_logged_in_15m: number;
  unique_visitors_window: number;
  logged_in_visitors_window: number;
  guest_visitors_window: number;
  page_views_window: number;
  product_views_window: number;
  add_to_cart_events_window: number;
  checkout_starts_window: number;
  orders_window: number;
  revenue_window_inr: number;
  active_user_carts_count: number;
  active_guest_carts_count: number;
  active_cart_value_inr: number;
  total_wishlist_saves: number;
}

interface TrafficBucket {
  label: string;
  visitors: number;
  page_views: number;
  product_views: number;
  add_to_cart: number;
  orders: number;
}

interface TrendingRow {
  product_slug: string;
  name: string;
  views: number;
  unique_viewers: number;
  add_to_cart: number;
  active_carts: number;
  wishlists: number;
  purchased_units: number;
  revenue_inr: number;
  trend_score: number;
}

interface PurchasedRow {
  product_slug: string;
  name: string;
  units: number;
  orders: number;
  revenue_inr: number;
}

interface MostCartedRow {
  product_slug: string;
  name: string;
  user_carts: number;
  guest_carts: number;
  total_carts: number;
  total_qty: number;
  cart_value_inr: number;
  wishlist_count: number;
}

interface WishlistRow {
  product_slug: string;
  name: string;
  saves: number;
}

interface ActiveCartItem {
  product_slug: string;
  name: string;
  variant_label: string;
  colour: string | null;
  sku: string | null;
  quantity: number;
  unit_price_inr: number | null;
  line_total_inr: number;
  in_stock: boolean;
}

interface ActiveCartRow {
  cart_key: string;
  kind: "user" | "guest";
  user_id: string | null;
  display_name: string;
  email: string | null;
  phone: string | null;
  coupon_code: string | null;
  updated_at: string;
  item_count: number;
  total_qty: number;
  cart_value_inr: number;
  items: ActiveCartItem[];
}

interface ActivityEvent {
  event_type: "page_view" | "product_view" | "add_to_cart" | "begin_checkout";
  kind: "user" | "guest";
  actor: string;
  product_slug: string | null;
  product_name: string | null;
  path: string | null;
  quantity: number | null;
  device: string | null;
  created_at: string;
}

interface LiveStatsPayload {
  window: WindowKey;
  generated_at: string;
  overview: LiveOverview;
  traffic_series: TrafficBucket[];
  funnel: {
    visitors: number;
    product_views: number;
    add_to_cart: number;
    checkout_starts: number;
    orders: number;
  };
  devices: { device: string; visitors: number }[];
  referrers: { source: string; visitors: number }[];
  top_pages: { path: string; views: number; visitors: number }[];
  trending_products: TrendingRow[];
  top_purchased_products: PurchasedRow[];
  most_carted_products: MostCartedRow[];
  most_wishlisted_products: WishlistRow[];
  active_carts: ActiveCartRow[];
  recent_activity: ActivityEvent[];
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "Asia/Kolkata"
    });
  } catch {
    return iso;
  }
}

function eventLabel(ev: ActivityEvent): { verb: string; tone: "neutral" | "blue" | "amber" | "green" } {
  if (ev.event_type === "product_view") return { verb: "viewed product", tone: "blue" };
  if (ev.event_type === "add_to_cart") return { verb: `added${ev.quantity && ev.quantity > 1 ? ` ×${ev.quantity}` : ""} to cart`, tone: "amber" };
  if (ev.event_type === "begin_checkout") return { verb: "started checkout", tone: "green" };
  return { verb: "visited", tone: "neutral" };
}

function MiniTrafficChart({ data, metric }: { data: TrafficBucket[]; metric: SeriesMetric }) {
  const color = METRIC_OPTIONS.find((m) => m.id === metric)?.color ?? "#0f766e";
  if (!data.length) {
    return (
      <div className="flex min-h-[12rem] items-center justify-center rounded-xl border border-dashed border-line bg-subtle/25 px-4 py-8 text-center text-body-sm text-muted">
        No traffic recorded in this time window yet. Visits, views &amp; cart events appear live as shoppers browse.
      </div>
    );
  }
  const maxVal = Math.max(1, ...data.map((d) => Number(d[metric] ?? 0)));
  const W = 680;
  const H = 190;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const stepX = data.length > 1 ? plotW / data.length : plotW;
  const barW = Math.max(4, Math.min(28, stepX * 0.62));
  const labelEvery = Math.max(1, Math.ceil(data.length / 8));

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[22rem]" role="img" aria-label={`Traffic trend for ${metric}`}>
        {[0, 0.5, 1].map((tick) => {
          const y = padT + plotH - tick * plotH;
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity="0.55">
                {Math.round(tick * maxVal)}
              </text>
            </g>
          );
        })}
        {data.map((pt, idx) => {
          const val = Number(pt[metric] ?? 0);
          const barH = Math.max(val > 0 ? 3 : 0, (val / maxVal) * plotH);
          const x = padL + idx * stepX + (stepX - barW) / 2;
          const y = padT + plotH - barH;
          return (
            <g key={`${pt.label}-${idx}`}>
              <rect x={x} y={y} width={barW} height={barH} rx="4" fill={color} fillOpacity={val > 0 ? 0.88 : 0.12}>
                <title>{`${pt.label}: ${val}`}</title>
              </rect>
              {idx % labelEvery === 0 && (
                <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.6">
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function KpiTile({
  label,
  value,
  sub,
  icon: Icon,
  live = false
}: {
  label: string;
  value: string;
  sub: string;
  icon: typeof Activity;
  live?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface p-3.5 shadow-[0_1px_4px_rgba(12,74,110,0.04)] sm:p-4">
      <div className="flex items-center justify-between gap-2 text-caption text-muted">
        <span className="truncate font-medium">{label}</span>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--pm-paper-soft)]/80 text-ink">
          <Icon className="size-3.5" aria-hidden />
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-2">
        {live && (
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
        )}
        <p className="tabular truncate font-display text-h3 font-extrabold text-ink sm:text-[1.5rem]">{value}</p>
      </div>
      <p className="truncate text-[0.6875rem] text-muted sm:text-caption">{sub}</p>
    </div>
  );
}

export function LiveStatsClient() {
  const [win, setWin] = useState<WindowKey>("7d");
  const [tab, setTab] = useState<TabKey>("overview");
  const [metric, setMetric] = useState<SeriesMetric>("visitors");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [cartFilter, setCartFilter] = useState<"all" | "user" | "guest">("all");
  const [cartQuery, setCartQuery] = useState("");
  const [openCartKeys, setOpenCartKeys] = useState<Record<string, boolean>>({});
  const [data, setData] = useState<LiveStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await rpc<LiveStatsPayload>("admin_live_stats", { p_window: win });
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load live store analytics.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [win]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void load(true);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, load]);

  const filteredCarts = useMemo(() => {
    const rows = data?.active_carts ?? [];
    const q = cartQuery.trim().toLowerCase();
    return rows.filter((c) => {
      if (cartFilter !== "all" && c.kind !== cartFilter) return false;
      if (!q) return true;
      const inMeta =
        c.display_name.toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q);
      const inItems = c.items.some(
        (it) =>
          it.name.toLowerCase().includes(q) ||
          it.product_slug.toLowerCase().includes(q) ||
          (it.sku ?? "").toLowerCase().includes(q)
      );
      return inMeta || inItems;
    });
  }, [data?.active_carts, cartFilter, cartQuery]);

  const toggleCart = (key: string) => {
    setOpenCartKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const ov = data?.overview;
  const totalCarts = (ov?.active_user_carts_count ?? 0) + (ov?.active_guest_carts_count ?? 0);
  const addRate =
    ov && ov.product_views_window > 0
      ? ((ov.add_to_cart_events_window / ov.product_views_window) * 100).toFixed(1)
      : "0.0";

  const deviceBars: BarItem[] = (data?.devices ?? []).map((d, i) => ({
    id: d.device,
    label: d.device.charAt(0).toUpperCase() + d.device.slice(1),
    value: d.visitors,
    displayValue: String(d.visitors),
    color: CHART_PALETTE[i % CHART_PALETTE.length]
  }));

  const referrerBars: BarItem[] = (data?.referrers ?? []).map((r, i) => ({
    id: r.source,
    label: r.source,
    value: r.visitors,
    displayValue: String(r.visitors),
    color: CHART_PALETTE[(i + 1) % CHART_PALETTE.length]
  }));

  const purchasedBars: BarItem[] = (data?.top_purchased_products ?? []).slice(0, 8).map((p, i) => ({
    id: p.product_slug,
    label: p.name,
    value: Number(p.revenue_inr ?? 0),
    displayValue: `${inr(p.revenue_inr)} · ${p.units} qty`,
    color: CHART_PALETTE[i % CHART_PALETTE.length]
  }));

  const cartedBars: BarItem[] = (data?.most_carted_products ?? []).slice(0, 8).map((p, i) => ({
    id: p.product_slug,
    label: p.name,
    value: p.total_carts,
    displayValue: `${p.total_carts} carts (${p.total_qty} qty)`,
    color: CHART_PALETTE[(i + 2) % CHART_PALETTE.length]
  }));

  const maxTrendScore = Math.max(1, ...(data?.trending_products ?? []).map((t) => t.trend_score));

  return (
    <div className="flex flex-col gap-5 pb-10">
      <AdminPageHeader
        title="Live Store & Carts"
        lede="Real-time traffic, active users vs guests, trending boards, purchases, and every active shopping cart."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Live Store & Carts" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-full border border-line bg-surface p-0.5">
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWin(opt.id)}
                  className={classNames(
                    "rounded-full px-3 py-1 text-caption font-semibold transition-colors",
                    win === opt.id ? "bg-ink text-page" : "text-muted hover:text-ink"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={classNames(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-caption font-semibold transition-colors",
                autoRefresh
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-line bg-surface text-muted hover:text-ink"
              )}
            >
              <span
                className={classNames("size-2 rounded-full", autoRefresh ? "bg-emerald-500" : "bg-muted/40")}
                aria-hidden
              />
              {autoRefresh ? "Auto 30s" : "Paused"}
            </button>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-caption font-semibold text-ink hover:bg-subtle disabled:opacity-60"
            >
              <RefreshCw className={classNames("size-3.5", refreshing && "animate-spin")} aria-hidden />
              Refresh
            </button>
          </div>
        }
      />

      {error && <ErrorLine message={error} onRetry={() => void load(false)} />}

      {loading && !data ? (
        <Loading what="Loading live store traffic, trending products & active carts" />
      ) : ov ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <KpiTile
              label="Live Now (15m)"
              value={String(ov.live_visitors_15m)}
              sub={`${ov.live_logged_in_15m} signed-in · ${Math.max(0, ov.live_visitors_15m - ov.live_logged_in_15m)} guest`}
              icon={Activity}
              live
            />
            <KpiTile
              label="Total Users"
              value={ov.total_registered_users.toLocaleString("en-IN")}
              sub={`+${ov.new_users_24h} today · +${ov.new_users_window} (${win.toUpperCase()})`}
              icon={Users}
            />
            <KpiTile
              label="Site Traffic"
              value={ov.page_views_window.toLocaleString("en-IN")}
              sub={`${ov.unique_visitors_window} unique (${ov.logged_in_visitors_window}u / ${ov.guest_visitors_window}g)`}
              icon={TrendingUp}
            />
            <KpiTile
              label="Product Views"
              value={ov.product_views_window.toLocaleString("en-IN")}
              sub={`${ov.add_to_cart_events_window} add-to-cart (${addRate}%)`}
              icon={Eye}
            />
            <KpiTile
              label="Active Carts"
              value={String(totalCarts)}
              sub={`${ov.active_user_carts_count}u / ${ov.active_guest_carts_count}g · ${inr(ov.active_cart_value_inr)}`}
              icon={ShoppingCart}
            />
            <KpiTile
              label={`Purchased (${win.toUpperCase()})`}
              value={String(ov.orders_window)}
              sub={`${inr(ov.revenue_window_inr)} · ${ov.total_wishlist_saves} saved`}
              icon={ShoppingBag}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Live stats sections">
              {(
                [
                  { id: "overview", label: "Overview & Traffic", icon: Activity },
                  { id: "trending", label: `Trending & Purchased (${data.trending_products.length})`, icon: Flame },
                  { id: "carts", label: `Carts & Most Added (${totalCarts})`, icon: ShoppingCart }
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    onClick={() => setTab(item.id)}
                    className={classNames(
                      "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-caption font-semibold transition-colors",
                      tab === item.id
                        ? "bg-ink text-page shadow-sm"
                        : "bg-subtle/70 text-ink hover:bg-subtle"
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[0.6875rem] text-muted">Updated {formatClock(data.generated_at)} IST</p>
          </div>

          {tab === "overview" && (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(18rem,1fr)]">
                <ChartCard
                  title="Traffic & Activity Trend"
                  subtitle={`Storefront activity over the last ${win.toUpperCase()} (IST)`}
                  action={
                    <div className="flex flex-wrap gap-1">
                      {METRIC_OPTIONS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMetric(m.id)}
                          className={classNames(
                            "rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors",
                            metric === m.id ? "bg-ink text-page" : "bg-surface text-muted hover:text-ink"
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  }
                >
                  <MiniTrafficChart data={data.traffic_series} metric={metric} />
                </ChartCard>

                <ChartCard
                  title="Conversion Funnel"
                  subtitle="How visitors move toward completed orders"
                >
                  <FunnelChart
                    stages={[
                      { label: "Unique visitors", count: data.funnel.visitors, color: "#0f766e" },
                      { label: "Product views", count: data.funnel.product_views, color: "#1d4ed8" },
                      { label: "Add to cart", count: data.funnel.add_to_cart, color: "#d97706" },
                      { label: "Checkout started", count: data.funnel.checkout_starts, color: "#7c3aed" },
                      { label: "Orders placed", count: data.funnel.orders, color: "#059669" }
                    ]}
                  />
                </ChartCard>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <ChartCard title="Top Visited Pages" subtitle="Most viewed routes in window">
                  {data.top_pages.length === 0 ? (
                    <p className="text-body-sm text-muted">No page views recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-line/60 text-caption">
                      {data.top_pages.map((pg) => (
                        <li key={pg.path} className="flex items-center justify-between gap-3 py-2">
                          <StorefrontLink href={pg.path} target="_blank" className="truncate font-mono text-ink hover:underline">
                            {pg.path}
                          </StorefrontLink>
                          <span className="tabular shrink-0 text-muted">
                            <strong className="text-ink">{pg.views}</strong> · {pg.visitors}u
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </ChartCard>

                <ChartCard title="Devices" subtitle="Unique visitors by screen size">
                  <div className="mb-3 flex flex-wrap gap-3 text-caption text-muted">
                    <span className="inline-flex items-center gap-1"><Smartphone className="size-3.5" aria-hidden /> Mobile</span>
                    <span className="inline-flex items-center gap-1"><Tablet className="size-3.5" aria-hidden /> Tablet</span>
                    <span className="inline-flex items-center gap-1"><Monitor className="size-3.5" aria-hidden /> Desktop</span>
                  </div>
                  <HorizontalBarsChart items={deviceBars} emptyLabel="No device telemetry yet." />
                </ChartCard>

                <ChartCard title="Traffic Sources" subtitle="Where visitors arrive from">
                  <HorizontalBarsChart items={referrerBars} emptyLabel="No referrer telemetry yet." />
                </ChartCard>
              </div>

              <ChartCard title="Live Activity Feed" subtitle="Latest 20 real-time browsing, cart & checkout events">
                {data.recent_activity.length === 0 ? (
                  <p className="text-body-sm text-muted">Activity appears here automatically as visitors browse the storefront.</p>
                ) : (
                  <ul className="divide-y divide-line/60 text-body-sm">
                    {data.recent_activity.map((ev, idx) => {
                      const info = eventLabel(ev);
                      return (
                        <li key={`${ev.created_at}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <Pill tone={ev.kind === "user" ? "blue" : "neutral"}>{ev.kind === "user" ? "User" : "Guest"}</Pill>
                            <span className="font-medium text-ink">{ev.actor}</span>
                            <Pill tone={info.tone}>{info.verb}</Pill>
                            {ev.product_slug ? (
                              <StorefrontLink href={productPath(ev.product_slug)} target="_blank" className="truncate font-semibold text-ink hover:underline">
                                {ev.product_name ?? ev.product_slug}
                              </StorefrontLink>
                            ) : ev.path ? (
                              <StorefrontLink href={ev.path} target="_blank" className="truncate font-mono text-caption text-muted hover:underline">
                                {ev.path}
                              </StorefrontLink>
                            ) : null}
                          </div>
                          <span className="tabular shrink-0 text-caption text-muted">
                            {ev.device ? `${ev.device} · ` : ""}{relativeTime(ev.created_at)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </ChartCard>
            </div>
          )}

          {tab === "trending" && (
            <div className="flex flex-col gap-4">
              <ChartCard
                title="Trending Products"
                subtitle="Weighted live score = Views×1 + In-Cart×4 + Add-to-Cart×5 + Wishlist×3 + Purchased×12"
              >
                <SimpleTable
                  head={["Product", "Views", "Add-to-Cart", "Active Carts", "Wishlists", "Purchased", "Revenue", "Score"]}
                  rows={data.trending_products.map((row) => (
                    [
                      <StorefrontLink key="p" href={productPath(row.product_slug)} target="_blank" className="font-semibold text-ink hover:underline">
                        {row.name}
                      </StorefrontLink>,
                      <span key="v" className="tabular">{row.views} <span className="text-muted">({row.unique_viewers}u)</span></span>,
                      <span key="a" className="tabular font-medium text-amber-800">{row.add_to_cart}</span>,
                      <span key="c" className="tabular font-medium text-ink">{row.active_carts}</span>,
                      <span key="w" className="tabular text-rose-700">{row.wishlists}</span>,
                      <span key="b" className="tabular font-semibold text-emerald-700">{row.purchased_units}</span>,
                      <span key="r" className="tabular">{inr(row.revenue_inr)}</span>,
                      <div key="s" className="flex items-center gap-2">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-subtle">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${Math.max(8, Math.round((row.trend_score / maxTrendScore) * 100))}%` }}
                          />
                        </div>
                        <span className="tabular text-caption font-bold text-ink">{row.trend_score}</span>
                      </div>
                    ]
                  ))}
                  empty="No trending product activity yet."
                />
              </ChartCard>

              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title={`Top Purchased (${win.toUpperCase()})`} subtitle="Products customers are actually buying">
                  <HorizontalBarsChart items={purchasedBars} emptyLabel="No completed orders in this window." />
                </ChartCard>

                <ChartCard
                  title="Most Wishlisted Boards"
                  subtitle={`${ov.total_wishlist_saves} total saved items across signed-in customers`}
                >
                  {data.most_wishlisted_products.length === 0 ? (
                    <p className="text-body-sm text-muted">No wishlist saves yet.</p>
                  ) : (
                    <ul className="divide-y divide-line/60 text-body-sm">
                      {data.most_wishlisted_products.map((item) => (
                        <li key={item.product_slug} className="flex items-center justify-between gap-3 py-2.5">
                          <StorefrontLink href={productPath(item.product_slug)} target="_blank" className="truncate font-medium text-ink hover:underline">
                            {item.name}
                          </StorefrontLink>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-caption font-semibold text-rose-700 tabular">
                            <Heart className="size-3 fill-current" aria-hidden />
                            {item.saves}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </ChartCard>
              </div>
            </div>
          )}

          {tab === "carts" && (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <ChartCard
                  title="Most Added to Cart"
                  subtitle="Combined across signed-in users & active guest carts"
                >
                  <HorizontalBarsChart items={cartedBars} emptyLabel="No active carts right now." />
                </ChartCard>

                <ChartCard
                  title="Product-wise Cart Demand"
                  subtitle="Exact count of shoppers currently holding each product"
                >
                  <SimpleTable
                    head={["Product", "Users", "Guests", "Total Carts", "Total Qty", "Value", "Saved"]}
                    rows={data.most_carted_products.map((item) => [
                      <StorefrontLink key="n" href={productPath(item.product_slug)} target="_blank" className="font-semibold text-ink hover:underline">
                        {item.name}
                      </StorefrontLink>,
                      <span key="u" className="tabular text-blue-700">{item.user_carts}</span>,
                      <span key="g" className="tabular text-muted">{item.guest_carts}</span>,
                      <span key="t" className="tabular font-bold text-ink">{item.total_carts}</span>,
                      <span key="q" className="tabular">{item.total_qty}</span>,
                      <span key="v" className="tabular">{inr(item.cart_value_inr)}</span>,
                      <span key="w" className="tabular text-rose-700">{item.wishlist_count}</span>
                    ])}
                    empty="No products are sitting in active carts right now."
                  />
                </ChartCard>
              </div>

              <ChartCard
                title="Who Has What in Their Cart"
                subtitle="Expand any row to inspect exact products, sizes, colours & quantities"
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-full border border-line bg-surface p-0.5">
                      {(
                        [
                          { id: "all", label: `All (${data.active_carts.length})` },
                          { id: "user", label: `Users (${ov.active_user_carts_count})` },
                          { id: "guest", label: `Guests (${ov.active_guest_carts_count})` }
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setCartFilter(f.id)}
                          className={classNames(
                            "rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors",
                            cartFilter === f.id ? "bg-ink text-page" : "text-muted hover:text-ink"
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <label className="relative flex items-center">
                      <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted" aria-hidden />
                      <input
                        type="search"
                        value={cartQuery}
                        onChange={(e) => setCartQuery(e.target.value)}
                        placeholder="Search user, phone or product…"
                        className="h-8 w-52 rounded-full border border-line bg-surface pl-8 pr-3 text-caption text-ink placeholder:text-muted focus:border-primary focus:outline-none"
                      />
                    </label>
                  </div>
                }
              >
                {filteredCarts.length === 0 ? (
                  <p className="py-6 text-center text-body-sm text-muted">No matching active carts found.</p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {filteredCarts.map((cart) => {
                      const open = Boolean(openCartKeys[cart.cart_key]);
                      return (
                        <div
                          key={cart.cart_key}
                          className="overflow-hidden rounded-xl border border-line/80 bg-page/50"
                        >
                          <button
                            type="button"
                            onClick={() => toggleCart(cart.cart_key)}
                            aria-expanded={open}
                            className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle/40"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={classNames(
                                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                                  cart.kind === "user" ? "bg-blue-50 text-blue-700" : "bg-subtle text-muted"
                                )}
                              >
                                <User className="size-4" aria-hidden />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-semibold text-ink">{cart.display_name}</span>
                                  <Pill tone={cart.kind === "user" ? "blue" : "neutral"}>
                                    {cart.kind === "user" ? "User" : "Guest"}
                                  </Pill>
                                  {cart.coupon_code && <Pill tone="amber">{cart.coupon_code}</Pill>}
                                </div>
                                <p className="truncate text-caption text-muted">
                                  {cart.kind === "user"
                                    ? [cart.email, cart.phone].filter(Boolean).join(" · ") || "Signed-in customer"
                                    : "Anonymous browser cart"}
                                  {" · "}Updated {relativeTime(cart.updated_at)}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-3">
                              <div className="text-right">
                                <p className="tabular font-display text-body-sm font-extrabold text-ink">{inr(cart.cart_value_inr)}</p>
                                <p className="tabular text-[0.6875rem] text-muted">
                                  {cart.item_count} {cart.item_count === 1 ? "item" : "items"} · {cart.total_qty} qty
                                </p>
                              </div>
                              {open ? (
                                <ChevronUp className="size-4 text-muted" aria-hidden />
                              ) : (
                                <ChevronDown className="size-4 text-muted" aria-hidden />
                              )}
                            </div>
                          </button>

                          {open && (
                            <div className="border-t border-line/70 bg-surface px-4 py-3">
                              {cart.user_id && (
                                <div className="mb-2.5 flex justify-end">
                                  <Link
                                    href={`/admin/customers/${cart.user_id}`}
                                    className="text-caption font-semibold text-primary underline-offset-4 hover:underline"
                                  >
                                    View customer profile →
                                  </Link>
                                </div>
                              )}
                              <SimpleTable
                                head={["Product", "Size / Variant", "SKU", "Qty", "Unit", "Total", "Stock"]}
                                rows={cart.items.map((it) => [
                                  <StorefrontLink key="p" href={productPath(it.product_slug)} target="_blank" className="font-medium text-ink hover:underline">
                                    {it.name}
                                  </StorefrontLink>,
                                  <span key="v" className="text-caption text-muted">
                                    {it.variant_label}
                                    {it.colour ? ` · ${it.colour}` : ""}
                                  </span>,
                                  <span key="s" className="font-mono text-[0.6875rem] text-muted">{it.sku ?? "—"}</span>,
                                  <span key="q" className="tabular font-semibold">{it.quantity}</span>,
                                  <span key="u" className="tabular">{it.unit_price_inr !== null ? inr(it.unit_price_inr) : "—"}</span>,
                                  <span key="t" className="tabular font-semibold">{inr(it.line_total_inr)}</span>,
                                  <Pill key="st" tone={it.in_stock ? "green" : "red"}>
                                    {it.in_stock ? "In stock" : "Out"}
                                  </Pill>
                                ])}
                                empty="Empty cart"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </ChartCard>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
