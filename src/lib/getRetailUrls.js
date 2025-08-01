import sneakerOverridesRaw from "../../src/data/sneakerUrlOverrides.json";
const sneakerOverrides = sneakerOverridesRaw;
export function getRetailerUrls(sneaker) {
    const key = (sneaker.name || "").toLowerCase().replace(/\s+/g, "-");
    const sku = sneaker.sku;
    const override = sneakerOverrides[key];
    const seenRetailers = new Set();
    const dedupe = (retailers) => {
        return retailers.filter(({ retailer }) => {
            if (seenRetailers.has(retailer))
                return false;
            seenRetailers.add(retailer);
            return true;
        });
    };
    if (override?.retailers) {
        const fromOverrides = Object.entries(override.retailers).map(([retailer, url]) => ({
            retailer,
            url,
            type: "scrape",
        }));
        const fallbackRetailers = [
            {
                retailer: "StockX",
                url: sneaker.links?.stockX || `https://stockx.com/search?s=${sku || key}`,
                type: "api",
            },
            {
                retailer: "Flight Club",
                url: sneaker.links?.flightClub || `https://www.flightclub.com/catalogsearch/result/?q=${sku || key}`,
                type: "api",
            },
            {
                retailer: "Stadium Goods",
                url: sneaker.links?.stadiumGoods || `https://www.stadiumgoods.com/search?q=${sku || key}`,
                type: "api",
            },
        ];
        return dedupe([...fromOverrides, ...fallbackRetailers]);
    }
    const allRetailers = [
        {
            retailer: "Nike",
            url: `https://www.nike.com/gb/t/${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "Adidas",
            url: `https://www.adidas.co.uk/search?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "Puma",
            url: `https://uk.puma.com/uk/en/search?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "New Balance",
            url: `https://www.newbalance.co.uk/search?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "Supreme",
            url: `https://www.supremenewyork.com/shop/search?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "JD Sports",
            url: `https://www.jdsports.co.uk/search/${sku || key}/`,
            type: "scrape",
        },
        {
            retailer: "Foot Locker",
            url: `https://www.footlocker.com/search?query=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "Footasylum",
            url: `https://www.footasylum.com/page/search/?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "Size?",
            url: `https://www.size.co.uk/search/?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "END",
            url: `https://www.endclothing.com/gb/catalogsearch/result/?q=${sku || key}`,
            type: "scrape",
        },
        {
            retailer: "GOAT",
            url: `https://www.goat.com/search?query=${sku || key}`,
            type: "api",
        },
        {
            retailer: "StockX",
            url: sneaker.links?.stockX || `https://stockx.com/search?s=${sku || key}`,
            type: "api",
        },
        {
            retailer: "Flight Club",
            url: sneaker.links?.flightClub || `https://www.flightclub.com/catalogsearch/result/?q=${sku || key}`,
            type: "api",
        },
        {
            retailer: "Stadium Goods",
            url: sneaker.links?.stadiumGoods || `https://www.stadiumgoods.com/search?q=${sku || key}`,
            type: "api",
        },
    ];
    const selectedRetailers = [
        "Nike", "JD Sports", "Foot Locker", "GOAT", "StockX"
    ];
    return dedupe(allRetailers.filter((r) => selectedRetailers.includes(r.retailer)));
}
