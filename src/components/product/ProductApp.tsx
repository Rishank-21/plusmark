"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, MessageCircle, Ruler, Star } from "lucide-react";
import { Gallery } from "@/components/product/Gallery";
import { Amount, DeliveryLocationLine, PincodeModal, PurchasePanel } from "@/components/product/PurchasePanel";
import { ProductDetailSections, ProductSizeGuideTable } from "@/components/product/ProductDetailSections";
import { ProductReviews } from "@/components/product/ProductReviews";
import { ProductStory, resolveStoryPanels } from "@/components/product/ProductStory";
import { RelatedProducts } from "@/components/product/RelatedProducts";
import { Modal } from "@/components/ui/Modal";
import { Breadcrumbs } from "@/components/ui/Nav";
import { SizeSelector } from "@/components/commerce/SizeSelector";
import { brand, categories, getSeries } from "@/lib/catalog";
import { STORAGE_KEYS } from "@/lib/config";
import { computeDiscountPercent } from "@/lib/discount";
import { classNames, formatInr, variantLabel } from "@/lib/format";
import { buildProductDetailContent } from "@/lib/product-details";
import { readJson, writeJson } from "@/lib/storage";
import { useCart } from "@/state/cart";
import { useToast } from "@/state/toast";
import type { Product, Variant } from "@/types";

type DetailSectionId = "details" | "delivery" | "care" | "reviews" | "showcase" | "compare" | "companions";

/** Set a badge only when a real merchandising flag exists for the product. */
const PRODUCT_BADGES: Record<string, { label: string; context?: string }> = {};

/** A factual purchase line, e.g. a verified dispatch volume. Empty until supplied. */
const PRODUCT_SOCIAL_PROOF: Record<string, string> = {};

function defaultVariantIdFor(product: Product): string | null {
  const single = product.variants.filter((item) => (item.packQty ?? 1) === 1);
  return (
    single.find((item) => item.available && item.priceInr !== null)?.id ??
    single.find((item) => item.available)?.id ??
    (single.length === 1 ? single[0].id : null)
  );
}

