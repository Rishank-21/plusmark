"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Image as ImageIcon, Plus, RotateCcw, Save, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/Metrics";
import { Check, ErrorLine, Input, Loading, Pick, Pill, Section } from "@/components/admin/kit";
import { PosterLibraryPicker } from "@/components/admin/PosterLibraryPicker";
import { StorefrontLink } from "@/components/admin/StorefrontLink";
import type { PosterAssetPreset } from "@/lib/poster-library";
import { useAdminQuery } from "@/components/admin/useAdminQuery";
import { Button } from "@/components/ui/Button";
import { db, revalidateStorefront, type Json } from "@/lib/backend/admin";
import { categories as builtinCategories, products as builtinProducts, seriesList as builtinSeries } from "@/lib/catalog";
import { COLLECTION_META_KEY, kindDisplayLabel, normalizeCollectionSeriesMeta } from "@/lib/collection-meta";
import { classNames } from "@/lib/format";
import { makeNavId } from "@/lib/header-nav";
import { productPath } from "@/lib/product-urls";
import {
  buildDefaultHeroConfig,
  buildDefaultMidBannerConfig,
  HERO_PROMPT_TEMPLATES,
  HERO_RESOLUTION_PRESETS,
  MID_BANNER_PRESETS,
  normalizeHeroConfig,
  normalizeMidBannerConfig,
  type HeroOverlayMode,
  type HeroRatioKey,
  type HeroSectionConfig,
  type HeroSlideConfig,
  type MidBannerConfig,
  type MidBannerDesktopAspect,
  type MidBannerMobileAspect
} from "@/lib/hero-content";
import { imageUrl } from "@/lib/media";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/state/toast";

interface RatioSlotMeta {
  key: HeroRatioKey;
  label: string;
  ratioHint: string;
  boxAspect: string;
  required?: boolean;
}

const RATIO_SLOTS: RatioSlotMeta[] = [
  { key: "desktop", label: "Desktop image (required)", ratioHint: "16:7 or 16:9 · best at 1920×840 or 1600×700", boxAspect: "aspect-[16/7]", required: true },
  { key: "tablet", label: "Tablet override (optional)", ratioHint: "4:3 · e.g. 1200×900", boxAspect: "aspect-[4/3]" },
  { key: "mobile", label: "Mobile override (optional)", ratioHint: "4:5 or 1:1 · best at 1080×1350", boxAspect: "aspect-[4/5]" }
];

const MID_RATIO_SLOTS: RatioSlotMeta[] = [
  { key: "desktop", label: "Desktop full-bleed (required)", ratioHint: "21:9 wide artistic · best at 1920×820", boxAspect: "aspect-[21/9]", required: true },
  { key: "tablet", label: "Tablet override (optional)", ratioHint: "16:9 · e.g. 1200×640", boxAspect: "aspect-video" },
  { key: "mobile", label: "Mobile portrait (optional)", ratioHint: "3:4 or 4:5 · best at 1080×1440", boxAspect: "aspect-[3/4]" }
];

async function renderExactResolutionBlob(
  source: Blob | string,
  targetWidth: number | null,
  targetHeight: number | null,
  mimeType = "image/webp"
): Promise<Blob> {
  const srcUrl = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = srcUrl;
    });

    const w = targetWidth ?? img.naturalWidth;
    const h = targetHeight ?? img.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available.");

    // Center-cover crop to target aspect ratio without stretching
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = (w - drawW) / 2;
    const dy = (h - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, 0.9));
    if (!blob) throw new Error("Failed to encode image.");
    return blob;
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(srcUrl);
  }
}

async function uploadHeroBlob(blob: Blob, slideId: string, slot: HeroRatioKey, ext = "webp"): Promise<string> {
  const filename = `${makeNavId(slideId)}-${slot}-${Date.now()}.${ext}`;
  const path = `hero/${filename}`;
  const { error } = await db()
    .storage
    .from("product-media")
    .upload(path, blob, { contentType: blob.type || "image/webp", upsert: false });
  if (error) throw new Error(error.message);
  return db().storage.from("product-media").getPublicUrl(path).data.publicUrl;
}

