"use client";

import { Fragment, Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BarChart3, ChevronDown, ChevronRight, Download, History, LayoutGrid, List, Minus, Plus, Sparkles } from "lucide-react";
import { CHART_PALETTE, ChartCard, DonutChart, HorizontalBarsChart, type BarItem } from "@/components/admin/AdminCharts";
import { AdminPageHeader, StatStrip } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, Pick, Pill, SimpleTable } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, downloadText, inr, rpc, toCsv, when, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import { useToast } from "@/state/toast";

type StockFilter = "all" | "healthy" | "low" | "out" | "untracked";

interface InvProductRow {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  published: boolean;
  enquiry_only: boolean;
  cover_image: string | null;
}

interface InvVariantRow {
  id: string;
  product_id: string;
  sku: string;
  title: string;
  options: Record<string, unknown> | null;
  stock: number;
  low_stock_threshold: number | null;
  track_inventory: boolean;
  allow_backorder: boolean;
  available: boolean;
  price_mode: string;
  price_inr: number | null;
  compare_at_inr: number | null;
  sort_order: number | null;
}

interface ReportInvRow {
  variant_id: string;
  product: string;
  variant: string;
  sku: string;
  stock: number;
  threshold: number;
  out_of_stock: boolean;
  low: boolean;
  stock_value_at_cost_inr: number;
  stock_value_at_price_inr: number;
  sold_30d: number;
  days_of_cover: number | null;
}

function listThumbUrl(slug: string, cover?: string | null): string | null {
  const id = cover?.trim() || localProductImages(slug)?.[0]?.trim() || "";
  return id ? imageUrl(id, { fit: "scale", width: 100 }) : null;
}

function variantHealth(v: InvVariantRow, fallbackThreshold: number): "untracked" | "out" | "low" | "healthy" {
  if (!v.track_inventory) return "untracked";
  if (v.stock <= 0) return "out";
  const threshold = v.low_stock_threshold ?? fallbackThreshold;
  if (v.stock <= threshold) return "low";
  return "healthy";
}

