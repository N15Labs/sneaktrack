export function isValidImageUrl(url?: string | null): url is string {
  if (typeof url !== "string" || !url.startsWith("http")) return false;

  const lower = url.toLowerCase();

  const invalidPatterns = [
    "undefined",
    "null",
    "no_image",
    ".png.png",
    ".jpg.jpg",
    "europe-west1",
    "data:image",     
    "1x1",           
    "pixel.png",      
    "default.png",    
  ];

  return !invalidPatterns.some((pattern) => lower.includes(pattern));
}
