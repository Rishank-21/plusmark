import type { Metadata } from "next";
import Link from "next/link";
import { Factory, MapPin, Truck } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "@/lib/seo-cities";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: `Pan-India Whiteboard & Notice Board Supply — ${CITY_SUPPLY_HUBS.length} Indian Cities`,
  path: "/boards-in",
  description: `Factory-direct dispatch from Ahmedabad (Narolgam) to ${CITY_SUPPLY_HUBS.length} Indian cities across Gujarat, Maharashtra, Delhi NCR, Rajasthan, MP, UP, Bihar, South & North-East India with GST invoice.`,
  keywords: CITY_SUPPLY_HUBS.slice(0, 20).map((c) => `whiteboard in ${c.city.toLowerCase()}`)
});

export default function CityDirectoryPage() {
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
        title={`Direct Ahmedabad factory supply across ${CITY_SUPPLY_HUBS.length} Indian cities`}
        lead="Every board is packed with edge & corner armour at our Narolgam plant and dispatched across Gujarat, Maharashtra, Rajasthan, Delhi NCR, UP, Bihar, South, East & North-East India with valid GST billing."
        aside={
          <Link
            href="/manufacturers"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
          >
            <Factory className="size-4" aria-hidden />
            Browse All Board Manufacturer Lines
          </Link>
        }
      />

      {INDIA_ZONES.map((zone, zoneIdx) => {
        const zoneCities = CITY_SUPPLY_HUBS.filter((c) => c.zone === zone);
        return (
          <Section
            key={zone}
            id={`zone-${zoneIdx}`}
            title={`${zone} (${zoneCities.length} cities)`}
            bordered={zoneIdx < INDIA_ZONES.length - 1}
          >
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {zoneCities.map((hub) => (
                <Link
                  key={hub.slug}
                  href={`/boards-in/${hub.slug}`}
                  className="group flex flex-col justify-between gap-2.5 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-primary/50"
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
                    <h2 className="mt-1 font-display text-h3 font-bold text-ink group-hover:text-primary">
                      {hub.city}
                    </h2>
                    <p className="mt-1 text-caption text-muted">{hub.regionTag}</p>
                  </div>
                  <p className="inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-ink-soft">
                    <Truck className="size-3.5 text-muted" aria-hidden />
                    <span>{hub.dispatchWindow}</span>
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
