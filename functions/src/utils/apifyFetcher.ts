import { getRetailerUrls } from "./getRetailUrls.js";
import { fetchScrapeCloud } from "./fetchScrapeCloud.js";
import type { ScrapedRetailerResult } from "../types/scrapedRetailerResult.js";
import { db } from "../lib/server/firestore-Admin.js";
import { isValidImageUrl } from "./isValidImageUrl.js";
import delay from "./delay.js";
import * as cheerio from "cheerio";
import { validSneaker } from "./validSneaker.js";
import fetch from "node-fetch";
import { defineSecret } from "firebase-functions/params";

const APIFY_API_TOKEN_SECRET = defineSecret("APIFY_API_TOKEN");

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

type ApifyRunResponse = {
  defaultDatasetId: string;
};

type ApifyDatasetItem = ScrapedRetailerResult;


async function fetchApifyFallback(name: string, sku?: string): Promise<ScrapedRetailerResult[]> {
  const apiToken = APIFY_API_TOKEN_SECRET.value();
  if (!apiToken) throw new Error("Missing APIFY_API_TOKEN");

  const actorUrl = `https://api.apify.com/v2/actor-tasks/YOUR_ACTOR_ID/runs?token=${apiToken}`;
  const datasetUrl = (datasetId: string) =>
    `https://api.apify.com/v2/datasets/${datasetId}/items?clean=true`;

  const startRunRes = await fetch(actorUrl, { method: "POST" });
  const runData = (await startRunRes.json()) as ApifyRunResponse;
  const datasetId = runData.defaultDatasetId;

  if (!datasetId) throw new Error("Missing dataset ID from Apify run response");

  for (let i = 0; i < 20; i++) {
    const checkRes = await fetch(datasetUrl(datasetId));
    const rawJson: unknown = await checkRes.json();
    if (!Array.isArray(rawJson)) throw new Error("Invalid dataset format from Apify");
    const items = rawJson as ApifyDatasetItem[];
    if (Array.isArray(items) && items.length > 0) return items;
    await delay(3000);
  }

  console.warn(" Apify fallback returned no items");
  return [];
}

export async function fetchSneakerRetailerData(sneaker: {
  name?: string;
  sku?: string;
  brand?: string;
  links?: Record<string, string>;
  image?: string;
  retailPrice?: number;
}): Promise<{ count: number; preview: ScrapedRetailerResult[]; error?: string }> {
  if (!validSneaker(sneaker)) {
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

  const fullUrl = `${baseUrl}?sku=${encodeURIComponent(
    sneaker.sku ?? ""
  )}&name=${encodeURIComponent(sneaker.name ?? "unknown")}&brand=${encodeURIComponent(
    sneaker.brand ?? "unknown"
  )}`;
  console.warn(" Invoking Cloud Function with:", {
    sku: sneaker.sku,
    name: sneaker.name,
    brand: sneaker.brand,
    url: fullUrl,
  });

  try {
    const res = await fetch(fullUrl);
    if (res.ok) {
      const rawJson: unknown = await res.json();
      if (
        typeof rawJson === "object" &&
        rawJson !== null &&
        "results" in rawJson &&
        Array.isArray((rawJson as any).results)
      ) {
        const json = rawJson as { results: ScrapedRetailerResult[] };
        const retailerResults = json.results;
  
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

        const lowestRetailPrice =
          numericPrices.length > 0 ? Math.min(...numericPrices) : undefined;

        if (lowestRetailPrice !== undefined) {
          sneaker.retailPrice = lowestRetailPrice;
        }

        if (sneaker.sku) {
          const safeDocId = sneaker.sku.replace(/[^\w-]/g, "_");
          await db.collection("retailerPrices").doc(safeDocId).set({
            sku: sneaker.sku,
            brand: sneaker.brand || "Unknown",
            prices: retailerResults,
            updatedAt: new Date().toISOString(),
          });
        }

        return {
          count: retailerResults.length,
          preview: retailerResults.slice(0, 3),
        };
      }
    }
  } catch (err) {
    console.warn(" Cloud Function failed, falling back to scraping:", err);
  }

  const urls = getRetailerUrls({
    name: sneaker.name as string,
    sku: sneaker.sku,
    brand: sneaker.brand,
    links: sneaker.links,
  }) ?? [];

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

  let successful = settled
    .filter(
      (r): r is PromiseFulfilledResult<ScrapedRetailerResult[]> =>
        r.status === "fulfilled" && Array.isArray(r.value)
    )
    .flatMap((r) => r.value);

  if (!successful.length && sneaker.name) {
    try {
      successful = await fetchApifyFallback(sneaker.name, sneaker.sku);
    } catch (err) {
      console.error(" Apify fallback failed:", err);
    }
  }

  const numericPrices = successful
    .map((p) =>
      typeof p.price === "string"
        ? parseFloat(p.price.replace(/[^\d.]/g, ""))
        : NaN
    )
    .filter((n) => !isNaN(n));

  const lowestRetailPrice =
    numericPrices.length > 0 ? Math.min(...numericPrices) : undefined;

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