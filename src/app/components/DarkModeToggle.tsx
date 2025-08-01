"use client";
import { Moon } from "lucide-react";

export default function DarkModeToggle() {
  return (
    <div className="max-w-7xl mx-auto px-6 py-6">
      <button className="flex items-center gap-2 text-sm text-black">
        <Moon size={18} /> Toggle Dark Mode
      </button>
    </div>
  );
}
