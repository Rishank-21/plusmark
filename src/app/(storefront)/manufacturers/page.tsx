import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Factory, MapPin, ShieldCheck } from "lucide-react";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { PageHeader, Section } from "@/components/static/Editorial";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "@/lib/seo-cities";
import { BOARD_MANUFACTURER_TYPES, summarizeTypeCatalog } from "@/lib/seo-manufacturers";

export const metadata: Metadata = pageMetadata({
  title: "Writing Board, Notice Board & School Bench Manufacturer — All India",
  path: "/manufacturers",
  description:
    "Plusmark manufactures Whiteboards, Magnetic & Ceramic Boards, Green Chalkboards, Notice Boards, Acrylic Door Cabinets, Stands & School Benches in Ahmedabad — supplying 80+ cities across India with GST invoice.",
  keywords: [
    "whiteboard manufacturer india",
    "green chalkboard manufacturer",
    "notice board manufacturer ahmedabad",
    "school bench manufacturer gujarat",
    "magnetic whiteboard supplier india",
    "plusmark factory direct boards"
  ]
});

export default async function ManufacturersDirectoryPage() {
  await ensureLiveCatalog();

  const published = products.filter((p) => p.published);
  const lines = BOARD_MANUFACTURER_TYPES.map((type) => {
    const matched = published.filter(type.matchesProduct);
    return {
      type,
      productCount: matched.length,
      stats: summarizeTypeCatalog(matched)
    };
  });

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Manufacturers & Pan-India Supply", path: "/manufacturers" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />

      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Manufacturers" }]}
        title="Plusmark Board & Furniture Manufacturing Lines"
        lead={`Factory-direct production from Shahwadi Gam, Narolgam, Ahmedabad — shipping ${BOARD_MANUFACTURER_TYPES.length} writing, notice & classroom categories across ${CITY_SUPPLY_HUBS.length} Indian cities with official GST tax invoicing.`}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/boards-in"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Browse {CITY_SUPPLY_HUBS.length} Cities
            </Link>
            <Link
              href="/contact"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              B2B &amp; Tender Enquiry
            </Link>
          </div>
        }
      />

      <Section id="manufacturing-lines" title="Select a manufactured board or product line">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lines.map(({ type, productCount, stats }) => (
            <Link
              key={type.slug}
              href={`/manufacturers/${type.slug}`}
              className="group flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-primary/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-[0.6875rem] font-semibold text-primary">
                    <Factory className="size-3" aria-hidden />
                    {type.badge}
                  </span>
                  <span className="text-caption text-muted">HSN {type.hsnCode}</span>
                </div>
                <h2 className="mt-2.5 font-display text-h3 font-bold text-ink group-hover:text-primary">
                  {type.pluralName}
                </h2>
                <p className="mt-1.5 text-body-sm leading-relaxed text-muted">{type.leadCopy}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3 text-caption">
                <span className="font-semibold text-ink">
                  {productCount} models
                  {stats.minPriceInr !== null ? ` · From ${formatInr(stats.minPriceInr)}` : ""}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-primary">
                  All {CITY_SUPPLY_HUBS.length} cities
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      <Section id="zone-city-directory" title="Pan-India delivery network by trade zone" bordered={false}>
        <div className="grid gap-4 md:grid-cols-2">
          {INDIA_ZONES.map((zone) => {
            const cities = CITY_SUPPLY_HUBS.filter((c) => c.zone === zone);
            return (
              <div key={zone} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 font-display text-body font-bold text-ink">
                    <MapPin className="size-4 text-primary" aria-hidden />
                    <span>{zone}</span>
                  </h3>
                  <span className="rounded-full bg-subtle px-2.5 py-0.5 text-caption font-medium text-muted">
                    {cities.length} cities
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {cities.map((c) => (
                    <Link
                      key={c.slug}
                      href={`/boards-in/${c.slug}`}
                      className="rounded-full border border-line bg-page px-3 py-1 text-caption font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                    >
                      {c.city}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-4 inline-flex items-center gap-1.5 text-caption text-muted">
          <ShieldCheck className="size-4 text-primary" aria-hidden />
          Every order ships directly from Plusmark Ahmedabad with live AWB tracking and compliant GST input credit billing.
        </p>
      </Section>
    </>
  );
}
