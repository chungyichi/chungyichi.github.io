// Any product page: og:image, twitter:image, JSON-LD Product.image, <link rel="image_src">, then the largest picture of the page.
// The picker (pick.mjs) trusts the page-level pictures only when the page title names the product.
import { abs, attrOf, BAD_IMG, imageCards, jsonLdProduct, meta, pageTitle, wixOriginal } from "../html.mjs";

export function genericImages(page) {
  const { html, url } = page;
  const out = [];
  const add = (u, kind, extra = {}) => {
    const a = u ? wixOriginal(abs(u, url)) : "";
    if (a && !BAD_IMG.test(a) && !out.some((o) => o.url === a)) out.push({ url: a, w: extra.w || 0, h: extra.h || 0, kind, ...extra });
  };
  const ow = parseInt(meta(html, "og:image:width")) || 0, oh = parseInt(meta(html, "og:image:height")) || 0;
  add(meta(html, "og:image:secure_url") || meta(html, "og:image") || meta(html, "og:image:url"), "og", { w: ow, h: oh });
  add(meta(html, "twitter:image") || meta(html, "twitter:image:src"), "twitter");
  const p = jsonLdProduct(html, url);
  for (const i of p?.images || []) add(i, "jsonld", { title: p.name });
  const link = (html.match(/<link[^>]+rel=["']image_src["'][^>]*>/i) || [])[0];
  if (link) add(attrOf(link, "href"), "link");
  // the page's pictures, biggest first; the picker scores their captions against the name
  const cards = imageCards(html, url).sort((a, b) => b.w * b.h - a.w * a.h);
  for (const c of cards.slice(0, 30)) add(c.url, "img", { w: c.w, h: c.h, caption: c.text });
  return out;
}

export const generic = {
  name: "generic",
  match: () => true,
  images: genericImages,
  title: (page) => pageTitle(page.html) || jsonLdProduct(page.html, page.url)?.name || "",
  credit: (page) => meta(page.html, "og:site_name") || new URL(page.url).host.replace(/^www\./, ""),
};
