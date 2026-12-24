"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Download, FileSpreadsheet, LayoutGrid, List, Pencil, Plus, RefreshCw, Sparkles } from "lucide-react";
import { AdminPriceImportModal, downloadArrangedCatalogXlsx, type ExportSkuRow } from "@/components/admin/AdminPriceImportModal";
import { AdminProductCard, type AdminCardVariant, type AdminListingProduct } from "@/components/admin/AdminProductCard";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, Pick, Pill } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, inr, revalidateStorefront, rpc, type Json } from "@/lib/backend/admin";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import { calculateDiscountedPrice, computeDiscountPercent } from "@/lib/discount";
import { classNames } from "@/lib/format";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import { useToast } from "@/state/toast";

function listThumbUrl(slug: string, cover?: string | null): string | null {
  const id = cover?.trim() || localProductImages(slug)?.[0]?.trim() || "";
  return id ? imageUrl(id, { fit: "scale", width: 100 }) : null;
}

function variantOptionChips(v: AdminCardVariant): string[] {
  const opts = v.options;
  if (!opts || typeof opts !== "object" || Array.isArray(opts)) return [];
  const out: string[] = [];
  for (const [k, raw] of Object.entries(opts)) {
    const val = raw === null || raw === undefined ? "" : String(raw).trim();
    if (!val) continue;
    if (k.toLowerCase() === "size" && val.toLowerCase() === v.title.trim().toLowerCase()) continue;
    out.push(`${k}: ${val}`);
  }
  return out;
}

