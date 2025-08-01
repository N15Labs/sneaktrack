export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const sku = searchParams.get("sku");

  if (!sku) {
    return new Response(JSON.stringify({ error: "Missing required param: sku" }), { status: 400 });
  }

  if (!process.env.RAPIDAPI_KEY) {
    console.warn("API key is missing.");
    return new Response(JSON.stringify({ error: "API key missing" }), { status: 500 });
  }

  try {
    const response = await fetch(`https://real-time-sneaker-prices.p.rapidapi.com/sneakers/${sku}`, {
      headers: {
        "x-rapidapi-host": "real-time-sneaker-prices.p.rapidapi.com",
        "x-rapidapi-key": process.env.RAPIDAPI_KEY,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch sneaker price. Status: ${response.status}`);
    }

    const data = await response.json();
    return new Response(JSON.stringify(data), { status: 200 });
  } catch (error) {
    console.error("Error fetching sneaker price data:", error.message);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
