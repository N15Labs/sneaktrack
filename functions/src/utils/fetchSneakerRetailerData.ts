import { getRetailerUrls } from "./getRetailUrls.js";
import { fetchScrapeCloud } from "./fetchScrapeCloud.js";
import type { ScrapedRetailerResult } from "../types/scrapedRetailerResult.js";
import { db } from "../lib/server/firestore-Admin.js";
import { isValidImageUrl } from "./isValidImageUrl.js";
import delay from "./delay.js";
import * as cheerio from "cheerio";
import { validSneaker } from "./validSneaker.js";

const html = "<html></html>";
const $ = cheerio.load(html);
const price = $(".some-class").text().trim();

const baseUrl =
  process.env.NEXT_PUBLIC_CLOUD_FUNCTION_URL ||
  "https://getretailerprices-suoa3xsyca-ew.a.run.app";

async function fetchWithRetry(url: string, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch (err) {
        console.error(` Failed to parse JSON. Response text: ${text}`);
        throw new Error("Invalid JSON response");
      }
    } catch (error) {
      console.warn(` Attempt ${attempt + 1} failed: ${error}`);
      await new Promise((res) => setTimeout(res, 1000 * (attempt + 1)));
    }
  }
  throw new Error(` Failed to fetch ${url} after ${maxRetries} retries`);
}

export async function fetchSneakerRetailerData(
  sneaker: {
    name?: string;
    sku?: string;
    brand?: string;
    links?: Record<string, string>;
    image?: string;
    retailPrice?: number;
    fallbackAttempt?: boolean;
  },
  fallbackUrls?: ReturnType<typeof getRetailerUrls> 
): Promise<{ count: number; preview: ScrapedRetailerResult[]; error?: string }> {
  if (!validSneaker({ ...sneaker, brand: sneaker.brand ?? "Unknown" })) {
    console.warn(" Invalid sneaker data passed to fetchSneakerRetailerData:", sneaker);
    return {
      count: 0,
      preview: [],
      error: "Invalid sneaker data",
    };
  }

  if (!isValidImageUrl(sneaker.image)) {
    sneaker.image = "/fallback.webp";
    console.warn(` Using fallback image for ${sneaker.name}`);
  }

  const rawSku = sneaker.sku ?? "";
  const cleanedSku = rawSku.includes("/") ? rawSku.split("/")[0] : rawSku;
  const fullUrl = `${baseUrl}?sku=${encodeURIComponent(cleanedSku)}&name=${encodeURIComponent(sneaker.name ?? "unknown")}&brand=${encodeURIComponent(sneaker.brand ?? "Unknown")}`;
  console.log(" fetchSneakerRetailerData received:", sneaker);
  console.log(" Calling Cloud Function with URL:", fullUrl);

  console.warn(" Invoking Cloud Function with:", {
    sku: sneaker.sku,
    name: sneaker.name,
    brand: sneaker.brand,
    url: fullUrl,
  });

  try {
    let json: any;
  try {
    const res = await fetch(fullUrl);
    if (!res.ok) throw new Error(`Cloud Function failed: ${res.status}`);

    json = await res.json();
    if (!Array.isArray(json.results)) {
      throw new Error("Invalid response format from Cloud Function");
    }


  } catch (err) {
    console.warn(" Cloud Function failed, falling back to fetchScrapeCloud:", err);

    const fallbackResults = await fetchScrapeCloud(sneaker.name ?? "", sneaker.sku ?? "");

    return {
      count: Array.isArray(fallbackResults) ? fallbackResults.length : 0,
      preview: Array.isArray(fallbackResults) ? fallbackResults.slice(0, 3) : [],
      error: "Used fallback scraper due to Cloud Function failure",
    };
  }

  } catch (err) {
    console.warn(" Cloud Function failed, falling back to scraping:", err);
  }

  const urls = (fallbackUrls || getRetailerUrls({
    name: sneaker.name as string,
    sku: sneaker.sku,
    brand: sneaker.brand,
    links: sneaker.links,
  }, "scrape")).filter(r => r.url && r.url.startsWith("http"));

  if (urls.length === 0) {
    console.warn(` No valid retailer URLs for ${sneaker.name}`);
    return {
      count: 0,
      preview: [],
      error: "No valid retailer URLs",
    };
  }


  const scrapeWithRetry = async (
    entry: (typeof urls)[number],
    retries = 2
  ): Promise<ScrapedRetailerResult[]> => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        if (entry.type === "api") {
          const data = await fetchWithRetry(entry.url);
          return Array.isArray(data?.results) ? data.results : [];
        } else {
          const data = await fetchScrapeCloud(entry.url, entry.retailer);
          return Array.isArray(data) ? data : [];
        }
      } catch (err) {
        console.warn(` Retry ${attempt + 1} failed for ${entry.retailer}:`, err);
        await delay(1000 * (attempt + 1));
      }
    }
    return [];
  };

  const settled = await Promise.allSettled(urls.map((entry) => scrapeWithRetry(entry, 2)));

  const successful = settled
    .filter(
      (r): r is PromiseFulfilledResult<ScrapedRetailerResult[]> =>
        r.status === "fulfilled" && Array.isArray(r.value)
    )
    .flatMap((r) => r.value);

  const numericPrices = successful
    .map((p) =>
      typeof p.price === "string"
        ? parseFloat(p.price.replace(/[^\d.]/g, ""))
        : NaN
    )
    .filter((n) => !isNaN(n));

  const lowestRetailPrice =
    numericPrices.length > 0 ? Math.min(...numericPrices) : undefined;

    if (successful.length === 0 && !sneaker.fallbackAttempt) {
    console.warn("Primary scrape returned 0 results. Retrying with search fallback...");
    const fallbackSearchUrls = getRetailerUrls(sneaker, "display");
    return await fetchSneakerRetailerData({ ...sneaker, fallbackAttempt: true }, fallbackSearchUrls);
  }

  if (lowestRetailPrice !== undefined) {
    sneaker.retailPrice = lowestRetailPrice;
  }

  if (sneaker.sku && successful.length > 0) {
    try {
      const safeDocId = sneaker.sku.replace(/[^\w-]/g, "_");
      await db.collection("retailerPrices").doc(safeDocId).set({
        sku: sneaker.sku,
        brand: sneaker.brand || "Unknown",
        prices: successful,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error(` Failed to cache fallback prices for ${sneaker.sku}:`, error);
    }
  }

  return {
    count: successful.length,
    preview: successful.slice(0, 3),
  };
}
