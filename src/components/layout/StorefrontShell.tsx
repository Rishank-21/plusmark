import { Suspense, type ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { OfferTickerStrip } from "@/components/layout/OfferTickerStrip";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { FloatingCartFab } from "@/components/layout/FloatingCartFab";
import { MobileChromeProvider } from "@/components/layout/MobileChrome";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { LiveCatalogHydrator } from "@/components/layout/LiveCatalogHydrator";
import { StorefrontThemeProvider } from "@/components/layout/StorefrontThemeProvider";
import { TopNavProgress } from "@/components/layout/TopNavProgress";
import { AnalyticsTracker } from "@/components/layout/AnalyticsTracker";
import { compactLiveCatalog } from "@/lib/catalog";
import { ensureHeaderNav, ensureLiveCatalog, ensureStorefrontTheme } from "@/lib/backend/server";
import { buildGlobalStorefrontGraphJsonLd } from "@/lib/seo-schema";

export async function StorefrontShell({ children }: { children: ReactNode }) {
  const [live, headerNav, storefrontTheme] = await Promise.all([
    ensureLiveCatalog(),
    ensureHeaderNav(),
    ensureStorefrontTheme()
  ]);
  const clientLive = process.env.NEXT_OUTPUT_MODE === "export" ? null : compactLiveCatalog(live);
  const globalGraphJsonLd = buildGlobalStorefrontGraphJsonLd();

  return (
    <StorefrontThemeProvider initialTheme={storefrontTheme}>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(globalGraphJsonLd) }}
      />
      <MobileChromeProvider>
        <LiveCatalogHydrator live={clientLive} />
        <AnalyticsTracker />
        <Suspense fallback={null}>
          <TopNavProgress />
        </Suspense>
        <div
          data-surface="storefront"
          className="flex min-h-dvh flex-col overflow-x-clip pb-[calc(var(--pm-nav-h)+env(safe-area-inset-bottom))] lg:pb-0"
        >
          <Header initialNav={headerNav} />
          <OfferTickerStrip />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
          <FloatingCartFab />
          <CartDrawer />
          <MobileTabBar />
        </div>
      </MobileChromeProvider>
    </StorefrontThemeProvider>
  );
}
