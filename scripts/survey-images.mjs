// Product pictures for the toy survey (玩具調查), built on the picture toolkit in scripts/img/. Resumable: run it again and it
// continues; every page and picture already fetched comes from the disk cache. Normally called as `node scripts/img.mjs survey ...`.
//   run [--limit N] [--sample N] [--only <award,...>] [--ids a,b] [--stage official,find,ext] [--retry-miss] [--workers 4]
//   report      rewrite data/toy-survey/images.json, data/survey-images/log.md and todo-urls.md from the state file
//   status      the same as report (short numbers on the console)
// Stages, in order: official (the award's own pages, from OFFICIAL_SOURCES), find (brand sites' own search/sitemaps, the TRA
// media library, Wikipedia/Commons), ext (product-page URLs in data/survey-images/candidates.json, pasted by hand or found earlier).
// Pictures: content/survey/media/<award>/<id>.webp, originals ~/sites/blog-originals/survey/<award>/<id>.<ext>.
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadItems } from "./survey-images-items.mjs";
import { createClient } from "./img/http.mjs";
import { abs, BAD_IMG, imageCards, stripTags, wixOriginal } from "./img/html.mjs";
import { matchScore } from "./img/match.mjs";
import { pickFromPage } from "./img/pick.mjs";
import { findPicture, langsFor } from "./img/find.mjs";
import { sitemapPages } from "./img/adapters/sitemap.mjs";
import { savePicture, writeManifest } from "./img/store.mjs";
import { JP_MAKERS } from "./img/adapters/japan.mjs";
import { RETAILERS_FOR, RETAILER_CHECKS } from "./img/adapters/retail.mjs";

// A short, stable credit: the maker for Japanese maker sites, the issuer for PR TIMES, else the site name if it is short.
function cleanCredit(h) {
  let host = "";
  try { host = new URL(h.page).host.replace(/^www\./, ""); } catch {}
  const maker = Object.entries(JP_MAKERS).find(([d]) => host === d || host.endsWith("." + d))?.[1];
  if (maker) return maker;
  if (host === "prtimes.jp") return /（PR TIMES）$/.test(h.credit) ? h.credit : "PR TIMES (maker's release)";
  return String(h.credit || host).length > 40 || /\|/.test(h.credit || "") ? host : h.credit;
}

const DATA = "data/survey-images";
const STATE_FILE = join(DATA, "state.json");
const MANIFEST = "data/toy-survey/images.json";
export const CANDIDATES_FILE = join(DATA, "candidates.json"); // { "<id>": ["product page url", ...] }
const SECTION = "survey";
const ACCEPT = { official: 0.7, brand: 0.8, wiki: 0.85, ext: 0.75 };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- state (kept compatible with the first runs)

export function loadState() {
  if (!existsSync(STATE_FILE)) return { hosts: {}, items: {}, catalogs: {} };
  return JSON.parse(readFileSync(STATE_FILE, "utf8"));
}
let state, client, dirty = 0;
function saveState(force = false) {
  if (!force && ++dirty % 10) return;
  mkdirSync(DATA, { recursive: true });
  writeFileSync(STATE_FILE + ".tmp", JSON.stringify(state, null, 1));
  renameSync(STATE_FILE + ".tmp", STATE_FILE);
}
export const itemKey = (it) => `${it.award}|${it.year}|${it.name}`;

export function init() {
  state = loadState();
  client = createClient({ log });
  // hosts stopped by the first version of this script keep their stop (with its reason) in the shared cooldown file
  for (const [h, v] of Object.entries(state.hosts || {})) if (v.blocked && !client.blocked(h)) client.block(h, v.blocked);
  return { state, client };
}
const get = (...a) => client.get(...a);

// ---------------------------------------------------------------- official catalogs (one per award)

const catalogs = {};

