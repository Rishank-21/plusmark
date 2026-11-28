"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useStorefrontTheme } from "@/components/layout/StorefrontThemeProvider";
import { categories, products } from "@/lib/catalog";
import { buildShopCategoryItems, type ShopCategorySummary } from "@/lib/category-cards";
import { classNames } from "@/lib/format";
import { cloudinaryLoader, imageUrl, isCloudinaryPublicId } from "@/lib/media";

function deliveryProps(publicId: string) {
  return isCloudinaryPublicId(publicId) ? { loader: cloudinaryLoader } : { unoptimized: true as const };
}

export function ShopByCategory({
  items,
  totalProducts
}: {
  items?: ShopCategorySummary[];
  totalProducts?: number;
}) {
  const resolvedItems = items ?? buildShopCategoryItems(categories, products);
  const resolvedTotal = totalProducts ?? products.length;
  const { mode } = useStorefrontTheme();

  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const photographed = resolvedItems.filter((c) => Boolean(c.image && !failedIds[c.image]));

  return (
    <section className="border-b border-line bg-surface py-6 sm:py-8 lg:py-10" aria-labelledby="categories-heading">
      <div className="pm-shell">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
          <h2
            id="categories-heading"
            className="scroll-mt-32 font-display text-[1.25rem] font-extrabold leading-tight tracking-[-0.015em] text-ink sm:text-[1.4375rem]"
          >
            Shop by category
          </h2>
          <Link
            href="/shop"
            className="-my-1.5 inline-flex min-h-11 items-center gap-1.5 text-body-sm font-medium text-ink underline-offset-4 hover:underline lg:my-0 lg:min-h-0"
          >
            View all {resolvedTotal} products
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </header>

        <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-6 lg:gap-x-6 lg:gap-y-7">
          {photographed.map((category) => {
            const image = category.image!;
            return (
              <Link
                key={category.id}
                href={`/shop/${category.slug}`}
                className="group flex min-w-0 flex-col items-center gap-2 rounded-md p-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div
                  className={classNames(
                    "relative h-[4.75rem] w-full sm:h-24 lg:h-[6.5rem]",
                    mode === "dark" && "rounded-xl bg-white p-2"
                  )}
                >
                  <Image
                    src={imageUrl(image, { fit: "scale", width: 480 })}
                    alt=""
                    fill
                    {...deliveryProps(image)}
                    sizes="(max-width: 639px) 30vw, (max-width: 1023px) 22vw, 15vw"
                    onError={() => setFailedIds((prev) => ({ ...prev, [image]: true }))}
                    className={classNames(
                      "object-contain transition-transform duration-300 ease-out group-hover:scale-105",
                      mode !== "dark" && "mix-blend-multiply"
                    )}
                  />
                </div>
                <h3 className="line-clamp-2 font-display text-[0.75rem] font-bold leading-snug text-ink underline-offset-4 group-hover:underline sm:text-[0.8125rem]">
                  {category.name}
                </h3>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
