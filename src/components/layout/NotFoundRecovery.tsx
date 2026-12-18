"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Listing } from "@/components/commerce/Listing";
import { ProductApp } from "@/components/product/ProductApp";
import { ProductComparison } from "@/components/product/ProductComparison";
import { getCollection, type EditorialCollection } from "@/components/static/collection-data";
import { LinkRail, PageHeader, Section } from "@/components/static/Editorial";
import { ProductGrid } from "@/components/static/Policy";
import { ButtonLink } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/States";
import { fetchLiveCatalogBrowser } from "@/lib/backend/browser-catalog";
import { frameSiblingsFor, getCategory, getProduct, relatedProducts } from "@/lib/catalog";
import { canonicalProductSlug, productPath } from "@/lib/product-urls";
import { EMPTY_FILTERS, filterProducts, sortProducts } from "@/lib/filters";
import { orderDetailHref, orderInvoiceHref } from "@/lib/order-links";
import { posterForCategorySlug } from "@/lib/poster-library";
import type { Category, Product, Subcategory } from "@/types";

export function NotFoundRecovery() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [checkingDynamic, setCheckingDynamic] = useState(false);
  const [liveProduct, setLiveProduct] = useState<Product | null>(null);
  const [liveCategory, setLiveCategory] = useState<{ category: Category; subcategory: Subcategory | null } | null>(null);
  const [liveCollection, setLiveCollection] = useState<EditorialCollection | null>(null);

  useEffect(() => {
    const clean = pathname.replace(/\/+$/, "");
    setLiveProduct(null);
    setLiveCategory(null);
    setLiveCollection(null);

    if (clean === "/shop/notice-boards/notice-boards-adc") {
      router.replace("/shop/acrylic-door-cover-notice-boards");
      return;
    }

    const invoiceMatch = clean.match(/^\/account\/orders\/([^/]+)\/invoice$/);
    if (invoiceMatch) {
      router.replace(orderInvoiceHref(decodeURIComponent(invoiceMatch[1])));
      return;
    }

    const orderMatch = clean.match(/^\/account\/orders\/([^/]+)$/);
    if (orderMatch && orderMatch[1] !== "view" && orderMatch[1] !== "invoice") {
      router.replace(orderDetailHref(decodeURIComponent(orderMatch[1])));
      return;
    }

    const productMatch = clean.match(/^\/product\/([^/]+)$/);
    const shopMatch = clean.match(/^\/shop\/([^/]+)(?:\/([^/]+))?$/);
    const collectionMatch = clean.match(/^\/collections\/([^/]+)$/);

    if (productMatch || shopMatch || collectionMatch) {
      let alive = true;
      setCheckingDynamic(true);
      void fetchLiveCatalogBrowser(true)
        .then(() => {
          if (!alive) return;
          if (productMatch) {
            const rawSlug = decodeURIComponent(productMatch[1]);
            const found = getProduct(rawSlug);
            if (found) {
              const targetPath = productPath(found);
              if (canonicalProductSlug(found) !== rawSlug) {
                router.replace(targetPath);
                return;
              }
              setLiveProduct(found);
            }
            return;
          }
          if (shopMatch) {
            const cat = getCategory(decodeURIComponent(shopMatch[1]));
            if (!cat) return;
            const subSlug = shopMatch[2] ? decodeURIComponent(shopMatch[2]) : null;
            if (subSlug) {
              const sub = cat.subcategories.find((s) => s.id === subSlug) ?? null;
              if (sub) setLiveCategory({ category: cat, subcategory: sub });
              return;
            }
            setLiveCategory({ category: cat, subcategory: null });
            return;
          }
          if (collectionMatch) {
            const col = getCollection(decodeURIComponent(collectionMatch[1]));
            if (col) setLiveCollection(col);
          }
        })
        .finally(() => {
          if (alive) setCheckingDynamic(false);
        });
      return () => {
        alive = false;
      };
    }
  }, [pathname, router]);

  if (checkingDynamic) {
    return (
      <section className="pm-shell py-2xl" role="status" aria-live="polite">
        <span className="sr-only">Checking catalogue</span>
        <Skeleton className="h-6 w-48" />
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <Skeleton className="aspect-square w-full" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </section>
    );
  }

  if (liveProduct) {
    const related = relatedProducts(liveProduct, 5);
    return (
      <ProductApp
        product={liveProduct}
        related={related}
        siblings={frameSiblingsFor(liveProduct)}
        comparison={<ProductComparison slug={liveProduct.slug} embedded />}
      />
    );
  }

  if (liveCategory) {
    const { category, subcategory } = liveCategory;
    const filters = {
      ...EMPTY_FILTERS,
      categoryId: category.id,
      subcategoryId: subcategory?.id ?? null
    };
    const all = sortProducts(filterProducts(filters), "featured");
    const basePath = subcategory ? `/shop/${category.slug}/${subcategory.id}` : `/shop/${category.slug}`;
    return (
      <Listing
        basePath={basePath}
        lockedCategoryId={category.id}
        lockedSubcategoryId={subcategory?.id ?? undefined}
        filters={filters}
        sort="featured"
        page={1}
        perPage={12}
        results={all.slice(0, 12)}
        total={all.length}
        heading={subcategory ? `${category.name} · ${subcategory.name}` : category.name}
        description={category.description}
        trail={
          subcategory
            ? [
                { label: "Home", href: "/" },
                { label: "Shop", href: "/shop" },
                { label: category.name, href: `/shop/${category.slug}` },
                { label: subcategory.name }
              ]
            : [{ label: "Home", href: "/" }, { label: "Shop", href: "/shop" }, { label: category.name }]
        }
        campaignPoster={posterForCategorySlug(category.slug)}
      />
    );
  }

  if (liveCollection) {
    const selected = liveCollection.select();
    return (
      <>
        <PageHeader
          trail={[
            { label: "Home", href: "/" },
            { label: "Collections", href: "/collections" },
            { label: liveCollection.name }
          ]}
          title={liveCollection.name}
          lead={`${liveCollection.kind} · ${liveCollection.blurb}`}
          compact
          bordered={false}
        />
        <Section id="collection-products" title={`Products in this ${liveCollection.kind.toLowerCase()}`} bordered={false}>
          <ProductGrid products={selected} />
        </Section>
      </>
    );
  }

  return (
    <section className="pm-shell py-4xl">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-start">
        <div className="flex flex-col items-start gap-5">
          <p className="pm-eyebrow">404 · Page not found</p>
          <h1 className="balance max-w-[16ch] font-display text-display">This page is not on the board.</h1>
          <p className="max-w-reading text-body leading-relaxed text-muted">
            The address may have changed, or the product or collection may no longer be published. The full catalogue
            and the Plusmark desk are both still available.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink href="/shop" size="lg">
              Browse all products
            </ButtonLink>
            <ButtonLink href="/contact" variant="secondary" size="lg">
              Contact support
            </ButtonLink>
          </div>
        </div>
        <LinkRail
          title="Useful destinations"
          links={[
            { label: "Plusmark collections", href: "/collections", note: "Series & formats" },
            { label: "Browse all boards", href: "/shop", note: "Every category & size" },
            { label: "Frequently asked questions", href: "/faq", note: "Published answers" },
            { label: "Return to the homepage", href: "/" }
          ]}
        />
      </div>
    </section>
  );
}
