import puppeteer from "puppeteer";
import { load } from "cheerio";
import { getRetailerUrls } from "./getRetailUrls.js";
import { db } from "../lib/server/firestore-Admin.js"; 
import { scrapeRetailerProductPage } from "./scrapeRetailerProductPage.js";
import { Timestamp } from "firebase-admin/firestore";
import admin from "firebase-admin";
const messaging = admin.messaging();

type AvailabilityResult = {
  url: string;
  size: string;
  isAvailable?: boolean;
  cached?: boolean;
  error?: string;
  retailer?: string;
};

async function storeSizeAvailability(
  sneakerId: string,
  retailerName: string,
  url: string,
  size: string,
  isAvailable: boolean
) {
  try {
    await db.collection("sizeAvailability").add({
      sneakerId,
      retailer: retailerName,
      url,
      size,
      isAvailable,
      timestamp: Timestamp.now(),
      expiresAt: Timestamp.fromDate(new Date(Date.now() + 2 * 60 * 60 * 1000)), 
    });
    console.log(`Availability for ${sneakerId} size ${size} at ${retailerName} stored.`);
  } catch (error) {
    console.error("Error storing size availability:", error);
  }
}

async function triggerRestockNotifications(sku: string | undefined, sizes: string[], retailer: { retailer: string; url: string }) {
  if (!sku) return;

  const wishlistSnapshot = await db
    .collectionGroup("trackedSneakers")
    .where("sku", "==", sku)
    .get();

  wishlistSnapshot.forEach(async (wishlistDoc: FirebaseFirestore.QueryDocumentSnapshot) => {
    const userRef = wishlistDoc.ref.parent.parent;
    const userDoc = userRef && (await userRef.get());
    const token = userDoc?.data()?.fcmToken;
    const preferredSize = wishlistDoc.data().size;

    if (token && sizes.includes(preferredSize)) {
      try {
        await messaging.send({
          token,
          notification: {
            title: `Restock Alert: ${sku}`,
            body: `${preferredSize} available at ${retailer.retailer}`,
          },
        });
        console.log(`Restock notification sent to user for ${sku} size ${preferredSize} at ${retailer.retailer}`);
      } catch (error) {
        console.error("Error sending restock notification:", error);
      }
    }
  });
}

export async function fetchSizeAvailability({
  name,
  sku,
}: {
  name: string;
  sku?: string;
}): Promise<AvailabilityResult[]> {
  const allSizes: AvailabilityResult[] = [];

  try {
    const retailers = getRetailerUrls({ name, sku });
    const browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();

    for (const retailer of retailers) {
      try {
        const result = await scrapeRetailerProductPage(retailer.url, retailer.retailer, sku);
    
        if (!result || !Array.isArray(result.sizes)) {
          allSizes.push({
            url: retailer.url,
            size: "Unknown",
            isAvailable: false,
            retailer: retailer.retailer,
          });
          continue;
        }
    
        const availableSizes = result.sizes
          .filter(s => s.available)
          .map(s => s.size);
    
        for (const size of availableSizes) {
          await storeSizeAvailability(sku || name, retailer.retailer, retailer.url, size, true);
        }
    
        await db.collection("sizeAvailability").add({
          sneakerId: sku || name,
          retailer: retailer.retailer,
          url: retailer.url,
          sizes: availableSizes,
          timestamp: Timestamp.now(),
          expiresAt: Timestamp.fromDate(new Date(Date.now() + 2 * 60 * 60 * 1000)),
        });
    
        await triggerRestockNotifications(sku, availableSizes, retailer);
    
        allSizes.push({
          url: retailer.url,
          size: availableSizes.join(", "),
          isAvailable: availableSizes.length > 0,
          retailer: retailer.retailer,
        });
      } catch (err) {
        console.error(`Error scraping ${retailer.url}:`, err);
        allSizes.push({
          url: retailer.url,
          size: "Unknown",
          error: err instanceof Error ? err.message : "Unknown scraping error",
          retailer: retailer.retailer,
        });
      }
    }    

    await browser.close();
    return allSizes;
  } catch (err) {
    console.error("fetchSizeAvailability error:", err);
    return [
      {
        url: "",
        size: "Unknown",
        error: err instanceof Error ? err.message : "Failed to check availability",
      },
    ];
  }
}