async function catalogToty2027() {
  const out = [];
  for (let page = 0; page < 20; page++) {
    const sp = { filterByApplicationCategoryPath: [], filterByWinnerCategoriesIds: [], filterByScheduleRoomIds: [], filterByScheduleDayIds: [], filterByScheduleTimeSlotIds: [], filterByFavorites: false, isScheduleOtherEventSearchAllowed: true, pageIndex: page, sortMode: "ApplicationCategoryCode", sortDirection: "Ascending", sortByFieldId: null, displayMode: "List", filterByFieldValues: [], filterByTextValue: null };
    const url = "https://toyawards.secure-platform.com/apply/gallery?roundId=82020&searchParams=" + encodeURIComponent(JSON.stringify(sp));
    const r = await get(url, { cache: false }); // the thumbnails are signed links that expire
    if (!r.ok) break;
    const list = [];
    for (const mm of String(r.body).matchAll(/"id":(\d+),"applicationId":\d+,"applicationName":"((?:[^"\\]|\\.)*)","applicationCode":"[^"]*","thumbnailUrl":"((?:[^"\\]|\\.)*)"/g))
      list.push({ id: +mm[1], name: JSON.parse(`"${mm[2]}"`), thumb: JSON.parse(`"${mm[3]}"`) });
    const fresh = list.filter((x) => !out.some((o) => o.jid === x.id));
    if (!fresh.length) break;
    for (const x of fresh) out.push({ jid: x.id, text: x.name, image: x.thumb, page: `https://toyawards.secure-platform.com/apply/gallery/rounds/82020/details/${x.id}`, years: [2027], credit: "The Toy Foundation (Toy of the Year Awards gallery)" });
  }
  return out;
}

async function catalogDreamtoys() {
  const out = [];
  for (let p = 1; p <= 10; p++) {
    const r = await get(`https://www.toyretailersassociation.co.uk/wp-json/wp/v2/dttoys?per_page=100&page=${p}&_fields=id,slug,link,title,date`, { kind: "json" });
    if (!r.ok || !Array.isArray(r.body) || !r.body.length) break;
    for (const x of r.body) {
      const t = stripTags(x.title?.rendered || "");
      if (!t || /^test$/i.test(t)) continue;
      const y = +String(x.date).slice(0, 4);
      out.push({ text: t, page: x.link, years: [y, y + 1], credit: "Toy Retailers Association (DreamToys)" });
    }
    if (r.body.length < 100) break;
  }
  return out;
}

async function catalogFromPages(urls, credit, yearOf) {
  const out = [];
  for (const url of urls) {
    const r = await get(url);
    if (!r.ok) continue;
    for (const c of imageCards(r.body, r.url || url)) out.push({ text: c.text, alt: c.alt, image: c.url, page: r.url || url, credit, years: yearOf ? yearOf(url) : undefined });
  }
  return out;
}

async function catalogWix(origin, filter, credit) {
  const ctx = { get };
  const pages = await sitemapPages(origin, ctx, { filter, max: 30 });
  const out = [];
  for (const p of pages) for (const im of p.imgs) if (im.loc && im.title && !BAD_IMG.test(im.loc)) out.push({ text: im.title, image: wixOriginal(im.loc), page: p.loc, credit });
  out.push(...(await catalogFromPages(pages.map((p) => p.loc).slice(0, 25), credit)));
  // the award lists link every product to its own review post, whose og:image is that product
  for (const p of await sitemapPages(origin, ctx, { filter: (u) => /single-post|\/post\/|product-page/i.test(u), max: 40 })) {
    const slug = decodeURIComponent(new URL(p.loc).pathname.split("/").pop() || "").replace(/[-_]+/g, " ");
    if (slug) out.push({ text: slug, page: p.loc, credit });
  }
  for (const p of pages.slice(0, 25)) {
    const r = await get(p.loc);
    if (!r.ok) continue;
    for (const m of String(r.body).matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]{3,400}?)<\/a>/gi)) {
      const href = abs(m[1], p.loc), text = stripTags(m[2]);
      if (href.startsWith(origin) && /single-post|\/post\//.test(href) && text.length > 4) out.push({ text, page: href, credit });
    }
  }
  return out;
}

