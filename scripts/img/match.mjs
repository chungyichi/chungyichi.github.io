// Is this page about that product? Token overlap between the product name and a page title / caption.
// Latin words (accents folded, plural s dropped, filler words ignored) and CJK character pairs, so Japanese names compare too.
const STOP = new Set(("the a an and or of with by for in on to from new set kit toy toys game games edition playset play pack inc ltd llc co " +
  "corp company products product international north america uk de mit und der die das von för och med till en ett").split(" "));
const CJK_RE = /[぀-ヿ㐀-鿿豈-﫿ｦ-ﾟ]+/g;

export function tokens(text) {
  let s = String(text || "").normalize("NFKC").toLowerCase()
    .replace(/[™®©]/g, " ").replace(/&#8211;|&#8217;|&amp;|&#038;/g, " ").replace(/['’`]/g, "");
  const out = new Set();
  for (const run of s.match(CJK_RE) || []) {
    const chars = [...run].filter((c) => c !== "ー" && c !== "・");
    if (chars.length === 1) out.add(chars[0]);
    for (let i = 0; i + 1 < chars.length; i++) out.add(chars[i] + chars[i + 1]);
  }
  s = s.replace(CJK_RE, " ").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  for (let w of s.split(/[^a-z0-9]+/)) {
    if (!w || STOP.has(w)) continue;
    if (w.length > 4 && w.endsWith("s") && !/\d/.test(w)) w = w.slice(0, -1);
    if (w.length < 2 && !/\d/.test(w)) continue;
    out.add(w);
  }
  return out;
}

/**
 * 0..1: mostly how much of the product name the text covers, a little for a tight title,
 * minus 0.15 when both carry numbers and none agree (Toy Story 4 vs 5, set 31387 vs 31388).
 */
export function matchScore(name, text) {
  const N = tokens(name), T = tokens(text);
  if (!N.size || !T.size) return 0;
  let hit = 0;
  for (const t of N) if (T.has(t)) hit++;
  const recall = hit / N.size, precision = hit / T.size;
  let score = 0.85 * recall + 0.15 * Math.min(1, precision * 1.3);
  const nNums = [...N].filter((t) => /^\d+$/.test(t) && t.length < 6);
  const tNums = [...T].filter((t) => /^\d+$/.test(t) && t.length < 6);
  if (nNums.length && tNums.length && !nNums.some((n) => T.has(n))) score -= 0.15;
  return Math.max(0, Math.min(1, +score.toFixed(3)));
}

/** Search words: the name without bracketed notes and trademark signs. */
export const searchQuery = (name, max = 80) => String(name).replace(/\([^)]*\)|（[^）]*）/g, " ").replace(/[™®©]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