function InventoryInner() {
  const params = useSearchParams();
  const toast = useToast();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<StockFilter>(params.get("low") === "1" ? "low" : "all");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [showCharts, setShowCharts] = useState(true);
  const [barMode, setBarMode] = useState<"category_value" | "velocity">("category_value");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("purchase");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ sku: string; title: string; rows: Json[] } | null>(null);

  const q = useAdminQuery(async () => {
    const client = db();
    const [prods, cats, ser, vars, settings, invReport] = await Promise.all([
      client
        .from("product_listing")
        .select("id,slug,name,category_id,series_id,published,enquiry_only,cover_image")
        .order("name")
        .limit(2000),
      client.from("categories").select("id,name,parent_id").order("sort_order"),
      client.from("series").select("id,name").order("rank"),
      client
        .from("product_variants")
        .select("id,product_id,sku,title,options,stock,low_stock_threshold,track_inventory,allow_backorder,available,price_mode,price_inr,compare_at_inr,sort_order,pack_qty")
        .eq("pack_qty", 1)
        .order("sort_order")
        .limit(5000),
      client.from("store_settings").select("low_stock_default").single(),
      rpc<ReportInvRow[]>("report_inventory", { p_only_low: false }).catch(() => [] as ReportInvRow[])
    ]);
    if (prods.error) throw new Error(prods.error.message);
    if (vars.error) throw new Error(vars.error.message);
    return {
      products: (prods.data ?? []) as InvProductRow[],
      cats: (cats.data ?? []) as { id: string; name: string; parent_id: string | null }[],
      series: (ser.data ?? []) as { id: string; name: string }[],
      variants: (vars.data ?? []) as InvVariantRow[],
      fallbackThreshold: settings.data?.low_stock_default ?? 5,
      reportRows: Array.isArray(invReport) ? invReport : ([] as ReportInvRow[])
    };
  });

  const fallback = q.data?.fallbackThreshold ?? 5;
  const catMap = useMemo(() => new Map((q.data?.cats ?? []).map((c) => [c.id, c.name])), [q.data?.cats]);
  const seriesMap = useMemo(() => new Map((q.data?.series ?? []).map((s) => [s.id, s.name])), [q.data?.series]);
  const topCats = useMemo(() => (q.data?.cats ?? []).filter((c) => !c.parent_id), [q.data?.cats]);
  const reportByVarId = useMemo(
    () => new Map((q.data?.reportRows ?? []).map((r) => [r.variant_id, r])),
    [q.data?.reportRows]
  );

  const variantsByProduct = useMemo(() => {
    const prodIds = new Set((q.data?.products ?? []).map((p) => p.id));
    const map = new Map<string, InvVariantRow[]>();
    for (const v of q.data?.variants ?? []) {
      if (!prodIds.has(v.product_id)) continue;
      const list = map.get(v.product_id) ?? [];
      list.push(v);
      map.set(v.product_id, list);
    }
    return map;
  }, [q.data?.products, q.data?.variants]);

  const skuSummary = useMemo(() => {
    const activeProdIds = new Set((q.data?.products ?? []).map((p) => p.id));
    let totalSkus = 0;
    let healthySkus = 0;
    let lowSkus = 0;
    let outSkus = 0;
    let untrackedSkus = 0;
    let totalUnits = 0;
    let totalSellingValue = 0;
    let totalCostValue = 0;

    for (const v of q.data?.variants ?? []) {
      if (!activeProdIds.has(v.product_id)) continue;
      totalSkus += 1;
      const health = variantHealth(v, fallback);
      if (health === "healthy") healthySkus += 1;
      else if (health === "low") lowSkus += 1;
      else if (health === "out") outSkus += 1;
      else untrackedSkus += 1;

      if (v.track_inventory) {
        const units = Math.max(0, Number(v.stock) || 0);
        totalUnits += units;
        totalSellingValue += units * (Number(v.price_inr) || 0);
        const rep = reportByVarId.get(v.id);
        if (rep) totalCostValue += Number(rep.stock_value_at_cost_inr) || 0;
      }
    }

    return {
      totalSkus,
      healthySkus,
      lowSkus,
      outSkus,
      untrackedSkus,
      totalUnits,
      totalSellingValue,
      totalCostValue
    };
  }, [fallback, q.data?.products, q.data?.variants, reportByVarId]);

  const categoryValueBars: BarItem[] = useMemo(() => {
    const byCat = new Map<string, { value: number; units: number; skus: number }>();
    for (const p of q.data?.products ?? []) {
      const pVars = variantsByProduct.get(p.id) ?? [];
      for (const v of pVars) {
        if (!v.track_inventory) continue;
        const units = Math.max(0, Number(v.stock) || 0);
        const val = units * (Number(v.price_inr) || 0);
        const cur = byCat.get(p.category_id) ?? { value: 0, units: 0, skus: 0 };
        cur.value += val;
        cur.units += units;
        cur.skus += 1;
        byCat.set(p.category_id, cur);
      }
    }
    return Array.from(byCat.entries())
      .map(([catId, info]) => ({
        id: catId,
        label: catMap.get(catId) ?? catId,
        value: info.value,
        displayValue: inr(info.value),
        meta: `${info.units.toLocaleString("en-IN")} units · ${info.skus} SKUs`
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [catMap, q.data?.products, variantsByProduct]);

  const velocityBars: BarItem[] = useMemo(() => {
    const rows = q.data?.reportRows ?? [];
    const movers = rows
      .filter((r) => Number(r.sold_30d) > 0)
      .sort((a, b) => Number(b.sold_30d) - Number(a.sold_30d))
      .slice(0, 8);
    if (movers.length > 0) {
      return movers.map((r) => ({
        id: r.variant_id,
        label: `${r.product} (${r.variant})`,
        value: Number(r.sold_30d),
        displayValue: `${r.sold_30d} sold`,
        meta: `${r.stock} left${r.days_of_cover != null ? ` · ${r.days_of_cover}d cover` : ""}`,
        color: r.out_of_stock ? "#dc2626" : r.low ? "#d97706" : CHART_PALETTE[0]
      }));
    }
    return rows
      .slice()
      .sort((a, b) => Number(a.stock) - Number(b.stock))
      .slice(0, 8)
      .map((r) => ({
        id: r.variant_id,
        label: `${r.product} (${r.variant})`,
        value: Math.max(0, Number(r.stock)),
        displayValue: `${r.stock} in stock`,
        meta: `Min ${r.threshold}`,
        color: r.out_of_stock ? "#dc2626" : r.low ? "#d97706" : CHART_PALETTE[4]
      }));
  }, [q.data?.reportRows]);

  const filteredProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (q.data?.products ?? []).filter((p) => {
      if (category && p.category_id !== category) return false;
      const pVars = variantsByProduct.get(p.id) ?? [];
      if (needle) {
        const hitProd = p.name.toLowerCase().includes(needle) || p.slug.toLowerCase().includes(needle);
        const hitVar = pVars.some((v) => v.sku.toLowerCase().includes(needle) || v.title.toLowerCase().includes(needle));
        if (!hitProd && !hitVar) return false;
      }
      if (filter === "all") return true;
      return pVars.some((v) => variantHealth(v, fallback) === filter);
    });
  }, [category, fallback, filter, q.data?.products, search, variantsByProduct]);

  const visibleProducts = filteredProducts.slice(0, 300);
  const allExpanded = visibleProducts.length > 0 && visibleProducts.every((p) => expandedIds.has(p.id));

  const toggleExpand = (productId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
      return;
    }
    setExpandedIds(new Set(visibleProducts.map((p) => p.id)));
  };

  const applyStock = async (v: InvVariantRow, mode: "set" | "add", directDelta?: number) => {
    const raw = directDelta !== undefined ? String(directDelta) : edit[v.id];
    if (raw === undefined || raw === "") return;
    const numVal = Number(raw);
    if (!Number.isFinite(numVal)) {
      toast.push("Enter a valid quantity.", "error");
      return;
    }
    setBusyId(v.id);
    try {
      await rpc(
        "admin_adjust_stock",
        mode === "set"
          ? { p_variant_id: v.id, p_set_to: Math.max(0, Math.round(numVal)), p_reason: "correction" }
          : { p_variant_id: v.id, p_delta: Math.round(numVal), p_reason: reason }
      );
      if (directDelta === undefined) {
        setEdit((e) => {
          const { [v.id]: _drop, ...rest } = e;
          void _drop;
          return rest;
        });
      }
      toast.push(`Stock updated for ${v.sku}.`, "success");
      q.reload();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const showHistory = async (v: InvVariantRow) => {
    const { data } = await db()
      .from("inventory_movements")
      .select("*")
      .eq("variant_id", v.id)
      .order("created_at", { ascending: false })
      .limit(30);
    setHistory({ sku: v.sku, title: v.title, rows: data ?? [] });
  };

  const exportCsv = () => {
    const exportRows: Record<string, unknown>[] = [];
    for (const p of filteredProducts) {
      for (const v of variantsByProduct.get(p.id) ?? []) {
        const rep = reportByVarId.get(v.id);
        exportRows.push({
          product: p.name,
          category: catMap.get(p.category_id) ?? p.category_id,
          variant: v.title,
          sku: v.sku,
          stock: v.stock,
          low_threshold: v.low_stock_threshold ?? fallback,
          health: variantHealth(v, fallback),
          price_inr: v.price_inr,
          stock_value_inr: v.track_inventory ? Math.max(0, v.stock) * (v.price_inr ?? 0) : 0,
          sold_30d: rep?.sold_30d ?? 0,
          days_of_cover: rep?.days_of_cover ?? ""
        });
      }
    }
    downloadText("inventory.csv", toCsv(exportRows));
  };

  return (
    <>
      <AdminPageHeader
        title="Inventory"
        lede="Monitor stock health across products and sizes, spot low-cover SKUs, and adjust quantities inline."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Inventory" }]}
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
              type="button"
              size="sm"
              variant="secondary"
              onClick={exportCsv}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <Download className="size-3.5" aria-hidden />
              Export CSV
            </Button>
          </div>
        }
      />

      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}

      {q.data && (
        <div className="mb-5 flex flex-col gap-4">
          <StatStrip
            items={[
              {
                label: "Products / SKUs",
                value: `${q.data.products.length}`,
                note: `${skuSummary.totalSkus.toLocaleString("en-IN")} total variants`
              },
              {
                label: "Units in stock",
                value: skuSummary.totalUnits.toLocaleString("en-IN"),
                note: "Across tracked variants"
              },
              {
                label: "Healthy stock",
                value: skuSummary.healthySkus.toLocaleString("en-IN"),
                note: "Above reorder threshold"
              },
              {
                label: "Low stock alerts",
                value: skuSummary.lowSkus.toLocaleString("en-IN"),
                note: `At or below ${fallback} units`
              },
              {
                label: "Out of stock",
                value: skuSummary.outSkus.toLocaleString("en-IN"),
                note: skuSummary.outSkus > 0 ? "Needs restock" : "All stocked"
              },
              {
                label: "Stock value",
                value: inr(skuSummary.totalSellingValue),
                note: skuSummary.totalCostValue > 0 ? `Cost: ${inr(skuSummary.totalCostValue)}` : "At selling price"
              }
            ]}
          />

          {showCharts && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                title="Stock Health Mix"
                subtitle="Tracked SKU distribution by threshold health"
                kpis={[
                  { label: "Healthy", value: String(skuSummary.healthySkus), tone: "good" },
                  { label: "Low", value: String(skuSummary.lowSkus), tone: skuSummary.lowSkus > 0 ? "warn" : "default" },
                  { label: "Out", value: String(skuSummary.outSkus), tone: skuSummary.outSkus > 0 ? "bad" : "default" }
                ]}
              >
                <DonutChart
                  centerTitle="Total SKUs"
                  centerValue={String(skuSummary.totalSkus)}
                  emptyLabel="No inventory variants configured yet."
                  slices={[
                    { id: "healthy", label: "Healthy Stock", value: skuSummary.healthySkus, color: "#059669" },
                    { id: "low", label: "Low Stock", value: skuSummary.lowSkus, color: "#d97706" },
                    { id: "out", label: "Out of Stock", value: skuSummary.outSkus, color: "#dc2626" },
                    { id: "untracked", label: "Not Tracked", value: skuSummary.untrackedSkus, color: "#64748b" }
                  ]}
                />
              </ChartCard>

              <ChartCard
                title={barMode === "category_value" ? "Stock Value by Category" : "30-Day Velocity & Tight Cover"}
                subtitle={
                  barMode === "category_value"
                    ? "Total inventory value held per top category"
                    : "Fastest-moving SKUs & remaining days of cover"
                }
                action={
                  <div className="inline-flex rounded-full bg-subtle p-0.5 text-[0.6875rem]">
                    <button
                      type="button"
                      onClick={() => setBarMode("category_value")}
                      className={classNames(
                        "rounded-full px-2.5 py-1 font-semibold transition-colors",
                        barMode === "category_value" ? "bg-surface text-ink shadow-2xs" : "text-muted hover:text-ink"
                      )}
                    >
                      By Category ₹
                    </button>
                    <button
                      type="button"
                      onClick={() => setBarMode("velocity")}
                      className={classNames(
                        "rounded-full px-2.5 py-1 font-semibold transition-colors",
                        barMode === "velocity" ? "bg-surface text-ink shadow-2xs" : "text-muted hover:text-ink"
                      )}
                    >
                      30d Movers
                    </button>
                  </div>
                }
              >
                <HorizontalBarsChart
                  items={barMode === "category_value" ? categoryValueBars : velocityBars}
                  emptyLabel="Stock valuation & 30-day velocity will populate once variants have stock & prices."
                />
              </ChartCard>
            </div>
          )}
        </div>
      )}

      {/* Products-style Filter & Movement Reason Bar */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Inventory health filter">
          {(
            [
              ["all", "All SKUs", skuSummary.totalSkus],
              ["healthy", "Healthy", skuSummary.healthySkus],
              ["low", "Low stock", skuSummary.lowSkus],
              ["out", "Out of stock", skuSummary.outSkus],
              ["untracked", "Not tracked", skuSummary.untrackedSkus]
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={classNames(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
                filter === key ? "bg-ink text-page" : "bg-subtle/75 text-ink-soft hover:bg-subtle hover:text-ink"
              )}
            >
              <span>{label}</span>
              <span className={classNames("tabular text-[0.6875rem]", filter === key ? "text-page/80" : "text-muted")}>
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Product, slug, SKU or size"
          />
          <Pick
            label="Category"
            value={category}
            onChange={setCategory}
            options={[["", "All categories"], ...topCats.map((c) => [c.id, c.name] as [string, string])]}
          />
          <Pick
            label="Movement reason"
            value={reason}
            onChange={setReason}
            options={[
              ["purchase", "New purchase / production"],
              ["manual_adjust", "Manual adjustment"],
              ["damage", "Damaged / lost (negative)"],
              ["correction", "Stock count correction"]
            ]}
          />
        </div>
      </div>

      {q.loading && !q.data ? (
        <Loading what="Loading stock" />
      ) : visibleProducts.length === 0 ? (
        <div className="rounded-2xl bg-subtle/45 py-12 text-center">
          <p className="text-body font-medium text-ink">No matching products or SKUs found</p>
        </div>
      ) : viewMode === "cards" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleProducts.map((p) => {
            const pVars = (variantsByProduct.get(p.id) ?? []).filter((v) => filter === "all" || variantHealth(v, fallback) === filter);
            const trackedVars = pVars.filter((v) => v.track_inventory);
            const totalUnits = trackedVars.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
            const outCount = trackedVars.filter((v) => v.stock <= 0).length;
            const lowCount = trackedVars.filter((v) => variantHealth(v, fallback) === "low").length;
            const thumb = listThumbUrl(p.slug, p.cover_image);

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-line/70 bg-surface p-4 shadow-2xs"
              >
                <div className="flex items-start gap-3">
                  {thumb && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={thumb}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="size-12 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-line/50"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/products/${p.slug}/edit`} className="line-clamp-2 font-semibold text-ink hover:text-primary hover:underline">
                      {p.name}
                    </Link>
                    <p className="mt-0.5 text-caption text-muted">{catMap.get(p.category_id) ?? p.category_id}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Pill tone={outCount > 0 ? "red" : lowCount > 0 ? "amber" : "green"}>
                    {totalUnits.toLocaleString("en-IN")} units total
                  </Pill>
                  {outCount > 0 && <Pill tone="red">{outCount} out</Pill>}
                  {lowCount > 0 && <Pill tone="amber">{lowCount} low</Pill>}
                </div>

                <div className="flex flex-col gap-1.5 rounded-xl bg-subtle/45 p-2.5">
                  {pVars.slice(0, 4).map((v) => {
                    const health = variantHealth(v, fallback);
                    return (
                      <div key={v.id} className="flex items-center justify-between gap-2 text-caption">
                        <span className="truncate font-medium text-ink">{v.title}</span>
                        <span
                          className={classNames(
                            "tabular rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                            health === "out"
                              ? "bg-red-50 text-red-700"
                              : health === "low"
                                ? "bg-amber-50 text-amber-800"
                                : health === "untracked"
                                  ? v.available
                                    ? "bg-emerald-50 text-emerald-800"
                                    : "bg-red-50 text-red-700"
                                  : "bg-emerald-50 text-emerald-800"
                          )}
                        >
                          {v.track_inventory ? `${v.stock}` : v.available ? "In stock" : "Unavailable"}
                        </span>
                      </div>
                    );
                  })}
                  {pVars.length > 4 && (
                    <p className="text-[0.6875rem] text-muted">+{pVars.length - 4} more sizes in List view</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="rounded-full"
                    onClick={() => {
                      setExpandedIds(new Set([p.id]));
                      setViewMode("list");
                    }}
                  >
                    Adjust stock
                  </Button>
                  <Link href={`/admin/products/${p.slug}/edit`} className="text-caption font-medium text-primary hover:underline">
                    Studio →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-subtle/50 p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-caption text-muted">
              Click any product or <strong className="font-semibold text-ink">SKUs</strong> pill to adjust variant stock levels and inspect movement history.
            </p>
            <button
              type="button"
              onClick={toggleExpandAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-caption font-semibold text-ink transition-colors hover:bg-hair"
            >
              {allExpanded ? "Collapse all" : "Expand all products"}
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl bg-surface">
            <table className="w-full min-w-[54rem] border-collapse text-left text-body-sm">
              <thead>
                <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                  <th className="w-10 px-3 py-3"><span className="sr-only">Expand</span></th>
                  <th className="px-3 py-3">Product &amp; Series</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">SKUs</th>
                  <th className="px-3 py-3">Total Units</th>
                  <th className="px-3 py-3">Stock Value</th>
                  <th className="px-3 py-3">Health</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {visibleProducts.map((p) => {
                  const allVars = variantsByProduct.get(p.id) ?? [];
                  const shownVars = filter === "all" ? allVars : allVars.filter((v) => variantHealth(v, fallback) === filter);
                  const isExpanded = expandedIds.has(p.id);
                  const trackedVars = allVars.filter((v) => v.track_inventory);
                  const totalUnits = trackedVars.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
                  const stockValue = trackedVars.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0) * (Number(v.price_inr) || 0), 0);
                  const outCount = trackedVars.filter((v) => v.stock <= 0).length;
                  const lowCount = trackedVars.filter((v) => variantHealth(v, fallback) === "low").length;
                  const seriesName = p.series_id ? seriesMap.get(p.series_id) ?? null : null;
                  const thumb = listThumbUrl(p.slug, p.cover_image);

                  return (
                    <Fragment key={p.id}>
                      <tr className={classNames("transition-colors hover:bg-subtle/40", isExpanded && "bg-[var(--pm-paper-soft)]/50")}>
                        <td className="px-3 py-3 align-middle">
                          <button
                            type="button"
                            onClick={() => toggleExpand(p.id)}
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? "Collapse" : "Expand"} SKUs for ${p.name}`}
                            className="flex size-8 items-center justify-center rounded-full bg-subtle/80 text-ink transition-colors hover:bg-[var(--pm-paper-tint)] hover:text-[var(--pm-paper-ink)]"
                          >
                            {isExpanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                          </button>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <div className="flex items-center gap-3">
                            {thumb && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={thumb}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                className="size-10 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-line/50"
                              />
                            )}
                            <div className="min-w-0">
                              <Link href={`/admin/products/${p.slug}/edit`} className="font-semibold text-ink hover:text-primary hover:underline">
                                {p.name}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                {seriesName && (
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold"
                                    style={{ backgroundColor: "var(--pm-paper-soft)", color: "var(--pm-paper-ink)" }}
                                  >
                                    {seriesName}
                                  </span>
                                )}
                                <span className="font-mono text-[0.6875rem] text-muted">{p.slug}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3 align-middle text-caption text-ink-soft">
                          {catMap.get(p.category_id) ?? p.category_id}
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <button
                            type="button"
                            onClick={() => toggleExpand(p.id)}
                            className={classNames(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-semibold transition-colors",
                              isExpanded ? "bg-primary text-onprimary" : "bg-subtle text-ink hover:bg-[var(--pm-paper-soft)]"
                            )}
                          >
                            <span>{shownVars.length} {shownVars.length === 1 ? "SKU" : "SKUs"}</span>
                            <ChevronDown className={classNames("size-3.5 transition-transform", isExpanded && "rotate-180")} aria-hidden />
                          </button>
                        </td>

                        <td className="tabular px-3 py-3 align-middle font-semibold text-ink">
                          {trackedVars.length > 0 ? totalUnits.toLocaleString("en-IN") : "—"}
                        </td>

                        <td className="tabular px-3 py-3 align-middle font-semibold text-ink">
                          {trackedVars.length > 0 ? inr(stockValue) : "—"}
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <div className="flex flex-wrap gap-1">
                            {trackedVars.length === 0 ? (
                              allVars.some((v) => v.available) ? (
                                <Pill tone="green">In stock · Untracked</Pill>
                              ) : (
                                <Pill tone="red">Unavailable</Pill>
                              )
                            ) : outCount > 0 ? (
                              <Pill tone="red">{outCount} Out</Pill>
                            ) : lowCount > 0 ? (
                              <Pill tone="amber">{lowCount} Low</Pill>
                            ) : (
                              <Pill tone="green">Healthy</Pill>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-3 text-right align-middle">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button size="sm" variant="secondary" className="rounded-full" onClick={() => toggleExpand(p.id)}>
                              {isExpanded ? "Hide SKUs" : "Update stock"}
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="bg-[var(--pm-paper-soft)]/35 px-4 pb-4 pt-2 sm:px-6">
                            <div className="overflow-hidden rounded-2xl bg-surface p-4 shadow-2xs">
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h3 className="text-body-sm font-bold text-ink">
                                    Inventory &amp; Stock Control — {p.name}
                                  </h3>
                                  <p className="text-caption text-muted">
                                    Reason selected: <strong className="font-semibold text-ink">{reason.replace(/_/g, " ")}</strong> · Default alert threshold: {fallback} units
                                  </p>
                                </div>
                                <Link
                                  href={`/admin/products/${p.slug}/edit`}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-caption font-semibold text-onprimary hover:bg-primary-strong"
                                >
                                  <Sparkles className="size-3.5" aria-hidden />
                                  Open Visual Studio
                                </Link>
                              </div>

                              {shownVars.length === 0 ? (
                                <p className="py-4 text-caption text-muted">No matching variants in this product.</p>
                              ) : (
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[52rem] border-collapse text-left text-caption">
                                    <thead>
                                      <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                                        <th className="px-3 py-2">Variant / Size</th>
                                        <th className="px-3 py-2">SKU</th>
                                        <th className="px-3 py-2">Selling Price</th>
                                        <th className="px-3 py-2">30d Velocity</th>
                                        <th className="px-3 py-2">Current Stock</th>
                                        <th className="px-3 py-2">Adjust Quantity</th>
                                        <th className="px-3 py-2 text-right">History</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-line/50">
                                      {shownVars.map((v) => {
                                        const health = variantHealth(v, fallback);
                                        const threshold = v.low_stock_threshold ?? fallback;
                                        const rep = reportByVarId.get(v.id);
                                        const isBusy = busyId === v.id;
                                        return (
                                          <tr key={v.id} className="hover:bg-subtle/35">
                                            <td className="px-3 py-2.5 font-semibold text-ink">{v.title}</td>
                                            <td className="px-3 py-2.5 font-mono text-muted">{v.sku}</td>
                                            <td className="tabular px-3 py-2.5 font-medium text-ink">
                                              {v.price_inr !== null ? inr(v.price_inr) : "On request"}
                                            </td>
                                            <td className="tabular px-3 py-2.5 text-muted">
                                              {rep ? (
                                                <span>
                                                  {rep.sold_30d} sold{rep.days_of_cover != null ? ` · ${rep.days_of_cover}d cover` : ""}
                                                </span>
                                              ) : (
                                                "—"
                                              )}
                                            </td>
                                            <td className="px-3 py-2.5">
                                              {health === "untracked" ? (
                                                v.available ? (
                                                  <Pill tone="green">In stock · Untracked</Pill>
                                                ) : (
                                                  <Pill tone="red">Unavailable</Pill>
                                                )
                                              ) : (
                                                <div className="flex items-center gap-2">
                                                  <span className="tabular text-body-sm font-bold text-ink">{v.stock}</span>
                                                  {health === "out" ? (
                                                    <Pill tone="red">Out</Pill>
                                                  ) : health === "low" ? (
                                                    <Pill tone="amber">Low (≤{threshold})</Pill>
                                                  ) : (
                                                    <Pill tone="green">Healthy</Pill>
                                                  )}
                                                </div>
                                              )}
                                            </td>
                                            <td className="px-3 py-2.5">
                                              {v.track_inventory ? (
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => void applyStock(v, "add", -1)}
                                                    aria-label={`Decrease stock for ${v.sku}`}
                                                    className="flex size-7 items-center justify-center rounded-lg bg-subtle text-ink hover:bg-hair disabled:opacity-40"
                                                  >
                                                    <Minus className="size-3.5" aria-hidden />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={() => void applyStock(v, "add", 1)}
                                                    aria-label={`Increase stock for ${v.sku}`}
                                                    className="flex size-7 items-center justify-center rounded-lg bg-subtle text-ink hover:bg-hair disabled:opacity-40"
                                                  >
                                                    <Plus className="size-3.5" aria-hidden />
                                                  </button>
                                                  <input
                                                    type="number"
                                                    aria-label={`Change stock for ${v.sku}`}
                                                    className="h-8 w-20 rounded-lg border border-line-strong bg-page px-2 text-caption"
                                                    value={edit[v.id] ?? ""}
                                                    onChange={(e) => setEdit({ ...edit, [v.id]: e.target.value })}
                                                    placeholder="qty"
                                                  />
                                                  <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-8 rounded-full px-2.5 text-[0.6875rem]"
                                                    disabled={isBusy}
                                                    onClick={() => void applyStock(v, "add")}
                                                  >
                                                    Add / ±
                                                  </Button>
                                                  <Button
                                                    size="sm"
                                                    variant="quiet"
                                                    className="h-8 rounded-full px-2.5 text-[0.6875rem]"
                                                    disabled={isBusy}
                                                    onClick={() => void applyStock(v, "set")}
                                                  >
                                                    Set to
                                                  </Button>
                                                </div>
                                              ) : (
                                                <span className="text-muted">Inventory tracking disabled</span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right">
                                              <Button
                                                size="sm"
                                                variant="quiet"
                                                className="h-8 rounded-full px-2.5"
                                                onClick={() => void showHistory(v)}
                                              >
                                                <History className="size-3.5" aria-hidden />
                                                History
                                              </Button>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredProducts.length > 300 && (
            <p className="pt-3 text-center text-caption text-muted">Showing first 300 of {filteredProducts.length} products.</p>
          )}
        </div>
      )}

      <Modal
        open={Boolean(history)}
        onClose={() => setHistory(null)}
        title={`Stock history · ${history?.sku ?? ""}${history?.title ? ` (${history.title})` : ""}`}
        size="lg"
      >
        {history && (
          <SimpleTable
            head={["When", "Change", "Stock after", "Reason", "Note"]}
            rows={history.rows.map((m) => [
              when(m.created_at),
              <span key="d" className={classNames("tabular font-semibold", m.delta > 0 ? "text-emerald-700" : "text-red-700")}>
                {m.delta > 0 ? `+${m.delta}` : m.delta}
              </span>,
              <span key="a" className="tabular font-semibold">{m.stock_after}</span>,
              m.reason.replace(/_/g, " "),
              m.note ?? ""
            ])}
            empty="No movements yet."
          />
        )}
      </Modal>
    </>
  );
}

export default function AdminInventoryPage() {
  return <Suspense fallback={null}><InventoryInner /></Suspense>;
}
