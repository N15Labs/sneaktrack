import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";

export const SERVICE_ACCOUNT_KEY = defineSecret("SERVICE_ACCOUNT_KEY");

let appInitialized = false;

async function initializeAdminAppWithLocalFallback() {
  if (!admin.apps.length && !appInitialized) {
    try {
      let credentials;

      if (process.env.FUNCTIONS_EMULATOR === "true" || process.env.NODE_ENV === "development") {
        credentials = JSON.parse(fs.readFileSync("./serviceAccountKey.json", "utf-8"));
      } else {
        const raw = process.env.SERVICE_ACCOUNT_KEY;
        console.log("🔑 [saveCachedSneakers] Raw SERVICE_ACCOUNT_KEY:", raw); 
        if (!raw) {
          throw new Error("SERVICE_ACCOUNT_KEY is not defined");
        }
        const credentials = JSON.parse(raw);

      }

      admin.initializeApp({
        credential: admin.credential.cert(credentials),
      });

      appInitialized = true;
    } catch (err) {
      console.error(" Firebase Admin initialization failed:", err instanceof Error ? err.message : err);
      throw new Error("Firebase Admin SDK init failed");
    }
  }
}

export const saveCachedSneakers = onRequest(
  { secrets: [SERVICE_ACCOUNT_KEY] },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send(" Method not allowed");
      return;
    }

    const { cacheKey, data, cachedAt } = req.body;

    if (!cacheKey || !data || !cachedAt) {
      res.status(400).send(" Missing required fields");
      return;
    }

    try {
      await initializeAdminAppWithLocalFallback();
      const db = getFirestore();

      const batch = db.batch();
      const featured = Array.isArray(data?.featuredSneakers) ? data.featuredSneakers : [];
      const lessFeatured = Array.isArray(data?.lessFeaturedSneakers) ? data.lessFeaturedSneakers : [];
      const hero = data?.heroSneaker ? [data.heroSneaker] : [];

      const allSneakers = [...hero, ...featured, ...lessFeatured].filter(Boolean);

      if (!Array.isArray(allSneakers) || allSneakers.length === 0) {
        console.warn(" No sneakers to save, skipping cache:", cacheKey);
        res.status(200).json({ success: false, reason: "No sneakers to cache" });
        return;
      }

      allSneakers.forEach((sneaker) => {
        const id = sneaker?.sku || sneaker?.name;
        if (!id) return;
        const docRef = db.collection("cachedSneakersBySku").doc(id);
        batch.set(docRef, sneaker);
      });

      await batch.commit();

      console.log(` Cached sneakers saved: ${cacheKey}`);
      res.status(200).json({ success: true });
    } catch (err) {
      console.error(" Cache save failed:", err);
      res.status(500).send(" Save failed");
    }
  }
);