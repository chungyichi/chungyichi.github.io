// The toy survey page (玩具調查) at build time: read data/toy-survey/ (the owner's award data, see scripts/survey-extract.mjs), and assemble the
// page and the data file the browser filters. Pictures are optional: data/toy-survey/images.json ({ id: { file, w, h, source } }) names them,
// and a picture is used only when its file is there to publish (content/survey/media/...), so a missing or partial manifest only means tiles.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { catalogOrder, compileVehicleRules, ownedMarks, vehicleSubs } from "../src/survey-core.mjs";

export const SURVEY_DIR = join("data", "toy-survey");
/** Pictures live in content/survey/media/ (git-ignored like every media folder) and are published at /media/survey/. */
export const SURVEY_MEDIA = "survey";

const readJson = (dir, name, fallback) => {
  const file = join(dir, name);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
};

/** Everything under data/toy-survey/, or null when the items are not there (then the page is simply not built). */
export function loadSurveyData(dir = SURVEY_DIR) {
  if (!existsSync(join(dir, "items.json"))) return null;
  return {
    items: readJson(dir, "items.json", []),
    awards: readJson(dir, "awards.json", { awards: [] }).awards,
    source: readJson(dir, "awards.json", {}).source ?? "",
    categories: readJson(dir, "categories.json", { categories: [] }).categories,
    synonyms: readJson(dir, "synonyms.json", []),
    vehicleRules: readJson(dir, "vehicle-rules.json", null),
    owned: readJson(dir, "owned.json", []),
    images: readJson(dir, "images.json", {}),
  };
}

const pick = (value, lang) => (typeof value === "string" ? value : value?.[lang] ?? "");

/** The address of a picture of the manifest: a root path as is, else a file under /media/survey/. */
export const pictureUrl = (file) => (String(file).startsWith("/") ? String(file) : `/media/${SURVEY_MEDIA}/${file}`);

/**
 * The page in one language, or null (no `toySurvey.title` in that language, or no data). `posts` are this language's published posts
 * (for the 'in our toy library' marks), `fileExists` tells whether a picture will be published.
 */
export function buildSurvey(config, data, { lang, posts = [], fileExists = () => false }) {
  const title = pick(config?.title, lang);
  if (!config?.slug || !title || !data) return null;
  const rules = compileVehicleRules(data.vehicleRules);
  const ids = new Set(data.items.map((it) => it.id));
  const marks = ownedMarks(data.owned, { ids, posts, lang });
  const items = catalogOrder(data.items).map((it) => {
    const entry = { ...it, veh: vehicleSubs(it, rules) };
    const pic = data.images?.[it.id];
    if (pic?.file && fileExists(pictureUrl(pic.file))) entry.pic = { src: pictureUrl(pic.file), w: pic.w || 480, h: pic.h || 480, source: pic.source || "" };
    const own = marks.get(it.id);
    if (own) entry.own = own;
    return entry;
  });
  const payload = { awards: data.awards, categories: data.categories, synonyms: data.synonyms, items };
  const text = JSON.stringify(payload);
  const href = `/toy-survey/data.${createHash("sha1").update(text).digest("hex").slice(0, 10)}.json`;
  return {
    path: `/${lang}/${config.slug}/`,
    catalogPath: `/${lang}/${config.slug}/catalog/`,
    title,
    intro: pick(config.intro, lang),
    note: pick(config.note, lang),
    source: data.source,
    dataHref: href,
    dataText: text,
    rules: data.vehicleRules,
    ...payload,
  };
}
