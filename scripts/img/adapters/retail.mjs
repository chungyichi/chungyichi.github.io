// Shops, used only where the shop's robots.txt allows its search and product pages for a generic agent and does not
// name Claude / Anthropic / AI agents with a Disallow (each read once by hand; verdicts in RETAILER_CHECKS below).
// One search request per item per shop; a 403/429/captcha stops the shop (http.mjs). Matching is stricter than for brand sites:
// shops list many versions of a series, so a title with a version word the product name does not have is refused.
import { abs, stripTags, jsonLd } from "../html.mjs";
import { matchScore, searchQuery, tokens } from "../match.mjs";
import { genericImages } from "./generic.mjs";

/** robots.txt verdicts, read 2026-11-29 (one request each). usable = search + product pages allowed and the shop answered. */
export const RETAILER_CHECKS = [
  { host: "www.walmart.com", verdict: "Disallow: /search for *; product pages (/ip/) allowed; no AI agent named", usable: false, why: "own search disallowed" },
  { host: "www.target.com", verdict: "Disallow: /s? (search) for *; /p/ allowed; no AI agent named", usable: false, why: "own search disallowed" },
  { host: "www.smythstoys.com", verdict: "search allowed for *; no Claude/Anthropic named", usable: false, why: "the search page answered 403 (stopped)" },
  { host: "www.argos.co.uk", verdict: "robots.txt itself answered 403 Access Denied (Akamai)", usable: false, why: "bot wall" },
  { host: "www.very.co.uk", verdict: "robots.txt answered 403 with a script page", usable: false, why: "bot wall" },
  { host: "www.thetoyshop.com (The Entertainer)", verdict: "robots.txt itself answered 403 Access Denied (Akamai)", usable: false, why: "bot wall" },
  { host: "www.yodobashi.com", verdict: "robots.txt timed out", usable: false, why: "unreachable = disallowed" },
  { host: "www.biccamera.com", verdict: "robots.txt timed out", usable: false, why: "unreachable = disallowed" },
  { host: "www.toysrus.co.jp", verdict: "robots.txt answered a Cloudflare challenge (403)", usable: false, why: "bot wall" },
  { host: "www.amiami.com", verdict: "robots.txt empty; the shop is a script app whose search is a private API", usable: false, why: "no public search page" },
  { host: "search.rakuten.co.jp / item.rakuten.co.jp", verdict: "/search/mall/ allowed for * (only affiliate and some tag paths disallowed); no AI agent named", usable: true },
  { host: "www.mytoys.de", verdict: "redirects to otto.de (myToys closed)", usable: false, why: "shop gone" },
  { host: "www.lekia.se", verdict: "Allow: / for *, Crawl-delay: 1; no AI agent named", usable: true },
  { host: "lekmer.se", verdict: "redirects to lekmer.com, which answered 403", usable: false, why: "bot wall" },
  { host: "www.br.se", verdict: "redirects to br.dk home page (BR Sweden closed)", usable: false, why: "shop gone" },
  { host: "www.jollyroom.se", verdict: "robots.txt answered status 608 with a script page", usable: false, why: "bot wall" },
  { host: "amazon.* (all)", verdict: "robots.txt names ClaudeBot, Claude-User, Claude-SearchBot, Claude-Web", usable: false, why: "out for search and bulk; only a hand-given /dp/ URL, or the official PA-API with the owner's key" },
];

const VERSION_WORDS = /^(dx|plus|deluxe|mini|max|pro|new|neo|live|mylive|sp|ex|ii|iii|iv|2nd|3rd|next|wifi|premium|special|limited|big|jumbo|xl|set|\d{1,3})$/;
/** a shop title that adds a version word the product name does not have is another version */
export function variantClash(name, brand, title) {
  const n = tokens(name), b = tokens(brand || "");
  for (const t of tokens(title)) if (/^[a-z0-9]+$/.test(t) && !n.has(t) && !b.has(t) && VERSION_WORDS.test(t)) return t;
  return null;
}
const USED = /中古|used|pre-?owned|refurb|ジャンク|訳あり/i;
/** a name that only names a series ("アンパンマンシリーズ", "Town Series") cannot pick one product from a shop */
export const seriesOnly = (name) => /(シリーズ|series)\s*$/i.test(String(name).trim());

export const rakuten = {
  name: "rakuten",
  match: (url) => /(^|\.)rakuten\.co\.jp$/.test(new URL(url).host),
  async search(query, ctx, { brand = "" } = {}) {
    if (seriesOnly(query)) return [];
    const r = await ctx.get(`https://search.rakuten.co.jp/search/mall/${encodeURIComponent(searchQuery(query, 60))}/`);
    if (!r.ok) return [];
    const list = jsonLd(String(r.body)).find((x) => x["@type"] === "ItemList");
    return (list?.itemListElement || [])
      .map((e) => e.item || {})
      .filter((p) => p.name && p.url && !USED.test(p.name) && !variantClash(query, brand, p.name))
      .map((p) => {
        const img = [].concat(p.image || [])[0] || "";
        const shop = (String(p.url).match(/item\.rakuten\.co\.jp\/([^/]+)\//) || [])[1] || "";
        // Rakuten's own thumbnail service gives a bigger copy of the same file
        return { url: String(p.url).split("?")[0], title: stripTags(p.name), image: img ? img.split("?")[0] + "?_ex=500x500" : "", credit: `楽天市場 ${shop}`.trim() };
      });
  },
  images: genericImages,
  credit: (page) => `楽天市場 ${(page.url.match(/item\.rakuten\.co\.jp\/([^/]+)\//) || [])[1] || ""}`.trim(),
};

export const lekia = {
  name: "lekia",
  match: (url) => new URL(url).host === "www.lekia.se",
  async search(query, ctx, { brand = "" } = {}) {
    if (seriesOnly(query)) return [];
    const r = await ctx.get(`https://www.lekia.se/sokresultat?q=${encodeURIComponent(searchQuery(query, 60))}`);
    if (!r.ok) return [];
    const seen = new Set(), out = [];
    for (const m of String(r.body).matchAll(/href="(\/leksaker\/[^"#?]+)"/g)) {
      const url = abs(m[1], "https://www.lekia.se/");
      if (seen.has(url)) continue;
      seen.add(url);
      const title = decodeURIComponent(m[1].split("/").pop()).replace(/[-_()]+/g, " ");
      if (!variantClash(query, brand, title)) out.push({ url, title });
    }
    return out;
  },
  images: genericImages,
  credit: () => "Lekia",
};

/** which shops to ask for an award's items */
export const RETAILERS_FOR = { japan: [rakuten], sweden: [lekia] };

export const retailScore = (name, title) => matchScore(name, title);