function buildOfficial(award, sources) {
  return (catalogs[award] ||= buildOfficialNow(award, sources));
}
async function buildOfficialNow(award, sources) {
  const links = (sources.find((s) => s.award === award)?.links || []).map((l) => l.url);
  const yearIn = (u) => { const m = u.match(/(20\d\d)/); return m ? [+m[1]] : undefined; };
  let cat = [];
  if (award === "toty") cat = await catalogToty2027();
  if (award === "dreamtoys") {
    cat = await catalogDreamtoys();
    cat.push(...(await catalogFromPages(links.filter((u) => /dreamtoys-20/.test(u)), "Toy Retailers Association (DreamToys)", yearIn)));
  }
  if (award === "germany") {
    const years = [2015, 2016, 2017, 2018, 2019, 2020, 2022, 2023, 2024, 2025, 2026];
    cat = await catalogFromPages(years.map((y) => `https://toyaward.de/en/finalists-winner/${y}/`), "Spielwarenmesse eG (ToyAward)", yearIn);
    cat.push(...(await catalogFromPages(links.filter((u) => /spielwarenmesse\.de|kyodonews/.test(u)), "Spielwarenmesse eG (ToyAward)", (u) => (/2026/.test(u) ? [2026] : /2025/.test(u) ? [2025] : /2024/.test(u) ? [2024] : undefined))));
  }
  if (award === "japan") cat = await catalogFromPages(links.filter((u) => /takaratomy|toynes|toys\.or\.jp\/toyshow/.test(u)), "日本玩具協会 / 受賞メーカー発表", yearIn);
  if (award === "oppenheim") cat = await catalogWix("https://www.toyportfolio.com", (u) => /platinum|award|blue-chip|classic|20\d\d/i.test(u), "Oppenheim Toy Portfolio");
  if (award === "sweden") cat = await catalogWix("https://www.lekobaby.se", (u) => /leksak|arets|%C3%A5rets/i.test(u), "Lek- och Babybranschen (Årets Leksak)");
  state.catalogs[award] = { size: cat.length, at: new Date().toISOString() };
  log("catalog", award, cat.length, "entries");
  return cat;
}

async function stageOfficial(item, ctx) {
  const cat = await buildOfficial(item.award, ctx.sources);
  const ranked = cat
    .filter((e) => !e.years || !item.year || e.years.some((y) => Math.abs(y - item.year) <= (item.award === "dreamtoys" ? 1 : 0)))
    .map((e) => ({ e, s: matchScore(item.name, e.text) }))
    .sort((a, b) => b.s - a.s);
  for (const { e, s } of ranked.slice(0, 3)) {
    if (s < ACCEPT.official) break;
    // the list's own picture, unless its host refused us; then the product's own page
    if (e.image && !client.viaBlocked(e.image) && !client.blocked(new URL(e.image).host) && !ctx.used.has(e.image))
      return { image: e.image, page: e.page, title: e.text, credit: e.credit, licence: "press/official award material (rights: the brand / award organiser)", confidence: +s.toFixed(2), source: "official" };
    const p = await pickFromPage(e.page, ctx.http, { name: item.name, min: 0.5 });
    if (p && !ctx.used.has(p.image)) return { ...p, credit: e.credit, licence: "press/official award material (rights: the brand / award organiser)", confidence: +Math.min(s, Math.max(p.confidence, s - 0.1)).toFixed(2), source: "official" };
  }
  return null;
}

async function stageFind(item, ctx, rec) {
  const sources = [...(item.award === "dreamtoys" ? ["award-tra"] : []), "brand", "wiki"];
  const p = await findPicture(item.name, ctx.http, { brand: item.brand, sources, lang: langsFor(item.award), year: item.year, used: ctx.used, min: { brand: ACCEPT.brand, wiki: ACCEPT.wiki, award: ACCEPT.official + 0.1 } });
  if (p) return { ...p, source: p.adapter === "wikipedia" ? "wiki" : p.adapter === "toyretailersassociation" ? "official" : "brand" };
  void rec;
  return null;
}

async function stageRetail(item, ctx) {
  const shops = RETAILERS_FOR[item.award] || [];
  if (!shops.length) return null;
  const p = await findPicture(item.name, ctx.http, { brand: item.brand, sources: ["retail"], retailers: shops, used: ctx.used });
  return p ? { ...p, source: "retail" } : null;
}

async function stageExt(item, ctx, rec) {
  for (const url of (ctx.candidates[item.id] || []).slice(0, 4)) {
    const o = {};
    const p = await pickFromPage(url, ctx.http, { name: item.name, min: ACCEPT.ext, ...o });
    if (p && !ctx.used.has(p.image)) return { ...p, source: "ext" };
    if (!p) rec.fails.push(`ext: ${url.slice(0, 80)}: ${o.why || "no match"}`.slice(0, 200));
  }
  return null;
}

