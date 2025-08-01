import { validSneaker } from "@/utils/validSneaker";
import pMap from "p-map";

const devCache = {
  data: null,
  timestamp: 0,
};

async function fetchSizeAvailability({ sku, name, brand }) {
  try {
    const url = `https://europe-west1-sneaktrack-142e0.cloudfunctions.net/sizeChecker?sku=${encodeURIComponent(
      sku
    )}&name=${encodeURIComponent(name)}&brand=${encodeURIComponent(brand)}`;

    const res = await fetch(url);
    if (!res.ok) {
      console.warn(` SizeChecker failed for ${sku}: ${res.status}`);
      return [];
    }

    const json = await res.json();
    return json.sizes || [];
  } catch (err) {
    console.error(` SizeChecker error for ${sku}:`, err.message || err);
    return [];
  }
}

function splitSneakers(sneakers) {
  return {
    hero: sneakers[0],
    featured: sneakers.slice(1, 5),
    lessFeatured: sneakers.slice(5),
  };
}

/**
 * @typedef {object} LinkObject
 * @property {string} [stockx] 
 */

/**
 * @typedef {object} MediaObject
 * @property {string} [imageUrl] 
 */

/**
 * @typedef {object} SneakerData
 * @property {string} id 
 * @property {string} title 
 * @property {string} brand 
 * @property {string | null} image 
 * @property {LinkObject} [links] 
 * @property {MediaObject} [media]
 * @property {any[]} [scrapedPrices] 
 * @property {string[]} [sizeAvailability] 
 * @property {string} [sku] 
 * @property {string} [name] 
 * @property {number} [retailPrice] 
 * @property {string} [styleId] 
 */

