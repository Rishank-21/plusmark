export const revalidate = 60;
import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, CornerDownRight, Frame, PenLine, Ruler } from "lucide-react";
import { CategoryCampaignBanner } from "@/components/commerce/CategoryCampaignBanner";
import { getCollection, getLiveCollections, relatedCollections, seriesFacts } from "@/components/static/collection-data";
import { PageHeader, Section } from "@/components/static/Editorial";
import { ProductGrid } from "@/components/static/Policy";
import { ProductImage } from "@/components/ui/ProductImage";
import { posterForCollectionSlug } from "@/lib/poster-library";
import { pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return getLiveCollections().map((collection) => ({ slug: collection.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  await ensureLiveCatalog();
  const collection = getCollection((await params).slug);
  return collection
    ? pageMetadata({
        title: collection.name,
        path: `/collections/${collection.slug}`,
        description: collection.blurb
      })
    : {};
}

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  await ensureLiveCatalog();
  const collection = getCollection((await params).slug);
  if (!collection) notFound();
  const selected = collection.select();
  const collectionBanner = posterForCollectionSlug(collection.slug);
  const series = seriesFacts(collection.slug);
  const leadProduct = selected.find((product) => product.media.length > 0) ?? null;
  const leadImage = collection.image ?? leadProduct?.media[0] ?? null;
  const related = relatedCollections(collection).map((item) => {
    const prods = item.select();
    return { item, count: prods.length, photo: item.image ?? prods.find((product) => product.media.length > 0)?.media[0] ?? null, fallbackName: prods[0]?.name ?? item.name };
  });

  const factItems = series
    ? [
        series.surface ? { term: "Writing face", detail: series.surface, icon: PenLine } : null,
        series.frame ? { term: "Frame", detail: series.frame, icon: Frame } : null,
        series.corners ? { term: "Corners", detail: series.corners, icon: CornerDownRight } : null,
        series.sizes?.length
          ? { term: "Published sizes", detail: series.sizes.map((size) => size.replace(/ /g, "\u00A0")).join(" · "), icon: Ruler }
          : null
      ].filter((x): x is NonNullable<typeof x> => Boolean(x))
    : [];

  return (
    <>
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Collections", href: "/collections" }, { label: collection.name }]}
        title={collection.name}
        lead={`${collection.kind} · ${collection.blurb}`}
        compact
        bordered={false}
        aside={
          <a
            href="#collection-products"
            className="inline-flex h-11 w-fit items-center gap-2 rounded-md border border-primary/25 px-5 text-body-sm font-medium text-brand transition-colors hover:border-primary hover:bg-primary-soft"
          >
            See all {selected.length} {selected.length === 1 ? "item" : "items"}
            <ArrowDown className="size-4" aria-hidden />
          </a>
        }
        media={
          leadImage ? (
            <div className="aspect-[16/10] overflow-hidden rounded-lg bg-surface lg:aspect-[5/4]">
              <ProductImage
                asset={leadImage}
                name={leadProduct?.name ?? collection.name}
                categoryId={leadProduct?.categoryId}
                sizes="(max-width: 1023px) 92vw, 42vw"
                priority
                className="size-full object-contain"
              />
            </div>
          ) : null
        }
      />
      {factItems.length > 0 && (
        <section
          id="series-facts"
          className="scroll-mt-48 bg-page py-16 lg:scroll-mt-52 lg:py-24"
          aria-labelledby="series-facts-heading"
        >
          <div className="pm-shell">
            <header className="mx-auto mb-12 max-w-reading text-center lg:mb-16">
              <h2 id="series-facts-heading" className="balance font-display text-h2 font-extrabold text-ink">
                Build overview
              </h2>
            </header>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-12 sm:gap-x-10 lg:grid-cols-4 lg:gap-x-12">
              {factItems.map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.term} className="flex flex-col items-center text-center">
                    <Icon className="size-7 text-ink" strokeWidth={1.4} aria-hidden />
                    <dt className="mt-5 text-caption font-medium uppercase tracking-[0.14em] text-muted">{row.term}</dt>
                    <dd className="mt-2 max-w-[22ch] text-body leading-relaxed text-ink">{row.detail}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </section>
      )}
      {collectionBanner && (
        <div className="pm-shell pt-6 sm:pt-8">
          <CategoryCampaignBanner poster={collectionBanner} hrefOverride={null} />
        </div>
      )}
      <Section id="collection-products" title={`Products in this ${collection.kind.toLowerCase()}`} bordered={false}>
        <ProductGrid products={selected} />
      </Section>
      {related.length > 0 && (
        <Section id="related-collections" title="More collections & series" tone="sand" bordered={false}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.map(({ item, count, photo, fallbackName }) => (
              <li key={item.slug}>
                <Link
                  href={`/collections/${item.slug}`}
                  prefetch={false}
                  className="group flex h-full items-center gap-4 rounded-lg bg-surface p-3 transition-shadow hover:shadow-card"
                >
                  <span className="size-20 shrink-0 overflow-hidden rounded-md bg-page">
                    {photo && (
                      <ProductImage
                        asset={photo}
                        name={fallbackName}
                        sizes="80px"
                        className="size-full object-contain p-1.5"
                      />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[0.6875rem] uppercase tracking-[0.12em] text-muted">{item.kind}</span>
                    <span className="mt-0.5 block truncate text-body-sm font-medium text-ink group-hover:text-primary-strong">
                      {item.name}
                    </span>
                    <span className="tabular mt-0.5 block text-caption text-muted">{count} items</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
