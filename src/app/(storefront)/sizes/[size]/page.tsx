import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import { PageHeader, Section } from "@/components/static/Editorial";
import { getCategory, getSeries, products } from "@/lib/catalog";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { formatInr } from "@/lib/format";
import { compareShowcaseProducts } from "@/lib/showcase-order";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { findMatchingSizeVariant, getSizeVariantHub, SIZE_VARIANT_HUBS } from "@/lib/seo-sizes";

export const dynamicParams = false;

export function generateStaticParams() {
  return SIZE_VARIANT_HUBS.map((s) => ({ size: s.slug }));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ size: string }>;
}): Promise<Metadata> {
  const { size } = await params;
  const hub = getSizeVariantHub(size);
  if (!hub) return {};
  return pageMetadata({
    title: hub.seoTitle,
    path: `/sizes/${hub.slug}`,
    description: hub.seoDescription,
    keywords: [...hub.keywords, ...hub.altLabels]
  });
}

export default async function SizeDetailPage({
  params
}: {
  params: Promise<{ size: string }>;
}) {
  await ensureLiveCatalog();
  const { size } = await params;
  const hub = getSizeVariantHub(size);
  if (!hub) notFound();

  const matches = products
    .filter((p) => p.published)
    .map((p) => ({ product: p, variant: findMatchingSizeVariant(p, hub) }))
    .filter((x): x is { product: (typeof products)[number]; variant: NonNullable<ReturnType<typeof findMatchingSizeVariant>> } => Boolean(x.variant))
    .sort((a, b) => compareShowcaseProducts(a.product, b.product));

  const matchedProducts = matches.map((m) => m.product);
  const pricedValues = DEMO_PRICING_ENABLED
    ? matches
        .filter((m) => !m.product.enquiryOnly && m.variant.priceMode !== "on_request" && m.variant.priceInr !== null)
        .map((m) => Number(m.variant.priceInr))
    : [];

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Sizes", path: "/sizes" },
    { name: hub.label, path: `/sizes/${hub.slug}` }
  ]);
  const faqSchema = faqJsonLd(hub.faqs);
  const itemListSchema = buildItemListJsonLd({
    name: `${hub.label} (${hub.cmLabel}) Writing & Notice Boards`,
    path: `/sizes/${hub.slug}`,
    products: matchedProducts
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
          { label: "Sizes", href: "/sizes" },
          { label: hub.label }
        ]}
        title={`${hub.label} Boards (${hub.cmLabel}) — Sizes, Prices & Frame Grades`}
        lead={hub.idealRoom}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/guides/whiteboard-sizes-and-price-guide-india"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              Read Full Size Chart
            </Link>
            <Link
              href="/sizes"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              All 13 Sizes
            </Link>
          </div>
        }
      />

      <Section id="size-specs" title={`${hub.label} quick specs`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-caption uppercase tracking-wider text-muted">Dimensions</p>
            <p className="mt-1 font-display text-h3 font-bold text-ink">{hub.label}</p>
            <p className="text-caption text-muted">{hub.cmLabel} · {hub.sqFt} sq.ft</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-caption uppercase tracking-wider text-muted">Also Searched As</p>
            <p className="mt-1 font-display text-h3 font-bold text-ink">{hub.altLabels[0] ?? hub.label}</p>
            <p className="text-caption text-muted">{hub.altLabels.slice(1).join(" · ") || hub.cmLabel}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-caption uppercase tracking-wider text-muted">Viewing Distance</p>
            <p className="mt-1 font-display text-h3 font-bold text-ink">{hub.viewingDistance}</p>
            <p className="text-caption text-muted">Recommended clarity zone</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-caption uppercase tracking-wider text-muted">Price Range (Incl. GST)</p>
            <p className="mt-1 font-display text-h3 font-bold text-ink">
              {pricedValues.length > 0
                ? `${formatInr(Math.min(...pricedValues))} – ${formatInr(Math.max(...pricedValues))}`
                : "Factory Quote"}
            </p>
            <p className="text-caption text-muted">{matches.length} models built in {hub.label}</p>
          </div>
        </div>
      </Section>

      {matches.length > 0 && (
        <Section id="size-price-table" title={`Compare all ${hub.label} boards side-by-side`}>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[640px] text-left text-body-sm">
              <thead className="bg-subtle/60 text-caption font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3">Model &amp; Grade</th>
                  <th className="px-4 py-3">Category / Surface</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Price (Incl. GST)</th>
                  <th className="px-5 py-3 text-right">Select Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {matches.map(({ product: p, variant: v }) => {
                  const cat = getCategory(p.categoryId);
                  const ser = getSeries(p.seriesId);
                  const showPrice =
                    DEMO_PRICING_ENABLED && !p.enquiryOnly && v.priceMode !== "on_request" && v.priceInr !== null;
                  const href = `/product/${p.slug}?size=${encodeURIComponent(v.size.label)}`;
                  return (
                    <tr key={p.id} className="hover:bg-subtle/35">
                      <td className="px-5 py-3.5">
                        <Link href={href} className="font-semibold text-ink hover:text-primary">
                          {p.name}
                        </Link>
                        {ser && <p className="text-caption text-muted">{ser.name}</p>}
                      </td>
                      <td className="px-4 py-3.5 text-caption text-ink-soft">
                        <p>{cat?.name ?? p.categoryId}</p>
                        <p className="text-muted">{p.surface}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-caption text-muted">{v.sku}</td>
                      <td className="px-4 py-3.5 font-semibold text-ink">
                        {showPrice ? formatInr(Number(v.priceInr)) : "On request"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={href}
                          className="inline-flex items-center rounded-full bg-subtle px-3.5 py-1.5 text-caption font-semibold text-ink hover:bg-ink hover:text-page"
                        >
                          Open {hub.label} →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {matchedProducts.length > 0 && (
        <Section id="size-products-grid" title={`${hub.label} visual catalogue`}>
          <HubProductGrid products={matchedProducts.slice(0, 16)} />
        </Section>
      )}

      <Section id="size-faq" title={`${hub.label} sizing questions`} bordered={false}>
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
