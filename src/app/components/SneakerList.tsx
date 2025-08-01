"use client";

import { useState, useEffect, useMemo} from "react";
import { Bell } from "lucide-react";
import clsx from "clsx";
import Image from "next/image";
import {
  onSnapshot,
  collection,
  query,
  DocumentData,
} from "firebase/firestore";

import { db } from "@/lib/firebaseClient";
import { useUser } from "@/lib/authContext";
import { trackSneaker } from "@/lib/trackSneaker";
import { RaffleSection } from "./RaffleSection";
import { isValidImageUrl } from "@/utils/isValidImageUrl";
import { validSneaker } from "../../utils/validSneaker";
import type { Sneaker } from "@/types/sneaker";
import { fetchScrapeCloud } from "@/utils/fetchScrapeCloud";
import { showNotification } from "@/utils/showNotificationUtil"; 

type ScrapedRetailer = {
  retailer: string;
  url: string;
  price?: string;
  available?: boolean;
  sizes?: { size: string; available: boolean }[];
};

const fetchRetailerData = async (sneaker: Sneaker): Promise<ScrapedRetailer[]> => {
  
  const results: ScrapedRetailer[] = [];

  if (
    typeof sneaker?.sku !== "string" ||
    typeof sneaker?.name !== "string" ||
    typeof sneaker?.brand !== "string" ||
    sneaker.sku.trim().length < 4 ||
    sneaker.name.trim().length < 3
  ) {
    console.warn(" Invalid sneaker data, skipping fetch:", sneaker);
    return results;
  }
  
  if (!validSneaker(sneaker)) {
    console.warn(" Invalid sneaker data, skipping fetch:", sneaker);
    return results;
  }

  const endpointParams = new URLSearchParams({
    sku: sneaker.sku || "",
    name: sneaker.name || "",
    brand: sneaker.brand || "",
    title: sneaker.title || "",
    colorway: sneaker.colorway || "",
  });
  const endpoint = `${process.env.NEXT_PUBLIC_CLOUD_FUNCTION_URL}?${endpointParams.toString()}`;
  
  console.log(" Sneaker passed to fetchSneakerRetailerData:", sneaker);
  

  try {
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const json = await res.json();

    if (Array.isArray(json?.preview)) {
    results.push(...json.preview);
  } else if (Array.isArray(json?.results)) {
    results.push(...json.results);
  }

    if (results.length === 0) {
    console.warn(` Cloud Function returned 0 results for ${sneaker.name}`);
    const fallback = await fetchScrapeCloud(sneaker.name, sneaker.sku);
    if (Array.isArray(fallback) && fallback.length > 0) {
      results.push(...fallback);
    }
  }

  } catch (err) {
    console.warn(` Fetch failed for ${sneaker.name || sneaker.sku}:`, err);
  }

  const fallback = await fetchScrapeCloud(sneaker.name, sneaker.sku);
  if (Array.isArray(fallback) && fallback.length > 0) {
    results.push(...fallback);
  }

  return results;
};

type AvailabilityResult = {
  size: string;
  isAvailable?: boolean;
  cached?: boolean;
  retailer: string;
  url: string;
  sneakerId?: string;
  price?: string;
};

const convertToGBP = (usd: number): string => {
  const rate = 0.78;
  return `£${(usd * rate).toFixed(2)}`;
};

function generateMockAvailability(sneakerId: string): AvailabilityResult[] {
  const ukSizes = ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11", "UK 12"];
  const retailers = ["Nike", "JD Sports", "Footasylum", "Foot Locker", "Size?", "END"];
  const result: AvailabilityResult[] = [];

  const retailerCount = Math.floor(Math.random() * 3) + 2; 

  for (let i = 0; i < retailerCount; i++) {
    const retailer = retailers[Math.floor(Math.random() * retailers.length)];
    const price = (Math.random() * (250 - 100) + 100).toFixed(2);
    const sizeCount = Math.floor(Math.random() * 3) + 2;
    const sizes = ukSizes.sort(() => 0.5 - Math.random()).slice(0, sizeCount);

    for (const size of sizes) {
      result.push({
        size,
        isAvailable: true,
        cached: true,
        retailer,
        url: `https://mock-retailers.com/${sneakerId}/${retailer.toLowerCase().replace(/\s+/g, "-")}`,
        sneakerId,
        price,
      });
    }
  }

  return result;
}


