"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronDown, ChevronRight, FolderTree, LayoutGrid, List, Pencil, Plus, Trash2 } from "lucide-react";
import { CHART_PALETTE, ChartCard, DonutChart, HorizontalBarsChart, type BarItem } from "@/components/admin/AdminCharts";
import { AdminPageHeader, StatStrip } from "@/components/admin/Metrics";
import { Area, Check, ErrorLine, Input, Loading, Pick, Pill, Section } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { db, inr, rpc, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { useToast } from "@/state/toast";

interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  description: string | null;
  subject: string | null;
  image: string | null;
  sort_order: number;
  default_gst_rate: number | null;
  active: boolean;
}

interface CatProductRow {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  published: boolean;
}

interface CatSalesRow {
  category_id: string;
  units: number;
  revenue_inr: number;
  orders: number;
}

type CatFilter = "all" | "visible" | "hidden" | "top" | "sub";

const BLANK = {
  id: "",
  parent_id: "",
  name: "",
  description: "",
  subject: "",
  image: "",
  sort_order: "0",
  default_gst_rate: "",
  active: true,
  isNew: true
};

export default function AdminCategoriesPage() {
  const toast = useToast();
  const [form, setForm] = useState({ ...BLANK });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CatFilter>("all");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [showCharts, setShowCharts] = useState(true);
  const [salesDays, setSalesDays] = useState<30 | 90 | 365>(30);
  const [salesRows, setSalesRows] = useState<CatSalesRow[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const q = useAdminQuery(async () => {
    const [cats, prods] = await Promise.all([
      db().from("categories").select("*").order("sort_order"),
      db().from("products").select("id,slug,name,category_id,published").is("deleted_at", null).limit(3000)
    ]);
    if (cats.error) throw new Error(cats.error.message);
    return {
      categories: (cats.data ?? []) as CategoryRow[],
      products: (prods.data ?? []) as CatProductRow[]
    };
  });

  useEffect(() => {
    let alive = true;
    const fromIso = new Date(Date.now() - salesDays * 86_400_000).toISOString();
    const toIso = new Date().toISOString();
    rpc<CatSalesRow[]>("report_category_sales", { p_from: fromIso, p_to: toIso })
      .then((rows) => {
        if (alive) setSalesRows(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (alive) setSalesRows([]);
      });
    return () => {
      alive = false;
    };
  }, [salesDays]);

  const categories = useMemo(() => q.data?.categories ?? [], [q.data?.categories]);
  const tops = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);
  const childrenByParent = useMemo(() => {
    const map = new Map<string, CategoryRow[]>();
    for (const c of categories) {
      if (!c.parent_id) continue;
      const list = map.get(c.parent_id) ?? [];
      list.push(c);
      map.set(c.parent_id, list);
    }
    return map;
  }, [categories]);

  const prodStatsByCat = useMemo(() => {
    const map = new Map<string, { total: number; live: number; draft: number }>();
    for (const p of q.data?.products ?? []) {
      const cur = map.get(p.category_id) ?? { total: 0, live: 0, draft: 0 };
      cur.total += 1;
      if (p.published) cur.live += 1;
      else cur.draft += 1;
      map.set(p.category_id, cur);
    }
    return map;
  }, [q.data?.products]);

  const salesByCat = useMemo(
    () => new Map(salesRows.map((s) => [s.category_id, s])),
    [salesRows]
  );

  const catNameMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const counts = useMemo(() => {
    const topCount = tops.length;
    const subCount = categories.length - topCount;
    const visible = categories.filter((c) => c.active).length;
    const hidden = categories.length - visible;
    const totalRevenue = salesRows.reduce((sum, s) => sum + Number(s.revenue_inr || 0), 0);
    const totalUnits = salesRows.reduce((sum, s) => sum + Number(s.units || 0), 0);
    return { topCount, subCount, visible, hidden, totalRevenue, totalUnits };
  }, [categories, salesRows, tops.length]);

  const productDistributionBars: BarItem[] = useMemo(() => {
    return tops
      .map((top) => {
        const subs = childrenByParent.get(top.id) ?? [];
        const own = prodStatsByCat.get(top.id) ?? { total: 0, live: 0, draft: 0 };
        const subTotals = subs.reduce(
          (acc, s) => {
            const st = prodStatsByCat.get(s.id) ?? { total: 0, live: 0, draft: 0 };
            return { total: acc.total + st.total, live: acc.live + st.live };
          },
          { total: 0, live: 0 }
        );
        const total = own.total + subTotals.total;
        const live = own.live + subTotals.live;
        return {
          id: top.id,
          label: top.name,
          value: total,
          displayValue: `${total} products`,
          meta: `${live} live${subs.length > 0 ? ` · ${subs.length} sub` : ""}`
        };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [childrenByParent, prodStatsByCat, tops]);

  const revenueSlices = useMemo(() => {
    return salesRows
      .filter((s) => Number(s.revenue_inr) > 0)
      .slice(0, 7)
      .map((s, idx) => ({
        id: s.category_id,
        label: catNameMap.get(s.category_id) ?? s.category_id,
        value: Number(s.revenue_inr),
        sublabel: `${Number(s.units)} units`,
        color: CHART_PALETTE[idx % CHART_PALETTE.length]
      }));
  }, [catNameMap, salesRows]);

  const visibleRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const base = filter === "sub" || needle ? categories : tops;
    return base.filter((c) => {
      if (needle) {
        const hit =
          c.name.toLowerCase().includes(needle) ||
          c.id.toLowerCase().includes(needle) ||
          (c.description ?? "").toLowerCase().includes(needle);
        if (!hit) return false;
      }
      if (filter === "visible" && !c.active) return false;
      if (filter === "hidden" && c.active) return false;
      if (filter === "top" && c.parent_id) return false;
      if (filter === "sub" && !c.parent_id) return false;
      return true;
    });
  }, [categories, tops, search, filter]);

  const allExpanded = tops.length > 0 && tops.every((t) => expandedIds.has(t.id));

  const toggleExpand = (catId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
      return;
    }
    setExpandedIds(new Set(tops.map((t) => t.id)));
  };

  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const startEdit = (c: CategoryRow) => {
    setForm({
      id: c.id,
      parent_id: c.parent_id ?? "",
      name: c.name,
      description: c.description ?? "",
      subject: c.subject ?? "",
      image: c.image ?? "",
      sort_order: String(c.sort_order),
      default_gst_rate: c.default_gst_rate == null ? "" : String(c.default_gst_rate),
      active: c.active,
      isNew: false
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalId = (form.id || slug(form.name)).trim();
    if (!finalId || !form.name.trim()) {
      toast.push("Enter a category name.", "error");
      return;
    }
    const row = {
      id: finalId,
      parent_id: form.parent_id || null,
      name: form.name.trim(),
      description: form.description || null,
      subject: form.subject || null,
      image: form.image || null,
      sort_order: Number(form.sort_order) || 0,
      default_gst_rate: form.default_gst_rate === "" ? null : Number(form.default_gst_rate),
      active: form.active
    };
    const { error } = form.isNew
      ? await db().from("categories").insert(row)
      : await db().from("categories").update(row).eq("id", row.id);
    if (error) {
      toast.push(error.message, "error");
      return;
    }
    toast.push("Category saved.", "success");
    setForm({ ...BLANK });
    q.reload();
  };

  const remove = async (c: Json) => {
    if (!window.confirm(`Delete "${c.name}"? This only works when no product uses it.`)) return;
    const { error } = await db().from("categories").delete().eq("id", c.id);
    if (error) {
      toast.push("That category is still used by products or subcategories.", "error");
    } else {
      toast.push("Deleted.", "success");
      q.reload();
    }
  };

  const formThumb = form.image.trim() ? imageUrl(form.image.trim(), { fit: "limit", width: 240 }) : null;

  return (
    <>
      <AdminPageHeader
        title="Categories"
        lede="Manage storefront categories, GST defaults, subcategories, and category-level product & revenue distribution."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Categories" }]}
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
            <ButtonLink href="/admin/collections" size="sm" variant="secondary" className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle">
              Collections &amp; Series
            </ButtonLink>
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => setForm({ ...BLANK })}
            >
              <Plus className="size-4" aria-hidden />
              New category
            </Button>
          </div>
        }
      />

      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}

      {q.data && (
        <div className="mb-5 flex flex-col gap-4">
          <StatStrip
            items={[
              { label: "Top categories", value: String(counts.topCount), note: `${counts.subCount} subcategories` },
              { label: "Visible in shop", value: String(counts.visible), note: `${counts.hidden} hidden` },
              { label: "Products mapped", value: String(q.data.products.length), note: "Active catalog items" },
              {
                label: "With default GST",
                value: String(categories.filter((c) => c.default_gst_rate != null).length),
                note: "Auto-fills new products"
              },
              { label: `Revenue (${salesDays}d)`, value: inr(counts.totalRevenue), note: "Across all categories" },
              { label: `Units sold (${salesDays}d)`, value: counts.totalUnits.toLocaleString("en-IN"), note: "Completed orders" }
            ]}
          />

          {showCharts && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                title="Catalog Distribution by Category"
                subtitle="Products (top category + subcategories combined)"
              >
                <HorizontalBarsChart
                  items={productDistributionBars}
                  emptyLabel="Add products to categories to view catalog distribution."
                />
              </ChartCard>

              <ChartCard
                title={`Sales Share by Category (${salesDays}D)`}
                subtitle="Revenue & units sold from completed orders"
                action={
                  <div className="inline-flex rounded-full bg-subtle p-0.5 text-[0.6875rem]">
                    {([30, 90, 365] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSalesDays(d)}
                        className={classNames(
                          "rounded-full px-2.5 py-1 font-semibold transition-colors",
                          salesDays === d ? "bg-surface text-ink shadow-2xs" : "text-muted hover:text-ink"
                        )}
                      >
                        {d === 365 ? "12M" : `${d}D`}
                      </button>
                    ))}
                  </div>
                }
              >
                <DonutChart
                  centerTitle="Revenue"
                  centerValue={inr(counts.totalRevenue)}
                  valueFormatter={(v) => inr(v)}
                  emptyLabel={`No completed sales recorded in the last ${salesDays} days.`}
                  slices={revenueSlices}
                />
              </ChartCard>
            </div>
          )}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Category filter">
            {(
              [
                ["all", "All", categories.length],
                ["top", "Top-level", counts.topCount],
                ["sub", "Subcategories", counts.subCount],
                ["visible", "Visible", counts.visible],
                ["hidden", "Hidden", counts.hidden]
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
          {!search.trim() && filter !== "sub" && viewMode === "list" && tops.length > 0 && (
            <button
              type="button"
              onClick={toggleExpandAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-subtle px-3 text-caption font-semibold text-ink hover:bg-hair"
            >
              {allExpanded ? "Collapse subcategories" : "Expand all subcategories"}
            </button>
          )}
        </div>
        <div className="max-w-md">
          <Input
            label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search category name, slug or description"
          />
        </div>
      </div>

      {q.loading && !q.data ? (
        <Loading what="Loading categories" />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_23rem]">
          <div>
            {visibleRows.length === 0 ? (
              <div className="rounded-2xl bg-subtle/45 py-12 text-center">
                <p className="text-body font-medium text-ink">No matching categories found</p>
              </div>
            ) : viewMode === "cards" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {visibleRows.map((c) => {
                  const subs = childrenByParent.get(c.id) ?? [];
                  const stats = prodStatsByCat.get(c.id) ?? { total: 0, live: 0, draft: 0 };
                  const sales = salesByCat.get(c.id);
                  const thumb = c.image?.trim() ? imageUrl(c.image.trim(), { fit: "limit", width: 200 }) : null;
                  return (
                    <div
                      key={c.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-line/70 bg-surface p-4 shadow-2xs"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-subtle/70 ring-1 ring-line/50">
                          {thumb ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={thumb} alt={c.name} className="size-full object-cover" />
                          ) : (
                            <FolderTree className="size-5 text-muted" aria-hidden />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate font-semibold text-ink">{c.name}</h3>
                            <Pill tone={c.active ? "green" : "amber"}>{c.active ? "Visible" : "Hidden"}</Pill>
                          </div>
                          <p className="font-mono text-[0.6875rem] text-muted">{c.id}</p>
                        </div>
                      </div>

                      {c.description && <p className="line-clamp-2 text-caption text-muted">{c.description}</p>}

                      <div className="flex flex-wrap gap-1.5 text-caption">
                        <Pill>{stats.total} products</Pill>
                        {c.default_gst_rate != null && <Pill tone="blue">GST {c.default_gst_rate}%</Pill>}
                        {subs.length > 0 && <Pill>{subs.length} subcategories</Pill>}
                        {sales && Number(sales.revenue_inr) > 0 && <Pill tone="green">{inr(sales.revenue_inr)}</Pill>}
                      </div>

                      {subs.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {subs.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => startEdit(s)}
                              className="rounded-full bg-subtle px-2 py-0.5 text-[0.6875rem] text-ink-soft hover:bg-hair hover:text-ink"
                            >
                              {s.name}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-2.5">
                        <Button size="sm" variant="secondary" className="rounded-full" onClick={() => startEdit(c)}>
                          <Pencil className="size-3.5" aria-hidden />
                          Edit
                        </Button>
                        <Button size="sm" variant="quiet" className="rounded-full" onClick={() => void remove(c as unknown as Json)}>
                          <Trash2 className="size-3.5" aria-hidden />
                          Delete
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-subtle/50 p-3">
                <div className="overflow-x-auto rounded-xl bg-surface">
                  <table className="w-full min-w-[44rem] border-collapse text-left text-body-sm">
                    <thead>
                      <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                        <th className="w-10 px-3 py-3"><span className="sr-only">Expand</span></th>
                        <th className="px-3 py-3">Category</th>
                        <th className="px-3 py-3">Products</th>
                        <th className="px-3 py-3">Subcategories</th>
                        <th className="px-3 py-3">GST %</th>
                        <th className="px-3 py-3">Sales ({salesDays}d)</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {visibleRows.map((c) => {
                        const subs = childrenByParent.get(c.id) ?? [];
                        const isExpanded = expandedIds.has(c.id);
                        const ownStats = prodStatsByCat.get(c.id) ?? { total: 0, live: 0, draft: 0 };
                        const subTotal = subs.reduce((acc, s) => acc + (prodStatsByCat.get(s.id)?.total ?? 0), 0);
                        const totalProds = ownStats.total + subTotal;
                        const sales = salesByCat.get(c.id);
                        const thumb = c.image?.trim() ? imageUrl(c.image.trim(), { fit: "scale", width: 100 }) : null;

                        return (
                          <Fragment key={c.id}>
                            <tr className={classNames("transition-colors hover:bg-subtle/40", isExpanded && "bg-[var(--pm-paper-soft)]/50")}>
                              <td className="px-3 py-3 align-middle">
                                {subs.length > 0 && !search.trim() && filter !== "sub" ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(c.id)}
                                    aria-expanded={isExpanded}
                                    aria-label={`${isExpanded ? "Collapse" : "Expand"} subcategories for ${c.name}`}
                                    className="flex size-8 items-center justify-center rounded-full bg-subtle/80 text-ink transition-colors hover:bg-[var(--pm-paper-tint)]"
                                  >
                                    {isExpanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                                  </button>
                                ) : (
                                  <span className="inline-flex size-8 items-center justify-center text-muted">
                                    <FolderTree className="size-4" aria-hidden />
                                  </span>
                                )}
                              </td>

                              <td className="px-3 py-3 align-middle">
                                <div className="flex items-center gap-3">
                                  {thumb && (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={thumb}
                                      alt={c.name}
                                      className="size-10 shrink-0 rounded-xl bg-white object-cover ring-1 ring-line/50"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => startEdit(c)}
                                      className="text-left font-semibold text-ink hover:text-primary hover:underline"
                                    >
                                      {c.name}
                                    </button>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono text-[0.6875rem] text-muted">{c.id}</span>
                                      {c.parent_id && (
                                        <span className="rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] text-muted">
                                          in {catNameMap.get(c.parent_id) ?? c.parent_id}
                                        </span>
                                      )}
                                      <span className="text-[0.6875rem] text-muted">#{c.sort_order}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td className="px-3 py-3 align-middle">
                                <span className="tabular font-semibold text-ink">{totalProds}</span>
                                {ownStats.draft > 0 && (
                                  <span className="ml-1 text-[0.6875rem] text-muted">({ownStats.live} live)</span>
                                )}
                              </td>

                              <td className="px-3 py-3 align-middle">
                                {subs.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(c.id)}
                                    className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-caption font-semibold text-ink hover:bg-[var(--pm-paper-soft)]"
                                  >
                                    <span>{subs.length} sub</span>
                                    <ChevronDown className={classNames("size-3.5 transition-transform", isExpanded && "rotate-180")} aria-hidden />
                                  </button>
                                ) : (
                                  <span className="text-caption text-muted">—</span>
                                )}
                              </td>

                              <td className="tabular px-3 py-3 align-middle font-medium text-ink">
                                {c.default_gst_rate != null ? `${c.default_gst_rate}%` : "—"}
                              </td>

                              <td className="tabular px-3 py-3 align-middle font-medium text-ink">
                                {sales && Number(sales.revenue_inr) > 0 ? inr(sales.revenue_inr) : "—"}
                              </td>

                              <td className="px-3 py-3 align-middle">
                                <Pill tone={c.active ? "green" : "amber"}>{c.active ? "Visible" : "Hidden"}</Pill>
                              </td>

                              <td className="px-3 py-3 text-right align-middle">
                                <div className="flex justify-end gap-1.5">
                                  <Button size="sm" variant="secondary" className="rounded-full" onClick={() => startEdit(c)}>
                                    Edit
                                  </Button>
                                  <Button size="sm" variant="quiet" className="rounded-full" onClick={() => void remove(c as unknown as Json)}>
                                    Delete
                                  </Button>
                                </div>
                              </td>
                            </tr>

                            {isExpanded && subs.length > 0 && (
                              <tr>
                                <td colSpan={8} className="bg-[var(--pm-paper-soft)]/35 px-4 pb-4 pt-2 sm:px-6">
                                  <div className="overflow-hidden rounded-2xl bg-surface p-3.5 shadow-2xs">
                                    <div className="mb-2 flex items-center justify-between gap-2">
                                      <h4 className="text-caption font-bold text-ink">Subcategories in {c.name}</h4>
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        className="h-7 rounded-full px-3 text-[0.6875rem]"
                                        onClick={() => setForm({ ...BLANK, parent_id: c.id })}
                                      >
                                        <Plus className="size-3" aria-hidden />
                                        Add subcategory
                                      </Button>
                                    </div>
                                    <div className="divide-y divide-line/60">
                                      {subs.map((sub) => (
                                        <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-caption">
                                          <div className="flex items-center gap-2">
                                            <span className="font-semibold text-ink">{sub.name}</span>
                                            <span className="font-mono text-[0.6875rem] text-muted">{sub.id}</span>
                                            {sub.default_gst_rate != null && <Pill tone="blue">{sub.default_gst_rate}% GST</Pill>}
                                            <Pill tone={sub.active ? "green" : "amber"}>{sub.active ? "Visible" : "Hidden"}</Pill>
                                          </div>
                                          <div className="flex items-center gap-1.5">
                                            <Button size="sm" variant="secondary" className="h-7 rounded-full px-3 text-[0.6875rem]" onClick={() => startEdit(sub)}>
                                              Edit
                                            </Button>
                                            <Button size="sm" variant="quiet" className="h-7 rounded-full px-2.5 text-[0.6875rem]" onClick={() => void remove(sub as unknown as Json)}>
                                              Delete
                                            </Button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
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
              </div>
            )}
          </div>

          <Section
            title={form.isNew ? "New category" : `Edit · ${form.name}`}
            aside={
              !form.isNew ? (
                <button
                  type="button"
                  onClick={() => setForm({ ...BLANK })}
                  className="text-caption font-semibold text-primary hover:underline"
                >
                  + New
                </button>
              ) : undefined
            }
          >
            <form onSubmit={save} className="flex flex-col gap-3">
              {formThumb && (
                <div className="overflow-hidden rounded-xl border border-line bg-page p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={formThumb} alt={form.name || "Category preview"} className="h-28 w-full rounded-lg object-cover" />
                </div>
              )}
              <Input
                label="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value, id: form.isNew ? slug(e.target.value) : form.id })}
                required
              />
              <Pick
                label="Parent"
                value={form.parent_id}
                onChange={(v) => setForm({ ...form, parent_id: v })}
                options={[
                  ["", "None (top level)"],
                  ...tops.filter((t) => t.id !== form.id).map((t) => [t.id, t.name] as [string, string])
                ]}
              />
              <Area
                label="Description"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Helpful summary shown on category pages and product pickers..."
              />
              <Input label="Image URL / ID" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Order" type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} />
                <Input label="Default GST %" type="number" value={String(form.default_gst_rate)} onChange={(e) => setForm({ ...form, default_gst_rate: e.target.value })} />
              </div>
              <Check label="Visible in shop" checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
              <details className="rounded-xl border border-line bg-page/65 px-3.5 py-2.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-caption font-semibold text-ink">
                  <span>Advanced Settings (Auto Web ID)</span>
                  <span className="font-mono text-[0.6875rem] font-normal text-muted">
                    {form.id || slug(form.name || "category-slug")}
                  </span>
                </summary>
                <div className="mt-2.5 border-t border-line pt-2.5">
                  <Input
                    label="Web Address Slug (Auto)"
                    value={form.id}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    disabled={!form.isNew}
                    required={form.isNew && Boolean(form.name)}
                  />
                </div>
              </details>
              <div className="flex gap-2 pt-1">
                <Button type="submit" className="rounded-full px-5">
                  Save
                </Button>
                {!form.isNew && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="rounded-full border border-line !bg-surface"
                    onClick={() => setForm({ ...BLANK })}
                  >
                    Cancel
                  </Button>
                )}
              </div>
              {!form.isNew && (
                <Link
                  href={`/admin/products`}
                  className="pt-1 text-caption font-medium text-primary hover:underline"
                >
                  Browse products in {form.name} →
                </Link>
              )}
            </form>
          </Section>
        </div>
      )}
    </>
  );
}
