// The toy survey (玩具調查): the rules of the catalog, its statistics and the chart layouts. Pure (no DOM, no disk), shared by the build
// (scripts/routes.mjs renders the first page and every chart), the browser (src/survey-client.tsx filters and pages) and the tests.
// The data is the owner's compilation of six toy awards (data/toy-survey/, written by scripts/survey-extract.mjs). Nothing here guesses facts:
// the only derived thing is the vehicle rule below, which is the owner's own regex rule, shown on the page as a rule.

export const SURVEY_PER_PAGE = 48;
export const AWARD_IDS = ["toty", "dreamtoys", "japan", "germany", "oppenheim", "sweden"];
export const TIERS = [
  { id: "winner", label: "最高榮譽／得獎" },
  { id: "finalist", label: "優秀賞／入圍" },
  { id: "classic", label: "藍籌經典" },
];
/** The vehicle themes of the owner's app (its chips, without the emoji), in its order. `rule` names the regex of data/toy-survey/vehicle-rules.json. */
export const VEHICLE_SUBS = [
  { id: "garage_track", label: "車庫／賽道／滑道", rule: "VEH_GARAGE_RE" },
  { id: "train", label: "火車／鐵道／新幹線", rule: "VEH_TRAIN_RE" },
  { id: "rescue_truck", label: "救援車／卡車／工程車", rule: "VEH_TRUCK_RE" },
  { id: "rc_f1_brick", label: "遙控車／F1／積木車", rule: "VEH_CAR_RC_RE" },
];
export const VIEWS = ["wall", "group"];
/** The survey's pages: the first is at the survey's own address, the others under it (scripts/routes.mjs makes one route each). */
export const SURVEY_PAGES = [
  { id: "explore", slug: "", label: "逛逛" },
  { id: "catalog", slug: "catalog/", label: "目錄" },
  { id: "stats", slug: "stats/", label: "統計與圖表" },
  { id: "sources", slug: "sources/", label: "獎項與來源" },
];
/** Year 0 is an award without a year (Oppenheim Blue Chip Classic); in the address it is year=classic. */
// Where to look an item up (the owner's survey needs these on every card): pictures, videos, a shop search.
// Only links the reader opens; nothing here is fetched by the site. Shop and video wording follow the award's country.
export const LOOKUP_BY_AWARD = {
  toty: { shop: "www.amazon.com", video: "toy review" },
  dreamtoys: { shop: "www.amazon.co.uk", video: "toy review" },
  japan: { shop: "www.amazon.co.jp", video: "開封 レビュー" },
  germany: { shop: "www.amazon.de", video: "review" },
  oppenheim: { shop: "www.amazon.com", video: "toy review" },
  sweden: { shop: "www.amazon.se", video: "toy review" },
};
export function lookupLinks(item) {
  const where = LOOKUP_BY_AWARD[item.award] ?? LOOKUP_BY_AWARD.toty;
  const q = encodeURIComponent;
  return {
    images: `https://www.google.com/search?udm=2&q=${q(`${item.name} ${item.brand ?? ""}`.trim())}`,
    video: `https://www.youtube.com/results?search_query=${q(`${item.name} ${where.video}`)}`,
    shop: `https://${where.shop}/s?k=${q(item.name)}`,
    shopName: where.shop.replace(/^www\./, ""),
  };
}

export const CLASSIC_YEAR = "classic";
export const yearLabel = (year) => (year === 0 ? "藍籌經典" : String(year));
const yearKey = (year) => (year === 0 ? CLASSIC_YEAR : String(year));

// ---------------------------------------------------------------- vehicles

/** The four regexes from their JSON form ({ source, flags }). */
export function compileVehicleRules(rules) {
  return Object.fromEntries(VEHICLE_SUBS.map((sub) => [sub.id, new RegExp(rules[sub.rule].source, rules[sub.rule].flags)]));
}
/**
 * The owner's rule, unchanged: an item is a vehicle when its category is `vehicle` or its NAME matches one of the four patterns.
 * Its themes are the patterns that match; a vehicle that matches none is put under 遙控車／F1／積木車 (as the app does).
 */
export function vehicleSubs(item, compiled) {
  const hits = VEHICLE_SUBS.filter((sub) => compiled[sub.id].test(item.name || "")).map((sub) => sub.id);
  if (item.cat !== "vehicle" && hits.length === 0) return [];
  return hits.length ? hits : ["rc_f1_brick"];
}

// ---------------------------------------------------------------- search

