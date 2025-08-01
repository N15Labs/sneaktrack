import { validSneaker } from "./validSneaker.js"; 

export async function fetchScrapeCloud(url: string, retailer: string) {
  if (!validSneaker({ brand: retailer })) {
    console.warn(" Invalid data passed to fetchScrapeCloud:", { url, retailer });
    return [];
  }

  const res = await fetch(
    "https://europe-west1-sneaktrack-142e0.cloudfunctions.net/scrapeRetailer",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, retailer }),
    }
  );

  if (!res.ok) throw new Error("Failed to scrape from cloud function");

  const json = await res.json();
  return json.data;
}
