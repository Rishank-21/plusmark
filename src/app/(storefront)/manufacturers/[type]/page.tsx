import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { CategoryCampaignBanner } from "@/components/commerce/CategoryCampaignBanner";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  CompactFaqAccordion,
  VisualHeaderMedia,
  VisualHighlightStrip,
  VisualIconMetrics
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { posterForCategorySlug } from "@/lib/poster-library";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "@/lib/seo-cities";
import { BOARD_MANUFACTURER_TYPES, getManufacturerType, summarizeTypeCatalog } from "@/lib/seo-manufacturers";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return BOARD_MANUFACTURER_TYPES.map((t) => ({ type: t.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ type: string }>;
}): Promise<Metadata> {
  const { type: typeSlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  if (!boardType) return {};

  return pageMetadata({
    title: `${boardType.name} Manufacturer in India — Factory Direct | Plusmark`,
    path: `/manufacturers/${boardType.slug}`,
    description: `Buy ${boardType.pluralName.toLowerCase()} directly from Plusmark Ahmedabad factory. ${boardType.surfaceSpec}. Delivering to ${CITY_SUPPLY_HUBS.length} Indian cities with ${boardType.gstRateLabel} invoice (HSN ${boardType.hsnCode}).`,
    keywords: [
      `${boardType.name.toLowerCase()} manufacturer india`,
      `${boardType.name.toLowerCase()} manufacturer ahmedabad`,
      `${boardType.name.toLowerCase()} wholesale supplier`,
      `${boardType.shortLabel.toLowerCase()} factory price`,
      `plusmark ${boardType.shortLabel.toLowerCase()}`
    ]
  });
}

export default async function ManufacturerTypePage({
  params
}: {
  params: Promise<{ type: string }>;
}) {
  await ensureLiveCatalog();
  const { type: typeSlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  if (!boardType) notFound();

  const matchedProducts = products
    .filter((p) => p.published && boardType.matchesProduct(p))
    .sort(compareShowcaseProducts);
  const stats = summarizeTypeCatalog(matchedProducts);
  const leadProduct = matchedProducts.find((p) => p.media.length > 0) ?? matchedProducts[0] ?? null;
  const campaignPoster = posterForCategorySlug(boardType.categorySlug);

  const faqs = [
    {
      question: `Does Plusmark manufacture ${boardType.pluralName.toLowerCase()} in-house?`,
      answer: `Yes. Plusmark manufactures ${boardType.pluralName.toLowerCase()} at Shahwadi Gam, Narolgam, Ahmedabad (${boardType.frameSpec}) and dispatches both single retail units and institutional bulk lots pan-India.`
    },
    {
      question: `What is the starting factory-direct price for ${boardType.pluralName.toLowerCase()}?`,
      answer:
        stats.minPriceInr !== null
          ? `Online catalog models start from ${formatInr(stats.minPriceInr)}${stats.maxPriceInr !== null && stats.maxPriceInr > stats.minPriceInr ? ` up to ${formatInr(stats.maxPriceInr)}` : ""} across ${matchedProducts.length} listed product lines, excluding bulk tender discounts.`
          : `Prices depend on size, surface grade, and quantity — submit an enquiry for an immediate factory-direct quote.`
    },
    {
      question: `Which cities across India does Plusmark deliver ${boardType.shortLabel.toLowerCase()} to?`,
      answer: `Plusmark delivers to ${CITY_SUPPLY_HUBS.length} cities across India including Ahmedabad, Surat, Vadodara, Mumbai, Pune, Delhi NCR, Jaipur, Kota, Bengaluru, Hyderabad, Chennai, Kolkata, Lucknow, and Patna.`
    }
  ];

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Manufacturers", path: "/manufacturers" },
    { name: boardType.name, path: `/manufacturers/${boardType.slug}` }
  ]);
  const faqSchema = faqJsonLd(faqs);
  const itemListSchema = buildItemListJsonLd({
    name: `${boardType.pluralName} — Plusmark Manufacturer`,
    path: `/manufacturers/${boardType.slug}`,
    products: matchedProducts
  });

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      <PageHeader
        trail={[
          { label: "Home", href: "/" },
          { label: "Manufacturers", href: "/manufacturers" },
          { label: boardType.name }
        ]}
        title={`${boardType.name} Manufacturer`}
        lead={`${boardType.badge} · ${matchedProducts.length} models · Pan-India dispatch from Ahmedabad.`}
        compact
        bordered={false}
        media={
          <VisualHeaderMedia
            product={leadProduct}
            fallbackAlt={boardType.pluralName}
            badge={stats.minPriceInr !== null ? `From ${formatInr(stats.minPriceInr)}` : boardType.badge}
          />
        }
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/shop/${boardType.categorySlug}`}
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Shop {boardType.shortLabel}
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Bulk Quote
            </Link>
          </div>
        }
      />

      <VisualIconMetrics
        items={[
          {
            icon: "tag",
            term: "Starting Price",
            detail: stats.minPriceInr !== null ? `From ${formatInr(stats.minPriceInr)}` : "On Request",
            sub: `${matchedProducts.length} factory models`
          },
          {
            icon: "ruler",
            term: "Popular Sizes",
            detail: boardType.recommendedSizes[0] ?? "Custom Sizes",
            sub: boardType.recommendedSizes.slice(1, 3).join(" · ")
          },
          {
            icon: "receipt",
            term: "GST & HSN",
            detail: boardType.gstRateLabel,
            sub: `HSN ${boardType.hsnCode} · ITC bill`
          },
          {
            icon: "package",
            term: "Pan-India Supply",
            detail: `${CITY_SUPPLY_HUBS.length} Cities`,
            sub: "Edge-protected transit"
          }
        ]}
      />

      <Section id="catalog-models" title={`Shop ${boardType.pluralName}`} bordered={false}>
        <HubProductGrid products={matchedProducts} />
      </Section>

      {campaignPoster && (
        <div className="pm-shell pb-10">
          <CategoryCampaignBanner poster={campaignPoster} hrefOverride={`/shop/${boardType.categorySlug}`} />
        </div>
      )}

      <Section id="specs-highlights" title="Build & buyer highlights" tone="sand" bordered={false}>
        <VisualHighlightStrip items={boardType.engineeringChecklist} />
      </Section>

      <Section id="city-supply-matrix" title={`${boardType.shortLabel} by Indian city`} bordered={false}>
        <div className="grid gap-4 md:grid-cols-2">
          {INDIA_ZONES.map((zone) => {
            const cities = CITY_SUPPLY_HUBS.filter((c) => c.zone === zone);
            return (
              <div key={zone} className="rounded-xl bg-surface p-4 sm:p-5">
                <h3 className="flex items-center gap-1.5 font-display text-body font-bold text-ink">
                  <MapPin className="size-4 text-primary" aria-hidden />
                  <span>{zone}</span>
                </h3>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {cities.map((c) => (
                    <Link
                      key={c.slug}
                      href={`/manufacturers/${boardType.slug}/${c.slug}`}
                      className="rounded-full bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary"
                    >
                      {c.city}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section id="manufacturer-faq" title="Common questions" tone="sand" bordered={false}>
        <CompactFaqAccordion faqs={faqs} />
      </Section>
    </>
  );
}
