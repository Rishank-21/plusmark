"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Layers, Plus, Save, Search, Trash2, UploadCloud } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { Area, Check, ErrorLine, Input, Loading, Pill, Section } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button, ButtonLink } from "@/components/ui/Button";
import { db, revalidateStorefront, rpc, type Json } from "@/lib/backend/admin";
import {
  COLLECTION_META_KEY,
  kindDisplayLabel,
  normalizeCollectionSeriesMeta,
  type CollectionSeriesMetaMap
} from "@/lib/collection-meta";
import { classNames } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { useToast } from "@/state/toast";
import type { CollectionGroupKind } from "@/types";

interface DbSeriesItem {
  id: string;
  name: string;
  rank: number;
  kind: CollectionGroupKind;
  blurb: string;
  image: string;
  active: boolean;
  surface: string;
  frame: string;
  corners: string;
  sizesText: string;
}

interface DbProductItem {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  published: boolean;
  coverImage: string | null;
}

interface DbCategoryItem {
  id: string;
  name: string;
  parent_id: string | null;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function blankItem(rank: number): DbSeriesItem {
  return {
    id: "",
    name: "",
    rank,
    kind: "collection",
    blurb: "",
    image: "",
    active: true,
    surface: "",
    frame: "",
    corners: "",
    sizesText: ""
  };
}

export default function AdminCollectionsPage() {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | "new">("new");
  const [form, setForm] = useState<DbSeriesItem>(() => blankItem(1));
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [productQuery, setProductQuery] = useState("");
  const [productCat, setProductCat] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const q = useAdminQuery(async () => {
    const client = db();
    const [serFull, metaRes, prodRes, catRes] = await Promise.all([
      client.from("series").select("id,name,rank,surface,frame,corners,sizes,kind,blurb,image,active").order("rank"),
      client.from("site_content").select("value").eq("key", COLLECTION_META_KEY).maybeSingle(),
      client
        .from("products")
        .select("id,slug,name,category_id,series_id,published,product_media(public_id,source,sort_order)")
        .is("deleted_at", null)
        .order("name")
        .limit(1000),
      client.from("categories").select("id,name,parent_id").order("sort_order")
    ]);

    let seriesRows = serFull.data as Json[] | null;
    if (serFull.error) {
      const fallback = await client.from("series").select("id,name,rank,surface,frame,corners,sizes").order("rank");
      if (fallback.error) throw new Error(fallback.error.message);
      seriesRows = fallback.data as Json[] | null;
    }

    if (prodRes.error) throw new Error(prodRes.error.message);
    if (catRes.error) throw new Error(catRes.error.message);

    const metaMap = normalizeCollectionSeriesMeta(metaRes.data?.value);
    const items: DbSeriesItem[] = (seriesRows ?? []).map((row) => {
      const meta = metaMap[row.id];
      const kind: CollectionGroupKind =
        row.kind === "collection" || row.kind === "series"
          ? row.kind
          : meta?.kind === "collection"
            ? "collection"
            : "series";
      return {
        id: row.id,
        name: row.name,
        rank: Number(row.rank ?? 0),
        kind,
        blurb: row.blurb ?? meta?.blurb ?? "",
        image: row.image ?? meta?.image ?? "",
        active: typeof row.active === "boolean" ? row.active : meta?.active ?? true,
        surface: row.surface ?? "",
        frame: row.frame ?? "",
        corners: row.corners ?? "",
        sizesText: Array.isArray(row.sizes) ? row.sizes.join(", ") : ""
      };
    });

    const products: DbProductItem[] = ((prodRes.data ?? []) as Json[]).map((p) => {
      const media = Array.isArray(p.product_media)
        ? [...p.product_media]
            .filter((m: Json) => m.public_id && m.source !== "a_plus")
            .sort((a: Json, b: Json) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
        : [];
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        category_id: p.category_id,
        series_id: p.series_id,
        published: Boolean(p.published),
        coverImage: media[0]?.public_id ?? null
      };
    });

    return {
      items,
      metaMap,
      products,
      categories: (catRes.data ?? []) as DbCategoryItem[]
    };
  });

  const items = useMemo(() => q.data?.items ?? [], [q.data?.items]);
  const allProducts = useMemo(() => q.data?.products ?? [], [q.data?.products]);
  const topCategories = useMemo(
    () => (q.data?.categories ?? []).filter((c) => !c.parent_id),
    [q.data?.categories]
  );
  const categoryNameMap = useMemo(
    () => new Map((q.data?.categories ?? []).map((c) => [c.id, c.name])),
    [q.data?.categories]
  );

  // Auto-select first entry after initial load if "new" has no edits yet.
  useEffect(() => {
    if (!q.data) return;
    if (selectedId === "new" && !form.name && !form.id && items.length > 0) {
      const first = items[0];
      setSelectedId(first.id);
      setForm({ ...first });
      setMemberIds(allProducts.filter((p) => p.series_id === first.id).map((p) => p.id));
    } else if (selectedId !== "new") {
      const existing = items.find((x) => x.id === selectedId);
      if (existing) {
        setForm({ ...existing });
        setMemberIds(allProducts.filter((p) => p.series_id === existing.id).map((p) => p.id));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const selectItem = (item: DbSeriesItem) => {
    setSelectedId(item.id);
    setForm({ ...item });
    setMemberIds(allProducts.filter((p) => p.series_id === item.id).map((p) => p.id));
  };

  const startNew = () => {
    setSelectedId("new");
    setForm(blankItem(items.length + 1));
    setMemberIds([]);
  };

  const saveMetaMap = async (nextMeta: CollectionSeriesMetaMap) => {
    await db()
      .from("site_content")
      .upsert(
        { key: COLLECTION_META_KEY, value: nextMeta as unknown as Json, updated_at: new Date().toISOString() },
        { onConflict: "key" }
      );
  };

  const uploadCover = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const path = `collections/${form.id || slugify(form.name) || "group"}-${Date.now()}-${file.name.replace(/[^A-Za-z0-9._-]/g, "_")}`;
      const { error } = await db()
        .storage.from("product-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(error.message);
      const url = db().storage.from("product-media").getPublicUrl(path).data.publicUrl;
      setForm((cur) => ({ ...cur, image: url }));
      toast.push("Cover uploaded.", "success");
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setUploading(false);
    }
  };

  const syncProducts = async (seriesId: string, selectedProductIds: string[]) => {
    try {
      await rpc("admin_set_series_products", {
        p_series_id: seriesId,
        p_product_ids: selectedProductIds
      });
    } catch {
      // Fallback when migration 15 RPC is not yet run in SQL Editor
      const toRemove = allProducts.filter((p) => p.series_id === seriesId && !selectedProductIds.includes(p.id)).map((p) => p.id);
      const toAssign = allProducts.filter((p) => selectedProductIds.includes(p.id) && p.series_id !== seriesId).map((p) => p.id);
      if (toRemove.length > 0) {
        const { error } = await db().from("products").update({ series_id: null }).in("id", toRemove);
        if (error) throw new Error(error.message);
      }
      if (toAssign.length > 0) {
        const { error } = await db().from("products").update({ series_id: seriesId }).in("id", toAssign);
        if (error) throw new Error(error.message);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = slugify(form.id || form.name);
    const cleanName = form.name.trim();
    if (!cleanId || !cleanName) {
      toast.push("Enter a name.", "error");
      return;
    }
    setSaving(true);
    try {
      const sizes = form.sizesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const fullPayload = {
        id: cleanId,
        name: cleanName,
        rank: Number(form.rank) || items.length + 1,
        kind: form.kind,
        blurb: form.blurb.trim() || null,
        image: form.image.trim() || null,
        active: form.active,
        surface: form.surface.trim() || null,
        frame: form.frame.trim() || null,
        corners: form.corners.trim() || null,
        sizes
      };
      const basePayload = {
        id: cleanId,
        name: cleanName,
        rank: Number(form.rank) || items.length + 1,
        surface: form.surface.trim() || null,
        frame: form.frame.trim() || null,
        corners: form.corners.trim() || null,
        sizes
      };

      const isNew = selectedId === "new";
      let res = isNew
        ? await db().from("series").insert(fullPayload)
        : await db().from("series").update(fullPayload).eq("id", cleanId);

      if (res.error && /column.*does not exist|schema cache/i.test(res.error.message)) {
        res = isNew
          ? await db().from("series").insert(basePayload)
          : await db().from("series").update(basePayload).eq("id", cleanId);
      }
      if (res.error) throw new Error(res.error.message);

      const nextMeta: CollectionSeriesMetaMap = {
        ...(q.data?.metaMap ?? {}),
        [cleanId]: {
          kind: form.kind,
          blurb: form.blurb.trim() || null,
          image: form.image.trim() || null,
          active: form.active
        }
      };
      await saveMetaMap(nextMeta);
      await syncProducts(cleanId, memberIds);
      await revalidateStorefront().catch(() => {});

      setSelectedId(cleanId);
      toast.push(`${kindDisplayLabel(form.kind)} "${cleanName}" saved.`, "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const quickSwitchKind = async (item: DbSeriesItem, nextKind: CollectionGroupKind) => {
    try {
      const upd = await db().from("series").update({ kind: nextKind }).eq("id", item.id);
      if (upd.error && !/column.*does not exist|schema cache/i.test(upd.error.message)) {
        throw new Error(upd.error.message);
      }
      const nextMeta: CollectionSeriesMetaMap = {
        ...(q.data?.metaMap ?? {}),
        [item.id]: {
          kind: nextKind,
          blurb: item.blurb || null,
          image: item.image || null,
          active: item.active
        }
      };
      await saveMetaMap(nextMeta);
      await revalidateStorefront().catch(() => {});
      if (selectedId === item.id) {
        setForm((cur) => ({ ...cur, kind: nextKind }));
      }
      toast.push(`Renamed type to ${kindDisplayLabel(nextKind)}.`, "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    }
  };

  const moveRank = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    const [picked] = reordered.splice(index, 1);
    reordered.splice(target, 0, picked);
    try {
      await Promise.all(
        reordered.map((it, idx) => db().from("series").update({ rank: idx + 1 }).eq("id", it.id))
      );
      await revalidateStorefront().catch(() => {});
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    }
  };

  const handleDelete = async (item: DbSeriesItem) => {
    if (!window.confirm(`Delete "${item.name}"? Products inside will stay in their Category and simply be unassigned from this ${kindDisplayLabel(item.kind)}.`)) {
      return;
    }
    try {
      await syncProducts(item.id, []);
      const { error } = await db().from("series").delete().eq("id", item.id);
      if (error) throw new Error(error.message);
      const nextMeta = { ...(q.data?.metaMap ?? {}) };
      delete nextMeta[item.id];
      await saveMetaMap(nextMeta);
      await revalidateStorefront().catch(() => {});
      if (selectedId === item.id) startNew();
      toast.push(`Deleted "${item.name}".`, "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    }
  };

  const filteredCatalog = useMemo(() => {
    const needle = productQuery.trim().toLowerCase();
    return allProducts
      .filter((p) => {
        if (productCat && p.category_id !== productCat) return false;
        if (!needle) return true;
        return p.name.toLowerCase().includes(needle) || p.slug.toLowerCase().includes(needle);
      })
      .slice(0, 60);
  }, [allProducts, productQuery, productCat]);

  const selectedMembers = useMemo(
    () => allProducts.filter((p) => memberIds.includes(p.id)),
    [allProducts, memberIds]
  );

  const toggleMember = (pid: string) => {
    setMemberIds((cur) => (cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid]));
  };

  const thumbForItem = (item: DbSeriesItem): string | null => {
    if (item.image) return item.image;
    const match = allProducts.find((p) => p.series_id === item.id && p.coverImage);
    return match?.coverImage ?? null;
  };

  return (
    <>
      <AdminPageHeader
        title="Collections & Series"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Collections & Series" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/admin/categories" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair">
              Categories
            </ButtonLink>
            <ButtonLink href="/admin/navigation" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair">
              Header strip
            </ButtonLink>
            <Button type="button" size="sm" className="rounded-full" onClick={startNew}>
              <Plus className="size-3.5" aria-hidden />
              New Collection / Series
            </Button>
          </div>
        }
      />

      {q.error && <ErrorLine message={q.error} onRetry={q.reload} />}
      {!q.data ? (
        <Loading what="Loading collections & series" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
          {/* Left: Unified List with 1-click Collection / Series switcher */}
          <Section title={`All (${items.length})`}>
            {items.length === 0 ? (
              <p className="py-6 text-center text-body-sm text-muted">No collections or series yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {items.map((item, idx) => {
                  const thumb = thumbForItem(item);
                  const count = allProducts.filter((p) => p.series_id === item.id).length;
                  const active = selectedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={classNames(
                        "flex items-center gap-2.5 rounded-2xl border p-2.5 transition-all",
                        active ? "border-primary bg-surface shadow-sm ring-2 ring-primary/20" : "border-line bg-surface/75 hover:border-line-strong hover:bg-surface"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectItem(item)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-subtle/60">
                          {thumb ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={imageUrl(thumb, { fit: "fill", width: 96, height: 96 })} alt="" referrerPolicy="no-referrer" className="size-full object-contain" />
                          ) : (
                            <Layers className="size-4 text-muted" aria-hidden />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-body-sm font-semibold text-ink">{item.name}</span>
                            {!item.active && <Pill tone="grey">Hidden</Pill>}
                          </span>
                          <span className="mt-0.5 block text-caption text-muted">
                            {kindDisplayLabel(item.kind)} · {count} {count === 1 ? "product" : "products"}
                          </span>
                        </span>
                      </button>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <div className="inline-flex rounded-full bg-subtle p-0.5 text-[0.6875rem] font-semibold">
                          <button
                            type="button"
                            onClick={() => void quickSwitchKind(item, "collection")}
                            className={classNames(
                              "rounded-full px-2 py-0.5 transition-colors",
                              item.kind === "collection" ? "bg-ink text-page" : "text-muted hover:text-ink"
                            )}
                          >
                            Collection
                          </button>
                          <button
                            type="button"
                            onClick={() => void quickSwitchKind(item, "series")}
                            className={classNames(
                              "rounded-full px-2 py-0.5 transition-colors",
                              item.kind === "series" ? "bg-ink text-page" : "text-muted hover:text-ink"
                            )}
                          >
                            Series
                          </button>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label="Move up"
                            disabled={idx === 0}
                            onClick={() => void moveRank(idx, -1)}
                            className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                          >
                            <ArrowUp className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label="Move down"
                            disabled={idx === items.length - 1}
                            onClick={() => void moveRank(idx, 1)}
                            className="flex size-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink disabled:opacity-30"
                          >
                            <ArrowDown className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => void handleDelete(item)}
                            className="flex size-7 items-center justify-center rounded-full text-muted hover:text-danger"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {/* Right: Visual Editor */}
          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
            <Section
              title={selectedId === "new" ? "New Collection / Series" : `Edit ${form.name || "group"}`}
              aside={
                <Button type="submit" size="sm" className="rounded-full px-5" loading={saving} disabled={saving}>
                  <Save className="size-3.5" aria-hidden />
                  Save
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                {/* 1-click Collection vs Series label switch */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-page/65 p-3.5">
                  <div>
                    <span className="text-caption font-semibold uppercase tracking-[0.06em] text-muted">
                      Display label
                    </span>
                    <p className="text-body-sm font-medium text-ink">
                      Show this group as a {kindDisplayLabel(form.kind)}
                    </p>
                  </div>
                  <div className="inline-flex rounded-full bg-subtle p-1">
                    {(["collection", "series"] as const).map((kindOption) => {
                      const active = form.kind === kindOption;
                      return (
                        <button
                          key={kindOption}
                          type="button"
                          onClick={() => setForm((cur) => ({ ...cur, kind: kindOption }))}
                          className={classNames(
                            "rounded-full px-4 py-1.5 text-caption font-semibold transition-colors",
                            active ? "bg-primary text-onprimary" : "text-ink-soft hover:text-ink"
                          )}
                        >
                          {kindDisplayLabel(kindOption)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Input
                    label="Name"
                    value={form.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setForm((cur) => ({
                        ...cur,
                        name,
                        ...(selectedId === "new" ? { id: slugify(name) } : {})
                      }));
                    }}
                    placeholder="e.g. Metallic Premium"
                    required
                    className="sm:col-span-2"
                  />
                  <Area
                    label="Short description (optional)"
                    rows={3}
                    value={form.blurb}
                    onChange={(e) => setForm((cur) => ({ ...cur, blurb: e.target.value }))}
                    placeholder="Summary shown on collection cards, filter pages & product pickers..."
                    className="sm:col-span-2"
                  />
                  <details className="rounded-xl border border-line bg-page/65 px-3.5 py-2.5 sm:col-span-2">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-caption font-semibold text-ink">
                      <span>Advanced Settings (Auto Web ID)</span>
                      <span className="font-mono text-[0.6875rem] font-normal text-muted">
                        /collections/{form.id || slugify(form.name || "collection-name")}
                      </span>
                    </summary>
                    <div className="mt-2.5 border-t border-line pt-2.5">
                      <Input
                        label="Web Address Slug (Auto)"
                        value={form.id}
                        onChange={(e) => setForm((cur) => ({ ...cur, id: e.target.value }))}
                        disabled={selectedId !== "new"}
                        placeholder="metallic-premium"
                        required={selectedId === "new" && Boolean(form.name)}
                      />
                    </div>
                  </details>
                  <div className="flex items-center gap-3">
                    <Input
                      label="Order"
                      type="number"
                      value={String(form.rank)}
                      onChange={(e) => setForm((cur) => ({ ...cur, rank: Number(e.target.value) || 0 }))}
                      className="w-28"
                    />
                    <div className="pt-5">
                      <Check
                        label="Visible on shop"
                        checked={form.active}
                        onChange={(v) => setForm((cur) => ({ ...cur, active: v }))}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-surface px-4 text-caption font-medium text-ink transition-colors hover:bg-hair">
                      <UploadCloud className="size-3.5" aria-hidden />
                      {uploading ? "Uploading…" : form.image ? "Replace cover image" : "Upload cover image"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="sr-only"
                        onChange={(e) => void uploadCover(e.target.files)}
                      />
                    </label>
                    {form.image && (
                      <Button
                        type="button"
                        size="sm"
                        variant="quiet"
                        onClick={() => setForm((cur) => ({ ...cur, image: "" }))}
                      >
                        Use first product photo
                      </Button>
                    )}
                  </div>
                </div>

                {form.image && (
                  <div className="flex items-center gap-3 rounded-2xl bg-surface p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl(form.image, { fit: "fill", width: 160, height: 120 })}
                      alt={form.name || "Cover"}
                      referrerPolicy="no-referrer"
                      className="h-14 w-20 rounded-xl bg-subtle/40 object-contain"
                    />
                    <span className="truncate text-caption text-muted">Custom cover image</span>
                  </div>
                )}

                <details className="rounded-2xl bg-surface p-3.5">
                  <summary className="cursor-pointer text-caption font-semibold text-ink">
                    Build details (optional)
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Surface"
                      value={form.surface}
                      onChange={(e) => setForm((cur) => ({ ...cur, surface: e.target.value }))}
                      placeholder="Optional"
                    />
                    <Input
                      label="Frame"
                      value={form.frame}
                      onChange={(e) => setForm((cur) => ({ ...cur, frame: e.target.value }))}
                      placeholder="Optional"
                    />
                    <Input
                      label="Corners"
                      value={form.corners}
                      onChange={(e) => setForm((cur) => ({ ...cur, corners: e.target.value }))}
                      placeholder="Optional"
                    />
                    <Input
                      label="Standard sizes (comma separated)"
                      value={form.sizesText}
                      onChange={(e) => setForm((cur) => ({ ...cur, sizesText: e.target.value }))}
                      placeholder="2 x 3 ft, 3 x 4 ft"
                    />
                  </div>
                </details>
              </div>
            </Section>

            {/* Visual Product Membership Assignment */}
            <Section title={`Products in this ${kindDisplayLabel(form.kind)} (${selectedMembers.length})`}>
              {selectedMembers.length > 0 ? (
                <div className="mb-4 flex flex-wrap gap-2">
                  {selectedMembers.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-2 rounded-full bg-surface py-1 pl-2 pr-3 text-caption font-medium text-ink"
                    >
                      {p.coverImage && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imageUrl(p.coverImage, { fit: "fill", width: 48, height: 48 })}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="size-6 rounded-full object-contain"
                        />
                      )}
                      <span className="max-w-[14rem] truncate">{p.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleMember(p.id)}
                        className="text-muted hover:text-danger"
                        aria-label={`Remove ${p.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mb-3 text-body-sm text-muted">No products added yet. Pick from the catalogue below.</p>
              )}

              <div className="rounded-2xl bg-surface p-3.5">
                <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_13rem]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                    <input
                      type="search"
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      placeholder="Search products…"
                      className="h-10 w-full rounded-xl border-0 bg-subtle/60 pl-9 pr-3 text-body-sm text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                    />
                  </div>
                  <select
                    value={productCat}
                    onChange={(e) => setProductCat(e.target.value)}
                    aria-label="Filter products by category"
                    className="h-10 rounded-xl border-0 bg-subtle/60 px-3 text-body-sm text-ink focus:bg-subtle focus:outline-none focus:ring-2 focus:ring-ink/15"
                  >
                    <option value="">All categories</option>
                    {topCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <ul className="grid max-h-72 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredCatalog.map((p) => {
                    const included = memberIds.includes(p.id);
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => toggleMember(p.id)}
                          className={classNames(
                            "flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors",
                            included ? "bg-primary-soft/65 text-ink" : "bg-subtle/40 hover:bg-subtle/80"
                          )}
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface">
                            {p.coverImage ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={imageUrl(p.coverImage, { fit: "fill", width: 72, height: 72 })} alt="" referrerPolicy="no-referrer" className="size-full object-contain" />
                            ) : (
                              <Layers className="size-3.5 text-muted" aria-hidden />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-caption font-semibold text-ink">{p.name}</span>
                            <span className="block truncate text-[0.6875rem] text-muted">
                              {categoryNameMap.get(p.category_id) ?? p.category_id}
                            </span>
                          </span>
                          <span
                            className={classNames(
                              "shrink-0 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold",
                              included ? "bg-primary text-onprimary" : "bg-surface text-ink-soft"
                            )}
                          >
                            {included ? "Added" : "Add"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Section>
          </form>
        </div>
      )}
    </>
  );
}