export function ProductApp({
  product,
  related,
  comparison,
  companions
}: {
  product: Product;
  related: Product[];
  comparison?: ReactNode;
  companions?: ReactNode;
}) {
  const [variantId, setVariantId] = useState<string | null>(() => defaultVariantIdFor(product));
  const [sizeError, setSizeError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [pincode, setPincode] = useState("");
  const [pincodeOpen, setPincodeOpen] = useState(false);
  const [pincodeDraft, setPincodeDraft] = useState("");
  const [pincodeError, setPincodeError] = useState("");
  const [activeSection, setActiveSection] = useState<DetailSectionId | null>(null);
  const [reviewSummary, setReviewSummary] = useState<{ count: number; average: number } | null>(null);
  const sizeRef = useRef<HTMLDivElement>(null);
  const menuPanelId = useId();
  const cart = useCart();
  const toast = useToast();
  const router = useRouter();

  const selectable = product.variants.filter((item) => (item.packQty ?? 1) === 1);
  const variant: Variant | null = product.variants.find((item) => item.id === variantId) ?? null;
  const category = categories.find((item) => item.id === product.categoryId);
  const series = getSeries(product.seriesId);
  const badge = PRODUCT_BADGES[product.slug];
  const socialProof = PRODUCT_SOCIAL_PROOF[product.slug];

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
  const subtitle = constructSummary || (cleanBlurb && cleanBlurb !== leadCopy ? cleanBlurb : category?.name ?? "");

  const prices = selectable.map((item) => item.priceInr).filter((value): value is number => value !== null);
  const price = product.enquiryOnly ? null : variant?.priceInr ?? (prices.length ? Math.min(...prices) : null);
  const mrp = variant?.compareAtInr ?? null;
  const discount = computeDiscountPercent(price, mrp);
  const visibleDiscount = discount > 0 ? discount : null;
  const savings = mrp !== null && price !== null && visibleDiscount !== null && mrp > price ? mrp - price : null;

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
    if (product.enquiryOnly) {
      toast.push("This product is quoted on request. Use WhatsApp or send an enquiry.", "info");
      return;
    }
    if (!variant) {
      requestSize();
      return;
    }
    const result = cart.add({ productId: product.slug, variantId: variant.id, quantity });
    if (!result.ok) {
      toast.push(result.message, "error");
      return;
    }
    if (then === "checkout") {
      router.push("/checkout");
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
    setVariantId(defaultVariantIdFor(product));
    setSizeError(false);
    setQuantity(1);
    setActiveSection(null);
  }, [product]);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash;
      const hashMap: Record<string, DetailSectionId> = {
        "#product-details": "details",
        "#customer-reviews": "reviews",
        "#care-delivery": "care",
        "#shipping-gst": "delivery",
        "#product-story": "showcase",
        "#compare-similar": "compare"
      };
      const target = hashMap[hash];
      if (target) setActiveSection(target);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const hasShowcase = useMemo(
    () => resolveStoryPanels(product.slug, product.name, product.aPlusMedia).length > 0,
    [product.slug, product.name, product.aPlusMedia]
  );

  const horizontalSections: { id: DetailSectionId; label: string; trailing?: ReactNode }[] = [
    { id: "details", label: "Product Details & Specifications" },
    { id: "delivery", label: "Delivery, Pickup & GST" },
    { id: "care", label: "Installation & Care" },
    {
      id: "reviews",
      label: `Reviews (${reviewSummary ? reviewSummary.count : 0})`,
      trailing: reviewSummary && reviewSummary.count > 0 ? (
        <span className="inline-flex items-center gap-1 text-caption">
          <RatingStars rating={reviewSummary.average} />
          <span className="tabular font-medium text-ink">{reviewSummary.average.toFixed(1)}</span>
        </span>
      ) : undefined
    },
    ...(hasShowcase ? [{ id: "showcase" as const, label: "Product Showcase" }] : []),
    ...(comparison ? [{ id: "compare" as const, label: "Compare Similar" }] : []),
    ...(companions ? [{ id: "companions" as const, label: "Completes the Setup" }] : [])
  ];

  return (
    <>
      <div className="product-page-shell">
        <div className="pm-shell py-2 lg:py-4">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: category?.name ?? "Shop", href: `/shop/${category?.slug ?? ""}` },
              { label: product.name }
            ]}
          />
        </div>

        <div className="pm-shell pb-6 lg:pb-12">
          <div
            id="pdp-main"
            className="grid min-w-0 gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1.28fr)_minmax(21rem,28rem)] lg:items-start lg:gap-12 xl:gap-16"
          >
            <div className="min-w-0 lg:sticky lg:top-[calc(var(--pm-header-h)+1.25rem)] lg:self-start">
              <Gallery key={product.slug} product={product} />
            </div>

            <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
              <div className="flex flex-col gap-1">
                {series && (
                  <p className="text-caption font-semibold text-primary-strong">{series.name}</p>
                )}
                <h1 className="font-display text-[1.375rem] font-bold leading-[1.22] tracking-[-0.015em] text-ink sm:text-[1.75rem]">
                  {product.name}
                </h1>
                {subtitle && (
                  <p className="line-clamp-2 text-body-sm leading-snug text-muted">{subtitle}</p>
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

              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  {!variant && price !== null && <span className="text-body-sm text-muted">From</span>}
                  {price !== null ? (
                    <Amount value={price} size="lg" />
                  ) : (
                    <span className="font-display text-[1.375rem] font-bold text-ink">Price on request</span>
                  )}
                  {price !== null && (
                    <span className="text-caption font-medium text-muted sm:text-body-sm">+ GST</span>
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
                {product.enquiryOnly && (
                  <p className="text-caption text-muted">
                    Quoted for your size & quantity · Custom sizes available
                  </p>
                )}
              </div>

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
                      className="inline-flex items-center gap-1.5 text-caption font-medium text-ink transition-colors hover:text-muted"
                    >
                      <Ruler className="size-3.5" aria-hidden />
                      Size Guide
                    </button>
                  )}
                </div>
                <SizeSelector
                  product={product}
                  variants={selectable}
                  selectedId={variant?.id ?? null}
                  onSelect={selectVariant}
                  showLegend={false}
                  showHelper={false}
                />
                {sizeError && (
                  <p role="alert" className="pt-2 text-caption font-medium text-danger">
                    Select a size so we can price and reserve the right board.
                  </p>
                )}
              </div>

              <PurchasePanel
                product={product}
                variant={variant}
                quantity={quantity}
                onQuantityChange={setQuantity}
                onAdd={() => addToCart("drawer")}
                onBuyNow={() => addToCart("checkout")}
              />

              {leadCopy && (
                <div className="flex flex-col gap-2 pt-1">
                  <p className="text-body-sm leading-relaxed text-ink/90">{leadCopy}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted">
                    <span>
                      {variant ? `SKU: ${variant.sku}` : product.frame ? `Frame: ${product.frame}` : ""}
                      {product.hsnCode ? `${variant || product.frame ? " · " : ""}HSN ${product.hsnCode}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => openSectionAndScroll("details")}
                      className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                    >
                      View product details
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <section
          id="pdp-details-menu"
          aria-label="Product specifications, delivery, care, reviews and comparisons"
          className="pm-shell scroll-mt-24 border-t border-line lg:scroll-mt-32"
        >
          <div className="max-lg:-mx-md max-lg:px-md flex items-center gap-2 overflow-x-auto py-3 no-scrollbar lg:mx-0 lg:flex-wrap lg:justify-between lg:gap-x-2 lg:gap-y-1.5 lg:overflow-visible lg:px-0 lg:py-4">
            {horizontalSections.map((section) => {
              const isOpen = activeSection === section.id;
              return (
                <button
                  key={section.id}
                  id={`pdp-tab-${section.id}`}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`${menuPanelId}-${section.id}`}
                  onClick={() => toggleSection(section.id)}
                  className={classNames(
                    "group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[0.8125rem] font-semibold transition-colors lg:px-3 lg:py-1.5 lg:text-[0.875rem]",
                    isOpen
                      ? "bg-ink text-onprimary lg:bg-subtle lg:text-ink"
                      : "bg-subtle/70 text-ink/80 hover:bg-subtle hover:text-ink lg:bg-transparent lg:text-muted lg:hover:bg-subtle/50 lg:hover:text-ink"
                  )}
                >
                  <span>{section.label}</span>
                  {section.trailing}
                  <ChevronDown
                    className={classNames(
                      "size-4 transition-transform duration-200",
                      isOpen ? "rotate-180 text-current" : "text-muted group-hover:text-ink"
                    )}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>

          <div
            id={`${menuPanelId}-details`}
            role="region"
            aria-labelledby="pdp-tab-details"
            hidden={activeSection !== "details"}
            className="pb-6 pt-3 sm:pb-8 sm:pt-4 lg:pb-10"
          >
            <ProductDetailSections
              product={product}
              selectedVariant={variant}
              onOpenSizeGuide={() => setSizeGuideOpen(true)}
              layout="wide"
            />
          </div>

          <div
            id={`${menuPanelId}-delivery`}
            role="region"
            aria-labelledby="pdp-tab-delivery"
            hidden={activeSection !== "delivery"}
            className="pb-6 pt-3 sm:pb-8 sm:pt-4 lg:pb-10"
          >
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
          </div>

          <div
            id={`${menuPanelId}-care`}
            role="region"
            aria-labelledby="pdp-tab-care"
            hidden={activeSection !== "care"}
            className="pb-8 pt-4 lg:pb-10"
          >
            <div className="grid gap-6 text-body-sm leading-relaxed text-muted lg:grid-cols-3 lg:gap-10">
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
          </div>

          <div
            id={`${menuPanelId}-reviews`}
            role="region"
            aria-labelledby="pdp-tab-reviews"
            hidden={activeSection !== "reviews"}
            className="pb-8 pt-4 lg:pb-10"
          >
            <ProductReviews
              productName={product.name}
              productSlug={product.slug}
              onSummaryChange={setReviewSummary}
              embedded
              embeddedLayout="wide"
            />
          </div>

          {hasShowcase && (
            <div
              id={`${menuPanelId}-showcase`}
              role="region"
              aria-labelledby="pdp-tab-showcase"
              hidden={activeSection !== "showcase"}
              className="pb-8 pt-4 lg:pb-10"
            >
              <ProductStory slug={product.slug} name={product.name} media={product.aPlusMedia} embedded />
            </div>
          )}

          {comparison && (
            <div
              id={`${menuPanelId}-compare`}
              role="region"
              aria-labelledby="pdp-tab-compare"
              hidden={activeSection !== "compare"}
              className="pb-8 pt-4 lg:pb-10"
            >
              {comparison}
            </div>
          )}

          {companions && (
            <div
              id={`${menuPanelId}-companions`}
              role="region"
              aria-labelledby="pdp-tab-companions"
              hidden={activeSection !== "companions"}
              className="pb-8 pt-4 lg:pb-10"
            >
              {companions}
            </div>
          )}
        </section>

        <RelatedProducts products={related} title="You May Also Like" />
      </div>

      <StickyBuyBar
        product={product}
        variant={variant}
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
  quantity,
  onAdd,
  onBuyNow
}: {
  product: Product;
  variant: Variant | null;
  quantity: number;
  onAdd: () => void;
  onBuyNow: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const prices = product.variants
    .filter((item) => (item.packQty ?? 1) === 1)
    .map((item) => item.priceInr)
    .filter((value): value is number => value !== null);
  const price = product.enquiryOnly ? null : variant?.priceInr ?? (prices.length ? Math.min(...prices) : null);
  const mrp = product.enquiryOnly ? null : variant?.compareAtInr ?? null;
  const stickyDiscount = computeDiscountPercent(price, mrp);
  const enquiryMessage = `Hi Plusmark, I would like a quotation for ${product.name}${variant ? ` (${variant.size.label})` : ""
    }, quantity ${quantity}.`;
  const whatsappHref = `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(enquiryMessage)}`;
  const contactHref = `/contact?product=${encodeURIComponent(product.slug)}${variant ? `&size=${encodeURIComponent(variant.size.label)}` : ""
    }&quantity=${quantity}`;

  useEffect(() => {
    const updateVisibility = () => {
      const buyBox = document.getElementById("buy-box");
      if (buyBox) {
        setVisible(buyBox.getBoundingClientRect().bottom < 72);
        return;
      }
      setVisible(window.scrollY > 720);
    };
    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, []);

  return (
    <div
      className={classNames(
        "fixed inset-x-0 bottom-[calc(var(--pm-nav-h)+env(safe-area-inset-bottom))] z-[210] border-t border-line bg-surface px-4 pt-2.5 shadow-[0_-8px_24px_-10px_rgb(var(--c-shadow)/0.14)] transition-transform duration-200 lg:hidden",
        visible ? "translate-y-0" : "translate-y-full invisible pointer-events-none"
      )}
      aria-hidden={!visible}
      inert={!visible}
    >
      <div className="mx-auto flex max-w-page items-center gap-2 pb-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.75rem] leading-4 text-muted">
            {variant ? variantLabel(variant) : "Select a size"} · Qty {quantity}
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[1rem] font-semibold leading-5 text-ink">
            <span>{price !== null ? formatInr(price) : "Price on request"}</span>
            {price !== null && <span className="text-[0.6875rem] font-normal text-muted">+ GST</span>}
            {stickyDiscount >= 1 && (
              <span className="inline-flex items-center rounded-full bg-danger px-1.5 py-0.5 text-[0.625rem] font-bold leading-none text-onprimary tabular-nums">
                {stickyDiscount}% OFF
              </span>
            )}
          </p>
        </div>
        {product.enquiryOnly ? (
          <>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-[0.8125rem] font-semibold text-ink hover:bg-subtle"
            >
              <MessageCircle className="size-4" aria-hidden />
              WhatsApp
            </a>
            <Link
              href={contactHref}
              className="flex h-10 shrink-0 items-center rounded-full bg-primary px-4 text-[0.8125rem] font-semibold text-onprimary hover:bg-primary-strong"
            >
              Enquire
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onAdd}
              className="h-10 shrink-0 rounded-full border border-line-strong bg-surface px-3.5 text-[0.8125rem] font-semibold text-ink hover:bg-subtle"
            >
              Add to cart
            </button>
            <button
              type="button"
              onClick={onBuyNow}
              className="h-10 shrink-0 rounded-full bg-primary px-4 text-[0.8125rem] font-semibold text-onprimary hover:bg-primary-strong"
            >
              Buy Now
            </button>
          </>
        )}
      </div>
    </div>
  );
}
