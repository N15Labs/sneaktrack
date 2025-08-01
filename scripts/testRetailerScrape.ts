import { fetchSneakerRetailerData } from "../functions/src/retailerScraper";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(fs.readFileSync("./functions/serviceAccountKey.json", "utf-8"));
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = getFirestore();

(async () => {
  const sneaker = {
    name: "Air Max 95 Recraft",
    sku: "DA4301-100"
  };

  const results = await fetchSneakerRetailerData(sneaker, db);
  console.log(JSON.stringify(results, null, 2));
})();
