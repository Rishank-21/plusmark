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
import { ensureLiveCatalog } from "@/lib/backend/server";
import { products } from "@/lib/catalog";
import { productColours } from "@/lib/product-colours";
import { productPath } from "@/lib/product-urls";
import { breadcrumbJsonLd, faqJsonLd, pageMetadata } from "@/lib/seo";
import { COLOR_VARIANT_HUBS, getColorVariantHub } from "@/lib/seo-colors";
import { buildItemListJsonLd } from "@/lib/seo-schema";
import { compareShowcaseProducts } from "@/lib/showcase-order";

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

  const leadProduct = matching.find((p) => p.media.length > 0) ?? matching[0] ?? null;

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
        lead={`${hub.finishType} · ${matching.length} factory models`}
        compact
        bordered={false}
        media={<VisualHeaderMedia product={leadProduct} fallbackAlt={hub.headline} badge={hub.name} swatchHex={hub.hex} />}
        aside={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/colors"
              className="rounded-full bg-primary px-4 py-2 text-body-sm font-semibold text-onprimary hover:bg-primary-strong"
            >
              All 6 Colours
            </Link>
            <Link
              href="/shop/notice-boards"
              className="rounded-full border border-line bg-surface px-4 py-2 text-body-sm font-medium text-ink hover:border-primary/50"
            >
              Browse Notice Boards
            </Link>
          </div>
        }
      />

      <VisualIconMetrics
        items={[
          { icon: "palette", term: "Colour", detail: hub.name, sub: hub.finishType },
          { icon: "layers", term: "Available", detail: `${matching.length} Models`, sub: "Open any card with shade selected" },
          { icon: "users", term: "Best For", detail: hub.bestFor[0] ?? "Corridors & Offices", sub: hub.bestFor.slice(1, 3).join(" · ") }
        ]}
      />

      <Section id="color-products" title={`Shop ${hub.name} boards`} bordered={false}>
        <HubProductGrid products={matching} />
        {matching.length > 0 && (
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:mt-6 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {matching.map((p) => {
              const matchedColour =
                productColours(p.slug, p.colours).find((c) => c.toLowerCase().includes(hub.name.toLowerCase().split(" ").pop() ?? "")) ??
                hub.name;
              const deepHref = `${productPath(p)}?colour=${encodeURIComponent(matchedColour)}`;
              return (
                <Link
                  key={p.id}
                  href={deepHref}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full bg-subtle/70 px-3.5 py-1.5 text-caption font-medium text-ink transition-colors hover:bg-primary hover:text-onprimary"
                >
                  <span className="size-3 rounded-full border border-black/15" style={{ backgroundColor: hub.hex }} aria-hidden />
                  <span>{p.name} ({matchedColour})</span>
                </Link>
              );
            })}
          </div>
        )}
      </Section>

      <Section id="color-faq" title={`${hub.name} questions`} tone="sand" bordered={false}>
        <CompactFaqAccordion faqs={hub.faqs} />
      </Section>
    </>
  );
}
