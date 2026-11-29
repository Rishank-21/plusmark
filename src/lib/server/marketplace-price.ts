export type MarketplaceKind = "amazon" | "flipkart";

export interface MarketplaceFetchResult {
  ok: boolean;
  marketplace: MarketplaceKind | null;
  priceInr: number | null;
  finalUrl: string | null;
  fetchedAt: string;
  blocked?: boolean;
  error?: string;
}

const AMAZON_HOSTS = new Set(["amazon.in", "www.amazon.in", "amzn.in", "a.co"]);
const FLIPKART_HOSTS = new Set(["flipkart.com", "www.flipkart.com", "dl.flipkart.com"]);

export function detectMarketplaceFromUrl(raw: string): { marketplace: MarketplaceKind; url: URL } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password || parsed.port) return null;
  const host = parsed.hostname.toLowerCase();
  if (AMAZON_HOSTS.has(host)) return { marketplace: "amazon", url: parsed };
  if (FLIPKART_HOSTS.has(host)) return { marketplace: "flipkart", url: parsed };
  return null;
}

function isAllowedFinalHost(marketplace: MarketplaceKind, hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (marketplace === "amazon") return AMAZON_HOSTS.has(host) || host.endsWith(".amazon.in");
  return FLIPKART_HOSTS.has(host) || host.endsWith(".flipkart.com");
}

function cleanNumericPrice(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 20 && raw <= 500_000 ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[₹,\s]/g, "").replace(/[^\d.]/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 20 || num > 500_000) return null;
  return Math.round(num * 100) / 100;
}

function extractFromJsonLd(html: string): number | null {
  const scripts = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  for (const tag of scripts) {
    const inner = tag.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    if (!inner) continue;
    try {
      const parsed = JSON.parse(inner) as unknown;
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== "object") continue;
        const obj = node as Record<string, unknown>;
        if (Array.isArray(obj["@graph"])) queue.push(...obj["@graph"]);
        if (obj.offers) {
          const offersList = Array.isArray(obj.offers) ? obj.offers : [obj.offers];
          for (const offer of offersList) {
            if (!offer || typeof offer !== "object") continue;
            const o = offer as Record<string, unknown>;
            const cur = typeof o.priceCurrency === "string" ? o.priceCurrency.toUpperCase() : "INR";
            if (cur && cur !== "INR") continue;
            const candidate =
              cleanNumericPrice(o.price as string | number | undefined) ??
              cleanNumericPrice(o.lowPrice as string | number | undefined);
            if (candidate !== null) return candidate;
          }
        }
      }
    } catch {
      // Ignore malformed third-party JSON-LD blocks
    }
  }
  return null;
}

function extractMetaPrice(html: string): number | null {
  const patterns = [
    /<meta[^>]+(?:property|name|itemprop)=["'](?:product:price:amount|og:price:amount|price)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["'](?:product:price:amount|og:price:amount|price)["']/i
  ];
  for (const re of patterns) {
    const m = html.match(re);
    const val = cleanNumericPrice(m?.[1]);
    if (val !== null) return val;
  }
  return null;
}

