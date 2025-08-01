export interface RetailerMap {
    [retailer: string]: string;
  }
  
  export interface SneakerOverride {
    name: string;
    sku: string;
    retailers: RetailerMap;
  }
  
  export interface SneakerOverrides {
    [slug: string]: SneakerOverride;
  }
  