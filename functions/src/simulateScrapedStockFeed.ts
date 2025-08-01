import fetch from "node-fetch";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ServiceAccount } from "firebase-admin";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const serviceAccountJson = require("../serviceAccountKey copy.json") as ServiceAccount;

initializeApp({
  credential: cert(serviceAccountJson),
});

const db = getFirestore();

const randomSizes = () => {
  const sizes = ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11", "UK 12"];
  const count = Math.floor(2 + Math.random() * 4);
  return sizes.sort(() => 0.5 - Math.random()).slice(0, count);
};

const retailers = ["Nike", "JD Sports", "Footasylum", "Foot Locker", "Size?", "END"];

type Sneaker = {
  sku: string;
  name: string;
  brand?: string;
  retailPrice?: number;
};

type SneakerDatabaseResponse = {
  sneakers: Sneaker[];
};

async function getHypedSneakers(): Promise<Sneaker[]> {
  try {
    const res = await fetch("http://localhost:3000/api/sneakerDatabase");

    if (!res.ok) throw new Error(`Failed to fetch sneakerDatabase: ${res.status}`);

    const data = (await res.json()) as SneakerDatabaseResponse;
    return Array.isArray(data.sneakers) ? data.sneakers : [];
  } catch (err) {
    console.warn("  Failed to fetch real sneakers, using fallback mock.");
    return [
      {
        sku: "TEST-001",
        name: "Mock Sneaker",
        brand: "Nike",
        retailPrice: 160,
      },
    ];
  }
}

async function pushMockScrapedStockUpdate() {
  const sneakers = await getHypedSneakers();
  if (sneakers.length === 0) return;

  const sneaker = sneakers[Math.floor(Math.random() * sneakers.length)];
  if (!sneaker?.sku) {
    console.warn(" Missing SKU. Skipping:", sneaker?.name);
    return;
  }

  const stockByRetailer: Record<string, { sizes: string[]; price: number }> = {};

  for (const retailer of retailers) {
    stockByRetailer[retailer] = {
      sizes: randomSizes(),
      price: sneaker.retailPrice ?? 175,
    };
  }

  const update = {
    id: sneaker.sku,
    sku: sneaker.sku,
    name: sneaker.name ?? "Unnamed Sneaker",
    brand: sneaker.brand ?? "Unknown",
    retailPrice: sneaker.retailPrice ?? 175,
    availability: stockByRetailer,
    lastUpdated: new Date().toISOString(),
    source: "mock-retailer-scrape",
  };

  await db.collection("sneakerPrices").doc(sneaker.sku).set(update);
  console.log(` [${update.lastUpdated}] Updated ${sneaker.name} with mock stock data`);
}

console.log(" Mock sneaker stock simulator is running every 30 seconds...");
setInterval(pushMockScrapedStockUpdate, 30_000);