const STAGES = { official: stageOfficial, find: stageFind, brand: stageFind, wiki: stageFind, retail: stageRetail, ext: stageExt };

// ---------------------------------------------------------------- one item

export async function saveHit(item, res, ctx) {
  ctx.used.add(res.image);
  const r = await client.get(res.image, { kind: "bytes" });
  if (!r.ok) return { ok: false, why: r.why || "HTTP " + r.status };
  if (!/^image\//.test(r.type) && !/octet-stream/.test(r.type)) return { ok: false, why: "not an image: " + r.type };
  return savePicture(r.body, { section: SECTION, slug: item.award, name: item.id, type: r.type, url: res.image });
}

// A picture already given to another item is refused, unless that item is the same product (it won two awards).
function usedFor(item, map) {
  return { has: (img) => map.has(img) && matchScore(item.name, map.get(img)) < 0.7, add: (img) => map.set(img, item.name) };
}

async function processItem(item, baseCtx, stages) {
  const ctx = { ...baseCtx, used: usedFor(item, baseCtx.usedMap) };
  const rec = (state.items[item.key] ||= { id: item.id, tried: [], fails: [] });
  rec.id = item.id;
  if (rec.hit && !rec.rejected) return;
  for (const st of stages) {
    const tag = st === "brand" || st === "wiki" ? "find" : st;
    if (rec.tried.includes(tag) && !ctx.retryMiss) continue;
    let res = null;
    try { res = await STAGES[st](item, ctx, rec); } catch (e) { rec.fails.push(`${tag}: ${e.message}`.slice(0, 200)); }
    if (!rec.tried.includes(tag)) rec.tried.push(tag);
    if (!res) continue;
    const saved = await saveHit(item, res, ctx);
    if (!saved.ok) { rec.fails.push(`${tag}: download ${saved.why}`.slice(0, 200)); continue; }
    delete rec.rejected;
    rec.hit = { image: res.image, page: res.page, title: res.title, credit: res.credit, licence: res.licence, confidence: res.confidence, source: res.source, adapter: res.adapter, w: saved.w, h: saved.h, bytes: saved.bytes, sha1: saved.sha1, at: new Date().toISOString() };
    log("HIT", tag, item.id, res.confidence, "|", String(res.title || "").slice(0, 60));
    break;
  }
  saveState();
}

export function surveyItems() {
  const { items, sources, from } = loadItems();
  for (const it of items) it.key = itemKey(it);
  return { items, sources, from };
}

export async function run(args) {
  init();
  const { items, sources, from } = surveyItems();
  log("items from", from, items.length);
  let list = items;
  if (args.only) list = list.filter((i) => args.only.split(",").includes(i.award));
  if (args.ids) list = list.filter((i) => args.ids.split(",").includes(i.id));
  if (args.limit) list = list.slice(0, +args.limit);
  if (args.sample) { const n = Math.max(1, Math.floor(items.length / +args.sample)); list = items.filter((_, i) => i % n === 0).slice(0, +args.sample); }
  const stages = args.stage ? args.stage.split(",") : ["official", "find", "ext", "retail"];
  const candidates = existsSync(CANDIDATES_FILE) ? JSON.parse(readFileSync(CANDIDATES_FILE, "utf8")) : {};
  const usedMap = new Map();
  for (const it of items) { const r = state.items[it.key]; if (r?.hit && !r.rejected) usedMap.set(r.hit.image, it.name); }
  const ctx = { sources, candidates, usedMap, retryMiss: !!args["retry-miss"], http: client };
  const workers = +args.workers || 4;
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < list.length) {
      const it = list[next++];
      await processItem(it, ctx, stages);
      if (next % 25 === 0) log("progress", next, "/", list.length);
    }
  }));
  saveState(true);
  report(items);
}

