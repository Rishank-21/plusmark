"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, Globe, ShoppingBag, Sparkles, TriangleAlert } from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/Metrics";
import { ProductSeoMerchantPanel, type SeoPanelVariantInput } from "@/components/admin/ProductSeoMerchantPanel";
import { ErrorLine, Input, Loading, Pill } from "@/components/admin/kit";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { SITE_URL } from "@/lib/config";
import { getProduct } from "@/lib/catalog";
import { db, downloadText, revalidateStorefront, rpc, type Json } from "@/lib/backend/admin";
import { classNames } from "@/lib/format";
import { localProductImages } from "@/lib/local-assets";
import { imageUrl } from "@/lib/media";
import { buildBuyerFirstSeoTitle, productPath } from "@/lib/product-urls";
import {
  PRODUCT_SEO_KEY,
  SITE_SEO_CONFIG_KEY,
  auditProductSeo,
  buildMerchantRowForVariant,
  buildRuleBasedSeoSuggestion,
  isFrameMetaTag,
  merchantRowsToTsv,
  normalizeProductSeoMap,
  normalizeSiteSeoConfig,
  type MerchantFeedRow,
  type ProductSeoMap
} from "@/lib/seo-meta";
import { buildProductKeywordPack } from "@/lib/seo-keywords";
import type { Product } from "@/types";
import { useToast } from "@/state/toast";

interface AdminSeoProductRow {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  series_id: string | null;
  surface: string | null;
  frame: string | null;
  corners: string | null;
  magnetic: boolean;
  double_sided: boolean;
  blurb: string | null;
  description: string | null;
  specs: unknown;
  tags: string[] | null;
  hsn_code: string | null;
  price_mode: string;
  enquiry_only: boolean;
  published: boolean;
  product_media?: { public_id: string; alt?: string | null; source?: string | null; sort_order: number }[];
  product_variants?: {
    id: string;
    sku: string;
    title: string;
    price_mode: string;
    price_inr: number | null;
    compare_at_inr: number | null;
    available: boolean;
    pack_qty?: number | null;
    weight_g?: number | null;
    sort_order: number;
  }[];
}

