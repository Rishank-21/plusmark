import type { Metadata } from "next";
import Link from "next/link";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  VisualHeaderMedia,
  VisualIconMetrics,
  VisualMediaTile,
  ZoneCityAccordionGrid
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { CITY_SUPPLY_HUBS, INDIA_ZONES } from "@/lib/seo-cities";
import { BOARD_MANUFACTURER_TYPES, summarizeTypeCatalog } from "@/lib/seo-manufacturers";
import { compareShowcaseProducts } from "@/lib/showcase-order";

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

  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);
  const lines = BOARD_MANUFACTURER_TYPES.map((type) => {
    const matched = published.filter(type.matchesProduct);
    return {
      type,
      productCount: matched.length,
      leadProduct: matched.find((p) => p.media.length > 0) ?? matched[0] ?? null,
      stats: summarizeTypeCatalog(matched)
    };
  });

  const featuredProducts = lines
    .map((l) => l.leadProduct)
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .filter((p, idx, arr) => arr.findIndex((x) => x.slug === p.slug) === idx)
    .slice(0, 8);

  const heroProduct =
    published.find((p) => p.slug === "metallic-premium-white-board") ?? featuredProducts[0] ?? null;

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
        title="Factory-Direct Boards & Furniture"
        lead={`Crafted in Narolgam, Ahmedabad · ${BOARD_MANUFACTURER_TYPES.length} lines delivered across ${CITY_SUPPLY_HUBS.length} cities.`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={heroProduct} fallbackAlt="Plusmark manufactured boards" badge="Ahmedabad Plant" />}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shop"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Shop All Products
            </Link>
            <Link
              href="/boards-in"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Browse {CITY_SUPPLY_HUBS.length} Cities
            </Link>
          </div>
        }
      />

      <VisualIconMetrics
        items={[
          { icon: "factory", term: "Origin", detail: "Narolgam, Ahmedabad", sub: "In-house press & framing" },
          { icon: "layers", term: "Lines", detail: `${BOARD_MANUFACTURER_TYPES.length} Categories`, sub: "Boards, stands & benches" },
          { icon: "map", term: "Delivery", detail: `${CITY_SUPPLY_HUBS.length} Indian Cities`, sub: "7 Pan-India zones" },
          { icon: "receipt", term: "Tax Invoice", detail: "CGST/SGST & IGST", sub: "Full B2B ITC credit" }
        ]}
      />

      <Section id="manufacturing-lines" title="Browse by manufactured line" tone="sand" bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {lines.map(({ type, productCount, leadProduct, stats }) => (
            <VisualMediaTile
              key={type.slug}
              href={`/manufacturers/${type.slug}`}
              eyebrow={`${type.badge} · HSN ${type.hsnCode}`}
              title={type.pluralName}
              meta={`${productCount} models${stats.minPriceInr !== null ? ` · From ${formatInr(stats.minPriceInr)}` : ""}`}
              product={leadProduct}
              icon="factory"
            />
          ))}
        </div>
      </Section>

      {featuredProducts.length > 0 && (
        <Section id="flagship-products" title="Popular factory-direct models" bordered={false}>
          <HubProductGrid products={featuredProducts} />
        </Section>
      )}

      <Section id="zone-city-directory" title="Select delivery city across India" tone="sand" bordered={false}>
        <ZoneCityAccordionGrid
          zones={INDIA_ZONES.map((zone) => ({
            zone,
            links: CITY_SUPPLY_HUBS.filter((c) => c.zone === zone).map((c) => ({
              slug: c.slug,
              label: c.city,
              href: `/boards-in/${c.slug}`
            }))
          }))}
        />
      </Section>
    </>
  );
}
