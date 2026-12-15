import type { Metadata } from "next";
import Link from "next/link";
import { Factory } from "lucide-react";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  VisualHeaderMedia,
  VisualIconMetrics,
  ZoneCityAccordionGrid
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "@/lib/seo-cities";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const metadata: Metadata = pageMetadata({
  title: `Pan-India Whiteboard & Notice Board Supply — ${CITY_SUPPLY_HUBS.length} Indian Cities`,
  path: "/boards-in",
  description: `Factory-direct dispatch from Ahmedabad (Narolgam) to ${CITY_SUPPLY_HUBS.length} Indian cities across Gujarat, Maharashtra, Delhi NCR, Rajasthan, MP, UP, Bihar, South & North-East India with GST invoice.`,
  keywords: CITY_SUPPLY_HUBS.slice(0, 20).map((c) => `whiteboard in ${c.city.toLowerCase()}`)
});

export default async function CityDirectoryPage() {
  await ensureLiveCatalog();
  const topShowcase = products
    .filter((p) => p.published && ["white-boards", "chalk-boards", "notice-boards", "acrylic-door-cover-notice-boards"].includes(p.categoryId))
    .sort(compareShowcaseProducts)
    .slice(0, 8);

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "City Supply Hubs", path: "/boards-in" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "City Supply Hubs" }]}
        title={`Pan-India Supply Across ${CITY_SUPPLY_HUBS.length} Cities`}
        lead="Factory-direct Ahmedabad dispatch · Corner-armoured shipping · Full GST input credit."
        compact
        bordered={false}
        media={<VisualHeaderMedia product={topShowcase[0] ?? null} fallbackAlt="Pan-India Plusmark board supply" badge={`${CITY_SUPPLY_HUBS.length} Cities`} />}
        aside={
          <Link
            href="/manufacturers"
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
          >
            <Factory className="size-4" aria-hidden />
            Browse 14 Board Lines
          </Link>
        }
      />

      <VisualIconMetrics
        items={[
          { icon: "factory", term: "Origin Plant", detail: "Narolgam, Ahmedabad", sub: "Same-day local pickup" },
          { icon: "map", term: "Coverage", detail: `${CITY_SUPPLY_HUBS.length} Indian Cities`, sub: "7 Pan-India zones" },
          { icon: "package", term: "Safety", detail: "Corner Armour", sub: "Damage replacement cover" },
          { icon: "receipt", term: "GST Billing", detail: "CGST/SGST & IGST", sub: "B2B input credit" }
        ]}
      />

      <Section id="popular-india-boards" title="Most dispatched boards pan-India" tone="sand" bordered={false}>
        <HubProductGrid products={topShowcase} />
      </Section>

      <Section id="all-cities-zones" title="Select your delivery city" bordered={false}>
        <ZoneCityAccordionGrid
          zones={INDIA_ZONES.map((zone) => ({
            zone,
            links: CITY_SUPPLY_HUBS.filter((c) => c.zone === zone).map((c) => ({
              slug: c.slug,
              label: `${c.city} (${c.state})`,
              href: `/boards-in/${c.slug}`
            }))
          }))}
        />
      </Section>
    </>
  );
}
