"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/commerce/ProductCard";
import { QuickView } from "@/components/commerce/QuickView";
import { useCatalogRevision } from "@/lib/backend/use-catalog-revision";
import { buildHomeSelections } from "@/lib/home-sections";
import { classNames } from "@/lib/format";
import type { Product } from "@/types";

type FrameFilterId = "all" | "metallic-premium" | "eco-premium" | "deluxe-standard" | "eco-regular";
type BoardGroupFilterId = "all" | "white-boards" | "chalk-boards" | "notice-boards" | "double-sided-boards" | "other";
type MagnetFilterId = "all" | "magnetic" | "non-magnetic" | "ceramic";

const FRAME_FILTERS: { id: FrameFilterId; label: string }[] = [
  { id: "all", label: "All Frames" },
  { id: "metallic-premium", label: "Metallic Premium" },
  { id: "eco-premium", label: "Eco Premium" },
  { id: "deluxe-standard", label: "Deluxe Standard" },
  { id: "eco-regular", label: "Eco Regular" }
];

const BOARD_GROUP_FILTERS: { id: BoardGroupFilterId; label: string; match: (p: Product) => boolean }[] = [
  { id: "all", label: "All Boards", match: () => true },
  { id: "white-boards", label: "Whiteboards", match: (p) => p.categoryId === "white-boards" },
  { id: "chalk-boards", label: "Chalkboards", match: (p) => p.categoryId === "chalk-boards" },
  {
    id: "notice-boards",
    label: "Notice & Pinboards",
    match: (p) => p.categoryId === "notice-boards" || p.categoryId === "acrylic-door-cover-notice-boards"
  },
  { id: "double-sided-boards", label: "Double-Sided", match: (p) => p.categoryId === "double-sided-boards" || p.doubleSided },
  {
    id: "other",
    label: "Display & Stands",
    match: (p) =>
      !["white-boards", "chalk-boards", "notice-boards", "acrylic-door-cover-notice-boards", "double-sided-boards"].includes(
        p.categoryId
      )
  }
];

const MAGNET_FILTERS: { id: MagnetFilterId; label: string; match: (p: Product) => boolean }[] = [
  { id: "all", label: "All Surfaces", match: () => true },
  { id: "magnetic", label: "Magnetic", match: (p) => p.magnetic || p.boardType === "magnetic" || p.boardType === "ceramic" },
  { id: "non-magnetic", label: "Non-Magnetic", match: (p) => !p.magnetic && p.boardType === "non-magnetic" },
  { id: "ceramic", label: "Ceramic Steel", match: (p) => p.boardType === "ceramic" }
];

function FilterChip({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={classNames(
        "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-0 px-3.5 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        active
          ? "bg-primary text-onprimary"
          : "bg-subtle/75 text-ink hover:bg-[var(--pm-paper-soft)]"
      )}
    >
      {children}
    </button>
  );
}

