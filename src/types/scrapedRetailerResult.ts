export type ScrapedRetailerResult = {
  retailer: string;
  url: string;
  price: string;
  available: boolean;
  updatedAt: string;
  imageUrl: string | null;
  sizes?: { size: string; available: boolean }[];
  sourceType: "retailer";
};
