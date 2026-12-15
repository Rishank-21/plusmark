import type { Metadata } from "next";
import Link from "next/link";
import { Factory, MapPin, Truck } from "lucide-react";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { VisualHeaderMedia, VisualIconMetrics } from "@/components/seo/SeoVisualBlocks";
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
        lead="Factory-direct Ahmedabad dispatch · Corner-armoured shipping · Full GST input credit invoice."
        compact
        bordered={false}
        media={<VisualHeaderMedia product={topShowcase[0] ?? null} fallbackAlt="Pan-India Plusmark board supply" badge={`${CITY_SUPPLY_HUBS.length} Cities`} />}
        aside={
          <Link
            href="/manufacturers"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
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

      {INDIA_ZONES.map((zone, zoneIdx) => {
        const zoneCities = CITY_SUPPLY_HUBS.filter((c) => c.zone === zone);
        return (
          <Section
            key={zone}
            id={`zone-${zoneIdx}`}
            title={`${zone} (${zoneCities.length})`}
            tone={zoneIdx % 2 === 1 ? "sand" : "canvas"}
            bordered={false}
          >
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {zoneCities.map((hub) => (
                <Link
                  key={hub.slug}
                  href={`/boards-in/${hub.slug}`}
                  className="group flex flex-col justify-between gap-2 rounded-lg bg-surface p-4 transition-shadow hover:shadow-card"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-caption font-medium text-primary">
                        <MapPin className="size-3.5" aria-hidden />
                        {hub.state}
                      </span>
                      {hub.pickupAvailable && (
                        <span className="rounded-full bg-subtle px-2 py-0.5 text-[0.625rem] font-semibold text-ink">
                          Plant Pickup
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1 font-display text-body font-bold text-ink group-hover:text-primary">
                      {hub.city}
                    </h2>
                  </div>
                  <p className="inline-flex items-center gap-1.5 text-caption text-muted">
                    <Truck className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{hub.dispatchWindow}</span>
                  </p>
                </Link>
              ))}
            </div>
          </Section>
        );
      })}
    </>
  );
}
