export const revalidate = 60;
import { ensureHeroConfig, ensureLiveCatalog, ensureMidBannerConfig } from "@/lib/backend/server";
import { ServiceStickersRow } from "@/components/commerce/ServiceStickersRow";
import { ProductBenefits } from "@/components/home/Story";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { MidOfferBanner } from "@/components/home/MidOfferBanner";
import { Reviews } from "@/components/home/Reviews";
import { Selection } from "@/components/home/Selection";
import { ShopByCategory } from "@/components/home/ShopByCategory";
import { ShopByCollection } from "@/components/home/ShopByCollection";
import type { Metadata } from "next";
import { categories, products, seriesList } from "@/lib/catalog";
import { buildCollectionSeriesCards } from "@/lib/collection-cards";
import { buildShopCategoryItems } from "@/lib/category-cards";
import { buildHomeSelections } from "@/lib/home-sections";
import { META_TITLE_SUFFIX } from "@/lib/config";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: META_TITLE_SUFFIX,
  absoluteTitle: true,
  path: "/",
  description:
    "Shop Plusmark writing boards, chalk boards, notice boards, magnetic and ceramic boards, stands and school benches. Made in Ahmedabad and delivered across India."
});

export default async function HomePage() {
  const [, heroConfig, midBannerConfig] = await Promise.all([
    ensureLiveCatalog(),
    ensureHeroConfig(),
    ensureMidBannerConfig()
  ]);
  const { featured, more } = buildHomeSelections();
  const categoryItems = buildShopCategoryItems(categories, products);
  const collectionItems = buildCollectionSeriesCards(seriesList, products);

  return (
    <>
      <HeroCarousel initialConfig={heroConfig} />
      <ServiceStickersRow variant="hero-strip" />
      <ShopByCategory items={categoryItems} totalProducts={products.length} />
      <Selection
        products={featured}
        id="featured"
        heading="Explore Boards — By Frame Series"
        lead="Metallic Premium, Eco Premium, Deluxe Standard & Eco Regular arranged by frame grade."
        tone="canvas"
        showDivider={false}
      />
      <ShopByCollection items={collectionItems} />
      <MidOfferBanner initialConfig={midBannerConfig} />
      <Selection
        products={more}
        id="more"
        heading="Shop by Board — Whiteboards, Chalkboards & Pinboards"
        lead="Whiteboards, Chalkboards, Pinboards with fabric colours, and Double-Sided boards across every frame."
        tone="canvas"
        showCustomSizeNote={false}
      />
      <ProductBenefits />
      <Reviews />
    </>
  );
}
