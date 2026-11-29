// Amazon through its official Product Advertising API 5.0, with the owner's own Associates keys. This is the planned route for Amazon:
// amazon.* robots.txt names Claude's agents (ClaudeBot, Claude-User, Claude-SearchBot), so their pages are never searched or crawled.
// Keys come from the environment; without them the adapter is skipped (search returns []). Tests build and parse requests only.
//   AMAZON_PAAPI_ACCESS_KEY, AMAZON_PAAPI_SECRET_KEY, AMAZON_PAAPI_PARTNER_TAG
//   AMAZON_PAAPI_HOST (default webservices.amazon.com), AMAZON_PAAPI_REGION (us-east-1), AMAZON_PAAPI_MARKETPLACE (www.amazon.com)
import { createHash, createHmac } from "node:crypto";
import { searchQuery } from "../match.mjs";

export function paapiKeys(env = process.env) {
  const k = { access: env.AMAZON_PAAPI_ACCESS_KEY, secret: env.AMAZON_PAAPI_SECRET_KEY, tag: env.AMAZON_PAAPI_PARTNER_TAG };
  if (!k.access || !k.secret || !k.tag) return null;
  return { ...k, host: env.AMAZON_PAAPI_HOST || "webservices.amazon.com", region: env.AMAZON_PAAPI_REGION || "us-east-1", marketplace: env.AMAZON_PAAPI_MARKETPLACE || "www.amazon.com" };
}

const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const hmac = (k, s) => createHmac("sha256", k).update(s).digest();

/** a signed (AWS SigV4) SearchItems request: { url, method, headers, body } */
export function buildSearchItemsRequest(query, keys, date = new Date()) {
  const path = "/paapi5/searchitems";
  const target = "com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems";
  const body = JSON.stringify({
    Keywords: searchQuery(query), SearchIndex: "ToysAndGames", ItemCount: 5, PartnerTag: keys.tag, PartnerType: "Associates",
    Marketplace: keys.marketplace, Resources: ["Images.Primary.Large", "ItemInfo.Title", "ItemInfo.ByLineInfo"],
  });
  const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, ""), day = amzDate.slice(0, 8);
  const headers = { "content-encoding": "amz-1.0", "content-type": "application/json; charset=utf-8", host: keys.host, "x-amz-date": amzDate, "x-amz-target": target };
  const names = Object.keys(headers).sort();
  const canonical = ["POST", path, "", ...names.map((n) => `${n}:${headers[n]}`), "", names.join(";"), sha256(body)].join("\n");
  const scope = `${day}/${keys.region}/ProductAdvertisingAPI/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  let k = hmac("AWS4" + keys.secret, day);
  for (const part of [keys.region, "ProductAdvertisingAPI", "aws4_request"]) k = hmac(k, part);
  const signature = createHmac("sha256", k).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${keys.access}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
  return { url: `https://${keys.host}${path}`, method: "POST", headers, body };
}

/** SearchItems response -> [{ url, title, image, brand }] */
export function parseSearchItems(json) {
  return (json?.SearchResult?.Items || []).map((it) => ({
    url: it.DetailPageURL,
    title: it.ItemInfo?.Title?.DisplayValue || "",
    brand: it.ItemInfo?.ByLineInfo?.Brand?.DisplayValue || "",
    image: it.Images?.Primary?.Large?.URL || "",
  })).filter((x) => x.title && x.image);
}

let last = 0;
export const amazonPaapi = {
  name: "amazon-paapi",
  match: () => false, // never reads Amazon pages
  async search(query, _ctx, { env = process.env, fetchImpl = fetch } = {}) {
    const keys = paapiKeys(env);
    if (!keys) return []; // skipped: no keys
    const wait = last + 1100 - Date.now(); // PA-API allows about one request per second
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const req = buildSearchItemsRequest(query, keys);
    const res = await fetchImpl(req.url, { method: "POST", headers: req.headers, body: req.body, signal: AbortSignal.timeout(20000) });
    if (!res.ok) return [];
    return parseSearchItems(await res.json()).map((x) => ({ ...x, credit: "Amazon (Product Advertising API)" }));
  },
  images: () => [],
  credit: () => "Amazon (Product Advertising API)",
};
