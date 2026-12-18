"use client";

import { useMemo, useState } from "react";
import { Check, CheckCircle2, Copy, ExternalLink, Globe, ShoppingBag, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SITE_URL } from "@/lib/config";
import { db } from "@/lib/backend/admin";
import { productPath } from "@/lib/product-urls";
import { classNames } from "@/lib/format";
import {
  MERCHANT_FEED_COLUMNS,
  auditProductSeo,
  buildMerchantRowForVariant,
  isFrameMetaTag,
  merchantRowsToTsv
} from "@/lib/seo-meta";
import { useToast } from "@/state/toast";

export interface SeoPanelVariantInput {
  id: string;
  sku: string;
  title: string;
  priceInr: number | null;
  compareAtInr: number | null;
  available: boolean;
  priceMode: string;
  weightKg?: number | null;
}

export function ProductSeoMerchantPanel({
  name,
  slug,
  categoryId,
  categoryName,
  seriesName,
  surface,
  frame,
  corners,
  magnetic,
  doubleSided,
  blurb,
  description,
  tagsText,
  seoTitle,
  seoDescription,
  googleProductCategory,
  gtin,
  mediaIds,
  hasAltText = true,
  hsnCode,
  specsCount = 0,
  variants,
  onChangeSeoTitle,
  onChangeSeoDescription,
  onChangeKeywordsText,
  onChangeGoogleCategory,
  onChangeGtin,
  onChangeBlurb
}: {
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  seriesName?: string | null;
  surface?: string | null;
  frame?: string | null;
  corners?: string | null;
  magnetic?: boolean;
  doubleSided?: boolean;
  blurb?: string | null;
  description?: string | null;
  tagsText: string;
  seoTitle: string;
  seoDescription: string;
  googleProductCategory: string;
  gtin: string;
  mediaIds: string[];
  hasAltText?: boolean;
  hsnCode?: string | null;
  specsCount?: number;
  variants: SeoPanelVariantInput[];
  onChangeSeoTitle: (next: string) => void;
  onChangeSeoDescription: (next: string) => void;
  onChangeKeywordsText: (next: string) => void;
  onChangeGoogleCategory: (next: string) => void;
  onChangeGtin: (next: string) => void;
  onChangeBlurb?: (next: string) => void;
}) {
  const toast = useToast();
  const [suggesting, setSuggesting] = useState(false);
  const [selectedVarIdx, setSelectedVarIdx] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const keywordsList = useMemo(
    () =>
      tagsText
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s && !isFrameMetaTag(s)),
    [tagsText]
  );

  const pricedVariants = useMemo(
    () => variants.filter((v) => v.priceInr !== null && v.priceMode !== "on_request"),
    [variants]
  );

  const audit = useMemo(
    () =>
      auditProductSeo({
        name: name || "Untitled product",
        slug: slug || "product-slug",
        seoTitle,
        seoDescription,
        blurb,
        description,
        keywords: keywordsList,
        tags: keywordsList,
        mediaCount: mediaIds.length,
        hasAltText,
        hasPrice: pricedVariants.length > 0,
        hsnCode,
        specsCount
      }),
    [name, slug, seoTitle, seoDescription, blurb, description, keywordsList, mediaIds.length, hasAltText, pricedVariants.length, hsnCode, specsCount]
  );

  const activeVariant =
    pricedVariants[selectedVarIdx < pricedVariants.length ? selectedVarIdx : 0] ??
    variants[0] ??
    null;

  const merchantRow = useMemo(() => {
    if (!activeVariant || activeVariant.priceInr === null || activeVariant.priceMode === "on_request") return null;
    return buildMerchantRowForVariant({
      slug: slug || "product-slug",
      name: name || "Plusmark Board",
      description: seoDescription || description || blurb || name,
      categoryName: categoryName || categoryId || "Boards",
      categoryId: categoryId || "white-boards",
      seriesName,
      frame,
      surface,
      googleProductCategory,
      gtin,
      mediaIds,
      variant: {
        id: activeVariant.id,
        sku: activeVariant.sku,
        priceInr: activeVariant.priceInr,
        compareAtInr: activeVariant.compareAtInr,
        available: activeVariant.available,
        priceMode: activeVariant.priceMode === "on_request" ? "on_request" : "fixed",
        weightKg: activeVariant.weightKg,
        sizeLabel: activeVariant.title
      },
      baseUrl: SITE_URL
    });
  }, [activeVariant, slug, name, seoDescription, description, blurb, categoryName, categoryId, seriesName, frame, surface, googleProductCategory, gtin, mediaIds]);

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.push(`${label} copied.`, "success");
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      toast.push("Clipboard copy denied in this browser.", "error");
    }
  };

  const suggestWithCopilot = async () => {
    if (!name.trim()) {
      toast.push("Enter a product name first so AI Copilot can tailor SEO details.", "error");
      return;
    }
    setSuggesting(true);
    try {
      const { data: sess } = await db().auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        toast.push("Sign in again to use AI Copilot SEO suggestions.", "error");
        return;
      }
      let localAiCfg: { apiKey?: string; provider?: string; model?: string } = {};
      try {
        const raw = window.localStorage.getItem("plusmark.admin.ai.config.v1");
        if (raw) localAiCfg = JSON.parse(raw);
      } catch {
        /* ignore */
      }

      const res = await fetch("/api/admin/seo/suggest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: name.trim(),
          slug,
          categoryId,
          categoryName,
          seriesName,
          surface,
          frame,
          corners,
          magnetic,
          doubleSided,
          sizes: variants.map((v) => v.title).filter(Boolean).slice(0, 8),
          minPriceInr: pricedVariants.length > 0 ? Math.min(...pricedVariants.map((v) => Number(v.priceInr))) : null,
          description: description || blurb,
          ...(localAiCfg.apiKey ? { apiKey: localAiCfg.apiKey } : {}),
          ...(localAiCfg.provider ? { provider: localAiCfg.provider } : {}),
          ...(localAiCfg.model ? { model: localAiCfg.model } : {})
        })
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        source?: string;
        suggestion?: {
          seoTitle?: string;
          seoDescription?: string;
          blurb?: string;
          keywords?: string[];
          googleProductCategory?: string;
        };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.suggestion) {
        throw new Error(data.error || "Could not generate SEO suggestion.");
      }

      const s = data.suggestion;
      if (s.seoTitle) onChangeSeoTitle(s.seoTitle);
      if (s.seoDescription) onChangeSeoDescription(s.seoDescription);
      if (s.googleProductCategory) onChangeGoogleCategory(s.googleProductCategory);
      if (s.keywords?.length) {
        const frameTags = tagsText
          .split(",")
          .map((t) => t.trim())
          .filter((t) => isFrameMetaTag(t));
        const merged = Array.from(new Set([...s.keywords, ...keywordsList, ...frameTags]));
        onChangeKeywordsText(merged.join(", "));
      }
      if (s.blurb && onChangeBlurb && !blurb?.trim()) {
        onChangeBlurb(s.blurb);
      }

      toast.push(
        data.source?.startsWith("ai:")
          ? `AI Copilot (${data.source.replace("ai:", "").toUpperCase()}) generated SEO title, description & keywords.`
          : "Smart Plusmark SEO template applied. Save product to publish.",
        "success"
      );
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not generate SEO details.", "error");
    } finally {
      setSuggesting(false);
    }
  };

  const titleLen = audit.resolvedTitle.length;
  const descLen = audit.resolvedDescription.length;
  const cleanOrigin = SITE_URL.replace(/\/$/, "");
  const canonicalUrl = `${cleanOrigin}${slug ? productPath(slug) : "/product/product-slug"}`;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Score & AI Suggest Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--pm-paper-soft)]/70 p-4">
        <div className="flex items-center gap-3">
          <div
            className={classNames(
              "flex size-12 shrink-0 items-center justify-center rounded-2xl font-display text-body font-extrabold tabular-nums",
              audit.score >= 85
                ? "bg-success/15 text-success"
                : audit.score >= 60
                  ? "bg-amber-100 text-amber-900"
                  : "bg-red-100 text-danger"
            )}
          >
            {audit.score}
          </div>
          <div>
            <p className="text-body-sm font-bold text-ink">
              SEO Score: {audit.score}/100 ({audit.grade})
            </p>
            <p className="text-caption text-muted">
              {audit.checks.filter((c) => c.passed).length} of {audit.checks.length} search &amp; Merchant checks passed
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          loading={suggesting}
          disabled={suggesting}
          onClick={() => void suggestWithCopilot()}
          className="h-9 rounded-full px-4"
        >
          <Sparkles className="size-3.5" aria-hidden />
          {suggesting ? "Generating SEO…" : "Suggest SEO with AI Copilot"}
        </Button>
      </div>

      {/* Live Google SERP Preview */}
      <div className="rounded-2xl bg-surface p-4 shadow-2xs ring-1 ring-line/60">
        <p className="mb-2 flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">
          <Globe className="size-3.5 text-primary" aria-hidden />
          Google Search Preview
        </p>
        <div className="max-w-2xl rounded-xl bg-page p-3.5">
          <p className="truncate text-[0.75rem] text-muted">{canonicalUrl}</p>
          <p className="mt-0.5 line-clamp-1 font-sans text-[1.0625rem] font-medium text-[#1a0dab]">
            {audit.resolvedTitle}
          </p>
          <p className="mt-1 line-clamp-2 text-[0.8125rem] leading-snug text-[#4d5156]">
            {audit.resolvedDescription || "Add a crisp 130–160 character meta description highlighting surface, sizes, and pan-India delivery."}
          </p>
        </div>
      </div>

      {/* Editable SEO Fields */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="flex items-center justify-between text-caption font-semibold text-ink">
            <span>Google SEO Title</span>
            <span className={classNames("tabular text-[0.6875rem]", titleLen >= 35 && titleLen <= 68 ? "text-success" : "text-amber-700")}>
              {titleLen} / 65 chars ideal
            </span>
          </span>
          <input
            value={seoTitle}
            onChange={(e) => onChangeSeoTitle(e.target.value)}
            placeholder={`${name || "Product Name"} (2 x 3 ft to 8 x 4 ft) | Plusmark`}
            maxLength={110}
            className="h-10 rounded-xl border border-line-strong bg-page px-3 text-body-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="flex items-center justify-between text-caption font-semibold text-ink">
            <span>Google Meta Description</span>
            <span className={classNames("tabular text-[0.6875rem]", descLen >= 110 && descLen <= 168 ? "text-success" : "text-amber-700")}>
              {descLen} / 160 chars ideal
            </span>
          </span>
          <textarea
            rows={3}
            value={seoDescription}
            onChange={(e) => onChangeSeoDescription(e.target.value)}
            placeholder="Buy direct from Plusmark Ahmedabad. Highlight surface finish, frame series, available sizes, GST invoice & pan-India delivery…"
            maxLength={240}
            className="w-full rounded-xl border border-line-strong bg-page p-3 text-body-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="flex items-center justify-between text-caption font-semibold text-ink">
            <span>Search Keywords &amp; Focus Tags (comma separated)</span>
            <span className="tabular text-[0.6875rem] text-muted">{keywordsList.length} keywords</span>
          </span>
          <textarea
            rows={2}
            value={tagsText}
            onChange={(e) => onChangeKeywordsText(e.target.value)}
            placeholder="whiteboard 3x4 price, magnetic whiteboard, school writing board ahmedabad, aluminium frame board…"
            className="w-full rounded-xl border border-line-strong bg-page p-3 text-caption text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-ink">Google Merchant Category</span>
          <input
            value={googleProductCategory}
            onChange={(e) => onChangeGoogleCategory(e.target.value)}
            placeholder="Office Supplies > Presentation Supplies > Dry-Erase Boards"
            className="h-10 rounded-xl border border-line-strong bg-page px-3 text-caption text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-ink">GTIN / EAN Barcode (Optional)</span>
          <input
            value={gtin}
            onChange={(e) => onChangeGtin(e.target.value)}
            placeholder="Leave empty if manufacturer MPN/SKU only"
            className="h-10 rounded-xl border border-line-strong bg-page px-3 text-caption text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />
        </label>
      </div>

      {/* Checklist Grid */}
      <div className="rounded-2xl bg-subtle/40 p-4">
        <p className="mb-2.5 text-caption font-bold text-ink">SEO Optimization Checklist</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {audit.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2 rounded-xl bg-surface p-2.5 text-caption">
              {c.passed ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {c.label} <span className="text-muted">({c.points}/{c.maxPoints})</span>
                </p>
                {!c.passed && <p className="mt-0.5 text-[0.6875rem] text-muted">{c.tip}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Google Merchant Center Ready Data & One-Click Copy */}
      <div className="rounded-2xl border border-line/80 bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="size-4 text-primary" aria-hidden />
            <div>
              <h4 className="text-body-sm font-bold text-ink">Google Merchant Center Data</h4>
              <p className="text-[0.6875rem] text-muted">Copy individual fields or a ready TSV row for Google Sheets / Merchant Center.</p>
            </div>
          </div>
          {pricedVariants.length > 1 && (
            <select
              value={selectedVarIdx < pricedVariants.length ? selectedVarIdx : 0}
              onChange={(e) => setSelectedVarIdx(Number(e.target.value))}
              aria-label="Choose variant for Google Merchant preview"
              className="h-8 rounded-full border border-line-strong bg-page px-3 text-caption font-medium text-ink"
            >
              {pricedVariants.map((v, idx) => (
                <option key={v.id || idx} value={idx}>
                  {v.title} · ₹{v.priceInr}
                </option>
              ))}
            </select>
          )}
        </div>

        {merchantRow ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void copyText("tsv-row", merchantRowsToTsv([merchantRow]), "Merchant Header + TSV Row")}
                className="h-8 rounded-full px-3.5 text-caption"
              >
                {copiedKey === "tsv-row" ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                Copy GMC TSV (with headers)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  void copyText(
                    "tsv-only",
                    MERCHANT_FEED_COLUMNS.map((c) => merchantRow[c]).join("\t"),
                    "GMC Row values"
                  )
                }
                className="h-8 rounded-full px-3.5 text-caption"
              >
                <Copy className="size-3.5" aria-hidden />
                Copy row only
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void copyText("json-row", JSON.stringify(merchantRow, null, 2), "GMC JSON")}
                className="h-8 rounded-full px-3.5 text-caption"
              >
                <Copy className="size-3.5" aria-hidden />
                Copy JSON
              </Button>
              <a
                href={`${cleanOrigin}/merchant-feed.xml`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-[0.75rem] font-medium text-primary hover:underline"
              >
                Live XML Feed
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["id (SKU)", merchantRow.id],
                  ["title", merchantRow.title],
                  ["link", merchantRow.link],
                  ["image_link", merchantRow.image_link],
                  ["price", merchantRow.price],
                  ["sale_price", merchantRow.sale_price || "—"],
                  ["availability", merchantRow.availability],
                  ["mpn / brand", `${merchantRow.mpn} · ${merchantRow.brand}`],
                  ["google_product_category", merchantRow.google_product_category],
                  ["product_type", merchantRow.product_type],
                  ["size / color", [merchantRow.size, merchantRow.color].filter(Boolean).join(" · ") || "—"],
                  ["description", merchantRow.description]
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="flex items-start justify-between gap-2 rounded-xl bg-subtle/40 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
                    <p className="mt-0.5 line-clamp-2 break-all text-caption font-medium text-ink">{val}</p>
                  </div>
                  {val && val !== "—" && (
                    <button
                      type="button"
                      onClick={() => void copyText(label, val, label)}
                      aria-label={`Copy ${label}`}
                      className="shrink-0 rounded-full bg-surface p-1.5 text-muted transition-colors hover:text-ink"
                    >
                      {copiedKey === label ? <Check className="size-3 text-success" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="rounded-xl bg-subtle/50 p-3 text-caption text-muted">
            Add at least one fixed INR price to generate Google Merchant Center feed data (Google Shopping requires an explicit INR price).
          </p>
        )}
      </div>
    </div>
  );
}
