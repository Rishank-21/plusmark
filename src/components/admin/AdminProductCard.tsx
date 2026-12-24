"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, ImageOff, Pencil, Percent, Sparkles, Star, Trash2, X } from "lucide-react";
import { Pill } from "@/components/admin/kit";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { Button } from "@/components/ui/Button";
import { db, revalidateStorefront, rpc } from "@/lib/backend/admin";
import { calculateDiscountedPrice, computeDiscountPercent } from "@/lib/discount";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import { classNames, formatInr } from "@/lib/format";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import { productPath } from "@/lib/product-urls";
import { useToast } from "@/state/toast";

export interface AdminListingProduct {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id?: string | null;
  published?: boolean;
  featured?: boolean;
  enquiry_only?: boolean;
  min_price_inr?: number | null;
  max_price_inr?: number | null;
  in_stock?: boolean;
  cover_image?: string | null;
}

export interface AdminCardVariant {
  id: string;
  product_id: string;
  sku: string;
  title: string;
  options?: Record<string, unknown> | null;
  price_mode: string;
  price_inr: number | null;
  compare_at_inr: number | null;
  stock: number;
  track_inventory: boolean;
  available: boolean;
  pack_qty?: number | null;
  sort_order: number;
}

function resolveCardCandidates(slug: string, coverImage?: string | null): string[] {
  const candidates: string[] = [];
  const pushUnique = (raw: string | null | undefined) => {
    const clean = raw?.trim();
    if (!clean) return;
    const url = imageUrl(clean, { fit: "limit", width: 800 });
    if (!candidates.includes(url)) candidates.push(url);
  };
  pushUnique(coverImage);
  for (const fallbackId of localProductImages(slug) ?? []) {
    pushUnique(fallbackId);
  }
  return candidates;
}

function compactSizeChip(label: string): string {
  return label.replace(/\s*x\s*/gi, "×").trim();
}

