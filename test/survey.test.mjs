import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asciiSlug, assignIds, dataSlice, evaluateData, normalize } from "../scripts/survey-extract.mjs";
import { buildSurvey, loadSurveyData, pictureUrl } from "../scripts/survey.mjs";
import {
  bubbleLayout,
  catalogOrder,
  compileVehicleRules,
  editDistance1,
  emptyState,
  luckyPick,
  relatedTo,
  shelfPick,
  expandQuery,
  groupByAwardYear,
  matchesQuery,
  ownedMarks,
  ownedProblems,
  parseSurveyState,
  plainLabel,
  sankeyLayout,
  searchText,
  surveyHref,
  surveyView,
  synonymLookup,
  vehicleSubs,
} from "../src/survey-core.mjs";
import { buildModel } from "../scripts/content.mjs";
import { buildRoutes } from "../scripts/routes.mjs";
import { site } from "../site.config.mjs";

const data = loadSurveyData();

// a tiny app in the owner's format, for the extractor
const fakeApp = `<html><script>
const AWARDS = { toty: { id: "toty", name: "美國 TOTY", fullName: "TOTY", region: "美國", years: "2015" }, dreamtoys: { id: "dreamtoys", name: "英國 DreamToys", fullName: "DT", region: "英國", years: "2015" },
  japan: { id: "japan", name: "日本", fullName: "JP", region: "日本", years: "" }, germany: { id: "germany", name: "德國", fullName: "DE", region: "德國", years: "" },
  oppenheim: { id: "oppenheim", name: "O", fullName: "O", region: "美國", years: "" }, sweden: { id: "sweden", name: "S", fullName: "S", region: "瑞典", years: "" } };
const AWARD_ORDER = ["toty", "dreamtoys", "japan", "germany", "oppenheim", "sweden"];
const UNIFIED_CATS = { vehicle: { zh: "🚗 交通", short: "車" }, eco_inclusive: { zh: "🌿 其他", short: "其他" } };
const TOTY_CAT_MAP = { "vehicle": { zh: "交通工具", uni: "vehicle" } };
const OFFICIAL_SOURCES = [{ award: "dreamtoys", note: "n", links: [{ label: "DreamToys 2015 官方名單", url: "https://example.org/dt-2015/" }] }];
const TOTY_DATA = [{ year: 2015, releaseYear: "2014 年新品", date: "2014-11-24", sourceUrl: "https://example.org/toty-2015", sourceTitle: "TOTY 2015", categories: [
  { cat: "Vehicle of the Year", key: "vehicle", items: [["Hot Wheels Track", "Mattel, Inc.", "W"], ["Toy Car", "Other Co"]] }] }];
const DREAMTOYS_DATA = [[2015, "nope", "Top 12", "プラレール 新幹線", "タカラトミー", "winner", "Top 12"]];
const JAPAN_DATA = []; const JAPAN_DATA_OLD = []; const GERMANY_DATA = []; const SWEDEN_DATA = []; const OPPENHEIM_DATA = [];
function normalizeBrand(raw) { return raw.toLowerCase().includes("mattel") ? "Mattel" : raw; }
const VEH_GARAGE_RE = /(track)/i; const VEH_TRAIN_RE = /(プラレール)/i; const VEH_TRUCK_RE = /(truck)/i; const VEH_CAR_RC_RE = /(\\bcar\\b)/i;
const ALL_ITEMS = [{ name: "Hot Wheels Track" }, { name: "Toy Car" }, { name: "プラレール 新幹線" }];
const SYNONYM_GROUPS = [["風火輪", "hot wheels"]];
// AGE CLASSIFIER
const AGE = 1;
</script></html>`;