export default function SneakerList({
  sneakers,
  featured = false,
  lessFeatured = false,
}: {
  sneakers: Sneaker[];
  featured?: boolean;
  lessFeatured?: boolean;
}) {
  const { user } = useUser();
  const [sizes, setSizes] = useState<Record<string, AvailabilityResult[]>>({});
  const [filters, setFilters] = useState({ size: "", price: 0, brand: "" });
  const [showRetailersMap, setShowRetailersMap] = useState<Record<string, boolean>>({});
  const [showSizesMap, setShowSizesMap] = useState<Record<string, boolean>>({});

    useEffect(() => {
      if (process.env.NODE_ENV === "development") {
        showNotification("Mock data listener active");
      }
    }, []);

    useEffect(() => {
      const q = query(collection(db, "retailerPrices")); 

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const updates: AvailabilityResult[] = snapshot.docs.map((doc) => {
          const data = doc.data() as DocumentData;

          return {
            size: data.size || "N/A",
            isAvailable: data.inStock ?? true,
            cached: true,
            retailer: data.retailer || "Unknown",
            url: data.url || "#",
            sneakerId: data.sneakerId || doc.id,
            price: data.price || "N/A",
          };
        });

        const grouped: Record<string, AvailabilityResult[]> = {};
        updates.forEach((doc) => {
          const key = doc.sneakerId || "unknown";
          if (!grouped[key]) grouped[key] = [];
          grouped[key].push(doc);
        });

        setSizes((prev) => ({ ...prev, ...grouped }));
      });

      return () => unsubscribe();
    }, []);

    
  const filteredSneakers = useMemo(() => {
    return (sneakers ?? []).filter((s) => {
      return (
        (!filters.size || sizes[s.id]?.some((res) => res.size === filters.size && res.isAvailable)) &&
        (!filters.brand || s.brand === filters.brand) &&
        (!filters.price || (s.retailPrice ?? 0) <= filters.price)
      );
    });
  }, [sneakers, sizes, filters]);

  return (
    <>
      <div className="flex gap-4 mb-6">
        <select
          onChange={(e) => setFilters({ ...filters, size: e.target.value })}
          className="p-2 border rounded"
        >
          <option value="">All Sizes</option>
          {[...Array(8)].map((_, i) => {
            const size = `UK ${i + 5}`;
            return (
              <option key={size} value={size}>
                {size}
              </option>
            );
          })}
        </select>
        <select
          onChange={(e) => setFilters({ ...filters, brand: e.target.value })}
          className="p-2 border rounded"
        >
          <option value="">All Brands</option>
          {["Nike", "Adidas", "Puma", "New Balance"].map((brand) => (
            <option key={brand} value={brand}>
              {brand}
            </option>
          ))}
        </select>
      </div>

      <div className={clsx(
        "grid gap-4 sm:gap-6 md:gap-8",
        featured && "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
        lessFeatured && "grid-cols-1 sm:grid-cols-2",
        !featured && !lessFeatured && "grid-cols-1"
      )}>

        {filteredSneakers
          .slice(
            0,
            featured ? 8 : lessFeatured ? filteredSneakers.length - (filteredSneakers.length % 2) : undefined
          )
          .map((sneaker, index) => {

            const title = sneaker.title || sneaker.name || "Sneaker";
            const retailerData: AvailabilityResult[] = sizes[sneaker.id] || [];

            const isPlaceholder = sneaker.image?.includes("Product-Placeholder-Default");

            const fallbackImage =
              [sneaker.media?.imageUrl, ...(sneaker.scrapedPrices?.map(p => p.imageUrl) || [])]
                .filter((img) => !img?.includes("stockx.com"))
                .find((img) => isValidImageUrl(img)) || "/fallback.webp";

            const imageToUse = isPlaceholder ? fallbackImage : sneaker.image || fallbackImage;

            const imgSrc = imageToUse.startsWith("http")
              ? `/api/imageProxy?url=${encodeURIComponent(imageToUse)}`
              : imageToUse;

            const shouldPrioritize = index === 0;

            const price = sneaker.retailPrice && sneaker.retailPrice > 1 && sneaker.retailPrice < 500
              ? sneaker.retailPrice
              : undefined;


            const priceGBP = price ? convertToGBP(price) : "N/A";
            const availableSizes = retailerData.filter((r) => r.isAvailable).map((r) => r.size);

            const showRetailers = showRetailersMap[sneaker.id];
            const showSizes = showSizesMap[sneaker.id];
            const releaseDate = sneaker.created_at?.split("T")[0] || sneaker.releaseDate || "N/A";
            const isFeaturedBadge = featured && index < 4;
            const isNewBadge = sneaker.releaseDate
              ? new Date(sneaker.releaseDate).getFullYear() === new Date().getFullYear()
              : false;
              
              console.log(" Scraped sizes for", sneaker.id, "→", sizes[sneaker.id]);

            const toggleSizes = (id: string) => {
              setShowSizesMap((prev) => ({ ...prev, [id]: !prev[id] }));

              if (!sizes[id] || sizes[id].length === 0) {
                const mock = generateMockAvailability(id);
                setSizes((prev) => ({
                  ...prev,
                  [id]: mock,
                }));
              }
            };

            const toggleRetailers = async (id: string, sneaker: Sneaker) => {
              setShowRetailersMap((prev) => ({ ...prev, [id]: !prev[id] }));

              if (!sizes[sneaker.id] || sizes[sneaker.id].length === 0) {
                const mock = generateMockAvailability(sneaker.id);
                setSizes((prev) => ({
                  ...prev,
                  [sneaker.id]: mock,
                }));
              }

              if ((!sizes[sneaker.id] || sizes[sneaker.id].length === 0) && !sizes[sneaker.id]?.some(s => s.cached === false)) {
              const result = await fetchRetailerData(sneaker);


                if (result?.length) {
                  setSizes((prev) => {
                    const updatedSizes: AvailabilityResult[] = [];

                    for (const r of result) {
                      if (Array.isArray(r.sizes) && r.sizes.length > 0) {
                        for (const sz of r.sizes) {
                          updatedSizes.push({
                            size: sz.size,
                            isAvailable: sz.available,
                            cached: true,
                            price: r.price ?? undefined,
                            retailer: r.retailer,
                            url: r.url,
                            sneakerId: sneaker.id,
                          });
                        }
                      } else {
                        updatedSizes.push({
                          size: "N/A",
                          isAvailable: true,
                          cached: true,
                          price: r.price ?? undefined,
                          retailer: r.retailer,
                          url: r.url,
                          sneakerId: sneaker.id,
                        });
                      }
                    }
                    console.log(" Full sizes for", sneaker.id, "→", sizes[sneaker.id]);
                    console.log(" Scraped retailer data:", result);

                    return {
                      ...prev,
                      [sneaker.id]: updatedSizes,
                    };
                  });
                }
              }
            };

            return (
              <div key={sneaker.id || sneaker.sku} className="relative">
                <div
                  role="link"
                  tabIndex={0}
                  onClick={() => {
                    window.open(sneaker.link || sneaker.url || "#", "_blank");
                  }}
                  className={clsx(
                    "relative rounded-2xl overflow-hidden transition-all duration-300 border shadow-md group block cursor-pointer",
                    featured
                      ? "bg-[var(--darker-blue)] text-white border-[var(--outline-blue)] hover:scale-[1.02] hover:shadow-2xl"
                      : "bg-white text-black border-sneak-grey hover:shadow-lg"
                  )}
                >
                  {isFeaturedBadge && (
                    <div className="absolute top-2 left-2 bg-yellow-500 text-black py-1 px-2 rounded-md text-xs font-semibold z-10">
                      🔥 Featured
                    </div>
                  )}
                  {isNewBadge && (
                    <div className="absolute top-2 right-2 bg-green-500 text-white py-1 px-2 rounded-md text-xs font-semibold z-10">
                      🆕 New
                    </div>
                  )}

                  {lessFeatured ? (
                    <div className="flex flex-row items-center">
                      <div className="flex-1 text-left p-4">
                        <h3 className="text-xl font-semibold">{title}</h3>
                        <p className="text-base text-sneak-grey">{priceGBP}</p>
                        <>
                          {showSizes && (
                            <ul className="text-sm mt-1 text-sneak-grey">
                              {availableSizes.length > 0 ? (
                                availableSizes.map((s, i) => <li key={i}>✅ {s}</li>)
                              ) : (
                                <li>No sizes available</li>
                              )}
                            </ul>
                          )}

                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleSizes(sneaker.id);
                            }}
                            className="mt-4 w-full sm:w-auto px-6 py-3 text-lg font-semibold tracking-wide text-white bg-[var(--highlight-red)] rounded-xl shadow-md hover:bg-[var(--main-blue)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--highlight-red)] transition"
                          >
                            {showSizes ? "Hide Sizes" : "View Sizes"}
                          </button>
                        </>
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleRetailers(sneaker.id, sneaker);
                          }}
                          className="mt-2 w-full sm:w-auto px-6 py-3 text-lg font-semibold tracking-wide text-white bg-[var(--main-blue)] rounded-xl shadow-md hover:bg-[var(--highlight-red)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--main-blue)] transition"
                        >
                          {showRetailers ? "Hide Retailers" : "Show Retailers"}
                        </button>



                        {showRetailers && retailerData.length > 0 && (
                          <div className="mt-2 space-y-2 transition-opacity duration-300 opacity-100 visible">
                            <h3 className="font-semibold text-sm">Available At:</h3>
                            {retailerData
                              .filter(
                                (r) =>
                                  !r.url.includes("stockx.com") &&
                                  !r.url.includes("goat.com") &&
                                  !r.url.includes("flightclub.com") &&
                                  !r.url.includes("stadiumgoods.com")
                              )
                              .map(({ retailer, url, price }, idx) => {

                              const sizesForRetailer = sizes[sneaker.id]?.filter(
                                (s) => s.retailer === retailer && s.isAvailable && s.size !== "N/A"
                              ) || [];

                              return (
                                <div key={`${retailer}-${url}-${idx}`} className="text-sm">

                                  <a
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block w-full bg-blue-500 text-white py-2 px-4 rounded-md text-center text-xs hover:bg-blue-600"
                                  >
                                    {retailer} {price ? `– ${price}` : ""}
                                    {url.includes("mock-retailers") && (
                                      <span className="ml-2 text-yellow-300 italic">(Mock)</span>
                                    )}
                                  </a>

                                  {sizesForRetailer.length > 0 && (
                                    <p className="mt-1 text-xs text-sneak-grey">
                                      Sizes: {sizesForRetailer.map((s) => s.size).join(", ")}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (user?.uid && sneaker.sku) {
                              trackSneaker(user.uid, {
                                ...sneaker,
                                sku: sneaker.sku,
                                name: sneaker.name || "Unknown",
                              });
                            }
                          }}
                          className="mt-4 w-full sm:w-auto px-6 py-3 text-lg font-semibold text-[var(--highlight-red)] bg-white border border-[var(--highlight-red)] rounded-xl shadow-md hover:bg-[var(--darker-blue)] hover:text-white transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--highlight-red)]"
                        >
                          ❤️ Track this sneaker
                        </button>

                      </div>
                      <div className="relative w-24 h-24 mr-4">
                      <Image
                        src={imgSrc}
                        alt={title}
                        fill
                        sizes="96px"
                        priority={shouldPrioritize}
                        className="object-contain rounded"
                        onError={(e) => {
                      const target = e.currentTarget as HTMLImageElement;
                      target.onerror = null; 
                      target.src = "/fallback.webp";
                            }}
                      />
                        </div>
                        <Bell className="text-primary-red mr-4" />
                        </div>
                        ) : (
                          <>
                            <div className="relative w-full aspect-[4/5]">
                            <Image
                                src={imgSrc}
                                alt={title}
                                fill
                                priority={shouldPrioritize}
                                sizes="(max-width: 768px) 100vw, 33vw"
                                className="object-contain transition-transform duration-300 group-hover:scale-105"
                                onError={(e) => {
                                  const target = e.currentTarget as HTMLImageElement;
                                  target.onerror = null;
                                  target.src = "/fallback.webp";
                                }}
                              />
                        <div className="absolute bottom-0 left-0 right-0 bg-[var(--main-blue)]/85 backdrop-blur-md px-4 py-4">
                          <h3 className="text-xl md:text-2xl font-[var(--font-heading)] text-white">
                            {title}
                          </h3>
                        </div>
                      </div>
                      <div className="px-4 py-4 text-lg space-y-1">
                        <p className="text-sneak-grey">Brand: {sneaker.brand || "Unknown"}</p>
                        <p className="text-sneak-grey">Live Price: {priceGBP}</p>


                      <p className="text-sneak-grey">
                            Release Date: {releaseDate}
                          </p>
                          <>
                            {showSizes && (
                              <ul className="text-sm mt-1 text-sneak-grey">
                                {availableSizes.length > 0 ? (
                                  availableSizes.map((s, i) => <li key={i}>✅ {s}</li>)
                                ) : (
                                  <li>No sizes available</li>
                                )}
                              </ul>
                            )}

                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                toggleSizes(sneaker.id);
                              }}
                              className="mt-4 w-full sm:w-auto px-6 py-3 text-lg font-semibold tracking-wide text-white bg-[var(--highlight-red)] rounded-xl shadow-md hover:bg-[var(--main-blue)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--highlight-red)] transition"
                            >
                              {showSizes ? "Hide Sizes" : "View Sizes"}
                            </button>
                          </>

                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleRetailers(sneaker.id, sneaker);
                            }}
                            className="mt-2 w-full sm:w-auto px-6 py-3 text-lg font-semibold tracking-wide text-white bg-[var(--main-blue)] rounded-xl shadow-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--highlight-red)] transition"
                          >
                            {showRetailers ? "Hide Retailers" : "Show Retailers"}
                          </button>

                          {showRetailers && retailerData.length > 0 && (
                            <div className="mt-2 space-y-2 transition-opacity duration-300 opacity-100 visible">
                              <h3 className="font-semibold text-sm">Available At:</h3>
                              {retailerData
                                .filter(
                                  (r) =>
                                    !r.url.includes("stockx.com") &&
                                    !r.url.includes("goat.com") &&
                                    !r.url.includes("flightclub.com") &&
                                    !r.url.includes("stadiumgoods.com")
                                )
                                .map(({ retailer, url, price }, idx) => {

                                const sizesForRetailer = sizes[sneaker.id]?.filter(
                                  (s) => s.retailer === retailer && s.isAvailable && s.size !== "N/A"
                                ) || [];

                                return (
                                  <div key={`${retailer}-${url}-${idx}`} className="text-sm">
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="block w-full bg-blue-500 text-white py-2 px-4 rounded-md text-center text-xs hover:bg-blue-600"
                                    >
                                      {retailer} {price ? `– ${price}` : ""}
                                      {url.includes("mock-retailers") && (
                                        <span className="ml-2 text-yellow-300 italic">(Mock)</span>
                                      )}
                                    </a>

                                    {sizesForRetailer.length > 0 && (
                                     <p className="mt-1 text-xs text-sneak-grey">
                                      Sizes: {sizesForRetailer.map((s) => s.size).join(", ")}
                                    </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (user?.uid && sneaker.sku) {
                                trackSneaker(user.uid, {
                                  ...sneaker,
                                  sku: sneaker.sku,
                                  name: sneaker.name || "Unknown",
                                });
                              }
                            }}
                            className="mt-4 w-full sm:w-auto px-6 py-3 text-lg font-semibold text-[var(--highlight-red)] bg-white border border-[var(--highlight-red)] rounded-xl shadow-md hover:bg-[var(--darker-blue)] hover:text-white transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--highlight-red)]"
                          >
                            ❤️ Track this sneaker
                          </button>

                        </div>
                      </>
                    )}
                  </div>
                  <RaffleSection sneakerId={sneaker.id || sneaker.sku || "unknown"} />
                </div>
              );
            })}
      </div>
    </>
  );
}
