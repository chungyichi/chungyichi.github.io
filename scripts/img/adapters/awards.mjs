// Award organisers' and press-wire pages from the toy survey's sources: Toy Association, PR Newswire, Toy Retailers Association
// (DreamToys), Spielwarenmesse ToyAward, Wix sites (Oppenheim Toy Portfolio, Lek- och Babybranschen).
// List pages are read as "cards" (picture + caption), product pages through og:image.
import { BAD_IMG, imageCards, meta, stripTags, wixOriginal } from "../html.mjs";
import { matchScore, searchQuery } from "../match.mjs";
import { genericImages } from "./generic.mjs";

const host = (url) => new URL(url).host.replace(/^www\./, "");
const cards = (page) => imageCards(page.html, page.url).map((c) => ({ url: c.url, w: c.w, h: c.h, kind: "card", caption: c.text }));

// PR Newswire: a release's own photos live on mmx.prnewswire.com; logos and the "more news" strip are not the product.
export const prnewswire = {
  name: "prnewswire",
  match: (url) => host(url) === "prnewswire.com",
  images(page) {
    const out = [];
    const re = /<img[^>]+(?:data-getimg|src)="(https:\/\/mmx\.prnewswire\.com\/media\/[^"]+)"[^>]*>/g;
    for (const m of page.html.matchAll(re)) {
      const alt = stripTags((m[0].match(/alt="([^"]*)"/) || [])[1] || "");
      if (/logo/i.test(m[1] + " " + alt) || /noRoundedCorner/.test(m[0])) continue;
      const u = m[1].replace(/&amp;/g, "&").replace(/[?&]p=[a-z]+/, "");
      if (!out.some((o) => o.url === u)) out.push({ url: u, w: 0, h: 0, kind: "card", caption: alt });
    }
    return out;
  },
  credit: () => "PR Newswire (issuer's release photo)",
};

// Toy Association press pages: the article's pictures (not the site chrome).
export const toyassociation = {
  name: "toyassociation",
  match: (url) => /(^|\.)toyassociation\.org$|(^|\.)toyfairny\.com$|(^|\.)toyfoundation\.org$/.test(new URL(url).host),
  images: (page) => cards(page).filter((c) => /\/images\/websites\/(news|ttf)\//.test(c.url) && !/logo|toty\d*[-_]?\d*\.(jpg|png|webp)/i.test(c.url)),
  credit: () => "The Toy Association",
};

// Toy Retailers Association: DreamToys product posts (/dttoys/<slug>/) have the product as og:image; the WordPress
// media library is searchable through its public REST API, which also covers the older years.
export const tra = {
  name: "toyretailersassociation",
  match: (url) => host(url) === "toyretailersassociation.co.uk",
  async search(query, ctx, { year } = {}) {
    const q = searchQuery(query).split(" ").slice(0, 5).join(" ");
    const out = [];
    const posts = await ctx.get(`https://www.toyretailersassociation.co.uk/wp-json/wp/v2/dttoys?search=${encodeURIComponent(q)}&per_page=5&_fields=link,title,date`, { kind: "json" });
    if (posts.ok && Array.isArray(posts.body)) for (const p of posts.body) out.push({ url: p.link, title: stripTags(p.title?.rendered || ""), year: +String(p.date).slice(0, 4) });
    const media = await ctx.get(`https://www.toyretailersassociation.co.uk/wp-json/wp/v2/media?search=${encodeURIComponent(q)}&per_page=10&_fields=link,title,alt_text,source_url,date,mime_type`, { kind: "json" });
    if (media.ok && Array.isArray(media.body))
      for (const m of media.body) if (/^image\//.test(m.mime_type || "")) out.push({ url: m.link, title: `${stripTags(m.title?.rendered || "")} ${m.alt_text || ""}`, image: m.source_url, year: +String(m.date).slice(0, 4) });
    return out.filter((c) => !year || !c.year || Math.abs(c.year - year) <= 1);
  },
  images: (page) => [...genericImages(page).filter((i) => i.kind !== "img"), ...cards(page)],
  credit: () => "Toy Retailers Association (DreamToys)",
};

// ToyAward (Spielwarenmesse): finalists pages, one picture per product with the product name as alt text.
export const toyaward = {
  name: "toyaward",
  match: (url) => /(^|\.)toyaward\.de$|(^|\.)spielwarenmesse\.de$/.test(new URL(url).host),
  images: (page) => [...cards(page), ...genericImages(page).filter((i) => i.kind !== "img")],
  credit: () => "Spielwarenmesse eG (ToyAward)",
};

// Wix sites: pictures are on static.wixstatic.com; the plain media URL is the uploaded original.
export const wix = {
  name: "wix",
  match: (url) => /(^|\.)toyportfolio\.com$|(^|\.)lekobaby\.se$/.test(new URL(url).host),
  images: (page) => genericImages(page).map((i) => ({ ...i, url: wixOriginal(i.url) })).filter((i) => !BAD_IMG.test(i.url)),
  credit: (page) => (host(page.url) === "lekobaby.se" ? "Lek- och Babybranschen (Årets Leksak)" : "Oppenheim Toy Portfolio") || meta(page.html, "og:site_name"),
};

/** best card on a list page for a product name: { url, caption, score } */
export function bestCard(page, name) {
  return cards(page).map((c) => ({ ...c, score: matchScore(name, c.caption) })).sort((a, b) => b.score - a.score)[0] || null;
}
