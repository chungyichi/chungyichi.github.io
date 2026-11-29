// The picture fetcher (scripts/img/): politeness rules, matching, and every site adapter against recorded pages
// (test/fixtures/img/; the Amazon, BGG, Wikipedia and JSON-LD ones are hand-written in those sites' formats). No network.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, parseRobots, robotsAllows, robotsFromResponse } from "../scripts/img/http.mjs";
import { matchScore, tokens } from "../scripts/img/match.mjs";
import { adapterFor, amazon, bgg, generic, wikipedia } from "../scripts/img/adapters/index.mjs";
import { parseSearch, parseThing } from "../scripts/img/adapters/bgg.mjs";
import { asinOf } from "../scripts/img/adapters/amazon.mjs";
import { pickFromPage } from "../scripts/img/pick.mjs";
import { savePicture } from "../scripts/img/store.mjs";

const FIX = new URL("./fixtures/img/", import.meta.url);
const fixture = (f) => readFileSync(new URL(f, FIX), "utf8");
const page = (f, url) => ({ url, html: fixture(f) });

/** a fake network: { url: { status, body, type } }; counts requests per URL */
function fakeNet(routes) {
  const asked = {};
  const fetchImpl = async (url) => {
    asked[url] = (asked[url] || 0) + 1;
    const r = routes[url] || (url.endsWith("/robots.txt") ? { status: 404, body: "" } : { status: 404, body: "not found" });
    return new Response(r.body, { status: r.status, headers: { "content-type": r.type || "text/html" } });
  };
  return { fetchImpl, asked };
}
const tmpCache = () => mkdtempSync(join(tmpdir(), "img-test-"));

test("robots.txt: our group or *, longest rule wins, Allow wins a tie", () => {
  const r = parseRobots("User-agent: *\nDisallow: /search\nAllow: /search/ok\nDisallow: /*.pdf$\nCrawl-delay: 3\n\nUser-agent: OtherBot\nDisallow: /");
  assert.equal(r.delay, 3);
  assert.equal(robotsAllows(r, "/products/x"), true);
  assert.equal(robotsAllows(r, "/search?q=a"), false);
  assert.equal(robotsAllows(r, "/search/ok"), true);
  assert.equal(robotsAllows(r, "/a/b.pdf"), false);
  assert.equal(robotsAllows(parseRobots("User-agent: chungyichi-picture-fetcher\nDisallow: /\n\nUser-agent: *\nDisallow:"), "/x"), false);
});

test("robots.txt answers (RFC 9309): 4xx = no rules, 429 stops, 5xx/timeout = all disallowed for now", () => {
  assert.equal(robotsAllows(robotsFromResponse(403).robots, "/a.jpg"), true);
  assert.equal(robotsFromResponse(403).stop, undefined);
  assert.equal(robotsAllows(robotsFromResponse(404).robots, "/x"), true);
  assert.match(robotsFromResponse(429).stop, /429/);
  for (const s of [500, 503, 0]) {
    const v = robotsFromResponse(s);
    assert.equal(robotsAllows(v.robots, "/x"), false);
    assert.equal(v.transient, true);
    assert.equal(v.stop, undefined);
  }
  assert.match(robotsFromResponse(200, "<html><body>Request unsuccessful. Incapsula incident ID</body></html>").stop, /bot wall/);
  assert.equal(robotsAllows(robotsFromResponse(200, "User-agent: *\nDisallow: /p").robots, "/p/1"), false);
});

test("http: a 403 on robots.txt does not stop a CDN, a 403 on the picture itself does", async () => {
  const cacheDir = tmpCache();
  const net = fakeNet({
    "https://cdn.example/robots.txt": { status: 403, body: "AccessDenied" },
    "https://cdn.example/a.jpg": { status: 200, body: "x".repeat(3000), type: "image/jpeg" },
    "https://cdn.example/b.jpg": { status: 403, body: "AccessDenied" },
  });
  const c = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl });
  assert.equal((await c.get("https://cdn.example/a.jpg", { kind: "bytes" })).ok, true);
  assert.equal(c.blocked("cdn.example"), null);
  assert.equal((await c.get("https://cdn.example/b.jpg", { kind: "bytes" })).ok, false);
  assert.match(c.blocked("cdn.example"), /HTTP 403/);
  rmSync(cacheDir, { recursive: true });
});