/** As the app: NFKC, Latin accents dropped, lower case. */
export const normText = (str) =>
  String(str ?? "")
    .normalize("NFKC")
    .replace(/[À-ɏ]/g, (c) => c.normalize("NFD").replace(/[̀-ͯ]/g, ""))
    .toLowerCase();
const squeeze = (s) => s.replace(/[\s\-_.'’]/g, "");

/** term -> every term of its synonym groups (the owner's SYNONYM_GROUPS: Chinese, English, Japanese, German, Swedish names of the same thing). */
export function synonymLookup(groups) {
  const lookup = new Map();
  for (const group of groups) {
    const terms = group.map(normText);
    for (const term of terms) {
      if (!lookup.has(term)) lookup.set(term, new Set());
      for (const other of terms) lookup.get(term).add(other);
    }
  }
  return lookup;
}

/**
 * The words of a query, each with its alternatives: the word, the word without spaces and dashes, and the synonyms of a group that holds it
 * (exactly, else partly: a word inside a term or a term inside the word, from 2 characters). `notes` lists what was added, for the hint line.
 */
export function expandQuery(raw, lookup) {
  const clean = normText(raw).trim();
  if (!clean) return { words: [], notes: [] };
  const words = [];
  const notes = [];
  for (const tok of clean.split(/\s+/)) {
    const alts = new Set([tok]);
    const compact = squeeze(tok);
    if (compact.length >= 2) alts.add(compact);
    if (lookup.has(tok)) for (const t of lookup.get(tok)) alts.add(t);
    else {
      for (const [term, set] of lookup) {
        if ((tok.length >= 2 && term.includes(tok)) || (term.length >= 2 && tok.includes(term))) for (const t of set) alts.add(t);
      }
    }
    const list = [...alts];
    if (list.length > 1) notes.push({ word: tok, alts: list.filter((x) => x !== tok && x !== compact).slice(0, 6) });
    words.push({ word: tok, compact, alts: list });
  }
  return { words, notes };
}

/** One edit (insert, delete or change) at most? 2 means "more". */
export function editDistance1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      if (++edits > 1) return 2;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits;
}

/** The searchable text of an item: name, brand (as written and normalized), category, year, award, region, honour, note. */
export function searchText(item, award, category) {
  const blob = normText(
    [item.name, item.brand, item.brandNorm, item.catLabel, category?.label ?? "", item.year || "classic 經典", award?.name ?? "", award?.region ?? "", item.honor, item.note].join(" "),
  );
  return { blob, compact: squeeze(blob), words: blob.split(/[^a-z0-9]+/).filter((w) => w.length >= 4) };
}

/** Does the text hold one alternative of the word? Latin words of 4+ letters also match a word one typo away. */
export function matchesWord(text, word) {
  for (const alt of word.alts) {
    if (text.blob.includes(alt)) return true;
    const c = squeeze(alt);
    if (c.length >= 3 && text.compact.includes(c)) return true;
  }
  if (/^[a-z0-9]{4,}$/.test(word.compact)) for (const w of text.words) if (editDistance1(word.compact, w) <= 1) return true;
  return false;
}
export const matchesQuery = (text, words) => words.every((word) => matchesWord(text, word));

// ---------------------------------------------------------------- state in the address

const FILTERS = ["award", "year", "cat", "brand", "tier", "veh", "pic"];
/** view: the card wall (pictures first) is the default, "group" is the list by award and year. pic "1": only toys with a picture. item: the toy whose sheet is open. */
export const emptyState = () => ({ q: "", award: "", year: "", cat: "", brand: "", tier: "", veh: "", pic: "", view: "wall", page: 1, item: "" });

/**
 * The state from ?q=&award=&year=&cat=&brand=&tier=&veh=&pic=&view=&page=&item=. A value the data does not have is ignored.
 * @param {URLSearchParams|string} search @param {{ awards: string[], years: string[], cats: string[], brands: Set<string>|string[] }} known
 */
export function parseSurveyState(search, known) {
  const p = typeof search === "string" ? new URLSearchParams(search) : search;
  const s = emptyState();
  const pick = (key, list) => {
    const v = (p.get(key) ?? "").trim();
    return v && (Array.isArray(list) ? list.includes(v) : list.has(v)) ? v : "";
  };
  s.q = (p.get("q") ?? "").slice(0, 100);
  s.award = pick("award", known.awards);
  s.year = pick("year", known.years);
  s.cat = pick("cat", known.cats);
  s.brand = pick("brand", known.brands);
  s.tier = pick("tier", TIERS.map((t) => t.id));
  s.veh = pick("veh", ["all", ...VEHICLE_SUBS.map((v) => v.id)]);
  s.pic = p.get("pic") === "1" ? "1" : "";
  s.view = pick("view", VIEWS) || "wall";
  s.item = known.ids ? pick("item", known.ids) : "";
  const page = p.get("page") ?? "";
  s.page = /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1;
  return s;
}
/** The address of a state: the path and only what is chosen (the default view and page 1 are left out). */
export function surveyHref(path, state, hash = "") {
  const p = new URLSearchParams();
  if (state.q?.trim()) p.set("q", state.q.trim());
  for (const key of FILTERS) if (state[key]) p.set(key, state[key]);
  if (state.view && state.view !== "wall") p.set("view", state.view);
  if (state.page > 1) p.set("page", String(state.page));
  if (state.item) p.set("item", state.item);
  const q = p.toString();
  return `${path}${q ? `?${q}` : ""}${hash}`;
}

// ---------------------------------------------------------------- filtering, counts, paging

/** The value of an item for a filter. veh is a list (an item can be in several themes). */
const valueOf = {
  award: (it) => it.award,
  year: (it) => yearKey(it.year),
  cat: (it) => it.cat,
  brand: (it) => it.brandNorm,
  tier: (it) => it.tier,
  pic: (it) => (it.pic ? "1" : "0"),
};
const passes = (it, key, want) => {
  if (!want) return true;
  if (key === "veh") return want === "all" ? it.veh.length > 0 : it.veh.includes(want);
  return valueOf[key](it) === want;
};

/** The catalog order: award (AWARD_IDS), newest year first (the year-less classics last), then the order of the owner's list. */
export function catalogOrder(items) {
  const rank = new Map(AWARD_IDS.map((id, i) => [id, i]));
  const y = (it) => (it.year === 0 ? -1 : it.year);
  return items
    .map((it, i) => [it, i])
    .sort(([a, i], [b, j]) => rank.get(a.award) - rank.get(b.award) || y(b) - y(a) || i - j)
    .map(([it]) => it);
}

/**
 * Everything the catalog shows for a state. `items` are in catalog order, each with `text` (searchText) and `veh` (vehicleSubs).
 * Each filter's counts follow the query and the OTHER filters, so a count is what a click on it would give.
 */
export function surveyView(items, state, lookup, perPage = SURVEY_PER_PAGE) {
  const { words, notes } = expandQuery(state.q, lookup);
  const found = words.length ? items.filter((it) => matchesQuery(it.text, words)) : items;
  const counts = Object.fromEntries(FILTERS.map((k) => [k, {}]));
  const matched = [];
  for (const it of found) {
    const fails = FILTERS.filter((k) => !passes(it, k, state[k]));
    if (fails.length === 0) matched.push(it);
    if (fails.length > 1) continue;
    for (const k of FILTERS) {
      if (fails.length === 1 && fails[0] !== k) continue;
      const bucket = counts[k];
      if (k === "veh") {
        if (it.veh.length) bucket.all = (bucket.all ?? 0) + 1;
        for (const v of it.veh) bucket[v] = (bucket[v] ?? 0) + 1;
      } else {
        const v = valueOf[k](it);
        bucket[v] = (bucket[v] ?? 0) + 1;
      }
      bucket[""] = (bucket[""] ?? 0) + 1;
    }
  }
  // the card wall shows the toys with a picture first (the order within each half stays the catalog order)
  if (state.view === "wall") matched.sort((a, b) => (b.pic ? 1 : 0) - (a.pic ? 1 : 0));
  const pages = Math.max(1, Math.ceil(matched.length / perPage));
  const page = Math.min(Math.max(1, state.page | 0), pages);
  return { total: items.length, matched: matched.length, counts, notes, page, pages, items: matched.slice((page - 1) * perPage, page * perPage) };
}

// ---------------------------------------------------------------- browsing by picture (shelves, the sheet's related toys)

/**
 * Up to n toys for a shelf: those with a picture first, then winners, then the newest, taken in turn from each award so one award does not
 * fill the row. A toy without a picture shows as a tile with its name, so an award with few pictures is still there.
 */
export function shelfPick(items, n = 16) {
  const byAward = new Map();
  const y = (it) => (it.year === 0 ? -1 : it.year);
  const sorted = [...items].sort((a, b) => (b.pic ? 1 : 0) - (a.pic ? 1 : 0) || (b.tier === "winner") - (a.tier === "winner") || y(b) - y(a));
  for (const it of sorted) byAward.set(it.award, [...(byAward.get(it.award) ?? []), it]);
  const rows = AWARD_IDS.map((id) => byAward.get(id) ?? []).filter((r) => r.length);
  const out = [];
  for (let i = 0; out.length < n && rows.some((r) => i < r.length); i++) for (const r of rows) if (i < r.length && out.length < n) out.push(r[i]);
  return out;
}

/** n toys out of all of them, with or without a picture, picked by `rand` (Math.random in the browser; a fixed function in the build and the tests). */
export function luckyPick(items, n = 14, rand = Math.random) {
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/** The toys shown under a toy's sheet: the same brand, and the same category in the same year (other awards too). Pictures first, never the toy itself. */
export function relatedTo(item, items, n = 12) {
  const picFirst = (list) => list.sort((a, b) => (b.pic ? 1 : 0) - (a.pic ? 1 : 0)).slice(0, n);
  const others = items.filter((it) => it.id !== item.id);
  return {
    brand: picFirst(others.filter((it) => it.brandNorm === item.brandNorm)),
    peers: picFirst(others.filter((it) => it.cat === item.cat && it.year === item.year && it.brandNorm !== item.brandNorm)),
  };
}

/** A list already in catalog order, grouped by award and year: [{ award, year, items }]. */
export function groupByAwardYear(items) {
  const groups = [];
  for (const it of items) {
    const last = groups[groups.length - 1];
    if (last && last.award === it.award && last.year === it.year) last.items.push(it);
    else groups.push({ award: it.award, year: it.year, items: [it] });
  }
  return groups;
}

// ---------------------------------------------------------------- statistics

/** [{ id, count }] most first (ties: first seen first). */
export function countBy(items, key) {
  const by = new Map();
  for (const it of items) {
    const k = key(it);
    by.set(k, (by.get(k) ?? 0) + 1);
  }
  return [...by].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
}

/** The years that occur, newest first, the year-less classics (0) last. */
export const yearsOf = (items) => [...new Set(items.map((it) => it.year))].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : b - a));

