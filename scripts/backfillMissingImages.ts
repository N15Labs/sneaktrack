import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { scrapeRetailerProductPage } from "../functions/src/utils/scrapeRetailerProductPage";
import { initializeAdmin } from "../functions/src/utils/initAdmin";
import sneakerCacheRaw from "../data/sneakerCache.json" assert { type: "json" };

interface SneakerEntry {
  isAvailable: boolean;
  size: string;
  url: string;
  retailer: string;
  createdAt: string;
  expiresAt: {
    _seconds: number;
    _nanoseconds: number;
  };
  image?: string;
}

const sneakerCache: Record<string, SneakerEntry> = sneakerCacheRaw;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outputPath = path.join(__dirname, "../data/sneakerCache.json");

async function backfill() {
  await initializeAdmin();

  for (const [, entry] of Object.entries(sneakerCache)) {
    if (!entry.image || entry.image.includes("placeholder")) {
      try {
        const scraped = await scrapeRetailerProductPage(entry.url, entry.retailer);
        entry.image = scraped?.imageUrl ?? "/fallback.webp";
        console.log(` Updated: ${entry.url}`);
      } catch (err) {
        console.error(` Failed to scrape ${entry.url}:`, err);
        entry.image = "/fallback.webp";
      }
    }
  }

  fs.writeFileSync(outputPath, JSON.stringify(sneakerCache, null, 2));
  console.log(" Backfilled sneakerCache.json");
}

backfill();
