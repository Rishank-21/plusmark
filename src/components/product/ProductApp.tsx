"use client";

import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Copy, MessageCircle, Ruler, Star, Ticket } from "lucide-react";
import { BoughtTogetherBundle } from "@/components/product/BoughtTogetherBundle";
import { Gallery } from "@/components/product/Gallery";
import { MarketplaceChips } from "@/components/product/MarketplaceChips";
import { Amount, DeliveryLocationLine, PincodeModal, PurchasePanel } from "@/components/product/PurchasePanel";
import { ProductDetailSections, ProductSizeGuideTable } from "@/components/product/ProductDetailSections";
import { ProductReviews } from "@/components/product/ProductReviews";
import { PersonalizedShelf } from "@/components/commerce/PersonalizedShelf";
import { ProductStory, resolveStoryPanels } from "@/components/product/ProductStory";
import { RelatedProducts } from "@/components/product/RelatedProducts";
import { Modal } from "@/components/ui/Modal";
import { Breadcrumbs } from "@/components/ui/Nav";
import { SizeSelector } from "@/components/commerce/SizeSelector";
import { fetchRelationsBrowser, type BrowserProductRelations } from "@/lib/backend/browser-catalog";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import {
  FRAME_TIER_OPTIONS,
  bestMatchingVariantForFrame,
  brand,
  categories,
  frameSiblingsFor,
  getProduct,
  isStorefrontListed,
  getSeries,
  matchingVariantForSize,
  resolveProductAPlus,
  skuForVariant
} from "@/lib/catalog";
import { DEMO_PRICING_ENABLED, GST_INCLUSIVE_LABEL, PRICES_INCLUDE_GST, STORAGE_KEYS } from "@/lib/config";
import { computeDiscountPercent } from "@/lib/discount";
import { formatInr, variantLabel, classNames } from "@/lib/format";
import { productColours, swatchHexForColour } from "@/lib/product-colours";
import { productPath, type ProductExploreLink } from "@/lib/product-urls";
import { isCloudinaryPublicId, videoPoster, videoUrl } from "@/lib/media";
import { trackStoreEvent } from "@/lib/analytics";
import { setBuyNowItem } from "@/lib/buy-now";
import { buildProductDetailContent } from "@/lib/product-details";
import { isProductReviewsVisible } from "@/lib/storefront-flags";
import { readJson, writeJson } from "@/lib/storage";
import { couponBenefitShort, useCouponCopy, useOfferSummary } from "@/lib/use-offer-summary";
import { useCart } from "@/state/cart";
import { useRecentlyViewed } from "@/state/recently-viewed";
import { useToast } from "@/state/toast";
import type { Product, Variant } from "@/types";

type DetailSectionId = "details" | "delivery" | "care" | "compare" | "companions";

/** Set a badge only when a real merchandising flag exists for the product. */
const PRODUCT_BADGES: Record<string, { label: string; context?: string }> = {};

/** A factual purchase line, e.g. a verified dispatch volume. Empty until supplied. */
const PRODUCT_SOCIAL_PROOF: Record<string, string> = {};

const FRAME_SWATCH_STYLES: Record<string, { border: string; fill: string; corner: string }> = {
  "metallic-premium": { border: "#475569", fill: "#e2e8f0", corner: "#b91c1c" },
  "eco-premium": { border: "#64748b", fill: "#f1f5f9", corner: "#334155" },
  "deluxe-standard": { border: "#94a3b8", fill: "#f8fafc", corner: "#94a3b8" },
  "eco-regular": { border: "#94a3b8", fill: "#ffffff", corner: "#1e293b" },
  default: { border: "#64748b", fill: "#f8fafc", corner: "#334155" }
};

interface FrameChoiceItem {
  sibling: Product;
  seriesKey: string;
  frameTitle: string;
  target: Variant;
  exactSize: boolean;
  isCurrent: boolean;
}

