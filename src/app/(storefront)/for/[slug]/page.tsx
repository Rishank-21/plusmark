import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
import { products } from "@/lib/catalog";
import { compareShowcaseProducts } from "@/lib/showcase-order";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { getUseCaseHub, USE_CASE_HUBS } from "@/lib/seo-use-cases";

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
        lead={hub.lead}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/shop"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Browse Full Catalogue
            </Link>
            <Link
              href="/guides"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Buying Guides
            </Link>
          </div>
        }
      />

      <Section id="recommended-boards" title={`Recommended products (${matching.length})`}>
        <HubProductGrid products={matching} />
      </Section>

      <Section id="buyer-checklist" title={hub.whySectionTitle}>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-6">
            <h3 className="font-display text-h3 font-bold text-ink">Selection Tips</h3>
            <ul className="mt-4 space-y-3 text-body-sm leading-relaxed text-ink/90">
              {hub.checklist.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="border-b border-line px-6 py-4">
              <h3 className="font-display text-h3 font-bold text-ink">Recommended Sizing</h3>
            </div>
            <div className="divide-y divide-line">
              {hub.sizeTips.map((row) => (
                <div key={row.roomOrUse} className="grid gap-1 px-6 py-3.5 sm:grid-cols-[1.2fr_1fr]">
                  <p className="text-body-sm font-semibold text-ink">{row.roomOrUse}</p>
                  <p className="text-body-sm text-muted">
                    <span className="font-medium text-ink">{row.recommendedSize}</span> · {row.bestGrade}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section id="use-case-faq" title="Frequently asked questions" bordered={false}>
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-5 sm:px-6">
          {hub.faqs.map((item) => (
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