test("extractor: runs only plain data, keeps the rows as written, ids are award-year-slug (a hash when the name has no ASCII)", () => {
  const out = normalize(evaluateData(dataSlice(fakeApp)));
  assert.deepEqual(out.items.map((it) => it.id), ["toty-2015-hot-wheels-track", "toty-2015-toy-car", out.items[2].id]);
  assert.match(out.items[2].id, /^dreamtoys-2015-[0-9a-f]{8}$/);
  const [hw, car, train] = out.items;
  assert.deepEqual([hw.tier, hw.honor, hw.mark, hw.brandNorm, hw.catLabel], ["winner", "🏆 W", "W", "Mattel", "交通工具 (Vehicle of the Year)"]);
  assert.equal(car.tier, "finalist");
  assert.equal(train.cat, "eco_inclusive", "an unknown category key falls back as in the app");
  const dt = out.awards.find((a) => a.id === "dreamtoys");
  assert.deepEqual(dt.editions, [{ year: 2015, url: "https://example.org/dt-2015/", label: "DreamToys 2015 官方名單", from: "sources" }]);
  assert.equal(out.awards.find((a) => a.id === "toty").editions[0].url, "https://example.org/toty-2015");
  assert.equal(out.vehicleRules.VEH_TRAIN_RE.source, "(プラレール)");
  assert.throws(() => dataSlice(fakeApp.replace("const AGE = 1", "").replace("const JAPAN_DATA = [];", "const JAPAN_DATA = []; fetch('x');")), /fetch/);
  assert.throws(() => dataSlice("<script>nothing</script>"), /markers/);
});

test("extractor: slugs and duplicate ids", () => {
  assert.equal(asciiSlug("Pokémon TCG: 30th Celebration"), "pokemon-tcg-30th-celebration");
  assert.equal(asciiSlug("Dungeons & Dragons"), "dungeons-and-dragons");
  assert.ok(asciiSlug("a".repeat(30) + " " + "b".repeat(30)).length <= 48);
  const items = assignIds([{ award: "x", year: 2020, name: "Same Name", brand: "A", catLabel: "1" }, { award: "x", year: 2020, name: "Same Name", brand: "B", catLabel: "2" }]);
  assert.equal(items[0].id, "x-2020-same-name");
  assert.match(items[1].id, /^x-2020-same-name-[0-9a-f]{8}$/);
});

