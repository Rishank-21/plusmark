import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Truck } from "lucide-react";
import { PageHeader, Section } from "@/components/static/Editorial";
import { CITY_SUPPLY_HUBS } from "@/lib/seo-cities";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Pan-India Whiteboard & Notice Board Supply — Gujarat & Metro Cities",
  path: "/boards-in",
  description:
    "Factory-direct dispatch from Ahmedabad (Narolgam) to Vadodara, Surat, Rajkot, Mumbai, Pune, Delhi NCR, Bengaluru, Hyderabad, Chennai, Jaipur & 30+ Indian cities with GST invoice.",
  keywords: CITY_SUPPLY_HUBS.slice(0, 15).map((c) => `whiteboard in ${c.city.toLowerCase()}`)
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
        title="Direct Ahmedabad factory supply across 30+ Indian cities"
        lead="Every board is packed with edge & corner armour at our Narolgam plant and dispatched across Gujarat, Maharashtra, Rajasthan, Delhi NCR, South & East India with valid GST billing."
      />
      <Section id="city-grid" title="Select your delivery city" bordered={false}>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {CITY_SUPPLY_HUBS.map((hub) => (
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
    </>
  );
}
