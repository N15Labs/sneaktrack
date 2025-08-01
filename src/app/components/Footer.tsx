"use client";
import { Facebook, Twitter, Instagram } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-sneak-grey mt-10 text-sm">
      <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col md:flex-row justify-between items-center gap-6">
        <button className="bg-main-blue text-white px-4 py-2 rounded">Change Currency</button>
        <div className="flex gap-4 text-sneak-black">
          <Facebook />
          <Twitter />
          <Instagram />
        </div>
        <button className="bg-highlight-red text-white px-4 py-2 rounded">Download App</button>
      </div>
      <div className="text-center text-sneak-black mt-4">
        &copy; 2025 SneakTrack. All rights reserved.
      </div>
    </footer>
  );
}
