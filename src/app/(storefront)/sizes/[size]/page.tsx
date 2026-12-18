import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HubProductGrid } from "@/components/seo/HubProductGrid";
import {
  CompactFaqAccordion,
  VisualHeaderMedia,
  VisualIconMetrics
} from "@/components/seo/SeoVisualBlocks";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ProductImage } from "@/components/ui/ProductImage";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { getCategory, getSeries, products } from "@/lib/catalog";
import { DEMO_PRICING_ENABLED } from "@/lib/config";
import { formatInr } from "@/lib/format";
import { productPath } from "@/lib/product-urls";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { findMatchingSizeVariant, getSizeVariantHub, SIZE_VARIANT_HUBS } from "@/lib/seo-sizes";
import { compareShowcaseProducts } from "@/lib/showcase-order";

export const dynamicParams = false;

export function generateStaticParams() {
  return SIZE_VARIANT_HUBS.map((sz) => ({ size: sz.slug }));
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
    keywords: hub.keywords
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

  const leadProduct = matchedProducts.find((p) => p.media.length > 0) ?? matchedProducts[0] ?? null;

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
        title={`${hub.label} Boards`}
        lead={`${hub.cmLabel} · ${hub.sqFt} sq.ft · ${matches.length} factory models`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadProduct} fallbackAlt={`${hub.label} boards`} badge={hub.cmLabel} />}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/sizes"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              All 13 Sizes
            </Link>
            <Link
              href="/guides/whiteboard-sizes-and-price-guide-india"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Size Chart
            </Link>
          </div>
        }
      />

      <VisualIconMetrics
        items={[
          { icon: "ruler", term: "Dimensions", detail: `${hub.label} (${hub.cmLabel})`, sub: `${hub.sqFt} sq.ft footprint` },
          { icon: "users", term: "Viewing Zone", detail: hub.viewingDistance, sub: hub.altLabels[0] ?? hub.cmLabel },
          {
            icon: "tag",
            term: "Price Range",
            detail:
              pricedValues.length > 0
                ? `${formatInr(Math.min(...pricedValues))} – ${formatInr(Math.max(...pricedValues))}`
                : "On Request",
            sub: "Incl. GST invoice"
          },
          { icon: "layers", term: "Available", detail: `${matches.length} Models`, sub: "Click card for Quick View" }
        ]}
      />

      {matchedProducts.length > 0 && (
        <Section id="size-products-grid" title={`Shop ${hub.label} models`} bordered={false}>
          <HubProductGrid products={matchedProducts.slice(0, 16)} />
        </Section>
      )}

      {matches.length > 0 && (
        <Section id="size-price-table" title={`Compare ${hub.label} prices & frames`} tone="sand" bordered={false}>
          <div className="overflow-x-auto rounded-xl bg-surface">
            <table className="w-full text-left text-caption sm:text-body-sm">
              <thead className="border-b border-line text-[0.6875rem] font-semibold uppercase tracking-wider text-muted sm:text-caption">
                <tr>
                  <th className="px-3 py-2.5 sm:px-5 sm:py-3">Board</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Category / Surface</th>
                  <th className="hidden px-4 py-3 md:table-cell">SKU</th>
                  <th className="px-3 py-2.5 sm:px-4 sm:py-3">Price</th>
                  <th className="px-3 py-2.5 text-right sm:px-5 sm:py-3">Select</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {matches.map(({ product: p, variant: v }) => {
                  const cat = getCategory(p.categoryId);
                  const ser = getSeries(p.seriesId);
                  const showPrice =
                    DEMO_PRICING_ENABLED && !p.enquiryOnly && v.priceMode !== "on_request" && v.priceInr !== null;
                  const href = `${productPath(p)}?size=${encodeURIComponent(v.size.label)}`;
                  return (
                    <tr key={p.id} className="hover:bg-subtle/35">
                      <td className="px-3 py-2.5 sm:px-5 sm:py-3">
                        <Link href={href} className="flex items-center gap-2.5 font-semibold text-ink hover:text-primary sm:gap-3">
                          <span className="size-9 shrink-0 overflow-hidden rounded-md bg-page sm:size-11">
                            <ProductImage asset={p.media[0] ?? null} name={p.name} categoryId={p.categoryId} sizes="44px" className="size-full object-contain p-1" />
                          </span>
                          <span className="min-w-0">
                            <span className="line-clamp-2 block">{p.name}</span>
                            {ser && <span className="block text-[0.6875rem] font-normal text-muted sm:text-caption">{ser.name}</span>}
                          </span>
                        </Link>
                      </td>
                      <td className="hidden px-4 py-3 text-caption text-ink-soft sm:table-cell">
                        <p>{cat?.name ?? p.categoryId}</p>
                        <p className="text-muted">{p.surface}</p>
                      </td>
                      <td className="hidden px-4 py-3 font-mono text-caption text-muted md:table-cell">{v.sku}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink sm:px-4 sm:py-3">
                        {showPrice ? formatInr(Number(v.priceInr)) : "Quote"}
                      </td>
                      <td className="px-3 py-2.5 text-right sm:px-5 sm:py-3">
                        <Link
                          href={href}
                          className="inline-flex items-center rounded-full bg-subtle px-2.5 py-1 text-[0.6875rem] font-semibold text-ink hover:bg-primary hover:text-onprimary sm:px-3.5 sm:py-1.5 sm:text-caption"
                        >
                          Select →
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

      <Section id="size-faq" title={`${hub.label} quick questions`} bordered={false}>
        <CompactFaqAccordion faqs={hub.faqs} />
      </Section>
    </>
  );
}
