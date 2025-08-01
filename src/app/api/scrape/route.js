import puppeteer from "puppeteer";

export async function GET() {
  try {
    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-blink-features=AutomationControlled"],
    });

    const page = await browser.newPage();

    const brandUrls = {
      nike: "https://www.nike.com/gb/launch",
      newBalance: "https://www.newbalance.com/men/shoes/new-arrivals/",
      puma: "https://us.puma.com/us/en/men/shoes/new-arrivals",
    };

    const allSneakerData = [];

    for (const [brand, url] of Object.entries(brandUrls)) {
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });

        if (brand === "nike") {
          const productLinks = await page.evaluate(() => {
            const anchors = Array.from(document.querySelectorAll("a[href*='/launch/t/']"));
            const uniqueLinks = [...new Set(anchors.map(a => a.href))];
            return uniqueLinks.slice(0, 10);
          });

          for (const link of productLinks) {
            const productPage = await browser.newPage();
            try {
              await productPage.goto(link, { waitUntil: "domcontentloaded", timeout: 30000 });

              const sneaker = await productPage.evaluate((brand, link) => {
                const name = document.querySelector("h1, h2, [class*=headline]")?.textContent?.trim() || "N/A";
                const price = document.querySelector("div[class*=price], span[class*=price], .sr-only")?.textContent?.trim() || "N/A";
                const image = document.querySelector("img.image-img")?.getAttribute("src") || null;

                return {
                  brand,
                  name,
                  price,
                  image,
                  url: link,
                };
              }, brand, link);

              if (sneaker.name !== "N/A" && sneaker.price !== "N/A") {
                allSneakerData.push(sneaker);
              }

            } catch (error) {
              console.warn(`⚠️ Skipping product page ${link} due to error:`, error.message);
            } finally {
              await productPage.close();
            }
          }
        } else {
          const sneakerData = await page.evaluate((brand) => {
            const productSelector = ".product-card";
            const nameSelector = ".product-card__title";
            const priceSelector = ".product-card__price";

            return Array.from(document.querySelectorAll(productSelector)).map((el) => ({
              brand,
              name: el.querySelector(nameSelector)?.textContent?.trim() || "N/A",
              price: el.querySelector(priceSelector)?.textContent?.trim() || "N/A",
            }));
          }, brand);

          allSneakerData.push(...sneakerData);
        }

      } catch (error) {
        console.warn(`⚠️ Skipping ${brand} due to error:`, error.message);
      }
    }

    await browser.close();
    return new Response(JSON.stringify(allSneakerData), { status: 200 });

  } catch (error) {
    console.error("❌ Error scraping sneaker data:", error.message);

    const fallback = {
      data: {
        price: "N/A",
        available: false,
        sizes: [],
        url: "unknown",
        imageUrl: null,
        updatedAt: new Date().toISOString(),
        sourceType: "retailer",
      },
      error: error.message || "Unknown scrape failure",
    };

    return new Response(JSON.stringify(fallback), { status: 200 });
  }
}
