"use client";
import { Heart, Bell, LayoutDashboard } from "lucide-react";

export default function Header() {
  return (
    <header className="w-full bg-[var(--sneak-white)] border-b border-[var(--outline-blue)]">
      <div className="w-full px-4 sm:px-6 md:px-10 py-6 flex items-center justify-between">
        
        {/* Left: Logo */}
        <div className="flex-1 flex justify-start">
          <div className="w-[160px] h-[48px] bg-[var(--main-blue)] text-[var(--sneak-white)] flex items-center justify-center font-[var(--font-heading)] text-2xl rounded-xl tracking-wide">
            SNEAKTRACK
          </div>
        </div>

        {/* Center: Search Bar */}
        <div className="w-[40%] max-w-md px-4">
          <input
            type="text"
            placeholder="Search sneakers, brands, or drops"
            className="w-full px-5 py-2 text-base border border-[var(--sneak-grey)] rounded-full focus:outline-none bg-white text-[var(--foreground)]"
          />
        </div>

        {/* Right: Links + Icons */}
        <div className="flex-1 flex justify-end items-center gap-4 md:gap-6">
          {/* Links */}
          <div className="flex items-center gap-4 md:gap-6 text-[var(--foreground)] text-lg font-medium">
            <a href="#" className="hover:text-[var(--primary-red)] transition">News</a>
            <a href="#" className="hover:text-[var(--primary-red)] transition">About</a>
            <a href="#" className="hover:text-[var(--primary-red)] transition">Help</a>
          </div>

          {/* Icons */}
          <div className="flex items-center gap-4 md:gap-6 ml-4">
            <a href="#" className="hover:opacity-80 transition">
              <Heart className="w-6 h-6 text-[var(--primary-red)]" />
            </a>
            <a href="#" className="hover:opacity-80 transition">
              <Bell className="w-6 h-6 text-[var(--accent-purple)]" />
            </a>
            <a href="#" className="hover:opacity-80 transition">
              <LayoutDashboard className="w-6 h-6 text-[var(--main-blue)]" />
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
