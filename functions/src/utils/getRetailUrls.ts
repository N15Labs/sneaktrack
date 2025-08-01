import { loadSneakerOverrides } from "./loadSneakerOverrides.js";
import { cleanString } from "./cleanString.js";
import { scrapeRetailerProductPage } from "./scrapeRetailerProductPage.js";

type RetailerEntry = {
  retailer: string;
  url: string;
  type: "scrape" | "api";
};

function validateRetailerUrl(url: string): boolean {
  return typeof url === "string" && url.startsWith("http") && !url.includes("undefined");
}

export function getRetailerUrls(
  sneaker: {
    name?: string;
    sku?: string;
    brand?: string;
    links?: Record<string, string>;
  },
  mode: "scrape" | "api" | "display" = "scrape"
): RetailerEntry[] {
  if (!sneaker || typeof sneaker !== "object" || !sneaker.name) {
    console.warn(" getRetailerUrls: Sneaker object missing name", sneaker);
    return [];
  }

  const sneakerOverrides = loadSneakerOverrides();
  const encodedSku = cleanString(sneaker.sku);
  const encodedName = cleanString(sneaker.name);
  const encodedQuery = encodeURIComponent(`${sneaker.name || ""} ${sneaker.sku || ""}`.trim());
  const encodedBrandName = encodeURIComponent(`${sneaker.brand || ""} ${sneaker.name || ""}`.trim());
  const override = sneakerOverrides?.[encodedName];
  const seenRetailers = new Set<string>();

  const brand = (sneaker.brand || "").toLowerCase();
  const name = sneaker.name || "";
  const sku = sneaker.sku || "";

  const brandUrlBuilders: Record<string, () => RetailerEntry[]> = {
    nike: () => [
      {
        retailer: "Nike",
        url: `https://www.nike.com/gb/w?q=${encodeURIComponent(name)}`,
        type: "scrape" as const,
      },
    ],
    adidas: () => [
      {
        retailer: "Adidas",
        url: `https://www.adidas.co.uk/search?q=${encodeURIComponent(name)}`,
        type: "scrape" as const,
      },
    ],
  };

  const dedupe = (retailers: RetailerEntry[]): RetailerEntry[] =>
    retailers.filter(({ retailer }) => {
      if (seenRetailers.has(retailer)) return false;
      seenRetailers.add(retailer);
      return true;
    });

  let fallbackRetailers: RetailerEntry[] = [
    {
      retailer: "StockX",
      url: `https://stockx.com/search?s=${sku || encodedQuery}`,
      type: "api",
    },
    {
      retailer: "GOAT",
      url: `https://www.goat.com/search?query=${sku || encodedQuery}`,
      type: "api",
    },
    {
      retailer: "Flight Club",
      url: `https://www.flightclub.com/catalogsearch/result/?q=${sku || encodedQuery}`,
      type: "api",
    },
    {
      retailer: "Stadium Goods",
      url: `https://www.stadiumgoods.com/search?q=${sku || encodedQuery}`,
      type: "api",
    },
  ];

  if (brandUrlBuilders[brand]) {
    fallbackRetailers = fallbackRetailers.concat(brandUrlBuilders[brand]!());
  }

  if (override?.retailers) {
    const fromOverrides = Object.entries(override.retailers)
      .filter(([_, url]) => validateRetailerUrl(url as string))
      .map(([retailer, url]) => {
        const urlStr = url as string;
        const isSearchPage = urlStr.includes("/search") || urlStr.includes("?q=");
        return {
          retailer,
          url: urlStr,
          type: isSearchPage ? "api" as const : "scrape" as const,
        };
      });

    return dedupe([...fromOverrides, ...fallbackRetailers]);
  }

  const validFallbacks = fallbackRetailers.filter(({ url }) => {
    const isValid = validateRetailerUrl(url);
    if (!isValid) console.warn(` Invalid fallback retailer URL: ${url}`);
    return isValid;
  });

  console.log(" Generated fallback URLs:", validFallbacks.map((r) => r.url));
  console.log(" Sneaker input to getRetailerUrls:", sneaker);

  const allRetailers: RetailerEntry[] = [
    {
      retailer: "Nike",
      url: `https://www.nike.com/gb/w?q=${encodedSku || encodedBrandName}`,
      type: "scrape" as const,
    },
    {
      retailer: "Adidas",
      url: `https://www.adidas.co.uk/search?q=${encodedSku || encodedBrandName}`,
      type: "scrape" as const,
    },
    {
      retailer: "JD Sports",
      url: `https://www.jdsports.co.uk/search/${encodedSku || encodedBrandName}/`,
      type: "scrape" as const,
    },
    {
      retailer: "Foot Locker",
      url: `https://www.footlocker.com/search?query=${encodedSku || encodedBrandName}`,
      type: "scrape" as const,
    },
    {
      retailer: "Footasylum",
      url: `https://www.footasylum.com/page/search/?q=${encodedBrandName}`,
      type: "scrape" as const,
    },
    {
      retailer: "Size?",
      url: `https://www.size.co.uk/search/?q=${encodedBrandName}`,
      type: "scrape" as const,
    },
    {
      retailer: "END",
      url: `https://www.endclothing.com/gb/catalogsearch/result/?q=${encodedBrandName}`,
      type: "scrape" as const,
    },
    {
      retailer: "GOAT",
      url: `https://www.goat.com/search?query=${encodedQuery}`,
      type: "api" as const,
    },
    {
      retailer: "StockX",
      url: `https://stockx.com/search?s=${encodedQuery}`,
      type: "api" as const,
    },
    {
      retailer: "Flight Club",
      url: `https://www.flightclub.com/catalogsearch/result/?q=${encodedQuery}`,
      type: "api" as const,
    },
    {
      retailer: "Stadium Goods",
      url: `https://www.stadiumgoods.com/search?q=${encodedQuery}`,
      type: "api" as const,
    },
    ...validFallbacks,
  ].filter(({ url }) => {
    const isValid = validateRetailerUrl(url);
    if (!isValid) console.warn(` Invalid generated URL: ${url}`);
    return isValid;
  });

const filteredRetailers = allRetailers.filter((entry) => {
  if (mode === "scrape") return entry.type === "scrape";
  return true; 
});

const selectedRetailers = ["Nike", "JD Sports", "Foot Locker", "GOAT", "StockX"];
const selected = dedupe(filteredRetailers.filter(({ retailer }) =>
  selectedRetailers.includes(retailer)
));

console.log(" Final selected URLs:", selected.map((r) => r.url));
return selected;

    }
