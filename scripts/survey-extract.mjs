// One-off, re-runnable: turn the owner's single-file toy-awards app into plain JSON under data/toy-survey/.
//   node scripts/survey-extract.mjs <path/to/global_toy_awards_2015_2027.html> [--out data/toy-survey]
// The data part of the app's <script> (the consts AWARDS ... SYNONYM_GROUPS) is evaluated in an empty vm context: no require, no fetch, no DOM, a time limit.
// The data is kept as written. What the app only guessed (age bands, "AI" profiles, pairings, similar toys) is NOT carried over.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import vm from "node:vm";

const START = "const AWARDS = {";
// The data and the app's own pure helpers end before the age classifier (inferAgeProfile and the AI profiles start there).
const END = "// AGE CLASSIFIER";
const FORBIDDEN = /\b(document|window|fetch|XMLHttpRequest|import|require|process|localStorage|eval|Function)\b/;

/** The data slice of the app's script. Throws when the markers are missing or the slice touches anything but plain data. */
export function dataSlice(html) {
  const from = html.indexOf(START);
  const to = html.indexOf(END, from);
  if (from < 0 || to < 0) throw new Error("data markers not found (const AWARDS ... // AGE CLASSIFIER)");
  const code = html.slice(from, to).replace(/\/\/ =+\s*$/, "");
  const bad = FORBIDDEN.exec(code.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
  if (bad) throw new Error(`the data slice uses "${bad[1]}"; refusing to run it`);
  return code;
}

/** Evaluate the slice in an empty context and return the consts we need. */
export function evaluateData(code) {
  const names = ["AWARDS", "AWARD_ORDER", "UNIFIED_CATS", "TOTY_CAT_MAP", "OFFICIAL_SOURCES", "TOTY_DATA", "DREAMTOYS_DATA", "JAPAN_DATA", "JAPAN_DATA_OLD", "GERMANY_DATA", "SWEDEN_DATA", "OPPENHEIM_DATA", "SYNONYM_GROUPS", "ALL_ITEMS", "normalizeBrand"];
  const regexNames = ["VEH_GARAGE_RE", "VEH_TRAIN_RE", "VEH_TRUCK_RE", "VEH_CAR_RC_RE"];
  const context = vm.createContext(Object.create(null));
  const result = vm.runInContext(`${code}\n;({ ${[...names, ...regexNames].join(", ")} })`, context, { timeout: 2000 });
  // Copy out of the sandbox realm as plain JSON (functions and regexes are taken separately).
  const plain = JSON.parse(JSON.stringify({ ...result, normalizeBrand: undefined, ...Object.fromEntries(regexNames.map((n) => [n, undefined])) }));
  plain.normalizeBrand = (raw) => String(result.normalizeBrand(raw));
  plain.vehicleRules = Object.fromEntries(regexNames.map((n) => [n, { source: result[n].source, flags: result[n].flags }]));
  return plain;
}

/** A readable ASCII slug of a name (may be ""), at most 48 characters, cut at a word. */
export function asciiSlug(name) {
  const s = String(name)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (s.length <= 48) return s;
  const cut = s.slice(0, 48);
  return cut.slice(0, cut.lastIndexOf("-") > 20 ? cut.lastIndexOf("-") : 48).replace(/-+$/, "");
}
const shortHash = (text) => createHash("sha1").update(text).digest("hex").slice(0, 8);

/**
 * Stable id: <award>-<year | classic>-<slug>. A name with too little ASCII (Japanese, mostly) gets a hash of name and brand instead of a slug;
 * a second item with the same id gets the hash appended, so ids never depend on the order of the rows.
 */
export function assignIds(items) {
  const seen = new Set();
  for (const it of items) {
    const base = `${it.award}-${it.year || "classic"}`;
    const slug = asciiSlug(it.name);
    let id = slug.replace(/-/g, "").length >= 4 ? `${base}-${slug}` : `${base}-${shortHash(`${it.name}|${it.brand}`)}`;
    if (seen.has(id)) id = `${id}-${shortHash(`${it.name}|${it.brand}|${it.catLabel}`)}`;
    if (seen.has(id)) throw new Error(`duplicate id ${id}`);
    seen.add(id);
    it.id = id;
  }
  return items;
}

/** The links of an award's OFFICIAL_SOURCES entry whose label names a year: that year's edition source. */
const yearOfLabel = (label) => {
  const m = /(?:^|\D)(20\d\d)(?!\d)/.exec(label);
  return m ? Number(m[1]) : 0;
};

export function normalize(data) {
  const { AWARDS, AWARD_ORDER, UNIFIED_CATS, TOTY_CAT_MAP, OFFICIAL_SOURCES } = data;
  const items = [];
  // TOTY: nested by year and category; a third column ("W", "PC", "TOTY,W") marks a winner, as in the app.
  for (const edition of data.TOTY_DATA) {
    for (const group of edition.categories) {
      const mapped = TOTY_CAT_MAP[group.key] || { zh: group.cat, uni: "eco_inclusive" };
      for (const [name, brand, mark = ""] of group.items) {
        items.push({
          award: "toty",
          year: edition.year,
          tier: mark ? "winner" : "finalist",
          cat: mapped.uni,
          catLabel: `${mapped.zh} (${group.cat})`,
          name,
          brand,
          brandNorm: data.normalizeBrand(brand),
          honor: mark ? `🏆 ${mark}` : "入圍 Finalist",
          mark,
          note: "",
        });
      }
    }
  }
  const rows = [["dreamtoys", data.DREAMTOYS_DATA], ["japan", data.JAPAN_DATA], ["japan", data.JAPAN_DATA_OLD], ["germany", data.GERMANY_DATA], ["oppenheim", data.OPPENHEIM_DATA], ["sweden", data.SWEDEN_DATA]];
  for (const [award, list] of rows) {
    for (const [year, catKey, catLabel, name, brand, tier, honor, note] of list) {
      items.push({
        award,
        year,
        tier: tier || "winner",
        cat: UNIFIED_CATS[catKey] ? catKey : "eco_inclusive",
        catLabel,
        name,
        brand,
        brandNorm: data.normalizeBrand(brand),
        honor: honor || "🏆 得獎",
        mark: "",
        note: note || "",
      });
    }
  }
  assignIds(items);
  // id first, so a line of items.json starts with what names it
  items.forEach((it, i) => (items[i] = { id: it.id, ...it }));

  const sources = Object.fromEntries(OFFICIAL_SOURCES.map((s) => [s.award, s]));
  const awards = AWARD_ORDER.map((id) => {
    const a = AWARDS[id];
    const src = sources[id] ?? { note: "", links: [] };
    const years = [...new Set(items.filter((it) => it.award === id).map((it) => it.year))].sort((x, y) => y - x);
    // One edition per year of the award. TOTY's data names the source of each year itself; the others take the link whose label names that year, when there is one.
    const editions = years.map((year) => {
      const toty = id === "toty" ? data.TOTY_DATA.find((e) => e.year === year) : null;
      if (toty) return { year, url: toty.sourceUrl, label: toty.sourceTitle, date: toty.date, releaseYear: toty.releaseYear, from: "data" };
      const link = year ? src.links.find((l) => yearOfLabel(l.label) === year) : null;
      return link ? { year, url: link.url, label: link.label, from: "sources" } : { year, url: "", label: "", from: "" };
    });
    return { id, name: a.name, fullName: a.fullName, region: a.region, years: a.years, note: src.note, links: src.links, editions };
  });
  const categories = Object.entries(UNIFIED_CATS).map(([id, c]) => ({ id, label: c.zh, short: c.short }));
  return { items, awards, categories, synonyms: data.SYNONYM_GROUPS, vehicleRules: data.vehicleRules, totyCategories: TOTY_CAT_MAP };
}

function main(argv) {
  const file = argv.find((a) => !a.startsWith("--"));
  const outAt = argv.indexOf("--out");
  const out = outAt >= 0 ? argv[outAt + 1] : "data/toy-survey";
  if (!file) {
    console.error("usage: node scripts/survey-extract.mjs <global_toy_awards.html> [--out data/toy-survey]");
    process.exit(2);
  }
  const html = readFileSync(file, "utf8");
  const data = evaluateData(dataSlice(html));
  const result = normalize(data);
  // The app's own list is the yardstick: same number of items, same names and brands in the same order.
  if (result.items.length !== data.ALL_ITEMS.length) throw new Error(`item count ${result.items.length} differs from the app's ALL_ITEMS ${data.ALL_ITEMS.length}`);
  result.items.forEach((it, i) => {
    const app = data.ALL_ITEMS[i];
    if (app.name !== it.name || app.brandRaw !== it.brand || app.year !== it.year || app.catKey !== it.cat || app.tier !== it.tier || app.brandNorm !== it.brandNorm) throw new Error(`item ${i} differs from the app: ${it.name}`);
  });
  mkdirSync(out, { recursive: true });
  const write = (name, value) => writeFileSync(join(out, name), JSON.stringify(value, null, 1) + "\n");
  const sourceName = file.split("/").pop();
  // one item per line: a change to the owner's data shows as a readable diff
  writeFileSync(join(out, "items.json"), `[\n${result.items.map((it) => JSON.stringify(it)).join(",\n")}\n]\n`);
  write("awards.json", { source: sourceName, awards: result.awards });
  write("categories.json", { categories: result.categories, toty: result.totyCategories });
  write("synonyms.json", result.synonyms);
  write("vehicle-rules.json", result.vehicleRules);
  console.log(`wrote ${result.items.length} items, ${result.awards.length} awards, ${result.categories.length} categories, ${result.synonyms.length} synonym groups to ${out}/`);
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
