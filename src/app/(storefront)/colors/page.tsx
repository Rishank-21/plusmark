import type { Metadata } from "next";
import Link from "next/link";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { VisualHeaderMedia, VisualMediaTile } from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { COLOR_VARIANT_HUBS } from "@/lib/seo-colors";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const metadata: Metadata = pageMetadata({
  title: "Shop Notice & Writing Boards by Colour — Blue, Green, Maroon, Red, Navy & Grey",
  path: "/colors",
  description:
    "Browse Plusmark velvet pin-up notice boards, lockable ADC cabinets, and matte green chalkboards by cloth & surface colour across every size and series.",
  keywords: COLOR_VARIANT_HUBS.flatMap((c) => c.keywords.slice(0, 2))
});

export default async function ColorDirectoryPage() {
  await ensureLiveCatalog();
  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);

  const cards = COLOR_VARIANT_HUBS.map((hub) => {
    const matched = published.filter(hub.matchesProduct);
    return {
      hub,
      count: matched.length,
      thumb: matched.find((p) => p.media.length > 0) ?? matched[0] ?? null
    };
  });

  const leadNotice = published.find((p) => p.categoryId === "notice-boards" && p.media.length > 0) ?? published[0] ?? null;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Colours & Finishes", path: "/colors" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Colours" }]}
        title="Shop Boards by Colour & Finish"
        lead="6 velvet softboard & matte chalk finishes ready across sizes."
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadNotice} fallbackAlt="Plusmark notice board colours" badge="6 Signature Shades" />}
        aside={
          <Link
            href="/shop/notice-boards"
            className="w-fit rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
          >
            All Notice Boards
          </Link>
        }
      />

      <Section id="color-grid" title="Choose a shade" tone="sand" bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {cards.map(({ hub, count, thumb }) => (
            <VisualMediaTile
              key={hub.slug}
              href={`/colors/${hub.slug}`}
              eyebrow={hub.finishType}
              title={hub.name}
              meta={`${count} boards`}
              product={thumb}
              swatchHex={hub.hex}
              icon="palette"
            />
          ))}
        </div>
      </Section>

      <Section id="color-preview-products" title="Popular pin-up, ADC & chalk boards" bordered={false}>
        <HubProductGrid products={published.filter((p) => ["notice-boards", "acrylic-door-cover-notice-boards", "chalk-boards"].includes(p.categoryId)).slice(0, 8)} />
      </Section>
    </>
  );
}
