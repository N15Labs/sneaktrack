export async function GET() {
  const stockxApiKey = process.env.NEXT_PUBLIC_STOCKX_API_KEY;

  if (!stockxApiKey) {
    console.warn("StockX API key is missing. Skipping StockX data.");
    return new Response(JSON.stringify([]), { status: 200 });
  }

  try {
    const response = await fetch("https://api.stockx.com/v2/catalog/search?query=nike", {
      headers: {
        "Content-Type": "application/json",
        "x-api-key": stockxApiKey,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch StockX data");
    }

    const data = await response.json();
    return new Response(JSON.stringify(data), { status: 200 });
  } catch (error) {
    console.error("Error fetching StockX data:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
