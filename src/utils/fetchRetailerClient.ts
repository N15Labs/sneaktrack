import { getRetailerUrls } from "../lib/getRetailUrls";
import { fetchScrapeCloud } from "./fetchScrapeCloud";
import type { ScrapedRetailerResult } from "../types/scrapedRetailerResult";
import { isValidImageUrl } from "./isValidImageUrl";

const baseUrl = process.env.NEXT_PUBLIC_CLOUD_FUNCTION_URL || "https://getretailerprices-suoa3xsyca-ew.a.run.app";

export async function fetchSneakerRetailerData(sneaker: {
  name?: string;
  sku?: string;
  brand?: string;
  links?: Record<string, string>;
  image?: string;
  retailPrice?: number;
}): Promise<ScrapedRetailerResult[]> {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 60000);

  if (!sneaker || typeof sneaker !== "object" || !sneaker.name) {
    console.warn(" Invalid sneaker object passed to fetchSneakerRetailerData:", sneaker);
    return [];
  }

  if (!isValidImageUrl(sneaker.image)) {
    sneaker.image = "/fallback.webp";
    console.warn(` Using fallback image for ${sneaker.name}`);
  }

  const sanitizedSku = (sneaker.sku ?? "").trim();
  const sanitizedName = (sneaker.name ?? "unknown").trim();
  const sanitizedBrand = (sneaker.brand ?? "").trim();

  const fullUrl = `${baseUrl}?sku=${encodeURIComponent(sanitizedSku)}&name=${encodeURIComponent(sanitizedName)}&brand=${encodeURIComponent(sanitizedBrand)}`;

  let jsonResponse: { results?: ScrapedRetailerResult[] } | null = null;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(fullUrl, { signal: controller.signal });

      const contentType = response.headers.get("content-type");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!contentType?.includes("application/json")) {
        const rawText = await response.text();
        console.warn(` Unexpected content-type. Response was: ${rawText}`);
        throw new Error("Response was not JSON");
      }

      jsonResponse = await response.json();
      break;
    } catch (err) {
      console.warn(` Attempt ${attempt} failed for ${sanitizedSku}:`, err);
      if (attempt === 3) console.error(" All Cloud fetch attempts failed for:", sanitizedSku);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }

  if (jsonResponse && Array.isArray(jsonResponse.results)) {
    const retailerResults: ScrapedRetailerResult[] = jsonResponse.results;

    if (retailerResults.length > 0) {
      const retailerOnly = retailerResults.filter(
        (p) => p.sourceType === "retailer" && p.price && p.available
      );

      const numericPrices = retailerOnly
        .map((p) =>
          typeof p.price === "string"
            ? parseFloat(p.price.replace(/[^0-9.]/g, ""))
            : NaN
        )
        .filter((n) => !isNaN(n));

      const lowestRetailPrice = numericPrices.length > 0 ? Math.min(...numericPrices) : null;

      if (lowestRetailPrice !== null) {
        sneaker.retailPrice = lowestRetailPrice;
      }

      return retailerResults;
    } else {
      console.warn(` No retailer prices returned for ${sneaker.sku}, falling back to frontend scraping.`);
    }
  } else {
    console.warn(` No valid JSON array returned for ${sanitizedSku}, skipping.`);
  }

  const urls = getRetailerUrls({
    name: sneaker.name as string,
    sku: sneaker.sku,
    brand: sneaker.brand,
    links: sneaker.links,
  }) ?? [];

  const filteredRetailers = urls
    .filter(
      (r) =>
        r &&
        typeof r.url === "string" &&
        r.url &&
        r.retailer &&
        !["GOAT", "StockX", "Flight Club", "Stadium Goods"].includes(r.retailer)
    )
    .slice(0, 4);

  console.log(" Final valid URLs before scrape:", filteredRetailers);

  const settledResults = await Promise.allSettled(
    filteredRetailers.map(async ({ url, retailer }) => {
      try {
        const scraped = await fetchScrapeCloud(url, retailer);
        if (scraped) {
          return {
            status: "fulfilled",
            value: {
              retailer,
              url,
              price: scraped.price || "N/A",
              available: scraped.available ?? false,
              updatedAt: scraped.updatedAt || new Date().toISOString(),
              imageUrl: scraped.imageUrl ?? null,
              sizes: scraped.sizes || [],
              sourceType: "retailer",
            },
          };
        }
        return { status: "rejected", reason: `Empty result from ${retailer}` };
      } catch (error) {
        return { status: "rejected", reason: error };
      }
    })
  );

  const results: ScrapedRetailerResult[] = settledResults
    .filter((r) => r.status === "fulfilled")
    .map((r) => {
      if (r.status === "fulfilled") {
        if (
          "retailer" in r.value &&
          "url" in r.value &&
          "price" in r.value &&
          "available" in r.value &&
          "updatedAt" in r.value
        ) {
          return r.value as unknown as ScrapedRetailerResult;

        }
        throw new Error("Invalid ScrapedRetailerResult structure");
      }
      throw new Error("Unexpected rejected promise in fulfilled filter");
    });

  const numericPrices = results
    .map((p) => parseFloat((p.price as string)?.replace(/[^\d.]/g, "") || "0"))
    .filter((n) => !isNaN(n) && n > 0);

  const lowestFallback = numericPrices.length > 0 ? Math.min(...numericPrices) : null;
  if (lowestFallback !== null) {
    sneaker.retailPrice = lowestFallback;
  }

  if (sneaker.sku) {
    try {
      fetch("/api/cacheRetailerPrices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: sneaker.sku,
          brand: sneaker.brand || "Unknown",
          prices: results,
          updatedAt: new Date().toISOString(),
        }),
      }).then((res) => {
        if (!res.ok) throw new Error("Caching failed");
        console.log(` Cached fallback prices for ${sneaker.sku}`);
      }).catch((error) => {
        console.warn(` Cache fallback POST failed for ${sneaker.sku}`, error);
      });
    } catch (error) {
      console.error(` Error while attempting to POST cache fallback for ${sneaker.sku}:`, error);
    }
  }

  return results;
}
