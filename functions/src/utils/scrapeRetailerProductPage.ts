import puppeteer from "puppeteer-core";
import chromium from "chrome-aws-lambda";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import path from "path";
import { fileURLToPath } from "url";
import type { ScrapedRetailerResult } from "../types/scrapedRetailerResult.js";
import fs from "fs";
import { defineSecret } from "firebase-functions/params";
import { validateUrl } from "./validateUrl.js";
import delay from "./delay.js";
import type { Browser, Page } from "puppeteer-core";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
function fallbackSearchUrls(sneaker: { name?: string; brand?: string; sku?: string }) {
  const rawQuery = sneaker.name || sneaker.sku || "";
  const query = encodeURIComponent(rawQuery);
  return [
  `https://www.nike.com/gb/w?q=${query}`,
  `https://www.jdsports.co.uk/search/${query}`,
  `https://www.footlocker.com/search?query=${query}`,
  `https://www.footlocker.eu/en/search?query=${query}`,
];
}

export const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");

let db: FirebaseFirestore.Firestore;
const CACHE_TTL_HOURS = 6;

function isEmulator() {
  return process.env.FUNCTIONS_EMULATOR === "true";
  
}

const initializeAdmin = async () => {
  if (!admin.apps.length) {
    try {
      const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");
      const raw = await serviceAccountSecret.value();
      const credentials = JSON.parse(raw);
      admin.initializeApp({
        credential: admin.credential.cert(credentials),
      });
      console.log(" Firebase Admin initialized from secret.");
    } catch (err: any) {
      console.error(" Secret-based init failed:", err.message);
      if (isEmulator()) {
        try {
          const serviceAccountPath = path.resolve(__dirname, "../serviceAccountKey.json");
          const credentials = JSON.parse(fs.readFileSync(serviceAccountPath, "utf-8"));
          admin.initializeApp({
            credential: admin.credential.cert(credentials),
          });
          console.log(" Firebase Admin initialized from local file (emulator).");
        } catch (localErr) {
          console.error(" Local init failed:", localErr instanceof Error ? localErr.message : String(localErr));
          throw new Error("Firebase Admin SDK could not be initialized.");
        }
      } else {
        throw new Error("Firebase Admin SDK could not be initialized in production.");
      }
    }
  }
  db = getFirestore();
};

async function launchBrowser() {
  const executablePath = await chromium.executablePath || "/usr/bin/chromium-browser";

  return await puppeteer.launch({
    args: chromium.args,
    executablePath,
    headless: chromium.headless,
    defaultViewport: chromium.defaultViewport,
  });
}


