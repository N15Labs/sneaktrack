import fs from "fs";
import chromium from "chrome-aws-lambda";
import puppeteer from "puppeteer-core";
import type { Page } from "puppeteer-core"; 
import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";

export const serviceAccountSecret = defineSecret("SERVICE_ACCOUNT_KEY");

export type Raffle = {
  sku: string;
  raffleUrl: string;
  retailer: string;
  deadline: string;
  type: "draw" | "first-come";
  instructions: string;
  sizes: string[];
  imageUrl?: string;
  title?: string;
};

function isLocal() {
  return process.env.FUNCTIONS_EMULATOR === "true";
}

async function getExecutablePath(): Promise<string> {
  if (isLocal()) {
    const localPaths = [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    ];
    for (const path of localPaths) {
      if (fs.existsSync(path)) return path;
    }
    throw new Error(" Chrome executable not found locally.");
  }

  return (await chromium.executablePath) || "/usr/bin/chromium-browser";
}

async function autoScroll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      let totalHeight = 0;
      const distance = 100;
      const timer = setInterval(() => {
        const scrollHeight = document.body.scrollHeight;
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 100);
    });
  });
}

export async function scrapeRaffles(): Promise<Raffle[]> {
  const browser = await puppeteer.launch({
    args: chromium.args,
    executablePath: await getExecutablePath(),
    headless: chromium.headless,
    defaultViewport: chromium.defaultViewport,
  });

  const page = await browser.newPage();
  const raffles: Raffle[] = [];

  const scrapeSite = async (
    url: string,
    handler: ($: CheerioAPI) => Raffle[]
  ) => {

    try {
      await page.goto(url, { waitUntil: "networkidle2", timeout: 0 });
      await autoScroll(page);
      const html = await page.content();
      const $ = cheerio.load(html);
      raffles.push(...handler($));
    } catch (error) {
      console.error(` Error scraping ${url}:`, error);
    }
  };

  try {
    // END Clothing
    await scrapeSite("https://launches.endclothing.com", ($) => {
      return $(".launches-product-tile").map((_, el) => {
        const title = $(el).find(".launches-product-name").text().trim();
        const url = "https://launches.endclothing.com" + $(el).find("a").attr("href");
        const sku = title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".lazyload").attr("data-src");
        return {
          sku,
          raffleUrl: url,
          retailer: "END Clothing",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via END Launches platform.",
          sizes: [],
          imageUrl,
          title,
        };
      }).get();
    });

    // SNS
    await scrapeSite("https://uk.sneakersnstuff.com/en/launches", ($) => {
      return $(".product-list-item").map((_, el) => {
        const title = $(el).find(".name").text().trim();
        const url = $(el).find("a").attr("href");
        const sku = title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".lazyload").attr("data-src");
        return url ? [{
          sku,
          raffleUrl: `https://uk.sneakersnstuff.com${url}`,
          retailer: "Sneakersnstuff",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter on SNS site.",
          sizes: [],
          imageUrl,
          title,
        }] : [];
      }).get();
    });

    // Footpatrol
    await scrapeSite("https://www.footpatrol.com/launches/", ($) => {
      return $(".productCard").map((_, el) => {
        const title = $(el).find(".productCard_name").text().trim();
        const url = $(el).find("a").attr("href");
        const sku = title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".productCard_imageContainer img").attr("src");
        if (!url) return null;
        return {
          sku,
          raffleUrl: `https://www.footpatrol.com${url}`,
          retailer: "Footpatrol",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via Footpatrol Launches.",
          sizes: [],
          imageUrl,
          title,
         };
      }).get().filter(Boolean);
    });

    // Size?
    await scrapeSite("https://www.size.co.uk/launches/", ($) => {
      return $(".productCard").map((_, el) => {
        const title = $(el).find(".productCard_name").text().trim();
        const url = $(el).find("a").attr("href");
        const sku = title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".productCard_imageContainer img").attr("src");
        if (!url) return null;
        return {
          sku,
          raffleUrl: `https://www.size.co.uk${url}`,
          retailer: "Size?",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via Size? Launches.",
          sizes: [],
          imageUrl,
          title,
        };
      }).get().filter(Boolean);
    });

    // Kith
    await scrapeSite("https://kith.com/pages/kith-early-access", ($) => {
      return $("a").map((_, el) => {
        const url = $(el).attr("href");
        const title = $(el).text().trim();
        const imageUrl = $(el).find("img").attr("src");
        const sku = title.replace(/\s+/g, "-").toLowerCase();
        return url && title ? [{
          sku,
          raffleUrl: url.startsWith("http") ? url : `https://kith.com${url}`,
          retailer: "Kith",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via Kith Early Access.",
          sizes: [],
          imageUrl,
          title,
        }] : [];
      }).get();
    });

    // SVD
    await scrapeSite("https://www.sivasdescalzo.com/en/launches", ($) => {
      return $(".product-grid__item").map((_, el) => {
        const url = $(el).find("a").attr("href");
        const title = $(el).find(".product-grid-item__name").text().trim();
        const sku = title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".product-grid-item__image-link img").attr("src");
        return url && title ? [{
          sku,
          raffleUrl: `https://www.sivasdescalzo.com${url}`,
          retailer: "SVD",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via SVD Launches.",
          sizes: [],
          imageUrl,
          title,
        }] : [];
      }).get();
    });

    // Nike
    await scrapeSite("https://www.nike.com/launch", ($) => {
      return $("a.card-link").map((_, el) => {
        const url = $(el).attr("href") || "";
        const title = $(el).find(".card-title").text().trim() || "Unknown Title";
        const skuMatch = url.match(/\/launch\/t\/([a-zA-Z0-9-]+)/);
        const sku = skuMatch?.[1] || title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".product-card__hero-image img").attr("src") || "";
        return url && title ? [{
          sku,
          raffleUrl: `https://www.nike.com${url}`,
          retailer: "Nike",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via Nike SNKRS app or web.",
          sizes: [],
          imageUrl,
          title,
        }] : [];
      }).get();
    });

    // Adidas
    await scrapeSite("https://www.adidas.co.uk/yeezy", ($) => {
      return $("a.gl-product-card__details-main").map((_, el) => {
        const url = $(el).attr("href");
        const title = $(el).find(".gl-product-card__title").text().trim();
        const skuMatch = url?.match(/\/product\/([A-Z0-9]+)/);
        const sku = skuMatch?.[1] || title.replace(/\s+/g, "-").toLowerCase();
        const imageUrl = $(el).find(".gl-product-card__image-link img").attr("src");
        return url && title ? [{
          sku,
          raffleUrl: `https://www.adidas.co.uk${url}`,
          retailer: "Adidas",
          deadline: new Date().toISOString(),
          type: "draw" as const,
          instructions: "Enter via Adidas Confirmed or site.",
          sizes: [],
          imageUrl,
          title,
        }] : [];
      }).get();
    });

    // SoleRetriever
    await scrapeSite("https://www.soleretriever.com/raffles", ($) => {
      return $(".raffle-card").map((_, el) => {
        const title = $(el).find(".raffle-title").text().trim();
        const url = $(el).find("a").attr("href");
        const deadlineText = $(el).find(".raffle-deadline").text().trim();
        const imageUrl = $(el).find(".raffle-image img").attr("src");
        if (title && url) {
          const fullUrl = `https://www.soleretriever.com${url}`;
          const skuMatch = title.match(/[A-Z]{2,5}\d{3,5}-?\d{0,4}/);
          const sku = skuMatch?.[0] || title.replace(/\s+/g, "-").toLowerCase();
          const deadline = new Date(deadlineText).toISOString();
          return [{
            sku,
            raffleUrl: fullUrl,
            retailer: "SoleRetriever",
            deadline,
            type: "draw" as const,
            instructions: "Visit the site to enter.",
            sizes: [],
            imageUrl,
            title,
          }];
        }
        return [];
      }).get();
    });

  } catch (err) {
    console.error(" Raffle scrape failed:", err);
  } finally {
    await browser.close();
  }

  return raffles;
}
