import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import admin from "firebase-admin";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import path from "path";
import { fileURLToPath } from "url";
import fetch from "node-fetch";
import fs from "fs";

const APIFY_API_TOKEN_SECRET = defineSecret("APIFY_API_TOKEN");
const STOCKX_API_KEY_SECRET = defineSecret("STOCKX_API_KEY");
const SERVICE_ACCOUNT_KEY = defineSecret("SERVICE_ACCOUNT_KEY");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let db: FirebaseFirestore.Firestore;

async function initializeFirebase() {
  if (!admin.apps.length) {
    if (process.env.FUNCTIONS_EMULATOR === "true" || process.env.NODE_ENV === "development") {
      const serviceAccountPath = path.resolve(__dirname, "../serviceAccountKey.json");
      const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf-8"));
      initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      console.log(" Firebase initialized with local serviceAccount.");
    } else {
      const creds = JSON.parse(await SERVICE_ACCOUNT_KEY.value());
      initializeApp({
        credential: admin.credential.cert(creds),
      });
      console.log(" Firebase initialized from secret.");
    }
  }

  db = getFirestore();
}

function generateRaffleDocId(sku: string | undefined, retailer: string | undefined): string {
  const safeSku = sku?.replace(/[^\w\-]/g, "-") || "unknown-sku";
  const safeRetailer = retailer?.replace(/[^\w\-]/g, "-") || "unknown-retailer";
  return `${safeSku}-${safeRetailer}`;
}

async function uploadRaffleToFirestore(raffle: any) {
  try {
    const docId = generateRaffleDocId(raffle.sku, raffle.retailer);
    const ref = db.collection("raffles").doc(docId);
    await ref.set({
      ...raffle,
      ...(raffle.imageUrl ? { imageUrl: raffle.imageUrl } : {}),
      uploadedAt: new Date().toISOString(),
    });

    console.log(` Uploaded raffle for ${raffle.sku} at ${raffle.retailer}`);
  } catch (error) {
    console.error(` Error uploading raffle for ${raffle.sku} at ${raffle.retailer}:`, error);
  }
}

export const uploadRaffles = onRequest(
  {
    region: "europe-west1",
    timeoutSeconds: 300,
    memory: "2GiB",
    secrets: [APIFY_API_TOKEN_SECRET, STOCKX_API_KEY_SECRET, SERVICE_ACCOUNT_KEY],
  },
  async (req, res) => {
    try {
      await initializeFirebase();

      const { scrapeRaffles } = await import("../src/utils/raffleScraper.js");

      const APIFY_DATASET_ID = "rsd7Yhe8cb8eZElyv";
      const APIFY_API_TOKEN = await APIFY_API_TOKEN_SECRET.value();
      const STOCKX_API_KEY = await STOCKX_API_KEY_SECRET.value();

      async function fetchApifyDataset(datasetId: string): Promise<any[]> {
        const url = `https://api.apify.com/v2/datasets/${datasetId}/items?clean=true&format=json`;
        const headers = { Authorization: `Bearer ${APIFY_API_TOKEN}` };
        const response = await fetch(url, { headers });
        if (!response.ok) throw new Error("Failed to fetch Apify dataset");
        const data = await response.json() as any[];
        console.log(` Apify fetched ${data.length} raffles`);
        return data;
      }

      async function fetchStockXHyped(): Promise<string[]> {
        const url = `https://stockx.com/api/browse?_search=hyped&limit=30`;
        const headers: Record<string, string> = {};
        if (STOCKX_API_KEY) headers["x-api-key"] = STOCKX_API_KEY;

        try {
          const response = await fetch(url, { headers });
          if (!response.ok) throw new Error("Failed to fetch StockX hype list");
          const data = await response.json();
          return Array.isArray((data as { Products: any[] }).Products)
            ? (data as { Products: any[] }).Products.map((item: any) => item.styleId).filter(Boolean)
            : [];
        } catch (error) {
          console.error(" StockX hype fetch error:", error);
          return [];
        }
      }

      const [manualRaffles, apifyRaffles, hypedSkus] = await Promise.all([
        scrapeRaffles(),
        fetchApifyDataset(APIFY_DATASET_ID),
        fetchStockXHyped(),
      ]);

      const allRaffles = [...manualRaffles, ...apifyRaffles];
      const filtered = hypedSkus.length
        ? allRaffles.filter((r) => r.sku && hypedSkus.includes(r.sku))
        : allRaffles;

      const seen = new Set();
      const uniqueRaffles = filtered.filter((raffle) => {
        const key = `${raffle.sku}-${raffle.retailer}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      for (const raffle of uniqueRaffles) {
        await uploadRaffleToFirestore(raffle);
      }

      const manualRaffleExample = {
        sneakerId: "CT8527-100",
        retailer: "END",
        url: "https://endclothing.com/raffle",
        deadline: "2025-04-20T23:59:00Z",
        sku: "CT8527-100",
        raffleUrl: "https://endclothing.com/raffle",
        type: "draw",
        instructions: "Enter the raffle on END's website.",
        sizes: [],
      };

      await uploadRaffleToFirestore(manualRaffleExample);
      console.log(" Manually added raffle example.");

      res.status(200).send(` Uploaded ${uniqueRaffles.length} raffles + 1 manual.`);
    } catch (err: any) {
      console.error(" Function error:", err);
      res.status(500).send(` Failed: ${err.message}`);
    }
  }
);