test("matching: names, numbers, Japanese", () => {
  assert.ok(matchScore("LEGO Creator 3 in 1 Iconic Pirate Ship", "LEGO® Creator 3 in 1 Iconic Pirate Ship 31387 | LEGO") > 0.9);
  assert.ok(matchScore("Toy Story 5 Ultimate Buzz", "Toy Story 4 Ultimate Buzz") < matchScore("Toy Story 5 Ultimate Buzz", "Toy Story 5 Ultimate Buzz"));
  assert.ok(matchScore("Hot Wheels Ultimate Garage", "Barbie Dreamhouse") < 0.2);
  assert.ok(matchScore("すみっコぐらしパソコン", "「すみっコぐらしパソコン」が進化！") > 0.8);
  assert.ok(tokens("Pokémon Booster").has("pokemon"));
});

test("http: a 403 stops the host, writes the cooldown file, and the next run does not ask it again", async () => {
  const cacheDir = tmpCache();
  const net = fakeNet({ "https://shop.example/p/1": { status: 403, body: "Forbidden" } });
  const c = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl });
  const r = await c.get("https://shop.example/p/1");
  assert.equal(r.ok, false);
  assert.match(c.blocked("shop.example"), /HTTP 403/);
  const cd = JSON.parse(readFileSync(join(cacheDir, "cooldown.json"), "utf8"));
  assert.ok(cd["shop.example"].until > new Date().toISOString());
  const c2 = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl });
  const r2 = await c2.get("https://shop.example/p/2");
  assert.match(r2.why, /stopped/);
  assert.equal(net.asked["https://shop.example/p/2"], undefined);
  // after the cooldown the host may be asked again
  const later = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl, now: () => Date.now() + 40 * 864e5 });
  assert.equal(later.blocked("shop.example"), null);
  rmSync(cacheDir, { recursive: true });
});

test("http: a captcha page (Amazon's robot check) stops the host; a picture behind a resizer of a stopped host is refused", async () => {
  const cacheDir = tmpCache();
  const net = fakeNet({ "https://www.amazon.com/dp/B000000001": { status: 200, body: fixture("amazon-robot-check.html") } });
  const c = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl });
  const r = await c.get("https://www.amazon.com/dp/B000000001");
  assert.equal(r.ok, false);
  assert.ok(c.blocked("www.amazon.com"));
  assert.equal(c.viaBlocked("https://resizer.example/convert?url=https%3A%2F%2Fwww.amazon.com%2Fimg.jpg"), true);
  rmSync(cacheDir, { recursive: true });
});

test("http: robots.txt is obeyed and pages are cached (a rerun asks nobody)", async () => {
  const cacheDir = tmpCache();
  const net = fakeNet({
    "https://site.example/robots.txt": { status: 200, body: "User-agent: *\nDisallow: /private", type: "text/plain" },
    "https://site.example/p": { status: 200, body: "<html><title>P</title></html>" },
  });
  const c = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl });
  assert.match((await c.get("https://site.example/private/x")).why, /robots/);
  assert.equal(net.asked["https://site.example/private/x"], undefined);
  assert.equal((await c.get("https://site.example/p")).ok, true);
  const c2 = createClient({ cacheDir, minGapMs: 0, fetchImpl: net.fetchImpl });
  assert.equal((await c2.get("https://site.example/p")).cached, true);
  assert.equal(net.asked["https://site.example/p"], 1);
  rmSync(cacheDir, { recursive: true });
});

test("adapters are chosen by URL", () => {
  const cases = {
    "https://www.lego.com/en-us/product/iconic-pirate-ship-31387": "lego",
    "https://shop.mattel.com/products/x": "mattel",
    "https://shop.hasbro.com/en-us/product/x": "hasbro",
    "https://www.takaratomy.co.jp/products/x/": "japan-makers",
    "https://toy.bandai.co.jp/ja/series/anpanman/item/01_21064/": "japan-makers",
    "https://prtimes.jp/main/html/rd/p/000000444.000001909.html": "prtimes",
    "https://boardgamegeek.com/boardgame/13/catan": "bgg",
    "https://www.amazon.co.jp/dp/B0ABCDEFGH?ref_=x": "amazon",
    "https://en.wikipedia.org/wiki/Furby": "wikipedia",
    "https://www.toyretailersassociation.co.uk/dttoys/x/": "toyretailersassociation",
    "https://toyaward.de/en/finalists-winner/2020/": "toyaward",
    "https://www.prnewswire.com/news-releases/x.html": "prnewswire",
    "https://www.toyportfolio.com/single-post/x": "wix",
    "https://pics.example/a/b.jpg": "anyurl",
    "https://www.example.com/whatever": "generic",
  };
  for (const [u, name] of Object.entries(cases)) assert.equal(adapterFor(u).name, name, u);
});

