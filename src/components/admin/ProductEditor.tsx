"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, LayoutTemplate, ListChecks, Sparkles } from "lucide-react";
import { AdminProductStudio } from "@/components/admin/AdminProductStudio";
import { SpecBuilder } from "@/components/admin/SpecBuilder";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { Area, Check, ErrorLine, Input, Loading, Pick, Section } from "@/components/admin/kit";
import type {
  CategoryRecord,
  MediaItem,
  Option,
  OptionValue,
  ProductFormState,
  SeriesRecord,
  SpecRow,
  Variant
} from "@/components/admin/product-editor-types";
import { Button } from "@/components/ui/Button";
import {
  ADMIN_PRESETS_KEY,
  STANDARD_BOARD_SIZES,
  buildDefaultAdminPresets,
  normalizeAdminPresets,
  type AdminProductPresetsConfig,
  type ReusableSpecTemplate
} from "@/lib/admin-presets";
import { db, revalidateStorefront, rpc, type Json } from "@/lib/backend/admin";
import { calculateDiscountedPrice, computeDiscountPercent } from "@/lib/discount";
import { classNames } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { useToast } from "@/state/toast";
import type { BoardType, SurfaceKind } from "@/types";

const EMPTY_FORM: ProductFormState = {
  slug: "",
  name: "",
  brand: "Plusmark",
  category_id: "",
  series_id: "",
  subcategory_ids: [],
  surface: "",
  frame: "",
  corners: "",
  magnetic: false,
  double_sided: false,
  board_type: "n/a",
  surface_kind: "other",
  blurb: "",
  description: "",
  video_id: "",
  tags: "",
  price_mode: "fixed",
  gst_rate: "18",
  hsn_code: "",
  minimum_order_quantity: "1",
  bulk_suggestion_quantity: "10",
  enquiry_only: false,
  needs_data: false,
  published: false,
  featured: false
};

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const num = (s: string) => (s.trim() === "" ? null : Number(s));

