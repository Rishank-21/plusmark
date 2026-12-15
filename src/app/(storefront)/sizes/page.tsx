import type { Metadata } from "next";
import Link from "next/link";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { VisualHeaderMedia, VisualIconMetrics, VisualMediaTile } from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { formatInr } from "@/lib/format";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { findMatchingSizeVariant, SIZE_VARIANT_HUBS } from "@/lib/seo-sizes";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const metadata: Metadata = pageMetadata({
  title: "Shop Boards by Size — 1x1 ft up to 4x8 ft (With CM & Price Comparison)",
  path: "/sizes",
  description:
    "Compare Plusmark writing boards, ceramic boards, green chalkboards & notice boards across 13 standard Indian sizes (1x1 ft, 1.5x2 ft, 2x3 ft, 3x4 ft, 4x6 ft, 4x8 ft).",
  keywords: SIZE_VARIANT_HUBS.flatMap((s) => s.keywords.slice(0, 2))
});

export default async function SizeDirectoryPage() {
  await ensureLiveCatalog();
  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);

  const cards = SIZE_VARIANT_HUBS.map((hub) => {
    const matched = published
      .map((p) => ({ product: p, variant: findMatchingSizeVariant(p, hub) }))
      .filter((x): x is { product: (typeof published)[number]; variant: NonNullable<ReturnType<typeof findMatchingSizeVariant>> } => Boolean(x.variant));
    const prices = DEMO_PRICING_ENABLED
      ? matched
          .filter((m) => !m.product.enquiryOnly && m.variant.priceMode !== "on_request" && m.variant.priceInr !== null)
          .map((m) => Number(m.variant.priceInr))
      : [];
    return {
      hub,
      count: matched.length,
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
      thumb: matched.find((m) => m.product.media.length > 0)?.product ?? matched[0]?.product ?? null
    };
  });

  const leadProduct = published.find((p) => p.slug === "metallic-premium-white-board") ?? published[0] ?? null;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop by Size", path: "/sizes" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Shop by Size" }]}
        title="Shop Boards by Exact Size"
        lead="13 Indian standard dimensions from 1×1 ft to 8×4 ft — click any size to compare frames & live prices."
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadProduct} fallbackAlt="Plusmark board sizes" badge="13 Standard Sizes" />}
        aside={
          <Link
            href="/guides/whiteboard-sizes-and-price-guide-india"
            className="w-fit rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
          >
            Room Size Chart
          </Link>
        }
      />

      <VisualIconMetrics
        items={[
          { icon: "ruler", term: "Compact", detail: "1×1 to 2×3 ft", sub: "Desk, kids & home study" },
          { icon: "layers", term: "Office", detail: "3×4 & 4×4 ft", sub: "Cabins & small classrooms" },
          { icon: "factory", term: "Classroom", detail: "4×6 & 4×8 ft", sub: "Schools, coaching & conference" },
          { icon: "shield", term: "Pre-Selected", detail: "Instant Link", sub: "Opens exact size on PDP" }
        ]}
      />

      <Section id="size-grid" title="Pick a board dimension" tone="sand" bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {cards.map(({ hub, count, minPrice, thumb }) => (
            <VisualMediaTile
              key={hub.slug}
              href={`/sizes/${hub.slug}`}
              eyebrow={`${hub.cmLabel} · ${hub.viewingDistance}`}
              title={hub.label}
              meta={`${count} models${minPrice !== null ? ` · From ${formatInr(minPrice)}` : ""}`}
              product={thumb}
              icon="ruler"
            />
          ))}
        </div>
      </Section>

      <Section id="popular-sizes-preview" title="Most ordered boards" bordered={false}>
        <HubProductGrid products={published.slice(0, 8)} />
      </Section>
    </>
  );
}