export function Selection({
  products: initialProducts,
  heading,
  lead,
  id,
  filterKind,
  tone = "canvas",
  showCustomSizeNote = true,
  showDivider = true
}: {
  products: Product[];
  heading: string;
  lead?: string;
  id: string;
  filterKind?: "frame" | "board";
  tone?: "canvas" | "surface";
  showCustomSizeNote?: boolean;
  showDivider?: boolean;
}) {
  const rev = useCatalogRevision();
  const [quick, setQuick] = useState<Product | null>(null);
  const [frameFilter, setFrameFilter] = useState<FrameFilterId>("all");
  const [boardGroup, setBoardGroup] = useState<BoardGroupFilterId>("all");
  const [magnetFilter, setMagnetFilter] = useState<MagnetFilterId>("all");
  const headingId = `selection-${id}`;

  const products = useMemo(() => {
    if (rev === 0 || (id !== "featured" && id !== "more")) return initialProducts;
    const selections = buildHomeSelections();
    return id === "featured" ? selections.featured : selections.more;
  }, [rev, id, initialProducts]);

  const availableFrameFilters = useMemo(() => {
    if (filterKind !== "frame") return [];
    return FRAME_FILTERS.filter(
      (f) => f.id === "all" || products.some((p) => (p.frameSeries ?? p.seriesId) === f.id)
    );
  }, [filterKind, products]);

  const availableBoardGroups = useMemo(() => {
    if (filterKind !== "board") return [];
    return BOARD_GROUP_FILTERS.filter((g) => g.id === "all" || products.some(g.match));
  }, [filterKind, products]);

  const availableMagnetFilters = useMemo(() => {
    if (filterKind !== "board") return [];
    return MAGNET_FILTERS.filter((m) => m.id === "all" || products.some(m.match));
  }, [filterKind, products]);

  const filteredProducts = useMemo(() => {
    if (filterKind === "frame" && frameFilter !== "all") {
      return products.filter((p) => (p.frameSeries ?? p.seriesId) === frameFilter);
    }
    if (filterKind === "board") {
      const groupFn = BOARD_GROUP_FILTERS.find((g) => g.id === boardGroup)?.match;
      const magnetFn = MAGNET_FILTERS.find((m) => m.id === magnetFilter)?.match;
      return products.filter((p) => (!groupFn || groupFn(p)) && (!magnetFn || magnetFn(p)));
    }
    return products;
  }, [products, filterKind, frameFilter, boardGroup, magnetFilter]);

  if (products.length === 0) return null;

  return (
    <section
      className={classNames(
        "py-10 sm:py-12 lg:py-16",
        showDivider && "border-t border-line",
        tone === "surface" ? "bg-surface" : "bg-page"
      )}
      aria-labelledby={headingId}
    >
      <div className="pm-shell">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5 sm:gap-4">
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <h2 id={headingId} className="font-display text-[1.375rem] font-extrabold leading-7 text-ink sm:text-h2 sm:leading-[1.15]">
              {heading}
            </h2>
            {lead && <p className="line-clamp-2 max-w-[58ch] text-body-sm leading-relaxed text-muted sm:line-clamp-none">{lead}</p>}
          </div>
          <Link href="/shop" className="-my-2 inline-flex min-h-11 items-center gap-2 text-body-sm font-medium text-ink underline-offset-4 hover:underline lg:my-0 lg:min-h-0">
            View all products
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </header>

        {filterKind === "frame" && availableFrameFilters.length > 1 && (
          <div
            className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible"
            role="group"
            aria-label="Filter boards by frame series"
          >
            {availableFrameFilters.map((chip) => (
              <FilterChip
                key={chip.id}
                active={frameFilter === chip.id}
                onClick={() => setFrameFilter(chip.id)}
              >
                {chip.label}
              </FilterChip>
            ))}
          </div>
        )}

        {filterKind === "board" && (availableBoardGroups.length > 1 || availableMagnetFilters.length > 1) && (
          <div className="mb-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            {availableBoardGroups.length > 1 && (
              <div
                className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                role="group"
                aria-label="Filter by board type"
              >
                {availableBoardGroups.map((chip) => (
                  <FilterChip
                    key={chip.id}
                    active={boardGroup === chip.id}
                    onClick={() => setBoardGroup(chip.id)}
                  >
                    {chip.label}
                  </FilterChip>
                ))}
              </div>
            )}

            {availableMagnetFilters.length > 1 && (
              <div
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                role="group"
                aria-label="Filter by surface magnet option"
              >
                {availableMagnetFilters.map((chip) => (
                  <FilterChip
                    key={chip.id}
                    active={magnetFilter === chip.id}
                    onClick={() => setMagnetFilter(chip.id)}
                  >
                    {chip.label}
                  </FilterChip>
                ))}
              </div>
            )}
          </div>
        )}

        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
            {filteredProducts.map((product, index) => (
              <ProductCard key={product.slug} product={product} priority={index < 5} onQuickView={setQuick} />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-subtle/40 px-5 py-6">
            <p className="text-body-sm text-muted">No boards match that combination yet.</p>
            <button
              type="button"
              onClick={() => {
                setFrameFilter("all");
                setBoardGroup("all");
                setMagnetFilter("all");
              }}
              className="rounded-full bg-surface px-4 py-2 text-caption font-semibold text-ink hover:bg-hair"
            >
              Show all boards
            </button>
          </div>
        )}

        {showCustomSizeNote && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-5 sm:mt-8 sm:gap-4 sm:pt-6">
            <p className="text-caption text-muted sm:text-body-sm">Looking for a size that is not listed? Boards are cut to order.</p>
            <Link
              href="/contact"
              className="pm-paper-slip inline-flex h-11 items-center rounded-full px-5 text-body-sm font-medium transition-opacity hover:opacity-85"
            >
              Ask about a custom size
            </Link>
          </div>
        )}
      </div>

      <QuickView product={quick} open={quick !== null} onClose={() => setQuick(null)} />
    </section>
  );
}
