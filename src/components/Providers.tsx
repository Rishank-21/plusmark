"use client";

import { CartProvider } from "@/state/cart";
import { RecentlyViewedProvider } from "@/state/recently-viewed";
import { SessionProvider } from "@/state/session";
import { ToastProvider } from "@/state/toast";
import { WishlistProvider } from "@/state/wishlist";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ToastProvider>
        <WishlistProvider>
          <CartProvider>
            <RecentlyViewedProvider>{children}</RecentlyViewedProvider>
          </CartProvider>
        </WishlistProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