/** `img.mjs fetch <url> --id <id>`: one survey item from a page URL the owner chose; also remembered in candidates.json */
export async function fetchForItem(id, url, { force = false } = {}) {
  init();
  const { items } = surveyItems();
  const item = items.find((i) => i.id === id);
  if (!item) throw new Error(`no survey item with id ${id}`);
  const rec = (state.items[item.key] ||= { id: item.id, tried: [], fails: [] });
  const usedMap = new Map();
  for (const it of items) { const r = state.items[it.key]; if (r && r !== rec && r.hit && !r.rejected) usedMap.set(r.hit.image, it.name); }
  const used = usedFor(item, usedMap);
  const o = {};
  // a hand-picked page: the title check is milder (you looked at it), a page about something else still fails
  const p = await pickFromPage(url, client, { name: force ? "" : item.name, min: force ? 0 : 0.6, allowManual: true, ...o });
  if (!p) return { ok: false, why: o.why };
  if (used.has(p.image)) return { ok: false, why: "that picture is already used by another item" };
  const saved = await saveHit(item, p, { used });
  if (!saved.ok) return saved;
  rec.hit = { image: p.image, page: p.page, title: p.title, credit: p.credit, licence: p.licence, confidence: force ? 1 : p.confidence, source: "manual", adapter: p.adapter, w: saved.w, h: saved.h, bytes: saved.bytes, sha1: saved.sha1, at: new Date().toISOString() };
  delete rec.rejected;
  const cands = existsSync(CANDIDATES_FILE) ? JSON.parse(readFileSync(CANDIDATES_FILE, "utf8")) : {};
  cands[id] = [url, ...(cands[id] || []).filter((u) => u !== url)];
  writeFileSync(CANDIDATES_FILE, JSON.stringify(cands, null, 1) + "\n");
  saveState(true);
  report(items);
  return { ok: true, ...rec.hit, web: saved.web };
}

// ---------------------------------------------------------------- report: manifest, log.md, todo-urls.md