test("data: 2,222 items with unique ids, known awards and categories; owned.json is consistent; sources are https", () => {
  assert.ok(data, "data/toy-survey/items.json exists");
  assert.equal(data.items.length, 2222);
  const ids = new Set(data.items.map((it) => it.id));
  assert.equal(ids.size, data.items.length);
  const cats = new Set(data.categories.map((c) => c.id));
  const awards = new Set(data.awards.map((a) => a.id));
  for (const it of data.items) {
    assert.ok(awards.has(it.award) && cats.has(it.cat) && ["winner", "finalist", "classic"].includes(it.tier), it.id);
    assert.ok(it.name && it.brand && it.brandNorm, it.id);
  }
  assert.deepEqual(ownedProblems(data.owned, ids), []);
  for (const a of data.awards) for (const l of [...a.links, ...a.editions.filter((e) => e.url)]) assert.match(l.url, /^https:\/\//, a.id);
});

test("vehicles: the owner's rule (category vehicle, or a name pattern); themes are the patterns that match", () => {
  const rules = compileVehicleRules(data.vehicleRules);
  assert.deepEqual(vehicleSubs({ name: "BRIO World Train", cat: "construction" }, rules), ["train"]);
  assert.deepEqual(vehicleSubs({ name: "Hot Wheels Ultimate Garage", cat: "vehicle" }, rules), ["garage_track", "rc_f1_brick"]);
  assert.deepEqual(vehicleSubs({ name: "Something", cat: "vehicle" }, rules), ["rc_f1_brick"], "a vehicle that matches nothing goes to the car theme");
  assert.deepEqual(vehicleSubs({ name: "A plush bunny", cat: "doll_plush" }, rules), []);
});

test("search: synonyms in Chinese, English and Japanese; every word must match; one typo in a Latin word", () => {
  const lookup = synonymLookup(data.synonyms);
  const hw = searchText({ name: "Hot Wheels City Ultimate T-Rex Transporter", brand: "Mattel", brandNorm: "Mattel", catLabel: "Top 20", year: 2023, honor: "Top 20", note: "" }, { name: "英國 DreamToys", region: "英國" }, { label: "車輛" });
  const ask = (q) => matchesQuery(hw, expandQuery(q, lookup).words);
  assert.ok(ask("風火輪"));
  assert.ok(ask("ホットウィール"));
  assert.ok(ask("hotwheels 2023"));
  assert.ok(ask("transportr"), "one letter missing");
  assert.ok(!ask("風火輪 樂高"));
  assert.ok(expandQuery("風火輪", lookup).notes[0].alts.includes("hot wheels"));
  assert.equal(editDistance1("abcd", "abce"), 1);
  assert.equal(editDistance1("abcd", "wxyz"), 2);
});

test("address: only the chosen filters; unknown values are ignored; round trip", () => {
  const known = { awards: ["toty", "japan"], years: ["2026", "classic"], cats: ["vehicle"], brands: new Set(["LEGO"]), ids: new Set(["toy-1"]) };
  const s = parseSurveyState("?q=lego&award=japan&year=classic&cat=nope&brand=LEGO&tier=winner&veh=train&pic=1&view=group&page=3&item=toy-1", known);
  assert.deepEqual(s, { q: "lego", award: "japan", year: "classic", cat: "", brand: "LEGO", tier: "winner", veh: "train", pic: "1", view: "group", page: 3, item: "toy-1" });
  const href = surveyHref("/zh/toy-survey/", s);
  assert.equal(href, "/zh/toy-survey/?q=lego&award=japan&year=classic&brand=LEGO&tier=winner&veh=train&pic=1&view=group&page=3&item=toy-1");
  assert.deepEqual(parseSurveyState(href.split("?")[1], known), s);
  assert.equal(surveyHref("/zh/toy-survey/", emptyState(), "#catalog"), "/zh/toy-survey/#catalog");
  const odd = parseSurveyState("?view=x&page=-1&tier=gold&pic=yes&item=nope", known);
  assert.deepEqual([odd.view, odd.pic, odd.item, odd.page], ["wall", "", "", 1], "the card wall is the default view; an unknown toy opens nothing");
});

test("browsing by picture: the wall puts pictures first, the picture filter, shelves take turns between awards, related toys", () => {
  const pic = { src: "x.webp", w: 1, h: 1, source: "" };
  const toy = (id, award, year, tier, more = {}) => ({ id, award, year, tier, cat: "game", brandNorm: "B", veh: [], ...more });
  const items = catalogOrder([
    toy("t1", "toty", 2026, "finalist"),
    toy("t2", "toty", 2025, "winner", { pic }),
    toy("t3", "toty", 2026, "finalist", { pic }),
    toy("j1", "japan", 2024, "finalist", { pic, brandNorm: "C" }),
    toy("j2", "japan", 2026, "winner", { pic, brandNorm: "C", cat: "stem" }),
    toy("j3", "japan", 2026, "finalist", { brandNorm: "C" }),
  ]);
  const wall = surveyView(items, emptyState(), new Map());
  assert.deepEqual(wall.items.map((it) => it.id), ["t3", "t2", "j2", "j1", "t1", "j3"], "pictures first, each half in catalog order");
  assert.equal(wall.counts.pic["1"], 4);
  assert.deepEqual(surveyView(items, { ...emptyState(), view: "group" }, new Map()).items.map((it) => it.id), ["t1", "t3", "t2", "j2", "j3", "j1"]);
  const only = surveyView(items, { ...emptyState(), pic: "1", award: "japan" }, new Map());
  assert.deepEqual(only.items.map((it) => it.id), ["j2", "j1"]);
  assert.equal(only.counts.award.toty, 2, "counts of the other filters follow the picture filter");
  assert.deepEqual(shelfPick(items).map((it) => it.id), ["t2", "j2", "t3", "j1", "t1", "j3"], "pictures first, then winners, then newest, one award after the other; the ones without a picture last");
  assert.equal(shelfPick(items, 3).length, 3);
  assert.deepEqual(luckyPick(items, 2, () => 0).map((it) => it.id).length, 2);
  assert.equal(luckyPick(items, 10, () => 0.5).length, 6, "the random row draws from every toy, with or without a picture");
  const rel = relatedTo(items.find((it) => it.id === "t1"), items);
  assert.deepEqual(rel.brand.map((it) => it.id), ["t3", "t2"], "same brand, pictures first, not itself");
  assert.deepEqual(rel.peers.map((it) => it.id), ["j3"], "same category and year from other brands");
});

test("catalog: award order, newest year first, classics last; counts follow the other filters; paging; groups", () => {
  const items = catalogOrder([
    { id: "a", award: "japan", year: 2020, tier: "winner", cat: "vehicle", brandNorm: "X", veh: ["train"] },
    { id: "b", award: "toty", year: 2019, tier: "finalist", cat: "game", brandNorm: "Y", veh: [] },
    { id: "c", award: "toty", year: 2021, tier: "winner", cat: "vehicle", brandNorm: "X", veh: ["rc_f1_brick"] },
    { id: "d", award: "oppenheim", year: 0, tier: "classic", cat: "game", brandNorm: "Y", veh: [] },
    { id: "e", award: "oppenheim", year: 2016, tier: "winner", cat: "game", brandNorm: "Y", veh: [] },
  ]);
  assert.deepEqual(items.map((it) => it.id), ["c", "b", "a", "e", "d"]);
  const lookup = new Map();
  const v = surveyView(items, { ...emptyState(), tier: "winner" }, lookup, 2);
  assert.equal(v.matched, 3);
  assert.deepEqual(v.items.map((it) => it.id), ["c", "a"]);
  assert.equal(v.pages, 2);
  assert.deepEqual(v.counts.tier, { "": 5, winner: 3, finalist: 1, classic: 1 }, "the tier counts ignore the tier filter itself");
  assert.deepEqual(v.counts.award, { "": 3, toty: 1, japan: 1, oppenheim: 1 });
  assert.deepEqual(v.counts.veh, { "": 3, all: 2, train: 1, rc_f1_brick: 1 });
  const veh = surveyView(items, { ...emptyState(), veh: "all", page: 9 }, lookup, 2);
  assert.deepEqual([veh.matched, veh.page], [2, 1]);
  assert.deepEqual(groupByAwardYear(items).map((g) => `${g.award}-${g.year}`), ["toty-2021", "toty-2019", "japan-2020", "oppenheim-2016", "oppenheim-0"]);
});

test("charts: bubbles do not overlap and stay inside; sankey bands add up to the nodes", () => {
  const nodes = bubbleLayout(data.categories.map((c) => ({ id: c.id, count: data.items.filter((it) => it.cat === c.id).length })), { w: 420, h: 420 });
  for (const n of nodes) assert.ok(n.x - n.r >= 0 && n.x + n.r <= 420 && n.y - n.r >= 0 && n.y + n.r <= 420, n.id);
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) assert.ok(Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y) >= nodes[i].r + nodes[j].r - 1);
  assert.deepEqual(bubbleLayout([{ id: "a", count: 5 }, { id: "b", count: 3 }]), bubbleLayout([{ id: "a", count: 5 }, { id: "b", count: 3 }]), "the same picture every time");
  const items = data.items;
  const { nodes: sn, links } = sankeyLayout(items, [{ key: "award", ids: ["toty", "dreamtoys", "japan", "germany", "oppenheim", "sweden"] }, { key: "cat", ids: data.categories.map((c) => c.id) }, { key: "tier", ids: ["winner", "finalist", "classic"] }]);
  const sum = (col) => links.filter((l) => l.col === col).reduce((a, l) => a + l.count, 0);
  assert.equal(sum(0), items.length);
  assert.equal(sum(1), items.length);
  assert.equal(sn.filter((n) => n.col === 2).reduce((a, n) => a + n.count, 0), items.length);
  for (const n of sn) assert.ok(n.y >= 0 && n.y + n.h <= 520 + 0.5, `${n.id} inside`);
});

