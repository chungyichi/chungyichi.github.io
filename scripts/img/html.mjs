// Small HTML helpers for the picture fetcher: no parser dependency, just what product pages need.
export const decode = (s) =>
  String(s || "")
    .replace(/&amp;/g, "&").replace(/&#0?38;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#8211;|&ndash;/g, "–").replace(/&#8217;|&rsquo;/g, "’").replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));

export const stripTags = (s) =>
  decode(String(s || "").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export const abs = (u, base) => { try { return new URL(decode(u).trim(), base).href; } catch { return ""; } };

/** content of <meta property|name="prop">, in either attribute order */
export function meta(html, prop) {
  const p = prop.replace(/[.:]/g, "\\$&");
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${p}["'][^>]*content=["']([^"']+)["']`, "i")) ||
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["']${p}["']`, "i"));
  return m ? decode(m[1]).trim() : "";
}

export function pageTitle(html) {
  return stripTags(meta(html, "og:title") || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
}

/** Pictures that are almost never the product: logos, icons, banners, tracking pixels, vector art. */
export const BAD_IMG = /logo|icon|favicon|sprite|placeholder|blank|spacer|banner|header|footer|avatar|badge|social|share[-_]|default[-_]og|og[-_]default|\/ogp\.(png|jpe?g)|\/common\/[^?]*ogp|pixel|\.svg(\?|$)|\.gif(\?|$)/i;

export function largestFromSrcset(srcset, base) {
  let best = "", bw = 0;
  for (const part of String(srcset || "").split(/,\s+(?=\S)/)) {
    const [u, d] = part.trim().split(/\s+/);
    const w = parseInt(d) || 1;
    if (u && w >= bw) { best = u; bw = w; }
  }
  return best ? abs(best, base) : "";
}

/** Wix serves resized copies at .../v1/fill/...; the plain media URL is the uploaded file. */
export const wixOriginal = (u) => String(u).replace(/^(https:\/\/static\.wixstatic\.com\/media\/[^/]+)\/v1\/.*$/, "$1");

/** JSON-LD blocks, flattened (@graph and arrays included). */
export function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let v;
    try { v = JSON.parse(m[1].trim()); } catch { continue; }
    const walk = (x) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") { out.push(x); if (x["@graph"]) walk(x["@graph"]); }
    };
    walk(v);
  }
  return out;
}
const typeIs = (x, t) => [].concat(x?.["@type"] || []).some((y) => String(y).toLowerCase() === t);
/** Product.image (string, list, or ImageObject) and the product's name */
export function jsonLdProduct(html, base) {
  const p = jsonLd(html).find((x) => typeIs(x, "product"));
  if (!p) return null;
  const imgs = [].concat(p.image || []).map((i) => (typeof i === "string" ? i : i?.url || i?.contentUrl || "")).filter(Boolean).map((u) => abs(u, base));
  return { name: stripTags(p.name || ""), images: imgs, brand: stripTags(p.brand?.name || p.brand || "") };
}

export const attrOf = (tag, n) => decode((tag.match(new RegExp(`\\s${n}=["']([^"']*)["']`, "i")) || [])[1] || "");

/**
 * Image cards of a page: every <img> with its alt, file-name words and the text that follows it up to the next picture.
 * Used to find the product's own picture on list pages and as a last resort on product pages.
 */
export function imageCards(html, base) {
  const cards = [];
  const all = [...String(html).matchAll(/<img\b[^>]*>/gi)];
  all.forEach((m, i) => {
    const tag = m[0];
    let src = largestFromSrcset(attrOf(tag, "data-srcset") || attrOf(tag, "srcset") || attrOf(tag, "srcSet"), base) ||
      abs(attrOf(tag, "data-full-url") || attrOf(tag, "data-old-hires") || attrOf(tag, "data-src") || attrOf(tag, "data-lazy-src") || attrOf(tag, "src"), base);
    if (!src || src.startsWith("data:") || BAD_IMG.test(src)) return;
    src = wixOriginal(src);
    const w = parseInt(attrOf(tag, "width")) || 0, h = parseInt(attrOf(tag, "height")) || 0;
    if ((w && w < 100) || (h && h < 100)) return;
    const next = all[i + 1] ? all[i + 1].index : html.length;
    const after = stripTags(html.slice(m.index + tag.length, Math.min(next, m.index + tag.length + 700))).slice(0, 220);
    let file = src.split("/").pop().split("?")[0];
    try { file = decodeURIComponent(file); } catch {}
    file = file.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\b(csm|mv2|\d+x\d+|[0-9a-f]{10,})\b/gi, " ");
    const alt = attrOf(tag, "alt");
    cards.push({ url: src, w, h, alt, after, text: [alt, attrOf(tag, "title"), file, after].join(" | "), index: m.index });
  });
  return cards;
}