export function report(items) {
  if (!state) init();
  if (!items) items = surveyItems().items;
  const images = {};
  const by = {}, byYear = {}, credits = {}, licences = {}, sources = {}, shops = {};
  let bytes = 0;
  // the same file for two different products is a banner or a family shot: neither gets it (the same product in two awards may)
  const shaNames = {};
  for (const it of items) { const r = state.items[it.key]; if (r?.hit?.sha1 && !r.rejected) (shaNames[r.hit.sha1] ||= []).push(it.name); }
  const shared = (h, name) => (shaNames[h.sha1] || []).some((n) => matchScore(name, n) < 0.7 && matchScore(n, name) < 0.7);
  const todo = [];
  for (const it of items) {
    const rec = state.items[it.key];
    let h = rec?.hit;
    if (h && (rec.rejected || shared(h, it.name))) h = null;
    const k = it.award, ky = `${it.award} ${it.year || "classic"}`;
    (by[k] ||= { n: 0, hit: 0, tried: 0 }).n++;
    (byYear[ky] ||= { n: 0, hit: 0 }).n++;
    if (rec?.tried?.length) by[k].tried++;
    const web = join("content", SECTION, "media", it.award, `${it.id}.webp`);
    if (!h || !existsSync(web)) { todo.push({ it, rec }); continue; }
    by[k].hit++; byYear[ky].hit++;
    bytes += statSync(web).size;
    h = { ...h, credit: cleanCredit(h) };
    credits[h.credit] = (credits[h.credit] || 0) + 1;
    const lic = /^(Wikimedia|CC[ -]|Public domain)/i.test(h.licence) ? h.licence : /official award/.test(h.licence) ? "award organiser / press material" : /^shop product photo/.test(h.licence) ? "shop listing photo (rights: maker / shop)" : "brand product photo (all rights reserved by the brand)";
    licences[lic] = (licences[lic] || 0) + 1;
    sources[h.source] = (sources[h.source] || 0) + 1;
    if (h.source === "retail") shops[h.adapter] = (shops[h.adapter] || 0) + 1;
    images[it.id] = { file: `${it.award}/${it.id}.webp`, w: h.w, h: h.h, source: h.page, credit: h.credit, licence: h.licence, confidence: h.confidence };
  }
  writeManifest(MANIFEST, images, { replace: true });
  const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "-");
  const total = items.length, hits = Object.keys(images).length;
  const L = ["# Survey pictures: fetch log", "", `Updated ${new Date().toISOString()} by scripts/survey-images.mjs (scripts/img/). ${hits} of ${total} items have a picture (${pct(hits, total)}). Web versions: ${(bytes / 1e6).toFixed(1)} MB.`, ""];
  L.push("## Coverage by award", "", "| award | items | tried | pictures | % |", "|---|---:|---:|---:|---:|");
  for (const [k, v] of Object.entries(by)) L.push(`| ${k} | ${v.n} | ${v.tried} | ${v.hit} | ${pct(v.hit, v.n)} |`);
  L.push("", "## Coverage by award and year", "", "| award year | items | pictures | % |", "|---|---:|---:|---:|");
  for (const [k, v] of Object.entries(byYear).sort()) L.push(`| ${k} | ${v.n} | ${v.hit} | ${pct(v.hit, v.n)} |`);
  L.push("", "## Where the pictures come from", "", ...Object.entries(sources).map(([k, v]) => `- ${k}: ${v}`));
  L.push("", "## Shops: robots.txt verdicts (read once, 2026-11-29) and pictures", "", "| shop | robots.txt | used | pictures |", "|---|---|---|---:|");
  for (const r of RETAILER_CHECKS) {
    const n = r.host.startsWith("search.rakuten") ? shops.rakuten || 0 : r.host === "www.lekia.se" ? shops.lekia || 0 : 0;
    L.push(`| ${r.host} | ${r.verdict} | ${r.usable ? "yes" : "no: " + r.why} | ${n} |`);
  }
  L.push("", "## Credits", "", ...Object.entries(credits).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`));
  L.push("", "## Licences", "", ...Object.entries(licences).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`));
  const blocked = Object.entries(client.cooldown).filter(([h]) => client.blocked(h));
  L.push("", "## Hosts stopped (403/429/captcha; skipped until the cooldown in the cache's cooldown.json ends)", "", ...(blocked.length ? blocked.map(([k, h]) => `- ${k}: ${h.reason} (since ${h.since?.slice(0, 10)}, until ${h.until?.slice(0, 10)})`) : ["- none"]));
  const fails = {};
  for (const r of Object.values(state.items)) for (const f of r.fails || []) { const m = f.match(/^(\w+): (.*)$/); if (m) { const key = m[1] + ": " + m[2].replace(/https?:\/\/\S+/g, "").replace(/\d+\.\d+/g, "N").slice(0, 60); fails[key] = (fails[key] || 0) + 1; } }
  L.push("", "## Failures (grouped)", "", ...Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `- ${k}: ${v}`));
  writeFileSync(join(DATA, "log.md"), L.join("\n") + "\n");
  // the list the owner works through: paste a product page URL, then `node scripts/img.mjs fetch <url> --id <id>`
  const T = ["# Survey pictures: items without a picture", "", `${todo.length} items. For one of them, find the product page on the brand's (or award's) own site and run:`, "", "    node scripts/img.mjs fetch <product-page-url> --id <id>", "", "The picture is checked against the name like every other one; `--force` takes the page's picture without that check (you looked at it).", ""];
  for (const award of Object.keys(by)) {
    const rows = todo.filter((t) => t.it.award === award);
    if (!rows.length) continue;
    T.push(`## ${award} (${rows.length})`, "", "| id | year | name | brand | tried |", "|---|---|---|---|---|");
    for (const { it, rec } of rows) T.push(`| ${it.id} | ${it.year || "classic"} | ${String(it.name).replace(/\|/g, "/")} | ${String(it.brand || "").replace(/\|/g, "/")} | ${(rec?.tried || []).join(", ") || "-"} |`);
    T.push("");
  }
  writeFileSync(join(DATA, "todo-urls.md"), T.join("\n"));
  console.log(`coverage ${hits}/${total} (${pct(hits, total)}), ${(bytes / 1e6).toFixed(1)} MB`);
  for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${v.hit}/${v.n} (${pct(v.hit, v.n)}), tried ${v.tried}`);
  return { hits, total, bytes, by };
}

export function parseArgs(argv) {
  const a = { cmd: argv[0] || "run" };
  for (let i = 1; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (["retry-miss", "force"].includes(k)) a[k] = true;
    else a[k] = argv[++i];
  }
  return a;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  process.on("SIGINT", () => { if (state) saveState(true); process.exit(130); });
  process.on("SIGTERM", () => { if (state) saveState(true); process.exit(143); });
  if (args.cmd === "run") await run(args);
  else if (args.cmd === "report" || args.cmd === "status") report();
  else console.log("usage: node scripts/survey-images.mjs run|report|status [--limit N] [--sample N] [--only award] [--ids a,b] [--stage official,find,ext] [--retry-miss]");
}