/** Items per year, split by award: [{ year, total, byAward: { toty: n, ... } }] newest first. */
export function perYear(items) {
  return yearsOf(items).map((year) => {
    const inYear = items.filter((it) => it.year === year);
    return { year, total: inYear.length, byAward: Object.fromEntries(AWARD_IDS.map((a) => [a, inYear.filter((it) => it.award === a).length])) };
  });
}

/** The award x year table of counts (the overview with links): rows per award, columns per year. */
export function awardYearTable(items) {
  const years = yearsOf(items);
  return { years, rows: AWARD_IDS.map((award) => ({ award, cells: years.map((year) => items.filter((it) => it.award === award && it.year === year).length) })) };
}

/** Brands with the most items (brandNorm), and for each the count per award: the brand x award relation. */
export function brandAwardMatrix(items, top = 20) {
  return countBy(items, (it) => it.brandNorm)
    .slice(0, top)
    .map(({ id, count }) => ({ brand: id, count, byAward: Object.fromEntries(AWARD_IDS.map((a) => [a, items.filter((it) => it.brandNorm === id && it.award === a).length])) }));
}

// ---------------------------------------------------------------- chart layouts

/**
 * Circles for groups ({ id, count }), area by count, packed by a fixed number of relaxation steps (the app's method; no randomness, so the
 * server and every reload draw the same picture). Returns the groups with x, y, r inside a w x h box.
 */