export function HeroManager() {
  const toast = useToast();
  const q = useAdminQuery(async () => {
    const client = db();
    const [contentRes, catRes, serFullRes, prodRes, couponRes] = await Promise.all([
      client.from("site_content").select("key, value").in("key", ["hero_config", "mid_banner_config", COLLECTION_META_KEY]),
      client.from("categories").select("id,parent_id,name").order("sort_order"),
      client.from("series").select("id,name,kind,active").order("rank"),
      client.from("products").select("slug,name").is("deleted_at", null).order("name").limit(200),
      client.from("coupons").select("id,code,active").eq("code", "BOARD10").maybeSingle()
    ]);
    if (contentRes.error) throw new Error(contentRes.error.message);
    let serData = serFullRes.data as Json[] | null;
    if (serFullRes.error) {
      const fallbackSer = await client.from("series").select("id,name").order("rank");
      serData = fallbackSer.data as Json[] | null;
    }
    const rows = (contentRes.data ?? []) as { key: string; value: unknown }[];
    const heroVal = rows.find((r) => r.key === "hero_config")?.value;
    const midVal = rows.find((r) => r.key === "mid_banner_config")?.value;
    const metaMap = normalizeCollectionSeriesMeta(rows.find((r) => r.key === COLLECTION_META_KEY)?.value);

    const liveCats = ((catRes.data ?? []) as { id: string; parent_id: string | null; name: string }[]).filter((c) => !c.parent_id);
    const liveSeries = (serData ?? [])
      .map((s) => ({
        id: String(s.id),
        name: String(s.name),
        kind: (s.kind === "collection" || s.kind === "series" ? s.kind : metaMap[String(s.id)]?.kind ?? "series") as "collection" | "series",
        active: typeof s.active === "boolean" ? s.active : metaMap[String(s.id)]?.active ?? true
      }))
      .filter((s) => s.active);
    const liveProducts = (prodRes.data ?? []) as { slug: string; name: string }[];

    return {
      hero: heroVal ? normalizeHeroConfig(heroVal) : null,
      mid: midVal ? normalizeMidBannerConfig(midVal) : null,
      board10Active: Boolean(couponRes.data?.active),
      cats: liveCats.length ? liveCats : builtinCategories.map((c) => ({ id: c.slug, name: c.name })),
      series: liveSeries.length ? liveSeries : builtinSeries.map((s) => ({ id: s.id, name: s.name, kind: s.kind ?? ("series" as const) })),
      products: liveProducts.length ? liveProducts : builtinProducts.slice(0, 60).map((p) => ({ slug: p.slug, name: p.name }))
    };
  });

  const [sectionTab, setSectionTab] = useState<"hero" | "mid">("hero");
  const [draft, setDraft] = useState<HeroSectionConfig>(() => buildDefaultHeroConfig());
  const [midDraft, setMidDraft] = useState<MidBannerConfig>(() => buildDefaultMidBannerConfig());
  const [selectedId, setSelectedId] = useState<string>(() => buildDefaultHeroConfig().slides[0]?.id ?? "");
  const [selectedMidId, setSelectedMidId] = useState<string>(() => buildDefaultMidBannerConfig().slides[0]?.id ?? "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<HeroRatioKey | null>(null);

  // AI Image Generator state
  const [aiSlot, setAiSlot] = useState<HeroRatioKey>("desktop");
  const [resPresetId, setResPresetId] = useState<string>("desktop-wide");
  const [customWidth, setCustomWidth] = useState<string>("1600");
  const [customHeight, setCustomHeight] = useState<string>("700");
  const [aiPrompt, setAiPrompt] = useState<string>(HERO_PROMPT_TEMPLATES[0].prompt);
  const [aiProvider, setAiProvider] = useState<"auto" | "gemini" | "openai">("auto");
  const [aiApiKey, setAiApiKey] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [enablingCoupon, setEnablingCoupon] = useState(false);

  const enableBoard10Coupon = async () => {
    setEnablingCoupon(true);
    try {
      const { data: existing } = await db().from("coupons").select("id").eq("code", "BOARD10").maybeSingle();
      if (existing?.id) {
        const { error } = await db()
          .from("coupons")
          .update({
            description: "10% off all whiteboards",
            kind: "percent",
            value: 10,
            category_ids: ["white-boards"],
            audience: "all",
            active: true
          })
          .eq("id", existing.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await db().from("coupons").insert({
          code: "BOARD10",
          description: "10% off all whiteboards",
          kind: "percent",
          value: 10,
          min_order_inr: 0,
          starts_at: new Date().toISOString(),
          audience: "all",
          category_ids: ["white-boards"],
          per_user_limit: 5,
          active: true
        });
        if (error) throw new Error(error.message);
      }
      toast.push("BOARD10 coupon (10% off Whiteboards) activated.", "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setEnablingCoupon(false);
    }
  };

  const applyPosterToSelected = (poster: PosterAssetPreset) => {
    if (!activeBanner) return;
    patchActive({
      href: poster.href,
      alt: poster.alt,
      overlayMode: poster.overlayMode,
      eyebrow: poster.eyebrow,
      headline: poster.headline,
      subtitle: poster.subtitle,
      ctaLabel: poster.ctaLabel,
      images: { ...poster.images }
    });
    toast.push(`Applied "${poster.title}" to current slide — click Publish to push live.`, "success");
  };

  const addPosterAsSlide = (poster: PosterAssetPreset) => {
    const newId = `${poster.id}-${Date.now().toString(36).slice(-3)}`;
    updateActiveSlides((list) => [
      ...list,
      {
        id: newId,
        active: true,
        href: poster.href,
        alt: poster.alt,
        overlayMode: poster.overlayMode,
        eyebrow: poster.eyebrow,
        headline: poster.headline,
        subtitle: poster.subtitle,
        ctaLabel: poster.ctaLabel,
        images: { ...poster.images }
      }
    ]);
    setActiveSelectedId(newId);
    toast.push(`Added "${poster.title}" to ${isMid ? "Mid-Page Banners" : "Hero Carousel"} — click Publish.`, "success");
  };

  useEffect(() => {
    if (q.data === undefined) return;
    const loadedHero = q.data?.hero ?? buildDefaultHeroConfig();
    const loadedMid = q.data?.mid ?? buildDefaultMidBannerConfig();
    setDraft(loadedHero);
    setMidDraft(loadedMid);
    setSelectedId((cur) => (loadedHero.slides.some((s) => s.id === cur) ? cur : loadedHero.slides[0]?.id ?? ""));
    setSelectedMidId((cur) => (loadedMid.slides.some((s) => s.id === cur) ? cur : loadedMid.slides[0]?.id ?? ""));
    setDirty(false);
  }, [q.data]);

  const isMid = sectionTab === "mid";
  const activeSlides = isMid ? midDraft.slides : draft.slides;
  const activeSelectedId = isMid ? selectedMidId : selectedId;
  const setActiveSelectedId = isMid ? setSelectedMidId : setSelectedId;
  const activeBanner = activeSlides.find((s) => s.id === activeSelectedId) ?? activeSlides[0] ?? null;
  const activePresets = isMid ? MID_BANNER_PRESETS : HERO_RESOLUTION_PRESETS;
  const activeSlots = isMid ? MID_RATIO_SLOTS : RATIO_SLOTS;

  const switchSectionTab = (nextTab: "hero" | "mid") => {
    setSectionTab(nextTab);
    const nextPresets = nextTab === "mid" ? MID_BANNER_PRESETS : HERO_RESOLUTION_PRESETS;
    const first = nextPresets.find((p) => p.ratioSlot === "desktop") ?? nextPresets[0];
    if (first) {
      setAiSlot(first.ratioSlot);
      setResPresetId(first.id);
      setCustomWidth(String(first.width));
      setCustomHeight(String(first.height));
    }
  };

  const mutate = (updater: (cur: HeroSectionConfig) => HeroSectionConfig) => {
    setDraft((cur) => updater(cur));
    setDirty(true);
  };

  const mutateMid = (updater: (cur: MidBannerConfig) => MidBannerConfig) => {
    setMidDraft((cur) => updater(cur));
    setDirty(true);
  };

  const updateActiveSlides = (updater: (slides: HeroSlideConfig[]) => HeroSlideConfig[]) => {
    if (isMid) {
      mutateMid((cur) => ({ ...cur, slides: updater(cur.slides) }));
    } else {
      mutate((cur) => ({ ...cur, slides: updater(cur.slides) }));
    }
  };

  const patchActive = (patch: Partial<HeroSlideConfig>) => {
    if (!activeBanner) return;
    updateActiveSlides((list) => list.map((s) => (s.id === activeBanner.id ? { ...s, ...patch } : s)));
  };

  const patchActiveImage = (slot: HeroRatioKey, url: string | null) => {
    if (!activeBanner) return;
    patchActive({
      images: {
        ...activeBanner.images,
        desktop: slot === "desktop" ? url || "" : activeBanner.images.desktop,
        tablet: slot === "tablet" ? url : activeBanner.images.tablet,
        mobile: slot === "mobile" ? url : activeBanner.images.mobile
      }
    });
  };

  const addSlide = () => {
    const id = `${isMid ? "editorial" : "slide"}-${Date.now().toString(36).slice(-4)}`;
    const newSlide: HeroSlideConfig = isMid
      ? {
          id,
          active: true,
          href: "",
          alt: "New Plusmark artistic campaign banner",
          overlayMode: "editorial-bottom",
          eyebrow: "",
          headline: "Architectural Clarity.",
          subtitle: "Minimal writing boards for studio and space",
          ctaLabel: "Shop the edit",
          images: {
            desktop: "/images/plusmark/hero/mid-artistic-desktop.jpg",
            tablet: null,
            mobile: "/images/plusmark/hero/mid-artistic-mobile.jpg"
          }
        }
      : {
          id,
          active: true,
          href: "",
          alt: "New Plusmark hero banner",
          overlayMode: "editorial-bottom",
          eyebrow: "Plusmark Boards",
          headline: "New Banner Slide",
          subtitle: "Built to size across all board ranges",
          ctaLabel: "Shop now",
          images: {
            desktop: "/images/plusmark/hero/hero-whiteboards-price-desktop.jpg",
            tablet: null,
            mobile: "/images/plusmark/hero/hero-whiteboards-price-mobile.jpg"
          }
        };
    updateActiveSlides((list) => [...list, newSlide]);
    setActiveSelectedId(id);
  };

  const moveSlide = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeSlides.length) return;
    updateActiveSlides((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeSlide = (id: string) => {
    if (activeSlides.length <= 1) {
      toast.push("Keep at least one active banner.", "error");
      return;
    }
    updateActiveSlides((list) => {
      const next = list.filter((s) => s.id !== id);
      if (activeSelectedId === id) setActiveSelectedId(next[0]?.id ?? "");
      return next;
    });
  };

  const handleUploadForSlot = async (slot: HeroRatioKey, files: FileList | null) => {
    const file = files?.[0];
    if (!file || !activeBanner) return;
    setUploadingSlot(slot);
    try {
      let uploadBlob: Blob = file;
      const ext = file.name.split(".").pop()?.toLowerCase() || "webp";
      let uploadExt = ["jpg", "jpeg", "png", "webp", "avif"].includes(ext) ? ext : "webp";

      // Ensure uploads stay safely within Supabase product-media 5MB limit while preserving crisp resolution
      if (file.size > 4_500_000) {
        uploadBlob = await renderExactResolutionBlob(file, null, null, "image/webp");
        uploadExt = "webp";
      }

      const uploadKey = `${isMid ? "mid" : "hero"}-${activeBanner.id}`;
      const publicUrl = await uploadHeroBlob(uploadBlob, uploadKey, slot, uploadExt);
      patchActiveImage(slot, publicUrl);
      toast.push(`Uploaded ${slot} banner image.`, "success");
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleResPresetChange = (id: string) => {
    setResPresetId(id);
    if (id === "custom") return;
    const preset = activePresets.find((p) => p.id === id);
    if (preset) {
      setAiSlot(preset.ratioSlot);
      setCustomWidth(String(preset.width));
      setCustomHeight(String(preset.height));
    }
  };

  const handleGenerateAiImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBanner) return;
    setAiError(null);

    const width = Math.max(320, Math.min(2400, Number(customWidth) || (isMid ? 1920 : 1600)));
    const height = Math.max(320, Math.min(2400, Number(customHeight) || (isMid ? 820 : 700)));
    const preset = activePresets.find((p) => p.id === resPresetId);

    setGenerating(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase is not configured.");
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Sign in as an administrator first.");

      const response = await fetch("/api/admin/hero/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          width,
          height,
          openAiSize: preset?.openAiSize,
          geminiAspect: preset?.geminiAspect,
          provider: aiProvider,
          ...(aiApiKey.trim() ? { apiKey: aiApiKey.trim() } : {})
        })
      });

      const payload = (await response.json().catch(() => null)) as {
        base64?: string;
        mimeType?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.base64) {
        throw new Error(payload?.error || "Could not generate image.");
      }

      const dataUrl = `data:${payload.mimeType || "image/png"};base64,${payload.base64}`;
      const exactBlob = await renderExactResolutionBlob(dataUrl, width, height, "image/webp");
      const uploadKey = `${isMid ? "mid" : "hero"}-${activeBanner.id}`;
      const uploadedUrl = await uploadHeroBlob(exactBlob, uploadKey, aiSlot, "webp");

      patchActiveImage(aiSlot, uploadedUrl);
      toast.push(`Generated ${width}×${height} image & applied to ${aiSlot} slot.`, "success");
    } catch (err) {
      const message = (err as Error).message;
      setAiError(message);
      toast.push(message, "error");
    } finally {
      setGenerating(false);
    }
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const normalizedHero = normalizeHeroConfig(draft);
      const normalizedMid = normalizeMidBannerConfig(midDraft);
      const { error } = await db()
        .from("site_content")
        .upsert([
          { key: "hero_config", value: normalizedHero as unknown as Json },
          { key: "mid_banner_config", value: normalizedMid as unknown as Json }
        ]);
      if (error) throw new Error(error.message);
      setDraft(normalizedHero);
      setMidDraft(normalizedMid);
      setDirty(false);
      void revalidateStorefront("site-content");
      toast.push("Hero & mid-page offer banners saved & published.", "success");
      q.reload();
    } catch (err) {
      toast.push((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const resetToDefault = () => {
    if (isMid) {
      if (!window.confirm("Reset all artistic mid-page banners back to default settings?")) return;
      const defMid = buildDefaultMidBannerConfig();
      setMidDraft(defMid);
      setSelectedMidId(defMid.slides[0]?.id ?? "");
      setDirty(true);
      return;
    }
    if (!window.confirm("Reset all hero banners back to default Plusmark banners?")) return;
    const def = buildDefaultHeroConfig();
    setDraft(def);
    setSelectedId(def.slides[0]?.id ?? "");
    setDirty(true);
  };

  if (q.error) return <ErrorLine message={q.error} onRetry={q.reload} />;
  if (q.loading && q.data === undefined) return <Loading what="Loading hero banner settings" />;

  return (
    <>
      <AdminPageHeader
        title="Hero banners"
        crumbs={[{ label: "Admin", href: "/admin" }, { label: "Hero banners" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {dirty && <Pill tone="amber">Unsaved</Pill>}
            <StorefrontLink
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-subtle px-3.5 text-caption font-medium text-ink transition-colors hover:bg-hair"
            >
              Preview
            </StorefrontLink>
            <Button type="button" size="sm" variant="secondary" className="rounded-full !border-0 !bg-subtle !text-ink hover:!bg-hair" onClick={resetToDefault}>
              <RotateCcw className="size-3.5" aria-hidden />
              Reset
            </Button>
            <Button type="button" size="sm" className="rounded-full" loading={saving} disabled={saving} onClick={() => void saveAll()}>
              <Save className="size-3.5" aria-hidden />
              Publish
            </Button>
          </div>
        }
      />

      {/* Slot Switcher */}
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-full bg-subtle/60 p-1">
        <button
          type="button"
          onClick={() => switchSectionTab("hero")}
          className={classNames(
            "rounded-full px-4 py-1.5 text-caption font-semibold transition-colors",
            sectionTab === "hero" ? "bg-ink text-page" : "text-muted hover:text-ink"
          )}
        >
          Hero Carousel
        </button>
        <button
          type="button"
          onClick={() => switchSectionTab("mid")}
          className={classNames(
            "rounded-full px-4 py-1.5 text-caption font-semibold transition-colors",
            sectionTab === "mid" ? "bg-ink text-page" : "text-muted hover:text-ink"
          )}
        >
          Mid-Page Banners
        </button>
      </div>

      {/* Interactive Live Storefront Preview Stage */}
      {activeBanner && (
        <div className="mb-5 overflow-hidden rounded-2xl bg-subtle/40 p-3 sm:p-4">
          <div
            className={classNames(
              "relative w-full overflow-hidden rounded-xl bg-shell text-shell-on",
              isMid ? "aspect-[3/1]" : "aspect-[2880/848]"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl(activeBanner.images.desktop, { fit: "fill", width: 1600 })}
              alt={activeBanner.alt || activeBanner.headline || "Hero banner preview"}
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
            {activeBanner.overlayMode === "editorial-bottom" && (
              <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-black/25 to-transparent p-4 text-white sm:p-8">
                {activeBanner.eyebrow && (
                  <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-white/80">
                    {activeBanner.eyebrow}
                  </p>
                )}
                {activeBanner.headline && (
                  <h2 className="mt-1 max-w-xl font-display text-h3 font-extrabold leading-tight sm:text-h1">
                    {activeBanner.headline}
                  </h2>
                )}
                {activeBanner.subtitle && (
                  <p className="mt-1 max-w-lg text-caption text-white/85 sm:text-body-sm">
                    {activeBanner.subtitle}
                  </p>
                )}
                {activeBanner.ctaLabel && (
                  <span className="mt-3 inline-flex w-fit items-center rounded-full bg-white px-4 py-1.5 text-caption font-semibold text-ink">
                    {activeBanner.ctaLabel}
                  </span>
                )}
              </div>
            )}
            <div className="absolute bottom-3 right-3 flex flex-wrap gap-1.5">
              {activeSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveSelectedId(s.id)}
                  className={classNames(
                    "rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold backdrop-blur transition-colors",
                    s.id === activeBanner.id ? "bg-white text-ink" : "bg-black/45 text-white hover:bg-black/65"
                  )}
                >
                  #{idx + 1}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Global Layout Controls */}
      {sectionTab === "hero" ? (
        <Section title="Carousel layout">
          <div className="grid gap-4 sm:grid-cols-3">
            <Pick
              label="Desktop banner ratio"
              value={draft.aspectDesktop}
              onChange={(v) => mutate((cur) => ({ ...cur, aspectDesktop: v as HeroSectionConfig["aspectDesktop"] }))}
              options={[
                ["2880/848", "Plusmark Art Wide (2880×848 · responsive match)"],
                ["16/7", "Wide e-commerce banner (16:7 · balanced height)"],
                ["21/8", "Ultra-wide panoramic (21:8 · compact)"],
                ["16/9", "Tall showcase (16:9 · full cinema)"]
              ]}
            />
            <Pick
              label="Mobile banner ratio"
              value={draft.aspectMobile}
              onChange={(v) => mutate((cur) => ({ ...cur, aspectMobile: v as HeroSectionConfig["aspectMobile"] }))}
              options={[
                ["1/1", "Square (1:1 · 1080×1080 poster match)"],
                ["4/5", "Portrait (4:5 · tall hero)"],
                ["16/9", "Landscape (16:9 · compact mobile)"]
              ]}
            />
            <Input
              label="Auto-rotate interval (seconds, 0 = manual only)"
              type="number"
              min={0}
              max={30}
              value={String(draft.autoPlaySeconds)}
              onChange={(e) =>
                mutate((cur) => ({ ...cur, autoPlaySeconds: Math.max(0, Math.min(30, Number(e.target.value) || 0)) }))
              }
            />
          </div>
        </Section>
      ) : (
        <Section title="Mid-page artistic banner layout (full-bleed below Shop by Collection)">
          <div className="grid gap-4 sm:grid-cols-3">
            <Pick
              label="Desktop banner ratio"
              value={midDraft.aspectDesktop}
              onChange={(v) => mutateMid((cur) => ({ ...cur, aspectDesktop: v as MidBannerDesktopAspect }))}
              options={[
                ["3/1", "Clean Poster Wide (3:1 · 2172×724 plate match)"],
                ["2880/848", "Offer Banner Wide (2880×848 match)"],
                ["21/9", "Editorial wide campaign (21:9 · 1920×820)"],
                ["21/8", "Sleek architectural panoramic (21:8)"],
                ["16/7", "Wide showcase (16:7)"],
                ["16/6", "Cinema wide strip (16:6)"]
              ]}
            />
            <Pick
              label="Mobile banner ratio"
              value={midDraft.aspectMobile}
              onChange={(v) => mutateMid((cur) => ({ ...cur, aspectMobile: v as MidBannerMobileAspect }))}
              options={[
                ["1/1", "Square (1:1 · 1080×1080 poster match)"],
                ["3/4", "Portrait editorial (3:4 · 1080×1440)"],
                ["4/5", "Tall portrait (4:5)"],
                ["4/3", "Balanced mobile (4:3)"]
              ]}
            />
            <Input
              label="Auto-rotate interval (seconds, 0 = manual only)"
              type="number"
              min={0}
              max={30}
              value={String(midDraft.autoPlaySeconds)}
              onChange={(e) =>
                mutateMid((cur) => ({ ...cur, autoPlaySeconds: Math.max(0, Math.min(30, Number(e.target.value) || 0)) }))
              }
            />
          </div>
        </Section>
      )}

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        {/* Left Sidebar: Slides List */}
        <Section
          title={isMid ? "Artistic banners" : "Slides"}
          aside={
            <Button type="button" size="sm" variant="secondary" onClick={addSlide}>
              <Plus className="size-3.5" aria-hidden />
              {isMid ? "Add banner" : "Add slide"}
            </Button>
          }
        >
          <div className="flex flex-col gap-2">
            {activeSlides.map((slide, index) => (
              <div
                key={slide.id}
                className={classNames(
                  "flex items-center gap-2 rounded-2xl p-2.5 transition-colors",
                  activeBanner?.id === slide.id ? "bg-surface shadow-sm ring-2 ring-primary/25" : "bg-surface/65 hover:bg-surface"
                )}
              >
                <button
                  type="button"
                  onClick={() => setActiveSelectedId(slide.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-xl bg-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl(slide.images.desktop, { fit: "fill", width: 120 })}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={classNames(
                        "block truncate text-body-sm font-medium",
                        slide.active ? "text-ink" : "text-muted line-through"
                      )}
                    >
                      {slide.headline || slide.alt || `Banner ${index + 1}`}
                    </span>
                    <span className="block truncate text-caption text-muted">{slide.href || "No redirect link"}</span>
                  </span>
                </button>
                <div className="flex shrink-0 flex-col gap-0.5">
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-label="Move banner up"
                      disabled={index === 0}
                      onClick={() => moveSlide(index, -1)}
                      className="flex size-9 items-center justify-center rounded-xs text-muted hover:bg-subtle hover:text-ink disabled:opacity-30 sm:size-7"
                    >
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="Move banner down"
                      disabled={index === activeSlides.length - 1}
                      onClick={() => moveSlide(index, 1)}
                      className="flex size-9 items-center justify-center rounded-xs text-muted hover:bg-subtle hover:text-ink disabled:opacity-30 sm:size-7"
                    >
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                  </div>
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-label={slide.active ? "Hide banner" : "Show banner"}
                      onClick={() =>
                        updateActiveSlides((list) =>
                          list.map((s) => (s.id === slide.id ? { ...s, active: !s.active } : s))
                        )
                      }
                      className="flex size-9 items-center justify-center rounded-xs text-muted hover:bg-subtle hover:text-ink sm:size-7"
                    >
                      {slide.active ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
                    </button>
                    <button
                      type="button"
                      aria-label="Delete banner"
                      onClick={() => removeSlide(slide.id)}
                      className="flex size-9 items-center justify-center rounded-xs text-muted hover:bg-red-50 hover:text-red-700 sm:size-7"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* Right Panel: Selected Banner Editor */}
        {activeBanner && (
          <div className="flex flex-col gap-4">
            <Section title="Destination link & banner text">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Go-to path or URL (optional on click)"
                  value={activeBanner.href}
                  onChange={(e) => patchActive({ href: e.target.value })}
                  placeholder="/shop/white-boards (leave blank for no link)"
                />
                <Pick
                  label="Quick pick destination"
                  value=""
                  onChange={(href) => href && patchActive({ href })}
                  options={[
                    ["", "Pick category, collection/series or product…"],
                    ...(q.data?.cats ?? []).map((c) => [`/shop/${c.id}`, `Category: ${c.name}`] as [string, string]),
                    ...(q.data?.series ?? []).map((s) => [`/collections/${s.id}`, `${kindDisplayLabel(s.kind)}: ${s.name}`] as [string, string]),
                    ...(q.data?.products ?? []).map((p) => [productPath(p.slug), `Product: ${p.name}`] as [string, string])
                  ]}
                />

                <Pick
                  label="Overlay text style"
                  value={activeBanner.overlayMode}
                  onChange={(v) => patchActive({ overlayMode: v as HeroOverlayMode })}
                  options={[
                    ["editorial-bottom", "Clean bottom caption + CTA button"],
                    ["image-only", "Pure banner image only (best if image already has text)"]
                  ]}
                />
                <div className="flex items-end pb-1">
                  <Check
                    label="Banner active on storefront"
                    checked={activeBanner.active}
                    onChange={(active) => patchActive({ active })}
                  />
                </div>

                <Input
                  label="Accessible image alt description"
                  value={activeBanner.alt}
                  onChange={(e) => patchActive({ alt: e.target.value })}
                  className="sm:col-span-2"
                />

                {activeBanner.overlayMode === "editorial-bottom" && (
                  <>
                    <Input
                      label="Eyebrow (small uppercase line)"
                      value={activeBanner.eyebrow}
                      onChange={(e) => patchActive({ eyebrow: e.target.value })}
                    />
                    <Input
                      label="Button text"
                      value={activeBanner.ctaLabel}
                      onChange={(e) => patchActive({ ctaLabel: e.target.value })}
                      placeholder="Shop White Boards"
                    />
                    <Input
                      label="Headline"
                      value={activeBanner.headline}
                      onChange={(e) => patchActive({ headline: e.target.value })}
                    />
                    <Input
                      label="Subtitle"
                      value={activeBanner.subtitle}
                      onChange={(e) => patchActive({ subtitle: e.target.value })}
                    />
                  </>
                )}
              </div>
            </Section>

            {/* Multi-Ratio Image Upload */}
            <Section title="Responsive images">
              <div className="grid gap-4 md:grid-cols-3">
                {activeSlots.map((slot) => {
                  const val = activeBanner.images[slot.key];
                  const isUploading = uploadingSlot === slot.key;
                  return (
                    <div key={slot.key} className="flex flex-col gap-2.5 rounded-2xl bg-surface p-3.5">
                      <div>
                        <p className="text-body-sm font-semibold text-ink">{slot.label}</p>
                        <p className="text-[0.6875rem] text-muted">{slot.ratioHint}</p>
                      </div>

                      <div className={classNames("relative w-full overflow-hidden rounded-xl bg-subtle/60", slot.boxAspect)}>
                        {val ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imageUrl(val, { fit: "fill", width: 640 })}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-caption text-muted">
                            <ImageIcon className="size-5 opacity-60" aria-hidden />
                            <span>Uses Desktop image</span>
                          </div>
                        )}
                      </div>

                      <Input
                        label="URL / path"
                        aria-label={`${slot.label} URL`}
                        value={val ?? ""}
                        onChange={(e) =>
                          patchActiveImage(slot.key, e.target.value || (!slot.required ? null : ""))
                        }
                        placeholder={slot.key === "desktop" ? "/images/..." : "Optional"}
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-subtle px-3.5 text-caption font-medium text-ink transition-colors hover:bg-hair">
                          <UploadCloud className="size-3.5" aria-hidden />
                          <span>{isUploading ? "Uploading…" : "Upload"}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            disabled={isUploading}
                            className="sr-only"
                            onChange={(e) => void handleUploadForSlot(slot.key, e.target.files)}
                          />
                        </label>
                        {!slot.required && val && (
                          <Button type="button" size="sm" variant="quiet" onClick={() => patchActiveImage(slot.key, null)}>
                            Clear
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>

            {/* AI Prompt Banner Image Generator */}
            <Section title="AI banner generator">
              <form onSubmit={(e) => void handleGenerateAiImage(e)} className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Pick
                    label="Target ratio slot"
                    value={aiSlot}
                    onChange={(v) => {
                      const slot = v as HeroRatioKey;
                      setAiSlot(slot);
                      const matching = activePresets.find((p) => p.ratioSlot === slot);
                      if (matching) {
                        setResPresetId(matching.id);
                        setCustomWidth(String(matching.width));
                        setCustomHeight(String(matching.height));
                      }
                    }}
                    options={[
                      ["desktop", "Desktop banner"],
                      ["tablet", "Tablet banner"],
                      ["mobile", "Mobile banner"]
                    ]}
                  />
                  <Pick
                    label="Resolution preset"
                    value={resPresetId}
                    onChange={handleResPresetChange}
                    options={[
                      ...activePresets.map((p) => [p.id, p.label] as [string, string]),
                      ["custom", "Custom pixel dimensions"]
                    ]}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Width (px)"
                      type="number"
                      min={320}
                      max={2400}
                      value={customWidth}
                      onChange={(e) => {
                        setCustomWidth(e.target.value);
                        setResPresetId("custom");
                      }}
                    />
                    <Input
                      label="Height (px)"
                      type="number"
                      min={320}
                      max={2400}
                      value={customHeight}
                      onChange={(e) => {
                        setCustomHeight(e.target.value);
                        setResPresetId("custom");
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-caption font-medium text-ink">Prompt</span>
                    <div className="flex flex-wrap gap-1.5">
                      {HERO_PROMPT_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() => setAiPrompt(tpl.prompt)}
                          className="rounded-full bg-surface px-3 py-1 text-left text-[0.75rem] font-medium text-muted hover:text-ink"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Describe the scene, board model, lighting and composition…"
                    required
                    className="w-full rounded-xl border-0 bg-surface p-3.5 text-body-sm text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                  />
                </div>

                <div className="grid gap-3 rounded-2xl bg-surface p-3.5 sm:grid-cols-[12rem_1fr_auto]">
                  <Pick
                    label="Provider"
                    value={aiProvider}
                    onChange={(v) => setAiProvider(v as "auto" | "gemini" | "openai")}
                    options={[
                      ["auto", "Auto (.env key)"],
                      ["gemini", "Google Gemini / Imagen"],
                      ["openai", "OpenAI (gpt-image-1)"]
                    ]}
                  />
                  <Input
                    label="API key (optional)"
                    type="password"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    placeholder="Optional override key"
                  />
                  <div className="flex items-end">
                    <Button type="submit" className="rounded-full" loading={generating} disabled={generating}>
                      <Sparkles className="size-4" aria-hidden />
                      {generating ? "Generating…" : `Generate ${customWidth}×${customHeight}`}
                    </Button>
                  </div>
                </div>

                {aiError && (
                  <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-caption text-amber-900">
                    {aiError}
                  </p>
                )}
              </form>
            </Section>

            <PosterLibraryPicker
              targetSectionLabel={isMid ? "Mid-Page Banners" : "Hero Carousel"}
              activeSlideDesktopImage={activeBanner.images.desktop}
              board10Active={q.data?.board10Active ?? null}
              enablingCoupon={enablingCoupon}
              onEnableBoard10={enableBoard10Coupon}
              onApplyToSelected={applyPosterToSelected}
              onAddAsSlide={addPosterAsSlide}
            />
          </div>
        )}
      </div>
    </>
  );
}
