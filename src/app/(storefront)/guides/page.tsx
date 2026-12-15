import type { Metadata } from "next";
import Link from "next/link";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { VisualHeaderMedia, VisualMediaTile } from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { getProduct, products } from "@/lib/catalog";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { SEO_GUIDES } from "@/lib/seo-guides";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const metadata: Metadata = pageMetadata({
  title: "Buying Guides & Blog — Whiteboards, Ceramic, Chalkboards & School Benches",
  path: "/guides",
  description:
    "Plusmark buyer guides on whiteboard sizes, ceramic vs melamine surfaces, green chalkboards, kids boards, lockable society notice cabinets & school furniture.",
  keywords: SEO_GUIDES.flatMap((g) => g.keywords.slice(0, 2))
});

export default async function GuidesIndexPage() {
  await ensureLiveCatalog();
  const published = products.filter((p) => p.published).sort(compareShowcaseProducts);

  const cards = SEO_GUIDES.map((guide) => {
    const thumb =
      guide.relatedProductSlugs.map((s) => getProduct(s)).find((p) => Boolean(p)) ?? published[0] ?? null;
    return { guide, thumb };
  });

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Buying Guides & Blog", path: "/guides" }
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Guides & Blog" }]}
        title="Board Buying Guides"
        lead={`${SEO_GUIDES.length} visual buyer guides covering sizing, surfaces, stands & society cabinets.`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={published[0] ?? null} fallbackAlt="Plusmark buyer guides" badge={`${SEO_GUIDES.length} Guides`} />}
        aside={
          <Link
            href="/sizes"
            className="w-fit rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
          >
            Compare Sizes
          </Link>
        }
      />
      <Section id="guides-list" title="Pick a buying topic" tone="sand" bordered={false}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3">
          {cards.map(({ guide, thumb }) => (
            <VisualMediaTile
              key={guide.slug}
              href={`/guides/${guide.slug}`}
              eyebrow={`${guide.category} · ${guide.readMinutes} min`}
              title={guide.title}
              meta="Open guide"
              product={thumb}
              icon="layers"
            />
          ))}
        </div>
      </Section>

      <Section id="featured-boards-guides" title="Popular boards featured across guides" bordered={false}>
        <HubProductGrid products={published.slice(0, 8)} />
      </Section>
    </>
  );
}
