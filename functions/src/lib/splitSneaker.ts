export default function splitSneakers(sneakers: any[]) {
    const limit = sneakers.length;
  
    const hero = sneakers[0];
    const featured = sneakers.slice(1, Math.min(limit / 2, sneakers.length));
    const lessFeatured = sneakers.slice(Math.min(limit / 2 + 1, sneakers.length));
  
    return { hero, featured, lessFeatured };
  }
  