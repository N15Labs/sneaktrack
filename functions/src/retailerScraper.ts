import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import chromium from "chrome-aws-lambda";
import puppeteer from "puppeteer-core";
import { addExtra } from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import type { LaunchOptions, Page } from "puppeteer";
import { validSneaker } from "./utils/validSneaker.js";
import { getRetailerUrls } from "./utils/getRetailUrls.js";
import type { ScrapedRetailerResult } from "./types/scrapedRetailerResult.js";
import { scrapeRetailerProductPage } from "./utils/scrapeRetailerProductPage.js";


export const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");

const puppeteerExtra = addExtra(puppeteer as unknown as any);
puppeteerExtra.use(StealthPlugin());
let db: FirebaseFirestore.Firestore;

const CACHE_TTL_HOURS = 6;

let appInitialized = false;

async function initializeAdminAppWithLocalFallback() {
  if (!admin.apps.length && !appInitialized) {
    try {
      let credentials;

      if (process.env.FUNCTIONS_EMULATOR === "true" || process.env.NODE_ENV === "development") {
        credentials = JSON.parse(fs.readFileSync("./serviceAccountKey.json", "utf-8"));
      } else {
        const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");
        const raw = await serviceAccountSecret.value();
        const credentials = JSON.parse(raw);
      }

      admin.initializeApp({
        credential: admin.credential.cert(credentials),
      });
      db = getFirestore(); 


      appInitialized = true;
    } catch (err) {
      if (err instanceof Error) {
        console.error(" Firebase Admin initialization failed:", err.message);
      } else {
        console.error(" Firebase Admin initialization failed:", err);
      }
      throw new Error("Firebase Admin SDK init failed");
    }
  }
}

export async function fetchSneakerRetailerData(
  sneaker: {
    name: string;
    sku?: string;
    brand?: string;
    links?: Record<string, string>;
  },
  db: FirebaseFirestore.Firestore
): Promise<ScrapedRetailerResult[]> {
  if (!validSneaker({ sku: sneaker.sku, name: sneaker.name, brand: sneaker.brand })) {
    console.warn(" Invalid sneaker passed to fetchSneakerRetailerData:", sneaker);
    return [];
  }
  
  if (!sneaker?.name) return [];
  const maybeUrls = getRetailerUrls(sneaker);
  if (!maybeUrls || !Array.isArray(maybeUrls) || maybeUrls.length === 0) {
    console.warn(` No retailer URLs found for ${sneaker.sku || sneaker.name}`);
    return [];
  }  
  console.log(" Generated retailer URLs:", maybeUrls);

  const urls = maybeUrls
    .filter((r): r is { url: string; retailer: string; type: "scrape" | "api" } =>
      !!r && typeof r.retailer === "string" && typeof r.url === "string" && r.url.startsWith("http")
    )
    .filter(r => !["GOAT", "StockX", "Flight Club", "Stadium Goods"].includes(r.retailer))
    .slice(0, 4); 
    
  const results: ScrapedRetailerResult[] = [];

  async function retryScrape(
    url: string,
    retailer: string,
    db: FirebaseFirestore.Firestore,
    maxRetries = 3
  ): Promise<ScrapedRetailerResult | null> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const fallbackLinks = sneaker.links ? Object.values(sneaker.links) : [];
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 15000);

          const result = await scrapeRetailerProductPage(url, retailer, sneaker.sku, fallbackLinks, controller.signal); // optional arg
          clearTimeout(timeout);

          if (result) return result;
        } catch (err) {
          console.warn(`[${retailer}] Fetch timeout or failure:`, url, err);
        }

      } catch (err) {
        console.warn(`[${retailer}] Scrape attempt ${attempt} failed:`, err);
      }
      await new Promise((r) => setTimeout(r, 500 + Math.random() * 500));
    }
    console.warn(`[${retailer}] All ${maxRetries} retry attempts failed.`);
    return null;
  }

  const settled = await Promise.allSettled(
    urls.map(async ({ url, retailer }) => {
      try {
        const scraped = await retryScrape(url, retailer, db);
        if (scraped) {
          console.log(" Success:", scraped.retailer, scraped.price ?? "N/A");
          return {
            retailer,
            price: scraped.price ?? "N/A",
            sizes: scraped.sizes ?? [],
            url,
            available: scraped.available ?? false,
            updatedAt: scraped.updatedAt,
            sourceType: "retailer",
            imageUrl: scraped.imageUrl ?? null,
          } as ScrapedRetailerResult;
        }
        return null;
      } catch (err: any) {
        await db.collection("scrapeFailures").add({
          url,
          retailer,
          sku: sneaker.sku,
          error: err.message,
          timestamp: Date.now(),
        });
        return null;
      }
    })
  );

  const filteredResults: ScrapedRetailerResult[] = settled
    .filter(
      (r): r is { status: "fulfilled"; value: ScrapedRetailerResult } =>
        r.status === "fulfilled" && r.value !== null
    )
    .map((r) => r.value);

  if (sneaker.sku) {
    try {
      const safeDocId = sneaker.sku.replace(/[^\w-]/g, "_");
      if (filteredResults.length === 0) {
        console.warn(` No results to cache for ${sneaker.sku}`);
        return [];
      }
      
      const priceRef = db.collection("retailerPrices").doc(safeDocId);

      if (filteredResults.length === 0) {
        console.warn(` No results to cache for ${sneaker.sku}`);
        return [];
      }

      await priceRef.set({
        sku: sneaker.sku,
        brand: sneaker.brand || "Unknown",
        prices: filteredResults,
        updatedAt: new Date(),
      });
    } catch (err) {
      console.error(` Failed to write cache for ${sneaker.sku}`, err);
    }
  }

  console.log(` Scrape result for ${sneaker.sku || sneaker.name}:`, {
  count: filteredResults.length,
  preview: filteredResults.slice(0, 2),
});
  return filteredResults;
}

export const getRetailerPrices = onRequest(
  {
    region: "europe-west1",
    secrets: [serviceAccountSecret],
    memory: "2GiB",
    timeoutSeconds: 300,
  },
  async (req, res) => {
    res.setHeader("Content-Type", "application/json");

    try {
      await initializeAdminAppWithLocalFallback();
      const db = getFirestore();

      const rawSku = typeof req.query.sku === "string" ? req.query.sku : "";
      const rawName = typeof req.query.name === "string" ? req.query.name : "";
      const rawBrand = typeof req.query.brand === "string" ? req.query.brand : "";

      const cleanedSku = rawSku.includes("/") ? rawSku.split("/")[0] : rawSku;
      const cleanedName = rawName.trim();
      const cleanedBrand = rawBrand.trim();

      if (!cleanedName && !cleanedSku) {
        console.warn(" Missing required 'name' or 'sku' in request:", req.query);
        res.status(400).json({ error: "Missing required 'name' or 'sku'." });
        return;
      }

      const sneaker = {
        name: cleanedName,
        sku: cleanedSku,
        brand: cleanedBrand,
      };
      console.log("📡 Retailer scraper called with:", sneaker);

      let results: ScrapedRetailerResult[] = [];
      try {
        results = await fetchSneakerRetailerData(sneaker, db);
      } catch (scrapeErr: any) {
        console.warn(" fetchSneakerRetailerData threw error:", scrapeErr);
        results = [];
      }

      console.log(" Returning retailer scrape results:", {
        sku: sneaker?.sku,
        count: results.length,
        preview: results.slice(0, 2),
      });      

      res.status(200).json({ results });
    } catch (err: any) {
      console.error(" getRetailerPrices error:", err);
      res.status(500).json({ error: err.message || "Unexpected error" });
    }
  }
);
