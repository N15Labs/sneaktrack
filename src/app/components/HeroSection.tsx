"use client";

import Image from "next/image";
import { useUser } from "@/lib/authContext";
import { trackSneaker, Sneaker } from "@/lib/trackSneaker"; 
import { RaffleSection } from "./RaffleSection";

const isValidImageUrl = (url?: string | null): url is string =>
  typeof url === "string" &&
  url.startsWith("http") &&
  !url.includes("undefined") &&
  !url.includes("null") &&
  !url.includes("no_image") &&
  !url.endsWith(".png.png") &&
  !url.endsWith(".jpg.jpg");

const extractValidImage = (sneaker?: Sneaker): string | null => {
  const options = [sneaker?.image, sneaker?.media?.imageUrl];
  return options.find(isValidImageUrl) || null;
};

export default function HeroSection({ sneaker }: { sneaker?: Sneaker }) {
  const imageUrl = extractValidImage(sneaker);
  const { user } = useUser();
  const releaseDate = sneaker?.releaseDate || sneaker?.created_at?.split("T")[0] || "N/A";

  return (
    <section className="my-10 px-4 md:px-10 xl:px-24">
      <div className="max-w-[1600px] mx-auto grid grid-cols-1 md:grid-cols-3 gap-0 rounded-2xl overflow-hidden border-[3px] border-[var(--main-blue)]">
        <div className="flex flex-col md:col-span-2 h-full">
          <div className="bg-[var(--highlight-red)] text-white p-6 md:p-10 flex-1 flex flex-col justify-center">
            <h2 className="text-2xl md:text-4xl font-[var(--font-heading)] tracking-wide mb-2">
              This Week&apos;s Drop
            </h2>
            <p className="text-base md:text-2xl tracking-wide">
              Cop the hottest releases before they vanish from shelves.
            </p>
          </div>
          <div className="bg-[var(--darker-blue)] text-white p-6 md:p-10 flex-1 flex flex-col justify-center">
            <h2 className="text-3xl md:text-6xl font-[var(--font-heading)] mb-4 leading-tight tracking-wide">
              Discover Your Next Cop
            </h2>
            <p className="text-lg md:text-2xl mb-6 tracking-wide">
              Stay ahead of the hype with real-time sneaker data.
            </p>

            {sneaker ? (
              <>
                {user?.uid ? (
                  <>
                    <button
                      onClick={() => trackSneaker(user.uid, sneaker)}
                      className="w-fit bg-[var(--main-blue)] text-white border border-white px-6 py-3 rounded-full hover:bg-[var(--primary-red)] transition font-semibold tracking-wide mb-2"
                    >
                      ❤️ Track this sneaker
                    </button>
                    <RaffleSection sneakerId={(sneaker.id || sneaker.sku) ?? "hero-section"} />
                  </>
                ) : (
                  <button className="w-fit bg-[var(--main-blue)] text-white border border-white px-6 py-3 rounded-full hover:bg-[var(--primary-red)] transition font-semibold tracking-wide mb-2">
                    Log in to Track
                  </button>
                )}
                <span
                  className="text-sm text-sneak-grey"
                  title={`Retail release: ${releaseDate}`}
                >
                  Release: {releaseDate === "N/A" ? "Release: N/A" : `Release: ${releaseDate}`}
                </span>
              </>
            ) : (
              <button className="w-fit bg-[var(--main-blue)] text-white border border-white px-6 py-3 rounded-full hover:bg-[var(--primary-red)] transition font-semibold tracking-wide">
                View All Sneakers
              </button>
            )}
          </div>
        </div>
        <div className="bg-white flex items-center justify-center h-full p-6">
            {imageUrl ? (
              <Image
                src={`/api/imageProxy?url=${encodeURIComponent(imageUrl)}`}
                alt={sneaker?.title || sneaker?.name || "Featured Sneaker"}
                width={500}
                height={500}
                priority
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-contain w-full h-full"
                onError={(e) => {
                  const target = e.currentTarget as HTMLImageElement;
                  target.onerror = null; 
                  target.src = "/fallback.webp";
                }}
              />
            ) : (
              <Image
                src="/fallback.webp"
                alt="Fallback Sneaker Image"
                width={500}
                height={500}
                className="object-contain w-full h-full"
              />
            )}
          </div>
      </div>
    </section>
  );
}
