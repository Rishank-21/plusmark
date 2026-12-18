"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, LayoutTemplate, ListChecks, Sparkles } from "lucide-react";
import { AdminProductStudio } from "@/components/admin/AdminProductStudio";
import {
  CategoryPickerDrawer,
  CollectionPickerDrawer,
  PickerFieldButton,
  ProductPickerDrawer
} from "@/components/admin/CatalogPickerDrawers";
import { CompareSimilarEditor } from "@/components/admin/CompareSimilarEditor";
import { FrameSwitcherEditor, buildUpdatedFrameTags, resolveFourFrameSlots } from "@/components/admin/FrameSwitcherEditor";
import { SpecBuilder } from "@/components/admin/SpecBuilder";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import { Area, Check, ErrorLine, Input, Loading, PaperCutDivider, Pick, Section } from "@/components/admin/kit";
import type {
  CategoryRecord,
  MediaItem,
  Option,
  OptionValue,
  ProductFormState,
  RelatedProductCandidate,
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
import { COLLECTION_META_KEY, normalizeCollectionSeriesMeta } from "@/lib/collection-meta";
import { COMPARE_CURATION_KEY, normalizeCompareCurationMap, type ProductCompareMeta } from "@/lib/compare-meta";
import { PRODUCT_REVIEW_SETTINGS_KEY, isProductReviewsVisible, normalizeProductReviewSettings, toggleSlugInReviewSettings } from "@/lib/storefront-flags";
import { PRODUCT_SEO_KEY, normalizeProductSeoMap } from "@/lib/seo-meta";
import { ProductSeoMerchantPanel } from "@/components/admin/ProductSeoMerchantPanel";
import { UnitNumberInput } from "@/components/admin/UnitNumberInput";
import { calculateDiscountedPrice, computeDiscountPercent } from "@/lib/discount";
import { type FrameTierId, getProduct, isInternalFrameTag } from "@/lib/catalog";
import { MARKETPLACE_PRICES_KEY, normalizeMarketplacePricesMap } from "@/lib/marketplace-meta";
import { productPath } from "@/lib/product-urls";
import { GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST } from "@/lib/config";
import {
  DIMENSION_UNIT_OPTIONS,
  WEIGHT_UNIT_OPTIONS,
  applyUnitToSizeLabel,
  estimateSingleItemParcelDefaults,
  parseSizeDimensionsCm,
  type DimensionUnit,
  type WeightUnit
} from "@/lib/logistics/types";
import { classNames } from "@/lib/format";
import { imageUrl, normalizeMediaInput } from "@/lib/media";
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
  featured: false,
  seo_title: "",
  seo_description: "",
  google_product_category: "",
  gtin: "",
  amazon_url: "",
  amazon_price_inr: "",
  flipkart_url: "",
  flipkart_price_inr: "",
  marketplace_updated_at: ""
};

type QuickSectionId = "identity" | "copy" | "frames" | "specs" | "media" | "pricing" | "sizes" | "compare" | "seo";

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const num = (s: string) => (s.trim() === "" ? null : Number(s));

