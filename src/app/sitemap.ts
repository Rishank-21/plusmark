import type { MetadataRoute } from "next";
import { getLiveCollections } from "@/components/static/collection-data";
import { policies } from "@/components/static/policy-data";
import { ensureLiveCatalog } from "@/lib/backend/server";
import { categories, products, seriesList } from "@/lib/catalog";
import { SITE_URL } from "@/lib/config";
import { imageUrl, isCloudinaryPublicId, videoPoster, videoUrl } from "@/lib/media";
import { buyerFirstBoardName, productPath } from "@/lib/product-urls";
import { CITY_SUPPLY_HUBS } from "@/lib/seo-cities";
import { COLOR_VARIANT_HUBS } from "@/lib/seo-colors";
import { BOARD_MANUFACTURER_TYPES } from "@/lib/seo-manufacturers";
import { SEO_GUIDES } from "@/lib/seo-guides";
import { SIZE_VARIANT_HUBS } from "@/lib/seo-sizes";
import { USE_CASE_HUBS } from "@/lib/seo-use-cases";

export const dynamic = "force-static";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function absoluteMediaUrl(raw: string | null | undefined, base: string): string | null {
  if (!raw?.trim()) return null;
  const resolved = imageUrl(raw.trim(), { fit: "limit", width: 1200 });
  if (resolved.startsWith("http://") || resolved.startsWith("https://")) return resolved;
  return `${base}${resolved.startsWith("/") ? resolved : `/${resolved}`}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await ensureLiveCatalog().catch(() => null);
  const base = SITE_URL.replace(/\/$/, "");
  const seriesNameById = new Map(seriesList.map((s) => [s.id, s.name]));
  const staticRoutes = [
    "",
    "/shop",
    "/collections",
    "/manufacturers",
    "/for",
    "/sizes",
    "/colors",
    "/guides",
    "/boards-in",
    "/contact",
    "/faq",
    "/policies"
  ];
  return [
    ...staticRoutes.map((route) => ({
      url: `${base}${route}`,
      changeFrequency: route === "" || route === "/shop" ? ("weekly" as const) : ("monthly" as const),
      priority: route === "" ? 1 : 0.8
    })),
    ...products.map((product) => {
      const imgs = Array.from(
        new Set(
          product.media
            .slice(0, 8)
            .map((m) => absoluteMediaUrl(m.publicId, base))
            .filter((u): u is string => Boolean(u))
        )
      ).map(escapeXml);

      const hasCloudVideo = Boolean(product.videoId && isCloudinaryPublicId(product.videoId));
      const seriesName = product.seriesId ? seriesNameById.get(product.seriesId) ?? null : null;
      const cleanName = buyerFirstBoardName({ slug: product.slug, name: product.name, seriesName });
      const plainDesc = (product.seoDescription || product.blurb || product.description || `${cleanName} by Plusmark.`)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 220);

      return {
        url: `${base}${productPath(product)}`,
        lastModified: product.createdAt,
        changeFrequency: "weekly" as const,
        priority: 0.85,
        ...(imgs.length > 0 ? { images: imgs } : {}),
        ...(hasCloudVideo && product.videoId
          ? {
              videos: [
                {
                  title: escapeXml(
                    `${cleanName}${seriesName ? ` (${seriesName})` : ""} Product Video — Plusmark`.slice(0, 100)
                  ),
                  thumbnail_loc: escapeXml(videoPoster(product.videoId, { width: 1200 })),
                  description: escapeXml(plainDesc),
                  content_loc: escapeXml(videoUrl(product.videoId)),
                  publication_date: product.createdAt,
                  family_friendly: "yes" as const
                }
              ]
            }
          : {})
      };
    }),
    ...categories.map((category) => {
      const catImg = absoluteMediaUrl(category.image, base);
      return {
        url: `${base}/shop/${category.slug}`,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        ...(catImg ? { images: [escapeXml(catImg)] } : {})
      };
    }),
    ...categories.flatMap((category) =>
      category.subcategories.map((sub) => ({
        url: `${base}/shop/${category.slug}/${sub.id}`,
        changeFrequency: "weekly" as const,
        priority: 0.65
      }))
    ),
    ...USE_CASE_HUBS.map((hub) => ({
      url: `${base}/for/${hub.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.85
    })),
    ...SIZE_VARIANT_HUBS.map((sz) => ({
      url: `${base}/sizes/${sz.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.85
    })),
    ...COLOR_VARIANT_HUBS.map((col) => ({
      url: `${base}/colors/${col.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8
    })),
    ...SEO_GUIDES.map((guide) => ({
      url: `${base}/guides/${guide.slug}`,
      lastModified: guide.publishedAt,
      changeFrequency: "monthly" as const,
      priority: 0.8
    })),
    ...CITY_SUPPLY_HUBS.map((city) => ({
      url: `${base}/boards-in/${city.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.75
    })),
    ...BOARD_MANUFACTURER_TYPES.map((type) => ({
      url: `${base}/manufacturers/${type.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.85
    })),
    ...BOARD_MANUFACTURER_TYPES.flatMap((type) =>
      CITY_SUPPLY_HUBS.map((city) => ({
        url: `${base}/manufacturers/${type.slug}/${city.slug}`,
        changeFrequency: "monthly" as const,
        priority: 0.7
      }))
    ),
    ...getLiveCollections().map((collection) => ({
      url: `${base}/collections/${collection.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.7
    })),
    ...policies.map((policy) => ({
      url: `${base}/policies/${policy.slug}`,
      changeFrequency: "yearly" as const,
      priority: 0.3
    }))
  ];
}
