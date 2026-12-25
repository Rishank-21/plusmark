import { ensureLiveCatalog, ensurePublicShippingConfig } from "@/lib/backend/server";
import { categories, products, seriesList } from "@/lib/catalog";
import { SITE_URL } from "@/lib/config";
import { buildMerchantRowsFromCatalog, merchantRowsToXml } from "@/lib/seo-meta";

export const dynamic = "force-static";

export async function GET() {
  const [, shippingConfig] = await Promise.all([
    ensureLiveCatalog().catch(() => null),
    ensurePublicShippingConfig().catch(() => ({ shippingFlatInr: 0, freeShippingOverInr: 0 }))
  ]);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const serMap = new Map(seriesList.map((s) => [s.id, s.name]));
  const rows = buildMerchantRowsFromCatalog(products, catMap, serMap, SITE_URL, shippingConfig);
  const xml = merchantRowsToXml(rows, SITE_URL);

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }
  });
}
