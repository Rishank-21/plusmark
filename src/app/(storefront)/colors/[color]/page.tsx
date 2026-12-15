import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
import { products } from "@/lib/catalog";
import { productColours } from "@/lib/product-colours";
import { compareShowcaseProducts } from "@/lib/showcase-order";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { COLOR_VARIANT_HUBS, getColorVariantHub } from "@/lib/seo-colors";
import { buildItemListJsonLd } from "@/lib/seo-schema";

export const dynamicParams = false;

export function generateStaticParams() {
  return COLOR_VARIANT_HUBS.map((c) => ({ color: c.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ color: string }>;
}): Promise<Metadata> {
  const { color } = await params;
  const hub = getColorVariantHub(color);
  if (!hub) return {};
  return pageMetadata({
    title: hub.seoTitle,
    path: `/colors/${hub.slug}`,
    description: hub.seoDescription,
    keywords: hub.keywords
  });
}

export default async function ColorDetailPage({
  params
}: {
  params: Promise<{ color: string }>;
}) {
  await ensureLiveCatalog();
  const { color } = await params;
  const hub = getColorVariantHub(color);
  if (!hub) notFound();

  const matching = products
    .filter((p) => p.published && hub.matchesProduct(p))
    .sort(compareShowcaseProducts);

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Colours", path: "/colors" },
    { name: hub.name, path: `/colors/${hub.slug}` }
  ]);
  const faqSchema = faqJsonLd(hub.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: hub.headline,
    path: `/colors/${hub.slug}`,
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
          { label: "Colours", href: "/colors" },
          { label: hub.name }
        ]}
        title={hub.headline}
        lead={hub.contrastNote}
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="inline-flex size-10 items-center justify-center rounded-full border border-black/15 shadow-sm"
              style={{ backgroundColor: hub.hex }}
              aria-hidden
            />
            <Link
              href="/colors"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Explore Other Colours
            </Link>
          </div>
        }
      />

      <Section id="color-highlights" title={`Why pick ${hub.name} finish`}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-caption font-semibold uppercase tracking-wider text-muted">Finish Specification</p>
            <p className="mt-1 font-display text-h3 font-bold text-ink">{hub.finishType}</p>
            <p className="mt-1.5 text-body-sm text-muted">{hub.contrastNote}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-caption font-semibold uppercase tracking-wider text-muted">Ideal Placement</p>
            <ul className="mt-2 space-y-1.5 text-body-sm text-ink-soft">
              {hub.bestFor.map((use) => (
                <li key={use} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <span>{use}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section id="color-products" title={`Boards available in ${hub.name} (${matching.length})`}>
        {matching.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            {matching.map((p) => {
              const matchedColour =
                productColours(p.slug, p.colours).find((c) => c.toLowerCase().includes(hub.name.toLowerCase().split(" ").pop() ?? "")) ??
                hub.name;
              const deepHref = `/product/${p.slug}?colour=${encodeURIComponent(matchedColour)}`;
              return (
                <Link
                  key={p.id}
                  href={deepHref}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-caption font-medium text-ink hover:border-primary"
                >
                  <span className="size-3 rounded-full border border-black/15" style={{ backgroundColor: hub.hex }} aria-hidden />
                  <span>{p.name} ({matchedColour})</span>
                </Link>
              );
            })}
          </div>
        )}
        <HubProductGrid products={matching} />
      </Section>

      <Section id="color-faq" title={`${hub.name} finish questions`} bordered={false}>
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
