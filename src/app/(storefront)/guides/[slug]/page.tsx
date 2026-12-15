import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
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
        lead={guide.summary}
        aside={
          <div className="flex flex-wrap items-center gap-3 text-caption text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden /> {guide.readMinutes} min read
            </span>
            <span>· Updated {guide.publishedAt}</span>
          </div>
        }
      />

      <Section id="article-body" title="Key takeaways">
        <div className="flex flex-col gap-8">
          <div className="rounded-2xl border border-line bg-surface p-6">
            <ul className="space-y-2.5 text-body-sm leading-relaxed text-ink">
              {guide.takeaways.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="max-w-reading space-y-6">
            {guide.sections.map((sec) => (
              <div key={sec.heading} className="space-y-3">
                <h2 className="font-display text-h2 font-bold text-ink">{sec.heading}</h2>
                {sec.paragraphs.map((p) => (
                  <p key={p} className="text-body leading-relaxed text-ink/90">
                    {p}
                  </p>
                ))}
                {sec.bullets && (
                  <ul className="space-y-2 pt-1 text-body-sm leading-relaxed text-ink-soft">
                    {sec.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {guide.comparison && (
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full min-w-[540px] text-left text-body-sm">
                <caption className="border-b border-line px-5 py-3 text-left text-caption font-semibold uppercase tracking-wider text-muted">
                  {guide.comparison.caption}
                </caption>
                <thead className="bg-subtle/60 text-caption font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    {guide.comparison.headers.map((h) => (
                      <th key={h} className="px-5 py-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {guide.comparison.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className={cIdx === 0 ? "px-5 py-3 font-semibold text-ink" : "px-5 py-3 text-ink-soft"}>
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

      {relatedProducts.length > 0 && (
        <Section id="featured-skus" title="Featured boards mentioned in this guide">
          <HubProductGrid products={relatedProducts} />
          {useCase && (
            <div className="mt-6">
              <Link
                href={`/for/${useCase.slug}`}
                className="inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
              >
                Explore all {useCase.title} →
              </Link>
            </div>
          )}
        </Section>
      )}

      <Section id="guide-faq" title="Quick questions" bordered={false}>
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-5 sm:px-6">
          {guide.faqs.map((item) => (
            <div key={item.question} className="py-4">
              <h3 className="text-body-sm font-semibold text-ink">{item.question}</h3>
              <p className="pt-1.5 text-body-sm leading-relaxed text-muted">{item.answer}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
