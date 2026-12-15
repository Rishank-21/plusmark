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
import { getProduct } from "@/lib/catalog";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { getGuideArticle, SEO_GUIDES } from "@/lib/seo-guides";
import { buildArticleJsonLd } from "@/lib/seo-schema";
import { getUseCaseHub } from "@/lib/seo-use-cases";

export const dynamicParams = false;

export function generateStaticParams() {
  return SEO_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideArticle(slug);
  if (!guide) return {};
  return pageMetadata({
    title: guide.seoTitle,
    path: `/guides/${guide.slug}`,
    description: guide.seoDescription,
    keywords: guide.keywords
  });
}

export default async function GuideDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  await ensureLiveCatalog();
  const { slug } = await params;
  const guide = getGuideArticle(slug);
  if (!guide) notFound();

  const relatedProducts = guide.relatedProductSlugs
    .map((s) => getProduct(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const useCase = getUseCaseHub(guide.relatedUseCaseSlug);
  const leadProduct = relatedProducts.find((p) => p.media.length > 0) ?? relatedProducts[0] ?? null;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Guides", path: "/guides" },
    { name: guide.title, path: `/guides/${guide.slug}` }
  ]);
  const articleSchema = buildArticleJsonLd({
    title: guide.title,
    description: guide.seoDescription,
    path: `/guides/${guide.slug}`,
    publishedAt: guide.publishedAt,
    keywords: guide.keywords
  });
  const faqSchema = faqJsonLd(guide.faqs);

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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <PageHeader
        trail={[
          { label: "Home", href: "/" },
          { label: "Guides", href: "/guides" },
          { label: guide.category }
        ]}
        title={guide.title}
        lead={`${guide.category} · ${guide.readMinutes} min quick reference`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadProduct} fallbackAlt={guide.title} badge={guide.category} />}
        aside={
          useCase ? (
            <Link
              href={`/for/${useCase.slug}`}
              className="w-fit rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Shop {useCase.badge}
            </Link>
          ) : null
        }
      />

      {relatedProducts.length > 0 && (
        <Section id="featured-skus" title="Shop recommended models" bordered={false}>
          <HubProductGrid products={relatedProducts} />
        </Section>
      )}

      <Section id="key-takeaways" title="Quick comparison & highlights" tone="sand" bordered={false}>
        <div className="flex flex-col gap-6">
          <VisualHighlightStrip items={guide.takeaways} />

          {guide.comparison && (
            <div className="overflow-x-auto rounded-xl bg-surface">
              <table className="w-full text-left text-caption sm:text-body-sm">
                <thead className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-wider text-muted sm:text-caption">
                  <tr>
                    {guide.comparison.headers.map((h) => (
                      <th key={h} className="px-3 py-2.5 sm:px-5 sm:py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {guide.comparison.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className={cIdx === 0 ? "px-3 py-2.5 font-semibold text-ink sm:px-5 sm:py-3" : "px-3 py-2.5 text-ink-soft sm:px-5 sm:py-3"}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Section>

      <Section id="guide-details" title="Detailed notes & questions" bordered={false}>
        <div className="flex flex-col gap-4">
          <div className="divide-y divide-line/70 rounded-xl bg-surface px-4 sm:px-6">
            {guide.sections.map((sec) => (
              <details key={sec.heading} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-body-sm font-semibold text-ink">
                  <span>{sec.heading}</span>
                  <span className="text-body font-normal text-muted group-open:hidden">+</span>
                  <span className="hidden text-body font-normal text-muted group-open:inline">−</span>
                </summary>
                <div className="space-y-2.5 pt-2 text-body-sm leading-relaxed text-muted">
                  {sec.paragraphs.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                  {sec.bullets && (
                    <ul className="list-disc space-y-1 pl-5 text-ink-soft">
                      {sec.bullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            ))}
          </div>

          <CompactFaqAccordion faqs={guide.faqs} />
        </div>
      </Section>
    </>
  );
}
