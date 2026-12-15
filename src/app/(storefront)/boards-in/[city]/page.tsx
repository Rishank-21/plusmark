import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  CompactFaqAccordion,
  VisualHeaderMedia,
  VisualIconMetrics,
  VisualMediaTile
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, getCitySupplyHub, getPeerCitiesInZone } from "@/lib/seo-cities";
import { BOARD_MANUFACTURER_TYPES, summarizeTypeCatalog } from "@/lib/seo-manufacturers";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return CITY_SUPPLY_HUBS.map((city) => ({ city: city.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ city: string }>;
}): Promise<Metadata> {
  const { city } = await params;
  const hub = getCitySupplyHub(city);
  if (!hub) return {};
  const cityLower = hub.city.toLowerCase();
  return pageMetadata({
    title: hub.seoTitle,
    path: `/boards-in/${hub.slug}`,
    description: hub.seoDescription,
    keywords: [
      `whiteboard in ${cityLower}`,
      `buy white board ${cityLower}`,
      `green chalkboard ${cityLower}`,
      `notice board ${cityLower}`,
      `magnetic whiteboard ${cityLower}`,
      `school benches ${cityLower}`,
      `plusmark boards ${hub.state.toLowerCase()}`
    ]
  });
}

export default async function CityDetailPage({
  params
}: {
  params: Promise<{ city: string }>;
}) {
  await ensureLiveCatalog();
  const { city } = await params;
  const hub = getCitySupplyHub(city);
  if (!hub) notFound();

  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);
  const featuredBoards = published
    .filter((p) => ["white-boards", "chalk-boards", "notice-boards", "acrylic-door-cover-notice-boards"].includes(p.categoryId))
    .slice(0, 12);

  const cityLines = BOARD_MANUFACTURER_TYPES.map((t) => {
    const items = published.filter(t.matchesProduct);
    return {
      type: t,
      count: items.length,
      stats: summarizeTypeCatalog(items),
      thumb: items.find((p) => p.media.length > 0) ?? items[0] ?? null
    };
  });

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Cities", path: "/boards-in" },
    { name: hub.city, path: `/boards-in/${hub.slug}` }
  ]);
  const faqSchema = faqJsonLd(hub.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: hub.headline,
    path: `/boards-in/${hub.slug}`,
    products: featuredBoards
  });

  const gstBadge = hub.gstMode.startsWith("CGST") ? "CGST + SGST" : "IGST";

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
          { label: "Cities", href: "/boards-in" },
          { label: hub.city }
        ]}
        title={`Boards & Furniture in ${hub.city}`}
        lead={`${hub.regionTag} · ${hub.dispatchWindow} · ${gstBadge} Invoice`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={featuredBoards[0] ?? null} fallbackAlt={hub.headline} badge={`${hub.city}, ${hub.state}`} />}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shop"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Order Online to {hub.city}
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
          { icon: "truck", term: "Dispatch SLA", detail: hub.dispatchWindow, sub: `PIN ${hub.pincodeHint}` },
          { icon: "receipt", term: "Tax Invoice", detail: `${gstBadge} · ITC`, sub: "HSN 96100000 / 9403" },
          { icon: "shield", term: "Transit Cover", detail: "Edge-Armoured", sub: "Damage replacement" },
          { icon: "factory", term: "Most Ordered", detail: hub.popularDemand[0] ?? "Whiteboards", sub: hub.popularDemand[1] }
        ]}
      />

      <Section id="top-products-city" title={`Popular boards shipped to ${hub.city}`} bordered={false}>
        <HubProductGrid products={featuredBoards} />
      </Section>

      <Section id="city-board-types" title={`Shop by board type in ${hub.city}`} tone="sand" bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {cityLines.slice(0, 6).map(({ type, count, stats, thumb }) => (
            <VisualMediaTile
              key={type.slug}
              href={`/manufacturers/${type.slug}/${hub.slug}`}
              eyebrow={`HSN ${type.hsnCode} · ${type.gstRateLabel}`}
              title={`${type.name} in ${hub.city}`}
              meta={`${count} models${stats.minPriceInr !== null ? ` · From ${formatInr(stats.minPriceInr)}` : ""}`}
              product={thumb}
              icon="factory"
            />
          ))}
        </div>
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:mt-5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {cityLines.slice(6).map(({ type }) => (
            <Link
              key={type.slug}
              href={`/manufacturers/${type.slug}/${hub.slug}`}
              className="shrink-0 rounded-full bg-surface px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary"
            >
              {type.shortLabel}
            </Link>
          ))}
        </div>
      </Section>

      <Section id="nearby-city-hubs" title={`Nearby supply cities in ${hub.zone}`} bordered={false}>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
          {getPeerCitiesInZone(hub, 12).map((peer) => (
            <Link
              key={peer.slug}
              href={`/boards-in/${peer.slug}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary"
            >
              <MapPin className="size-3 text-primary" aria-hidden />
              <span>{peer.city}</span>
            </Link>
          ))}
        </div>
      </Section>

      <Section id="city-faq" title={`${hub.city} delivery & GST FAQ`} tone="sand" bordered={false}>
        <CompactFaqAccordion faqs={hub.faqs} />
      </Section>
    </>
  );
}
