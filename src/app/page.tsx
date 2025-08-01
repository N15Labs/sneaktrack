"use client";

import { useEffect, useState } from "react";
import Header from "./components/Header";
import NavBar from "./components/Navbar";
import HeroSection from "./components/HeroSection";
import SneakerList from "./components/SneakerList";
import DarkModeToggle from "./components/DarkModeToggle";
import Footer from "./components/Footer";
import type { Sneaker } from "@/types/sneaker";


export default function HomePage() {
  const [heroSneaker, setHeroSneaker] = useState<Sneaker | null>(null);
  const [featuredSneakers, setFeaturedSneakers] = useState<Sneaker[]>([]);
  const [lessFeaturedSneakers, setLessFeaturedSneakers] = useState<Sneaker[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchSneakerData() {
      try {
        const response = await fetch("/api/sneakerDatabase");
        const { heroSneaker, featuredSneakers, lessFeaturedSneakers } = await response.json();

        setHeroSneaker(heroSneaker);
        setFeaturedSneakers(featuredSneakers.slice(0, 8)); 
        setLessFeaturedSneakers(lessFeaturedSneakers);
      } catch (error) {
        console.error("Error fetching sneakers:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchSneakerData();
  }, []);

  if (loading) {
    return <p className="text-center mt-10 text-accent-purple">Loading homepage...</p>;
  }

  return (
    <div className="bg-background text-foreground font-body">
      <Header />
      <NavBar />
      <HeroSection sneaker={heroSneaker ?? undefined} />
      <section className="px-4 sm:px-6 md:px-10 xl:px-24 py-6 sm:py-10 md:py-14">
        <h2 className="text-xl sm:text-2xl md:text-3xl font-bold mb-4 sm:mb-6 text-[var(--main-blue)]">
          Hyped Releases
        </h2>
        <SneakerList sneakers={featuredSneakers} featured />
      </section>
      <section className="px-4 sm:px-6 md:px-10 xl:px-24 py-6 sm:py-10 md:py-14">
        <h2 className="text-lg sm:text-xl md:text-2xl font-semibold mb-3 sm:mb-5 text-[var(--darker-blue)]">
          Other Sneakers to Explore
        </h2>
        <SneakerList sneakers={lessFeaturedSneakers} lessFeatured />
      </section>
      <DarkModeToggle />
      <Footer />
    </div>
  );
}
