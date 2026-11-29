// Fetch product pictures politely, for any section (see README "Fetching pictures"). The toolkit lives in scripts/img/.
//   node scripts/img.mjs fetch <page-or-picture-url> --section toys --slug my-toy [--name cover] [--expect "<product name>"] [--force]
//   node scripts/img.mjs fetch <page-url> --id <survey item id> [--force]      one toy-survey item (data/toy-survey/items.json)
//   node scripts/img.mjs find "<product name>" [--brand Mattel] [--lang en,ja] [--sources brand,wiki,bgg] [--section s --slug x [--name n]]
//   node scripts/img.mjs survey [run|report] [--only award] [--sample N] [--retry-miss] ...   the toy-survey batch (resumable)
//   node scripts/img.mjs hosts                                                       hosts in cooldown and why
// Pictures go to content/<section>/media/<slug>/<name>.webp (480 px wide) with the original in ~/sites/blog-originals/<section>/<slug>/,
// so `scripts/media.sh push <section> <slug>` publishes them as before. Nothing here publishes anything.
import { createClient } from "./img/http.mjs";
import { pickFromPage } from "./img/pick.mjs";
import { findPicture } from "./img/find.mjs";
import { savePicture } from "./img/store.mjs";

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (n) => { const i = argv.indexOf("--" + n); return i > 0 ? argv[i + 1] : undefined; };
const flag = (n) => argv.includes("--" + n);
const positional = argv.slice(1).filter((a, i, all) => !a.startsWith("--") && !(i > 0 && all[i - 1].startsWith("--") && !["--force"].includes(all[i - 1])));
const die = (m) => { console.error("error: " + m); process.exit(1); };
const log = (...a) => console.error(...a);

async function save(client, pick, { section, slug, name }) {
  const r = await client.get(pick.image, { kind: "bytes" });
  if (!r.ok) die(`could not download the picture: ${r.why || r.status}`);
  const s = savePicture(r.body, { section, slug, name, type: r.type, url: pick.image });
  if (!s.ok) die(s.why);
  console.log(JSON.stringify({ file: `/media/${section}/${slug}/${name}.webp`, w: s.w, h: s.h, source: pick.page, credit: pick.credit, licence: pick.licence, confidence: pick.confidence, original: s.original }, null, 1));
}

if (cmd === "fetch") {
  const url = positional[0];
  if (!url) die("usage: img.mjs fetch <url> (--section s --slug x | --id <survey id>)");
  if (opt("id")) {
    const { fetchForItem } = await import("./survey-images.mjs");
    const r = await fetchForItem(opt("id"), url, { force: flag("force") });
    if (!r.ok) die(r.why + (flag("force") ? "" : "  (look at the page; if it is right, add --force)"));
    console.log(JSON.stringify(r, null, 1));
  } else {
    const section = opt("section"), slug = opt("slug"), name = opt("name") || "cover";
    if (!section || !slug) die("fetch needs --section and --slug (or --id for a survey item)");
    const client = createClient({ log });
    const o = {};
    const p = await pickFromPage(url, client, { name: flag("force") ? "" : opt("expect") || "", min: opt("expect") && !flag("force") ? 0.6 : 0, allowManual: true, ...o });
    if (!p) die(o.why || "no picture");
    await save(client, p, { section, slug, name });
  }
} else if (cmd === "find") {
  const name = positional[0];
  if (!name) die('usage: img.mjs find "<product name>" [--brand B]');
  const client = createClient({ log });
  const tried = [];
  const p = await findPicture(name, client, { brand: opt("brand") || "", lang: (opt("lang") || "en").split(","), sources: (opt("sources") || "brand,wiki").split(","), tried });
  if (!p) die(`nothing found (asked: ${tried.join(", ")}). Find the product page yourself and use: img.mjs fetch <url> --section .. --slug ..`);
  if (opt("section") && opt("slug")) await save(client, p, { section: opt("section"), slug: opt("slug"), name: opt("name") || "cover" });
  else console.log(JSON.stringify(p, null, 1));
} else if (cmd === "survey") {
  const s = await import("./survey-images.mjs");
  const a = s.parseArgs(argv.slice(1));
  if (a.cmd === "report" || a.cmd === "status") { s.init(); s.report(); } else await s.run(a);
} else if (cmd === "hosts") {
  const client = createClient();
  for (const [h, v] of Object.entries(client.cooldown)) console.log(`${client.blocked(h) ? "stopped" : "expired"}\t${h}\t${v.reason}\tuntil ${v.until}`);
} else {
  console.log(`usage:
  node scripts/img.mjs fetch <url> --section <s> --slug <x> [--name cover] [--expect "<name>"] [--force]
  node scripts/img.mjs fetch <url> --id <survey item id> [--force]
  node scripts/img.mjs find "<product name>" [--brand B] [--lang en,ja] [--sources brand,wiki,bgg] [--section s --slug x]
  node scripts/img.mjs survey [run|report] [--only award] [--sample N] [--retry-miss]
  node scripts/img.mjs hosts`);
}
