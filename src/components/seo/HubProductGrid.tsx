"use client";

import { useMemo, useState } from "react";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { getProduct, isStorefrontListed } from "@/lib/catalog";
import type { Product } from "@/types";

export function HubProductGrid({ products }: { products: Product[] }) {
  const rev = useCatalogRevision();
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  const visibleProducts = useMemo(
    () =>
      products
        .map((p) => (rev > 0 ? getProduct(p.slug) ?? p : p))
        .filter(isStorefrontListed),
    [products, rev]
  );

  if (visibleProducts.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {visibleProducts.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            priority={index < 4}
            onQuickView={setQuickViewProduct}
          />
        ))}
      </div>
      <QuickView
        product={quickViewProduct}
        open={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </>
  );
}