/** Shared frame-grade pill switcher placed below the gallery on mobile and below size pills on desktop. */
function FrameSwitcher({
  choices,
  seriesName,
  colour,
  className,
  compact = false
}: {
  choices: FrameChoiceItem[];
  seriesName?: string | null;
  colour: string | null;
  className?: string;
  compact?: boolean;
}) {
  if (choices.length <= 1) return null;
  return (
    <div className={className} aria-label="Switch frame style">
      <p className={compact ? "pb-1.5 text-caption" : "pb-2 text-body-sm"}>
        <span className="font-medium text-ink">Frame</span>
        {seriesName && <span className="text-muted"> · {seriesName}</span>}
      </p>
      <div className={compact ? "flex flex-wrap gap-1.5" : "flex flex-wrap gap-2"}>
        {choices.map((choice) => {
          const qs = new URLSearchParams();
          qs.set("size", choice.target.size.label);
          if (colour) qs.set("colour", colour);
          const href = `${productPath(choice.sibling)}?${qs.toString()}`;
          const swatch = FRAME_SWATCH_STYLES[choice.seriesKey] ?? FRAME_SWATCH_STYLES.default;

          const chipContent = (
            <>
              <span
                className="relative inline-flex size-3 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
                style={{
                  borderColor: swatch.border,
                  backgroundColor: swatch.fill
                }}
                aria-hidden
              >
                <span
                  className="absolute -right-[2px] -top-[2px] size-1.5 rounded-[1px]"
                  style={{ backgroundColor: swatch.corner }}
                />
              </span>
              <span className="whitespace-nowrap">{choice.frameTitle}</span>
              {!choice.exactSize && !choice.isCurrent && (
                <span className="whitespace-nowrap text-[0.7rem] font-normal text-muted">
                  ({choice.target.size.label.replace(/\s*x\s*/gi, "×")})
                </span>
              )}
              {choice.isCurrent && <Check className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden />}
            </>
          );

          if (choice.isCurrent) {
            return (
              <span
                key={choice.sibling.slug}
                aria-current="true"
                className={classNames(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border-0 font-semibold",
                  compact ? "h-7 px-2.5 text-[0.75rem]" : "h-9 px-3.5 text-[0.8125rem]"
                )}
                style={{
                  backgroundColor: "var(--pm-paper-tint)",
                  color: "var(--pm-paper-ink)"
                }}
              >
                {chipContent}
              </span>
            );
          }

          return (
            <Link
              key={choice.sibling.slug}
              href={href}
              prefetch={false}
              className={classNames(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border-0 bg-subtle/70 font-medium text-ink transition-colors hover:bg-[var(--pm-paper-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                compact ? "h-7 px-2.5 text-[0.75rem]" : "h-9 px-3.5 text-[0.8125rem]"
              )}
            >
              {chipContent}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function defaultVariantIdFor(product: Product): string | null {
  const single = product.variants.filter((item) => (item.packQty ?? 1) === 1);
  return (
    single.find((item) => item.available && item.priceInr !== null)?.id ??
    single.find((item) => item.available)?.id ??
    (single.length === 1 ? single[0].id : null)
  );
}

export function ProductApp({
  product: initialProduct,
  related: initialRelated,
  boughtTogether: initialBoughtTogether = [],
  siblings: initialSiblings = [],
  comparison,
  exploreLinks = [],
  companions
}: {
  product: Product;
  related: Product[];
  boughtTogether?: Product[];
  siblings?: Product[];
  comparison?: ReactNode;
  exploreLinks?: ProductExploreLink[];
  companions?: ReactNode;
}) {
  const rev = useCatalogRevision();
  const product = useMemo(
    () => (rev > 0 ? getProduct(initialProduct.slug) ?? initialProduct : initialProduct),
    [rev, initialProduct]
  );
  const { recordView } = useRecentlyViewed();
  const [liveRelations, setLiveRelations] = useState<BrowserProductRelations | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchRelationsBrowser(product.slug, 5).then((rel) => {
      if (!cancelled && rel) setLiveRelations(rel);
    });
    return () => {
      cancelled = true;
    };
  }, [product.slug]);

  const related = useMemo(() => {
    if (liveRelations && liveRelations.alsoBought.length > 0) {
      const resolved = liveRelations.alsoBought
        .map((s) => getProduct(s))
        .filter((p): p is Product => Boolean(p && p.slug !== product.slug && isStorefrontListed(p)));
      if (resolved.length > 0) return resolved;
    }
    return (rev > 0 ? initialRelated.map((p) => getProduct(p.slug) ?? p) : initialRelated).filter(isStorefrontListed);
  }, [liveRelations, rev, initialRelated, product.slug]);

  const boughtTogether = useMemo(() => {
    if (liveRelations && liveRelations.boughtTogether.length > 0) {
      return liveRelations.boughtTogether
        .map((s) => getProduct(s))
        .filter((p): p is Product => Boolean(p && p.slug !== product.slug && isStorefrontListed(p)));
    }
    return (rev > 0 ? initialBoughtTogether.map((p) => getProduct(p.slug) ?? p) : initialBoughtTogether).filter(
      isStorefrontListed
    );
  }, [liveRelations, rev, initialBoughtTogether, product.slug]);

  const siblings = useMemo(
    () => (rev > 0 ? frameSiblingsFor(product) : initialSiblings).filter(isStorefrontListed),
    [rev, product, initialSiblings]
  );
  const colours = useMemo(
    () => productColours(product.slug, product.colours),
    [product.slug, product.colours]
  );
  const [variantId, setVariantId] = useState<string | null>(() => defaultVariantIdFor(product));
  const [colour, setColour] = useState<string | null>(() => colours[0] ?? null);

  useEffect(() => {
    recordView(product.slug);
    trackStoreEvent({ eventType: "product_view", productSlug: product.slug });
  }, [product.slug, recordView]);

  // Respect ?size= and ?colour= deep-links (from Size hubs, Colour hubs, and Google Merchant Feed)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const qs = new URLSearchParams(window.location.search);
    const reqSize = (qs.get("size") ?? "").trim().toLowerCase();
    if (reqSize) {
      const cleanReq = reqSize.replace(/\s*\/\s*single$/i, "").trim();
      const matched =
        product.variants.find((v) => v.size.label.trim().toLowerCase() === reqSize) ??
        product.variants.find(
          (v) => v.size.label.replace(/\s*\/\s*single$/i, "").trim().toLowerCase() === cleanReq
        );
      if (matched) setVariantId(matched.id);
    }
    const reqColour = (qs.get("colour") ?? qs.get("color") ?? "").trim().toLowerCase();
    if (reqColour && colours.length > 0) {
      const matchedCol =
        colours.find((c) => c.toLowerCase() === reqColour) ??
        colours.find((c) => c.toLowerCase().includes(reqColour));
      if (matchedCol) setColour(matchedCol);
    }
  }, [product.slug, product.variants, colours]);
  const [sizeError, setSizeError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [pincode, setPincode] = useState("");
  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [pincodeDraft, setPincodeDraft] = useState("");
  const [pincodeError, setPincodeError] = useState("");
  const [activeSection, setActiveSection] = useState<DetailSectionId | null>(null);
  const [reviewSummary, setReviewSummary] = useState<{ count: number; average: number } | null>(null);
  const [leadOverflows, setLeadOverflows] = useState(false);
  const { copiedCode, copyCoupon } = useCouponCopy();
  const { leadCoupon, freeShippingThreshold } = useOfferSummary();
  const sizeRef = useRef<HTMLDivElement>(null);
  const leadRef = useRef<HTMLParagraphElement>(null);
  const menuPanelId = useId();
  const cart = useCart();
  const toast = useToast();
  const router = useRouter();

  const singlePack = product.variants.filter((item) => (item.packQty ?? 1) === 1);
  const selectable = singlePack.length > 0 ? singlePack : product.variants;
  const variant: Variant | null =
    product.variants.find((item) => item.id === variantId) ??
    product.variants.find((item) => item.id === defaultVariantIdFor(product)) ??
    product.variants[0] ??
    null;
  const selectedSizeBase = variant
    ? selectable.find((item) => item.size.label === variant.size.label) ?? variant
    : null;
  const category = categories.find((item) => item.id === product.categoryId);
  const showReviews = isProductReviewsVisible(product.slug);
  const activeFrameSeries = getSeries(product.frameSeries ?? product.seriesId);
  const badge = PRODUCT_BADGES[product.slug];
  const socialProof = PRODUCT_SOCIAL_PROOF[product.slug];
  const activeSku = skuForVariant(variant, colour);

  const detailContent = useMemo(
    () => buildProductDetailContent(product, variant),
    [product, variant]
  );
  const leadCopy = detailContent.description[0] ?? product.blurb?.trim() ?? "";
  const constructSummary = [product.surface, product.frame]
    .map((item) => item?.trim())
    .filter(Boolean)
    .join(" · ");
  const cleanBlurb = product.blurb
    ?.trim()
    .replace(new RegExp(`^${product.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[:\\-–—]\\s*`, "i"), "");
  const subtitle = cleanBlurb || constructSummary || category?.name || "";

  const prices = selectable
    .filter((item) => item.priceMode !== "on_request")
    .map((item) => item.priceInr)
    .filter((value): value is number => value !== null);
  const allVariantsOnRequest =
    product.enquiryOnly ||
    !DEMO_PRICING_ENABLED ||
    product.variants.every((item) => item.priceInr === null || item.priceMode === "on_request");
  const isVariantOnRequest =
    allVariantsOnRequest ||
    (variant !== null && (variant.priceInr === null || variant.priceMode === "on_request"));
  const price = isVariantOnRequest ? null : (variant?.priceInr ?? (prices.length ? Math.min(...prices) : null));
  const mrp = isVariantOnRequest ? null : (variant?.compareAtInr ?? null);
  const discount = computeDiscountPercent(price, mrp);
  const visibleDiscount = discount > 0 ? discount : null;
  const savings = mrp !== null && price !== null && visibleDiscount !== null && mrp > price ? mrp - price : null;

  const frameChoices = useMemo(() => {
    if (siblings.length <= 1) return [];
    return siblings
      .map((sibling) => {
        const linkedTier = product.frameLinkTiers?.[sibling.slug];
        const tierLabel = linkedTier ? FRAME_TIER_OPTIONS.find((t) => t.id === linkedTier)?.label : null;
        const sibSeries = getSeries(linkedTier || sibling.frameSeries || sibling.seriesId);
        const match = bestMatchingVariantForFrame(sibling, variant?.size.label, variant?.packQty);
        if (!match) return null;
        return {
          sibling,
          seriesKey: linkedTier || sibling.frameSeries || sibling.seriesId || "",
          frameTitle:
            tierLabel ||
            sibling.frameLabel?.trim() ||
            sibSeries?.name ||
            sibling.frame?.trim() ||
            sibling.frameSeries ||
            sibling.name,
          target: match.variant,
          exactSize: match.exactSize,
          isCurrent: sibling.slug === product.slug
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [siblings, variant, product.slug, product.frameLinkTiers]);

  const selectVariant = (next: Variant) => {
    setVariantId(next.id);
    setSizeError(false);
  };

  const requestSize = () => {
    setSizeError(true);
    sizeRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    sizeRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    toast.push("Choose a size before adding this to the cart.", "error");
  };

  const addToCart = (then: "drawer" | "checkout") => {
    if (isVariantOnRequest && (allVariantsOnRequest || variant !== null)) {
      toast.push("This configuration is quoted on request. Use WhatsApp or send an enquiry.", "info");
      return;
    }
    if (!variant) {
      requestSize();
      return;
    }
    if (then === "checkout") {
      const buyNow = setBuyNowItem({ productId: product.slug, variantId: variant.id, colour, quantity });
      if (!buyNow.ok) {
        toast.push(buyNow.message, "error");
        return;
      }
      router.push("/checkout?mode=buy-now");
      return;
    }
    const result = cart.add({ productId: product.slug, variantId: variant.id, colour, quantity });
    if (!result.ok) {
      toast.push(result.message, "error");
      return;
    }
    toast.push(result.message, "success");
  };

  const openPincode = () => {
    setPincodeDraft(pincode);
    setPincodeError("");
    setPincodeOpen(true);
  };

  const savePincode = (event: React.FormEvent) => {
    event.preventDefault();
    const value = pincodeDraft.trim();
    if (!/^\d{6}$/.test(value)) {
      setPincodeError("Enter a 6-digit PIN code.");
      return;
    }
    setPincode(value);
    writeJson(STORAGE_KEYS.pincode, value);
    setPincodeOpen(false);
    toast.push("Delivery PIN code saved for this browser.", "info");
  };

  const toggleSection = (id: DetailSectionId) => {
    setActiveSection((prev) => (prev === id ? null : id));
  };

  const openSectionAndScroll = (id: DetailSectionId) => {
    setActiveSection(id);
    window.setTimeout(() => {
      document.getElementById("pdp-details-menu")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  };

  useEffect(() => {
    setPincode(readJson<string>(STORAGE_KEYS.pincode, ""));
  }, []);

  useEffect(() => {
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const requestedSize = params?.get("size")?.trim() ?? "";
    const requestedPack = Number(params?.get("pack") ?? "1") || 1;
    const requestedColour = params?.get("colour")?.trim() ?? "";

    const matchedVariant = requestedSize
      ? matchingVariantForSize(product, requestedSize, requestedPack)
      : null;

    setVariantId(matchedVariant?.id ?? defaultVariantIdFor(product));

    const matchedColour = requestedColour
      ? colours.find((c) => c.toLowerCase() === requestedColour.toLowerCase()) ?? colours[0] ?? null
      : colours[0] ?? null;
    setColour(matchedColour);

    setSizeError(false);
    setQuantity(1);
    setActiveSection(null);
  }, [product, colours]);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash;
      const hashMap: Record<string, DetailSectionId> = {
        "#product-details": "details",
        "#care-delivery": "care",
        "#shipping-gst": "delivery",
        "#compare-similar": "compare"
      };
      const target = hashMap[hash];
      if (target) setActiveSection(target);
      else if (hash === "#customer-reviews" || hash === "#product-story") {
        document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const storyMedia = useMemo(
    () => resolveProductAPlus(product, variant),
    [product, variant]
  );

  useEffect(() => {
    const el = leadRef.current;
    if (!el) {
      setLeadOverflows(false);
      return;
    }
    const measure = () => {
      setLeadOverflows(el.scrollHeight > el.clientHeight + 2);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [leadCopy]);

  const hasShowcase = useMemo(
    () => resolveStoryPanels(product.slug, product.name, storyMedia).length > 0,
    [product.slug, product.name, storyMedia]
  );

  const horizontalSections: { id: DetailSectionId; label: string; trailing?: ReactNode }[] = [
    { id: "details", label: "Product Details & Specifications" },
    { id: "delivery", label: "Delivery, Pickup & GST" },
    { id: "care", label: "Installation & Care" },
    ...(comparison ? [{ id: "compare" as const, label: "Compare Similar" }] : []),
    ...(companions ? [{ id: "companions" as const, label: "Completes the Setup" }] : [])
  ];

  const detailPanels: Record<DetailSectionId, ReactNode> = {
    details: (
      <ProductDetailSections
        product={product}
        selectedVariant={variant}
        onOpenSizeGuide={() => setSizeGuideOpen(true)}
        layout="wide"
      />
    ),
    delivery: (
      <div className="grid gap-5 text-body-sm sm:gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="flex flex-col gap-3">
          <DeliveryLocationLine pincode={pincode} onOpen={openPincode} />
          <p className="leading-relaxed text-muted">
            <strong className="font-semibold text-ink">Pan-India dispatch:</strong> Transport method and delivery
            estimate are confirmed against your PIN code when the invoice is raised.{" "}
            <Link href="/policies/shipping" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              Shipping details
            </Link>
          </p>
          <p className="leading-relaxed text-muted">
            <strong className="font-semibold text-ink">Free Ahmedabad pickup:</strong> Collect your order directly
            from our Narolgam works with zero transport charge.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="leading-relaxed text-muted">
            <strong className="font-semibold text-ink">GST invoice with HSN:</strong> Raised on every order
            {product.hsnCode ? ` (HSN ${product.hsnCode})` : ""}. Eligible businesses can claim input tax credit.
          </p>
          <p className="leading-relaxed text-muted">
            <strong className="font-semibold text-ink">Retail & bulk pricing:</strong> Order a single board online
            or request institutional bulk rates via{" "}
            <Link href={`/contact?product=${encodeURIComponent(product.slug)}`} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              the order desk
            </Link>
            .
          </p>
        </div>
      </div>
    ),
    care: (
      <div className="grid gap-5 text-body-sm leading-relaxed text-muted sm:gap-6 lg:grid-cols-3 lg:gap-10">
        <div>
          <h3 className="pb-1.5 text-body-sm font-semibold text-ink">Wall mounting</h3>
          <p>
            Boards up to 4 × 3 ft mount cleanly with standard anchors and a level; larger spans should be fixed
            into studs or with two fixings per edge using the frame channel.
          </p>
        </div>
        <div>
          <h3 className="pb-1.5 text-body-sm font-semibold text-ink">Surface care</h3>
          <p>
            Wipe dry-erase boards with a dry eraser first, then a soft cloth. Avoid solvent cleaners on printed
            faces. Chalk boards wipe with a damp cloth; let dry before reuse.
          </p>
        </div>
        <div>
          <h3 className="pb-1.5 text-body-sm font-semibold text-ink">Custom layouts</h3>
          <p>
            Non-standard dimensions, split notice/marker panels, ruled grids and double-sided builds are
            manufactured to order after price confirmation.
          </p>
        </div>
      </div>
    ),
    compare: comparison ?? null,
    companions: companions ?? null
  };

  return (
    <>
      <div className="product-page-shell overflow-x-clip">
        <div className="pm-shell py-2 lg:py-4">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: category?.name ?? "Shop", href: `/shop/${category?.slug ?? ""}` },
              { label: product.name }
            ]}
          />
        </div>

        <div className="pm-shell pb-8 lg:pb-12">
          <div
            id="pdp-main"
            className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.22fr)_minmax(21rem,28rem)] lg:items-start lg:gap-10 xl:gap-12"
          >
            <div className="min-w-0 lg:sticky lg:top-[calc(var(--pm-header-h)+1.25rem)] lg:self-start">
              <Gallery
                key={product.slug}
                product={product}
                selectedVariant={variant}
                selectedColour={colour}
              />
              {frameChoices.length > 1 && (
                <FrameSwitcher
                  choices={frameChoices}
                  seriesName={activeFrameSeries?.name}
                  colour={colour}
                  compact
                  className="pt-3 lg:hidden"
                />
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <h1 className="font-display text-[1.5rem] font-bold leading-[1.2] tracking-[-0.015em] text-ink sm:text-[1.75rem]">
                  {product.name}
                </h1>
                {subtitle && (
                  <p className="line-clamp-2 text-body-sm leading-snug text-muted">{subtitle}</p>
                )}
                {showReviews && reviewSummary && reviewSummary.count > 0 && (
                  <a
                    href="#customer-reviews"
                    className="mt-0.5 inline-flex w-fit items-center gap-1.5 text-caption font-medium text-ink transition-colors hover:text-muted"
                  >
                    <RatingStars rating={reviewSummary.average} />
                    <span className="tabular font-semibold">{reviewSummary.average.toFixed(1)}</span>
                    <span className="text-muted">({reviewSummary.count})</span>
                  </a>
                )}
              </div>

              {badge && (
                <p className="flex flex-wrap items-center gap-2 text-body-sm text-muted">
                  <span className="rounded-sm bg-danger px-2 py-0.5 text-caption font-semibold text-onprimary">{badge.label}</span>
                  <span>
                    in <span className="text-primary-strong">{badge.context ?? category?.name ?? "Plusmark boards"}</span>
                  </span>
                </p>
              )}

              {socialProof && <p className="text-body-sm text-ink">{socialProof}</p>}

              <div id="pdp-price-anchor" className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  {!variant && price !== null && <span className="text-body-sm text-muted">From</span>}
                  {price !== null ? (
                    <Amount value={price} size="lg" />
                  ) : (
                    <span className="font-display text-[1.375rem] font-bold text-ink">Price on request</span>
                  )}
                  {price !== null && (
                    <span className="text-caption font-medium text-muted sm:text-body-sm">
                      {PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"}
                    </span>
                  )}
                  {mrp !== null && price !== null && visibleDiscount !== null && (
                    <span className="inline-flex items-center rounded-full bg-danger px-2.5 py-0.5 text-[0.75rem] font-bold tracking-wide text-onprimary tabular-nums">
                      {visibleDiscount}% OFF
                    </span>
                  )}
                </div>
                {mrp !== null && price !== null && visibleDiscount !== null && (
                  <p className="flex flex-wrap items-center gap-x-1.5 text-caption sm:text-body-sm">
                    <span className="text-muted">
                      M.R.P. <span className="tabular line-through">{formatInr(mrp)}</span>
                    </span>
                    {savings !== null && savings >= 1 && (
                      <span className="tabular font-semibold text-success">
                        · Save {formatInr(savings)}
                      </span>
                    )}
                  </p>
                )}
                {isVariantOnRequest && (
                  <p className="text-caption text-muted">
                    Quoted for your size & quantity · Custom sizes available
                  </p>
                )}
                <MarketplaceChips
                  amazonUrl={product.amazonUrl}
                  amazonPriceInr={product.amazonPriceInr}
                  flipkartUrl={product.flipkartUrl}
                  flipkartPriceInr={product.flipkartPriceInr}
                />

                {!isVariantOnRequest && price !== null && (leadCoupon || freeShippingThreshold !== null) && (() => {
                  const lineSubtotal = price * quantity;
                  const couponMin = leadCoupon?.minimumOrderInr ?? 0;
                  const couponUnlocked = leadCoupon ? lineSubtotal >= couponMin : false;
                  const shippingUnlocked =
                    freeShippingThreshold === 0 ||
                    (freeShippingThreshold !== null && freeShippingThreshold > 0 && lineSubtotal >= freeShippingThreshold);
                  const copiedVoucher = Boolean(leadCoupon && copiedCode === leadCoupon.code);

                  return (
                    <div
                      className="pm-paper-slip mt-1.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        {leadCoupon && (
                          <p className="flex items-center gap-1.5 text-[0.75rem] font-semibold leading-snug">
                            <Ticket className="size-3.5 shrink-0" style={{ color: "var(--pm-paper-accent)" }} aria-hidden />
                            <span className="truncate">
                              {couponUnlocked
                                ? `${couponBenefitShort(leadCoupon)} unlocked with ${leadCoupon.code}`
                                : `Save ${couponBenefitShort(leadCoupon)} on orders above ${formatInr(couponMin)}`}
                            </span>
                          </p>
                        )}
                        <p className="text-[0.6875rem] leading-snug opacity-80">
                          {shippingUnlocked
                            ? "Free Pan-India Delivery & Ahmedabad pickup included"
                            : freeShippingThreshold && freeShippingThreshold > 0
                              ? `Free delivery above ${formatInr(freeShippingThreshold)} · Ahmedabad pickup free`
                              : "Free self-pickup at Ahmedabad Works · GST invoice included"}
                        </p>
                      </div>
                      {leadCoupon && (
                        <button
                          type="button"
                          onClick={() => void copyCoupon(leadCoupon.code, `Coupon code ${leadCoupon.code} copied — apply it in checkout.`)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border-0 px-2.5 py-1 font-mono text-[0.6875rem] font-bold tracking-wider transition-transform hover:scale-[1.02]"
                          style={{
                            backgroundColor: "var(--pm-offer-accent)",
                            color: "var(--pm-offer-on-accent)"
                          }}
                          aria-label={`Copy coupon ${leadCoupon.code}`}
                        >
                          <span>{copiedVoucher ? "COPIED" : leadCoupon.code}</span>
                          {!copiedVoucher && <Copy className="size-3" aria-hidden />}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {colours.length > 0 && (
                <div className="pt-0.5" aria-label="Select cloth colour">
                  <p className="pb-2 text-body-sm">
                    <span className="font-medium text-ink">Colour</span>
                    {colour && <span className="text-muted"> · {colour}</span>}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {colours.map((c) => {
                      const active = colour === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColour(c)}
                          aria-pressed={active}
                          className={classNames(
                            "inline-flex min-h-10 items-center gap-2 rounded-full border-0 px-3.5 py-1.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                            active
                              ? "font-semibold"
                              : "bg-subtle/60 text-ink hover:bg-[var(--pm-paper-soft)]"
                          )}
                          style={
                            active
                              ? {
                                backgroundColor: "var(--pm-paper-tint)",
                                color: "var(--pm-paper-ink)"
                              }
                              : undefined
                          }
                        >
                          <span
                            className={classNames(
                              "size-4 shrink-0 rounded-full border",
                              active ? "border-page/40" : "border-black/15"
                            )}
                            style={{ backgroundColor: swatchHexForColour(c) }}
                            aria-hidden
                          />
                          <span>{c}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div ref={sizeRef} className="scroll-mt-56 pt-1">
                <div className="flex items-center justify-between gap-3 pb-2.5">
                  <p className="text-body-sm">
                    <span className="font-medium text-ink">Select Size</span>
                    {variant && <span className="text-muted"> · {variantLabel(variant)}</span>}
                  </p>
                  {selectable.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSizeGuideOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1 text-[0.75rem] font-medium text-ink transition-colors hover:bg-hair"
                    >
                      <Ruler className="size-3.5" aria-hidden />
                      Size Guide
                    </button>
                  )}
                </div>
                <SizeSelector
                  product={product}
                  variants={selectable}
                  selectedId={selectedSizeBase?.id ?? null}
                  onSelect={selectVariant}
                  showLegend={false}
                  showHelper={false}
                />
                {frameChoices.length > 1 && (
                  <FrameSwitcher
                    choices={frameChoices}
                    seriesName={activeFrameSeries?.name}
                    colour={colour}
                    className="hidden pt-3.5 lg:block"
                  />
                )}
                {sizeError && (
                  <p role="alert" className="pt-2 text-caption font-medium text-danger">
                    Select a size so we can price and reserve the right board.
                  </p>
                )}
              </div>

              <PurchasePanel
                product={product}
                variant={variant}
                colour={colour}
                quantity={quantity}
                onQuantityChange={setQuantity}
                onAdd={() => addToCart("drawer")}
                onBuyNow={() => addToCart("checkout")}
              />

              {leadCopy && (
                <div className="flex flex-col gap-2.5 pt-1">
                  <p ref={leadRef} className="line-clamp-[10] text-body-sm leading-relaxed text-ink/90">
                    {leadCopy}
                  </p>
                  {product.highlights && product.highlights.length > 0 && (
                    <ul className="space-y-1.5 text-caption leading-relaxed text-muted">
                      {product.highlights.slice(0, 4).map((bullet, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-[0.42rem] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
                    <span>
                      {activeSku ? `SKU: ${activeSku}` : product.frame ? `Frame: ${product.frame}` : ""}
                      {product.hsnCode ? `${activeSku || product.frame ? " · " : ""}HSN ${product.hsnCode}` : ""}
                      {variant?.packageCm ? ` · Box ${/cm$/i.test(variant.packageCm.trim()) ? variant.packageCm.trim() : `${variant.packageCm.trim()} cm`}` : ""}
                      {variant?.weightKg ? ` · ${variant.weightKg} kg` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => openSectionAndScroll("details")}
                      className={classNames(
                        "font-semibold text-ink transition-colors",
                        leadOverflows
                          ? "rounded-full bg-[var(--pm-paper-tint)] px-3 py-1 text-caption text-[var(--pm-paper-ink)] hover:opacity-90"
                          : "underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                      )}
                    >
                      {leadOverflows ? "Show more" : "View product details"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <section
          id="pdp-details-menu"
          aria-label="Product specifications, delivery, care and comparisons"
          className="pm-shell scroll-mt-24 pt-2 lg:scroll-mt-32 lg:pt-4"
        >
          <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2 lg:py-3">
            {horizontalSections.map((section) => {
              const isOpen = activeSection === section.id;
              return (
                <Fragment key={section.id}>
                  <button
                    id={`pdp-tab-${section.id}`}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`${menuPanelId}-${section.id}`}
                    onClick={() => toggleSection(section.id)}
                    className={classNames(
                      "group flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3.5 text-left text-[0.9375rem] font-semibold transition-colors lg:order-1 lg:inline-flex lg:w-auto lg:shrink-0 lg:justify-start lg:gap-1.5 lg:whitespace-nowrap lg:rounded-full lg:px-4 lg:py-2 lg:text-[0.875rem]",
                      isOpen
                        ? "bg-ink text-page"
                        : "bg-subtle/50 text-ink/85 hover:bg-subtle hover:text-ink"
                    )}
                  >
                    <span className="flex items-center gap-2 lg:gap-1.5">
                      <span>{section.label}</span>
                      {section.trailing}
                    </span>
                    <ChevronDown
                      className={classNames(
                        "size-4 shrink-0 transition-transform duration-200",
                        isOpen ? "rotate-180 text-page" : "text-muted group-hover:text-ink"
                      )}
                      aria-hidden
                    />
                  </button>

                  <div
                    id={`${menuPanelId}-${section.id}`}
                    role="region"
                    aria-labelledby={`pdp-tab-${section.id}`}
                    hidden={!isOpen}
                    className="rounded-2xl bg-subtle/35 p-4 sm:p-6 lg:order-2 lg:mt-2 lg:w-full lg:basis-full"
                  >
                    {detailPanels[section.id]}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </section>

        <BoughtTogetherBundle
          mainProduct={product}
          mainVariant={variant}
          mainColour={colour}
          companions={boughtTogether}
        />

        {product.videoId && isCloudinaryPublicId(product.videoId) && (
          <section
            aria-label={`${product.name} product video`}
            className="pm-shell scroll-mt-24 pt-6 lg:scroll-mt-32 lg:pt-10"
          >
            <div className="mx-auto max-w-4xl">
              <h2 className="font-display text-h4 font-bold text-ink">Product video</h2>
              <div className="mt-3 overflow-hidden rounded-2xl bg-subtle/40 p-2 sm:p-3">
                <video
                  src={videoUrl(product.videoId)}
                  poster={videoPoster(product.videoId, { width: 1200 })}
                  controls
                  playsInline
                  preload="none"
                  className="aspect-video w-full rounded-xl bg-black object-contain"
                  aria-label={`Plusmark product demo video for ${product.name}`}
                />
              </div>
            </div>
          </section>
        )}

        {hasShowcase && (
          <section aria-label="Product showcase" className="pm-shell scroll-mt-24 pt-6 lg:scroll-mt-32 lg:pt-10">
            <ProductStory slug={product.slug} name={product.name} media={storyMedia} embedded />
          </section>
        )}

        {showReviews && (
          <ProductReviews
            productName={product.name}
            productSlug={product.slug}
            onSummaryChange={setReviewSummary}
          />
        )}

        <RelatedProducts products={related} title="You May Also Like" />
        {exploreLinks.length > 0 && (
          <section
            aria-label="Browse related categories and sizes"
            className="pm-shell overflow-hidden border-t border-line/60 py-6 lg:py-8"
          >
            <h2 className="font-display text-h4 font-bold text-ink">Browse by category, purpose &amp; size</h2>
            <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
              {exploreLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className="inline-flex max-w-full items-center rounded-full bg-subtle/75 px-3 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-[var(--pm-paper-soft)] hover:text-[var(--pm-paper-ink)]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </section>
        )}
        <PersonalizedShelf mode="recent" excludeSlug={product.slug} maxItems={8} />
      </div>

      <StickyBuyBar
        product={product}
        variant={variant}
        colour={colour}
        quantity={quantity}
        onAdd={() => addToCart("drawer")}
        onBuyNow={() => addToCart("checkout")}
      />

      <Modal
        open={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        title="Size & SKU Guide"
        description={`${product.name} — standard configurations and metric dimensions.`}
        size="lg"
      >
        <ProductSizeGuideTable
          product={product}
          selectedId={variant?.id ?? null}
          onSelect={(next) => {
            selectVariant(next);
            setSizeGuideOpen(false);
          }}
        />
      </Modal>

      <PincodeModal
        open={pincodeOpen}
        onClose={() => setPincodeOpen(false)}
        pincodeDraft={pincodeDraft}
        onDraftChange={(next) => {
          setPincodeDraft(next);
          setPincodeError("");
        }}
        pincodeError={pincodeError}
        onSubmit={savePincode}
      />
    </>
  );
}

function RatingStars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-hidden>
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(0, Math.min(1, rating - index));
        return (
          <span key={index} className="relative inline-flex size-3.5 items-center justify-center">
            <Star className="absolute size-3.5 text-hair-strong" strokeWidth={1.5} />
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="size-3.5 fill-current text-rating" strokeWidth={0} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

function StickyBuyBar({
  product,
  variant,
  colour = null,
  quantity,
  onAdd,
  onBuyNow
}: {
  product: Product;
  variant: Variant | null;
  colour?: string | null;
  quantity: number;
  onAdd: () => void;
  onBuyNow: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const prices = product.variants
    .filter((item) => (item.packQty ?? 1) === 1 && item.priceMode !== "on_request")
    .map((item) => item.priceInr)
    .filter((value): value is number => value !== null);
  const allVariantsOnRequest =
    product.enquiryOnly ||
    !DEMO_PRICING_ENABLED ||
    product.variants.every((item) => item.priceInr === null || item.priceMode === "on_request");
  const isVariantOnRequest =
    allVariantsOnRequest ||
    (variant !== null && (variant.priceInr === null || variant.priceMode === "on_request"));
  const price = isVariantOnRequest ? null : variant?.priceInr ?? (prices.length ? Math.min(...prices) : null);
  const mrp = isVariantOnRequest ? null : variant?.compareAtInr ?? null;
  const stickyDiscount = computeDiscountPercent(price, mrp);
  const optionParts = [variant ? variantLabel(variant) : null, colour || null].filter(Boolean);
  const enquiryMessage = `Hi Plusmark, I would like a quotation for ${product.name}${optionParts.length ? ` (${optionParts.join(", ")})` : ""
    }, quantity ${quantity}.`;
  const whatsappHref = `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(enquiryMessage)}`;
  const contactHref = `/contact?product=${encodeURIComponent(product.slug)}${variant ? `&size=${encodeURIComponent(variant.size.label)}` : ""
    }${colour ? `&colour=${encodeURIComponent(colour)}` : ""}&quantity=${quantity}`;

  useEffect(() => {
    const updateVisibility = () => {
      const priceEl = document.getElementById("pdp-price-anchor");
      if (priceEl) {
        const rect = priceEl.getBoundingClientRect();
        const navBottomOffset = 68;
        const priceInViewport = rect.bottom > 56 && rect.top < window.innerHeight - navBottomOffset;
        setVisible(!priceInViewport);
        return;
      }
      const buyBox = document.getElementById("buy-box");
      if (buyBox) {
        const rect = buyBox.getBoundingClientRect();
        const inView = rect.bottom > 72 && rect.top < window.innerHeight - 68;
        setVisible(!inView);
        return;
      }
      setVisible(window.scrollY > 360);
    };

    updateVisibility();
    const target = document.getElementById("pdp-price-anchor") ?? document.getElementById("buy-box");
    const observer =
      target && typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(() => updateVisibility(), { threshold: 0 })
        : null;
    if (target && observer) observer.observe(target);

    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, []);

  return (
    <div
      className={classNames(
        "fixed inset-x-0 bottom-[calc(var(--pm-nav-h)+env(safe-area-inset-bottom))] z-[210] border-t border-[var(--pm-paper-border)]/40 bg-surface/95 px-4 pt-2.5 shadow-[0_-10px_28px_-10px_rgb(var(--c-shadow)/0.16)] backdrop-blur transition-transform duration-200 lg:hidden",
        visible ? "translate-y-0" : "translate-y-full invisible pointer-events-none"
      )}
      aria-hidden={!visible}
      inert={!visible}
    >
      <div className="mx-auto flex max-w-page items-center gap-2.5 pb-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {variant && (
              <span className="truncate rounded-full bg-[var(--pm-paper-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--pm-paper-ink)]">
                {variantLabel(variant)}
              </span>
            )}
            <span className="truncate text-[0.6875rem] text-muted">
              {colour ? `${colour} · ` : ""}Qty {quantity}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="tabular font-display text-[1.125rem] font-bold leading-5 text-ink">
              {price !== null ? formatInr(price) : "Price on request"}
            </span>
            {price !== null && (
              <span className="text-[0.6875rem] font-normal text-muted">
                {PRICES_INCLUDE_GST ? GST_INCLUSIVE_LABEL : "+ GST"}
              </span>
            )}
            {stickyDiscount >= 1 && (
              <span className="inline-flex items-center rounded-full bg-danger px-1.5 py-0.5 text-[0.625rem] font-bold leading-none text-onprimary tabular-nums">
                {stickyDiscount}% OFF
              </span>
            )}
          </div>
        </div>
        {isVariantOnRequest ? (
          <>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border-0 bg-subtle px-3.5 text-[0.8125rem] font-semibold text-ink hover:bg-hair"
            >
              <MessageCircle className="size-4" aria-hidden />
              WhatsApp
            </a>
            <Link
              href={contactHref}
              prefetch={false}
              className="flex h-10 shrink-0 items-center rounded-full bg-primary px-4 text-[0.8125rem] font-semibold text-onprimary hover:bg-primary-strong"
            >
              Enquire
            </Link>
          </>
        ) : (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onAdd}
              className="h-10 shrink-0 rounded-full border-0 bg-[var(--pm-paper-soft)] px-3.5 text-[0.8125rem] font-semibold text-[var(--pm-paper-ink)] transition-opacity hover:opacity-90"
            >
              Add to cart
            </button>
            <button
              type="button"
              onClick={onBuyNow}
              className="h-10 shrink-0 rounded-full bg-primary px-4 text-[0.8125rem] font-semibold text-onprimary transition-colors hover:bg-primary-strong"
            >
              Buy Now
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
