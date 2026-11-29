// Polite HTTP for the picture fetcher: honest User-Agent, robots.txt, a minimum gap per host, a few retries with backoff,
// and a hard stop per host on 401/403/429 or a captcha / bot wall. A stopped host goes into the cooldown file with the reason,
// and every later run skips it until the cooldown ends. Pages and files are cached on disk by URL, so a rerun asks nobody.
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

export const UA = "chungyichi-picture-fetcher/2.0 (personal non-commercial site; obeys robots.txt; about 1 request per second per host)";
const UA_TOKEN = "chungyichi-picture-fetcher";
export const DEFAULT_CACHE = process.env.IMG_CACHE || join(homedir(), "sites/blog-originals/.img-cache");
const BLOCK_STATUSES = new Set([401, 403, 429]);
// what bot walls say (Cloudflare, Incapsula/Imperva, DataDome, PerimeterX, Akamai, Amazon's robot check)
export const BOT_WALL_RE =
  /captcha|cf-chl-|challenge-platform|Attention Required|Access Denied|are you a robot|px-captcha|distil_r_captcha|Incapsula|Request unsuccessful|Pardon Our Interruption|Just a moment\.\.\.|enable JS and disable any ad blocker|Robot Check|api-services-support@amazon\.com/i;

// ---------------------------------------------------------------- robots.txt (RFC 9309, the parts that matter here)

export function parseRobots(text) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) groups.push((cur = { agents: [], rules: [], delay: 0 }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow" || key === "disallow") cur.rules.push({ allow: key === "allow", path: val });
    if (key === "crawl-delay") cur.delay = Number(val) || 0;
  }
  const pick = groups.find((g) => g.agents.some((a) => a !== "*" && UA_TOKEN.includes(a))) || groups.find((g) => g.agents.includes("*"));
  return pick ? { rules: pick.rules.filter((r) => r.path), delay: pick.delay } : { rules: [], delay: 0 };
}

