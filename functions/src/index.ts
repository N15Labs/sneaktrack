import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { getFirestore } from "firebase-admin/firestore";
import { fetchSneakerRetailerData } from "./retailerScraper.js";
import { runScraper } from "./utils/scrapeRetailerProductPage.js";
import { scrapeRaffles } from "./utils/raffleScraper.js";
import { initializeAdmin } from "./utils/initAdmin.js";

export const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");
import { sizeCheckerHandler } from "./sizeChecker.js";

export const scrapeRetailer = onRequest(
  {
    region: "europe-west1",
    secrets: [serviceAccountSecret],
    timeoutSeconds: 120,
    memory: "2GiB",
  },
  async (req, res) => {
    try {
      await import("./utils/initAdmin.js").then((m) => m.initializeAdmin());
      const sneaker = req.body;

      if (!sneaker || typeof sneaker !== "object" || (!sneaker.sku && !sneaker.name)) {
        res.status(400).json({ error: "Missing sku or name" });
        return;
      }      

      const result = await runScraper(sneaker);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error(" Scraper failed:", err);
      res.status(500).json({ error: "Scraper error" });
    }
  }
);

export const getRetailerPrices = onRequest(
  {
    region: "europe-west1",
    secrets: [serviceAccountSecret],
    timeoutSeconds: 300,
    memory: "2GiB",
  },
  async (req, res) => {
    try {
      await import("./utils/initAdmin.js").then((m) => m.initializeAdmin());
      const db = getFirestore();
      const { sku, name, brand } = req.query;

      if (typeof sku !== "string" || typeof name !== "string") {
        console.warn(" Missing sku or name:", { sku, name });
        res.status(400).json({ error: "Missing sku or name" });
        return;

      }

      console.log("📡 Retailer scraper called with:", { sku, name, brand });

      const sneaker = {
        name: name as string,
        sku: sku as string,
        brand: brand as string,
      };

      let results;
      try {
        results = await fetchSneakerRetailerData(sneaker, db);
      } catch (err) {
        console.error(" Failed to fetch sneaker retailer data:", err);
        res.status(500).json({ error: "Failed to fetch retailer data." });
        return;
      }


      console.log(" getRetailerPrices completed:", {
        sku: sneaker.sku,
        brand: sneaker.brand,
        count: results.length,
        preview: results.slice(0, 2),
      });

      res.status(200).json({ results });
    } catch (err: any) {
      console.error(" Error in getRetailerPrices:", err);
      res.status(500).json({ error: err.message || "Unexpected error" });
    }
  }
);

export const uploadRaffles = onRequest(
  {
    region: "europe-west1",
    secrets: [serviceAccountSecret],
    timeoutSeconds: 300,
    memory: "1GiB",
  },
  async (req, res) => {
    try {
      await import("./utils/initAdmin.js").then((m) => m.initializeAdmin());
      const db = getFirestore();

      console.log(" Starting raffle upload...");
      const raffles = await scrapeRaffles();

      if (!Array.isArray(raffles)) {
        throw new Error("scrapeRaffles() must return an array");
      }

      const BATCH_SIZE = 10;
      let uploadedCount = 0;

      for (let i = 0; i < raffles.length; i += BATCH_SIZE) {
        const batch = db.batch();
        const chunk = raffles.slice(i, i + BATCH_SIZE);

        for (const raffle of chunk) {
          const docId = `${raffle.sku}-${raffle.retailer}`;
          const docRef = db.collection("raffles").doc(docId);
          batch.set(docRef, {
            ...raffle,
            uploadedAt: new Date().toISOString(),
          });
        }

        await batch.commit();
        uploadedCount += chunk.length;
        console.log(` Committed batch of ${chunk.length} raffles`);
      }

      console.log(` Uploaded ${uploadedCount} raffles in total`);
      res.status(200).json({ success: true, uploaded: uploadedCount });
    } catch (err: any) {
      console.error(" Error in uploadRaffles:", err.message);
      res.status(500).json({ error: err.message });
    }
  }
);

export const sizeChecker = onRequest(
  {
    region: "europe-west1",
    secrets: [serviceAccountSecret],
    timeoutSeconds: 300,
    memory: "2GiB",
  },
  sizeCheckerHandler
);


export { saveCachedSneakers } from "./saveCachedSneakers.js";
export { fetchSneakerRetailerData } from "./utils/fetchSneakerRetailerData.js";

