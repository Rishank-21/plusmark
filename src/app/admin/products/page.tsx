"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { ErrorLine, Input, Loading, Pick, Pill, SimpleTable } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { db, inr, rpc, type Json } from "@/lib/backend/admin";
import { calculateDiscountedPrice, computeDiscountPercent } from "@/lib/discount";
import { useToast } from "@/state/toast";

interface VariantSummary {
  id: string;
  product_id: string;
  title: string;
  price_inr: number | null;
  compare_at_inr: number | null;
}

export default function AdminProductsPage() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [show, setShow] = useState("active");
  const [discountTarget, setDiscountTarget] = useState<{ id: string; name: string } | null>(null);
  const [discountPctInput, setDiscountPctInput] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);

  const q = useAdminQuery(async () => {
    const client = db();
    const [active, archived, cats, variants] = await Promise.all([
      client.from("product_listing").select("id,slug,name,category_id,published,featured,enquiry_only,min_price_inr,max_price_inr,in_stock,cover_image").order("name").limit(2000),
      client.from("products").select("id,slug,name,category_id").not("deleted_at", "is", null).order("name").limit(500),
      client.from("categories").select("id,name").is("parent_id", null).order("sort_order"),
      client.from("product_variants").select("id,product_id,title,price_inr,compare_at_inr").eq("price_mode", "fixed").limit(2000)
    ]);
    if (active.error) throw new Error(active.error.message);
    return {
      active: (active.data ?? []) as Json[],
      archived: (archived.data ?? []) as Json[],
      cats: (cats.data ?? []) as Json[],
      variants: (variants.data ?? []) as VariantSummary[]
    };
  });

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, VariantSummary[]>();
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
    return list.filter((p) => (!needle || p.name.toLowerCase().includes(needle) || p.slug.includes(needle)) && (!category || p.category_id === category))
      .filter((p) => show !== "draft" || !p.published);
  }, [q.data, search, category, show]);

  const act = async (label: string, work: () => Promise<unknown>) => {
    try { await work(); toast.push(label, "success"); q.reload(); } catch (e) { toast.push((e as Error).message, "error"); }
  };

  const openDiscountModal = (product: Json) => {
    const list = variantsByProduct.get(product.id) ?? [];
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
        updates.map((u) =>
          db().from("product_variants").update({ price_inr: u.price_inr, compare_at_inr: u.compare_at_inr }).eq("id", u.id)
        )
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw new Error(firstErr.message);

      toast.push(
        pct <= 0
          ? `Discount cleared on ${discountTarget.name}.`
          : `Applied ${Math.round(pct)}% discount on ${discountTarget.name}.`,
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
    return (variantsByProduct.get(discountTarget.id) ?? []).slice(0, 4).map((v) => ({
      id: v.id,
      title: v.title,
      next: calculateDiscountedPrice(v.price_inr, v.compare_at_inr, pct),
      pct: Math.round(pct)
    }));
  }, [discountTarget, discountPctInput, variantsByProduct]);

  return (
    <>
      <AdminPageHeader
        title="Products"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Products" }]}
        actions={<ButtonLink href="/admin/products/new" size="sm">New product</ButtonLink>}
      />
      <div className="mb-4 grid gap-3 rounded-md border border-line bg-surface p-4 sm:grid-cols-3">
        <Input label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or address" />
        <Pick label="Category" value={category} onChange={setCategory} options={[["", "All"], ...(q.data?.cats ?? []).map((c) => [c.id, c.name] as [string, string])]} />
        <Pick label="Show" value={show} onChange={setShow} options={[["active", "All products"], ["draft", "Drafts (not published)"], ["archived", "Archived"]]} />
      </div>
      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}
      {q.loading && !q.data ? <Loading what="Loading products" /> : (
        <div className="rounded-md border border-line bg-surface p-2">
          <SimpleTable
            head={["Product", "Category", "Price & Discount", "Stock", "Status", ""]}
            empty="No products match."
            rows={rows.slice(0, 300).map((p) => {
              const pVariants = variantsByProduct.get(p.id) ?? [];
              const maxDisc = pVariants.reduce(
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
                <Link key="n" href={`/admin/products/${p.slug}/edit`} className="font-medium text-primary underline-offset-4 hover:underline">{p.name}</Link>,
                p.category_id,
                <div key="pr" className="flex flex-wrap items-center gap-1.5">
                  <span>{priceLabel}</span>
                  {maxDisc > 0 && <Pill tone="amber">-{maxDisc}% off</Pill>}
                </div>,
                p.in_stock === undefined ? "" : <Pill key="s" tone={p.in_stock ? "green" : "red"}>{p.in_stock ? "In stock" : "Out of stock"}</Pill>,
                show === "archived" ? <Pill key="a">Archived</Pill> : <Pill key="p" tone={p.published ? "green" : "amber"}>{p.published ? "Published" : "Draft"}</Pill>,
                <div key="a" className="flex flex-wrap gap-2">
                  {show === "archived" ? (
                    <Button size="sm" variant="secondary" onClick={() => void act("Restored as a draft", () => rpc("admin_restore_product", { p_product_id: p.id, p_publish: false }))}>Restore</Button>
                  ) : (
                    <>
                      {!p.enquiry_only && pVariants.length > 0 && (
                        <Button size="sm" variant="secondary" onClick={() => openDiscountModal(p)}>
                          Discount
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => void act(p.published ? "Unpublished" : "Published", () => rpc("admin_upsert_product", { p: { id: p.id, published: !p.published } }))}>{p.published ? "Unpublish" : "Publish"}</Button>
                      <Button size="sm" variant="quiet" onClick={() => { if (window.confirm(`Archive "${p.name}"? It disappears from the shop but keeps its order history.`)) void act("Archived", () => rpc("admin_delete_product", { p_product_id: p.id })); }}>Archive</Button>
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
                className="min-h-8 rounded-full border border-line-strong bg-page px-3 text-caption font-medium text-ink hover:border-ink/50 hover:bg-subtle"
              >
                {preset === 0 ? "Clear (0%)" : `-${preset}%`}
              </button>
            ))}
          </div>
          {modalPreview.length > 0 && (
            <div className="rounded-md border border-line bg-subtle/40 p-3 text-caption">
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
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" size="sm" disabled={savingDiscount} onClick={() => setDiscountTarget(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={savingDiscount} disabled={savingDiscount} onClick={() => void applyQuickDiscount()}>
              Apply &amp; publish
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