export function bubbleLayout(groups, { w = 420, h = 420, fill = 0.5, minR = 22, gap = 4, steps = 400 } = {}) {
  // the circles together cover `fill` of the box, so they have room to sit side by side
  const sum = Math.max(1, groups.reduce((a, g) => a + g.count, 0));
  const k = Math.sqrt((fill * w * h) / (Math.PI * sum));
  const cx = w / 2;
  const cy = h / 2;
  const nodes = groups.map((g, i) => {
    const angle = (i / groups.length) * Math.PI * 2;
    return { ...g, r: Math.max(minR, k * Math.sqrt(g.count)), x: cx + Math.cos(angle) * 80, y: cy + Math.sin(angle) * 80 };
  });
  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.x += (cx - a.x) * 0.01;
      a.y += (cy - a.y) * 0.01;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const min = a.r + b.r + gap;
        if (dist < min) {
          const push = (min - dist) / 2;
          a.x -= (dx / dist) * push;
          a.y -= (dy / dist) * push;
          b.x += (dx / dist) * push;
          b.y += (dy / dist) * push;
        }
      }
    }
    for (const n of nodes) {
      n.x = Math.max(n.r + 2, Math.min(w - n.r - 2, n.x));
      n.y = Math.max(n.r + 2, Math.min(h - n.r - 2, n.y));
    }
  }
  return nodes.map((n) => ({ ...n, x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10, r: Math.round(n.r * 10) / 10 }));
}