export function AdminProductCard({
  product,
  categoryName,
  seriesName,
  variants,
  archived = false,
  onReload
}: {
  product: AdminListingProduct;
  categoryName: string;
  seriesName: string | null;
  variants: AdminCardVariant[];
  archived?: boolean;
  onReload: () => void;
}) {
  const toast = useToast();
  const [imgAttempt, setImgAttempt] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(() => variants[0]?.id ?? "");
  const [quickOpen, setQuickOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const singleVariants = useMemo(
    () => variants.filter((v) => (v.pack_qty ?? 1) === 1 && !/\bpack\s+of\s+[2-9]/i.test(v.title)),
    [variants]
  );

  // Quick edit inputs for active variant & product
  const activeVariant = useMemo(
    () => singleVariants.find((v) => v.id === selectedVariantId) ?? singleVariants[0] ?? null,
    [selectedVariantId, singleVariants]
  );

  const [nameInput, setNameInput] = useState(product.name);
  const [priceInput, setPriceInput] = useState("");
  const [mrpInput, setMrpInput] = useState("");
  const [stockInput, setStockInput] = useState("");
  const [discountInput, setDiscountInput] = useState("");

  useEffect(() => {
    setNameInput(product.name);
  }, [product.name]);

  useEffect(() => {
    setImgAttempt(0);
  }, [product.slug, product.cover_image]);

  useEffect(() => {
    if (!activeVariant) {
      setPriceInput("");
      setMrpInput("");
      setStockInput("");
      return;
    }
    setPriceInput(activeVariant.price_inr === null ? "" : String(activeVariant.price_inr));
    setMrpInput(activeVariant.compare_at_inr === null ? "" : String(activeVariant.compare_at_inr));
    setStockInput(String(activeVariant.stock ?? 0));
  }, [activeVariant]);

  const maxDiscountPct = useMemo(
    () =>
      singleVariants.reduce(
        (best, v) => Math.max(best, computeDiscountPercent(v.price_inr, v.compare_at_inr)),
        0
      ),
    [singleVariants]
  );

  const activeDiscPct = activeVariant
    ? computeDiscountPercent(activeVariant.price_inr, activeVariant.compare_at_inr)
    : 0;

  const imageCandidates = useMemo(
    () => resolveCardCandidates(product.slug, product.cover_image),
    [product.slug, product.cover_image]
  );
  const imgSrc = imageCandidates[imgAttempt] ?? null;

  const runAction = async (label: string, work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      void revalidateStorefront("catalog", product.slug);
      toast.push(label, "success");
      onReload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const saveVariantInline = async () => {
    if (!activeVariant) return;
    const nextPrice = priceInput.trim() === "" ? null : Number(priceInput);
    const nextMrp = mrpInput.trim() === "" ? null : Number(mrpInput);
    const nextStock = stockInput.trim() === "" ? activeVariant.stock : Math.max(0, Math.round(Number(stockInput)));
    if (nextPrice !== null && (!Number.isFinite(nextPrice) || nextPrice < 0)) {
      toast.push("Enter a valid selling price.", "error");
      return;
    }
    if (nextMrp !== null && (!Number.isFinite(nextMrp) || nextMrp < 0)) {
      toast.push("Enter a valid MRP.", "error");
      return;
    }
    await runAction("Price & variant updated.", async () => {
      const { error } = await db()
        .from("product_variants")
        .update({
          price_mode: nextPrice === null ? "on_request" : "fixed",
          price_inr: nextPrice,
          compare_at_inr: nextMrp,
          stock: nextStock
        })
        .eq("id", activeVariant.id);
      if (error) throw new Error(error.message);
      if (nameInput.trim() && nameInput.trim() !== product.name) {
        await rpc("admin_upsert_product", { p: { id: product.id, name: nameInput.trim() } });
      }
    });
  };

  const applyAllVariantDiscount = async (pct: number) => {
    const fixedVariants = variants.filter((v) => v.price_mode === "fixed" && v.price_inr !== null);
    if (fixedVariants.length === 0) {
      toast.push("Add at least one fixed price before applying a discount.", "error");
      return;
    }
    await runAction(
      pct <= 0 ? `Discount cleared on ${product.name}.` : `Applied ${Math.round(pct)}% off to ${product.name}.`,
      async () => {
        const results = await Promise.all(
          fixedVariants.flatMap((v) => {
            const next = calculateDiscountedPrice(
              v.price_inr === null ? null : Number(v.price_inr),
              v.compare_at_inr === null ? null : Number(v.compare_at_inr),
              pct
            );
            if (!next) return [];
            return [
              db()
                .from("product_variants")
                .update({ price_inr: next.priceInr, compare_at_inr: next.compareAtInr })
                .eq("id", v.id)
            ];
          })
        );
        const err = results.find((r) => r.error)?.error;
        if (err) throw new Error(err.message);
        setDiscountInput(pct <= 0 ? "" : String(Math.round(pct)));
      }
    );
  };

  const quickSizes = singleVariants.slice(0, 4);
  const extraSizes = Math.max(0, singleVariants.length - quickSizes.length);

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-shadow hover:shadow-card">
      {/* Storefront-style borderless product image frame */}
      <div className="relative aspect-[4/3] overflow-hidden bg-surface p-4">
        <Link href={`/admin/products/${product.slug}/edit`} className="block h-full w-full">
          {imgSrc ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={imgSrc}
              alt={product.name}
              referrerPolicy="no-referrer"
              onError={() => setImgAttempt((n) => n + 1)}
              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-xl bg-subtle/50 px-3 text-center">
              <ImageOff className="size-5 text-muted" aria-hidden />
              <span className="text-caption font-medium text-muted">No photo</span>
            </div>
          )}
        </Link>

        {/* Top left status badges */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {archived ? (
            <Pill tone="grey">Archived</Pill>
          ) : (
            <Pill tone={product.published ? "green" : "amber"}>{product.published ? "Live" : "Draft"}</Pill>
          )}
          {maxDiscountPct > 0 && !archived && (
            <span className="inline-flex items-center rounded-full bg-danger px-2 py-0.5 text-[0.6875rem] font-semibold text-onprimary shadow-sm">
              -{maxDiscountPct}%
            </span>
          )}
        </div>

        {/* Top right quick favorite / featured star & live preview */}
        {!archived && (
          <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(product.featured ? "Removed from featured" : "Marked as featured", () =>
                  rpc("admin_upsert_product", { p: { id: product.id, featured: !product.featured } })
                )
              }
              title={product.featured ? "Featured on storefront" : "Mark as featured"}
              aria-label="Toggle featured"
              className={classNames(
                "flex size-8 items-center justify-center rounded-full bg-subtle/85 backdrop-blur transition-colors",
                product.featured ? "text-amber-500" : "text-muted hover:text-ink"
              )}
            >
              <Star className={classNames("size-4", product.featured && "fill-current")} aria-hidden />
            </button>
            <StorefrontLink
              href={productPath(product.slug)}
              target="_blank"
              title="Open live storefront page"
              aria-label={`View ${product.name} live`}
              className="flex size-8 items-center justify-center rounded-full bg-subtle/85 text-muted backdrop-blur transition-colors hover:text-ink"
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </StorefrontLink>
          </div>
        )}
      </div>

      {/* Storefront card body */}
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="min-w-0">
          <p className="truncate text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-muted">
            {categoryName}
            {seriesName ? ` · ${seriesName}` : ""}
          </p>
          <h3 className="mt-0.5 text-body font-bold leading-snug text-ink">
            <Link href={`/admin/products/${product.slug}/edit`} className="hover:underline underline-offset-4">
              <span className="line-clamp-2">{product.name}</span>
            </Link>
          </h3>
        </div>

        {/* Interactive Size Pills */}
        {variants.length > 0 && !archived ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {quickSizes.map((v) => {
              const selected = activeVariant?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  className={classNames(
                    "inline-flex min-h-7 items-center rounded-full px-2.5 py-0.5 text-[0.6875rem] font-medium transition-colors",
                    selected
                      ? "bg-ink text-page"
                      : "bg-surface text-ink-soft hover:bg-hair hover:text-ink"
                  )}
                >
                  {compactSizeChip(v.title)}
                </button>
              );
            })}
            {extraSizes > 0 && (
              <Link
                href={`/admin/products/${product.slug}/edit`}
                className="inline-flex min-h-7 items-center rounded-full bg-surface px-2.5 py-0.5 text-[0.6875rem] font-medium text-muted hover:text-ink"
              >
                +{extraSizes}
              </Link>
            )}
          </div>
        ) : (
          <p className="text-caption text-muted">
            {product.enquiry_only ? "Enquiry only" : `${variants.length} variant${variants.length === 1 ? "" : "s"}`}
          </p>
        )}

        {/* Storefront Price Row */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
          {product.enquiry_only || !activeVariant || activeVariant.price_inr === null ? (
            <span className="text-body-sm font-semibold text-muted">
              {product.enquiry_only ? "Enquiry only" : "Price on request"}
            </span>
          ) : (
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="tabular text-[1.0625rem] font-bold text-ink">
                {formatInr(activeVariant.price_inr)}
              </span>
              <span className="text-caption text-muted">{PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"}</span>
              {activeVariant.compare_at_inr && activeDiscPct >= 1 && (
                <>
                  <span className="text-caption tabular-nums text-muted line-through">
                    {formatInr(activeVariant.compare_at_inr)}
                  </span>
                  <span className="rounded-full bg-danger/10 px-1.5 py-0.5 text-[0.625rem] font-semibold text-danger">
                    -{activeDiscPct}%
                  </span>
                </>
              )}
            </div>
          )}

          {!archived && activeVariant && (
            <span className={classNames("text-[0.6875rem] font-medium", activeVariant.available ? "text-emerald-700" : "text-danger")}>
              {activeVariant.track_inventory ? `Stock ${activeVariant.stock}` : activeVariant.available ? "In stock" : "Unavailable"}
            </span>
          )}
        </div>

        {/* Inline Quick Edit Accordion */}
        {quickOpen && !archived && (
          <div className="mt-1 flex flex-col gap-3 rounded-2xl bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption font-semibold text-ink">
                Quick edit {activeVariant ? `· ${compactSizeChip(activeVariant.title)}` : ""}
              </span>
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                aria-label="Close quick edit"
                className="text-muted hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[0.6875rem] font-medium text-muted">Product name</span>
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="h-8 rounded-lg border-0 bg-subtle/65 px-2.5 text-caption text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
              />
            </label>

            {activeVariant && (
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Price ₹ ({PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"})</span>
                  <input
                    type="number"
                    step="0.01"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="On req"
                    className="h-8 rounded-lg border-0 bg-subtle/65 px-2 text-caption text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">MRP ₹</span>
                  <input
                    type="number"
                    step="0.01"
                    value={mrpInput}
                    onChange={(e) => setMrpInput(e.target.value)}
                    placeholder="None"
                    className="h-8 rounded-lg border-0 bg-subtle/65 px-2 text-caption text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[0.6875rem] font-medium text-muted">Stock</span>
                  <input
                    type="number"
                    value={stockInput}
                    onChange={(e) => setStockInput(e.target.value)}
                    disabled={!activeVariant.track_inventory}
                    className="h-8 rounded-lg border-0 bg-subtle/65 px-2 text-caption text-ink disabled:opacity-50 focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                </label>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" loading={busy} onClick={() => void saveVariantInline()} className="h-8 rounded-full px-3 text-caption">
                <Check className="size-3.5" aria-hidden />
                Save
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  void runAction(product.published ? "Unpublished" : "Published live", () =>
                    rpc("admin_upsert_product", { p: { id: product.id, published: !product.published } })
                  )
                }
                className="h-8 rounded-full !border-0 !bg-subtle px-3 text-caption !text-ink hover:!bg-hair"
              >
                {product.published ? "Draft" : "Publish"}
              </Button>
            </div>

            {!product.enquiry_only && variants.some((v) => v.price_mode === "fixed" && v.price_inr !== null) && (
              <div className="pt-1">
                <p className="mb-1.5 flex items-center gap-1 text-[0.6875rem] font-medium text-muted">
                  <Percent className="size-3" aria-hidden />
                  Instant discount
                </p>
                <div className="flex flex-wrap items-center gap-1">
                  {[10, 15, 20, 25].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      disabled={busy}
                      onClick={() => void applyAllVariantDiscount(pct)}
                      className="rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-semibold text-ink hover:bg-hair"
                    >
                      -{pct}%
                    </button>
                  ))}
                  {maxDiscountPct > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void applyAllVariantDiscount(0)}
                      className="rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-medium text-muted hover:text-danger"
                    >
                      Clear
                    </button>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="%"
                      aria-label="Custom discount percent"
                      className="h-7 w-12 rounded-full border-0 bg-subtle/70 px-2 text-center text-[0.6875rem] focus:outline-none focus:ring-2 focus:ring-ink/15"
                    />
                    <button
                      type="button"
                      disabled={busy || discountInput.trim() === ""}
                      onClick={() => {
                        const pct = Number(discountInput);
                        if (!Number.isFinite(pct) || pct < 0 || pct > 95) {
                          toast.push("Enter 0–95%", "error");
                          return;
                        }
                        void applyAllVariantDiscount(pct);
                      }}
                      className="rounded-full bg-primary px-2.5 py-1 text-[0.6875rem] font-semibold text-onprimary disabled:opacity-40"
                    >
                      Set
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-auto flex items-center gap-1.5 pt-2">
          {archived ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void runAction("Restored as a draft", () =>
                  rpc("admin_restore_product", { p_product_id: product.id, p_publish: false })
                )
              }
              className="w-full rounded-full !border-0 !bg-surface"
            >
              Restore to products
            </Button>
          ) : (
            <>
              <Link
                href={`/admin/products/${product.slug}/edit`}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-caption font-semibold text-onprimary transition-colors hover:bg-primary-strong"
              >
                <Sparkles className="size-3.5" aria-hidden />
                Edit Studio
              </Link>
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                className={classNames(
                  "inline-flex h-9 items-center gap-1 rounded-full px-3 text-caption font-medium transition-colors",
                  quickOpen
                    ? "bg-ink text-page"
                    : "bg-surface text-ink hover:bg-hair"
                )}
              >
                <Pencil className="size-3.5" aria-hidden />
                Quick
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Archive "${product.name}"? It disappears from the shop but keeps its order history.`)) {
                    void runAction("Archived", () => rpc("admin_delete_product", { p_product_id: product.id }));
                  }
                }}
                aria-label={`Archive ${product.name}`}
                title="Archive product"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted transition-colors hover:bg-red-50 hover:text-danger"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
