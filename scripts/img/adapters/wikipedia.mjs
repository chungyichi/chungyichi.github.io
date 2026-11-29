// Wikipedia articles and Wikimedia Commons files, through the public MediaWiki APIs (no key).
// Only free files from Commons are used, with their licence and author; a non-free / fair-use picture is skipped.
import { stripTags } from "../html.mjs";
import { searchQuery } from "../match.mjs";

const api = (lang) => `https://${lang}.wikipedia.org/w/api.php`;
const COMMONS = "https://commons.wikimedia.org/w/api.php";

export async function commonsInfo(file, ctx) {
  const r = await ctx.get(`${COMMONS}?action=query&prop=imageinfo&iiprop=url|size|extmetadata&titles=${encodeURIComponent("File:" + file.replace(/^File:/, ""))}&format=json&formatversion=2`, { kind: "json" });
  const ii = r.ok ? r.body?.query?.pages?.[0]?.imageinfo?.[0] : null;
  if (!ii) return null;
  const md = ii.extmetadata || {};
  const licence = stripTags(md.LicenseShortName?.value || "");
  if (!licence || /non-free|fair use/i.test(licence)) return null;
  return { url: ii.url, w: ii.width, h: ii.height, kind: "api", page: ii.descriptionurl, licence, credit: "Wikimedia Commons: " + stripTags(md.Artist?.value || "unknown author").slice(0, 120) };
}

export const wikipedia = {
  name: "wikipedia",
  match: (url) => /^https:\/\/([a-z-]+\.)?(wikipedia|wikimedia)\.org\/wiki\//.test(url),
  noPageFetch: true, // everything comes from the APIs
  /** search(query, ctx, { lang }) -> [{ url, title }] article URLs */
  async search(query, ctx, { lang = "en" } = {}) {
    const r = await ctx.get(`${api(lang)}?action=query&list=search&srsearch=${encodeURIComponent(searchQuery(query))}&srlimit=4&format=json&formatversion=2`, { kind: "json" });
    return (r.ok ? r.body?.query?.search || [] : []).map((h) => ({ url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, "_"))}`, title: h.title }));
  },
  async images(page, ctx) {
    const u = new URL(page.url);
    const title = decodeURIComponent(u.pathname.replace(/^\/wiki\//, "")).replace(/_/g, " ");
    if (u.host === "commons.wikimedia.org") {
      const info = await commonsInfo(title, ctx);
      return info ? [info] : [];
    }
    const lang = u.host.split(".")[0];
    const r = await ctx.get(`${api(lang)}?action=query&prop=pageimages&piprop=name&titles=${encodeURIComponent(title)}&format=json&formatversion=2`, { kind: "json" });
    const name = r.ok ? r.body?.query?.pages?.[0]?.pageimage : null;
    if (!name || /logo|icon|\.svg$/i.test(name)) return [];
    const info = await commonsInfo(name, ctx);
    return info ? [{ ...info, title }] : [];
  },
  title: (page) => decodeURIComponent(new URL(page.url).pathname.replace(/^\/wiki\//, "")).replace(/_/g, " ").replace(/^File:/, ""),
  credit: () => "Wikimedia Commons",
};
