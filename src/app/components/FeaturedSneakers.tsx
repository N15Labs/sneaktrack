"use client";

import SneakerList from "./SneakerList";
import type { Sneaker } from "@/types/sneaker";


export default function FeaturedSneakers({ sneakers }: { sneakers: Sneaker[] }) {
  const featured = sneakers.filter((s: Sneaker) => s.featured).slice(0, 8);

  return (
    <section className="w-full bg-[var(--background)] px-4 md:px-10 xl:px-24 py-12">
      <div className="max-w-[1800px] mx-auto">
        <h3 className="text-4xl md:text-8xl font-heading text-white text-outline tracking-wide mb-8">
          🔥 Featured Sneakers
        </h3>
        <SneakerList sneakers={featured} featured />
      </div>
    </section>
  );
}