export function ProductEditor({ slug }: { slug?: string }) {
  const router = useRouter();
  const toast = useToast();
  const toastPushRef = useRef(toast.push);
  toastPushRef.current = toast.push;
  const [editorMode, setEditorMode] = useState<"studio" | "classic">("classic");
  const [activeQuickSection, setActiveQuickSection] = useState<QuickSectionId>("identity");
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
  const [products, setProducts] = useState<RelatedProductCandidate[]>([]);
  const [presets, setPresets] = useState<AdminProductPresetsConfig>(() => buildDefaultAdminPresets());
  const [compare, setCompare] = useState<string[]>([]);
  const [alsoBought, setAlsoBought] = useState<string[]>([]);
  const [boughtTogether, setBoughtTogether] = useState<string[]>([]);
  const [compareMeta, setCompareMeta] = useState<ProductCompareMeta>({});
  const [showReviews, setShowReviews] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);
  const syncedByAiRef = useRef(false);
  const pendingFocusTabRef = useRef<"compare" | "seo" | null>(null);
  const [basePrice, setBasePrice] = useState("");
  const [baseStock, setBaseStock] = useState("0");
  const [bulkDiscount, setBulkDiscount] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingAPlus, setUploadingAPlus] = useState(false);
  const [fetchingMarketplace, setFetchingMarketplace] = useState<"amazon" | "flipkart" | null>(null);
  const [pickerDrawer, setPickerDrawer] = useState<
    "category" | "collection" | "compare" | "also_bought" | "bought_together" | "frame" | null
  >(null);
  const [framePickerState, setFramePickerState] = useState<{
    tierId: FrameTierId;
    tierLabel: string;
    currentLinkedSlug: string | null;
  } | null>(null);
  const [customSizeLabel, setCustomSizeLabel] = useState("");
  const [customSizeUnit, setCustomSizeUnit] = useState<DimensionUnit>("ft");
  const [customSizePrice, setCustomSizePrice] = useState("");
  const [customSizeStock, setCustomSizeStock] = useState("10");
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("g");
  const [boxUnit, setBoxUnit] = useState<DimensionUnit>("cm");

  useEffect(() => {
    const handleMutationPayload = (payload: { slug?: string; slugs?: string[]; tools?: string[] } | undefined) => {
      const targetSlugs = Array.isArray(payload?.slugs) && payload.slugs.length > 0
        ? payload.slugs
        : payload?.slug
          ? [payload.slug]
          : [];
      const applies = !slug || targetSlugs.length === 0 || targetSlugs.includes(slug);
      if (!applies) return;
      syncedByAiRef.current = true;
      const tools = payload?.tools ?? [];
      if (tools.includes("set_product_relations") || tools.includes("set_comparison_attributes")) {
        pendingFocusTabRef.current = "compare";
      } else if (tools.includes("optimize_product_seo")) {
        pendingFocusTabRef.current = "seo";
      }
      setReloadNonce((n) => n + 1);
    };

    const onMutated = (event: Event) => {
      const detail = (event as CustomEvent<{ slug?: string; slugs?: string[]; tools?: string[] } | undefined>).detail;
      handleMutationPayload(detail);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "pm-admin-mutated-ping" || !event.newValue) return;
      try {
        handleMutationPayload(JSON.parse(event.newValue) as { slug?: string; slugs?: string[]; tools?: string[] });
      } catch {
        /* ignore malformed ping */
      }
    };
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel("pm-admin-mutated");
        bc.onmessage = (ev) => {
          handleMutationPayload(ev.data as { slug?: string; slugs?: string[]; tools?: string[] } | undefined);
        };
      }
    } catch {
      /* BroadcastChannel unavailable */
    }

    window.addEventListener("pm-admin-mutated", onMutated);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("pm-admin-mutated", onMutated);
      window.removeEventListener("storage", onStorage);
      bc?.close();
    };
  }, [slug]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const client = db();
        const [cats, serFull, metaRow, prods, listings, presetRow] = await Promise.all([
          client.from("categories").select("id,name,parent_id,default_gst_rate").order("sort_order"),
          client.from("series").select("id,name,surface,frame,corners,sizes,kind").order("rank"),
          client.from("site_content").select("value").eq("key", COLLECTION_META_KEY).maybeSingle(),
          client
            .from("products")
            .select(
              "id,name,slug,category_id,series_id,board_type,surface_kind,double_sided,magnetic,surface,frame,corners,tags,published,enquiry_only,product_media(public_id,sort_order)"
            )
            .is("deleted_at", null)
            .order("name")
            .limit(1000),
          client
            .from("product_listing")
            .select("id,cover_image,min_price_inr,max_price_inr,published,enquiry_only")
            .limit(1000),
          client.from("site_content").select("value").eq("key", ADMIN_PRESETS_KEY).maybeSingle()
        ]);
        let serData = serFull.data as Json[] | null;
        if (serFull.error) {
          const serBase = await client.from("series").select("id,name,surface,frame,corners,sizes").order("rank");
          serData = serBase.data as Json[] | null;
        }
        const metaMap = normalizeCollectionSeriesMeta(metaRow.data?.value);
        const listingById = new Map<
          string,
          { cover_image?: string | null; min_price_inr?: number | null; max_price_inr?: number | null; published?: boolean; enquiry_only?: boolean }
        >(
          ((listings.data ?? []) as { id: string; cover_image?: string | null; min_price_inr?: number | null; max_price_inr?: number | null; published?: boolean; enquiry_only?: boolean }[]).map(
            (row) => [row.id, row]
          )
        );
        if (!alive) return;
        setCategories((cats.data ?? []) as CategoryRecord[]);
        setSeriesList(
          ((serData ?? []) as SeriesRecord[]).map((s) => ({
            ...s,
            kind: s.kind ?? metaMap[s.id]?.kind ?? "series"
          }))
        );
        setProducts(
          ((prods.data ?? []) as (RelatedProductCandidate & { product_media?: { public_id?: string | null; sort_order?: number | null }[] })[]).map(
            (p) => {
              const ls = listingById.get(p.id);
              const firstMedia = [...(p.product_media ?? [])]
                .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99))
                .find((m) => m.public_id?.trim())?.public_id?.trim();
              const cleanCandidate: RelatedProductCandidate = {
                id: p.id,
                name: p.name,
                slug: p.slug,
                category_id: p.category_id,
                series_id: p.series_id,
                board_type: p.board_type,
                surface_kind: p.surface_kind,
                double_sided: p.double_sided,
                magnetic: p.magnetic,
                surface: p.surface,
                frame: p.frame,
                corners: p.corners,
                tags: p.tags,
                cover_image: ls?.cover_image ?? firstMedia ?? p.cover_image ?? null,
                min_price_inr: ls?.min_price_inr ?? p.min_price_inr ?? null,
                max_price_inr: ls?.max_price_inr ?? p.max_price_inr ?? null,
                published: ls?.published ?? p.published,
                enquiry_only: ls?.enquiry_only ?? p.enquiry_only
              };
              return cleanCandidate;
            }
          )
        );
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
        const [costs, rel, mpRow, cmpRow, revRow, seoRow] = await Promise.all([
          client
            .from("variant_costs")
            .select("variant_id,cost_inr")
            .in("variant_id", (p.product_variants ?? []).map((v: Json) => v.id)),
          client
            .from("product_relations")
            .select("related_product_id,kind,sort_order")
            .eq("product_id", p.id)
            .order("sort_order"),
          client.from("site_content").select("value").eq("key", MARKETPLACE_PRICES_KEY).maybeSingle(),
          client.from("site_content").select("value").eq("key", COMPARE_CURATION_KEY).maybeSingle(),
          client.from("site_content").select("value").eq("key", PRODUCT_REVIEW_SETTINGS_KEY).maybeSingle(),
          client.from("site_content").select("value").eq("key", PRODUCT_SEO_KEY).maybeSingle()
        ]);
        if (!alive) return;

        setShowReviews(isProductReviewsVisible(p.slug, normalizeProductReviewSettings(revRow.data?.value)));
        const cmpMap = normalizeCompareCurationMap(cmpRow.data?.value);
        const seoMap = normalizeProductSeoMap(seoRow.data?.value);
        const seoEntry = seoMap[String(p.slug).toLowerCase()];
        const builtinProd = getProduct(p.slug);
        setCompareMeta(cmpMap[p.slug] ?? {});

        const mpMap = normalizeMarketplacePricesMap(mpRow.data?.value);
        const mpEntry = mpMap[p.slug];
        const amazonUrl = p.amazon_url ?? mpEntry?.amazonUrl ?? "";
        const amazonPrice =
          p.amazon_price_inr !== null && p.amazon_price_inr !== undefined
            ? String(p.amazon_price_inr)
            : mpEntry?.amazonPriceInr != null
              ? String(mpEntry.amazonPriceInr)
              : "";
        const flipkartUrl = p.flipkart_url ?? mpEntry?.flipkartUrl ?? "";
        const flipkartPrice =
          p.flipkart_price_inr !== null && p.flipkart_price_inr !== undefined
            ? String(p.flipkart_price_inr)
            : mpEntry?.flipkartPriceInr != null
              ? String(mpEntry.flipkartPriceInr)
              : "";
        const mpUpdated = p.marketplace_updated_at ?? mpEntry?.updatedAt ?? "";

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
          featured: Boolean(p.featured),
          seo_title: seoEntry?.seoTitle ?? builtinProd?.seoTitle ?? "",
          seo_description: seoEntry?.seoDescription ?? builtinProd?.seoDescription ?? "",
          google_product_category: seoEntry?.googleProductCategory ?? builtinProd?.googleProductCategory ?? "",
          gtin: seoEntry?.gtin ?? builtinProd?.gtin ?? "",
          amazon_url: amazonUrl,
          amazon_price_inr: amazonPrice,
          flipkart_url: flipkartUrl,
          flipkart_price_inr: flipkartPrice,
          marketplace_updated_at: mpUpdated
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
          (p.product_options ?? [])
            .filter((o: Json) => !/^(pack|packs|pack\s*size)$/i.test(String(o.name ?? "").trim()))
            .sort((a: Json, b: Json) => a.sort_order - b.sort_order)
            .map((o: Json) => ({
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
          (p.product_variants ?? [])
            .filter(
              (v: Json) =>
                Number(v.pack_qty ?? 1) === 1 && !/\bpack\s+of\s+[2-9]/i.test(String(v.title ?? ""))
            )
            .sort((a: Json, b: Json) => a.sort_order - b.sort_order)
            .map((v: Json) => ({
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
              pack_qty: "1",
              lead_time_days: v.lead_time_days ?? "",
              weight_g: v.weight_g ?? "",
              length_cm: v.length_cm ?? "",
              breadth_cm: v.breadth_cm ?? "",
              height_cm: v.height_cm ?? "",
              image_public_id: v.image_public_id ?? ""
            }))
        );
        setCompare((rel.data ?? []).filter((r: Json) => r.kind === "compare").map((r: Json) => r.related_product_id));
        setAlsoBought((rel.data ?? []).filter((r: Json) => r.kind === "also_bought").map((r: Json) => r.related_product_id));
        setBoughtTogether((rel.data ?? []).filter((r: Json) => r.kind === "bought_together").map((r: Json) => r.related_product_id));
        if (syncedByAiRef.current) {
          syncedByAiRef.current = false;
          toastPushRef.current("Updated product form from AI Copilot.", "success");
          const nextTab = pendingFocusTabRef.current;
          pendingFocusTabRef.current = null;
          if (nextTab) {
            window.dispatchEvent(new CustomEvent("pm-studio-focus-tab", { detail: { tab: nextTab } }));
          }
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [slug, reloadNonce]);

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
        ? `Filled ${series.name} specs & sizes. Enter selling prices directly or use Quick Fill.`
        : `Filled ${series.name} surface, frame, and corners.`,
      "success"
    );
  };

  const makeSkuForLabel = (labelText: string, indexFallback: number) => {
    const cleanBase = (form.slug || slugify(form.name) || "ITEM").replace(/-/g, "").toUpperCase();
    const suffix = labelText.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase() || String(indexFallback + 1);
    return `${cleanBase}-${suffix}`;
  };

  const toggleStandardSize = (sz: { label: string; width_cm: number; height_cm: number }) => {
    const existingSizeOpt = options.find((o) => o.kind === "size");
    const sizeAxisName = existingSizeOpt?.name || "Size";
    const currentlyActive = Boolean(
      existingSizeOpt?.values.some((v) => v.value.trim().toLowerCase() === sz.label.toLowerCase())
    );
    const otherActiveAxes = options.filter((o) => o.kind !== "size" && o.values.length > 0);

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

    if (currentlyActive) {
      setVariants((prev) =>
        prev.filter(
          (v) =>
            (v.options?.[sizeAxisName] ?? v.title ?? "").trim().toLowerCase() !== sz.label.toLowerCase()
        )
      );
    } else if (otherActiveAxes.length === 0) {
      setVariants((prev) => {
        const alreadyHas = prev.some(
          (v) => (v.options?.[sizeAxisName] ?? v.title ?? "").trim().toLowerCase() === sz.label.toLowerCase()
        );
        if (alreadyHas) return prev;
        return [
          ...prev,
          {
            sku: makeSkuForLabel(sz.label, prev.length),
            title: sz.label,
            options: { [sizeAxisName]: sz.label },
            price_inr: basePrice,
            compare_at_inr: "",
            cost_inr: "",
            stock: baseStock || "10",
            available: true,
            track_inventory: true,
            allow_backorder: false,
            low_stock_threshold: "",
            pack_qty: "1",
            lead_time_days: "",
            weight_g: String(estimateSingleItemParcelDefaults(sz.label).weight_g),
            length_cm: String(estimateSingleItemParcelDefaults(sz.label).length_cm),
            breadth_cm: String(estimateSingleItemParcelDefaults(sz.label).breadth_cm),
            height_cm: String(estimateSingleItemParcelDefaults(sz.label).height_cm),
            image_public_id: ""
          }
        ];
      });
    }
  };

  const addCustomSizeVariant = (
    rawLabel: string,
    rawPrice: string,
    rawStock: string,
    rawMrp?: string,
    sizeUnit?: DimensionUnit
  ) => {
    const cleanInput = rawLabel.trim();
    if (!cleanInput) {
      toast.push("Enter a size name first (for example: 3 x 4 ft or 60 x 90 cm).", "error");
      return;
    }
    const cleanLabel = sizeUnit ? applyUnitToSizeLabel(cleanInput, sizeUnit) : cleanInput;
    const existingSizeOpt = options.find((o) => o.kind === "size");
    const sizeAxisName = existingSizeOpt?.name || "Size";
    const otherActiveAxes = options.filter((o) => o.kind !== "size" && o.values.length > 0);
    const std = STANDARD_BOARD_SIZES.find((s) => s.label.toLowerCase() === cleanLabel.toLowerCase());
    const parsedDim = parseSizeDimensionsCm(cleanLabel);
    const estBox = estimateSingleItemParcelDefaults(cleanLabel);
    const cleanPrice = rawPrice.trim();
    const cleanMrp = (rawMrp ?? "").trim();
    const cleanStock = rawStock.trim();

    setOptions((prev) => {
      const sizeIdx = prev.findIndex((o) => o.kind === "size");
      if (sizeIdx < 0) {
        return [
          {
            name: "Size",
            kind: "size",
            values: [
              {
                value: cleanLabel,
                swatch_hex: "",
                width_cm: std ? String(std.width_cm) : parsedDim ? String(parsedDim.width_cm) : "",
                height_cm: std ? String(std.height_cm) : parsedDim ? String(parsedDim.height_cm) : ""
              }
            ],
            priceBy: {}
          },
          ...prev
        ];
      }
      return prev.map((o, idx) => {
        if (idx !== sizeIdx) return o;
        if (o.values.some((v) => v.value.trim().toLowerCase() === cleanLabel.toLowerCase())) return o;
        return {
          ...o,
          values: [
            ...o.values,
            {
              value: cleanLabel,
              swatch_hex: "",
              width_cm: std ? String(std.width_cm) : parsedDim ? String(parsedDim.width_cm) : "",
              height_cm: std ? String(std.height_cm) : parsedDim ? String(parsedDim.height_cm) : ""
            }
          ]
        };
      });
    });

    if (otherActiveAxes.length === 0) {
      let didUpdateExisting = false;
      setVariants((prev) => {
        const matchIdx = prev.findIndex(
          (v) => (v.options?.[sizeAxisName] ?? v.title ?? "").trim().toLowerCase() === cleanLabel.toLowerCase()
        );
        if (matchIdx >= 0) {
          if (!cleanPrice && !cleanMrp && !cleanStock) return prev;
          didUpdateExisting = true;
          return prev.map((v, idx) =>
            idx === matchIdx
              ? {
                ...v,
                ...(cleanPrice ? { price_inr: cleanPrice } : {}),
                ...(cleanMrp ? { compare_at_inr: cleanMrp } : {}),
                ...(cleanStock ? { stock: cleanStock } : {})
              }
              : v
          );
        }
        return [
          ...prev,
          {
            sku: makeSkuForLabel(cleanLabel, prev.length),
            title: cleanLabel,
            options: { [sizeAxisName]: cleanLabel },
            price_inr: cleanPrice || basePrice,
            compare_at_inr: cleanMrp,
            cost_inr: "",
            stock: cleanStock || baseStock || "10",
            available: true,
            track_inventory: true,
            allow_backorder: false,
            low_stock_threshold: "",
            pack_qty: "1",
            lead_time_days: "",
            weight_g: String(estBox.weight_g),
            length_cm: String(estBox.length_cm),
            breadth_cm: String(estBox.breadth_cm),
            height_cm: String(estBox.height_cm),
            image_public_id: ""
          }
        ];
      });
      toast.push(
        didUpdateExisting
          ? `Updated price for "${cleanLabel}".`
          : `Added "${cleanLabel}"${cleanPrice ? ` · ₹${cleanPrice}` : ""}.`,
        "success"
      );
      return;
    }

    let combos: Record<string, string>[] = [{}];
    for (const axis of otherActiveAxes) {
      combos = combos.flatMap((c) => axis.values.map((val) => ({ ...c, [axis.name]: val.value })));
    }
    const baseCode = (form.slug || slugify(form.name) || "ITEM").replace(/-/g, "").toUpperCase();
    const key = (o: Record<string, string>) => JSON.stringify(Object.entries(o).sort());
    setVariants((prev) => {
      const existing = new Set(prev.map((v) => key(v.options)));
      const next = [...prev];
      for (const combo of combos) {
        const fullOpts = { [sizeAxisName]: cleanLabel, ...combo };
        if (existing.has(key(fullOpts))) continue;
        next.push({
          sku: `${baseCode}-${Object.values(fullOpts).map((v) => v.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase()).join("-")}`,
          title: Object.values(fullOpts).join(" / "),
          options: fullOpts,
          price_inr: cleanPrice || basePrice,
          compare_at_inr: cleanMrp,
          cost_inr: "",
          stock: cleanStock || baseStock || "10",
          available: true,
          track_inventory: true,
          allow_backorder: false,
          low_stock_threshold: "",
          pack_qty: "1",
          lead_time_days: "",
          weight_g: String(estBox.weight_g),
          length_cm: String(estBox.length_cm),
          breadth_cm: String(estBox.breadth_cm),
          height_cm: String(estBox.height_cm),
          image_public_id: ""
        });
      }
      return next;
    });
    toast.push(`Added "${cleanLabel}" across ${combos.length} option combination${combos.length === 1 ? "" : "s"}.`, "success");
  };

  const applyQuickFillPrice = (targetPrice: string, onlyBlank: boolean) => {
    if (variants.length === 0) {
      toast.push("Pick or add at least one size first.", "error");
      return;
    }
    const clean = targetPrice.trim();
    if (clean !== "" && (!Number.isFinite(Number(clean)) || Number(clean) < 0)) {
      toast.push("Enter a valid selling price in ₹.", "error");
      return;
    }
    let count = 0;
    setVariants((prev) =>
      prev.map((v) => {
        if (onlyBlank && String(v.price_inr ?? "").trim() !== "") return v;
        count += 1;
        return { ...v, price_inr: clean };
      })
    );
    toast.push(
      count === 0 ? "All sizes already have prices set." : `Updated selling price on ${count} variant${count === 1 ? "" : "s"}.`,
      "success"
    );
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
    let combos: Record<string, string>[] = [{}];
    for (const axis of axes) combos = combos.flatMap((c) => axis.values.map((v) => ({ ...c, [axis.name]: v.value })));
    if (combos.length > 500) {
      toast.push("That is more than 500 combinations.", "error");
      return;
    }
    const key = (o: Record<string, string>) => JSON.stringify(Object.entries(o).sort());
    const have = new Set(variants.map((v) => key(v.options)));
    const base = (form.slug || slugify(form.name) || "ITEM").replace(/-/g, "").toUpperCase();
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
        weight_g: String(estimateSingleItemParcelDefaults(c.Size || Object.values(c).join(" ")).weight_g),
        length_cm: String(estimateSingleItemParcelDefaults(c.Size || Object.values(c).join(" ")).length_cm),
        breadth_cm: String(estimateSingleItemParcelDefaults(c.Size || Object.values(c).join(" ")).breadth_cm),
        height_cm: String(estimateSingleItemParcelDefaults(c.Size || Object.values(c).join(" ")).height_cm),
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
        length_cm: "",
        breadth_cm: "",
        height_cm: "",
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

  /* --------------------------------- marketplace fetch --------------------------------- */
  const fetchMarketplacePrice = async (
    kind: "amazon" | "flipkart",
    overrideUrl?: string,
    opts?: { silent?: boolean; persist?: boolean }
  ): Promise<number | null> => {
    const rawUrl = (overrideUrl ?? (kind === "amazon" ? form.amazon_url : form.flipkart_url)).trim();
    if (!/^https:\/\/(www\.)?(amazon\.in|amzn\.in|a\.co|flipkart\.com|dl\.flipkart\.com)/i.test(rawUrl)) {
      if (!opts?.silent && rawUrl) {
        toast.push(
          kind === "amazon" ? "Enter a valid https://amazon.in link." : "Enter a valid https://flipkart.com link.",
          "error"
        );
      }
      return null;
    }

    setFetchingMarketplace(kind);
    try {
      const { data: sess } = await db().auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        if (!opts?.silent) toast.push("Sign in again to fetch marketplace prices.", "error");
        return null;
      }
      const res = await fetch("/api/admin/marketplace-price", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          url: rawUrl,
          ...(id ? { productId: id } : {}),
          ...(form.slug ? { slug: form.slug } : {}),
          persist: Boolean(opts?.persist && (id || form.slug))
        })
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        priceInr?: number | null;
        finalUrl?: string | null;
        fetchedAt?: string;
        error?: string;
      };
      if (json.ok && json.priceInr) {
        setForm((prev) => ({
          ...prev,
          ...(kind === "amazon"
            ? {
              amazon_url: json.finalUrl || rawUrl,
              amazon_price_inr: String(json.priceInr)
            }
            : {
              flipkart_url: json.finalUrl || rawUrl,
              flipkart_price_inr: String(json.priceInr)
            }),
          marketplace_updated_at: json.fetchedAt || new Date().toISOString()
        }));
        if (!opts?.silent) {
          toast.push(
            `${kind === "amazon" ? "Amazon" : "Flipkart"} price updated: ₹${Number(json.priceInr).toLocaleString("en-IN")}`,
            "success"
          );
        }
        return Number(json.priceInr);
      }
      if (!opts?.silent) {
        toast.push(json.error ?? `Could not read price from ${kind}.`, "error");
      }
      return null;
    } catch {
      if (!opts?.silent) toast.push("Network error while fetching price.", "error");
      return null;
    } finally {
      setFetchingMarketplace(null);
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
      slug: (form.slug.trim() || slugify(form.name)).trim(),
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
      amazon_url: form.amazon_url.trim() || null,
      amazon_price_inr: num(form.amazon_price_inr),
      flipkart_url: form.flipkart_url.trim() || null,
      flipkart_price_inr: num(form.flipkart_price_inr),
      marketplace_updated_at: form.marketplace_updated_at.trim() || null,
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
        pack_qty: 1,
        lead_time_days: num(String(v.lead_time_days)),
        weight_g: num(String(v.weight_g)),
        length_cm: num(String(v.length_cm)),
        breadth_cm: num(String(v.breadth_cm)),
        height_cm: num(String(v.height_cm)),
        image_public_id: v.image_public_id || null
      }))
    };
  }, [aPlusMedia, form, id, media, options, specs, variants]);

  const save = async () => {
    if (!payload.name || !payload.category_id) {
      setActiveQuickSection("identity");
      toast.push("Please enter Product name and choose a Category.", "error");
      return;
    }
    if (!payload.slug) {
      setActiveQuickSection("identity");
      toast.push("Enter a valid product name so a web link can be created automatically.", "error");
      return;
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(payload.slug)) {
      setActiveQuickSection("identity");
      toast.push("Open URL Slug & Brand → URL slug may contain lowercase letters, numbers and hyphens only.", "error");
      return;
    }
    setSaving(true);
    try {
      let nextAmazonPrice = payload.amazon_price_inr;
      const nextAmazonUrl = payload.amazon_url;
      let nextFlipkartPrice = payload.flipkart_price_inr;
      const nextFlipkartUrl = payload.flipkart_url;
      let nextMpUpdated = payload.marketplace_updated_at;

      // Auto-fetch any marketplace URL whose price hasn't been populated yet
      if (nextAmazonUrl && nextAmazonPrice === null) {
        const fetched = await fetchMarketplacePrice("amazon", nextAmazonUrl, { silent: true });
        if (fetched !== null) {
          nextAmazonPrice = fetched;
          nextMpUpdated = new Date().toISOString();
        }
      }
      if (nextFlipkartUrl && nextFlipkartPrice === null) {
        const fetched = await fetchMarketplacePrice("flipkart", nextFlipkartUrl, { silent: true });
        if (fetched !== null) {
          nextFlipkartPrice = fetched;
          nextMpUpdated = new Date().toISOString();
        }
      }

      const fullPayload = {
        ...payload,
        amazon_url: nextAmazonUrl,
        amazon_price_inr: nextAmazonPrice,
        flipkart_url: nextFlipkartUrl,
        flipkart_price_inr: nextFlipkartPrice,
        marketplace_updated_at: nextMpUpdated
      };

      let productId: string;
      try {
        productId = await rpc<string>("admin_upsert_product", { p: fullPayload });
      } catch (err) {
        const msg = (err as Error)?.message ?? "";
        if (/amazon_url|flipkart_url|marketplace_updated_at/i.test(msg)) {
          const {
            amazon_url: _au,
            amazon_price_inr: _ap,
            flipkart_url: _fu,
            flipkart_price_inr: _fp,
            marketplace_updated_at: _mu,
            ...basePayload
          } = fullPayload;
          void _au; void _ap; void _fu; void _fp; void _mu;
          productId = await rpc<string>("admin_upsert_product", { p: basePayload });
        } else {
          throw err;
        }
      }

      // Always sync marketplace prices mirror in site_content so storefront displays chips immediately
      const { data: mpRow } = await db()
        .from("site_content")
        .select("value")
        .eq("key", MARKETPLACE_PRICES_KEY)
        .maybeSingle();
      const mpMap = normalizeMarketplacePricesMap(mpRow?.value);
      if (nextAmazonUrl || nextAmazonPrice !== null || nextFlipkartUrl || nextFlipkartPrice !== null) {
        mpMap[payload.slug] = {
          amazonUrl: nextAmazonUrl,
          amazonPriceInr: nextAmazonPrice,
          flipkartUrl: nextFlipkartUrl,
          flipkartPriceInr: nextFlipkartPrice,
          updatedAt: nextMpUpdated || new Date().toISOString()
        };
      } else {
        delete mpMap[payload.slug];
      }
      await db()
        .from("site_content")
        .upsert({ key: MARKETPLACE_PRICES_KEY, value: mpMap as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "key" });

      // Persist comparison curation attributes (Best For, Usage Level, Lockable, custom rows)
      const { data: cmpRow } = await db()
        .from("site_content")
        .select("value")
        .eq("key", COMPARE_CURATION_KEY)
        .maybeSingle();
      const cmpMap = normalizeCompareCurationMap(cmpRow?.value);
      const nextCmpEntry = normalizeCompareCurationMap({ [payload.slug]: compareMeta })[payload.slug];
      if (nextCmpEntry) {
        cmpMap[payload.slug] = nextCmpEntry;
      } else {
        delete cmpMap[payload.slug];
      }
      await db()
        .from("site_content")
        .upsert({ key: COMPARE_CURATION_KEY, value: cmpMap as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "key" });

      const { data: revRow } = await db()
        .from("site_content")
        .select("value")
        .eq("key", PRODUCT_REVIEW_SETTINGS_KEY)
        .maybeSingle();
      const nextRevSettings = toggleSlugInReviewSettings(
        normalizeProductReviewSettings(revRow?.value),
        payload.slug,
        showReviews
      );
      await db()
        .from("site_content")
        .upsert({ key: PRODUCT_REVIEW_SETTINGS_KEY, value: nextRevSettings as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "key" });

      const { data: seoRow } = await db()
        .from("site_content")
        .select("value")
        .eq("key", PRODUCT_SEO_KEY)
        .maybeSingle();
      const seoMap = normalizeProductSeoMap(seoRow?.value);
      const seoSlugKey = payload.slug.trim().toLowerCase();
      const cleanSeoKeywords = payload.tags.filter((t) => !isInternalFrameTag(t));
      if (form.seo_title.trim() || form.seo_description.trim() || form.google_product_category.trim() || form.gtin.trim() || cleanSeoKeywords.length > 0) {
        seoMap[seoSlugKey] = {
          ...(form.seo_title.trim() ? { seoTitle: form.seo_title.trim() } : {}),
          ...(form.seo_description.trim() ? { seoDescription: form.seo_description.trim() } : {}),
          ...(cleanSeoKeywords.length > 0 ? { keywords: cleanSeoKeywords } : {}),
          ...(form.google_product_category.trim() ? { googleProductCategory: form.google_product_category.trim() } : {}),
          ...(form.gtin.trim() ? { gtin: form.gtin.trim() } : {}),
          updatedAt: new Date().toISOString()
        };
      } else {
        delete seoMap[seoSlugKey];
      }
      await db()
        .from("site_content")
        .upsert({ key: PRODUCT_SEO_KEY, value: seoMap as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "key" });

      await rpc("admin_set_relations", { p_product_id: productId, p_kind: "compare", p_related: compare });
      await rpc("admin_set_relations", { p_product_id: productId, p_kind: "also_bought", p_related: alsoBought });
      await rpc("admin_set_relations", { p_product_id: productId, p_kind: "bought_together", p_related: boughtTogether });
      void revalidateStorefront("all", payload.slug);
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
  const firstCoverImage = media.find((m) => m.public_id.trim())?.public_id.trim() ?? null;
  const variantPrices = variants
    .map((v) => num(String(v.price_inr)))
    .filter((n): n is number => n !== null && Number.isFinite(n) && n > 0);
  const minCandidatePrice = variantPrices.length > 0 ? Math.min(...variantPrices) : null;

  const filledSpecsCount = specs.filter((s) => s.label.trim() && s.value.trim()).length;
  const mediaCount = media.filter((m) => m.public_id.trim()).length + aPlusMedia.filter((m) => m.public_id.trim()).length;
  const crossSellCount = compare.length + boughtTogether.length + alsoBought.length;

  const quickSections: {
    id: QuickSectionId;
    title: string;
    subtitle: string;
    ready: boolean;
    count?: number | string;
  }[] = [
    {
      id: "identity",
      title: "Product Identity",
      subtitle: "Name, Category, Series",
      ready: Boolean(form.name.trim() && form.category_id),
      count: form.series_id ? "Series" : undefined
    },
    {
      id: "copy",
      title: "Copy & Keywords",
      subtitle: "Summary, Overview, Search",
      ready: Boolean(form.description.trim() || form.blurb.trim())
    },
    {
      id: "frames",
      title: "Frame Switcher",
      subtitle: "4 Frame Tiers",
      ready: form.tags.includes("pm_frame_")
    },
    {
      id: "specs",
      title: "Specifications",
      subtitle: "Attributes & Table Preview",
      ready: filledSpecsCount > 0,
      count: filledSpecsCount || undefined
    },
    {
      id: "media",
      title: "Photos & A+ Banners",
      subtitle: "Gallery & Showcase",
      ready: media.some((m) => m.public_id.trim()),
      count: mediaCount || undefined
    },
    {
      id: "pricing",
      title: "Pricing, GST & Links",
      subtitle: "Tax, MOQ & Amazon/Flipkart",
      ready: Boolean(form.gst_rate && form.hsn_code)
    },
    {
      id: "sizes",
      title: "Sizes & Parcel Box",
      subtitle: "SKUs, ₹ Prices & L×B×H",
      ready: variants.length > 0,
      count: variants.length || undefined
    },
    {
      id: "compare",
      title: "Compare & Cross-Sell",
      subtitle: "Similar & Bundles",
      ready: crossSellCount > 0,
      count: crossSellCount || undefined
    },
    {
      id: "seo",
      title: "SEO & Visibility",
      subtitle: "Merchant & Publish",
      ready: form.published
    }
  ];

  const activeSecIndex = Math.max(0, quickSections.findIndex((s) => s.id === activeQuickSection));
  const prevQuickSection = activeSecIndex > 0 ? quickSections[activeSecIndex - 1] : null;
  const nextQuickSection = activeSecIndex < quickSections.length - 1 ? quickSections[activeSecIndex + 1] : null;
  const completedQuickCount = quickSections.filter((s) => s.ready).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Workspace Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface px-4 py-2.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
        <div className="inline-flex rounded-full bg-subtle/80 p-1">
          <button
            type="button"
            onClick={() => setEditorMode("classic")}
            className={classNames(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-caption font-semibold transition-colors",
              editorMode === "classic" ? "bg-primary text-onprimary" : "text-muted hover:text-ink"
            )}
          >
            <ListChecks className="size-3.5" aria-hidden />
            Quick Form
          </button>
          <button
            type="button"
            onClick={() => setEditorMode("studio")}
            className={classNames(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-caption font-semibold transition-colors",
              editorMode === "studio" ? "bg-primary text-onprimary" : "text-muted hover:text-ink"
            )}
          >
            <LayoutTemplate className="size-3.5" aria-hidden />
            Visual Studio
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {id && form.slug && (
            <StorefrontLink
              href={productPath(form.slug)}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-subtle px-3.5 text-caption font-medium text-ink hover:bg-hair"
            >
              View live
              <ExternalLink className="size-3.5 text-muted" aria-hidden />
            </StorefrontLink>
          )}
          <Button size="sm" onClick={() => void save()} loading={saving} disabled={saving} className="rounded-full px-5">
            Save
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
          compareMeta={compareMeta}
          setCompareMeta={setCompareMeta}
          showReviews={showReviews}
          onChangeShowReviews={setShowReviews}
          basePrice={basePrice}
          setBasePrice={setBasePrice}
          baseStock={baseStock}
          setBaseStock={setBaseStock}
          bulkDiscount={bulkDiscount}
          setBulkDiscount={setBulkDiscount}
          uploading={uploading}
          uploadingAPlus={uploadingAPlus}
          fetchingMarketplace={fetchingMarketplace}
          presets={presets}
          onSavePresets={savePresets}
          onUploadImages={uploadImages}
          onFetchMarketplacePrice={fetchMarketplacePrice}
          onApplySeriesDefaults={applySeriesDefaults}
          onToggleStandardSize={toggleStandardSize}
          onAddCustomSizeVariant={addCustomSizeVariant}
          onApplyQuickFillPrice={applyQuickFillPrice}
          onOpenCategoryPicker={() => setPickerDrawer("category")}
          onOpenCollectionPicker={() => setPickerDrawer("collection")}
          onOpenComparePicker={() => setPickerDrawer("compare")}
          onOpenAlsoBoughtPicker={() => setPickerDrawer("also_bought")}
          onOpenBoughtTogetherPicker={() => setPickerDrawer("bought_together")}
          boughtTogether={boughtTogether}
          setBoughtTogether={setBoughtTogether}
          onOpenFrameSidebar={(tierId, tierLabel, currentLinkedSlug) => {
            setFramePickerState({ tierId, tierLabel, currentLinkedSlug });
            setPickerDrawer("frame");
          }}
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
        <div className="grid gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:items-start">
          {/* Amazon-style Left Section Sidebar (Desktop) */}
          <aside
            aria-label="Product Quick Form sections"
            className="hidden overflow-hidden rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface shadow-[0_2px_8px_rgba(15,23,42,0.04)] lg:sticky lg:top-[5.25rem] lg:flex lg:flex-col"
          >
            <div className="flex items-center justify-between gap-2 bg-[var(--pm-paper-soft)] px-4 py-3">
              <div>
                <p className="font-display text-body-sm font-bold text-ink">Product Sections</p>
                <p className="text-[0.6875rem] text-muted">Click any block to edit</p>
              </div>
              <span className="tabular rounded-full border border-[var(--pm-board-mat-border)] bg-surface px-2.5 py-0.5 text-[0.6875rem] font-semibold text-ink">
                {completedQuickCount}/{quickSections.length}
              </span>
            </div>

            <div className="pm-receipt-tear divide-y divide-dashed divide-[var(--pm-paper-border)]/75">
              {quickSections.map((sec, idx) => {
                const isActive = activeQuickSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveQuickSection(sec.id)}
                    aria-current={isActive ? "step" : undefined}
                    className={classNames(
                      "flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors",
                      isActive
                        ? "border-l-[3px] border-l-ink bg-[var(--pm-paper-tint)]/80 font-medium text-ink"
                        : "border-l-[3px] border-l-transparent text-ink-soft hover:bg-[var(--pm-paper-soft)] hover:text-ink"
                    )}
                  >
                    <span className="mt-0.5 shrink-0" aria-hidden>
                      {sec.ready ? (
                        <CheckCircle2
                          className={classNames("size-4", isActive ? "text-emerald-700" : "text-emerald-600/80")}
                        />
                      ) : (
                        <span
                          className={classNames(
                            "flex size-4 items-center justify-center rounded-full text-[0.625rem] font-bold",
                            isActive ? "bg-ink text-surface" : "bg-subtle text-muted"
                          )}
                        >
                          {idx + 1}
                        </span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={classNames("truncate text-caption", isActive ? "font-semibold text-ink" : "font-medium")}>
                          {sec.title}
                        </span>
                        {sec.count !== undefined && (
                          <span className="tabular shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[0.625rem] font-semibold text-muted ring-1 ring-line/80">
                            {sec.count}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[0.6875rem] text-muted">{sec.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pm-receipt-tear flex items-center justify-between gap-2 bg-[var(--pm-paper-soft)]/50 px-3.5 py-3">
              <span className="text-[0.6875rem] font-medium text-muted">
                Status: <strong className="text-ink">{form.published ? "Published" : "Draft"}</strong>
              </span>
              <Button size="sm" onClick={() => void save()} loading={saving} disabled={saving} className="h-8 rounded-full px-3.5 text-caption">
                Save
              </Button>
            </div>
          </aside>

          {/* Mobile Section Stepper Strip */}
          <nav
            aria-label="Product sections"
            className="flex gap-1.5 overflow-x-auto rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface p-2 text-caption lg:hidden"
          >
            {quickSections.map((sec, idx) => {
              const isActive = activeQuickSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveQuickSection(sec.id)}
                  className={classNames(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition-colors",
                    isActive
                      ? "bg-ink text-surface"
                      : "bg-[var(--pm-paper-soft)] text-ink-soft hover:bg-[var(--pm-paper-tint)]"
                  )}
                >
                  <span>{idx + 1}. {sec.title}</span>
                  {sec.count !== undefined && (
                    <span className="tabular opacity-75">({sec.count})</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Active Single-Section Panel */}
          <div className="min-w-0 flex flex-col gap-4">
          {activeQuickSection === "identity" && (
          <div id="sec-identity">
            <Section title="1. Identity & Category" aside={<span className="text-caption text-muted">Core listing &amp; series placement</span>}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="Product name *"
                    placeholder="e.g. Eco Premium Non-Magnetic White Board"
                    value={form.name}
                    onChange={(e) => {
                      set("name", e.target.value);
                      if (!slug && (!form.slug || form.slug === slugify(form.name))) set("slug", slugify(e.target.value));
                    }}
                    required
                  />
                </div>

                <PickerFieldButton
                  label="Category"
                  required
                  icon="category"
                  valueText={topCategories.find((c) => c.id === form.category_id)?.name}
                  placeholder="Click to choose from your Categories…"
                  subText={
                    form.subcategory_ids.length > 0
                      ? childCategories
                        .filter((s) => form.subcategory_ids.includes(s.id))
                        .map((s) => s.name)
                        .join(", ")
                      : "Choose from right-side category panel"
                  }
                  badge={form.category_id ? "Change" : "Required"}
                  onClick={() => setPickerDrawer("category")}
                />

                <div className="flex flex-col gap-1.5">
                  <PickerFieldButton
                    label="Collection / Series"
                    icon="collection"
                    valueText={selectedSeries?.name}
                    placeholder="Optional — choose Collection or Series…"
                    subText={selectedSeries ? `${selectedSeries.kind === "collection" ? "Collection" : "Series"}${selectedSeries.frame ? ` · ${selectedSeries.frame}` : ""}` : "Groups products in collections & 4-frame switcher"}
                    badge={selectedSeries ? (selectedSeries.kind === "collection" ? "Collection" : "Series") : "Browse"}
                    onClick={() => setPickerDrawer("collection")}
                  />
                  {selectedSeries && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button type="button" size="sm" variant="secondary" onClick={() => applySeriesDefaults(selectedSeries, false)} className="h-7 rounded-full border border-line bg-page px-2.5 text-[0.6875rem]">
                        <Sparkles className="size-3 text-primary" aria-hidden />
                        Auto-fill {selectedSeries.name} specs
                      </Button>
                      {Boolean(selectedSeries.sizes?.length) && (
                        <Button type="button" size="sm" variant="secondary" onClick={() => applySeriesDefaults(selectedSeries, true)} className="h-7 rounded-full border border-line bg-page px-2.5 text-[0.6875rem]">
                          + Fill standard sizes
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                <details className="rounded-xl border border-dashed border-[var(--pm-paper-border)] bg-[var(--pm-paper-soft)]/70 p-3.5 sm:col-span-2">
                  <summary className="cursor-pointer select-none text-caption font-semibold text-ink">
                    URL Slug, Brand &amp; Video (Auto-generated)
                  </summary>
                  <p className="mt-1 text-[0.6875rem] text-muted">
                    The product web link (URL slug) is generated automatically from the Product name. Edit only if you specifically want a custom URL.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Web URL Slug (Auto)"
                      hint={slug ? `Live link: ${productPath(form.slug)}` : `Auto link: ${productPath(form.slug || slugify(form.name) || "product-name")}`}
                      value={form.slug}
                      onChange={(e) => set("slug", e.target.value)}
                      placeholder="auto-generated-from-name"
                    />
                    <Input label="Brand" value={form.brand} onChange={(e) => set("brand", e.target.value)} />
                    <Input label="Video ID (optional)" value={form.video_id} onChange={(e) => set("video_id", e.target.value)} />
                  </div>
                </details>
              </div>
            </Section>
          </div>
          )}

          {activeQuickSection === "copy" && (
          <div id="sec-copy">
            <Section title="2. Summary, Description & Keywords" aside={<span className="text-caption text-muted">Storefront copy &amp; search discovery</span>}>
              <div className="grid gap-4">
                <Area
                  label="Short summary"
                  rows={3}
                  hint="Shown under the title, in quick-view cards and Google search preview."
                  placeholder="Write a crisp 1-2 line summary highlighting surface quality, frame and ideal use…"
                  value={form.blurb}
                  onChange={(e) => set("blurb", e.target.value)}
                />

                <div className="border-t border-dashed border-[var(--pm-paper-border)]/75 pt-4">
                  <Area
                    label="Full description / Overview"
                    rows={8}
                    hint="Detailed description shown on the product page."
                    placeholder="Describe writing face, aluminium frame grade, mounting hardware included, ideal classrooms/offices, and sizes…"
                    value={form.description}
                    onChange={(e) => set("description", e.target.value)}
                    className="min-h-[12rem]"
                  />
                </div>

                <div className="flex flex-col gap-2 border-t border-dashed border-[var(--pm-paper-border)]/75 pt-4">
                  <Area
                    label="Search keywords & tags"
                    rows={3}
                    hint="Comma-separated words customers search (e.g. whiteboard, magnetic board, marker board, office board, 3x4 board)."
                    placeholder="white board, magnetic whiteboard, aluminium frame board, wall writing board…"
                    value={form.tags
                      .split(",")
                      .map((t) => t.trim())
                      .filter((t) => t && !isInternalFrameTag(t))
                      .join(", ")}
                    onChange={(e) => {
                      const clean = e.target.value
                        .split(",")
                        .map((t) => t.trim())
                        .filter((t) => t && !isInternalFrameTag(t));
                      const internal = form.tags
                        .split(",")
                        .map((t) => t.trim())
                        .filter((t) => t && isInternalFrameTag(t));
                      set("tags", [...clean, ...internal].join(", "));
                    }}
                  />
                  {form.tags
                    .split(",")
                    .map((t) => t.trim())
                    .some((t) => t && !isInternalFrameTag(t)) && (
                      <div className="flex flex-wrap gap-1.5">
                        {form.tags
                          .split(",")
                          .map((t) => t.trim())
                          .filter((t) => t && !isInternalFrameTag(t))
                          .slice(0, 20)
                          .map((tag, idx) => (
                            <span
                              key={`${tag}-${idx}`}
                              className="rounded-full border border-[var(--pm-board-mat-border)] bg-[var(--pm-paper-soft)] px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink-soft"
                            >
                              {tag}
                            </span>
                          ))}
                      </div>
                    )}
                </div>
              </div>
            </Section>
          </div>
          )}

          {activeQuickSection === "frames" && (
          <div id="sec-frames">
            <Section title="3. Frame Switcher (4 Tiers)" aside={<span className="text-caption text-muted">Link alternative frame grades cleanly</span>}>
              <FrameSwitcherEditor
                id={id}
                slug={form.slug}
                name={form.name}
                categoryId={form.category_id}
                seriesId={form.series_id}
                boardType={form.board_type}
                surfaceKind={form.surface_kind}
                doubleSided={form.double_sided}
                frame={form.frame}
                tagsText={form.tags}
                onChangeTagsText={(next) => set("tags", next)}
                products={products}
                seriesList={seriesList}
                onOpenFrameSidebar={(tierId, tierLabel, currentLinkedSlug) => {
                  setFramePickerState({ tierId, tierLabel, currentLinkedSlug });
                  setPickerDrawer("frame");
                }}
              />
            </Section>
          </div>
          )}

          {activeQuickSection === "specs" && (
          <div id="sec-specs">
            <Section
              title="4. Specifications & Live Website Preview"
              aside={<span className="text-caption text-muted">Edit left · Live preview right</span>}
            >
            <SpecBuilder
              specs={specs}
              onChange={setSpecs}
              presets={presets}
              onSavePresets={savePresets}
              onApplyTemplateAttributes={applyTemplateAttributes}
              boardFacts={{
                productName: form.name,
                surface: form.surface,
                frame: form.frame,
                corners: form.corners,
                board_type: form.board_type,
                surface_kind: form.surface_kind,
                magnetic: form.magnetic,
                double_sided: form.double_sided,
                sku: variants[0]?.sku,
                sizeLabel: variants[0]?.title,
                hsn_code: form.hsn_code,
                onPatchCore: (patch) =>
                  setForm((prev) => ({
                    ...prev,
                    ...patch
                  }))
              }}
            />
          </Section>
          </div>
          )}

          {activeQuickSection === "media" && (
          <div id="sec-media" className="space-y-4">
          <Section title="5. Photos" aside={<span className="text-caption text-muted">Gallery thumbnails shown on storefront</span>}>
            <div className="flex flex-wrap gap-3">
              {media.map((m, i) => (
                <div key={i} className="flex w-48 flex-col gap-2 rounded-2xl border border-[var(--pm-board-mat-border)] bg-page/70 p-2.5">
                  {m.public_id.trim() && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={imageUrl(m.public_id.trim(), { fit: "scale", width: 400 })}
                      alt={m.alt}
                      referrerPolicy="no-referrer"
                      className="h-28 w-full rounded-xl border border-line/60 bg-white object-contain"
                    />
                  )}
                  <input
                    className="h-8 rounded-xl border border-line bg-surface px-2.5 text-caption focus:border-ink focus:outline-none"
                    placeholder="Image ID, URL, or Google Drive link"
                    value={m.public_id}
                    onChange={(e) =>
                      setMedia(media.map((x, j) => (j === i ? { ...x, public_id: normalizeMediaInput(e.target.value) } : x)))
                    }
                    aria-label="Image id or link"
                  />
                  <div className="flex justify-between text-caption">
                    <button type="button" className="text-muted hover:text-ink" onClick={() => i > 0 && setMedia(media.map((x, j) => (j === i - 1 ? media[i] : j === i ? media[i - 1] : x)))}>Move up</button>
                    <button type="button" className="text-muted hover:text-danger" onClick={() => setMedia(media.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-dashed border-[var(--pm-paper-border)] pt-3.5">
              <label className="cursor-pointer rounded-full border border-line-strong bg-surface px-4 py-2 text-body-sm font-medium text-ink transition-colors hover:bg-subtle">
                {uploading ? "Uploading…" : "Upload photos"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={(e) => void uploadImages(e.target.files, "product")} />
              </label>
              <Button size="sm" variant="secondary" className="rounded-full border border-line bg-subtle/60 text-ink hover:bg-hair" onClick={() => setMedia([...media, { public_id: "", alt: "" }])}>Add link / id</Button>
            </div>
          </Section>

          <Section
            title="Product Showcase Banners (A+)"
            aside={<span className="text-caption text-muted">Shown when buyers open Product Showcase tab</span>}
          >
            {aPlusMedia.length === 0 ? (
              <p className="text-body-sm text-muted">No A+ banners added yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {aPlusMedia.map((m, i) => (
                  <div key={i} className="flex flex-col gap-2 rounded-2xl bg-subtle/45 p-3 sm:flex-row sm:items-center sm:gap-4">
                    {m.public_id.trim() ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={imageUrl(m.public_id.trim(), { fit: "scale", width: 800 })}
                        alt={m.alt || `A+ panel ${i + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-24 w-full shrink-0 rounded-xl bg-white object-cover sm:w-56"
                      />
                    ) : (
                      <div className="flex h-24 w-full shrink-0 items-center justify-center rounded-xl bg-surface text-caption text-muted sm:w-56">Preview</div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <input
                        className="h-9 w-full rounded-xl border-0 bg-surface px-3 text-caption focus:outline-none focus:ring-2 focus:ring-ink/15"
                        placeholder="Image link, Google Drive link, or Cloudinary id"
                        value={m.public_id}
                        onChange={(e) =>
                          setAPlusMedia(
                            aPlusMedia.map((x, j) => (j === i ? { ...x, public_id: normalizeMediaInput(e.target.value) } : x))
                          )
                        }
                        aria-label={`A+ image ${i + 1} url or id`}
                      />
                      <input className="h-9 w-full rounded-xl border-0 bg-surface px-3 text-caption focus:outline-none focus:ring-2 focus:ring-ink/15" placeholder="Alt text (optional)" value={m.alt} onChange={(e) => setAPlusMedia(aPlusMedia.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} aria-label={`A+ image ${i + 1} alt text`} />
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-caption">
                      <button type="button" disabled={i === 0} className="rounded-full bg-surface px-2.5 py-1 text-muted hover:text-ink disabled:opacity-30" onClick={() => i > 0 && setAPlusMedia(aPlusMedia.map((x, j) => (j === i - 1 ? aPlusMedia[i] : j === i ? aPlusMedia[i - 1] : x)))}>Up</button>
                      <button type="button" disabled={i === aPlusMedia.length - 1} className="rounded-full bg-surface px-2.5 py-1 text-muted hover:text-ink disabled:opacity-30" onClick={() => i < aPlusMedia.length - 1 && setAPlusMedia(aPlusMedia.map((x, j) => (j === i + 1 ? aPlusMedia[i] : j === i ? aPlusMedia[i + 1] : x)))}>Down</button>
                      <button type="button" className="rounded-full bg-red-50 px-3 py-1 font-semibold text-danger hover:bg-red-100" onClick={() => setAPlusMedia(aPlusMedia.filter((_, j) => j !== i))}>Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-full bg-ink px-4 py-2 text-body-sm font-semibold text-page transition-colors hover:bg-primary">
                {uploadingAPlus ? "Uploading…" : "Upload A+ banners"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={(e) => void uploadImages(e.target.files, "a_plus")} />
              </label>
              <Button size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" onClick={() => setAPlusMedia([...aPlusMedia, { public_id: "", alt: "" }])}>Add banner link</Button>
            </div>
          </Section>
          </div>
          )}

          {activeQuickSection === "pricing" && (
          <div id="sec-pricing">
          <Section title="6. Price Rules, Tax & Marketplace Sync" aside={<span className="text-caption text-muted">GST settings left/top · Marketplace sync below</span>}>
            <div className="grid gap-3.5 rounded-xl border border-[var(--pm-board-mat-border)] bg-page/60 p-4 sm:grid-cols-4">
              <Pick label="Selling" value={form.price_mode} onChange={(v) => set("price_mode", v)} options={[["fixed", "Online at listed prices"], ["on_request", "Price on request"]]} />
              <Input label="GST rate (%)" type="number" step="0.01" value={form.gst_rate} onChange={(e) => set("gst_rate", e.target.value)} />
              <Input label="HSN code" value={form.hsn_code} onChange={(e) => set("hsn_code", e.target.value)} />
              <Input label="Minimum order quantity" type="number" min={1} value={form.minimum_order_quantity} onChange={(e) => set("minimum_order_quantity", e.target.value)} />
              <Input label="Suggest bulk quote from" type="number" min={1} value={form.bulk_suggestion_quantity} onChange={(e) => set("bulk_suggestion_quantity", e.target.value)} />
              <Check label="Enquiry only (cannot be bought online)" checked={form.enquiry_only} onChange={(v) => set("enquiry_only", v)} />
              <Check label="Needs data (shown as incomplete)" checked={form.needs_data} onChange={(v) => set("needs_data", v)} />
            </div>

            <div className="my-4 border-t border-dashed border-[var(--pm-paper-border)]" />

            <div className="grid gap-3.5 rounded-xl border border-[var(--pm-board-mat-border)] bg-page/60 p-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Input
                  label="Amazon product link"
                  type="url"
                  value={form.amazon_url}
                  onChange={(e) => set("amazon_url", e.target.value)}
                  onBlur={() => {
                    if (form.amazon_url.trim() && !form.amazon_price_inr.trim()) {
                      void fetchMarketplacePrice("amazon", form.amazon_url);
                    }
                  }}
                  placeholder="https://www.amazon.in/dp/..."
                />
                <div className="flex items-end gap-2">
                  <Input
                    label="Amazon price (₹)"
                    type="number"
                    step="0.01"
                    value={form.amazon_price_inr}
                    onChange={(e) => set("amazon_price_inr", e.target.value)}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={fetchingMarketplace === "amazon"}
                    disabled={!form.amazon_url.trim() || Boolean(fetchingMarketplace)}
                    onClick={() => void fetchMarketplacePrice("amazon")}
                    className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                  >
                    Fetch
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Input
                  label="Flipkart product link"
                  type="url"
                  value={form.flipkart_url}
                  onChange={(e) => set("flipkart_url", e.target.value)}
                  onBlur={() => {
                    if (form.flipkart_url.trim() && !form.flipkart_price_inr.trim()) {
                      void fetchMarketplacePrice("flipkart", form.flipkart_url);
                    }
                  }}
                  placeholder="https://www.flipkart.com/.../p/..."
                />
                <div className="flex items-end gap-2">
                  <Input
                    label="Flipkart price (₹)"
                    type="number"
                    step="0.01"
                    value={form.flipkart_price_inr}
                    onChange={(e) => set("flipkart_price_inr", e.target.value)}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={fetchingMarketplace === "flipkart"}
                    disabled={!form.flipkart_url.trim() || Boolean(fetchingMarketplace)}
                    onClick={() => void fetchMarketplacePrice("flipkart")}
                    className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair"
                  >
                    Fetch
                  </Button>
                </div>
              </div>
            </div>
          </Section>
          </div>
          )}

          {activeQuickSection === "sizes" && (
          <div id="sec-sizes">
          <Section
            title="7. Sizes, Selling Prices & Parcel Dimensions"
            aside={
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" className="rounded-full border border-line bg-page text-ink" onClick={addSingleVariant}>
                  + Custom row
                </Button>
              </div>
            }
          >
            {/* 1-Click Standard Board Sizes */}
            <div className="mb-4 rounded-xl border border-line bg-page/70 p-3.5">
              <p className="text-caption font-semibold text-ink">1. Click board sizes to add or remove</p>
              <p className="mb-2.5 text-[0.6875rem] text-muted">Clicking any size adds it straight into the pricing table below — enter each size&apos;s Selling Price directly.</p>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_BOARD_SIZES.map((sz) => {
                  const active = addedSizeLabels.has(sz.label.toLowerCase());
                  return (
                    <button
                      key={sz.label}
                      type="button"
                      onClick={() => toggleStandardSize(sz)}
                      className={classNames(
                        "rounded-full border px-3 py-1 text-caption font-medium transition-colors",
                        active ? "border-primary bg-primary text-onprimary" : "border-line-strong bg-surface text-ink hover:border-primary"
                      )}
                    >
                      {active ? "✓ " : "+ "}
                      {sz.shortLabel} ({sz.width_cm}×{sz.height_cm} cm)
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Direct Add Custom Size + Unit + Price */}
            <div className="mb-4 grid items-end gap-2.5 rounded-xl border border-line bg-page/70 p-3.5 sm:grid-cols-[1.4fr_0.55fr_0.9fr_0.7fr_auto]">
              <Input
                label="Or add any custom size"
                placeholder={`e.g. 2.5 x 4 (uses ${customSizeUnit})`}
                value={customSizeLabel}
                onChange={(e) => setCustomSizeLabel(e.target.value)}
              />
              <label className="flex flex-col gap-1">
                <span className="text-caption font-medium text-ink-soft">Size Unit</span>
                <select
                  aria-label="Custom size unit"
                  value={customSizeUnit}
                  onChange={(e) => setCustomSizeUnit(e.target.value as DimensionUnit)}
                  className="h-10 rounded-xl border border-line-strong bg-surface px-2.5 text-body-sm text-ink focus:border-primary focus:outline-none"
                >
                  {DIMENSION_UNIT_OPTIONS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="Selling Price ₹ (optional)"
                type="number"
                placeholder="e.g. 2450"
                value={customSizePrice}
                onChange={(e) => setCustomSizePrice(e.target.value)}
              />
              <Input
                label="Stock"
                type="number"
                value={customSizeStock}
                onChange={(e) => setCustomSizeStock(e.target.value)}
              />
              <Button
                type="button"
                size="sm"
                className="h-10 rounded-xl px-4"
                onClick={() => {
                  addCustomSizeVariant(customSizeLabel, customSizePrice, customSizeStock, undefined, customSizeUnit);
                  setCustomSizeLabel("");
                  setCustomSizePrice("");
                }}
              >
                + Add size
              </Button>
            </div>

            {variants.length > 0 && (
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-line bg-page/70 p-3.5">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-40">
                    <Input
                      label="Quick fill Selling Price ₹"
                      type="number"
                      placeholder="Apply ₹ to blank"
                      value={basePrice}
                      onChange={(e) => setBasePrice(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-10 rounded-xl border border-line bg-surface"
                    onClick={() => applyQuickFillPrice(basePrice, true)}
                  >
                    Fill blanks
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-10 rounded-xl border border-line bg-surface"
                    onClick={() => applyQuickFillPrice(basePrice, false)}
                  >
                    Set all ₹
                  </Button>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-32">
                    <Input label="Discount %" type="number" min={0} max={95} placeholder="e.g. 15" value={bulkDiscount} onChange={(e) => setBulkDiscount(e.target.value)} />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="h-10 rounded-xl"
                    onClick={() => {
                      const pct = Number(bulkDiscount);
                      if (!Number.isFinite(pct) || pct <= 0 || pct > 95) {
                        toast.push("Enter a discount between 1% and 95%.", "error");
                        return;
                      }
                      applyBulkDiscount(pct);
                    }}
                  >
                    Apply disc %
                  </Button>
                  <Button type="button" size="sm" variant="secondary" className="h-10 rounded-xl border border-line bg-surface" onClick={() => applyBulkDiscount(0)}>
                    Clear
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-10 rounded-xl border border-line bg-surface"
                    onClick={() => {
                      setVariants((prev) =>
                        prev.map((vr) => {
                          const est = estimateSingleItemParcelDefaults(vr.options?.Size || vr.title);
                          return {
                            ...vr,
                            weight_g: String(vr.weight_g || "").trim() ? vr.weight_g : String(est.weight_g),
                            length_cm: String(vr.length_cm || "").trim() ? vr.length_cm : String(est.length_cm),
                            breadth_cm: String(vr.breadth_cm || "").trim() ? vr.breadth_cm : String(est.breadth_cm),
                            height_cm: String(vr.height_cm || "").trim() ? vr.height_cm : String(est.height_cm)
                          };
                        })
                      );
                      toast.push("Filled blank parcel weights & box dimensions (hidden from shoppers).", "success");
                    }}
                  >
                    Auto-fill Weight &amp; Box
                  </Button>
                </div>
              </div>
            )}

            {variants.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line py-6 text-center text-body-sm text-muted">
                No sizes added yet. Click any size chip above or add a custom size.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line bg-surface p-2">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1.5">
                  <p className="text-[0.6875rem] text-muted">
                    Parcel <strong>Wt ({weightUnit})</strong> &amp; <strong>Box L × B × H ({boxUnit})</strong> automatically feed Shiprocket / 3PL shipping calculations (combined weights + stacked heights + largest box L×B).
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[0.6875rem]">
                    <div className="inline-flex items-center gap-1 rounded-lg bg-page p-0.5 ring-1 ring-line">
                      <span className="px-1.5 font-medium text-muted">Wt:</span>
                      {WEIGHT_UNIT_OPTIONS.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setWeightUnit(u.id)}
                          className={classNames(
                            "rounded-md px-2 py-0.5 font-semibold transition-colors",
                            weightUnit === u.id ? "bg-ink text-surface" : "text-muted hover:text-ink"
                          )}
                        >
                          {u.label}
                        </button>
                      ))}
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-lg bg-page p-0.5 ring-1 ring-line">
                      <span className="px-1.5 font-medium text-muted">Box:</span>
                      {DIMENSION_UNIT_OPTIONS.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setBoxUnit(u.id)}
                          className={classNames(
                            "rounded-md px-2 py-0.5 font-semibold transition-colors",
                            boxUnit === u.id ? "bg-ink text-surface" : "text-muted hover:text-ink"
                          )}
                        >
                          {u.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <table className="w-full min-w-[78rem] border-collapse text-body-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-caption uppercase text-muted">
                      {[
                        "Size / Name",
                        "SKU",
                        `Selling ₹ (${PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"})`,
                        "MRP ₹ (opt)",
                        "Disc %",
                        `Wt (${weightUnit})`,
                        `L (${boxUnit})`,
                        `B (${boxUnit})`,
                        `H (${boxUnit})`,
                        "Cost ₹",
                        "Stock",
                        "Low at",
                        "Track",
                        "Backorder",
                        "Sell",
                        ""
                      ].map((h) => (
                        <th key={h} className="px-1.5 py-2 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {variants.map((v, i) => {
                      const discPct = computeDiscountPercent(num(String(v.price_inr)), num(String(v.compare_at_inr)));
                      return (
                        <tr key={v.id ?? i} className="border-b border-line/40 transition-colors last:border-0 hover:bg-subtle/35">
                          <td className="px-1 py-1.5"><input className="h-9 w-40 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none" value={v.title} onChange={(e) => patchVariant(i, { title: e.target.value })} /></td>
                          <td className="px-1 py-1.5"><input className="h-9 w-36 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none" value={v.sku} onChange={(e) => patchVariant(i, { sku: e.target.value })} /></td>
                          <td className="px-1 py-1.5"><input type="number" step="0.01" placeholder="On req." className="h-9 w-24 rounded-lg border border-line-strong bg-surface px-2 font-semibold focus:border-primary focus:outline-none" value={v.price_inr} onChange={(e) => patchVariant(i, { price_inr: e.target.value })} /></td>
                          <td className="px-1 py-1.5"><input type="number" step="0.01" placeholder="MRP" className="h-9 w-24 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none" value={v.compare_at_inr} onChange={(e) => patchVariant(i, { compare_at_inr: e.target.value })} /></td>
                          <td className="px-1 py-1.5">
                            <input
                              type="number"
                              min={0}
                              max={95}
                              aria-label={`Discount percent for ${v.title || v.sku}`}
                              placeholder="0"
                              className="h-9 w-16 rounded-lg border border-line-strong bg-page px-1 text-center focus:border-primary focus:bg-surface focus:outline-none"
                              value={discPct > 0 ? String(discPct) : ""}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                const pct = raw === "" ? 0 : Number(raw);
                                if (!Number.isFinite(pct) || pct < 0) return;
                                patchVariant(i, discountVariantRow(v, Math.min(95, pct)));
                              }}
                            />
                          </td>
                          <td className="px-1 py-1.5">
                            <UnitNumberInput
                              mode="weight"
                              unit={weightUnit}
                              canonicalValue={String(v.weight_g)}
                              onCommitCanonical={(val) => patchVariant(i, { weight_g: val })}
                              placeholder={weightUnit}
                              ariaLabel={`Weight in ${weightUnit} for ${v.title || v.sku}`}
                              className="h-9 w-20 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none"
                            />
                          </td>
                          <td className="px-1 py-1.5">
                            <UnitNumberInput
                              mode="dimension"
                              unit={boxUnit}
                              canonicalValue={String(v.length_cm)}
                              onCommitCanonical={(val) => patchVariant(i, { length_cm: val })}
                              placeholder="L"
                              ariaLabel={`Box length in ${boxUnit} for ${v.title || v.sku}`}
                              className="h-9 w-16 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none"
                            />
                          </td>
                          <td className="px-1 py-1.5">
                            <UnitNumberInput
                              mode="dimension"
                              unit={boxUnit}
                              canonicalValue={String(v.breadth_cm)}
                              onCommitCanonical={(val) => patchVariant(i, { breadth_cm: val })}
                              placeholder="B"
                              ariaLabel={`Box breadth in ${boxUnit} for ${v.title || v.sku}`}
                              className="h-9 w-16 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none"
                            />
                          </td>
                          <td className="px-1 py-1.5">
                            <UnitNumberInput
                              mode="dimension"
                              unit={boxUnit}
                              canonicalValue={String(v.height_cm)}
                              onCommitCanonical={(val) => patchVariant(i, { height_cm: val })}
                              placeholder="H"
                              ariaLabel={`Box height in ${boxUnit} for ${v.title || v.sku}`}
                              className="h-9 w-16 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none"
                            />
                          </td>
                          <td className="px-1 py-1.5"><input type="number" step="0.01" className="h-9 w-20 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none" value={v.cost_inr} onChange={(e) => patchVariant(i, { cost_inr: e.target.value })} /></td>
                          <td className="px-1 py-1.5"><input type="number" className="h-9 w-20 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none" value={v.stock} onChange={(e) => patchVariant(i, { stock: e.target.value })} /></td>
                          <td className="px-1 py-1.5"><input type="number" className="h-9 w-16 rounded-lg border border-line-strong bg-page px-2 focus:border-primary focus:bg-surface focus:outline-none" value={v.low_stock_threshold} onChange={(e) => patchVariant(i, { low_stock_threshold: e.target.value })} /></td>
                          <td className="px-1 py-1.5 text-center"><input type="checkbox" checked={v.track_inventory} onChange={(e) => patchVariant(i, { track_inventory: e.target.checked })} /></td>
                          <td className="px-1 py-1.5 text-center"><input type="checkbox" checked={v.allow_backorder} onChange={(e) => patchVariant(i, { allow_backorder: e.target.checked })} /></td>
                          <td className="px-1 py-1.5 text-center"><input type="checkbox" checked={v.available} onChange={(e) => patchVariant(i, { available: e.target.checked })} /></td>
                          <td className="px-1 py-1.5"><button type="button" className="text-caption text-muted hover:text-danger" onClick={() => setVariants(variants.filter((_, j) => j !== i))}>Remove</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <details className="mt-4 rounded-xl border border-line bg-page/60 p-3.5">
              <summary className="cursor-pointer select-none text-caption font-semibold text-ink">
                Advanced Options &amp; Multi-Attribute Builder ({options.length})
              </summary>
              <p className="mt-1 text-[0.6875rem] text-muted">
                Use only when adding extra Colours or Custom option axes and building combinations.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" className="border border-line bg-surface" onClick={() => addOption("size")}>+ Size axis</Button>
                <Button size="sm" variant="secondary" className="border border-line bg-surface" onClick={() => addOption("color")}>+ Colour axis</Button>
                <Button size="sm" variant="secondary" className="border border-line bg-surface" onClick={() => addOption("custom")}>+ Custom axis</Button>
                <Button size="sm" className="rounded-full" onClick={buildCombinations}>Build combinations</Button>
              </div>
              {options.length > 0 && (
                <div className="mt-3 flex flex-col gap-3">
                  {options.map((o, i) => (
                    <div key={i} className="rounded-xl border border-line bg-surface p-3.5">
                      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
                        <Input label="Option name" value={o.name} onChange={(e) => patchOption(i, { name: e.target.value })} />
                        <Pick label="Type" value={o.kind} onChange={(v) => patchOption(i, { kind: v as Option["kind"] })} options={[["size", "Size"], ["color", "Colour"], ["custom", "Custom"]]} />
                        <div className="flex items-end"><Button size="sm" variant="quiet" onClick={() => setOptions(options.filter((_, j) => j !== i))}>Remove</Button></div>
                      </div>
                      <div className="mt-3 flex flex-col gap-2">
                        {o.values.map((v, k) => (
                          <div key={k} className="grid items-end gap-2 sm:grid-cols-[1fr_8rem_6rem_6rem_9rem_auto]">
                            <Input label={k === 0 ? "Value" : ""} aria-label="Value" value={v.value} onChange={(e) => patchValue(i, k, { value: e.target.value })} />
                            {o.kind === "color" ? <Input label={k === 0 ? "Swatch" : ""} aria-label="Swatch colour" type="color" value={v.swatch_hex || "#000000"} onChange={(e) => patchValue(i, k, { swatch_hex: e.target.value })} /> : <span />}
                            {o.kind === "size" ? <Input label={k === 0 ? "Width cm" : ""} aria-label="Width in cm" type="number" value={String(v.width_cm)} onChange={(e) => patchValue(i, k, { width_cm: e.target.value })} /> : <span />}
                            {o.kind === "size" ? <Input label={k === 0 ? "Height cm" : ""} aria-label="Height in cm" type="number" value={String(v.height_cm)} onChange={(e) => patchValue(i, k, { height_cm: e.target.value })} /> : <span />}
                            <Input label={k === 0 ? "Price ₹ (opt)" : ""} aria-label="Price when this value is chosen" type="number" value={o.priceBy[v.value] ?? ""} onChange={(e) => patchOption(i, { priceBy: { ...o.priceBy, [v.value]: e.target.value } })} placeholder="optional" />
                            <Button size="sm" variant="quiet" onClick={() => patchOption(i, { values: o.values.filter((_, m) => m !== k) })}>×</Button>
                          </div>
                        ))}
                        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const inp = e.currentTarget.elements.namedItem("v") as HTMLInputElement; addValue(i, inp.value); inp.value = ""; }}>
                          <input name="v" className="h-10 flex-1 rounded-xl border border-line-strong bg-page px-3 text-body-sm focus:border-primary focus:bg-surface focus:outline-none" placeholder="Add values separated by commas" />
                          <Button type="submit" size="sm" variant="secondary" className="rounded-xl border border-line bg-surface">Add</Button>
                        </form>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </details>
          </Section>
          </div>
          )}

          {activeQuickSection === "compare" && (
          <div id="sec-compare">
          <Section
            title="8. Compare & Similar Products"
            aside={<span className="text-caption text-muted">Pick with photos in Product Sidebar</span>}
          >
            <CompareSimilarEditor
              productId={id}
              currentProduct={{
                slug: form.slug || slug || "product",
                name: form.name,
                categoryId: form.category_id,
                subcategoryIds: form.subcategory_ids,
                boardType: form.board_type,
                surfaceKind: form.surface_kind,
                magnetic: form.magnetic,
                doubleSided: form.double_sided,
                enquiryOnly: form.enquiry_only,
                coverImage: firstCoverImage,
                surface: form.surface,
                frame: form.frame,
                corners: form.corners,
                seriesId: form.series_id,
                specs: specs.filter((s) => s.label.trim() && s.value.trim()),
                sizeLabels: variants
                  .filter((v) => !v.pack_qty || Number(v.pack_qty) === 1)
                  .map((v) => v.options?.Size || v.title)
                  .filter(Boolean),
                minPriceInr: minCandidatePrice
              }}
              products={products}
              seriesList={seriesList}
              compare={compare}
              setCompare={setCompare}
              alsoBought={alsoBought}
              setAlsoBought={setAlsoBought}
              boughtTogether={boughtTogether}
              setBoughtTogether={setBoughtTogether}
              compareMeta={compareMeta}
              setCompareMeta={setCompareMeta}
              onOpenComparePicker={() => setPickerDrawer("compare")}
              onOpenAlsoBoughtPicker={() => setPickerDrawer("also_bought")}
              onOpenBoughtTogetherPicker={() => setPickerDrawer("bought_together")}
            />
          </Section>
          </div>
          )}

          {activeQuickSection === "seo" && (
          <div id="sec-seo" className="space-y-4">
          <Section title="9. SEO & Google Merchant">
            <ProductSeoMerchantPanel
              name={form.name}
              slug={form.slug || slugify(form.name || "product")}
              categoryId={form.category_id}
              categoryName={topCategories.find((c) => c.id === form.category_id)?.name ?? ""}
              seriesName={selectedSeries?.name ?? null}
              surface={form.surface}
              frame={form.frame}
              corners={form.corners}
              magnetic={form.magnetic}
              doubleSided={form.double_sided}
              blurb={form.blurb}
              description={form.description}
              tagsText={form.tags}
              seoTitle={form.seo_title}
              seoDescription={form.seo_description}
              googleProductCategory={form.google_product_category}
              gtin={form.gtin}
              mediaIds={media.map((m) => m.public_id.trim()).filter(Boolean)}
              hasAltText={media.some((m) => Boolean(m.alt?.trim()))}
              hsnCode={form.hsn_code}
              specsCount={specs.filter((s) => s.label.trim() && s.value.trim()).length}
              variants={variants.map((v, idx) => ({
                id: v.id ?? `${v.sku}-${idx}`,
                sku: v.sku,
                title: v.title,
                priceInr: num(String(v.price_inr)),
                compareAtInr: num(String(v.compare_at_inr)),
                available: v.available,
                priceMode: form.price_mode === "on_request" ? "on_request" : "fixed",
                weightKg: num(String(v.weight_g)) ? Number(v.weight_g) / 1000 : null
              }))}
              onChangeSeoTitle={(v) => set("seo_title", v)}
              onChangeSeoDescription={(v) => set("seo_description", v)}
              onChangeKeywordsText={(v) => set("tags", v)}
              onChangeGoogleCategory={(v) => set("google_product_category", v)}
              onChangeGtin={(v) => set("gtin", v)}
              onChangeBlurb={(v) => set("blurb", v)}
            />
          </Section>

          <Section title="10. Visibility & Store Controls">
            <div className="flex flex-wrap gap-6">
              <Check label="Published" checked={form.published} onChange={(v) => set("published", v)} />
              <Check label="Featured" checked={form.featured} onChange={(v) => set("featured", v)} />
              <Check label="Show customer reviews on storefront" checked={showReviews} onChange={setShowReviews} />
            </div>
          </Section>
          </div>
          )}

          {/* Step-by-Step Section Footer inside Quick Form */}
          <PaperCutDivider variant="receipt" />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--pm-board-mat-border)] bg-surface px-4 py-3 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
            {prevQuickSection ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setActiveQuickSection(prevQuickSection.id)}
                className="rounded-full border border-line bg-page text-ink hover:bg-subtle"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
                {prevQuickSection.title}
              </Button>
            ) : (
              <span className="text-caption text-muted">Step 1 of {quickSections.length}</span>
            )}

            <div className="flex items-center gap-2">
              {nextQuickSection && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setActiveQuickSection(nextQuickSection.id)}
                  className="rounded-full border border-line bg-[var(--pm-paper-soft)] text-ink hover:bg-[var(--pm-paper-tint)]"
                >
                  Next: {nextQuickSection.title}
                  <ChevronRight className="size-3.5" aria-hidden />
                </Button>
              )}
              <Button size="sm" onClick={() => void save()} loading={saving} disabled={saving} className="rounded-full px-5">
                Save product
              </Button>
            </div>
          </div>
          </div>
        </div>
      )}

      <div className="sticky bottom-2 flex items-center justify-end gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-card backdrop-blur">
        <Button variant="secondary" className="rounded-full border border-line bg-page text-ink hover:bg-subtle" onClick={() => router.push("/admin/products")}>
          Back
        </Button>
        <Button className="rounded-full px-6" onClick={() => void save()} loading={saving} disabled={saving}>
          Save product
        </Button>
      </div>

      <CategoryPickerDrawer
        open={pickerDrawer === "category"}
        onClose={() => setPickerDrawer(null)}
        categories={categories}
        selectedCategoryId={form.category_id}
        selectedSubcategoryIds={form.subcategory_ids}
        onSelect={(nextCatId, nextSubIds) => {
          const cat = topCategories.find((c) => c.id === nextCatId);
          setForm((prev) => ({
            ...prev,
            category_id: nextCatId,
            subcategory_ids: nextSubIds,
            ...(!id && cat?.default_gst_rate ? { gst_rate: String(cat.default_gst_rate) } : {})
          }));
        }}
      />

      <CollectionPickerDrawer
        open={pickerDrawer === "collection"}
        onClose={() => setPickerDrawer(null)}
        seriesList={seriesList}
        selectedSeriesId={form.series_id}
        onSelectSeries={(nextSeriesId) => set("series_id", nextSeriesId)}
        onApplyDefaults={applySeriesDefaults}
      />

      <ProductPickerDrawer
        open={
          pickerDrawer === "compare" ||
          pickerDrawer === "also_bought" ||
          pickerDrawer === "bought_together"
        }
        onClose={() => setPickerDrawer(null)}
        title={
          pickerDrawer === "compare"
            ? "Pick Compare Similar Products"
            : pickerDrawer === "bought_together"
              ? "Pick Frequently Bought Together Products"
              : "Pick You May Also Like Products"
        }
        subtitle={
          pickerDrawer === "compare"
            ? "Choose up to 3 products with photos to compare side-by-side on the website."
            : pickerDrawer === "bought_together"
              ? "Choose companion products shown in the interactive Frequently Bought Together checklist bundle."
              : "Choose companion products shown in the recommendations shelf."
        }
        products={products}
        categories={categories}
        seriesList={seriesList}
        currentProductId={id}
        currentCategoryId={form.category_id}
        selectedIds={
          pickerDrawer === "compare"
            ? compare
            : pickerDrawer === "bought_together"
              ? boughtTogether
              : alsoBought
        }
        onChangeSelected={
          pickerDrawer === "compare"
            ? setCompare
            : pickerDrawer === "bought_together"
              ? setBoughtTogether
              : setAlsoBought
        }
        maxCount={pickerDrawer === "compare" ? 3 : 12}
      />

      <ProductPickerDrawer
        open={pickerDrawer === "frame" && Boolean(framePickerState)}
        onClose={() => setPickerDrawer(null)}
        title={framePickerState ? `Pick Product for ${framePickerState.tierLabel}` : "Pick Frame Product"}
        subtitle="Choose which product customers see when they click this frame option."
        products={products}
        categories={categories}
        seriesList={seriesList}
        currentProductId={id}
        currentCategoryId={form.category_id}
        selectedIds={
          framePickerState?.currentLinkedSlug
            ? products
                .filter((p) => p.slug.toLowerCase() === framePickerState.currentLinkedSlug)
                .map((p) => p.id)
            : []
        }
        onChangeSelected={(nextIds) => {
          if (!framePickerState) return;
          const resolved = resolveFourFrameSlots({
            id,
            slug: form.slug,
            categoryId: form.category_id,
            seriesId: form.series_id,
            boardType: form.board_type,
            surfaceKind: form.surface_kind,
            doubleSided: form.double_sided,
            frame: form.frame,
            tagsText: form.tags,
            products
          });
          const nextMap = new Map<FrameTierId, string>();
          for (const slot of resolved.slots) {
            if (!slot.isCurrent && slot.linkedSlug) {
              nextMap.set(slot.tierId, slot.linkedSlug);
            }
          }
          const pickedProduct = nextIds[0] ? products.find((p) => p.id === nextIds[0]) : null;
          if (pickedProduct) {
            const cleanPickedSlug = pickedProduct.slug.toLowerCase();
            for (const [k, v] of nextMap.entries()) {
              if (v === cleanPickedSlug && k !== framePickerState.tierId) {
                nextMap.delete(k);
              }
            }
            nextMap.set(framePickerState.tierId, cleanPickedSlug);
          } else {
            nextMap.delete(framePickerState.tierId);
          }
          set("tags", buildUpdatedFrameTags({ tagsText: form.tags, nextMap }));
        }}
        maxCount={1}
      />
    </div>
  );
}
