export function cleanString(input: string = ""): string {
    return input.trim().replace(/[\r\n]+/g, "");
  }
  