export const fetchPrice = async (sku: string, region = "UK") => {
    try {
      const response = await fetch(`/api/getRetailerPrices?sku=${sku}&region=${region}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (err) {
      console.error(` Error fetching price for ${sku}:`, err);
      return null; 
    }
  };
  