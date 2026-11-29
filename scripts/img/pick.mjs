// From a page URL to one verified picture: fetch the page (through its adapter), list picture candidates,
// and keep one only when there is evidence it shows the product. A wrong picture is worse than none.
import { pageTitle } from "./html.mjs";
import { matchScore } from "./match.mjs";
import { adapterFor } from "./adapters/index.mjs";

const PAGE_LEVEL = new Set(["og", "twitter", "jsonld", "link", "api", "landing"]);

/**
 * @param {string} url  product page (or picture) URL
 * @param {{ get: Function }} ctx  http client
 * @param {{ name?: string, min?: number, allowManual?: boolean }} opts  name: the product it must show; min: needed confidence
 * @returns {Promise<null | { image, page, title, credit, licence, confidence, kind, adapter }>} (null with a reason in opts.why)
 */
export async function pickFromPage(url, ctx, opts = {}) {
  const { name = "", min = 0.75 } = opts;
  const why = (s) => { opts.why = s; return null; };
  const ad = adapterFor(url);
  if (ad.manualOnly && !opts.allowManual) return why(`${ad.name} pages are used only when given by hand`);
  const target = ad.normalize ? ad.normalize(url) : url;
  let page = { url: target, html: "" };
  if (!ad.direct && !ad.noPageFetch) {
    const r = await ctx.get(target);
    if (!r.ok) return why(r.why || `HTTP ${r.status}`);
    page = { url: r.url || target, html: String(r.body || "") };
  }
  let cands = [];
  try { cands = await ad.images(page, ctx); } catch (e) { return why("adapter failed: " + e.message); }
  const title = (ad.title ? ad.title(page) : "") || pageTitle(page.html);
  const titleScore = name ? Math.max(matchScore(name, title), ...cands.filter((c) => c.title).map((c) => matchScore(name, c.title))) : 1;
  let best = null;
  for (const c of cands) {
    if (ctx.viaBlocked?.(c.url)) continue;
    // a picture named only by the page: trust it as far as the page title names the product
    let score = PAGE_LEVEL.has(c.kind) || c.kind === "direct" ? (c.kind === "direct" && !name ? 1 : titleScore) : 0;
    // a picture with its own caption (list pages, galleries): its caption decides, the title helps a little
    if (c.caption && name) score = Math.max(score * 0.9, matchScore(name, c.caption));
    if (!best || score > best.score) best = { ...c, score };
    if (score >= 0.999) break;
  }
  if (!best) return why("no picture on the page");
  if (best.score < min) return why(`best picture ${best.score.toFixed(2)} < ${min} (title: ${title.slice(0, 60)})`);
  return {
    image: best.url, page: best.page || page.url, title: best.title || title, kind: best.kind, adapter: ad.name,
    credit: best.credit || (ad.credit ? ad.credit(page) : new URL(page.url).host),
    licence: best.licence || `product photo; rights: ${best.credit || (ad.credit ? ad.credit(page) : "the publisher")}`,
    confidence: +best.score.toFixed(2),
  };
}
