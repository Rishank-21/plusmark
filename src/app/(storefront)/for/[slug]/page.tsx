import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  CompactFaqAccordion,
  VisualHeaderMedia,
  VisualHighlightStrip
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { getUseCaseHub, USE_CASE_HUBS } from "@/lib/seo-use-cases";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return USE_CASE_HUBS.map((hub) => ({ slug: hub.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hub = getUseCaseHub(slug);
  if (!hub) return {};
  return pageMetadata({
    title: hub.seoTitle,
    path: `/for/${hub.slug}`,
    description: hub.seoDescription,
    keywords: hub.keywords
  });
}

export default async function UseCaseDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  await ensureLiveCatalog();
  const { slug } = await params;
  const hub = getUseCaseHub(slug);
  if (!hub) notFound();

  const matching = products
    .filter((p) => p.published && hub.matchProduct(p))
    .sort(compareShowcaseProducts)
    .slice(0, 16);

  const leadProduct = matching.find((p) => p.media.length > 0) ?? matching[0] ?? null;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Applications", path: "/for" },
    { name: hub.title, path: `/for/${hub.slug}` }
  ]);
  const faqSchema = faqJsonLd(hub.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: hub.title,
    path: `/for/${hub.slug}`,
    products: matching
  });

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      <PageHeader
        trail={[
          { label: "Home", href: "/" },
          { label: "Applications", href: "/for" },
          { label: hub.badge }
        ]}
        title={hub.title}
        lead={`${hub.badge} · ${matching.length} matching models · GST invoice`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadProduct} fallbackAlt={hub.title} badge={hub.badge} />}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shop"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Full Catalogue
            </Link>
            <Link
              href="/for"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              All 18 Setups
            </Link>
          </div>
        }
      />

      <Section id="recommended-boards" title={`Shop ${hub.badge.toLowerCase()} boards`} bordered={false}>
        <HubProductGrid products={matching} />
      </Section>

      <Section id="buyer-checklist" title={hub.whySectionTitle} tone="sand" bordered={false}>
        <VisualHighlightStrip items={hub.checklist} />
        <div className="mt-5 overflow-hidden rounded-xl bg-surface">
          <div className="divide-y divide-line/70">
            {hub.sizeTips.map((row) => (
              <div key={row.roomOrUse} className="grid gap-1 px-5 py-3 sm:grid-cols-[1.2fr_1fr]">
                <p className="text-body-sm font-semibold text-ink">{row.roomOrUse}</p>
                <p className="text-body-sm text-muted">
                  <span className="font-semibold text-ink">{row.recommendedSize}</span> · {row.bestGrade}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section id="use-case-faq" title="Quick questions" bordered={false}>
        <CompactFaqAccordion faqs={hub.faqs} />
      </Section>
    </>
  );
}
