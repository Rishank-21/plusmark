import type { Metadata } from "next";
import { Cormorant_Garamond, Inter, Manrope } from "next/font/google";
import { Providers } from "@/components/Providers";
import { DevThemeSwitcher } from "@/components/dev/DevThemeSwitcher";
import { ensureSiteSeoConfig } from "@/lib/backend/server";
import { META_TITLE_SUFFIX, SITE_URL } from "@/lib/config";
import { DEFAULT_OG_IMAGE } from "@/lib/seo";
import "./globals.css";

const display = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
  variable: "--font-display"
});

const sans = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans"
});

const serif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-serif"
});

export async function generateMetadata(): Promise<Metadata> {
  const isAdminSurface =
    (process.env.NEXT_PUBLIC_APP_SURFACE ?? process.env.APP_SURFACE ?? "").trim().toLowerCase() === "admin";
  const siteSeo = isAdminSurface ? null : await ensureSiteSeoConfig().catch(() => null);
  const baseKeywords = [
    "white boards",
    "chalk boards",
    "notice boards",
    "magnetic boards",
    "ceramic boards",
    "board stands",
    "school benches",
    "Plusmark"
  ];
  const mergedKeywords = siteSeo?.defaultKeywords?.length
    ? Array.from(new Set([...siteSeo.defaultKeywords, ...baseKeywords]))
    : baseKeywords;

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: META_TITLE_SUFFIX,
      template: `%s · ${META_TITLE_SUFFIX}`
    },
    description:
      "Plusmark manufactures writing boards, chalk boards, notice boards, magnetic and ceramic boards, stands and school benches in Ahmedabad and ships across India.",
    keywords: mergedKeywords,
    manifest: "/site.webmanifest",
    icons: {
      icon: [
        { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
        { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
        { url: "/favicon-192x192.png", sizes: "192x192", type: "image/png" },
        { url: "/favicon.ico", sizes: "any" },
        { url: "/icon.svg", type: "image/svg+xml" }
      ],
      shortcut: ["/favicon.ico"],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
    },
    openGraph: {
      type: "website",
      siteName: "Plusmark",
      url: SITE_URL,
      title: META_TITLE_SUFFIX,
      description: "Quality boards, direct from Plusmark. Order writing and display boards online, delivered across India.",
      images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: "Plusmark writing and display boards" }]
    },
    twitter: {
      card: "summary_large_image",
      title: META_TITLE_SUFFIX,
      description: "Quality boards, direct from Plusmark. Order writing and display boards online, delivered across India.",
      images: [DEFAULT_OG_IMAGE]
    },
    ...(siteSeo?.googleSiteVerification
      ? { verification: { google: siteSeo.googleSiteVerification } }
      : {}),
    // Vercel preview builds must never compete with the production URLs.
    robots:
      process.env.VERCEL_ENV === "preview"
        ? { index: false, follow: false }
        : {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              "max-image-preview": "large",
              "max-video-preview": -1,
              "max-snippet": -1
            }
          }
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-IN"
      data-theme="aurora-indigo"
      className={`${display.variable} ${sans.variable} ${serif.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-page text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[999] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-body-sm focus:text-onprimary"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
        <DevThemeSwitcher />
      </body>
    </html>
  );
}