test("owned marks: a post must be published in the language; a series links to its tag", () => {
  const ids = new Set(["x-1", "x-2", "x-3"]);
  const posts = [{ section: "toys", slug: "car", title: "車", tags: ["Beyblade X"] }];
  const marks = ownedMarks([{ id: "x-1", post: "toys/car" }, { id: "x-2", post: "toys/gone" }, { id: "x-3", tag: "Beyblade X", kind: "series" }, { id: "nope", post: "toys/car" }], { ids, posts, lang: "zh" });
  assert.deepEqual([...marks.keys()], ["x-1", "x-3"]);
  assert.equal(marks.get("x-1").href, "/zh/toys/car/");
  assert.equal(marks.get("x-3").href, "/zh/tags/?tag=Beyblade%20X");
  assert.deepEqual(ownedProblems([{ id: "x-1" }, { id: "x-1", post: "a" }, { id: "q", tag: "t" }], ids), ['owned.json: x-1 needs "post" or "tag"', "owned.json: x-1 is listed twice", "owned.json: unknown item id q"]);
  assert.equal(plainLabel("🏆 大賞"), "大賞");
  assert.equal(plainLabel("⭐ 藍籌經典"), "藍籌經典");
  assert.equal(plainLabel("Top 15"), "Top 15");
});