export default async function handler(req, res) {
  if (req.url === "/favicon.ico") {
    return res.status(204).end();
  }

  if (
    process.env.NODE_ENV === "development" &&
    devCache.data &&
    Date.now() - devCache.timestamp < 5 * 60 * 1000 
  ) {
    console.log(" Serving dev cache");
    return res.status(200).json(devCache.data);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000); 
    const brandParam = (req.query.brand || "").trim();
    const limitRaw = req.query.limit;
    const maxPriceRaw = req.query.max_price;

    const brands = brandParam ? [brandParam] : ["Nike", "Adidas", "New Balance", "Converse"];

    const limit =
      process.env.NODE_ENV === "development" ? 5 : parseInt(limitRaw ?? "20");
    const max_price = parseInt(maxPriceRaw ?? "500");
    const sort = "rank";

    if (!/^\d+$/.test(limitRaw ?? "20") || isNaN(limit) || limit < 3 || limit > 100) {
      res.status(400).json({ error: "Invalid limit: must be a number between 3 and 100" });
      return;
    }

    if (!/^\d+$/.test(maxPriceRaw ?? "500") || isNaN(max_price) || max_price <= 0) {
      res.status(400).json({ error: "Invalid max_price: must be a positive number" });
      return;
    }

    const cacheKey = `${(brandParam || "multi").toLowerCase()}-${limit}-${max_price}`;
    const CACHE_URL = process.env.NEXT_PUBLIC_CACHE_FUNCTION_URL;

    const cacheURL = `https://europe-west1-sneaktrack-142e0.cloudfunctions.net/getCachedSneakers?cacheKey=${cacheKey}`;
    try {
      const cachedRes = await fetch(cacheURL, { signal: controller.signal });
      if (cachedRes.ok) {
        const cachedData = await cachedRes.json();
        return res.status(200).json(cachedData);
      } else if (cachedRes.status !== 404) {
        console.warn(` Unexpected status from getCachedSneakers: ${cachedRes.status}`);
      }
    } catch (err) {
      console.error(" Failed to fetch cached sneaker data from Cloud Function:", err);
    }

    let sneakerData = [];
    let source = "StockX";

    for (const brand of brands) {
      const stockxUrl = `https://stockx.com/api/browse?_search=${encodeURIComponent(brand)}&limit=${limit}`;
      try {
        const stockxRes = await fetch(stockxUrl, {
          headers: { "x-api-key": process.env.STOCKX_API_KEY },
          signal: controller.signal,
        });
        if (stockxRes.ok) {
          const stockxJson = await stockxRes.json();
          if (Array.isArray(stockxJson.Products)) {
            sneakerData.push(...stockxJson.Products);
          }
        }
      } catch (err) {
        console.error(`StockX ${brand} error:`, err);
      }
    }

    if (sneakerData.length === 0) {
      source = "SneakersAPI";
      for (const brand of brands) {
        const fallbackUrl = `https://api.sneakersapi.dev/api/v3/stockx/products?limit=${limit}&query=${encodeURIComponent(brand)}&max_price=${max_price}&sort=${sort}`;
        try {
          const sneakersRes = await fetch(fallbackUrl, {
            headers: { Authorization: process.env.SNEAKERSAPI_KEY },
            signal: controller.signal,
          });
          if (sneakersRes.ok) {
            const sneakersJson = await sneakersRes.json();
            if (Array.isArray(sneakersJson.data)) {
              sneakerData.push(...sneakersJson.data);
            }
          }
        } catch (err) {
          console.error(`SneakersAPI ${brand} error:`, err);
        }
      }
    }

    if (sneakerData.length === 0) {
      source = "SneakerAPI HTX";
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);
      console.log(" Fetching retailer for", { sku, name, brand });
      try {
        const res = await fetch("https://sneaker-api-htx.herokuapp.com/api/sneakers?limit=10", { signal: controller.signal });
        clearTimeout(timeout);
        const data = await res.json();
        if (Array.isArray(data)) {
          sneakerData.push(
            ...data.map((item) => ({
              id: item.id || item.style_id || item.name,
              title: item.name,
              brand: item.brand,
              image: item.thumbnail,
              price: item.retailPrice,
              media: { imageUrl: item.thumbnail },
            }))
          );
        }
      } catch (err) {
        if (err.name === "AbortError") {
          console.warn(` Retailer fetch aborted for ${sku}`);
        } else {
          console.error("Sneaker API HTX fallback failed:", err.message || err);
        }
      }
    }
    
    sneakerData = sneakerData.filter((item) => item.sku && (item.name || item.title));
    console.log(` Raw sneaker count: ${sneakerData.length}`);
    let enriched = [];
    try {
      enriched = await pMap(
        sneakerData,
        async (item) => {
          const sku = item.styleId || item.sku;
          const nameRaw = item.name || item.title || "";
          const brandRaw = item.brand || "";

          if (!validSneaker({ sku, name: nameRaw, brand: brandRaw })) {
            console.warn(" Skipping retailer price fetch due to invalid data", {
              sku,
              name: nameRaw,
              brand: brandRaw,
            });
            return {
              ...item,
              scrapedPrices: [],
              retailPrice: item.retailPrice ?? 0,
              sizeAvailability: [],
            };
          }

          const name = encodeURIComponent(nameRaw);
          const brand = encodeURIComponent(brandRaw);
          const cleanedSku = sku.includes("/") ? sku.split("/")[0] : sku;

          let scraped = [];
          try {
            const scrapeRes = await Promise.race([
              fetch(`https://europe-west1-sneaktrack-142e0.cloudfunctions.net/getRetailerPrices?sku=${encodeURIComponent(cleanedSku)}&name=${name}&brand=${brand}`),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Retailer fetch timeout")), 15000))
            ]);
            const scrapeJson = await scrapeRes.json();
            scraped = Array.isArray(scrapeJson.preview) ? scrapeJson.preview : [];
          } catch (err) {
            console.warn(` Retailer fetch failed for ${sku}`, err.message || err);
          }

          let sizeAvailability = [];
          try {
            const sizeRes = await Promise.race([
              fetchSizeAvailability({ sku, name: nameRaw, brand: brandRaw }),
              new Promise((_, reject) => setTimeout(() => reject(new Error("SizeChecker timeout")), 15000))
            ]);
            sizeAvailability = Array.isArray(sizeRes) ? sizeRes : [];
          } catch (err) {
            console.warn(` SizeChecker failed for ${sku}`, err.message || err);
          }

          return {
            ...item,
            scrapedPrices: scraped,
            sizeAvailability,
            retailPrice: item.retailPrice ?? 0,
            image: item.image || null,
            media: {
              ...(item.media || {}),
              imageUrl: item.media?.imageUrl || null,
            },
          };
        },
        { concurrency: 3 } // ✅ Reduced to prevent lag
      );

      
    } catch (error) {
      console.error("Error during pMap:", error);
      enriched = sneakerData.map(item => ({ ...item, scrapedPrices: [], retailPrice: item.retailPrice ?? 0, sizeAvailability: [] }));
    }

    sneakerData = enriched;

    console.log(` Enriched sneaker count: ${enriched.length}`);

    const isValidImage = (url) =>
      typeof url === "string" &&
      url.startsWith("http") &&
      !url.includes("undefined") &&
      !url.includes("null") &&
      !url.endsWith(".png.png") &&
      !url.endsWith(".jpg.jpg");

      sneakerData = sneakerData.map((item) => {
        const fallbackImage = item.scrapedPrices?.find((p) => p.imageUrl)?.imageUrl ?? null;
      
        if (!isValidImage(item.image ?? "") && isValidImage(fallbackImage)) {
          item.image = fallbackImage;
        }
      
        if (item.media && !isValidImage(item.media.imageUrl ?? "") && isValidImage(fallbackImage)) {
          item.media.imageUrl = fallbackImage;
        }
      
        return item;
      });      

    const enrichedSneakers = sneakerData;
    const { hero, featured, lessFeatured } = splitSneakers(enrichedSneakers);

    if (CACHE_URL && enrichedSneakers?.length) {
      try {
        await fetch(CACHE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cacheKey,
            data: enrichedSneakers,
            cachedAt: Date.now(),
          }),
        });
      } catch (err) {
        console.error(" Failed to cache enriched sneakers:", err);
      }
    } else {
      console.warn(" Skipping cache save — CACHE_URL or enrichedSneakers missing");
    }

    if (process.env.NODE_ENV === "development") {
      devCache.data = {
        source,
        heroSneaker: hero,
        featuredSneakers: featured,
        lessFeaturedSneakers: lessFeatured,
        partial: enrichedSneakers === sneakerData,
      };
      devCache.timestamp = Date.now();
    }

    clearTimeout(timeout);
    return res.status(200).json({
      source,
      heroSneaker: hero,
      featuredSneakers: featured,
      lessFeaturedSneakers: lessFeatured,
      partial: enrichedSneakers === sneakerData,
    });

  } catch (err) {
    console.error("Error fetching sneaker data:", err);
    return res.status(500).json({ error: err.message });
  }
}