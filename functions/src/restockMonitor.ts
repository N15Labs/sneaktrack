import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import fetch from "node-fetch";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
  });
}

const db = getFirestore();

export async function checkRestocks(): Promise<void> {
  const sneakersSnap = await db.collection("trackedSneakers").get();

  for (const docSnap of sneakersSnap.docs) {
    const sneaker = docSnap.data();
    try {
      const res = await fetch(`https://www.footlocker.com/search?query=${sneaker.sku}`);
      const html = await res.text();

      if (html.includes("In Stock")) {
        await db.collection("sneakers").doc(sneaker.sku).update({
          restocked: true,
          lastRestock: new Date(),
        });
        console.log(` Restock found for ${sneaker.sku}`);
      }
    } catch (err) {
      console.error(` Restock check failed for ${sneaker.sku}:`, err);
    }
  }
}
