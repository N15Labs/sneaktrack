export function validateUrl(url: unknown): url is string {
    return typeof url === "string" && url.startsWith("http");
  }