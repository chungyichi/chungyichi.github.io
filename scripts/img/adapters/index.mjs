// All site adapters, most specific first; "generic" catches every other page.
// Interface (every field but name/match/images is optional):
//   name                         short id, shown in logs and the manifest
//   match(url) -> boolean        is this URL one of this adapter's pages
//   search(query, ctx, opts)     -> [{ url, title, image? }] the site's OWN search / API / sitemaps (no web-search engine)
//   images(page, ctx)            -> [{ url, w, h, kind, caption?, licence?, credit?, page? }] picture candidates, best first
//                                   kind: og | twitter | jsonld | link | img | card | api | landing | direct
//   title(page) -> string        what the page says it is about (default: og:title / <title>)
//   credit(page) -> string       who owns the picture (brand, organiser, author)
//   noPageFetch                  images() works from the URL alone (APIs)
//   manualOnly                   only for a URL given by hand (never used by find/survey)
//   normalize(url) -> url        canonical page URL to fetch
// ctx = { get } from http.mjs createClient.
import { BRAND_SITES } from "../brands.mjs";
import { amazon } from "./amazon.mjs";
import { anyurl } from "./anyurl.mjs";
import { prnewswire, toyassociation, toyaward, tra, wix } from "./awards.mjs";
import { bgg } from "./bgg.mjs";
import { brandSiteAdapter, hasbro, lego, mattel, spinmaster } from "./brands.mjs";
import { generic } from "./generic.mjs";
import { japanMakers, prtimes } from "./japan.mjs";
import { wikipedia } from "./wikipedia.mjs";
import { lekia, rakuten } from "./retail.mjs";
import { amazonPaapi } from "./amazon-paapi.mjs";

const named = [lego, hasbro, mattel, spinmaster];
const namedHosts = new Set(["www.lego.com", "shop.hasbro.com", "shop.mattel.com", "www.spinmaster.com"]);
const brandSites = BRAND_SITES.filter((s) => !namedHosts.has(new URL(s.origin).host)).map(brandSiteAdapter);

export const ADAPTERS = [anyurl, wikipedia, bgg, amazon, amazonPaapi, rakuten, lekia, prtimes, japanMakers, prnewswire, toyassociation, tra, toyaward, wix, ...named, ...brandSites, generic];

export function adapterFor(url) {
  return ADAPTERS.find((a) => { try { return a.match(url); } catch { return false; } }) || generic;
}

/** adapters worth asking for a product of this brand (their own site search), plus the open ones */
export function searchersFor(brand = "", name = "") {
  const b = `${brand} ${name}`.toLowerCase();
  const out = [];
  for (const s of BRAND_SITES) if (s.match.some((m) => b.includes(m))) {
    const host = new URL(s.origin).host;
    out.push(named.find((a) => a.match("https://" + host + "/product/x")) || brandSites.find((a) => a.site === s));
  }
  return [...new Set(out.filter(Boolean))];
}

export { amazonPaapi, rakuten, lekia, amazon, anyurl, bgg, generic, japanMakers, prtimes, prnewswire, toyassociation, tra, toyaward, wix, wikipedia, lego, hasbro, mattel, spinmaster };
