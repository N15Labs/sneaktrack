"use client";

import SneakerList from "./SneakerList";
import { useEffect, useState } from "react";
import type { Sneaker } from "@/types/sneaker";


export default function LessFeaturedSneakers() {
  const [sneakers, setSneakers] = useState<Sneaker[]>([]);

  useEffect(() => {
    fetch("/api/v1Sneakers")
      .then((res) => res.json())
      .then((data) => {
        const lessFeatured = (data?.results || []).filter((s: Sneaker) => !s.featured).slice(0, 4);
        setSneakers(lessFeatured);
      });
  }, []);

  return (
    <section className="w-full bg-[var(--background)] px-4 md:px-10 xl:px-24 py-12">
      <div className="max-w-[1800px] mx-auto">
        <h3 className="text-4xl md:text-8xl font-heading text-white text-outline tracking-wide mb-8">
          👟 More Drops
        </h3>
        <SneakerList sneakers={sneakers} lessFeatured />
      </div>
    </section>
  );
}
