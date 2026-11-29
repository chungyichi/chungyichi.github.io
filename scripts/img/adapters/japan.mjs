// Japanese toy makers' own pages and their press releases on PR TIMES.
// Their product pages put the product in og:image when the page is about one product; series pages show a banner,
// which the picker refuses because the page title then does not name the product.
import { meta, pageTitle } from "../html.mjs";
import { genericImages } from "./generic.mjs";

export const JP_MAKERS = {
  "takaratomy.co.jp": "タカラトミー", "takaratomy-arts.co.jp": "タカラトミーアーツ", "bandai.co.jp": "バンダイ", "bandai-hobby.net": "BANDAI SPIRITS",
  "tamagotchi-official.com": "バンダイ", "megahouse.co.jp": "メガハウス", "agatsuma.co.jp": "アガツマ", "segatoys.co.jp": "セガトイズ",
  "segafave.co.jp": "セガ フェイブ", "epoch.jp": "エポック社", "sylvanianfamilies.com": "エポック社", "beverly.co.jp": "ビバリー",
  "ccp-jp.com": "シー・シー・ピー", "joypalette.co.jp": "ジョイパレット", "hanayamatoys.co.jp": "ハナヤマ", "kawada-toys.com": "カワダ",
  "tenyo.co.jp": "テンヨー", "iwaya.co.jp": "イワヤ", "pilot-toy.com": "パイロットインキ", "people-kk.co.jp": "ピープル", "gakken-staple.co.jp": "学研ステイフル",
  "kumonshuppan.com": "くもん出版", "eyeup.co.jp": "アイアップ", "artec-kk.co.jp": "アーテック", "hasbro.co.jp": "ハズブロ",
};
const makerOf = (host) => Object.entries(JP_MAKERS).find(([d]) => host === d || host.endsWith("." + d))?.[1];

export const japanMakers = {
  name: "japan-makers",
  match: (url) => Boolean(makerOf(new URL(url).host)),
  images: genericImages,
  credit: (page) => makerOf(new URL(page.url).host) || meta(page.html, "og:site_name"),
};

// PR TIMES: a maker's release; og:image is the release's main picture (usually the product). The credit is the issuing company.
export const prtimes = {
  name: "prtimes",
  match: (url) => new URL(url).host === "prtimes.jp" && /\/main\/html\/rd\/p\//.test(url),
  images: (page) => genericImages(page).filter((i) => i.kind !== "img" || /prcdn\.freetls\.fastly\.net/.test(i.url)),
  title: (page) => pageTitle(page.html),
  credit: (page) => {
    const company = (page.html.match(/"companyName"\s*:\s*"([^"]+)"/) || page.html.match(/<meta[^>]+name=["']author["'][^>]*content=["']([^"']+)["']/i) || [])[1];
    return company ? `${company}（PR TIMES）` : "PR TIMES";
  },
};