export default function AdminSeoPage() {
  const toast = useToast();
  const q = useAdminQuery(async () => {
    const client = db();
    const [prodsRes, catsRes, serRes, contentRes] = await Promise.all([
      client
        .from("products")
        .select(
          "id,slug,name,category_id,series_id,surface,frame,corners,magnetic,double_sided,blurb,description,specs,tags,hsn_code,price_mode,enquiry_only,published,product_media(public_id,alt,source,sort_order),product_variants(id,sku,title,price_mode,price_inr,compare_at_inr,available,pack_qty,weight_g,sort_order)"
        )
        .is("deleted_at", null)
        .order("name")
        .limit(1000),
      client.from("categories").select("id,name").order("sort_order"),
      client.from("series").select("id,name").order("rank"),
      client.from("site_content").select("key,value").in("key", [PRODUCT_SEO_KEY, SITE_SEO_CONFIG_KEY])
    ]);
    if (prodsRes.error) throw new Error(prodsRes.error.message);

    const contentMap = new Map<string, unknown>();
    for (const r of contentRes.data ?? []) {
      contentMap.set(r.key, r.value);
    }

    return {
      products: (prodsRes.data ?? []) as AdminSeoProductRow[],
      categories: (catsRes.data ?? []) as { id: string; name: string }[],
      series: (serRes.data ?? []) as { id: string; name: string }[],
      seoMap: normalizeProductSeoMap(contentMap.get(PRODUCT_SEO_KEY)),
      siteSeo: normalizeSiteSeoConfig(contentMap.get(SITE_SEO_CONFIG_KEY))
    };
  });

  const [search, setSearch] = useState("");
  const [scoreFilter, setScoreFilter] = useState<"all" | "needs_work" | "good" | "strong">("all");
  const [onlyLive, setOnlyLive] = useState(true);
  const [gscCode, setGscCode] = useState("");
  const [siteKeywords, setSiteKeywords] = useState("");
  const [savingSiteSeo, setSavingSiteSeo] = useState(false);

  const [editing, setEditing] = useState<AdminSeoProductRow | null>(null);
  const [editSeoTitle, setEditSeoTitle] = useState("");
  const [editSeoDesc, setEditSeoDesc] = useState("");
  const [editTagsText, setEditTagsText] = useState("");
  const [editGoogleCat, setEditGoogleCat] = useState("");
  const [editGtin, setEditGtin] = useState("");
  const [editBlurb, setEditBlurb] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [bulkApplyingSeo, setBulkApplyingSeo] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!q.data) return;
    setGscCode(q.data.siteSeo.googleSiteVerification ?? "");
    setSiteKeywords((q.data.siteSeo.defaultKeywords ?? []).join(", "));
  }, [q.data]);

  const catMap = useMemo(() => new Map((q.data?.categories ?? []).map((c) => [c.id, c.name])), [q.data?.categories]);
  const serMap = useMemo(() => new Map((q.data?.series ?? []).map((s) => [s.id, s.name])), [q.data?.series]);

  const auditedList = useMemo(() => {
    if (!q.data) return [];
    const seoMap: ProductSeoMap = q.data.seoMap;
    return q.data.products.map((p) => {
      const override = seoMap[p.slug.toLowerCase()];
      const builtin = getProduct(p.slug);
      const singleVars = (p.product_variants ?? []).filter((v) => (v.pack_qty ?? 1) === 1);
      const pricedVars = singleVars.filter((v) => v.price_inr !== null && v.price_mode !== "on_request");
      const seoTitle = buildBuyerFirstSeoTitle({
        slug: p.slug,
        name: p.name,
        seriesName: serMap.get(p.series_id ?? ""),
        sizes: singleVars.map((v) => v.title),
        existingSeoTitle: override?.seoTitle ?? builtin?.seoTitle ?? ""
      });
      const seoDescription = override?.seoDescription ?? builtin?.seoDescription ?? "";
      const tags = (p.tags ?? []).filter(Boolean);
      const autoPack = buildProductKeywordPack(
        {
          id: p.id,
          slug: p.slug,
          name: p.name,
          categoryId: p.category_id,
          subcategoryIds: [],
          seriesId: p.series_id,
          surface: p.surface ?? "",
          frame: p.frame ?? "",
          corners: p.corners ?? "",
          magnetic: p.magnetic,
          doubleSided: p.double_sided,
          boardType: p.category_id === "chalk-boards" ? "chalkboard" : p.category_id === "notice-boards" ? "notice" : "whiteboard",
          surfaceKind: "melamine",
          blurb: p.blurb ?? "",
          description: p.description ?? "",
          specs: [],
          tags,
          keywords: override?.keywords ?? tags,
          hsnCode: p.hsn_code ?? "96100000",
          gstRatePercent: 12,
          priceMode: p.price_mode === "on_request" ? "on_request" : "fixed",
          enquiryOnly: p.enquiry_only,
          published: p.published,
          media: [],
          variants: singleVars.map((v) => ({
            id: v.id,
            sku: v.sku,
            size: { id: v.id, label: v.title, widthCm: 0, heightCm: 0, custom: false },
            packQty: 1,
            priceMode: v.price_mode === "on_request" ? "on_request" : "fixed",
            priceInr: v.price_inr,
            compareAtInr: v.compare_at_inr,
            available: v.available
          })),
          createdAt: ""
        } as unknown as Product,
        catMap.get(p.category_id),
        p.series_id ? serMap.get(p.series_id) : null
      );
      const keywords = Array.from(new Set([...(override?.keywords ?? []), ...tags, ...autoPack.keywords]));
      const gallery = (p.product_media ?? [])
        .filter((m) => m.public_id && m.source !== "a_plus")
        .sort((a, b) => a.sort_order - b.sort_order);
      const specsCount = Array.isArray(p.specs) ? p.specs.length : 0;

      const audit = auditProductSeo({
        name: p.name,
        slug: p.slug,
        seoTitle,
        seoDescription,
        blurb: p.blurb,
        description: p.description,
        keywords,
        tags,
        mediaCount: gallery.length || (localProductImages(p.slug)?.length ?? 0),
        hasAltText: gallery.some((m) => Boolean(m.alt?.trim())) || Boolean(localProductImages(p.slug)?.length),
        hasPrice: !p.enquiry_only && pricedVars.length > 0,
        hsnCode: p.hsn_code,
        specsCount
      });

      return {
        product: p,
        override,
        seoTitle,
        seoDescription,
        googleProductCategory: override?.googleProductCategory ?? builtin?.googleProductCategory ?? "",
        gtin: override?.gtin ?? builtin?.gtin ?? "",
        audit,
        galleryIds: gallery.length > 0 ? gallery.map((m) => m.public_id) : localProductImages(p.slug) ?? [],
        singleVars,
        pricedVars
      };
    });
  }, [q.data, catMap, serMap]);

  const allMerchantRows = useMemo(() => {
    const out: MerchantFeedRow[] = [];
    for (const item of auditedList) {
      const p = item.product;
      if (!p.published || p.enquiry_only || item.galleryIds.length === 0) continue;
      for (const v of item.pricedVars) {
        const built = buildMerchantRowForVariant({
          slug: p.slug,
          name: p.name,
          description: item.seoDescription || p.description || p.blurb || p.name,
          categoryName: catMap.get(p.category_id) ?? p.category_id,
          categoryId: p.category_id,
          seriesName: p.series_id ? serMap.get(p.series_id) ?? null : null,
          frame: p.frame,
          surface: p.surface,
          googleProductCategory: item.googleProductCategory,
          gtin: item.gtin,
          mediaIds: item.galleryIds,
          variant: {
            id: v.id,
            sku: v.sku,
            priceInr: v.price_inr === null ? null : Number(v.price_inr),
            compareAtInr: v.compare_at_inr === null ? null : Number(v.compare_at_inr),
            available: v.available,
            priceMode: v.price_mode === "on_request" ? "on_request" : "fixed",
            weightKg: v.weight_g ? Number(v.weight_g) / 1000 : null,
            sizeLabel: v.title
          },
          baseUrl: SITE_URL
        });
        if (built) out.push(built);
      }
    }
    return out;
  }, [auditedList, catMap, serMap]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return auditedList.filter((item) => {
      if (onlyLive && !item.product.published) return false;
      if (scoreFilter === "needs_work" && item.audit.score >= 60) return false;
      if (scoreFilter === "good" && (item.audit.score < 60 || item.audit.score >= 85)) return false;
      if (scoreFilter === "strong" && item.audit.score < 85) return false;
      if (
        needle &&
        !item.product.name.toLowerCase().includes(needle) &&
        !item.product.slug.toLowerCase().includes(needle) &&
        !item.audit.resolvedKeywords.some((k) => k.toLowerCase().includes(needle))
      ) {
        return false;
      }
      return true;
    });
  }, [auditedList, onlyLive, scoreFilter, search]);

  const avgScore = auditedList.length
    ? Math.round(auditedList.reduce((sum, x) => sum + x.audit.score, 0) / auditedList.length)
    : 0;
  const strongCount = auditedList.filter((x) => x.audit.score >= 85).length;
  const needsWorkCount = auditedList.filter((x) => x.audit.score < 60).length;

  const cleanOrigin = SITE_URL.replace(/\/$/, "");
  const isWorkersDev = cleanOrigin.includes(".workers.dev");

  const copyQuick = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      toast.push(`${label} copied.`, "success");
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toast.push("Clipboard copy denied.", "error");
    }
  };

  const openEditor = (entry: (typeof auditedList)[number]) => {
    setEditing(entry.product);
    setEditSeoTitle(entry.seoTitle);
    setEditSeoDesc(entry.seoDescription);
    const mergedTags = Array.from(new Set([...(entry.override?.keywords ?? []), ...(entry.product.tags ?? [])])).join(", ");
    setEditTagsText(mergedTags);
    setEditGoogleCat(entry.googleProductCategory);
    setEditGtin(entry.gtin);
    setEditBlurb(entry.product.blurb ?? "");
  };

  const saveProductSeo = async () => {
    if (!editing || savingEdit) return;
    setSavingEdit(true);
    try {
      const client = db();
      const rawTags = editTagsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanKeywords = rawTags.filter((s) => !isFrameMetaTag(s));

      const { data: seoRow } = await client.from("site_content").select("value").eq("key", PRODUCT_SEO_KEY).maybeSingle();
      const seoMap = normalizeProductSeoMap(seoRow?.value);
      const slugKey = editing.slug.toLowerCase();

      if (editSeoTitle.trim() || editSeoDesc.trim() || cleanKeywords.length > 0 || editGoogleCat.trim() || editGtin.trim()) {
        seoMap[slugKey] = {
          ...(editSeoTitle.trim() ? { seoTitle: editSeoTitle.trim() } : {}),
          ...(editSeoDesc.trim() ? { seoDescription: editSeoDesc.trim() } : {}),
          ...(cleanKeywords.length > 0 ? { keywords: cleanKeywords } : {}),
          ...(editGoogleCat.trim() ? { googleProductCategory: editGoogleCat.trim() } : {}),
          ...(editGtin.trim() ? { gtin: editGtin.trim() } : {}),
          updatedAt: new Date().toISOString()
        };
      } else {
        delete seoMap[slugKey];
      }

      const [contentRes, prodRes] = await Promise.all([
        client
          .from("site_content")
          .upsert({ key: PRODUCT_SEO_KEY, value: seoMap as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "key" }),
        rpc("admin_upsert_product", {
          p: {
            id: editing.id,
            tags: rawTags,
            ...(editBlurb.trim() !== (editing.blurb ?? "").trim() ? { blurb: editBlurb.trim() || null } : {})
          }
        })
      ]);
      if (contentRes.error) throw new Error(contentRes.error.message);
      void prodRes;

      void revalidateStorefront("all", editing.slug);
      toast.push(`SEO & Merchant settings saved for ${editing.name}.`, "success");
      setEditing(null);
      q.reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not save SEO changes.", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const saveSiteSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSiteSeo(true);
    try {
      const kws = siteKeywords
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const { error } = await db()
        .from("site_content")
        .upsert(
          {
            key: SITE_SEO_CONFIG_KEY,
            value: {
              ...(gscCode.trim() ? { googleSiteVerification: gscCode.trim() } : {}),
              ...(kws.length > 0 ? { defaultKeywords: kws } : {})
            } as unknown as Json,
            updated_at: new Date().toISOString()
          },
          { onConflict: "key" }
        );
      if (error) throw new Error(error.message);
      void revalidateStorefront("all");
      toast.push("Sitewide Search Console & default keywords saved.", "success");
      q.reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not save site SEO settings.", "error");
    } finally {
      setSavingSiteSeo(false);
    }
  };

  const bulkApplyAllProductSeo = async () => {
    if (!q.data || bulkApplyingSeo) return;
    setBulkApplyingSeo(true);
    try {
      const client = db();
      const { data: seoRow } = await client.from("site_content").select("value").eq("key", PRODUCT_SEO_KEY).maybeSingle();
      const nextMap = normalizeProductSeoMap(seoRow?.value);
      const nowIso = new Date().toISOString();

      for (const entry of auditedList) {
        const p = entry.product;
        const slugKey = p.slug.toLowerCase();
        const existing = nextMap[slugKey] ?? {};
        const priced = entry.pricedVars
          .map((v) => (v.price_inr === null ? null : Number(v.price_inr)))
          .filter((n): n is number => n !== null);
        const generated = buildRuleBasedSeoSuggestion({
          name: p.name,
          slug: p.slug,
          categoryId: p.category_id,
          categoryName: catMap.get(p.category_id) ?? p.category_id,
          seriesName: p.series_id ? serMap.get(p.series_id) ?? null : null,
          surface: p.surface,
          frame: p.frame,
          magnetic: p.magnetic,
          doubleSided: p.double_sided,
          sizes: entry.singleVars.map((v) => v.title).filter(Boolean),
          hsnCode: p.hsn_code,
          minPriceInr: priced.length ? Math.min(...priced) : null
        });

        const mergedKeywords = Array.from(
          new Set([...(existing.keywords ?? []), ...(p.tags ?? []).filter((t) => !isFrameMetaTag(t)), ...generated.keywords])
        );

        nextMap[slugKey] = {
          ...(existing.gtin ? { gtin: existing.gtin } : {}),
          seoTitle: existing.seoTitle || entry.seoTitle || generated.seoTitle,
          seoDescription: existing.seoDescription || entry.seoDescription || generated.seoDescription,
          googleProductCategory: existing.googleProductCategory || entry.googleProductCategory || generated.googleProductCategory,
          keywords: mergedKeywords,
          updatedAt: nowIso
        };
      }

      const { error } = await client
        .from("site_content")
        .upsert({ key: PRODUCT_SEO_KEY, value: nextMap as unknown as Json, updated_at: nowIso }, { onConflict: "key" });
      if (error) throw new Error(error.message);
      void revalidateStorefront("all");
      toast.push(`Synced 100+ keywords & SEO metadata across all ${auditedList.length} products.`, "success");
      q.reload();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not sync bulk SEO pack.", "error");
    } finally {
      setBulkApplyingSeo(false);
    }
  };

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;

  const editingEntry = editing ? auditedList.find((x) => x.product.id === editing.id) : null;
  const editingVariants: SeoPanelVariantInput[] = (editingEntry?.singleVars ?? []).map((v) => ({
    id: v.id,
    sku: v.sku,
    title: v.title,
    priceInr: v.price_inr === null ? null : Number(v.price_inr),
    compareAtInr: v.compare_at_inr === null ? null : Number(v.compare_at_inr),
    available: v.available,
    priceMode: v.price_mode,
    weightKg: v.weight_g ? Number(v.weight_g) / 1000 : null
  }));

  return (
    <>
      <AdminPageHeader
        title="SEO & Google Merchant Center"
        lede="Audit per-product search scores, optimize Google titles/keywords with AI Copilot, and copy ready Google Merchant feeds."
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "SEO & Google Merchant" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={bulkApplyingSeo}
              disabled={!q.data || bulkApplyingSeo}
              onClick={() => void bulkApplyAllProductSeo()}
              className="rounded-full"
            >
              <Sparkles className="size-3.5" aria-hidden />
              Sync 100+ Keywords Pack (All Products)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={allMerchantRows.length === 0}
              onClick={() => downloadText("plusmark-google-merchant.tsv", merchantRowsToTsv(allMerchantRows), "text/tab-separated-values")}
              className="rounded-full"
            >
              <Download className="size-3.5" aria-hidden />
              Download GMC Feed (.tsv)
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={allMerchantRows.length === 0}
              onClick={() => void copyQuick("all-tsv", merchantRowsToTsv(allMerchantRows), `All ${allMerchantRows.length} GMC rows`)}
              className="rounded-full"
            >
              {copiedId === "all-tsv" ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              Copy All GMC Rows ({allMerchantRows.length})
            </Button>
          </div>
        }
      />

      {!q.data ? (
        <Loading what="Auditing catalog SEO" />
      ) : (
        <div className="flex flex-col gap-5">
          {isWorkersDev && (
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-amber-50 p-4 text-body-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
                <div>
                  <p className="font-bold">Storefront URL is currently pointing to {cleanOrigin}</p>
                  <p className="mt-0.5 text-caption text-amber-900">
                    For maximum Google rankings &amp; Google Merchant verification, attach your custom domain (e.g.{" "}
                    <code>plusmarkretail.com</code>) and set <code>NEXT_PUBLIC_SITE_URL</code> so canonical links, sitemap, and XML feeds match your brand domain.
                  </p>
                </div>
              </div>
            </div>
          )}

          <StatStrip
            items={[
              { label: "Avg SEO Score", value: `${avgScore}/100` },
              { label: "Strong (85+)", value: String(strongCount) },
              { label: "Needs Work (<60)", value: String(needsWorkCount) },
              { label: "GMC Eligible SKUs", value: String(allMerchantRows.length) }
            ]}
          />

          {/* Feeds & Search Console Config */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-3 rounded-2xl bg-subtle/45 p-5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="size-4 text-primary" aria-hidden />
                <h2 className="text-body font-bold text-ink">Live Crawl &amp; Merchant Feed Endpoints</h2>
              </div>
              <div className="flex flex-col gap-2">
                {[
                  { label: "Google Merchant XML Feed", url: `${cleanOrigin}/merchant-feed.xml`, key: "feed-xml" },
                  { label: "Sitemap XML (Google Search Console)", url: `${cleanOrigin}/sitemap.xml`, key: "sitemap" },
                  { label: "Applications SEO Hubs (/for)", url: `${cleanOrigin}/for`, key: "hubs-for" },
                  { label: "Board Size Variant Hubs (/sizes)", url: `${cleanOrigin}/sizes`, key: "hubs-sizes" },
                  { label: "Board Colour Variant Hubs (/colors)", url: `${cleanOrigin}/colors`, key: "hubs-colors" },
                  { label: "Buying Guides & Blog (/guides)", url: `${cleanOrigin}/guides`, key: "hubs-guides" },
                  { label: "Manufacturer & City Combination Matrix (/manufacturers)", url: `${cleanOrigin}/manufacturers`, key: "hubs-manufacturers" },
                  { label: "Pan-India City Supply Hubs (/boards-in)", url: `${cleanOrigin}/boards-in`, key: "hubs-cities" },
                  { label: "Robots.txt", url: `${cleanOrigin}/robots.txt`, key: "robots" }
                ].map((ep) => (
                  <div key={ep.key} className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted">{ep.label}</p>
                      <p className="truncate font-mono text-caption text-ink">{ep.url}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copyQuick(ep.key, ep.url, ep.label)}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-subtle px-3 text-[0.75rem] font-semibold text-ink hover:bg-[var(--pm-paper-soft)]"
                      >
                        {copiedId === ep.key ? <Check className="size-3 text-success" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                        Copy
                      </button>
                      <a
                        href={ep.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex size-8 items-center justify-center rounded-full bg-subtle text-muted hover:text-ink"
                        aria-label={`Open ${ep.label}`}
                      >
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={(e) => void saveSiteSeo(e)} className="flex flex-col gap-3 rounded-2xl bg-subtle/45 p-5">
              <div className="flex items-center gap-2">
                <Globe className="size-4 text-primary" aria-hidden />
                <h2 className="text-body font-bold text-ink">Google Search Console &amp; Global Keywords</h2>
              </div>
              <Input
                label="Google Site Verification Code (meta tag content)"
                value={gscCode}
                onChange={(e) => setGscCode(e.target.value)}
                placeholder="Paste code from Search Console HTML tag verification"
              />
              <Input
                label="Storewide Focus Keywords"
                value={siteKeywords}
                onChange={(e) => setSiteKeywords(e.target.value)}
                placeholder="whiteboards india, magnetic chalk board, ahmedabad display boards"
              />
              <div>
                <Button type="submit" size="sm" loading={savingSiteSeo} disabled={savingSiteSeo} className="rounded-full px-5">
                  Save Site SEO Settings
                </Button>
              </div>
            </form>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["all", "All products"],
                    ["needs_work", `Needs improvement (${needsWorkCount})`],
                    ["good", "Good (60–84)"],
                    ["strong", `Strong (${strongCount})`]
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setScoreFilter(key)}
                    className={classNames(
                      "h-8 rounded-full px-3 text-caption font-semibold transition-colors",
                      scoreFilter === key ? "bg-ink text-page" : "bg-subtle/75 text-ink-soft hover:bg-subtle hover:text-ink"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-caption font-medium text-ink">
                <input
                  type="checkbox"
                  checked={onlyLive}
                  onChange={(e) => setOnlyLive(e.target.checked)}
                  className="size-4 rounded"
                />
                Show published products only
              </label>
            </div>
            <Input
              label="Search product or keyword"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by product name, URL slug, or keyword…"
            />
          </div>

          {/* Product SEO & GMC Audit Table */}
          <div className="overflow-x-auto rounded-2xl bg-subtle/40 p-2">
            <table className="w-full min-w-[54rem] border-collapse rounded-xl bg-surface text-left text-body-sm">
              <thead>
                <tr className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-3 py-3">SEO Score</th>
                  <th className="px-3 py-3">Google Title &amp; Meta Description</th>
                  <th className="px-3 py-3">Keywords</th>
                  <th className="px-3 py-3">Merchant Feed</th>
                  <th className="px-4 py-3 text-right">Optimize &amp; Copy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {filtered.map((entry) => {
                  const p = entry.product;
                  const firstImg = entry.galleryIds[0];
                  const thumb = firstImg ? imageUrl(firstImg, { fit: "scale", width: 96 }) : null;
                  const firstVar = entry.pricedVars[0];
                  const gmcSample = firstVar
                    ? buildMerchantRowForVariant({
                        slug: p.slug,
                        name: p.name,
                        description: entry.seoDescription || p.description || p.blurb || p.name,
                        categoryName: catMap.get(p.category_id) ?? p.category_id,
                        categoryId: p.category_id,
                        seriesName: p.series_id ? serMap.get(p.series_id) ?? null : null,
                        frame: p.frame,
                        surface: p.surface,
                        googleProductCategory: entry.googleProductCategory,
                        gtin: entry.gtin,
                        mediaIds: entry.galleryIds,
                        variant: {
                          id: firstVar.id,
                          sku: firstVar.sku,
                          priceInr: firstVar.price_inr === null ? null : Number(firstVar.price_inr),
                          compareAtInr: firstVar.compare_at_inr === null ? null : Number(firstVar.compare_at_inr),
                          available: firstVar.available,
                          priceMode: firstVar.price_mode === "on_request" ? "on_request" : "fixed",
                          weightKg: firstVar.weight_g ? Number(firstVar.weight_g) / 1000 : null,
                          sizeLabel: firstVar.title
                        },
                        baseUrl: SITE_URL
                      })
                    : null;

                  return (
                    <tr key={p.id} className="hover:bg-subtle/35">
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-start gap-2.5">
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
                            <p className="font-semibold text-ink">{p.name}</p>
                            <p className="font-mono text-[0.6875rem] text-muted">{productPath(p.slug)}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <Pill tone={entry.audit.score >= 85 ? "green" : entry.audit.score >= 60 ? "amber" : "red"}>
                          {entry.audit.score}/100 · {entry.audit.grade}
                        </Pill>
                      </td>

                      <td className="max-w-[20rem] px-3 py-3 align-top text-caption">
                        <p className="line-clamp-1 font-medium text-[#1a0dab]">{entry.audit.resolvedTitle}</p>
                        <p className="mt-0.5 line-clamp-2 text-muted">
                          {entry.audit.resolvedDescription || <span className="text-danger">Missing meta description</span>}
                        </p>
                      </td>

                      <td className="px-3 py-3 align-top text-caption">
                        <span className="tabular font-semibold text-ink">{entry.audit.resolvedKeywords.length}</span>{" "}
                        <span className="text-muted">tags</span>
                      </td>

                      <td className="px-3 py-3 align-top text-caption">
                        {entry.pricedVars.length > 0 && entry.galleryIds.length > 0 && p.published && !p.enquiry_only ? (
                          <Pill tone="green">{entry.pricedVars.length} SKUs ready</Pill>
                        ) : (
                          <span className="text-muted">
                            {p.enquiry_only ? "Quote only" : entry.pricedVars.length === 0 ? "No INR price" : "Not eligible"}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-top">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openEditor(entry)}
                            className="h-8 rounded-full px-3.5 text-caption"
                          >
                            <Sparkles className="size-3.5" aria-hidden />
                            Optimize &amp; Copy
                          </Button>
                          {gmcSample && (
                            <button
                              type="button"
                              onClick={() => void copyQuick(`gmc-${p.id}`, merchantRowsToTsv([gmcSample]), `${p.name} GMC TSV`)}
                              className="inline-flex h-8 items-center gap-1 rounded-full bg-subtle px-3 text-caption font-semibold text-ink hover:bg-[var(--pm-paper-soft)]"
                            >
                              {copiedId === `gmc-${p.id}` ? <Check className="size-3 text-success" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                              GMC TSV
                            </button>
                          )}
                          <Link
                            href={`/admin/products/${p.slug}/edit`}
                            className="inline-flex h-8 items-center rounded-full bg-surface px-3 text-caption font-medium text-muted ring-1 ring-line hover:text-ink"
                          >
                            Studio
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => !savingEdit && setEditing(null)}
        title={editing ? `Optimize SEO & Google Merchant · ${editing.name}` : "SEO Optimizer"}
        description="Edit Google title, meta description, keywords, or generate with AI Copilot, then copy Merchant fields."
        size="lg"
      >
        {editing && editingEntry && (
          <div className="flex flex-col gap-5">
            <ProductSeoMerchantPanel
              name={editing.name}
              slug={editing.slug}
              categoryId={editing.category_id}
              categoryName={catMap.get(editing.category_id) ?? editing.category_id}
              seriesName={editing.series_id ? serMap.get(editing.series_id) ?? null : null}
              surface={editing.surface}
              frame={editing.frame}
              corners={editing.corners}
              magnetic={editing.magnetic}
              doubleSided={editing.double_sided}
              blurb={editBlurb}
              description={editing.description}
              tagsText={editTagsText}
              seoTitle={editSeoTitle}
              seoDescription={editSeoDesc}
              googleProductCategory={editGoogleCat}
              gtin={editGtin}
              mediaIds={editingEntry.galleryIds}
              hasAltText={true}
              hsnCode={editing.hsn_code}
              specsCount={Array.isArray(editing.specs) ? editing.specs.length : 0}
              variants={editingVariants}
              onChangeSeoTitle={setEditSeoTitle}
              onChangeSeoDescription={setEditSeoDesc}
              onChangeKeywordsText={setEditTagsText}
              onChangeGoogleCategory={setEditGoogleCat}
              onChangeGtin={setEditGtin}
              onChangeBlurb={setEditBlurb}
            />

            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Button type="button" variant="secondary" disabled={savingEdit} onClick={() => setEditing(null)} className="rounded-full">
                Cancel
              </Button>
              <Button type="button" loading={savingEdit} disabled={savingEdit} onClick={() => void saveProductSeo()} className="rounded-full px-6">
                Save SEO &amp; Sync Storefront
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
