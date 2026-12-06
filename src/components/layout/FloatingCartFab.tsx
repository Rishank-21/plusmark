"use client";

import { usePathname } from "next/navigation";
import { ShoppingCart } from "lucide-react";
import { useMobileChrome } from "@/components/layout/MobileChrome";
import { classNames, formatInr } from "@/lib/format";
import { useCart } from "@/state/cart";

export function FloatingCartFab() {
  const pathname = usePathname();
  const cart = useCart();
  const mobile = useMobileChrome();

  if (!cart.hydrated || cart.count === 0 || cart.drawerOpen) return null;
  if (mobile.menuOpen || mobile.categoriesOpen || mobile.searchOpen) return null;
  if (pathname.startsWith("/checkout") || pathname.startsWith("/cart")) return null;

  const isProductPage = pathname.startsWith("/product/");
  const subtotal = cart.totals.subtotalInr;

  return (
    <button
      type="button"
      onClick={cart.openDrawer}
      aria-label={`Open cart (${cart.count} ${cart.count === 1 ? "item" : "items"})`}
      className={classNames(
        "group fixed right-4 z-[220] items-stretch overflow-hidden rounded-full shadow-lift transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-page lg:bottom-6 lg:right-6",
        isProductPage
          ? "hidden lg:inline-flex"
          : "inline-flex bottom-[calc(var(--pm-nav-h)+0.75rem+env(safe-area-inset-bottom))]"
      )}
    >
      <span className="inline-flex items-center gap-2 bg-[#0284C7] px-3.5 py-3 text-white transition-colors group-hover:bg-[#0369A1] sm:px-4 sm:py-3.5">
        <ShoppingCart className="size-4 shrink-0 sm:size-[18px]" aria-hidden />
        <span className="text-caption font-semibold tabular-nums sm:text-body-sm">
          Cart ({cart.count})
        </span>
      </span>
      {subtotal !== null && (
        <span className="inline-flex items-center bg-[#15803D] px-3.5 py-3 text-caption font-bold tabular-nums text-white transition-colors group-hover:bg-[#166534] sm:px-4 sm:py-3.5 sm:text-body-sm">
          {formatInr(subtotal)}
        </span>
      )}
    </button>
  );
}
