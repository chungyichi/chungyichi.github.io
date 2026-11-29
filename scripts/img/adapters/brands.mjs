// The big toy makers' own sites. Each is a small adapter: which URLs are theirs, how to find a product there
// (the shop's search, else the sitemaps), and which picture on the page is the product.
import { meta } from "../html.mjs";
import { genericImages } from "./generic.mjs";
import { shopifySearch, shopifyShop } from "./shopify.mjs";
import { sitemapSearch } from "./sitemap.mjs";

const onHost = (re) => (url) => re.test(new URL(url).host);

// LEGO: product pages are /<locale>/product/<name>-<set number>; og:image is the box / set shot.
export const lego = {
  name: "lego",
  match: (url) => onHost(/(^|\.)lego\.com$/)(url) && /\/product\//.test(url),
  search: (query, ctx) => sitemapSearch("https://www.lego.com", query, ctx, { filter: (u) => /\/en-us\/product\//i.test(u) }),
  images: genericImages,
  credit: () => "The LEGO Group",
};

// Hasbro: shop.hasbro.com and hasbro.com product pages (JSON-LD Product). The shop sits behind a bot wall today:
// the HTTP layer stops at the first refusal and the host waits out its cooldown.
export const hasbro = {
  name: "hasbro",
  match: onHost(/(^|\.)hasbro\.com$/),
  search: (query, ctx) => sitemapSearch("https://shop.hasbro.com", query, ctx, { filter: (u) => /\/product\//i.test(u) }),
  images: genericImages,
  credit: () => "Hasbro",
};

// Mattel: shop.mattel.com is a Shopify shop (Barbie, Hot Wheels, Fisher-Price, UNO ...).
export const mattel = {
  ...shopifyShop({ name: "mattel", origin: "https://shop.mattel.com", hosts: ["shop.mattel.com", "www.mattel.com", "mattel.com"], credit: "Mattel" }),
  async search(query, ctx) {
    const s = await shopifySearch("https://shop.mattel.com", query, ctx);
    return s.length ? s : sitemapSearch("https://shop.mattel.com", query, ctx, { filter: (u) => /\/products\//.test(u) });
  },
};

// Spin Master: product pages carry og:image of the product.
export const spinmaster = {
  name: "spinmaster",
  match: onHost(/(^|\.)spinmaster\.com$/),
  search: (query, ctx) => sitemapSearch("https://www.spinmaster.com", query, ctx, { filter: (u) => /\/product|\/en-us\//i.test(u) }),
  images: genericImages,
  credit: () => "Spin Master",
};

/** brand site list (scripts/img/brands.mjs) -> adapters for the others */
export function brandSiteAdapter(site) {
  if (site.shopify) return { ...shopifyShop({ name: site.credit, origin: site.origin, credit: site.credit }), site,
    async search(query, ctx) { const s = await shopifySearch(site.origin, query, ctx); return s.length ? s : sitemapSearch(site.origin, query, ctx, { filter: site.productRe ? (u) => site.productRe.test(u) : (u) => /\/products?\//i.test(u) }); } };
  return {
    name: site.credit,
    site,
    match: (url) => new URL(url).host === new URL(site.origin).host,
    search: (query, ctx) => sitemapSearch(site.origin, query, ctx, { filter: site.productRe ? (u) => site.productRe.test(u) : (u) => /\/products?\//i.test(u) }),
    images: genericImages,
    credit: (page) => site.credit || meta(page.html, "og:site_name"),
  };
}
