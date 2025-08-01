"use client";

export default function NavBar() {
  return (
    <nav className="w-full bg-[var(--main-blue)] border-b-[6px] border-[var(--highlight-red)] py-6">
      <div className="max-w-[1440px] mx-auto px-6 md:px-10">
      <ul className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 text-[var(--sneak-white)] text-3xl md:text-6xl font-heading tracking-wider text-center">
          <li><a href="#" className="block hover:text-[var(--highlight-red)] transition">Releases</a></li>
          <li><a href="#" className="block hover:text-[var(--highlight-red)] transition">Trending</a></li>
          <li><a href="#" className="block hover:text-[var(--highlight-red)] transition">Brands</a></li>
          <li><a href="#" className="block hover:text-[var(--highlight-red)] transition">Watchlist</a></li>
        </ul>
      </div>
    </nav>
  );
}
