import sneakerOverridesRaw from "../../src/data/sneakerUrlOverrides.json" assert { type: "json" };
import { cleanString } from "../utils/cleanString"; 


function validateRetailerUrl(url: string): boolean {
  return typeof url === "string" && url.startsWith("http") && !url.includes("undefined") && !url.includes("null");
}


const sneakerOverrides = sneakerOverridesRaw as Record<
  string,
  {
    name: string;
    sku: string;
    retailers: Record<string, string>;
  }
>;

type RetailerType = "scrape" | "api";

type RetailerEntry = {
  retailer: string;
  url: string;
  type: RetailerType;
};

export function getRetailerUrls(
  sneaker: {
    name: string;
    sku?: string;
    brand?: string;
    links?: Record<string, string>;
  },
  mode: "display" | "scrape" = "display"
): RetailerEntry[] {
  const encodedKey = cleanString(sneaker.name || "");
  const sku = sneaker.sku || "";
  const name = sneaker.name || "";
  const override = sneakerOverrides[encodedKey];

  const seenRetailers = new Set<string>();

  const dedupe = (retailers: RetailerEntry[]) => {
    return retailers.filter(({ retailer }) => {
      if (seenRetailers.has(retailer)) return false;
      seenRetailers.add(retailer);
      return true;
    });
  };

  if (override?.retailers) {
    const fromOverrides = Object.entries(override.retailers).map(([retailer, url]) => ({
      retailer,
      url,
      type: "scrape" as const,
    }));

    const fallbackRetailers: RetailerEntry[] = [
      {
        retailer: "StockX",
        url: sneaker.links?.stockX || `https://stockx.com/search?s=${sku || encodedKey}`,
        type: "api",
      },
      {
        retailer: "Flight Club",
        url: sneaker.links?.flightClub || `https://www.flightclub.com/catalogsearch/result/?q=${sku || encodedKey}`,
        type: "api",
      },
      {
        retailer: "Stadium Goods",
        url: sneaker.links?.stadiumGoods || `https://www.stadiumgoods.com/search?q=${sku || encodedKey}`,
        type: "api",
      },
    ];

    return dedupe([...fromOverrides, ...fallbackRetailers]);
  }

  const encodedSku = encodeURIComponent(sku);
  const encodedName = encodeURIComponent(name);

  const skuUrls: RetailerEntry[] = [
    { retailer: "Nike", url: `https://www.nike.com/gb/t/${encodedSku}`, type: "scrape" },
    { retailer: "JD Sports", url: `https://www.jdsports.co.uk/search/${encodedSku}/`, type: "scrape" },
    { retailer: "Foot Locker", url: `https://www.footlocker.com/search?query=${encodedSku}`, type: "scrape" },
    { retailer: "GOAT", url: `https://www.goat.com/search?query=${encodedSku}`, type: "api" },
    { retailer: "StockX", url: `https://stockx.com/search?s=${encodedSku}`, type: "api" },
  ];

  const nameUrls: RetailerEntry[] = [
    { retailer: "Nike", url: `https://www.nike.com/gb/w?q=${encodedName}`, type: "scrape" },
    { retailer: "JD Sports", url: `https://www.jdsports.co.uk/search/${encodedName}/`, type: "scrape" },
    { retailer: "Foot Locker", url: `https://www.footlocker.com/search?query=${encodedName}`, type: "scrape" },
    { retailer: "GOAT", url: `https://www.goat.com/search?query=${encodedName}`, type: "api" },
    { retailer: "StockX", url: `https://stockx.com/search?s=${encodedName}`, type: "api" },
  ];

  const allRetailers: RetailerEntry[] = [
    ...(sku ? skuUrls : nameUrls),
    {
      retailer: "Adidas",
      url: `https://www.adidas.co.uk/search?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "Puma",
      url: `https://uk.puma.com/uk/en/search?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "New Balance",
      url: `https://www.newbalance.co.uk/search?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "Supreme",
      url: `https://www.supremenewyork.com/shop/search?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "Footasylum",
      url: `https://www.footasylum.com/page/search/?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "Size?",
      url: `https://www.size.co.uk/search/?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "END",
      url: `https://www.endclothing.com/gb/catalogsearch/result/?q=${sku || encodedKey}`,
      type: "scrape",
    },
    {
      retailer: "Flight Club",
      url: sneaker.links?.flightClub || `https://www.flightclub.com/catalogsearch/result/?q=${sku || encodedKey}`,
      type: "api",
    },
    {
      retailer: "Stadium Goods",
      url: sneaker.links?.stadiumGoods || `https://www.stadiumgoods.com/search?q=${sku || encodedKey}`,
      type: "api",
    },
  ];

  const selectedRetailers = ["Nike", "JD Sports", "Foot Locker", "GOAT", "StockX"];

  if (mode === "display") {
    const validatedRetailers = allRetailers.filter(r => {
    const isValid = validateRetailerUrl(r.url);
    if (!isValid) console.warn(` Invalid retailer URL for ${r.retailer}: ${r.url}`);
    return isValid;
  });

  return dedupe(validatedRetailers.filter(r => selectedRetailers.includes(r.retailer)));

  }

  const validatedRetailers = allRetailers.filter(r => {
  const isValid = validateRetailerUrl(r.url);
  if (!isValid) console.warn(` Invalid retailer URL for ${r.retailer}: ${r.url}`);
  return isValid;
});

return dedupe(validatedRetailers);

}
