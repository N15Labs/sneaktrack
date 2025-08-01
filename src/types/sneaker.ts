export type Sneaker = {
  id: string;
  sku?: string;
  name?: string;
  title?: string;
  brand?: string;
  retailPrice?: number;
  min_price?: number;
  created_at?: string;
  releaseDate?: string;
  colorway?: string; 
  media?: {
    imageUrl?: string;
  };
  image?: string;
  link?: string;
  url?: string;
  featured?: boolean;
  userSelectedSize?: string;

  scrapedPrices?: {
    retailer: string;
    url: string;
    price?: string;
    imageUrl?: string;
  }[];

  sizeAvailability?: {
    size: string;
    isAvailable?: boolean;
    cached?: boolean;
    retailer?: string;
    url?: string;
    sneakerId?: string;
    price?: string;
  }[];
};
