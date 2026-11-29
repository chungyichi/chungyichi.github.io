// Find a product's picture by name, without any web-search engine: each adapter asks its own site
// (shop search, sitemaps, Wikipedia/Commons API, BGG API), the best-named pages are opened, and pick.mjs checks the picture.
import { matchScore } from "./match.mjs";
import { pickFromPage } from "./pick.mjs";
import { bgg, searchersFor, tra, wikipedia } from "./adapters/index.mjs";

const LANGS = { japan: ["ja", "en"], germany: ["de", "en"], sweden: ["sv", "en"] };

/**
 * @param {string} name
 * @param {{ get: Function }} ctx
 * @param {{ brand?: string, sources?: string[], lang?: string[], year?: number, min?: { brand?: number, wiki?: number, award?: number }, used?: Set<string>, tried?: string[] }} opts
 *   sources: which kinds to ask, in order: "award-tra" | "brand" | "wiki" | "retail" (opts.retailers) | "bgg"
 */
export async function findPicture(name, ctx, opts = {}) {
  const sources = opts.sources || ["brand", "wiki"];
  const min = { brand: 0.8, wiki: 0.85, award: 0.75, bgg: 0.85, retail: 0.85, ...(opts.min || {}) };
  const tried = opts.tried || [];
  const ok = (p) => p && !(opts.used && opts.used.has(p.image));
  for (const src of sources) {
    tried.push(src);
    if (src === "award-tra") {
      const cands = (await tra.search(name, ctx, { year: opts.year })).map((c) => ({ ...c, s: matchScore(name, c.title) })).sort((a, b) => b.s - a.s);
      for (const c of cands.slice(0, 2)) {
        if (c.s < min.award) break;
        // a media-library hit is the picture itself; its title was the evidence
        if (c.image) { if (!opts.used?.has(c.image)) return { image: c.image, page: c.url, title: c.title, credit: "Toy Retailers Association (DreamToys)", licence: "press/official award material (rights: the brand / award organiser)", confidence: +c.s.toFixed(2), kind: "api", adapter: "toyretailersassociation" }; continue; }
        const p = await pickFromPage(c.url, ctx, { name, min: min.award });
        if (ok(p)) return p;
      }
    }
    if (src === "brand") {
      for (const ad of searchersFor(opts.brand, name)) {
        let cands = [];
        try { cands = await ad.search(name, ctx); } catch {}
        const ranked = cands.map((c) => ({ ...c, s: matchScore(name, c.title) })).filter((c) => c.s >= 0.55).sort((a, b) => b.s - a.s).slice(0, 3);
        for (const c of ranked) {
          const p = await pickFromPage(c.url, ctx, { name, min: min.brand });
          if (ok(p)) return p;
        }
      }
    }
    if (src === "wiki") {
      for (const lang of opts.lang || ["en"]) {
        for (const h of await wikipedia.search(name, ctx, { lang })) {
          // the article has to be about this product, not just its brand
          const s = Math.min(matchScore(name, h.title), matchScore(h.title, name) + 0.05);
          if (s < min.wiki) continue;
          const p = await pickFromPage(h.url, ctx, { name, min: min.wiki });
          if (ok(p)) return { ...p, confidence: Math.min(p.confidence, +s.toFixed(2)) };
        }
      }
    }
    if (src === "retail") {
      // shops: one search per shop, the stricter bar, a version word in the title means another version
      for (const shop of opts.retailers || []) {
        let cands = [];
        try { cands = await shop.search(name, ctx, { brand: opts.brand }); } catch {}
        const ranked = cands.map((c) => ({ ...c, s: matchScore(name, c.title) })).filter((c) => c.s >= min.retail).sort((a, b) => b.s - a.s).slice(0, 2);
        for (const c of ranked) {
          if (c.image) {
            if (!opts.used?.has(c.image)) return { image: c.image, page: c.url, title: c.title, credit: c.credit || shop.name, licence: `shop product photo; rights: the maker / ${c.credit || shop.name}`, confidence: +c.s.toFixed(2), kind: "list", adapter: shop.name };
            continue;
          }
          const p = await pickFromPage(c.url, ctx, { name, min: min.retail });
          if (ok(p)) return p;
        }
      }
    }
    if (src === "bgg") {
      for (const h of await bgg.search(name, ctx)) {
        if (matchScore(name, h.title) < min.bgg) continue;
        const p = await pickFromPage(h.url, ctx, { name: "", min: 0 });
        if (ok(p)) return { ...p, title: h.title, confidence: +matchScore(name, h.title).toFixed(2) };
      }
    }
  }
  return null;
}

export const langsFor = (award) => LANGS[award] || ["en"];