export async function scrapeRetailerProductPage(
  url: string,
  retailer: string,
  sku?: string,
  fallbackUrls: string[] = [],
  signal?: AbortSignal 
): Promise<ScrapedRetailerResult | null> {
  console.log(` Scraping ${retailer} for SKU: ${sku || "unknown"} at ${url}`);
  try {
    await initializeAdmin();

    if (!url || typeof url !== "string" || !validateUrl(url)) {
      console.warn(" Invalid or missing URL:", url);
      return null;
    }

    if (!retailer || typeof retailer !== "string") {
      console.warn(" Invalid or missing retailer:", retailer);
      return null;
    }


    const cacheId = `${retailer}-${encodeURIComponent(url)}`.replace(/[^a-zA-Z0-9-_]/g, "");
    const cacheRef = db.collection("retailerCache").doc(cacheId);
    const cached = await cacheRef.get();

    if (cached.exists) {
      const data = cached.data() as ScrapedRetailerResult;
      const age = Date.now() - new Date(data.updatedAt).getTime();
      if (age < CACHE_TTL_HOURS * 60 * 60 * 1000) return data;
    }

    let browser!: Browser

    try {
      browser = await launchBrowser();
      console.time(`Scraping ${retailer}`);
      const startTime = Date.now();
      const page = await browser.newPage();
      await page.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/114.0.0.0 Safari/537.36");
      await page.setExtraHTTPHeaders({ "Accept-Language": "en-GB,en;q=0.9" });

      await delay(1000 + Math.random() * 500);
      console.log(" Waiting a bit before navigating...");

      const maxRetries = 3;
      let pageLoaded = false;

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          console.log(" Navigating to", url);
          let urlsToTry = [url, ...fallbackSearchUrls({ name: sku, brand: retailer, sku })];

          for (const fallbackUrl of urlsToTry) {
            try {
              console.log(` Trying URL: ${fallbackUrl}`);
              await page.goto(fallbackUrl, { waitUntil: "networkidle2", timeout: 40000 });

              const html = await page.content();
              if (isEmulator()) {
                fs.writeFileSync(`./debug-${retailer}-${Date.now()}.html`, html);
              }

              if (html && (html.includes("product") || html.length > 5000)) {
                console.log(" Valid content loaded:", page.url());
                break;
              } else {
                console.warn("⚠️ Blank or invalid HTML from", fallbackUrl);
              }
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : String(err);
              console.warn(`[${retailer}] Fallback failed: ${fallbackUrl}`, message);
            }
          }

          console.log(`[${retailer}] Navigated to: ${page.url()}`);

          try {
            const productLink = await page.$('a[href*="/t/"], a[href*="/product/"]');
            if (productLink) {
              const href = await productLink.evaluate(el => el.getAttribute("href"));
              const fullUrl = href?.startsWith("http") ? href : `https://www.nike.com${href}`;
              console.log(`[${retailer}] Navigating to product page: ${fullUrl}`);
              await page.goto(fullUrl, { waitUntil: "networkidle2", timeout: 20000 });
            }
          } catch (err) {
            console.warn(`[${retailer}] No clickable product tile found on search page`);
          }

          pageLoaded = true;
          break;
        } catch (err: any) {
          console.warn(` Retry ${attempt} failed for ${retailer}: ${err.message}`);
          if (attempt === maxRetries) {
            console.error(` Timeout or navigation error for ${retailer} after ${maxRetries} attempts.`);
            return {
              retailer,
              price: "N/A",
              sizes: [],
              url,
              available: false,
              updatedAt: new Date().toISOString(),
              sourceType: "retailer",
              imageUrl: null,
            };
          }
        }
      }

    const finalUrl = page.url();
    console.log(` Navigated to ${finalUrl} for ${retailer}`);
    console.log(`[${retailer}] Final page title:`, await page.title());

    if (
      finalUrl.includes("/search") ||
      !finalUrl.includes("/product") ||
      !(await page.$('[class*=price], [data-test*="price"]'))
    ) {
      console.warn(`[${retailer}] Search result page didn't lead to product.`);
      const allFallbacks = [...fallbackUrls, ...fallbackSearchUrls({ name: sku, brand: retailer, sku })];


      for (const fallback of allFallbacks) {
        try {
          console.log(`[${retailer}] Trying fallback URL: ${fallback}`);
          const fallbackPage = await browser.newPage();
          await fallbackPage.goto(fallback, { waitUntil: "domcontentloaded", timeout: 10000 });

          const productUrl = await fallbackPage.evaluate(() => {
            const link = document.querySelector("a[href*='/product/'], a[href*='/t/']");
            return link?.getAttribute("href");
          });

          if (productUrl) {
            const fullProductUrl = productUrl.startsWith("http") ? productUrl : `https://${new URL(fallback).host}${productUrl}`;
            console.log(`[${retailer}] Navigating to fallback product page: ${fullProductUrl}`);

            await fallbackPage.goto(fullProductUrl, { waitUntil: "networkidle0", timeout: 15000 });
            url = fullProductUrl; 
            break;
          }

          console.warn(`[${retailer}] No valid product link found on fallback page`);
        } catch (err) {
          console.warn(`[${retailer}] Fallback failed: ${fallback}`);
        }
      }
    }
    
    
    console.log(`[${retailer}] Final URL before scraping: ${finalUrl}`);
const scraped = await scrapeByRetailer(page, retailer, finalUrl);

if (!scraped) {
  console.warn(` scrapeByRetailer returned null for ${retailer}`);
  return null;
}

if (!scraped.price || scraped.price === "N/A") {
  console.warn(`[${retailer}] Price not found or invalid for SKU: ${sku}`);
}

if (!scraped.sizes || scraped.sizes.length === 0) {
  console.warn(`[${retailer}] No sizes scraped for SKU: ${sku}`);
}

if (!scraped.imageUrl) {
  console.warn(`[${retailer}] Image URL missing for SKU: ${sku}`);
}

const result: ScrapedRetailerResult = {
  retailer: scraped.retailer,
  price: scraped.price ?? "N/A",
  sizes: scraped.sizes || [],
  url: scraped.url,
  available: scraped.available,
  updatedAt: scraped.updatedAt,
  sourceType: scraped.sourceType,
  imageUrl: scraped.imageUrl ?? null,
};

await cacheRef.set(result);
await db.collection("scrapeLogs").add(result);

console.log(" Scrape successful:", result);
console.log(` Scrape duration: ${Date.now() - startTime}ms`);
console.timeEnd(`Scraping ${retailer}`);
return result;

} catch (scrapeErr) {
  console.error(`[${retailer}] Scrape error during page interaction for SKU: ${sku}`, scrapeErr);
  return null;
} finally {
  if (browser) await browser.close();
}

} catch (err) {
console.error(" scrapeRetailerProductPage wrapper error:", err);
return null;
}
}

async function scrapeByRetailer(
  page: Page,
  retailer: string,
  url: string
): Promise<ScrapedRetailerResult | null> {
  switch (retailer) {
    case "Nike":
      return await scrapeNikePage(page, retailer, url);
    case "JD Sports":
      return await scrapeJDSportsPage(page, retailer, url);
    case "Foot Locker":
      return await scrapeFootLockerPage(page, retailer, url);
    default:
      console.warn(` No scraper defined for ${retailer}, skipping.`);
      return null;
  }
}