export function ProductEditor({ slug }: { slug?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [editorMode, setEditorMode] = useState<"studio" | "classic">("studio");
  const [loading, setLoading] = useState(Boolean(slug));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>({ ...EMPTY_FORM });
  const [specs, setSpecs] = useState<SpecRow[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [aPlusMedia, setAPlusMedia] = useState<MediaItem[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [seriesList, setSeriesList] = useState<SeriesRecord[]>([]);
  const [products, setProducts] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [presets, setPresets] = useState<AdminProductPresetsConfig>(() => buildDefaultAdminPresets());
  const [compare, setCompare] = useState<string[]>([]);
  const [alsoBought, setAlsoBought] = useState<string[]>([]);
  const [basePrice, setBasePrice] = useState("");
  const [baseStock, setBaseStock] = useState("0");
  const [bulkDiscount, setBulkDiscount] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingAPlus, setUploadingAPlus] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const client = db();
        const [cats, ser, prods, presetRow] = await Promise.all([
          client.from("categories").select("id,name,parent_id,default_gst_rate").order("sort_order"),
          client.from("series").select("id,name,surface,frame,corners,sizes").order("rank"),
          client.from("products").select("id,name,slug").is("deleted_at", null).order("name").limit(1000),
          client.from("site_content").select("value").eq("key", ADMIN_PRESETS_KEY).maybeSingle()
        ]);
        if (!alive) return;
        setCategories((cats.data ?? []) as CategoryRecord[]);
        setSeriesList((ser.data ?? []) as SeriesRecord[]);
        setProducts(prods.data ?? []);
        if (presetRow.data?.value) {
          setPresets(normalizeAdminPresets(presetRow.data.value));
        }
        if (!slug) return;

        const { data: p, error: e } = await client
          .from("products")
          .select("*, product_media(*), product_options(*, product_option_values(*)), product_variants(*)")
          .eq("slug", slug)
          .maybeSingle();
        if (e || !p) throw new Error(e?.message ?? "That product was not found.");
        const costs = await client
          .from("variant_costs")
          .select("variant_id,cost_inr")
          .in("variant_id", (p.product_variants ?? []).map((v: Json) => v.id));
        const rel = await client
          .from("product_relations")
          .select("related_product_id,kind,sort_order")
          .eq("product_id", p.id)
          .order("sort_order");
        if (!alive) return;

        setId(p.id);
        setForm({
          slug: p.slug,
          name: p.name,
          brand: p.brand ?? "",
          category_id: p.category_id,
          series_id: p.series_id ?? "",
          subcategory_ids: Array.isArray(p.subcategory_ids) ? p.subcategory_ids : [],
          surface: p.surface ?? "",
          frame: p.frame ?? "",
          corners: p.corners ?? "",
          magnetic: Boolean(p.magnetic),
          double_sided: Boolean(p.double_sided),
          board_type: p.board_type as BoardType,
          surface_kind: p.surface_kind as SurfaceKind,
          blurb: p.blurb ?? "",
          description: p.description ?? "",
          video_id: p.video_id ?? "",
          tags: (p.tags ?? []).join(", "),
          price_mode: p.price_mode,
          gst_rate: String(p.gst_rate),
          hsn_code: p.hsn_code ?? "",
          minimum_order_quantity: String(p.minimum_order_quantity),
          bulk_suggestion_quantity: String(p.bulk_suggestion_quantity),
          enquiry_only: Boolean(p.enquiry_only),
          needs_data: Boolean(p.needs_data),
          published: Boolean(p.published),
          featured: Boolean(p.featured)
        });

        setSpecs(
          Array.isArray(p.specs)
            ? p.specs.map((s: Json) => ({ label: String(s.label ?? ""), value: String(s.value ?? "") }))
            : []
        );

        const sortedMedia = (p.product_media ?? []).sort((a: Json, b: Json) => a.sort_order - b.sort_order);
        setMedia(
          sortedMedia
            .filter((m: Json) => m.source !== "a_plus")
            .map((m: Json) => ({ public_id: m.public_id, alt: m.alt ?? "", source: m.source || "product" }))
        );
        setAPlusMedia(
          sortedMedia
            .filter((m: Json) => m.source === "a_plus")
            .map((m: Json) => ({ public_id: m.public_id, alt: m.alt ?? "" }))
        );
        setOptions(
          (p.product_options ?? []).sort((a: Json, b: Json) => a.sort_order - b.sort_order).map((o: Json) => ({
            name: o.name,
            kind: o.kind,
            priceBy: {},
            values: (o.product_option_values ?? []).sort((a: Json, b: Json) => a.sort_order - b.sort_order).map((v: Json) => ({
              value: v.value,
              swatch_hex: v.swatch_hex ?? "",
              width_cm: v.width_cm ?? "",
              height_cm: v.height_cm ?? ""
            }))
          }))
        );
        const costMap = new Map((costs.data ?? []).map((c: Json) => [c.variant_id, c.cost_inr]));
        setVariants(
          (p.product_variants ?? []).sort((a: Json, b: Json) => a.sort_order - b.sort_order).map((v: Json) => ({
            id: v.id,
            sku: v.sku,
            title: v.title,
            options: v.options ?? {},
            price_inr: v.price_inr === null || v.price_inr === undefined ? "" : String(v.price_inr),
            compare_at_inr: v.compare_at_inr === null || v.compare_at_inr === undefined ? "" : String(v.compare_at_inr),
            cost_inr: costMap.has(v.id) ? String(costMap.get(v.id)) : "",
            stock: String(v.stock),
            available: v.available,
            track_inventory: v.track_inventory,
            allow_backorder: v.allow_backorder,
            low_stock_threshold: v.low_stock_threshold ?? "",
            pack_qty: String(v.pack_qty),
            lead_time_days: v.lead_time_days ?? "",
            weight_g: v.weight_g ?? "",
            image_public_id: v.image_public_id ?? ""
          }))
        );
        setCompare((rel.data ?? []).filter((r: Json) => r.kind === "compare").map((r: Json) => r.related_product_id));
        setAlsoBought((rel.data ?? []).filter((r: Json) => r.kind === "also_bought").map((r: Json) => r.related_product_id));
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [slug]);

  const set = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const topCategories = categories.filter((c) => !c.parent_id);
  const childCategories = categories.filter((c) => c.parent_id === form.category_id);

  /* ------------------------- reusable presets & helpers ------------------------- */
  const savePresets = async (next: AdminProductPresetsConfig) => {
    const normalized = normalizeAdminPresets(next);
    const { error: e } = await db().from("site_content").upsert(
      { key: ADMIN_PRESETS_KEY, value: normalized as unknown as Json, updated_at: new Date().toISOString() },
      { onConflict: "key" }
    );
    if (e) throw new Error(e.message);
    setPresets(normalized);
  };

  const applyTemplateAttributes = (tpl: ReusableSpecTemplate) => {
    setForm((prev) => ({
      ...prev,
      ...(tpl.surface && !prev.surface ? { surface: tpl.surface } : {}),
      ...(tpl.frame && !prev.frame ? { frame: tpl.frame } : {}),
      ...(tpl.corners && !prev.corners ? { corners: tpl.corners } : {}),
      ...(tpl.board_type && prev.board_type === "n/a" ? { board_type: tpl.board_type } : {}),
      ...(tpl.surface_kind && prev.surface_kind === "other" ? { surface_kind: tpl.surface_kind } : {}),
      ...(tpl.magnetic !== undefined && !prev.magnetic ? { magnetic: tpl.magnetic } : {}),
      ...(tpl.double_sided !== undefined && !prev.double_sided ? { double_sided: tpl.double_sided } : {})
    }));
  };

  const applySeriesDefaults = (series: SeriesRecord, includeSizes: boolean) => {
    setForm((prev) => ({
      ...prev,
      surface: series.surface || prev.surface,
      frame: series.frame || prev.frame,
      corners: series.corners || prev.corners
    }));
    if (includeSizes && series.sizes?.length) {
      const matched = series.sizes.map((lbl) => {
        const found = STANDARD_BOARD_SIZES.find((s) => s.label.toLowerCase() === lbl.trim().toLowerCase());
        return {
          value: found?.label ?? lbl.trim(),
          swatch_hex: "",
          width_cm: found ? String(found.width_cm) : "",
          height_cm: found ? String(found.height_cm) : ""
        };
      });
      setOptions((prev) => {
        const sizeIdx = prev.findIndex((o) => o.kind === "size");
        if (sizeIdx < 0) return [{ name: "Size", kind: "size", values: matched, priceBy: {} }, ...prev];
        return prev.map((o, idx) => {
          if (idx !== sizeIdx) return o;
          const existing = new Set(o.values.map((v) => v.value.toLowerCase()));
          const extra = matched.filter((m) => !existing.has(m.value.toLowerCase()));
          return { ...o, values: [...o.values, ...extra] };
        });
      });
    }
    toast.push(
      includeSizes
        ? `Filled ${series.name} specs and standard sizes. Set base price & click Build combinations.`
        : `Filled ${series.name} surface, frame, and corners.`,
      "success"
    );
  };

  const toggleStandardSize = (sz: { label: string; width_cm: number; height_cm: number }) => {
    setOptions((prev) => {
      const sizeIdx = prev.findIndex((o) => o.kind === "size");
      if (sizeIdx < 0) {
        return [
          {
            name: "Size",
            kind: "size",
            values: [{ value: sz.label, swatch_hex: "", width_cm: String(sz.width_cm), height_cm: String(sz.height_cm) }],
            priceBy: {}
          },
          ...prev
        ];
      }
      return prev.map((o, idx) => {
        if (idx !== sizeIdx) return o;
        const exists = o.values.some((v) => v.value.trim().toLowerCase() === sz.label.toLowerCase());
        return {
          ...o,
          values: exists
            ? o.values.filter((v) => v.value.trim().toLowerCase() !== sz.label.toLowerCase())
            : [...o.values, { value: sz.label, swatch_hex: "", width_cm: String(sz.width_cm), height_cm: String(sz.height_cm) }]
        };
      });
    });
  };

  /* ---------------------------- options and variants ---------------------------- */
  const addOption = (kind: Option["kind"]) =>
    setOptions((o) => [
      ...o,
      { name: kind === "size" ? "Size" : kind === "color" ? "Color" : "Option " + (o.length + 1), kind, values: [], priceBy: {} }
    ]);

  const patchOption = (i: number, patch: Partial<Option>) =>
    setOptions((o) => o.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const addValue = (i: number, text: string) => {
    const parts = text.split(",").map((t) => t.trim()).filter(Boolean);
    if (!parts.length) return;
    setOptions((o) =>
      o.map((x, j) =>
        j === i
          ? {
              ...x,
              values: [
                ...x.values,
                ...parts
                  .filter((p) => !x.values.some((v) => v.value === p))
                  .map((value) => {
                    const std = x.kind === "size"
                      ? STANDARD_BOARD_SIZES.find((s) => s.label.toLowerCase() === value.toLowerCase())
                      : undefined;
                    return {
                      value,
                      swatch_hex: "",
                      width_cm: std ? String(std.width_cm) : "",
                      height_cm: std ? String(std.height_cm) : ""
                    };
                  })
              ]
            }
          : x
      )
    );
  };

  const patchValue = (i: number, k: number, patch: Partial<OptionValue>) =>
    setOptions((o) =>
      o.map((x, j) => (j === i ? { ...x, values: x.values.map((v, m) => (m === k ? { ...v, ...patch } : v)) } : x))
    );

  const buildCombinations = () => {
    const axes = options.filter((o) => o.values.length > 0);
    if (!axes.length) {
      toast.push("Add at least one option or size chip first.", "error");
      return;
    }
    if (basePrice === "" && form.price_mode === "fixed") {
      toast.push("Enter a base price first (or switch to Price on request).", "error");
      return;
    }
    let combos: Record<string, string>[] = [{}];
    for (const axis of axes) combos = combos.flatMap((c) => axis.values.map((v) => ({ ...c, [axis.name]: v.value })));
    if (combos.length > 500) {
      toast.push("That is more than 500 combinations.", "error");
      return;
    }
    const key = (o: Record<string, string>) => JSON.stringify(Object.entries(o).sort());
    const have = new Set(variants.map((v) => key(v.options)));
    const base = form.slug ? form.slug.replace(/-/g, "").toUpperCase() : "ITEM";
    const added: Variant[] = [];
    for (const c of combos) {
      if (have.has(key(c))) continue;
      let price = basePrice;
      for (const axis of axes) {
        const override = axis.priceBy[c[axis.name]];
        if (override !== undefined && override !== "") price = override;
      }
      added.push({
        sku: `${base}-${Object.values(c).map((v) => v.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase()).join("-")}`,
        title: Object.values(c).join(" / "),
        options: c,
        price_inr: price,
        compare_at_inr: "",
        cost_inr: "",
        stock: baseStock || "0",
        available: true,
        track_inventory: true,
        allow_backorder: false,
        low_stock_threshold: "",
        pack_qty: "1",
        lead_time_days: "",
        weight_g: "",
        image_public_id: ""
      });
    }
    setVariants((v) => [...v, ...added]);
    toast.push(`${added.length} variant${added.length === 1 ? "" : "s"} added. Review prices, then save.`, "success");
  };

  const addSingleVariant = () =>
    setVariants((v) => [
      ...v,
      {
        sku: `${(form.slug || "item").replace(/-/g, "").toUpperCase()}-${v.length + 1}`,
        title: "Default",
        options: {},
        price_inr: basePrice,
        compare_at_inr: "",
        cost_inr: "",
        stock: baseStock || "0",
        available: true,
        track_inventory: true,
        allow_backorder: false,
        low_stock_threshold: "",
        pack_qty: "1",
        lead_time_days: "",
        weight_g: "",
        image_public_id: ""
      }
    ]);

  const patchVariant = (i: number, patch: Partial<Variant>) =>
    setVariants((v) => v.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const discountVariantRow = (v: Variant, pct: number): Variant => {
    const next = calculateDiscountedPrice(num(String(v.price_inr ?? "")), num(String(v.compare_at_inr ?? "")), pct);
    if (!next) return v;
    return {
      ...v,
      price_inr: String(next.priceInr),
      compare_at_inr: next.compareAtInr === null ? "" : String(next.compareAtInr)
    };
  };

  const applyBulkDiscount = (pct: number) => {
    if (variants.length === 0) {
      toast.push("Add at least one variant first.", "error");
      return;
    }
    let updated = 0;
    const nextVariants = variants.map((row) => {
      const res = discountVariantRow(row, pct);
      if (res !== row) updated += 1;
      return res;
    });
    if (updated === 0) {
      toast.push("Enter selling prices on variants before applying a discount.", "error");
      return;
    }
    setVariants(nextVariants);
    if (pct <= 0) {
      setBulkDiscount("");
      toast.push(`Cleared discount across ${updated} variant${updated === 1 ? "" : "s"}. Save product to publish.`, "success");
    } else {
      toast.push(`Applied ${Math.round(pct)}% discount across ${updated} variant${updated === 1 ? "" : "s"}. Save product to publish.`, "success");
    }
  };

  /* --------------------------------- uploads --------------------------------- */
  const uploadImages = async (files: FileList | null, target: "product" | "a_plus") => {
    if (!files?.length) return;
    const setBusy = target === "a_plus" ? setUploadingAPlus : setUploading;
    const setTargetList = target === "a_plus" ? setAPlusMedia : setMedia;
    setBusy(true);
    try {
      const added: MediaItem[] = [];
      for (const file of Array.from(files)) {
        const prefix = target === "a_plus" ? "aplus-" : "";
        const path = `${form.slug || "product"}/${prefix}${Date.now()}-${file.name.replace(/[^A-Za-z0-9._-]/g, "_")}`;
        const { error: e } = await db().storage.from("product-media").upload(path, file, { contentType: file.type, upsert: false });
        if (e) throw new Error(e.message);
        added.push({
          public_id: db().storage.from("product-media").getPublicUrl(path).data.publicUrl,
          alt: target === "a_plus" ? `${form.name || "Product"} A+ banner` : form.name,
          source: target
        });
      }
      setTargetList((m) => [...m, ...added]);
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  /* ----------------------------------- save ----------------------------------- */
  const payload = useMemo(() => {
    return {
      ...(id ? { id } : {}),
      slug: form.slug.trim(),
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      category_id: form.category_id,
      series_id: form.series_id || null,
      subcategory_ids: form.subcategory_ids.filter(Boolean),
      surface: form.surface || null,
      frame: form.frame || null,
      corners: form.corners || null,
      magnetic: form.magnetic,
      double_sided: form.double_sided,
      board_type: form.board_type,
      surface_kind: form.surface_kind,
      blurb: form.blurb || null,
      description: form.description || null,
      specs: specs
        .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
        .filter((s) => Boolean(s.label && s.value)),
      video_id: form.video_id || null,
      tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean),
      price_mode: form.price_mode,
      gst_rate: Number(form.gst_rate),
      hsn_code: form.hsn_code || null,
      minimum_order_quantity: Number(form.minimum_order_quantity) || 1,
      bulk_suggestion_quantity: Number(form.bulk_suggestion_quantity) || 10,
      enquiry_only: form.enquiry_only,
      needs_data: form.needs_data,
      published: form.published,
      featured: form.featured,
      media: [
        ...media.filter((m) => m.public_id.trim()).map((m) => ({ public_id: m.public_id.trim(), alt: m.alt.trim() || form.name, source: m.source || "product" })),
        ...aPlusMedia.filter((m) => m.public_id.trim()).map((m) => ({ public_id: m.public_id.trim(), alt: m.alt.trim() || `${form.name} A+ showcase`, source: "a_plus" }))
      ],
      options: options.map((o) => ({
        name: o.name.trim(),
        kind: o.kind,
        values: o.values.map((v) => ({
          value: v.value,
          swatch_hex: v.swatch_hex || null,
          width_cm: num(String(v.width_cm)),
          height_cm: num(String(v.height_cm))
        }))
      })),
      variants: variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        sku: v.sku.trim(),
        title: v.title,
        options: v.options,
        price_mode: form.price_mode === "on_request" || v.price_inr === "" ? "on_request" : "fixed",
        price_inr: num(String(v.price_inr)),
        compare_at_inr: num(String(v.compare_at_inr)),
        cost_inr: num(String(v.cost_inr)),
        stock: Number(v.stock) || 0,
        available: v.available,
        track_inventory: v.track_inventory,
        allow_backorder: v.allow_backorder,
        low_stock_threshold: num(String(v.low_stock_threshold)),
        pack_qty: Number(v.pack_qty) || 1,
        lead_time_days: num(String(v.lead_time_days)),
        weight_g: num(String(v.weight_g)),
        image_public_id: v.image_public_id || null
      }))
    };
  }, [aPlusMedia, form, id, media, options, specs, variants]);

  const save = async () => {
    if (!payload.name || !payload.slug || !payload.category_id) {
      toast.push("Name, address (slug) and category are required.", "error");
      return;
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(payload.slug)) {
      toast.push("The address may use lowercase letters, numbers and hyphens only.", "error");
      return;
    }
    setSaving(true);
    try {
      const productId = await rpc<string>("admin_upsert_product", { p: payload });
      await rpc("admin_set_relations", { p_product_id: productId, p_kind: "compare", p_related: compare });
      await rpc("admin_set_relations", { p_product_id: productId, p_kind: "also_bought", p_related: alsoBought });
      void revalidateStorefront("catalog", payload.slug);
      toast.push("Product saved.", "success");
      if (!slug) router.replace(`/admin/products/${payload.slug}/edit`);
      else router.refresh();
    } catch (e) {
      toast.push((e as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading what="Loading product" />;
  if (error) return <ErrorLine message={error} />;

  const selectedSeries = seriesList.find((s) => s.id === form.series_id) ?? null;
  const sizeOption = options.find((o) => o.kind === "size");
  const addedSizeLabels = new Set((sizeOption?.values ?? []).map((v) => v.value.trim().toLowerCase()));
  const otherProducts = products.filter((p) => p.id !== id);

  const picker = (label: string, selected: string[], setSelected: (ids: string[]) => void, hint: string) => (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold text-ink">{label}</h3>
      <p className="text-caption text-muted">{hint}</p>
      <ol className="flex flex-col gap-1">
        {selected.map((pid, i) => {
          const p = products.find((x) => x.id === pid);
          return (
            <li key={pid} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-1.5 text-body-sm">
              <span>{i + 1}. {p?.name ?? pid}</span>
              <span className="flex gap-2">
                <button type="button" className="px-1 text-muted hover:text-ink" onClick={() => i > 0 && setSelected(selected.map((x, j) => (j === i - 1 ? selected[i] : j === i ? selected[i - 1] : x)))}>↑</button>
                <button type="button" className="px-1 text-muted hover:text-danger" onClick={() => setSelected(selected.filter((x) => x !== pid))}>Remove</button>
              </span>
            </li>
          );
        })}
      </ol>
      <select className="h-10 rounded-lg border border-line-strong bg-surface px-2.5 text-body-sm" value="" onChange={(e) => e.target.value && selected.length < 12 && setSelected([...selected, e.target.value])}>
        <option value="">Add a product…</option>
        {otherProducts.filter((p) => !selected.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Top Workspace Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-line bg-surface p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setEditorMode("studio")}
            className={classNames(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-caption font-semibold transition-colors",
              editorMode === "studio" ? "bg-primary text-onprimary" : "text-muted hover:text-ink"
            )}
          >
            <LayoutTemplate className="size-3.5" aria-hidden />
            Storefront Studio (Visual PDP)
          </button>
          <button
            type="button"
            onClick={() => setEditorMode("classic")}
            className={classNames(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-caption font-semibold transition-colors",
              editorMode === "classic" ? "bg-primary text-onprimary" : "text-muted hover:text-ink"
            )}
          >
            <ListChecks className="size-3.5" aria-hidden />
            Classic Form View
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {id && form.slug && (
            <StorefrontLink
              href={`/product/${form.slug}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-caption font-medium text-ink hover:bg-subtle"
            >
              View live PDP
              <ExternalLink className="size-3.5 text-muted" aria-hidden />
            </StorefrontLink>
          )}
          <Button size="sm" onClick={() => void save()} loading={saving} disabled={saving} className="rounded-full">
            Save product
          </Button>
        </div>
      </div>

      {editorMode === "studio" ? (
        <AdminProductStudio
          id={id}
          slugParam={slug}
          form={form}
          setField={set}
          specs={specs}
          setSpecs={setSpecs}
          media={media}
          setMedia={setMedia}
          aPlusMedia={aPlusMedia}
          setAPlusMedia={setAPlusMedia}
          options={options}
          setOptions={setOptions}
          variants={variants}
          setVariants={setVariants}
          categories={categories}
          seriesList={seriesList}
          products={products}
          compare={compare}
          setCompare={setCompare}
          alsoBought={alsoBought}
          setAlsoBought={setAlsoBought}
          basePrice={basePrice}
          setBasePrice={setBasePrice}
          baseStock={baseStock}
          setBaseStock={setBaseStock}
          bulkDiscount={bulkDiscount}
          setBulkDiscount={setBulkDiscount}
          uploading={uploading}
          uploadingAPlus={uploadingAPlus}
          presets={presets}
          onSavePresets={savePresets}
          onUploadImages={uploadImages}
          onApplySeriesDefaults={applySeriesDefaults}
          onToggleStandardSize={toggleStandardSize}
          onAddOption={addOption}
          onPatchOption={patchOption}
          onAddValue={addValue}
          onPatchValue={patchValue}
          onBuildCombinations={buildCombinations}
          onAddSingleVariant={addSingleVariant}
          onPatchVariant={patchVariant}
          onApplyBulkDiscount={applyBulkDiscount}
          onDiscountVariantRow={discountVariantRow}
          onApplyTemplateAttributes={applyTemplateAttributes}
          slugify={slugify}
          num={num}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <Section title="Basics & Overview">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Input
                label="Product name"
                value={form.name}
                onChange={(e) => {
                  set("name", e.target.value);
                  if (!slug && (!form.slug || form.slug === slugify(form.name))) set("slug", slugify(e.target.value));
                }}
                required
              />
              <Input
                label="Address (slug)"
                hint={slug ? "Changing this changes the product link" : "Used in the product link"}
                value={form.slug}
                onChange={(e) => set("slug", e.target.value)}
                required
              />
              <Pick
                label="Category"
                value={form.category_id}
                onChange={(v) => {
                  set("category_id", v);
                  const cat = topCategories.find((c) => c.id === v);
                  if (!id && cat?.default_gst_rate) set("gst_rate", String(cat.default_gst_rate));
                }}
                options={[["", "Choose…"], ...topCategories.map((c) => [c.id, c.name] as [string, string])]}
              />
              <div className="flex flex-col gap-1">
                <Pick
                  label="Series"
                  value={form.series_id}
                  onChange={(v) => set("series_id", v)}
                  options={[["", "None"], ...seriesList.map((s) => [s.id, s.name] as [string, string])]}
                />
                {selectedSeries && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button type="button" size="sm" variant="secondary" onClick={() => applySeriesDefaults(selectedSeries, false)} className="h-7 rounded-full px-2.5 text-[0.6875rem]">
                      <Sparkles className="size-3 text-primary" aria-hidden />
                      Fill {selectedSeries.name} specs
                    </Button>
                    {Boolean(selectedSeries.sizes?.length) && (
                      <Button type="button" size="sm" variant="secondary" onClick={() => applySeriesDefaults(selectedSeries, true)} className="h-7 rounded-full px-2.5 text-[0.6875rem]">
                        + Sizes
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {childCategories.length > 0 && (
                <div className="sm:col-span-2">
                  <span className="text-caption font-medium text-ink">Subcategories (select all that match)</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {childCategories.map((sub) => {
                      const active = form.subcategory_ids.includes(sub.id);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() =>
                            set(
                              "subcategory_ids",
                              active ? form.subcategory_ids.filter((x) => x !== sub.id) : [...form.subcategory_ids, sub.id]
                            )
                          }
                          className={classNames(
                            "rounded-full border px-3 py-1 text-caption font-medium transition-colors",
                            active ? "border-primary bg-primary text-onprimary" : "border-line bg-page text-ink-soft hover:border-ink/40"
                          )}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <Input label="Brand" value={form.brand} onChange={(e) => set("brand", e.target.value)} />
              <Input label="Search tags" hint="Comma separated, used for storefront search" value={form.tags} onChange={(e) => set("tags", e.target.value)} />
              <Input label="Short summary (SEO & quick view)" value={form.blurb} onChange={(e) => set("blurb", e.target.value)} className="sm:col-span-2" />
              <Area label="Overview / Description" value={form.description} onChange={(e) => set("description", e.target.value)} className="sm:col-span-2" />
            </div>
          </Section>

          <Section title="Specifications & Reusable Presets">
            <div className="mb-5 grid gap-3.5 sm:grid-cols-3">
              <Input label="Surface" value={form.surface} onChange={(e) => set("surface", e.target.value)} />
              <Input label="Frame" value={form.frame} onChange={(e) => set("frame", e.target.value)} />
              <Input label="Corners" value={form.corners} onChange={(e) => set("corners", e.target.value)} />
              <Pick
                label="Board type"
                value={form.board_type}
                onChange={(v) => set("board_type", v as BoardType)}
                options={[["n/a", "Not applicable"], ["non-magnetic", "Non magnetic"], ["magnetic", "Magnetic"], ["ceramic", "Ceramic"]]}
              />
              <Pick
                label="Surface kind"
                value={form.surface_kind}
                onChange={(v) => set("surface_kind", v as SurfaceKind)}
                options={[["other", "Other"], ["marker", "Marker"], ["chalk", "Chalk"], ["pin-up", "Pin up"]]}
              />
              <Input label="Video id" value={form.video_id} onChange={(e) => set("video_id", e.target.value)} />
              <Check label="Magnetic" checked={form.magnetic} onChange={(v) => set("magnetic", v)} />
              <Check label="Double sided" checked={form.double_sided} onChange={(v) => set("double_sided", v)} />
            </div>

            <SpecBuilder
              specs={specs}
              onChange={setSpecs}
              presets={presets}
              onSavePresets={savePresets}
              onApplyTemplateAttributes={applyTemplateAttributes}
            />
          </Section>

          <Section title="Photos">
            <div className="flex flex-wrap gap-3">
              {media.map((m, i) => (
                <div key={i} className="flex w-48 flex-col gap-1.5 rounded-xl border border-line p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.public_id.trim() && <img src={imageUrl(m.public_id.trim(), { fit: "scale", width: 400 })} alt={m.alt} className="h-28 w-full rounded-lg bg-subtle/30 object-contain" />}
                  <input className="h-8 rounded-lg border border-line px-2 text-caption" value={m.public_id} onChange={(e) => setMedia(media.map((x, j) => (j === i ? { ...x, public_id: e.target.value } : x)))} aria-label="Image id or link" />
                  <div className="flex justify-between text-caption">
                    <button type="button" className="text-muted hover:text-ink" onClick={() => i > 0 && setMedia(media.map((x, j) => (j === i - 1 ? media[i] : j === i ? media[i - 1] : x)))}>Move up</button>
                    <button type="button" className="text-muted hover:text-danger" onClick={() => setMedia(media.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-full border border-line-strong px-3.5 py-2 text-body-sm font-medium hover:bg-subtle">
                {uploading ? "Uploading…" : "Upload photos"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={(e) => void uploadImages(e.target.files, "product")} />
              </label>
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => setMedia([...media, { public_id: "", alt: "" }])}>Add by id or link</Button>
              <span className="text-caption text-muted">The first photo is the cover. Cloudinary ids and image links both work.</span>
            </div>
          </Section>

          <Section title="A+ listing images (Product showcase)">
            {aPlusMedia.length === 0 ? (
              <p className="text-body-sm text-muted">No A+ banners added yet. Upload wide feature banners to showcase this product visually below the main gallery.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {aPlusMedia.map((m, i) => (
                  <div key={i} className="flex flex-col gap-2 rounded-xl border border-line p-3 sm:flex-row sm:items-center sm:gap-4">
                    {m.public_id.trim() ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={imageUrl(m.public_id.trim(), { fit: "scale", width: 800 })} alt={m.alt || `A+ panel ${i + 1}`} className="h-24 w-full shrink-0 rounded-lg bg-subtle/30 object-cover sm:w-56" />
                    ) : (
                      <div className="flex h-24 w-full shrink-0 items-center justify-center rounded-lg bg-subtle text-caption text-muted sm:w-56">Preview</div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <input className="h-9 w-full rounded-lg border border-line px-2.5 text-caption" placeholder="Image link or Cloudinary id" value={m.public_id} onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, public_id: e.target.value } : x)))} aria-label={`A+ image ${i + 1} url or id`} />
                      <input className="h-9 w-full rounded-lg border border-line px-2.5 text-caption" placeholder="Banner alt text (optional)" value={m.alt} onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} aria-label={`A+ image ${i + 1} alt text`} />
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-caption">
                      <button type="button" disabled={i === 0} className="text-muted hover:text-ink disabled:opacity-30" onClick={() => i > 0 && setAPlusMedia(aPlusMedia.map((x, j) => (j === i - 1 ? aPlusMedia[i] : j === i ? aPlusMedia[i - 1] : x)))}>Move up</button>
                      <button type="button" disabled={i === aPlusMedia.length - 1} className="text-muted hover:text-ink disabled:opacity-30" onClick={() => i < aPlusMedia.length - 1 && setAPlusMedia(aPlusMedia.map((x, j) => (j === i + 1 ? aPlusMedia[i] : j === i ? aPlusMedia[i + 1] : x)))}>Move down</button>
                      <button type="button" className="text-muted hover:text-danger" onClick={() => setAPlusMedia(aPlusMedia.filter((_, j) => j !== i))}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-full border border-line-strong px-3.5 py-2 text-body-sm font-medium hover:bg-subtle">
                {uploadingAPlus ? "Uploading…" : "Upload A+ images"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={(e) => void uploadImages(e.target.files, "a_plus")} />
              </label>
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => setAPlusMedia([...aPlusMedia, { public_id: "", alt: "" }])}>Add A+ by id or link</Button>
              <span className="text-caption text-muted">Stacked full-width under Product showcase. Max 5 MB per image.</span>
            </div>
          </Section>

          <Section title="Price and tax">
            <div className="grid gap-3.5 sm:grid-cols-4">
              <Pick label="Selling" value={form.price_mode} onChange={(v) => set("price_mode", v)} options={[["fixed", "Online at listed prices"], ["on_request", "Price on request"]]} />
              <Input label="GST rate (%)" type="number" step="0.01" value={form.gst_rate} onChange={(e) => set("gst_rate", e.target.value)} />
              <Input label="HSN code" value={form.hsn_code} onChange={(e) => set("hsn_code", e.target.value)} />
              <Input label="Minimum order quantity" type="number" min={1} value={form.minimum_order_quantity} onChange={(e) => set("minimum_order_quantity", e.target.value)} />
              <Input label="Suggest bulk quote from" type="number" min={1} value={form.bulk_suggestion_quantity} onChange={(e) => set("bulk_suggestion_quantity", e.target.value)} />
              <Check label="Enquiry only (cannot be bought online)" checked={form.enquiry_only} onChange={(v) => set("enquiry_only", v)} />
              <Check label="Needs data (shown as incomplete)" checked={form.needs_data} onChange={(v) => set("needs_data", v)} />
            </div>
          </Section>

          <Section
            title="Sizes, colours and other options"
            aside={
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => addOption("size")}>+ Size</Button>
                <Button size="sm" variant="secondary" onClick={() => addOption("color")}>+ Colour</Button>
                <Button size="sm" variant="secondary" onClick={() => addOption("custom")}>+ Custom option</Button>
              </div>
            }
          >
            <div className="mb-4 rounded-xl border border-line bg-subtle/40 p-3">
              <p className="mb-2 text-caption font-medium text-ink">1-click standard board sizes (with dimensions in cm):</p>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_BOARD_SIZES.map((sz) => {
                  const active = addedSizeLabels.has(sz.label.toLowerCase());
                  return (
                    <button
                      key={sz.label}
                      type="button"
                      onClick={() => toggleStandardSize(sz)}
                      className={classNames(
                        "rounded-full border px-2.5 py-1 text-caption font-medium transition-colors",
                        active ? "border-primary bg-primary text-onprimary" : "border-line-strong bg-surface text-ink hover:border-primary/50"
                      )}
                    >
                      {active ? "✓ " : "+ "}
                      {sz.shortLabel} ({sz.width_cm}×{sz.height_cm} cm)
                    </button>
                  );
                })}
              </div>
            </div>

            {options.length === 0 && <p className="text-body-sm text-muted">No options yet. Click standard sizes above or use a single variant below.</p>}
            <div className="flex flex-col gap-4">
              {options.map((o, i) => (
                <div key={i} className="rounded-xl border border-line p-3">
                  <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
                    <Input label="Option name" value={o.name} onChange={(e) => patchOption(i, { name: e.target.value })} hint="For example Size, Colour, Pack, Material" />
                    <Pick label="Type" value={o.kind} onChange={(v) => patchOption(i, { kind: v as Option["kind"] })} options={[["size", "Size"], ["color", "Colour"], ["custom", "Custom"]]} />
                    <div className="flex items-end"><Button size="sm" variant="quiet" onClick={() => setOptions(options.filter((_, j) => j !== i))}>Remove option</Button></div>
                  </div>
                  <div className="mt-3 flex flex-col gap-2">
                    {o.values.map((v, k) => (
                      <div key={k} className="grid items-end gap-2 sm:grid-cols-[1fr_8rem_6rem_6rem_9rem_auto]">
                        <Input label={k === 0 ? "Value" : ""} aria-label="Value" value={v.value} onChange={(e) => patchValue(i, k, { value: e.target.value })} />
                        {o.kind === "color" ? <Input label={k === 0 ? "Swatch" : ""} aria-label="Swatch colour" type="color" value={v.swatch_hex || "#000000"} onChange={(e) => patchValue(i, k, { swatch_hex: e.target.value })} /> : <span />}
                        {o.kind === "size" ? <Input label={k === 0 ? "Width cm" : ""} aria-label="Width in cm" type="number" value={String(v.width_cm)} onChange={(e) => patchValue(i, k, { width_cm: e.target.value })} /> : <span />}
                        {o.kind === "size" ? <Input label={k === 0 ? "Height cm" : ""} aria-label="Height in cm" type="number" value={String(v.height_cm)} onChange={(e) => patchValue(i, k, { height_cm: e.target.value })} /> : <span />}
                        <Input label={k === 0 ? "Price when chosen (₹)" : ""} aria-label="Price when this value is chosen" type="number" value={o.priceBy[v.value] ?? ""} onChange={(e) => patchOption(i, { priceBy: { ...o.priceBy, [v.value]: e.target.value } })} placeholder="optional" />
                        <Button size="sm" variant="quiet" onClick={() => patchOption(i, { values: o.values.filter((_, m) => m !== k) })}>×</Button>
                      </div>
                    ))}
                    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const inp = e.currentTarget.elements.namedItem("v") as HTMLInputElement; addValue(i, inp.value); inp.value = ""; }}>
                      <input name="v" className="h-10 flex-1 rounded-lg border border-line-strong px-3 text-body-sm" placeholder="Add values, separated by commas (for example Red, Blue, Green)" />
                      <Button type="submit" size="sm" variant="secondary">Add</Button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section
            title="Variants (every sellable combination)"
            aside={
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={buildCombinations}>Build all combinations</Button>
                <Button size="sm" variant="secondary" onClick={addSingleVariant}>+ Single variant</Button>
              </div>
            }
          >
            <div className="mb-3 grid gap-3 sm:grid-cols-3">
              <Input label="Base price for new variants (₹, before GST)" type="number" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} />
              <Input label="Starting stock for new variants" type="number" value={baseStock} onChange={(e) => setBaseStock(e.target.value)} />
              <p className="self-end text-caption text-muted">Size and colour prices above override the base price. Edit any row afterwards.</p>
            </div>
            {variants.length > 0 && (
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-line bg-subtle/40 p-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-36">
                    <Input label="Product discount %" type="number" min={0} max={95} placeholder="e.g. 15" value={bulkDiscount} onChange={(e) => setBulkDiscount(e.target.value)} />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const pct = Number(bulkDiscount);
                      if (!Number.isFinite(pct) || pct <= 0 || pct > 95) {
                        toast.push("Enter a discount between 1% and 95%.", "error");
                        return;
                      }
                      applyBulkDiscount(pct);
                    }}
                  >
                    Apply to all sizes
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={() => applyBulkDiscount(0)}>
                    Clear discount
                  </Button>
                </div>
                <p className="text-caption text-muted">
                  Storefront cards show discounted <strong>Price ₹</strong>, cut <strong>MRP ₹</strong>, and <strong>-%</strong> badge automatically.
                </p>
              </div>
            )}
            {variants.length === 0 ? (
              <p className="text-body-sm text-muted">No variants yet. A product needs at least one before it can be published.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[66rem] border-collapse text-body-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-caption uppercase text-muted">
                      {["Variant", "SKU", "Price ₹", "MRP ₹", "Disc %", "Cost ₹", "Stock", "Low at", "Track", "Backorder", "Sell", ""].map((h) => (
                        <th key={h} className="px-1 py-1 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, i) => {
                      const discPct = computeDiscountPercent(num(String(v.price_inr)), num(String(v.compare_at_inr)));
                      return (
                        <tr key={v.id ?? i} className="border-b border-line/60">
                          <td className="px-1 py-1"><input className="h-9 w-40 rounded-lg border border-line px-1.5" value={v.title} onChange={(e) => patchVariant(i, { title: e.target.value })} /></td>
                          <td className="px-1 py-1"><input className="h-9 w-40 rounded-lg border border-line px-1.5" value={v.sku} onChange={(e) => patchVariant(i, { sku: e.target.value })} /></td>
                          <td className="px-1 py-1"><input type="number" step="0.01" className="h-9 w-24 rounded-lg border border-line px-1.5" value={v.price_inr} onChange={(e) => patchVariant(i, { price_inr: e.target.value })} /></td>
                          <td className="px-1 py-1"><input type="number" step="0.01" className="h-9 w-24 rounded-lg border border-line px-1.5" value={v.compare_at_inr} onChange={(e) => patchVariant(i, { compare_at_inr: e.target.value })} /></td>
                          <td className="px-1 py-1">
                            <input
                              type="number"
                              min={0}
                              max={95}
                              aria-label={`Discount percent for ${v.title || v.sku}`}
                              placeholder="0"
                              className="h-9 w-16 rounded-lg border border-line px-1 text-center"
                              value={discPct > 0 ? String(discPct) : ""}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                const pct = raw === "" ? 0 : Number(raw);
                                if (!Number.isFinite(pct) || pct < 0) return;
                                patchVariant(i, discountVariantRow(v, Math.min(95, pct)));
                              }}
                            />
                          </td>
                          <td className="px-1 py-1"><input type="number" step="0.01" className="h-9 w-20 rounded-lg border border-line px-1.5" value={v.cost_inr} onChange={(e) => patchVariant(i, { cost_inr: e.target.value })} /></td>
                          <td className="px-1 py-1"><input type="number" className="h-9 w-20 rounded-lg border border-line px-1.5" value={v.stock} onChange={(e) => patchVariant(i, { stock: e.target.value })} /></td>
                          <td className="px-1 py-1"><input type="number" className="h-9 w-16 rounded-lg border border-line px-1.5" value={v.low_stock_threshold} onChange={(e) => patchVariant(i, { low_stock_threshold: e.target.value })} /></td>
                          <td className="px-1 py-1 text-center"><input type="checkbox" checked={v.track_inventory} onChange={(e) => patchVariant(i, { track_inventory: e.target.checked })} /></td>
                          <td className="px-1 py-1 text-center"><input type="checkbox" checked={v.allow_backorder} onChange={(e) => patchVariant(i, { allow_backorder: e.target.checked })} /></td>
                          <td className="px-1 py-1 text-center"><input type="checkbox" checked={v.available} onChange={(e) => patchVariant(i, { available: e.target.checked })} /></td>
                          <td className="px-1 py-1"><button type="button" className="text-caption text-muted hover:text-danger" onClick={() => setVariants(variants.filter((_, j) => j !== i))}>Remove</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Compare and suggestions (what customers see on the product page)">
            {!id ? (
              <p className="text-body-sm text-muted">Save the product once, then choose its comparison products.</p>
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                {picker("Compare with similar products", compare, setCompare, "Up to 3 are shown in the comparison table at the bottom of the page, in this order. Leave empty to use the automatic choice.")}
                {picker("You may also like", alsoBought, setAlsoBought, "Shown first. The rest is filled automatically from what other customers bought together.")}
              </div>
            )}
          </Section>

          <Section title="Visibility">
            <div className="flex flex-wrap gap-6">
              <Check label="Published (visible in the shop)" checked={form.published} onChange={(v) => set("published", v)} />
              <Check label="Featured" checked={form.featured} onChange={(v) => set("featured", v)} />
            </div>
          </Section>
        </div>
      )}

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-3 border-t border-line bg-page/95 px-2 py-3 backdrop-blur">
        <span className="hidden text-caption text-muted sm:inline">
          {editorMode === "studio" ? "Visual PDP Studio · changes sync seamlessly with Classic Form" : "Classic Form · switches sync seamlessly with Storefront Studio"}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <Button variant="secondary" className="rounded-full" onClick={() => router.push("/admin/products")}>
            Back to products
          </Button>
          <Button className="rounded-full" onClick={() => void save()} loading={saving} disabled={saving}>
            Save product
          </Button>
        </div>
      </div>
    </div>
  );
}
