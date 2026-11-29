// A plain picture URL (…/photo.jpg): the URL itself is the picture. No page, so no title check: use it only for a link you chose by hand.
const IMG_EXT = /\.(jpe?g|png|webp|avif|gif)(\?|#|$)/i;

export const anyurl = {
  name: "anyurl",
  match: (url) => IMG_EXT.test(new URL(url).pathname),
  direct: true,
  images: (page) => [{ url: page.url, w: 0, h: 0, kind: "direct" }],
  title: () => "",
  credit: (page) => new URL(page.url).host.replace(/^www\./, ""),
};