test("page: zh only, a picture only when its file is there, the data file holds every item", () => {
  const withPics = { ...data, images: { [data.items[0].id]: { file: `${data.items[0].id}.webp`, w: 480, h: 480, source: "https://example.org/a" }, [data.items[1].id]: { file: `${data.items[1].id}.webp`, w: 480, h: 480 } } };
  const here = new Set([pictureUrl(`${data.items[0].id}.webp`)]);
  const page = buildSurvey(site.toySurvey, withPics, { lang: "zh", fileExists: (u) => here.has(u) });
  assert.equal(page.path, "/zh/toy-survey/");
  const first = page.items.find((it) => it.id === data.items[0].id);
  const second = page.items.find((it) => it.id === data.items[1].id);
  assert.deepEqual(first.pic, { src: `/media/survey/${data.items[0].id}.webp`, w: 480, h: 480, source: "https://example.org/a" });
  assert.equal(second.pic, undefined, "named in the manifest but not on disk: a tile");
  assert.equal(JSON.parse(page.dataText).items.length, 2222);
  assert.match(page.dataHref, /^\/toy-survey\/data\.[0-9a-f]{10}\.json$/);
  assert.equal(buildSurvey(site.toySurvey, data, { lang: "en" }), null);
  assert.equal(buildSurvey(site.toySurvey, null, { lang: "zh" }), null);
});

test("routes: one survey page in zh, with its share description and data file, and the T-Rex mark when the toy is published", () => {
  const toy = { section: "toys", lang: "zh", slug: "hot-wheels-city-ultimate-t-rex-transporter", title: "風火輪 City 終極霸王龍運輸車", date: "2026-11-27", tags: ["Hot Wheels"], owner: "son", html: "" };
  const routes = buildRoutes(buildModel([toy], ["zh", "en"], site.sections), {}, { langs: ["zh", "en"] });
  const sv = routes.filter((r) => r.kind === "survey");
  assert.deepEqual(sv.map((r) => r.path), ["/zh/toy-survey/", "/zh/toy-survey/catalog/", "/zh/toy-survey/stats/", "/zh/toy-survey/sources/"], "one route per page of the survey");
  assert.deepEqual(sv.map((r) => r.props.view), ["explore", "catalog", "stats", "sources"]);
  assert.equal(sv[0].props.catalogPath, "/zh/toy-survey/catalog/");
  assert.deepEqual(sv[0].alternates, []);
  assert.match(sv[0].description, /2222/);
  assert.equal(sv[0].surveyData.href, sv[0].props.dataHref);
  assert.equal(sv[0].props.dataText, undefined, "the data text is written as a file, not passed to the page");
  const marked = sv[0].props.items.filter((it) => it.own).map((it) => it.id);
  assert.deepEqual(marked.sort(), ["dreamtoys-2023-hot-wheels-ultimate-t-rex-transporter", "toty-2023-hot-wheels-ultimate-t-rex-transporter"]);
  assert.ok(!readFileSync("src/survey-core.mjs", "utf8").includes("ageBand"), "no guessed ages");
});

test("lookup links: pictures, video and a shop search of the award's country", async () => {
  const { lookupLinks } = await import("../src/survey-core.mjs");
  const jp = lookupLinks({ award: "japan", name: "プラレール A&B", brand: "タカラトミー" });
  assert.ok(jp.shop.startsWith("https://www.amazon.co.jp/s?k="));
  assert.ok(jp.shop.includes(encodeURIComponent("プラレール A&B")));
  assert.ok(jp.video.includes(encodeURIComponent("開封 レビュー")));
  assert.ok(jp.images.includes("udm=2") && jp.images.includes(encodeURIComponent("タカラトミー")));
  assert.equal(lookupLinks({ award: "sweden", name: "x" }).shopName, "amazon.se");
  assert.ok(lookupLinks({ award: "nope", name: "x" }).shop.includes("amazon.com"));
});
