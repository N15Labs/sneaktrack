import pMap from "p-map";
import { fetchSizeAvailability } from "../utils/fetchSizeAvailability.js";
import { fetchSneakerRetailerData } from "../utils/fetchSneakerRetailerData.js";

type Sneaker = {
  styleId?: string;
  sku?: string;
  name?: string;
  title?: string;
  brand?: string;
  retailPrice?: number;
  [key: string]: any;
};

export default async function enrichSneakers(sneakers: Sneaker[]): Promise<Sneaker[]> {
  return await pMap(
    sneakers,
    async (item): Promise<Sneaker> => {
      const sku = item.styleId || item.sku;
      const nameRaw = item.name || item.title || "";
      const brandRaw = item.brand || "";

      if (!sku || !nameRaw) {
        console.warn(" Skipping enrichment due to missing sku/name:", { sku, name: nameRaw });
        return {
          ...item,
          scrapedPrices: [],
          retailPrice: item.retailPrice ?? 0,
          sizeAvailability: [],
        };
      }

      const retailerResults = await fetchSneakerRetailerData({
        name: nameRaw,
        sku,
        brand: brandRaw,
        image: item.image,
        links: item.links,
        retailPrice: item.retailPrice,
      });

      const prices = (retailerResults.preview || []).map((r) =>
        parseFloat(r.price?.replace(/[^\d.]/g, "") || "0")
      );

      const minPrice = Math.min(...prices.filter((p) => p > 0));

      const sizeAvailability = await fetchSizeAvailability({ sku, name: nameRaw });

      return {
        ...item,
        scrapedPrices: retailerResults,
        retailPrice: isNaN(minPrice) ? item.retailPrice ?? 0 : minPrice,
        sizeAvailability,
      };
    },
    { concurrency: 5 }
  );
}
