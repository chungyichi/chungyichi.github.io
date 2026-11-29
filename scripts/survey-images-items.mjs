// Item list for the survey picture fetch. Uses data/toy-survey/items.json when it exists (the page's own ids);
// otherwise reads the raw award tables from the uploaded HTML and runs them in a vm sandbox (no network, no DOM).
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";

export const ITEMS_JSON = "data/toy-survey/items.json";
export const RAW_HTML =
  process.env.SURVEY_RAW_HTML ||
  "/home/chungyi/.claude/uploads/086b5993-58dd-4b3e-89d9-8eba415e668f/9f947efd-global_toy_awards_2015_2027.html";

export function slugify(text) {
  const ascii = String(text || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii.slice(0, 60).replace(/-+$/g, "");
}

// Names in Japanese (or any non-Latin script) have no ASCII slug; a short hash keeps the id stable and file-name safe.
function nameSlug(name) {
  const s = slugify(name);
  if (s.length >= 3) return s;
  return (s ? s + "-" : "") + "h" + createHash("sha1").update(name).digest("hex").slice(0, 8);
}

function rawItems() {
  const lines = readFileSync(RAW_HTML, "utf8").split("\n");
  const start = lines.findIndex((l) => l.startsWith("const AWARDS = {"));
  const end = lines.findIndex((l) => l.startsWith("const SYNONYM_GROUPS"));
  if (start < 0 || end < 0) throw new Error("award tables not found in " + RAW_HTML);
  const code = lines.slice(start, end).join("\n") + "\n;globalThis.__out = { ALL_ITEMS, OFFICIAL_SOURCES, TOTY_DATA };";
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { timeout: 5000 });
  return JSON.parse(JSON.stringify(sandbox.__out));
}

export function loadItems() {
  const raw = rawItems();
  if (existsSync(ITEMS_JSON)) {
    const data = JSON.parse(readFileSync(ITEMS_JSON, "utf8"));
    const list = Array.isArray(data) ? data : data.items || [];
    return { from: ITEMS_JSON, items: list.map(normalizeItem), sources: raw.OFFICIAL_SOURCES, toty: raw.TOTY_DATA };
  }
  const seen = new Map();
  const items = raw.ALL_ITEMS.map((it) => {
    let id = `${it.awardId}-${it.year}-${nameSlug(it.name)}`;
    const n = (seen.get(id) || 0) + 1;
    seen.set(id, n);
    if (n > 1) id += "-" + n;
    return { id, award: it.awardId, year: it.year, name: it.name, brand: it.brandRaw, cat: it.origCat };
  });
  return { from: RAW_HTML, items, sources: raw.OFFICIAL_SOURCES, toty: raw.TOTY_DATA };
}

function normalizeItem(it) {
  return {
    id: it.id,
    award: it.award || it.awardId,
    year: it.year,
    name: it.name || it.title || "",
    brand: it.brand || it.brandRaw || "",
    cat: it.origCat || it.cat || "",
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { from, items } = loadItems();
  const by = {};
  for (const it of items) by[it.award] = (by[it.award] || 0) + 1;
  console.log(from, items.length, by);
  console.log(items.filter((_, i) => i % 300 === 0));
}
