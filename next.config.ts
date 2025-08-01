import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    RAPIDAPI_KEY: process.env.RAPIDAPI_KEY,
    STOCKX_API_KEY: process.env.STOCKX_API_KEY,
    STOCKX_CLIENT_ID: process.env.STOCKX_CLIENT_ID,
    STOCKX_CLIENT_SECRET: process.env.STOCKX_CLIENT_SECRET,
    SNEAKERSAPI_KEY: process.env.SNEAKERSAPI_KEY,

    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.stockx.com" },
      { protocol: "https", hostname: "images.stockx.com" },
      { protocol: "https", hostname: "stockx-assets.imgix.net" }, 
      { protocol: "https", hostname: "**.goat.com" },
      { protocol: "https", hostname: "image.goat.com" },
      { protocol: "https", hostname: "**.flightclub.com" },
      { protocol: "https", hostname: "**.stadiumgoods.com" },
      { protocol: "https", hostname: "**.nike.com" },
      { protocol: "https", hostname: "**.jdsports.com" },
      { protocol: "https", hostname: "**.footlocker.com" },
      { protocol: "https", hostname: "cdn.sneakersapi.dev" },
      { protocol: "https", hostname: "images.complex.com" },
      { protocol: "https", hostname: "cdn.shopify.com" },
    ],
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        child_process: false,
        net: false,
        tls: false,
      };
    }

    return config;
  },
};

export default nextConfig;
