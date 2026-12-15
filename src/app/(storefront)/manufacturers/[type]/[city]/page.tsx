import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  CompactFaqAccordion,
  VisualHeaderMedia,
  VisualHighlightStrip,
  VisualIconMetrics,
  VisualMediaTile
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, getCitySupplyHub, getPeerCitiesInZone } from "@/lib/seo-cities";
import {
  BOARD_MANUFACTURER_TYPES,
  buildManufacturerCityCopy,
  getManufacturerType,
  summarizeTypeCatalog
} from "@/lib/seo-manufacturers";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return BOARD_MANUFACTURER_TYPES.flatMap((t) =>
    CITY_SUPPLY_HUBS.map((c) => ({
      type: t.slug,
      city: c.slug
    }))
  );
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ type: string; city: string }>;
}): Promise<Metadata> {
  const { type: typeSlug, city: citySlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  const cityHub = getCitySupplyHub(citySlug);
  if (!boardType || !cityHub) return {};

  const matched = products.filter((p) => p.published && boardType.matchesProduct(p));
  const copy = buildManufacturerCityCopy(boardType, cityHub, summarizeTypeCatalog(matched));

  return pageMetadata({
    title: copy.seoTitle,
    path: `/manufacturers/${boardType.slug}/${cityHub.slug}`,
    description: copy.seoDescription,
    keywords: copy.keywords
  });
}

export default async function ManufacturerCityPage({
  params
}: {
  params: Promise<{ type: string; city: string }>;
}) {
  await ensureLiveCatalog();
  const { type: typeSlug, city: citySlug } = await params;
  const boardType = getManufacturerType(typeSlug);
  const cityHub = getCitySupplyHub(citySlug);
  if (!boardType || !cityHub) notFound();

  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);
  const matchedProducts = published.filter(boardType.matchesProduct);
  const stats = summarizeTypeCatalog(matchedProducts);
  const copy = buildManufacturerCityCopy(boardType, cityHub, stats);

  const leadProduct = matchedProducts.find((p) => p.media.length > 0) ?? matchedProducts[0] ?? null;
  const peerCities = getPeerCitiesInZone(cityHub, 10);
  const otherTypes = BOARD_MANUFACTURER_TYPES.filter((t) => t.slug !== boardType.slug).map((t) => {
    const items = published.filter(t.matchesProduct);
    const tStats = summarizeTypeCatalog(items);
    return {
      type: t,
      count: items.length,
      minPrice: tStats.minPriceInr,
      thumb: items.find((p) => p.media.length > 0) ?? items[0] ?? null
    };
  });

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Manufacturers", path: "/manufacturers" },
    { name: boardType.name, path: `/manufacturers/${boardType.slug}` },
    { name: cityHub.city, path: `/manufacturers/${boardType.slug}/${cityHub.slug}` }
  ]);
  const faqSchema = faqJsonLd(copy.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: copy.headline,
    path: `/manufacturers/${boardType.slug}/${cityHub.slug}`,
    products: matchedProducts
  });

  const gstBadge = cityHub.gstMode.startsWith("CGST") ? "CGST + SGST" : "IGST Invoice";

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
          { label: boardType.shortLabel, href: `/manufacturers/${boardType.slug}` },
          { label: cityHub.city }
        ]}
        title={copy.headline}
        lead={`${cityHub.dispatchWindow} · ${gstBadge} (${boardType.gstRateLabel}) · ${matchedProducts.length} models`}
        compact
        bordered={false}
        media={
          <VisualHeaderMedia
            product={leadProduct}
            fallbackAlt={copy.headline}
            badge={stats.minPriceInr !== null ? `From ${formatInr(stats.minPriceInr)}` : boardType.badge}
          />
        }
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/shop/${boardType.categorySlug}`}
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Order to {cityHub.city}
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
            term: "Factory Price",
            detail: stats.minPriceInr !== null ? `From ${formatInr(stats.minPriceInr)}` : "Factory Quote",
            sub: `${matchedProducts.length} models available`
          },
          {
            icon: "truck",
            term: `${cityHub.city} ETA`,
            detail: cityHub.dispatchWindow,
            sub: `PIN ${cityHub.pincodeHint}`
          },
          {
            icon: "receipt",
            term: "GST Billing",
            detail: `${gstBadge} · ${boardType.gstRateLabel}`,
            sub: `HSN ${boardType.hsnCode}`
          },
          {
            icon: "users",
            term: "Top Buyers",
            detail: boardType.typicalBuyers[0] ?? "Schools & Offices",
            sub: boardType.typicalBuyers.slice(1, 3).join(" · ")
          }
        ]}
      />

      <Section id="city-type-products" title={`Order ${boardType.pluralName} for ${cityHub.city}`} bordered={false}>
        <HubProductGrid products={matchedProducts} />
      </Section>

      <Section id="city-highlights" title={`Why Plusmark in ${cityHub.city}`} tone="sand" bordered={false}>
        <VisualHighlightStrip items={boardType.engineeringChecklist} />
      </Section>

      <Section id="other-city-categories" title={`More products supplied to ${cityHub.city}`} bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {otherTypes.slice(0, 6).map(({ type, count, minPrice, thumb }) => (
            <VisualMediaTile
              key={type.slug}
              href={`/manufacturers/${type.slug}/${cityHub.slug}`}
              eyebrow={type.badge}
              title={`${type.shortLabel} in ${cityHub.city}`}
              meta={`${count} models${minPrice !== null ? ` · From ${formatInr(minPrice)}` : ""}`}
              product={thumb}
              icon="factory"
            />
          ))}
        </div>

        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:mt-6 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {otherTypes.slice(6).map(({ type }) => (
            <Link
              key={type.slug}
              href={`/manufacturers/${type.slug}/${cityHub.slug}`}
              className="shrink-0 rounded-full bg-subtle/70 px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary"
            >
              {type.shortLabel}
            </Link>
          ))}
          <Link
            href={`/boards-in/${cityHub.slug}`}
            className="shrink-0 rounded-full bg-primary-soft px-3 py-1 text-caption font-semibold text-primary"
          >
            All {cityHub.city} →
          </Link>
        </div>
      </Section>

      <Section id="nearby-hubs" title={`${boardType.shortLabel} in nearby ${cityHub.zone} hubs`} tone="sand" bordered={false}>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
          {peerCities.map((pc) => (
            <Link
              key={pc.slug}
              href={`/manufacturers/${boardType.slug}/${pc.slug}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary"
            >
              <MapPin className="size-3 text-primary" aria-hidden />
              <span>{pc.city}</span>
            </Link>
          ))}
          <Link
            href={`/manufacturers/${boardType.slug}`}
            className="shrink-0 rounded-full bg-page px-3.5 py-1.5 text-caption font-semibold text-primary"
          >
            All {CITY_SUPPLY_HUBS.length} Cities →
          </Link>
        </div>
      </Section>

      <Section id="city-type-faq" title="Delivery & GST FAQ" bordered={false}>
        <CompactFaqAccordion faqs={copy.faqs} />
      </Section>
    </>
  );
}
