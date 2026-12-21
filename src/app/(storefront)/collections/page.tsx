export const revalidate = 60;
import { ensureLiveCatalog } from "@/lib/backend/server";
import type { Metadata } from "next";
import { CategoryCampaignBanner } from "@/components/commerce/CategoryCampaignBanner";
import { getLiveCollections } from "@/components/static/collection-data";
import { PageHeader } from "@/components/static/Editorial";
import { CollectionBrowser, type BrowseCollection } from "@/components/static/CollectionBrowser";
import { posterForCollectionSlug } from "@/lib/poster-library";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Collections & Series",
  path: "/collections",
  description: "Browse Plusmark collections and product series."
});

export default async function CollectionsPage() {
  await ensureLiveCatalog();
  const liveCollections = getLiveCollections();
  const featuredBanner = posterForCollectionSlug("metallic-premium");
  const items: BrowseCollection[] = liveCollections
    .map((collection) => {
      const selected = collection.select();
      const lead = selected.find((product) => product.media.length > 0);
      return {
        slug: collection.slug,
        name: collection.name,
        kind: collection.kind,
        blurb: collection.blurb,
        count: selected.length,
        media: collection.image ?? lead?.media[0] ?? null,
        productName: lead?.name ?? collection.name,
        categoryId: lead?.categoryId
      };
    })
    .filter((item) => item.count > 0);

  return (
    <>
      <PageHeader
        trail={[{ label: "Home", href: "/" }, { label: "Collections" }]}
        title="Collections & Series"
        lead="Explore curated product collections and engineering series."
        compact
        bordered={false}
      />
      {featuredBanner && (
        <div className="pm-shell pt-2 sm:pt-4">
          <CategoryCampaignBanner poster={featuredBanner} />
        </div>
      )}
      <CollectionBrowser items={items} />
    </>
  );
}
