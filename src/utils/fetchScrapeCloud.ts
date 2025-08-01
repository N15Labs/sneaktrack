export async function fetchScrapeCloud(
  url: string,
  retailer: string,
  preferredSize: string = "UK 9",
  sku?: string
) {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SIZE_CHECKER_URL}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, retailer, sku, preferredSize }),
    });

    if (!res.ok) {
      console.warn(` sizeChecker API failed: HTTP ${res.status}`);
      return null;
    }

    const data = await res.json();

    if (!data || !Array.isArray(data.sizes)) {
      console.warn(" Invalid response from sizeChecker endpoint");
      return null;
    }

    return {
      sizes: data.sizes,
      available: !!data.available,
      updatedAt: new Date().toISOString(),
      price: "N/A",
      imageUrl: null,
    };

  } catch (err) {
    console.error(" fetchScrapeCloud failed to fetch retailer data:", err);
    return null;
  }
}
