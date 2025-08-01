export async function GET() {
  console.log("Checking RAPIDAPI Key:", process.env.RAPIDAPI_KEY ? "FOUND" : "MISSING");

  if (!process.env.RAPIDAPI_KEY) {
    return new Response(JSON.stringify({ error: "RAPIDAPI_KEY is missing" }), { status: 500 });
  }

  return new Response(JSON.stringify({ message: "RAPIDAPI_KEY loaded successfully!" }), {
    status: 200,
  });
}