function extractAmazonPrice(html: string): number | null {
  const coreSlice =
    html.match(/id=["']corePriceDisplay_desktop_feature_div["'][\s\S]{0,6000}/i)?.[0] ??
    html.match(/id=["']corePrice_feature_div["'][\s\S]{0,6000}/i)?.[0] ??
    html;

  const patterns = [
    /class=["'][^"']*a-price-whole[^"']*["'][^>]*>\s*([0-9][0-9,]{1,9})(?:\s*<span[^>]*>\.<\/span>)?/i,
    /"priceAmount"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i,
    /"priceToPay"[\s\S]{0,300}?"displayPrice"\s*:\s*"₹?\s*([0-9,]+(?:\.[0-9]+)?)/i,
    /class=["']a-offscreen["'][^>]*>\s*₹\s*([0-9,]+(?:\.[0-9]+)?)/i
  ];
  for (const re of patterns) {
    const m = coreSlice.match(re);
    const val = cleanNumericPrice(m?.[1]);
    if (val !== null) return val;
  }
  return null;
}

function extractFlipkartPrice(html: string): number | null {
  const patterns = [
    /class=["'][^"']*Nx9bqj\s+CxhGGd[^"']*["'][^>]*>\s*₹\s*([0-9,]+(?:\.[0-9]+)?)/i,
    /class=["'][^"']*_30jeq3\s+_16Jk6d[^"']*["'][^>]*>\s*₹\s*([0-9,]+(?:\.[0-9]+)?)/i,
    /"finalPrice"\s*:\s*\{[^}]*"value"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i,
    /"sellingPrice"\s*:\s*\{[^}]*"value"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i,
    /class=["'][^"']*Nx9bqj[^"']*["'][^>]*>\s*₹\s*([0-9,]+(?:\.[0-9]+)?)/i
  ];
  for (const re of patterns) {
    const m = html.match(re);
    const val = cleanNumericPrice(m?.[1]);
    if (val !== null) return val;
  }
  return null;
}

function isBotOrCaptchaBlocked(status: number, html: string): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  if (/validateCaptcha|Robot Check|Type the characters you see|Enter the characters you see below/i.test(html)) {
    return true;
  }
  if (/cf-turnstile|g-recaptcha|h-captcha|Access Denied|Are you human/i.test(html)) {
    return true;
  }
  return false;
}

/**
 * Fetches publicly readable product pricing from an Amazon India or Flipkart URL.
 * Strictly stops and reports cleanly if blocked by anti-bot / CAPTCHA gates rather
 * than attempting any bypass.
 */
export async function fetchMarketplacePrice(rawUrl: string): Promise<MarketplaceFetchResult> {
  const now = new Date().toISOString();
  const detected = detectMarketplaceFromUrl(rawUrl);
  if (!detected) {
    return {
      ok: false,
      marketplace: null,
      priceInr: null,
      finalUrl: null,
      fetchedAt: now,
      error: "Enter a valid HTTPS link from amazon.in, amzn.in, or flipkart.com."
    };
  }

  try {
    const response = await fetch(detected.url.toString(), {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-IN,en;q=0.9"
      },
      signal: AbortSignal.timeout(9000)
    });

    const finalParsed = new URL(response.url || detected.url.toString());
    if (finalParsed.protocol !== "https:" || !isAllowedFinalHost(detected.marketplace, finalParsed.hostname)) {
      return {
        ok: false,
        marketplace: detected.marketplace,
        priceInr: null,
        finalUrl: null,
        fetchedAt: now,
        error: "Link redirected outside allowed marketplace domain."
      };
    }

    const html = await response.text();
    if (isBotOrCaptchaBlocked(response.status, html)) {
      return {
        ok: false,
        blocked: true,
        marketplace: detected.marketplace,
        priceInr: null,
        finalUrl: finalParsed.toString(),
        fetchedAt: now,
        error: `${detected.marketplace === "amazon" ? "Amazon" : "Flipkart"} blocked automatic price check (bot/CAPTCHA check). Enter the price manually or retry later.`
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        marketplace: detected.marketplace,
        priceInr: null,
        finalUrl: finalParsed.toString(),
        fetchedAt: now,
        error: `Marketplace returned HTTP ${response.status}.`
      };
    }

    const priceInr =
      extractFromJsonLd(html) ??
      extractMetaPrice(html) ??
      (detected.marketplace === "amazon" ? extractAmazonPrice(html) : extractFlipkartPrice(html));

    if (priceInr === null) {
      return {
        ok: false,
        marketplace: detected.marketplace,
        priceInr: null,
        finalUrl: finalParsed.toString(),
        fetchedAt: now,
        error: "Could not find a valid ₹ price on that page. Enter price manually if needed."
      };
    }

    return {
      ok: true,
      marketplace: detected.marketplace,
      priceInr,
      finalUrl: finalParsed.toString(),
      fetchedAt: now
    };
  } catch (err) {
    return {
      ok: false,
      marketplace: detected.marketplace,
      priceInr: null,
      finalUrl: detected.url.toString(),
      fetchedAt: now,
      error: (err as Error)?.name === "TimeoutError" ? "Marketplace request timed out." : "Could not reach marketplace page."
    };
  }
}