test("generic: JSON-LD Product first, site banner og:image skipped, link rel=image_src and big <img> as fallbacks", () => {
  const im = generic.images(page("generic-jsonld.html", "https://shop.example/rainbow"));
  assert.deepEqual(im.slice(0, 2).map((i) => [i.kind, i.url]), [["jsonld", "https://shop.example/img/rainbow-stacker-1.jpg"], ["jsonld", "https://cdn.example/rainbow-stacker-2.jpg"]]);
  assert.ok(im.some((i) => i.kind === "link"));
  assert.ok(im.some((i) => i.kind === "img" && /big/.test(i.url)));
  assert.ok(!im.some((i) => /og-default|logo/.test(i.url)));
});

test("Mattel (Shopify): og:image of the product page", () => {
  const p = page("mattel-product.html", "https://shop.mattel.com/products/disney-and-pixar-toy-story-5-ultimate-action-buzz-lightyear-figure-jkl91-en-ca");
  const im = adapterFor(p.url).images(p);
  assert.equal(im[0].kind, "og");
  assert.match(im[0].url, /^https:\/\/shop\.mattel\.com\/cdn\/shop\/files\//);
});

test("TRA DreamToys post: the product picture and its caption", () => {
  const p = page("tra-dttoys.html", "https://www.toyretailersassociation.co.uk/dttoys/beyblades-sneak-attack-battle-set/");
  const im = adapterFor(p.url).images(p);
  assert.ok(im.some((i) => /Beyblade-X-Sneak-Attack/.test(i.url)));
});

test("ToyAward finalists page: one card per product, named by its alt text", () => {
  const p = page("toyaward-2020.html", "https://toyaward.de/en/finalists-winner/2020/");
  const im = adapterFor(p.url).images(p);
  const hit = im.find((i) => /Baby Walker Whale/.test(i.caption || ""));
  assert.ok(hit && /Baby_Walker_Whale/.test(hit.url));
});

test("Japanese makers: product og:image kept, the site-wide OGP picture dropped", () => {
  const mh = page("megahouse-item.html", "https://www.megahouse.co.jp/megatoy/products/item/5835/");
  assert.match(adapterFor(mh.url).images(mh)[0].url, /item_0000005835/);
  const tt = page("takaratomy-release.html", "https://www.takaratomy.co.jp/release/product/2026/16126.html");
  assert.ok(!adapterFor(tt.url).images(tt).some((i) => /ogp\.png/.test(i.url)));
  const pr = page("prtimes-release.html", "https://prtimes.jp/main/html/rd/p/000000444.000001909.html");
  assert.match(adapterFor(pr.url).images(pr)[0].url, /^https:\/\/prtimes\.jp\/i\/1909\/444\//);
});

test("PR Newswire: logos are not product pictures", () => {
  const p = page("prnewswire-toty.html", "https://www.prnewswire.com/news-releases/2027-toy-of-the-year-finalists-unveiled-302932604.html");
  assert.deepEqual(adapterFor(p.url).images(p), []);
});

test("Amazon: ASIN, one canonical URL, landing image (hi-res first after og)", () => {
  assert.equal(asinOf("https://www.amazon.co.jp/gp/product/B0ABCDEFGH/ref=x"), "B0ABCDEFGH");
  assert.equal(amazon.normalize("https://www.amazon.com/Some-Name/dp/B0ABCDEFGH?tag=x&th=1"), "https://www.amazon.com/dp/B0ABCDEFGH");
  const im = amazon.images(page("amazon-dp.html", "https://www.amazon.com/dp/B0ABCDEFGH"));
  assert.equal(im[0].url, "https://m.media-amazon.com/images/I/81abc._AC_SL1500_.jpg");
  assert.equal(amazon.manualOnly, true);
});

test("BoardGameGeek XML API: search and thing", () => {
  assert.deepEqual(parseSearch(fixture("bgg-search.xml"))[0], { id: "13", name: "CATAN", year: 1995 });
  assert.equal(parseThing(fixture("bgg-thing.xml")).image, "https://cf.geekdo-images.com/abc__original/img/y.jpg");
  assert.equal(bgg.match("https://boardgamegeek.com/boardgame/13/catan"), true);
});

test("Wikipedia: page image from Commons with licence and author", async () => {
  const ctx = {
    get: async (url) => ({ ok: true, body: JSON.parse(fixture(url.includes("commons.wikimedia.org") ? "commons-imageinfo.json" : "wikipedia-pageimages.json")) }),
  };
  const [im] = await wikipedia.images({ url: "https://en.wikipedia.org/wiki/Furby", html: "" }, ctx);
  assert.equal(im.url, "https://upload.wikimedia.org/wikipedia/commons/a/ab/Furby_picture.jpg");
  assert.equal(im.licence, "CC BY-SA 3.0");
  assert.match(im.credit, /Example User/);
});

test("pick: a page about another product gives no picture; the right one does", async () => {
  const html = fixture("megahouse-item.html");
  const ctx = { get: async (url) => ({ ok: true, url, body: html }), viaBlocked: () => false };
  const url = "https://www.megahouse.co.jp/megatoy/products/item/5835/";
  const o = {};
  assert.equal(await pickFromPage(url, ctx, { name: "Hot Wheels Ultimate Garage", ...o }), null);
  const ok = await pickFromPage(url, ctx, { name: "投資番付" });
  assert.ok(ok && /item_0000005835/.test(ok.image) && ok.confidence >= 0.75);
  // Amazon pages only when given by hand
  assert.equal(await pickFromPage("https://www.amazon.com/dp/B0ABCDEFGH", ctx, { name: "x" }), null);
});

test("store: section and slug must be media.sh names", () => {
  const r = savePicture(Buffer.alloc(5000), { section: "toys", slug: "Bad Slug", name: "cover", originals: tmpCache() });
  assert.equal(r.ok, false);
  assert.ok(!existsSync("content/toys/media/Bad Slug"));
});

// ---------------------------------------------------------------- shops and the Amazon PA-API stub
import { rakuten, lekia, variantClash } from "../scripts/img/adapters/retail.mjs";
import { amazonPaapi, buildSearchItemsRequest, paapiKeys, parseSearchItems } from "../scripts/img/adapters/amazon-paapi.mjs";

const fixtureCtx = (file) => ({ get: async (url) => ({ ok: true, url, body: fixture(file) }) });

test("Rakuten: ItemList results, used items dropped, other versions refused, bigger thumbnail", async () => {
  const r = await rakuten.search("すみっコぐらしパソコン", fixtureCtx("rakuten-search.html"), { brand: "セガトイズ" });
  assert.ok(r.length >= 1);
  assert.ok(r.every((x) => !/中古/.test(x.title)));
  assert.ok(r.every((x) => !/MYLIVE|LIVE/i.test(x.title)), "the 2025 MYLIVE model is another version");
  assert.ok(r.every((x) => /\?_ex=500x500$/.test(x.image) && /^https:\/\/item\.rakuten\.co\.jp\//.test(x.url)));
  assert.equal(variantClash("すみっコぐらしパソコン", "", "すみっコぐらしパソコン MYLIVE"), "mylive");
  assert.equal(variantClash("Toniebox", "tonies", "Toniebox 4979750813696"), null);
  assert.equal(variantClash("Plus-Plus Learn To Build Activity Set", "Plus-Plus", "Plus-Plus BIG Learn to build activity"), "big");
  assert.deepEqual(await rakuten.search("アンパンマンシリーズ", fixtureCtx("rakuten-search.html")), []);
});

test("Lekia: product links from the search page", async () => {
  const r = await lekia.search("Kurragomma i Safariparken", fixtureCtx("lekia-search.html"));
  assert.ok(r.some((x) => /kurragomma-i-safariparken/.test(x.url)));
  assert.ok(r.every((x) => x.url.startsWith("https://www.lekia.se/leksaker/")));
});

test("Amazon PA-API stub: skipped without keys, signed request and parsed answer with keys (no network)", async () => {
  let called = 0;
  const fake = async () => { called++; return new Response(fixture("paapi-searchitems.json"), { status: 200 }); };
  assert.deepEqual(await amazonPaapi.search("pirate ship", {}, { env: {}, fetchImpl: fake }), []);
  assert.equal(called, 0);
  const env = { AMAZON_PAAPI_ACCESS_KEY: "AKIDEXAMPLE", AMAZON_PAAPI_SECRET_KEY: "secret", AMAZON_PAAPI_PARTNER_TAG: "example-20" };
  const req = buildSearchItemsRequest("LEGO Pirate Ship", paapiKeys(env), new Date("2026-11-29T00:00:00Z"));
  assert.equal(req.url, "https://webservices.amazon.com/paapi5/searchitems");
  assert.match(req.headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261129\/us-east-1\/ProductAdvertisingAPI\/aws4_request, SignedHeaders=content-encoding;content-type;host;x-amz-date;x-amz-target, Signature=[0-9a-f]{64}$/);
  assert.equal(JSON.parse(req.body).PartnerTag, "example-20");
  const items = parseSearchItems(JSON.parse(fixture("paapi-searchitems.json")));
  assert.equal(items[0].image, "https://m.media-amazon.com/images/I/81abc._SL500_.jpg");
  const r = await amazonPaapi.search("LEGO Pirate Ship", {}, { env, fetchImpl: fake });
  assert.equal(called, 1);
  assert.equal(r[0].brand, "LEGO");
  assert.equal(amazonPaapi.match("https://www.amazon.com/dp/B0ABCDEFGH"), false);
});
