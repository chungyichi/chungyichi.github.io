// Shopify shops (many toy brands run their own: Mattel, MGA, Hape, Melissa & Doug ...): the shop's own public search
// (/search/suggest.json) finds the product, and the product page's og:image / JSON-LD is its main photo.
import { abs } from "../html.mjs";
import { searchQuery } from "../match.mjs";
import { genericImages } from "./generic.mjs";

export async function shopifySearch(origin, query, ctx) {
  const r = await ctx.get(`${origin}/search/suggest.json?q=${encodeURIComponent(searchQuery(query))}&resources[type]=product&resources[limit]=6`, { kind: "json" });
  const ps = r.ok ? r.body?.resources?.results?.products || [] : [];
  return ps.map((p) => ({ url: abs(p.url, origin).split("?")[0], title: p.title, image: p.image || p.featured_image?.url || "" }));
}

/** an adapter for one Shopify shop */
export function shopifyShop({ name, origin, hosts, credit }) {
  const hs = hosts || [new URL(origin).host];
  return {
    name,
    match: (url) => hs.includes(new URL(url).host),
    search: (query, ctx) => shopifySearch(origin, query, ctx),
    images: genericImages,
    credit: () => credit,
  };
}
