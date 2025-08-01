import { NextResponse } from "next/server";
import sharp from "sharp";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const rawUrl = searchParams.get("url");

  if (!rawUrl) {
    return new NextResponse("Missing image URL", { status: 400 });
  }

  let imageUrl;

  try {
    imageUrl = decodeURIComponent(rawUrl);
  } catch {
    return new NextResponse("Invalid URL encoding", { status: 400 });
  }

  if (!imageUrl.startsWith("http")) {
    return new NextResponse("Invalid image URL", { status: 400 });
  }

  try {
    const res = await fetch(imageUrl);

    if (!res.ok) {
      console.warn(`Failed to fetch image: ${imageUrl}`);
      return new NextResponse("Image not found", { status: 404 });
    }

    const contentType = res.headers.get("content-type");
    if (!contentType?.startsWith("image/")) {
      console.warn(`Non-image content returned for ${imageUrl}: ${contentType}`);
      return new NextResponse("Invalid image content", { status: 415 });
    }

    const arrayBuffer = await res.arrayBuffer();
    const originalBuffer = Buffer.from(arrayBuffer);

    const optimizedBuffer = await sharp(originalBuffer)
      .resize({ width: 600 })
      .webp({ quality: 80 })
      .toBuffer();

    return new NextResponse(optimizedBuffer, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=86400, immutable",
        "Content-Length": optimizedBuffer.length.toString(),
      },
    });
  } catch (err) {
    console.error("Image fetch error", err);
    return new NextResponse("Error fetching image", {
      status: 500,
      headers: {
        "Content-Type": "text/plain",
      },
    });
  }
}
