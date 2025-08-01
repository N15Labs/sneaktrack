export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const sneakerId = searchParams.get("sneakerId");

  if (!sneakerId) {
    return new Response(JSON.stringify({ error: "sneakerId is required" }), { status: 400 });
  }

  if (!process.env.RAPIDAPI_KEY) {
    console.warn("V1 Sneakers API key is missing.");
    return new Response(JSON.stringify({ error: "API key missing" }), { status: 500 });
  }

  try {
    console.log(`Fetching data for sneakerId: ${sneakerId}`);

    const response = await fetch(`https://v1-sneakers.p.rapidapi.com/v1/sneakers/${sneakerId}`, {
      headers: {
        "x-rapidapi-host": "v1-sneakers.p.rapidapi.com",
        "x-rapidapi-key": process.env.RAPIDAPI_KEY,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch V1 sneaker data. Status: ${response.status}`);
    }

    const data = await response.json();
    return new Response(JSON.stringify(data), { status: 200 });
  } catch (error) {
    console.error("Error fetching V1 sneaker data:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
