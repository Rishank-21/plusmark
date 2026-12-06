"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, LayoutGrid, List, Plus, RefreshCw } from "lucide-react";
import { AdminPriceImportModal, type ExportSkuRow } from "@/components/admin/AdminPriceImportModal";
import { AdminProductCard, type AdminCardVariant, type AdminListingProduct } from "@/components/admin/AdminProductCard";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, Pick, Pill, SimpleTable } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, inr, rpc, type Json } from "@/lib/backend/admin";
import { calculateDiscountedPrice, computeDiscountPercent } from "@/lib/discount";
import { classNames } from "@/lib/format";
import { useToast } from "@/state/toast";

export default function AdminProductsPage() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [show, setShow] = useState("active");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [discountTarget, setDiscountTarget] = useState<{ id: string; name: string } | null>(null);
  const [discountPctInput, setDiscountPctInput] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [syncingMp, setSyncingMp] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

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
        .select("id,product_id,sku,title,price_mode,price_inr,compare_at_inr,stock,track_inventory,available,sort_order,pack_qty")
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
      .filter((p) => (!needle || p.name.toLowerCase().includes(needle) || p.slug.includes(needle)) && (!category || p.category_id === category))
      .filter((p) => (show === "draft" ? !p.published : show === "published" ? Boolean(p.published) : true));
  }, [q.data, search, category, show]);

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
        lede="Manage pricing, stock, photos and series cleanly from one place."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Products" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-subtle p-0.5">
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
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={classNames(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold transition-colors",
                  viewMode === "table" ? "bg-ink text-page" : "text-muted hover:text-ink"
                )}
              >
                <List className="size-3.5" aria-hidden />
                Table
              </button>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setImportOpen(true)}
              className="rounded-full !border-0 !bg-surface !text-ink ring-1 ring-line hover:!bg-subtle"
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              Bulk prices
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
          <Input label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by product name or slug" />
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
              {rows.slice(0, 300).map((p) => (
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
      ) : (
        <div className="rounded-2xl bg-subtle/50 p-2">
          <SimpleTable
            head={["Product", "Category", "Price & Discount", "Stock", "Status", ""]}
            empty="No products match."
            rows={rows.slice(0, 300).map((p) => {
              const pVariants = variantsByProduct.get(p.id) ?? [];
              const fixedVariants = pVariants.filter((v) => v.price_mode === "fixed");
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
              return [
                <Link key="n" href={`/admin/products/${p.slug}/edit`} className="font-medium text-primary underline-offset-4 hover:underline">
                  {p.name}
                </Link>,
                catMap.get(p.category_id) ?? p.category_id,
                <div key="pr" className="flex flex-wrap items-center gap-1.5">
                  <span>{priceLabel}</span>
                  {maxDisc > 0 && <Pill tone="amber">-{maxDisc}% off</Pill>}
                </div>,
                p.in_stock === undefined ? "" : <Pill key="s" tone={p.in_stock ? "green" : "red"}>{p.in_stock ? "In stock" : "Out of stock"}</Pill>,
                show === "archived" ? <Pill key="a">Archived</Pill> : <Pill key="p" tone={p.published ? "green" : "amber"}>{p.published ? "Live" : "Draft"}</Pill>,
                <div key="a" className="flex flex-wrap gap-2">
                  {show === "archived" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void act("Restored as a draft", () => rpc("admin_restore_product", { p_product_id: p.id, p_publish: false }))}
                    >
                      Restore
                    </Button>
                  ) : (
                    <>
                      {!p.enquiry_only && fixedVariants.length > 0 && (
                        <Button size="sm" variant="secondary" onClick={() => openDiscountModal(p)}>
                          Discount
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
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
              ];
            })}
          />
          {rows.length > 300 && <p className="px-2 pt-2 text-caption text-muted">Showing the first 300 of {rows.length}. Use search to narrow down.</p>}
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
      />
    </>
  );
}
