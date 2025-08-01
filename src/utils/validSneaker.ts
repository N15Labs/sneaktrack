export function validSneaker({
    sku,
    name,
    brand,
  }: {
    sku?: string;
    name?: string;
    brand?: string;
  }): boolean {
    return !!sku && !!name && !!brand && sku.trim().length > 4 && name.trim().length > 3;
  }
  