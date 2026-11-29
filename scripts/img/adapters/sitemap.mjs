// Site search without a search engine: a brand's own sitemaps (listed in its robots.txt) name its product pages,
// and Shopify / WordPress / Wix sitemaps also carry each product's picture and its title.
// The list is read once per run (cached on disk like every page) and matched against the product name.
import { decode } from "../html.mjs";
import { matchScore } from "../match.mjs";

export async function sitemapPages(origin, ctx, { filter, max = 40 } = {}) {
  let roots = [];
  const r0 = await ctx.get(origin + "/robots.txt");
  if (r0.ok && typeof r0.body === "string" && !/<html/i.test(r0.body)) roots = [...r0.body.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]);
  if (!roots.length) roots = [origin + "/sitemap.xml"];
  const seen = new Set(), pages = [], queue = [...roots];
  while (queue.length && seen.size < max) {
    const sm = queue.shift();
    if (seen.has(sm)) continue;
    seen.add(sm);
    const r = await ctx.get(sm);
    if (!r.ok || typeof r.body !== "string" || !/<(urlset|sitemapindex)/i.test(r.body)) continue;
    if (/<sitemapindex/i.test(r.body)) {
      const subs = [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decode(m[1]));
      const pref = subs.filter((s) => /product|toy|item|catalog|shop|page|post/i.test(s));
      queue.push(...(pref.length ? pref : subs));
      continue;
    }
    for (const u of r.body.split(/<url>/i).slice(1)) {
      const loc = decode((u.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i) || [])[1] || "");
      if (!loc || (filter && !filter(loc))) continue;
      const imgs = [...u.matchAll(/<image:image>([\s\S]*?)<\/image:image>/gi)].map((m) => ({
        loc: decode((m[1].match(/<image:loc>\s*([^<]+?)\s*<\/image:loc>/i) || [])[1] || ""),
        title: decode((m[1].match(/<image:title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/image:title>/i) || [])[1] || ""),
      }));
      pages.push({ loc, imgs });
    }
  }
  return pages;
}

const memo = new Map();
/** [{ url, title, image }] from a site's sitemaps, best first; title = URL words + picture titles */
export async function sitemapSearch(origin, query, ctx, opts = {}) {
  const key = origin + " " + String(opts.filter || "");
  if (!memo.has(key)) {
    memo.set(key, sitemapPages(origin, ctx, opts).then((pages) => pages.map((p) => {
      let path = new URL(p.loc).pathname;
      try { path = decodeURIComponent(path); } catch {}
      const words = path.split("/").filter(Boolean).slice(-2).join(" ").replace(/[-_]+/g, " ");
      return { url: p.loc, title: words + " | " + p.imgs.map((i) => i.title).join(" "), image: p.imgs[0]?.loc || "" };
    })));
  }
  const list = await memo.get(key);
  return list.map((c) => ({ ...c, s: matchScore(query, c.title) })).filter((c) => c.s >= (opts.min ?? 0.55)).sort((a, b) => b.s - a.s).slice(0, opts.limit || 3);
}
