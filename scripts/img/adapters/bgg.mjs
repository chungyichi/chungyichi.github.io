// BoardGameGeek, through its XML API 2 (search + thing). BGG asks API users to register an application;
// set BGG_TOKEN to send "Authorization: Bearer <token>". Without it, or when BGG says 401/403, the host is stopped and recorded.
import { decode } from "../html.mjs";
import { searchQuery } from "../match.mjs";

const API = "https://boardgamegeek.com/xmlapi2";
const auth = () => (process.env.BGG_TOKEN ? { authorization: "Bearer " + process.env.BGG_TOKEN } : {});
const idOf = (url) => (String(url).match(/boardgamegeek\.com\/(?:boardgame|boardgameexpansion|thing)\/(\d+)/) || [])[1];

export function parseSearch(xml) {
  return [...String(xml).matchAll(/<item[^>]+id="(\d+)"[^>]*>([\s\S]*?)<\/item>/g)].map((m) => ({
    id: m[1],
    name: decode((m[2].match(/<name[^>]+value="([^"]*)"/) || [])[1] || ""),
    year: +((m[2].match(/<yearpublished[^>]+value="(\d+)"/) || [])[1] || 0),
  }));
}
export function parseThing(xml) {
  const image = decode((String(xml).match(/<image>\s*([^<]+?)\s*<\/image>/) || [])[1] || "");
  const name = decode((String(xml).match(/<name[^>]+type="primary"[^>]+value="([^"]*)"/) || [])[1] || "");
  return { image, name };
}

export const bgg = {
  name: "bgg",
  match: (url) => Boolean(idOf(url)),
  noPageFetch: true,
  async search(query, ctx) {
    const r = await ctx.get(`${API}/search?query=${encodeURIComponent(searchQuery(query))}&type=boardgame`, { headers: auth() });
    return r.ok ? parseSearch(r.body).slice(0, 4).map((x) => ({ url: `https://boardgamegeek.com/boardgame/${x.id}`, title: x.name })) : [];
  },
  async images(page, ctx) {
    const r = await ctx.get(`${API}/thing?id=${idOf(page.url)}`, { headers: auth() });
    if (!r.ok) return [];
    const t = parseThing(r.body);
    return t.image ? [{ url: t.image, w: 0, h: 0, kind: "api", title: t.name }] : [];
  },
  title: (page) => page.apiTitle || "",
  credit: () => "BoardGameGeek (publisher image)",
};
