// Amazon product pages, only for a URL or ASIN you give by hand (never searched, never crawled): ONE polite request to
// /dp/<ASIN>, then og:image or the landing image. A robot check or 503 stops the host (http.mjs) and we do not retry it any other way.
import { attrOf, meta, pageTitle } from "../html.mjs";

export const asinOf = (url) => (String(url).match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i) || [])[1]?.toUpperCase() || null;
const isAmazon = (host) => /(^|\.)amazon\.(com|co\.uk|co\.jp|de|fr|it|es|ca|se|nl|com\.au)$/.test(host);

export const amazon = {
  name: "amazon",
  match: (url) => isAmazon(new URL(url).host) && Boolean(asinOf(url)),
  manualOnly: true,
  /** the canonical, short product URL: one page, no tracking parameters */
  normalize: (url) => `https://${new URL(url).host}/dp/${asinOf(url)}`,
  images(page) {
    const out = [];
    const og = meta(page.html, "og:image");
    if (og) out.push({ url: og, w: 0, h: 0, kind: "og" });
    const tag = (page.html.match(/<img[^>]+id=["'](?:landingImage|imgBlkFront|ebooksImgBlkFront)["'][^>]*>/i) || [])[0];
    if (tag) {
      const hires = attrOf(tag, "data-old-hires");
      let dyn = "";
      try { dyn = Object.keys(JSON.parse(attrOf(tag, "data-a-dynamic-image") || "{}")).pop() || ""; } catch {}
      for (const u of [hires, dyn, attrOf(tag, "src")]) if (u && !out.some((o) => o.url === u)) out.push({ url: u, w: 0, h: 0, kind: "landing" });
    }
    return out;
  },
  title: (page) => pageTitle(page.html).replace(/^Amazon\.[a-z.]+\s*[:：]\s*/i, ""),
  credit: (page) => "Amazon (" + new URL(page.url).host.replace(/^www\./, "") + ")",
};