async function scrapeNikePage(page: Page, retailer: string, url: string): Promise<ScrapedRetailerResult> {
  const html = await page.content();
  console.log(`[${retailer}] Scraping Nike detail page: ${url}`);

try {
  await page.waitForSelector('[data-e2e="product-price"], .pri', { timeout: 10000 });
} catch {
  console.warn(`[${retailer}] Product price selector not found.`);
}

try {
  await page.waitForSelector('[data-qa="size-selector"] button', { timeout: 10000 });
} catch {
  console.warn(`[${retailer}] Size selector not found.`);
}
  if (isEmulator()) fs.writeFileSync(`./debug-${retailer}-${Date.now()}.html`, html);

  if (!html || html.length < 5000) {
  console.warn(" Blank or blocked HTML from", page.url());
}
  const price =
  (await page.$eval('[data-e2e="product-price"]', el => el.textContent?.trim())) ||
  (await page.$eval(".pri", el => el.textContent?.trim())) ||
  "N/A";

  const imageUrl = await page.$eval("img[class*=product]", el => el.getAttribute("src"));
  const available = /Add to Bag|In Stock|Choose Size/.test(html);

  const sizes = await page.$$eval('[data-qa="size-selector"] button', (nodes) =>
    nodes.map((node) => ({
      size: (node as HTMLElement).innerText.trim(),
      available: !node.hasAttribute("disabled"),
    }))
  );

  console.log(" Nike Sizes scraped:", sizes);

  return {
    retailer,
    price,
    sizes: sizes || [],
    url,
    available: sizes.some(s => s.available),
    updatedAt: new Date().toISOString(),
    sourceType: "retailer",
    imageUrl: imageUrl ?? null,
  };
}

async function scrapeJDSportsPage(page: Page, retailer: string, url: string): Promise<ScrapedRetailerResult> {
  const html = await page.content();
  if (isEmulator()) fs.writeFileSync(`./debug-${retailer}-${Date.now()}.html`, html);

  const firstTile = await page.$('a[href*="/product/"]');
  if (firstTile) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle2", timeout: 10000 }),
      firstTile.click()
    ]);
  }

  const finalUrl = page.url();

  try {
  await page.waitForSelector('[data-test="product-price"], [class*=price]', { timeout: 10000 });
} catch {
  console.warn(`[${retailer}] Price selector did not appear in time.`);
}

try {
  await page.waitForSelector('[data-test="product-price"], [class*=price]', { timeout: 10000 });
} catch {
  console.warn(`[${retailer}] Price selector did not appear in time.`);
}


await page.waitForSelector('[data-test="product-price"], [class*=price]', { timeout: 10000 });
const price =
  (await page.$eval('[data-test="product-price"]', el => el.textContent?.trim())) ||
  (await page.$eval('.pri', el => el.textContent?.trim())) ||
  (await page.$eval('[class*=price]', el => el.textContent?.trim())) ||
  "N/A";

  const imageUrl = await page.$eval("img[class*=product]", el => el.getAttribute("src"));

  const sizes = await page.$$eval('.productSizes .size-button', (nodes) =>
    nodes.map((node) => ({
      size: (node as HTMLElement).innerText.trim(),
      available: !node.classList.contains("disabled"),
    }))
  );

  return {
    retailer,
    price,
    sizes: sizes || [],
    url: finalUrl,
    available: sizes.some(s => s.available),
    updatedAt: new Date().toISOString(),
    sourceType: "retailer",
    imageUrl: imageUrl ?? null,
  };
}

async function scrapeFootLockerPage(page: Page, retailer: string, url: string): Promise<ScrapedRetailerResult> {
  const html = await page.content();
  if (isEmulator()) fs.writeFileSync(`./debug-${retailer}-${Date.now()}.html`, html);

  if (!html || html.length < 5000) {
  console.warn("⚠️ Blank or blocked HTML from", page.url());
}
  const price = await page.$eval(".ProductPrice", el => el.textContent?.trim() || "N/A");
  const imageUrl = await page.$eval("img[class*=product]", el => el.getAttribute("src"));
  const available = /Select Size|Available/.test(html);

  const sizes = await page.$$eval('.SizeSelector button, .c-product-size button', (nodes) =>
    nodes.map((node) => ({
      size: (node as HTMLElement).innerText.trim(),
      available: !node.hasAttribute("disabled") && !node.classList.contains("unavailable"),
    }))
  );

  console.log(" Foot Locker Sizes scraped:", sizes);

  return {
    retailer,
    price,
    sizes: sizes || [],
    url,
    available: sizes.some(s => s.available),
    updatedAt: new Date().toISOString(),
    sourceType: "retailer",
    imageUrl: imageUrl ?? null,
  };
}


export async function runScraper(sneaker: { url?: string; retailer?: string }) {
  console.log(" runScraper called with:", sneaker);

  if (
    !sneaker ||
    typeof sneaker !== "object" ||
    !sneaker.url ||
    typeof sneaker.url !== "string" ||
    !validateUrl(sneaker.url)
  ) {
    console.warn(" Invalid retailer URL passed to runScraper:", sneaker?.url);
    return null;
  }

  return await scrapeRetailerProductPage(sneaker.url, sneaker.retailer || "Unknown");
}