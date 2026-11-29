// Where fetched pictures go, in the repo's existing layout:
//   original  ~/sites/blog-originals/<section>/<slug>/<name>.<ext>   (outside git; the dev server's "原圖" switch finds it there)
//   web       content/<section>/media/<slug>/<name>.webp            (git-ignored; scripts/media.sh push <section> <slug> publishes it)
// The web version is made by Pillow (host) or ImageMagick (node container), whichever exists; nothing is installed.
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

export const ORIGINALS = process.env.BLOG_ORIGINALS || join(homedir(), "sites/blog-originals");
const CONVERT_PY = join(dirname(fileURLToPath(import.meta.url)), "convert.py");
export const WEB = { maxWidth: 480, minSide: 120, quality: 78 };
const NAME_RE = /^[a-z0-9][a-z0-9-]*$/; // media.sh and media-extract.sh accept [a-z0-9-] for section and slug
const FILE_RE = /^[A-Za-z0-9._-]+$/;

export function extOf(type, url) {
  const t = String(type || "").toLowerCase();
  for (const [k, e] of [["png", "png"], ["webp", "webp"], ["gif", "gif"], ["avif", "avif"], ["jpeg", "jpg"], ["jpg", "jpg"]]) if (t.includes(k)) return e;
  const m = String(url).split("?")[0].match(/\.(jpe?g|png|webp|gif|avif)$/i);
  return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "jpg";
}

let tool = null;
function converter() {
  if (tool) return tool;
  try { execFileSync("python3", ["-I", "-c", "import PIL"], { stdio: "ignore" }); return (tool = "pillow"); } catch {}
  try { execFileSync("convert", ["-version"], { stdio: "ignore" }); return (tool = "imagemagick"); } catch {}
  return (tool = "none");
}

/** original file -> webp; returns { ok, w, h } or { ok:false, why } */
export function toWebp(src, dst, opt = WEB) {
  const t = converter();
  mkdirSync(dirname(dst), { recursive: true });
  if (t === "pillow") {
    let out;
    try { out = execFileSync("python3", ["-I", CONVERT_PY, src, dst, String(opt.maxWidth), String(opt.minSide), String(opt.quality)], { encoding: "utf8" }).trim(); }
    catch { return { ok: false, why: "convert failed" }; }
    const [s, w, h] = out.split(/\s+/);
    return s === "ok" ? { ok: true, w: +w, h: +h } : { ok: false, why: out };
  }
  if (t === "imagemagick") {
    try {
      const [w, h] = execFileSync("identify", ["-format", "%w %h", src + "[0]"], { encoding: "utf8" }).trim().split(" ").map(Number);
      if (Math.min(w, h) < opt.minSide) return { ok: false, why: `skip small ${w} ${h}` };
      execFileSync("convert", [src + "[0]", "-auto-orient", "-strip", "-resize", `${opt.maxWidth}x>`, "-quality", String(opt.quality), dst]);
      const [w2, h2] = execFileSync("identify", ["-format", "%w %h", dst], { encoding: "utf8" }).trim().split(" ").map(Number);
      return { ok: true, w: w2, h: h2 };
    } catch { return { ok: false, why: "convert failed" }; }
  }
  return { ok: false, why: "no picture tool (needs Pillow or ImageMagick)" };
}

/**
 * Save downloaded bytes as original + web version.
 * @returns {{ ok: true, original: string, web: string, w: number, h: number, bytes: number, sha1: string } | { ok: false, why: string }}
 */
export function savePicture(bytes, { section, slug, name, type = "", url = "", contentRoot = "content", originals = ORIGINALS, web = WEB }) {
  if (!NAME_RE.test(section) || !NAME_RE.test(slug)) return { ok: false, why: `section and slug must be [a-z0-9-]: ${section}/${slug}` };
  if (!FILE_RE.test(name)) return { ok: false, why: "bad file name " + name };
  if (bytes.length < 2000) return { ok: false, why: "tiny file" };
  if (bytes.length > 25e6) return { ok: false, why: "huge file" };
  const ext = extOf(type, url);
  const original = join(originals, section, slug, `${name}.${ext}`);
  const webFile = join(contentRoot, section, "media", slug, `${name}.webp`);
  mkdirSync(dirname(original), { recursive: true });
  writeFileSync(original, bytes);
  const r = toWebp(original, webFile, web);
  if (!r.ok) return r;
  return { ok: true, original, web: webFile, w: r.w, h: r.h, bytes: statSync(webFile).size, sha1: createHash("sha1").update(bytes).digest("hex") };
}

/** Merge entries into a JSON manifest { key: { file, w, h, source, credit, licence, confidence } } (atomic write). */
export function writeManifest(file, entries, { replace = false } = {}) {
  const old = !replace && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const all = { ...old, ...entries };
  const sorted = Object.fromEntries(Object.keys(all).sort().map((k) => [k, all[k]]));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + ".tmp", JSON.stringify(sorted, null, 1) + "\n");
  renameSync(file + ".tmp", file);
  return sorted;
}
