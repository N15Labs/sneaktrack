import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import { showNotification } from "./showNotificationUtil";

type RetailerStock = {
  sizes: string[];
  price: number;
};

export type SneakerPriceDoc = {
  name: string;
  availability: Record<string, RetailerStock>;
};

export function listenToSneaker(
  sku: string,
  callback?: (data: SneakerPriceDoc) => void
) {
  return onSnapshot(doc(db, "retailerPrices", sku), (snap) => {
    if (!snap.exists()) return;

    const d = snap.data() as SneakerPriceDoc;

    for (const [retailer, stock] of Object.entries(d.availability ?? {})) {
      if (Array.isArray(stock?.sizes) && stock.sizes.length > 0) {
        showNotification(
          ` ${d.name || "Sneaker"} restocked at ${retailer} – Sizes: ${stock.sizes.join(", ")}`
        );
        break; 
      }
    }

    if (callback) callback(d);
  });
}
