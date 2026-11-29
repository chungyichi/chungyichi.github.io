#!/usr/bin/env python3
# Web version of one downloaded picture: WebP, at most 480 px wide (or --max), quality 78, never upscaled.
#   python3 -I scripts/img/convert.py <original> <out.webp> [max_width] [min_side] [quality]
# Prints "ok <w> <h>" or "skip <reason>". Pillow only (already on the host); nothing is installed.
import sys
from PIL import Image, ImageOps

MAX_W, MIN_SIDE, QUALITY = 480, 120, 78
Image.MAX_IMAGE_PIXELS = 60_000_000


def main(src, dst, max_w=MAX_W, min_side=MIN_SIDE, quality=QUALITY):
    try:
        im = Image.open(src)
        im.load()
    except Exception as e:  # not a picture, or a format Pillow cannot read
        print("skip unreadable", type(e).__name__)
        return
    im = ImageOps.exif_transpose(im)
    w, h = im.size
    if min(w, h) < min_side:
        print("skip small", w, h)
        return
    if w > max_w:
        im = im.resize((max_w, round(h * max_w / w)), Image.LANCZOS)
    keep_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    im = im.convert("RGBA" if keep_alpha else "RGB")
    im.save(dst, "WEBP", quality=quality, method=6)
    print("ok", im.size[0], im.size[1])


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0], a[1], *(int(x) for x in a[2:5]))