/**
 * A three-column flow: award -> category -> tier. Node height is its item count; each link is a band whose width is the number of items
 * that go that way. Columns are { key, ids, label } lists; returns nodes { col, id, x, y, h, count } and links { from, to, count, y0, y1, width }.
 */
export function sankeyLayout(items, columns, { w = 640, h = 520, nodeW = 12, pad = 8, top = 10 } = {}) {
  const usable = (col) => h - top * 2 - pad * (col.ids.length - 1);
  const total = items.length || 1;
  const scale = Math.min(...columns.map((col) => usable(col) / total));
  const nodes = [];
  const byKey = new Map();
  columns.forEach((col, c) => {
    const x = c === 0 ? 0 : c === columns.length - 1 ? w - nodeW : Math.round((w - nodeW) / 2);
    let y = top;
    for (const id of col.ids) {
      const count = items.filter((it) => it[col.key] === id).length;
      const node = { col: c, id, x, y, h: count * scale, count };
      nodes.push(node);
      byKey.set(`${c}:${id}`, { ...node, outY: y, inY: y });
      y += node.h + pad;
    }
  });
  const links = [];
  for (let c = 0; c < columns.length - 1; c++) {
    const [from, to] = [columns[c], columns[c + 1]];
    for (const a of from.ids) {
      for (const b of to.ids) {
        const count = items.filter((it) => it[from.key] === a && it[to.key] === b).length;
        if (!count) continue;
        const src = byKey.get(`${c}:${a}`);
        const dst = byKey.get(`${c + 1}:${b}`);
        const width = count * scale;
        links.push({ col: c, from: a, to: b, count, x0: src.x + nodeW, x1: dst.x, y0: src.outY + width / 2, y1: dst.inY + width / 2, width });
        src.outY += width;
        dst.inY += width;
      }
    }
  }
  const r = (v) => Math.round(v * 10) / 10;
  return {
    nodes: nodes.map((n) => ({ ...n, y: r(n.y), h: r(n.h) })),
    links: links.map((l) => ({ ...l, y0: r(l.y0), y1: r(l.y1), width: Math.max(0.6, r(l.width)) })),
  };
}
/** The SVG path of a sankey band (a cubic curve; drawn as a thick stroke). */
export const bandPath = (l) => {
  const mx = (l.x0 + l.x1) / 2;
  return `M${l.x0},${l.y0}C${mx},${l.y0} ${mx},${l.y1} ${l.x1},${l.y1}`;
};

// ---------------------------------------------------------------- the toys we have

/**
 * The 'in our toy library' marks: data/toy-survey/owned.json, a hand-checked list ({ id, post: "toys/<slug>" } for the same toy, or
 * { id, tag } for a series we have pieces of). A mark whose post is not published in this language, or whose id is unknown, is dropped.
 * @returns {Map<string, { href: string, kind: string, title: string }>}
 */
export function ownedMarks(owned, { ids, posts, lang }) {
  const marks = new Map();
  for (const m of owned ?? []) {
    if (!ids.has(m.id)) continue;
    if (m.post) {
      const [section, slug] = m.post.split("/");
      const post = posts.find((p) => p.section === section && p.slug === slug);
      if (post) marks.set(m.id, { href: `/${lang}/${section}/${slug}/`, kind: m.kind || "same", title: post.title });
    } else if (m.tag) {
      const has = posts.some((p) => (p.tags ?? []).includes(m.tag));
      if (has) marks.set(m.id, { href: `/${lang}/tags/?tag=${encodeURIComponent(m.tag)}`, kind: m.kind || "series", title: m.tag });
    }
  }
  return marks;
}

/** Problems of owned.json against the data (for npm run check): unknown ids, a mark with neither post nor tag, an id twice. */
export function ownedProblems(owned, ids) {
  const out = [];
  const seen = new Set();
  for (const m of owned ?? []) {
    if (!ids.has(m.id)) out.push(`owned.json: unknown item id ${m.id}`);
    if (!m.post && !m.tag) out.push(`owned.json: ${m.id} needs "post" or "tag"`);
    if (seen.has(m.id)) out.push(`owned.json: ${m.id} is listed twice`);
    seen.add(m.id);
  }
  return out;
}

/** Strip a leading emoji and space from a label of the owner's data ("🏆 大賞" -> "大賞"): the site shows words, not pictographs. */
export const plainLabel = (text) => String(text ?? "").replace(/^[\p{Extended_Pictographic}️‍\s]+/u, "").trim();