export default function AdminProductsPage() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [show, setShow] = useState("active");
  const [viewMode, setViewMode] = useState<"list" | "cards">("list");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ price: "", mrp: "", stock: "" });
  const [savingVariant, setSavingVariant] = useState(false);

  const [discountTarget, setDiscountTarget] = useState<{ id: string; name: string } | null>(null);
  const [discountPctInput, setDiscountPctInput] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [syncingMp, setSyncingMp] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const exportCatalogExcel = async () => {
    setExportingExcel(true);
    try {
      const filename = await downloadArrangedCatalogXlsx({
        category: category || undefined,
        status: show,
        search: search || undefined
      });
      toast.push(`Exported ${filename}`, "success");
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setExportingExcel(false);
    }
  };

  const syncMarketplacePrices = async () => {
    setSyncingMp(true);
    try {
      const { data: sess } = await db().auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        toast.push("Sign in again to sync marketplace prices.", "error");
        return;
      }
      const res = await fetch("/api/admin/marketplace-price/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ force: true })
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        checked?: number;
        updated?: number;
        blocked?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        toast.push(json.error ?? "Could not sync marketplace prices.", "error");
        return;
      }
      if (!json.checked) {
        toast.push("No products have Amazon or Flipkart links yet.", "info");
      } else {
        toast.push(
          `Updated ${json.updated ?? 0} of ${json.checked} links${json.blocked ? ` (${json.blocked} blocked by bot check)` : ""}.`,
          "success"
        );
      }
      q.reload();
    } catch {
      toast.push("Network error syncing marketplace prices.", "error");
    } finally {
      setSyncingMp(false);
    }
  };

  const q = useAdminQuery(async () => {
    const client = db();
    const [active, archived, cats, ser, variants] = await Promise.all([
      client
        .from("product_listing")
        .select("id,slug,name,category_id,series_id,published,featured,enquiry_only,min_price_inr,max_price_inr,in_stock,cover_image")
        .order("name")
        .limit(2000),
      client.from("products").select("id,slug,name,category_id,series_id").not("deleted_at", "is", null).order("name").limit(500),
      client.from("categories").select("id,name,parent_id").order("sort_order"),
      client.from("series").select("id,name").order("rank"),
      client
        .from("product_variants")
        .select("id,product_id,sku,title,options,price_mode,price_inr,compare_at_inr,stock,track_inventory,available,sort_order,pack_qty")
        .eq("pack_qty", 1)
        .order("sort_order")
        .limit(5000)
    ]);
    if (active.error) throw new Error(active.error.message);
    return {
      active: (active.data ?? []) as AdminListingProduct[],
      archived: (archived.data ?? []) as AdminListingProduct[],
      cats: (cats.data ?? []) as { id: string; name: string; parent_id: string | null }[],
      series: (ser.data ?? []) as { id: string; name: string }[],
      variants: (variants.data ?? []) as AdminCardVariant[]
    };
  });

  const catMap = useMemo(() => new Map((q.data?.cats ?? []).map((c) => [c.id, c.name])), [q.data?.cats]);
  const seriesMap = useMemo(() => new Map((q.data?.series ?? []).map((s) => [s.id, s.name])), [q.data?.series]);
  const topCats = useMemo(() => (q.data?.cats ?? []).filter((c) => !c.parent_id), [q.data?.cats]);

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, AdminCardVariant[]>();
    for (const v of q.data?.variants ?? []) {
      const list = map.get(v.product_id) ?? [];
      list.push(v);
      map.set(v.product_id, list);
    }
    return map;
  }, [q.data?.variants]);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = show === "archived" ? q.data?.archived ?? [] : q.data?.active ?? [];
    return list
      .filter(
        (p) =>
          (!needle ||
            p.name.toLowerCase().includes(needle) ||
            p.slug.toLowerCase().includes(needle) ||
            (variantsByProduct.get(p.id) ?? []).some(
              (v) => v.sku.toLowerCase().includes(needle) || v.title.toLowerCase().includes(needle)
            )) &&
          (!category || p.category_id === category)
      )
      .filter((p) => (show === "draft" ? !p.published : show === "published" ? Boolean(p.published) : true));
  }, [q.data, search, category, show, variantsByProduct]);

  const toggleExpand = (productId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const visibleSlice = rows.slice(0, 300);
  const allExpanded = visibleSlice.length > 0 && visibleSlice.every((p) => expandedIds.has(p.id));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
      return;
    }
    setExpandedIds(new Set(visibleSlice.map((p) => p.id)));
  };

  const startVariantEdit = (v: AdminCardVariant) => {
    setEditingVariantId(v.id);
    setEditDraft({
      price: v.price_inr === null ? "" : String(v.price_inr),
      mrp: v.compare_at_inr === null ? "" : String(v.compare_at_inr),
      stock: String(v.stock ?? 0)
    });
  };

  const saveVariantInline = async (v: AdminCardVariant, productSlug: string) => {
    const nextPrice = editDraft.price.trim() === "" ? null : Number(editDraft.price);
    const nextMrp = editDraft.mrp.trim() === "" ? null : Number(editDraft.mrp);
    const nextStock = editDraft.stock.trim() === "" ? v.stock : Math.max(0, Math.round(Number(editDraft.stock)));
    if (nextPrice !== null && (!Number.isFinite(nextPrice) || nextPrice < 0)) {
      toast.push("Enter a valid selling price.", "error");
      return;
    }
    if (nextMrp !== null && (!Number.isFinite(nextMrp) || nextMrp < 0)) {
      toast.push("Enter a valid MRP.", "error");
      return;
    }
    setSavingVariant(true);
    try {
      const { error } = await db()
        .from("product_variants")
        .update({
          price_mode: nextPrice === null ? "on_request" : "fixed",
          price_inr: nextPrice,
          compare_at_inr: nextMrp,
          stock: nextStock
        })
        .eq("id", v.id);
      if (error) throw new Error(error.message);
      void revalidateStorefront("catalog", productSlug);
      setEditingVariantId(null);
      toast.push(`Updated ${v.title} pricing.`, "success");
      q.reload();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setSavingVariant(false);
    }
  };

  const act = async (label: string, work: () => Promise<unknown>) => {
    try {
      await work();
      toast.push(label, "success");
      q.reload();
    } catch (e) {
      toast.push((e as Error).message, "error");
    }
  };

  const openDiscountModal = (product: Json) => {
    const list = (variantsByProduct.get(product.id) ?? []).filter((v) => v.price_mode === "fixed");
    const pcts = list.map((v) => computeDiscountPercent(v.price_inr, v.compare_at_inr)).filter((n) => n > 0);
    setDiscountPctInput(pcts.length ? String(Math.max(...pcts)) : "15");
    setDiscountTarget({ id: product.id, name: product.name });
  };

  const applyQuickDiscount = async () => {
    if (!discountTarget) return;
    const pct = discountPctInput.trim() === "" ? 0 : Number(discountPctInput);
    if (!Number.isFinite(pct) || pct < 0 || pct > 95) {
      toast.push("Enter a discount between 0% (clear) and 95%.", "error");
      return;
    }
    setSavingDiscount(true);
    try {
      const { data: rowsToUpdate, error: fetchErr } = await db()
        .from("product_variants")
        .select("id,price_inr,compare_at_inr")
        .eq("product_id", discountTarget.id)
        .eq("price_mode", "fixed");
      if (fetchErr) throw new Error(fetchErr.message);

      const updates = (rowsToUpdate ?? []).flatMap((v) => {
        const next = calculateDiscountedPrice(
          v.price_inr === null ? null : Number(v.price_inr),
          v.compare_at_inr === null ? null : Number(v.compare_at_inr),
          pct
        );
        if (!next) return [];
        return [{ id: v.id, price_inr: next.priceInr, compare_at_inr: next.compareAtInr }];
      });

      if (updates.length === 0) {
        toast.push("This product has no priced fixed variants to discount.", "error");
        return;
      }

      const results = await Promise.all(
        updates.map((u) => db().from("product_variants").update({ price_inr: u.price_inr, compare_at_inr: u.compare_at_inr }).eq("id", u.id))
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw new Error(firstErr.message);

      toast.push(
        pct <= 0 ? `Discount cleared on ${discountTarget.name}.` : `Applied ${Math.round(pct)}% discount on ${discountTarget.name}.`,
        "success"
      );
      setDiscountTarget(null);
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setSavingDiscount(false);
    }
  };

  const modalPreview = useMemo(() => {
    if (!discountTarget) return [];
    const pct = discountPctInput.trim() === "" ? 0 : Number(discountPctInput);
    if (!Number.isFinite(pct) || pct < 0 || pct > 95) return [];
    return (variantsByProduct.get(discountTarget.id) ?? [])
      .filter((v) => v.price_mode === "fixed")
      .slice(0, 4)
      .map((v) => ({
        id: v.id,
        title: v.title,
        next: calculateDiscountedPrice(v.price_inr, v.compare_at_inr, pct),
        pct: Math.round(pct)
      }));
  }, [discountTarget, discountPctInput, variantsByProduct]);

  const exportSkuRows = useMemo<ExportSkuRow[]>(() => {
    const prodMap = new Map((q.data?.active ?? []).map((p) => [p.id, p]));
    return (q.data?.variants ?? []).flatMap((v) => {
      const prod = prodMap.get(v.product_id);
      if (!prod) return [];
      return [
        {
          sku: v.sku,
          productSlug: prod.slug,
          productName: prod.name,
          seriesId: prod.series_id ?? "",
          size: v.title,
          priceInr: v.price_inr,
          mrpInr: v.compare_at_inr
        }
      ];
    });
  }, [q.data?.active, q.data?.variants]);

  const statusCounts = useMemo(() => {
    const activeList = q.data?.active ?? [];
    const archivedList = q.data?.archived ?? [];
    return {
      active: activeList.length,
      published: activeList.filter((p) => p.published).length,
      draft: activeList.filter((p) => !p.published).length,
      archived: archivedList.length
    };
  }, [q.data]);

  return (
    <>
      <AdminPageHeader
        title="Products"
        lede="Expand any product row in List view to inspect and edit all variants and prices."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Products" }]}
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
              loading={exportingExcel}
              disabled={exportingExcel}
              onClick={() => void exportCatalogExcel()}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <Download className="size-3.5" aria-hidden />
              Export Excel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setImportOpen(true)}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              Import Excel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={syncingMp}
              disabled={syncingMp}
              onClick={() => void syncMarketplacePrices()}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Marketplace sync
            </Button>
            <ButtonLink href="/admin/products/new" size="sm" className="rounded-full">
              <Plus className="size-4" aria-hidden />
              New product
            </ButtonLink>
          </div>
        }
      />

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-line/70 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Product status filter">
          {(
            [
              ["active", "All active", statusCounts.active],
              ["published", "Live", statusCounts.published],
              ["draft", "Drafts", statusCounts.draft],
              ["archived", "Archived", statusCounts.archived]
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setShow(key)}
              className={classNames(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
                show === key ? "bg-ink text-page" : "bg-subtle/75 text-ink-soft hover:bg-subtle hover:text-ink"
              )}
            >
              <span>{label}</span>
              <span className={classNames("tabular text-[0.6875rem]", show === key ? "text-page/80" : "text-muted")}>
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, slug, SKU or size"
          />
          <Pick
            label="Category"
            value={category}
            onChange={setCategory}
            options={[["", "All categories"], ...topCats.map((c) => [c.id, c.name] as [string, string])]}
          />
        </div>
      </div>

      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}
      {q.loading && !q.data ? (
        <Loading what="Loading products" />
      ) : viewMode === "cards" ? (
        rows.length === 0 ? (
          <div className="rounded-2xl bg-subtle/45 py-12 text-center">
            <p className="text-body font-medium text-ink">No matching products found</p>
            <div className="mt-4">
              <ButtonLink href="/admin/products/new" size="sm" className="rounded-full">
                Create new product
              </ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleSlice.map((p) => (
                <AdminProductCard
                  key={p.id}
                  product={p}
                  categoryName={catMap.get(p.category_id) ?? p.category_id}
                  seriesName={p.series_id ? seriesMap.get(p.series_id) ?? null : null}
                  variants={variantsByProduct.get(p.id) ?? []}
                  archived={show === "archived"}
                  onReload={q.reload}
                />
              ))}
            </div>
            {rows.length > 300 && (
              <p className="pt-4 text-center text-caption text-muted">Showing first 300 of {rows.length}.</p>
            )}
          </>
        )
      ) : visibleSlice.length === 0 ? (
        <div className="rounded-2xl bg-subtle/45 py-12 text-center">
          <p className="text-body font-medium text-ink">No matching products found</p>
          <div className="mt-4">
            <ButtonLink href="/admin/products/new" size="sm" className="rounded-full">
              Create new product
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-subtle/50 p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-caption text-muted">
              Click any product or <strong className="font-semibold text-ink">Variants</strong> pill to expand all sizes and prices.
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
            <table className="w-full min-w-[52rem] border-collapse text-left text-body-sm">
              <thead>
                <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                  <th className="w-10 px-3 py-3">
                    <span className="sr-only">Expand</span>
                  </th>
                  <th className="px-3 py-3">Product &amp; Frame</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Variants</th>
                  <th className="px-3 py-3">Price Range</th>
                  <th className="px-3 py-3">Stock</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {visibleSlice.map((p) => {
                  const pVariants = variantsByProduct.get(p.id) ?? [];
                  const isExpanded = expandedIds.has(p.id);
                  const fixedVariants = pVariants.filter((v) => v.price_mode === "fixed" && v.price_inr !== null);
                  const maxDisc = fixedVariants.reduce(
                    (best, v) => Math.max(best, computeDiscountPercent(v.price_inr, v.compare_at_inr)),
                    0
                  );
                  const priceLabel = p.enquiry_only
                    ? "Enquiry only"
                    : p.min_price_inr === null || p.min_price_inr === undefined
                      ? "On request"
                      : p.min_price_inr === p.max_price_inr
                        ? inr(p.min_price_inr)
                        : `${inr(p.min_price_inr)} – ${inr(p.max_price_inr)}`;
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
                            aria-label={`${isExpanded ? "Collapse" : "Expand"} variants for ${p.name}`}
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
                              <Link
                                href={`/admin/products/${p.slug}/edit`}
                                className="font-semibold text-ink hover:text-primary hover:underline"
                              >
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
                              isExpanded
                                ? "bg-primary text-onprimary"
                                : "bg-subtle text-ink hover:bg-[var(--pm-paper-soft)]"
                            )}
                          >
                            <span>{pVariants.length} {pVariants.length === 1 ? "variant" : "variants"}</span>
                            <ChevronDown
                              className={classNames("size-3.5 transition-transform", isExpanded && "rotate-180")}
                              aria-hidden
                            />
                          </button>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tabular font-semibold text-ink">{priceLabel}</span>
                            {maxDisc > 0 && <Pill tone="amber">-{maxDisc}% off</Pill>}
                          </div>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          {p.in_stock === undefined ? "" : <Pill tone={p.in_stock ? "green" : "red"}>{p.in_stock ? "In stock" : "Out"}</Pill>}
                        </td>

                        <td className="px-3 py-3 align-middle">
                          {show === "archived" ? <Pill>Archived</Pill> : <Pill tone={p.published ? "green" : "amber"}>{p.published ? "Live" : "Draft"}</Pill>}
                        </td>

                        <td className="px-3 py-3 text-right align-middle">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {show === "archived" ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                className="rounded-full"
                                onClick={() => void act("Restored as a draft", () => rpc("admin_restore_product", { p_product_id: p.id, p_publish: false }))}
                              >
                                Restore
                              </Button>
                            ) : (
                              <>
                                {!p.enquiry_only && fixedVariants.length > 0 && (
                                  <Button size="sm" variant="secondary" className="rounded-full" onClick={() => openDiscountModal(p)}>
                                    Discount
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="rounded-full"
                                  onClick={() =>
                                    void act(p.published ? "Unpublished" : "Published", () =>
                                      rpc("admin_upsert_product", { p: { id: p.id, published: !p.published } })
                                    )
                                  }
                                >
                                  {p.published ? "Unpublish" : "Publish"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="quiet"
                                  className="rounded-full"
                                  onClick={() => {
                                    if (window.confirm(`Archive "${p.name}"? It disappears from the shop but keeps its order history.`)) {
                                      void act("Archived", () => rpc("admin_delete_product", { p_product_id: p.id }));
                                    }
                                  }}
                                >
                                  Archive
                                </Button>
                              </>
                            )}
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
                                    All Variants &amp; Prices — {p.name}
                                  </h3>
                                  <p className="text-caption text-muted">
                                    {pVariants.length} {pVariants.length === 1 ? "variant" : "variants"} · {PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "Excl. GST"}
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

                              {pVariants.length === 0 ? (
                                <p className="py-4 text-caption text-muted">No variants configured for this product yet.</p>
                              ) : (
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[44rem] border-collapse text-left text-caption">
                                    <thead>
                                      <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">
                                        <th className="px-3 py-2">Variant / Size</th>
                                        <th className="px-3 py-2">Options</th>
                                        <th className="px-3 py-2">SKU</th>
                                        <th className="px-3 py-2">Original MRP ₹</th>
                                        <th className="px-3 py-2">Selling Price ₹</th>
                                        <th className="px-3 py-2">Stock</th>
                                        <th className="px-3 py-2 text-right">Quick edit</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-line/50">
                                      {pVariants.map((v) => {
                                        const opts = variantOptionChips(v);
                                        const discPct = computeDiscountPercent(v.price_inr, v.compare_at_inr);
                                        const isEditingThis = editingVariantId === v.id;
                                        return (
                                          <tr key={v.id} className="hover:bg-subtle/35">
                                            <td className="px-3 py-2.5 font-semibold text-ink">
                                              {v.title}
                                              {!v.available && (
                                                <span className="ml-1.5 rounded bg-subtle px-1.5 py-0.5 text-[0.625rem] font-medium text-muted">
                                                  Unavailable
                                                </span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2.5">
                                              {opts.length > 0 ? (
                                                <div className="flex flex-wrap gap-1">
                                                  {opts.map((o) => (
                                                    <span key={o} className="rounded-full bg-subtle px-2 py-0.5 text-[0.6875rem] text-ink">
                                                      {o}
                                                    </span>
                                                  ))}
                                                </div>
                                              ) : (
                                                <span className="text-muted">—</span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2.5 font-mono text-muted">{v.sku || "—"}</td>
                                            <td className="tabular px-3 py-2.5">
                                              {isEditingThis ? (
                                                <input
                                                  type="number"
                                                  step="0.01"
                                                  value={editDraft.mrp}
                                                  onChange={(e) => setEditDraft((cur) => ({ ...cur, mrp: e.target.value }))}
                                                  placeholder="MRP ₹"
                                                  aria-label={`MRP for ${v.title}`}
                                                  className="h-8 w-24 rounded-lg border border-line-strong bg-page px-2 text-caption"
                                                />
                                              ) : v.compare_at_inr ? (
                                                <span className="text-muted line-through">{inr(v.compare_at_inr)}</span>
                                              ) : (
                                                <span className="text-muted">—</span>
                                              )}
                                            </td>
                                            <td className="tabular px-3 py-2.5">
                                              {isEditingThis ? (
                                                <input
                                                  type="number"
                                                  step="0.01"
                                                  value={editDraft.price}
                                                  onChange={(e) => setEditDraft((cur) => ({ ...cur, price: e.target.value }))}
                                                  placeholder="Price ₹"
                                                  aria-label={`Selling price for ${v.title}`}
                                                  className="h-8 w-24 rounded-lg border border-line-strong bg-page px-2 text-caption font-semibold"
                                                />
                                              ) : v.price_mode === "on_request" || v.price_inr === null ? (
                                                <span className="font-medium text-muted">On request</span>
                                              ) : (
                                                <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                                                  <span>{inr(v.price_inr)}</span>
                                                  {discPct > 0 && (
                                                    <span className="rounded-full bg-danger px-1.5 py-0.5 text-[0.625rem] font-bold text-onprimary">
                                                      -{discPct}%
                                                    </span>
                                                  )}
                                                </span>
                                              )}
                                            </td>
                                            <td className="tabular px-3 py-2.5">
                                              {isEditingThis ? (
                                                <input
                                                  type="number"
                                                  min={0}
                                                  value={editDraft.stock}
                                                  onChange={(e) => setEditDraft((cur) => ({ ...cur, stock: e.target.value }))}
                                                  aria-label={`Stock for ${v.title}`}
                                                  className="h-8 w-16 rounded-lg border border-line-strong bg-page px-2 text-caption"
                                                />
                                              ) : v.track_inventory ? (
                                                <span className={v.stock > 0 ? "text-ink" : "font-semibold text-danger"}>
                                                  {v.stock}
                                                </span>
                                              ) : v.available ? (
                                                <span className="font-medium text-emerald-700">In stock</span>
                                              ) : (
                                                <span className="font-medium text-danger">Unavailable</span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right">
                                              {isEditingThis ? (
                                                <div className="inline-flex items-center gap-1">
                                                  <Button
                                                    type="button"
                                                    size="sm"
                                                    loading={savingVariant}
                                                    disabled={savingVariant}
                                                    onClick={() => void saveVariantInline(v, p.slug)}
                                                    className="h-7 rounded-full px-3 text-[0.6875rem]"
                                                  >
                                                    Save
                                                  </Button>
                                                  <button
                                                    type="button"
                                                    disabled={savingVariant}
                                                    onClick={() => setEditingVariantId(null)}
                                                    className="rounded-full px-2 py-1 text-[0.6875rem] text-muted hover:text-ink"
                                                  >
                                                    Cancel
                                                  </button>
                                                </div>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => startVariantEdit(v)}
                                                  className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-medium text-ink hover:bg-[var(--pm-paper-soft)]"
                                                >
                                                  <Pencil className="size-3" aria-hidden />
                                                  Edit price
                                                </button>
                                              )}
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
          {rows.length > 300 && (
            <p className="px-2 pt-2 text-caption text-muted">Showing the first 300 of {rows.length}. Use search to narrow down.</p>
          )}
        </div>
      )}

      <Modal
        open={Boolean(discountTarget)}
        onClose={() => !savingDiscount && setDiscountTarget(null)}
        title={discountTarget ? `Set discount · ${discountTarget.name}` : "Set discount"}
        description="Applies a percentage discount across all priced sizes for this product by updating selling Price ₹ and original MRP ₹."
        size="sm"
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Discount percentage (0 to clear)"
            type="number"
            min={0}
            max={95}
            value={discountPctInput}
            onChange={(e) => setDiscountPctInput(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            {[10, 15, 20, 25, 30, 0].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDiscountPctInput(String(preset))}
                className="min-h-8 rounded-full bg-subtle px-3 text-caption font-medium text-ink hover:bg-hair"
              >
                {preset === 0 ? "Clear (0%)" : `-${preset}%`}
              </button>
            ))}
          </div>
          {modalPreview.length > 0 && (
            <div className="rounded-xl bg-subtle/50 p-3 text-caption">
              <p className="mb-1.5 font-semibold text-ink">Preview</p>
              <ul className="space-y-1 text-muted">
                {modalPreview.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{item.title}</span>
                    {item.next ? (
                      <span className="whitespace-nowrap font-medium text-ink">
                        {item.next.compareAtInr ? (
                          <>
                            <span className="mr-1.5 text-muted line-through">{inr(item.next.compareAtInr)}</span>
                            {inr(item.next.priceInr)} <span className="text-danger">(-{item.pct}%)</span>
                          </>
                        ) : (
                          <span>{inr(item.next.priceInr)} (MRP)</span>
                        )}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" disabled={savingDiscount} onClick={() => setDiscountTarget(null)}>
              Cancel
            </Button>
            <Button loading={savingDiscount} onClick={() => void applyQuickDiscount()}>
              Apply discount
            </Button>
          </div>
        </div>
      </Modal>

      <AdminPriceImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onApplied={q.reload}
        exportRows={exportSkuRows}
        activeFilters={{ category, status: show, search }}
      />
    </>
  );
}
