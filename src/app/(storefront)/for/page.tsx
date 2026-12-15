import type { Metadata } from "next";
import Link from "next/link";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { VisualHeaderMedia, VisualMediaTile } from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { USE_CASE_HUBS } from "@/lib/seo-use-cases";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const metadata: Metadata = pageMetadata({
  title: "Shop Boards by Application — Kids, Schools, Coaching, Offices & Factories",
  path: "/for",
  description:
    "Explore Plusmark whiteboards, ceramic boards, green chalkboards, notice boards, easel stands and school benches curated by real application and room size.",
  keywords: USE_CASE_HUBS.flatMap((h) => h.keywords.slice(0, 3))
});

export default async function UseCaseDirectoryPage() {
  await ensureLiveCatalog();
  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);

  const cards = USE_CASE_HUBS.map((hub) => {
    const matched = published.filter(hub.matchProduct);
    return {
      hub,
      count: matched.length,
      thumb: matched.find((p) => p.media.length > 0) ?? matched[0] ?? null
    };
  });

  const leadProduct = published.find((p) => p.slug === "metallic-premium-white-board") ?? published[0] ?? null;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Boards by Application", path: "/for" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Boards by Application" }]}
        title="Shop by Application & Space"
        lead={`${USE_CASE_HUBS.length} curated setups for homes, classrooms, coaching halls, societies & factories.`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadProduct} fallbackAlt="Plusmark boards by setup" badge="18 Applications" />}
        aside={
          <Link
            href="/shop"
            className="w-fit rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
          >
            All Products
          </Link>
        }
      />
      <Section id="use-cases" title="Pick your setting" tone="sand" bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {cards.map(({ hub, count, thumb }) => (
            <VisualMediaTile
              key={hub.slug}
              href={`/for/${hub.slug}`}
              eyebrow={hub.badge}
              title={hub.title}
              meta={`${count} boards`}
              product={thumb}
              icon="sparkles"
            />
          ))}
        </div>
      </Section>

      <Section id="top-usecase-products" title="Popular setups ordered online" bordered={false}>
        <HubProductGrid products={published.slice(0, 8)} />
      </Section>
    </>
  );
}
