import { onRequest } from "firebase-functions/v2/https";
import { db } from "../lib/server/firestore-Admin.js";

export const getCachedSneakers = onRequest(async (req, res) => {
  const { cacheKey } = req.query;

  if (!cacheKey || typeof cacheKey !== "string") {
    res.status(400).send(" Missing or invalid cacheKey.");
    return;
  }

  try {
    const snapshot = await db
      .collection("sneakersCache")
      .where("cacheKey", "==", cacheKey)
      .get();

    const cached = snapshot.docs[0]?.data();

    if (!cached || !cached.data) {
      res.status(404).send(" Cache not found or malformed");
      return;
    }

    const { heroSneaker, featuredSneakers, lessFeaturedSneakers } = cached.data;

    res.status(200).json({
      heroSneaker,
      featuredSneakers,
      lessFeaturedSneakers,
    });
    return;
  } catch (err) {
    console.error(" getCachedSneakers error:", err);
    res.status(500).send("Internal error");
  }
});