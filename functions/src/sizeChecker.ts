import puppeteer from "puppeteer-core";
import { onRequest } from "firebase-functions/v2/https";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import path from "path";
import fs from "fs";
import { Buffer } from "buffer";
import chromium from "chrome-aws-lambda";
import { getRetailerUrls } from "./utils/getRetailUrls.js";
import { scrapeRetailerProductPage } from "./utils/scrapeRetailerProductPage.js";
import { serviceAccountSecret } from "./index.js";

let db: FirebaseFirestore.Firestore;


const initFirebase = async () => {
  if (!getApps().length) {
    const credsRaw = await serviceAccountSecret.value();
    if (!credsRaw) {
      throw new Error(" SERVICE_ACCOUNT_KEY secret is undefined");
    }
    const creds = JSON.parse(Buffer.from(credsRaw, "base64").toString("utf8"));
    initializeApp({ credential: cert(creds) });
  }
  db = getFirestore();
};

const CONCURRENCY_LIMIT = 2;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const sizeCheckerHandler = async (req: any, res: any) => {
  await initFirebase(); 

  console.log(" SizeChecker request received:", req.query); 
  const start = Date.now();

  const name = req.query.name as string;
  let sku = req.query.sku as string;
  const brand = req.query.brand as string;
  const sizesParam = req.query.size as string;
  const preferredSize = (req.query.preferredSize || req.body?.preferredSize || "UK 9") as string;
  const title = req.query.title as string;
  const colorway = req.query.colorway as string;

  if (!sku && !(title || name || colorway)) {
  console.warn(" Invalid request: Missing SKU and fallback identifiers", req.query);
    res.status(400).json({ error: "Missing SKU and fallback identifiers" });
    return;
  }
  
  const searchQuery = [title, name, colorway].filter(Boolean).join(" ");
  if (!sku && searchQuery.length > 0) {
    console.log(" Missing SKU – falling back to StockX _search with:", searchQuery);

    try {
      const searchUrl = `https://stockx.com/api/browse?_search=${encodeURIComponent(searchQuery)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      try {
        const searchRes = await fetch(searchUrl, { signal: controller.signal });
        clearTimeout(timeout);
        const searchJson = await searchRes.json();

        const topMatch = searchJson?.Products?.[0];
        if (topMatch?.styleId) {
          console.log(" Found fallback SKU via StockX:", topMatch.styleId);
          sku = topMatch.styleId;
        } else {
          console.warn(" StockX fallback failed: No products found");
          res.status(404).json({ error: "No fallback SKU found" });
          return;
        }
      } catch (e) {
        clearTimeout(timeout);
        console.error(" Error during fallback SKU lookup:", (e as Error).message);
        res.status(500).json({ error: "Failed fallback SKU search" });
        return;
      }
    } catch (outerErr) {
      console.error(" Outer error during StockX fallback:", outerErr);
      res.status(500).json({ error: "Unexpected StockX fallback error" });
      return;
    }
  }
  
  const sizes = sizesParam?.split(",").map((s) => s.trim()) || [
    "UK 5", "UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11", "UK 12"
  ];

  const allUrls = getRetailerUrls({ name, sku, brand, links: {} }) || [];
  console.log(" All generated retailer URLs:", allUrls);

  const urls = allUrls.filter(
    r => r && !["GOAT", "StockX", "Flight Club", "Stadium Goods"].includes(r.retailer)
  );

  if (!sku || !Array.isArray(urls) || urls.length === 0) {
    console.warn(" Missing SKU or retailer list. Fallback may have failed.");
    res.status(400).json({ error: "Missing SKU or retailers" });
    return;
  }

if (!sku || !Array.isArray(urls) || urls.length === 0) {
  console.warn(" Missing SKU or retailer list");
  res.status(400).json({ error: "Missing SKU or retailers" });
  return;
}
if (req.body?.url && req.body?.retailer) {
  try {
    const result = await scrapeRetailerProductPage(req.body.url, req.body.retailer, sku);

    if (!result || !Array.isArray(result.sizes) || result.sizes.length === 0) {
      res.status(404).json({ error: "No sizes found." });
      return;
    }

    res.status(200).json({
      sizes: result.sizes,
      available: result.sizes.some(s => s.size === preferredSize && s.available),
    });
    return;
  } catch (err: any) {
    console.error(" Direct scrape error:", err.message);
    res.status(500).json({ error: err.message || "Direct scrape failed." });
    return;
  }
}

const TTL_HOURS = 2; 
const cutoff = Date.now() - TTL_HOURS * 60 * 60 * 1000;
const results: any[] = [];

if (!sku || !Array.isArray(urls) || urls.length === 0) {
  console.warn(" Missing SKU or retailer list");
  res.status(400).json({ error: "Missing SKU or retailers" });
  return;
}

try {
  const cacheFilePath = path.join(process.cwd(), "data", "sneakerCache.json");
  let flatCache: Record<string, any> = {};
  try {
    flatCache = JSON.parse(fs.readFileSync(cacheFilePath, "utf8"));
  } catch {
    flatCache = {};
  }

  const browser = await puppeteer.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath,
  headless: chromium.headless,
});

  const scrapeQueue: { urlObj: any; size: string; safeKey: string }[] = [];

  for (const urlObj of urls) {
    for (const size of sizes) {
      const safeKey = Buffer.from(`${urlObj.url}_${size}`)
        .toString("base64")
        .replace(/[^\w]/g, "")
        .slice(0, 100);

      const cacheRef = db.collection("sizeAvailability").doc(safeKey);
      const cacheDoc = await cacheRef.get();

      if (cacheDoc.exists && cacheDoc.data()?.createdAt?.toMillis() > cutoff) {
        results.push({
          size,
          retailer: urlObj.retailer,
          isAvailable: cacheDoc.data()?.isAvailable,
          cached: true,
          url: urlObj.url
        });
        continue;
      }

      scrapeQueue.push({ urlObj, size, safeKey });
    }
  }

  const scrapeWithLimit = async (task: { urlObj: any; size: string; safeKey: string }) => {
    const { urlObj, size, safeKey } = task;
    console.log(`🔍 Scraping ${task.urlObj.retailer} (${task.urlObj.url}) for size ${task.size}`);
    let page;
    try {
      page = await browser.newPage();
      let attempts = 0;
      let success = false;

      while (attempts < 2 && !success) {
        try {
          await page.goto(urlObj.url, { waitUntil: "domcontentloaded", timeout: 30000 });
          success = true;
        } catch (err) {
          attempts++;
          console.warn(`⚠️ Attempt ${attempts} failed for ${urlObj.url}:`, (err as Error).message);
          if (attempts >= 2) throw err;
          await delay(1000); 
        }
      }

      const isAvailable = await page.evaluate((targetSize: string) => {
        const sizeEls = Array.from(document.querySelectorAll("[data-size], button, option, li, span"));
        return sizeEls.some((el) => {
          const element = el as HTMLElement;
          const text = element.innerText?.trim() || "";
          return (
            text.includes(targetSize) &&
            !(el as HTMLButtonElement).disabled &&
            !el.className?.toLowerCase().includes("disabled") &&
            !text.toLowerCase().includes("sold out")
          );
        });
      }, size);

      const fireDoc = {
        isAvailable: Boolean(isAvailable),
        size: size.slice(0, 50),
        url: urlObj.url.slice(0, 500),
        retailer: urlObj.retailer.slice(0, 100),
        createdAt: Timestamp.now(),
        expiresAt: Timestamp.fromDate(new Date(Date.now() + TTL_HOURS * 60 * 60 * 1000))
      };

      await db.collection("sizeAvailability").doc(safeKey).set(fireDoc);

      flatCache[safeKey] = {
        ...fireDoc,
        createdAt: new Date().toISOString()
      };

      if (typeof isAvailable !== "boolean") {
        console.warn(` Invalid scrape result — isAvailable is not boolean for ${urlObj.url}`);
        return;
      }

      results.push({
        size,
        retailer: urlObj.retailer,
        isAvailable,
        cached: false,
        url: urlObj.url,
      });

      await delay(400);
    } catch (err: unknown) {
      results.push({
        size,
        retailer: urlObj.retailer,
        error: (err as Error).message,
        url: urlObj.url
      });
    } finally {
      if (page) await page.close();
    }
  };

  let index = 0;
  while (index < scrapeQueue.length) {
    const batch = scrapeQueue.slice(index, index + CONCURRENCY_LIMIT);
    await Promise.all(batch.map(scrapeWithLimit));
    index += CONCURRENCY_LIMIT;
  }

  await browser.close();
  fs.writeFileSync(cacheFilePath, JSON.stringify(flatCache, null, 2));
  console.log(" Flat file + Firestore scraping complete. Time:", Date.now() - start, "ms");

  const validSizes = results.filter(
    (r) => r.size && r.retailer && r.url && typeof r.isAvailable === "boolean"
  );

  if (validSizes.length === 0) {
    res.status(404).json({ error: "No valid size results found." });
  } else {
    res.status(200).json({ sizes: validSizes });
  }
  return;

} catch (err: any) {
  console.error(`Size check failed: ${err.stack || err.message}`);
  res.status(500).json({ error: err.message || "Unexpected error during size check" });
  return;
}
};