/** Longest matching rule wins; Allow wins a tie. */
export function robotsAllows(robots, pathAndQuery) {
  let best = null;
  for (const r of robots.rules) {
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(pathAndQuery) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

const DISALLOW_ALL = { rules: [{ allow: false, path: "/" }], delay: 0 };

/**
 * What a robots.txt answer means (RFC 9309 section 2.3.1, the owner's decision of 2026-11-29):
 *   2xx           the rules in it (an HTML bot wall instead of a robots.txt stops the host; other HTML = no rules)
 *   429           "slow down": the host is stopped like a 429 on any page
 *   other 4xx     the file is "unavailable": no restrictions (S3 and CDNs answer 403 for a missing robots.txt)
 *   5xx, timeout  "unreachable": everything disallowed for this run (not cached, asked again next run)
 * A 401/403/429 or captcha on an actual page or picture still stops the host (see get()).
 * @returns {{ robots: object, stop?: string, transient?: boolean }}
 */
export function robotsFromResponse(status, text = "") {
  if (status >= 200 && status < 300) {
    if (/<html/i.test(text)) return BOT_WALL_RE.test(text) ? { robots: DISALLOW_ALL, stop: "bot wall instead of robots.txt" } : { robots: parseRobots("") };
    return { robots: parseRobots(text) };
  }
  if (status === 429) return { robots: DISALLOW_ALL, stop: "robots.txt answered 429" };
  if (status >= 400 && status < 500) return { robots: parseRobots("") };
  return { robots: DISALLOW_ALL, transient: true };
}

// ---------------------------------------------------------------- client

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
function writeJsonAtomic(f, v) {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f + ".tmp", JSON.stringify(v, null, 1));
  renameSync(f + ".tmp", f);
}

/**
 * @param {{ cacheDir?: string, minGapMs?: number, cooldownDays?: number, fetchImpl?: typeof fetch, log?: (...a:any[]) => void, now?: () => number }} opts
 */
export function createClient(opts = {}) {
  const cacheDir = opts.cacheDir || DEFAULT_CACHE;
  const minGap = opts.minGapMs ?? 1100;
  const cooldownDays = opts.cooldownDays ?? 30;
  const doFetch = opts.fetchImpl || fetch;
  const log = opts.log || (() => {});
  const now = opts.now || Date.now;
  const cooldownFile = join(cacheDir, "cooldown.json");
  const cooldown = readJson(cooldownFile, {});
  const stats = {}; // host -> { requests, errors }
  const robotsByOrigin = new Map();
  const lastHit = new Map(), queue = new Map(), crawlDelay = new Map();

  const st = (h) => (stats[h] ||= { requests: 0, errors: 0 });
  function blocked(host) {
    const c = cooldown[host];
    if (!c) return null;
    if (c.until && Date.parse(c.until) < now()) return null;
    return c.reason;
  }
  function block(host, reason) {
    cooldown[host] = { reason, since: new Date(now()).toISOString(), until: new Date(now() + cooldownDays * 864e5).toISOString() };
    writeJsonAtomic(cooldownFile, cooldown);
    log("BLOCKED", host, reason);
  }
  /** a URL that names a stopped host in a parameter (a resizer or proxy in front of it) is not fetched either */
  function viaBlocked(url) {
    let s = String(url);
    try { s = decodeURIComponent(s); } catch {}
    return Object.keys(cooldown).some((h) => blocked(h) && s.includes(h));
  }

  function slot(host, fn) {
    const prev = queue.get(host) || Promise.resolve();
    const next = prev.then(async () => {
      const gap = Math.max(minGap, (crawlDelay.get(host) || 0) * 1000);
      const wait = (lastHit.get(host) || 0) + gap - now();
      if (wait > 0) await sleep(wait);
      try { return await fn(); } finally { lastHit.set(host, now()); }
    });
    queue.set(host, next.catch(() => {}));
    return next;
  }

  async function robotsFor(origin) {
    if (robotsByOrigin.has(origin)) return robotsByOrigin.get(origin);
    const host = new URL(origin).host;
    const cfile = join(cacheDir, "robots", createHash("sha1").update(origin).digest("hex"));
    let robots = null;
    const cached = readJson(cfile, null);
    if (cached && now() - cached.at < 7 * 864e5) robots = cached.robots;
    if (!robots) {
      let status = 0, text = "";
      try {
        const res = await slot(host, () => doFetch(origin + "/robots.txt", { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) }));
        st(host).requests++;
        status = res.status;
        text = res.ok ? await res.text() : "";
      } catch {
        status = 0; // network error / timeout
      }
      const v = robotsFromResponse(status, text);
      if (v.stop) block(host, v.stop);
      robots = v.robots;
      // an unreachable robots.txt is retried in the next run, a real answer is kept a week
      if (!v.transient) {
        mkdirSync(dirname(cfile), { recursive: true });
        writeFileSync(cfile, JSON.stringify({ at: now(), robots }));
      }
    }
    if (robots.delay) crawlDelay.set(host, Math.min(robots.delay, 30));
    robotsByOrigin.set(origin, robots);
    return robots;
  }

  const cachePath = (kind, url) => {
    const key = createHash("sha1").update(kind + " " + url).digest("hex");
    return join(cacheDir, kind === "bytes" ? "files" : "pages", key.slice(0, 2), key);
  };
  const parse = (kind, body) => (kind === "json" ? (() => { try { return JSON.parse(body); } catch { return null; } })() : body);

  /**
   * GET one URL. kind "text" | "json" | "bytes". Returns { ok, status, url, body, type?, why? }.
   * cache: false for lists with expiring links; the cache never holds blocked answers.
   */
  async function get(url, { kind = "text", cache = true, headers = {} } = {}) {
    let u;
    try { u = new URL(url); } catch { return { ok: false, why: "bad url" }; }
    if (!/^https?:$/.test(u.protocol)) return { ok: false, why: "bad scheme" };
    const host = u.host;
    if (blocked(host)) return { ok: false, why: "host stopped: " + blocked(host) };
    if (viaBlocked(url)) return { ok: false, why: "goes through a stopped host" };
    const cfile = cachePath(kind, url);
    if (cache && existsSync(cfile)) {
      if (kind === "bytes") {
        const metaInfo = readJson(cfile + ".json", {});
        return { ok: true, status: 200, url: metaInfo.url || url, type: metaInfo.type || "", body: readFileSync(cfile), cached: true };
      }
      const c = readJson(cfile, null);
      if (c) return { ok: c.status >= 200 && c.status < 300, status: c.status, url: c.url, body: parse(kind, c.body), cached: true };
    }
    const robots = await robotsFor(u.origin);
    if (blocked(host)) return { ok: false, why: "host stopped: " + blocked(host) };
    if (!robotsAllows(robots, u.pathname + u.search)) return { ok: false, why: "robots.txt disallows" };
    const accept = kind === "json" ? "application/json" : kind === "bytes" ? "image/avif,image/webp,image/*,*/*;q=0.5" : "text/html,application/xhtml+xml,*/*;q=0.8";
    for (let attempt = 0; attempt < 3; attempt++) {
      let res;
      try {
        res = await slot(host, () => doFetch(url, { headers: { "user-agent": UA, accept, ...headers }, redirect: "follow", signal: AbortSignal.timeout(30000) }));
      } catch (e) {
        st(host).errors++;
        if (attempt === 2) return { ok: false, why: "network: " + (e.cause?.code || e.name) };
        await sleep(3000 * 2 ** attempt);
        continue;
      }
      st(host).requests++;
      const finalHost = new URL(res.url || url).host;
      if (BLOCK_STATUSES.has(res.status)) {
        block(finalHost, `HTTP ${res.status} on ${new URL(res.url || url).pathname.slice(0, 80)}`);
        return { ok: false, status: res.status, why: "blocked" };
      }
      if (res.status >= 500 && attempt < 2) {
        await sleep(4000 * 2 ** attempt);
        continue;
      }
      const type = res.headers.get("content-type") || "";
      if (kind === "bytes") {
        if (!res.ok) return { ok: false, status: res.status, why: "HTTP " + res.status };
        const buf = Buffer.from(await res.arrayBuffer());
        if (/text\/html/.test(type) && BOT_WALL_RE.test(buf.toString("utf8", 0, 6000))) {
          block(finalHost, "bot wall instead of a file");
          return { ok: false, why: "blocked" };
        }
        if (cache) {
          mkdirSync(dirname(cfile), { recursive: true });
          writeFileSync(cfile, buf);
          writeFileSync(cfile + ".json", JSON.stringify({ url: res.url || url, type }));
        }
        return { ok: true, status: res.status, url: res.url || url, type, body: buf };
      }
      const body = await res.text();
      // a short page full of bot-wall words, without any product data, is a refusal
      if ((res.status === 503 || res.ok) && body.length < 30000 && BOT_WALL_RE.test(body) && !/<meta[^>]+og:image/i.test(body)) {
        block(finalHost, "captcha / bot wall");
        return { ok: false, why: "blocked" };
      }
      if (cache && (res.ok || res.status === 404 || res.status === 410)) {
        mkdirSync(dirname(cfile), { recursive: true });
        writeFileSync(cfile, JSON.stringify({ status: res.status, url: res.url || url, body }));
      }
      return { ok: res.ok, status: res.status, url: res.url || url, type, body: parse(kind, body) };
    }
    return { ok: false, why: "retries exhausted" };
  }

  return { get, blocked, block, viaBlocked, cooldown, stats, cacheDir };
}
