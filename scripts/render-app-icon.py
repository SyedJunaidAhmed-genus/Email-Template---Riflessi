#!/usr/bin/env python3
"""Render the Email Popup Shopify listing icon at 1200x1200."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / "assets" / "shopify-app-icon.png"
SCALE = 2
SIZE = 1200 * SCALE

ACCENT = (196, 58, 34)  # #C43A22
ACCENT_LIGHT = (228, 96, 64)
ACCENT_MID = (196, 58, 34)
ACCENT_DARK = (142, 38, 22)
WHITE = (255, 255, 255)
INK = (23, 21, 15)


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))  # type: ignore[return-value]


def radial_background(size: int) -> Image.Image:
    src = 480
    img = Image.new("RGB", (src, src))
    px = img.load()
    cx, cy = src * 0.34, src * 0.28
    max_r = math.hypot(src, src)
    for y in range(src):
        for x in range(src):
            r = math.hypot(x - cx, y - cy) / max_r
            if r < 0.40:
                color = lerp(ACCENT_LIGHT, ACCENT_MID, r / 0.40)
            else:
                color = lerp(ACCENT_MID, ACCENT_DARK, (r - 0.40) / 0.60)
            px[x, y] = color
    return img.resize((size, size), Image.Resampling.LANCZOS)


def rounded_rect_mask(w: int, h: int, radius: int) -> Image.Image:
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    return mask


def drop_shadow(
    base: Image.Image,
    box: tuple[int, int, int, int],
    radius: int,
    blur: int,
    offset: tuple[int, int],
    alpha: int,
) -> None:
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    pad = blur * 2 + max(abs(offset[0]), abs(offset[1])) + 8
    shadow = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    layer = Image.new("RGBA", (w, h), (*INK, alpha))
    shadow.paste(layer, (pad, pad), rounded_rect_mask(w, h, radius))
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur))
    base.alpha_composite(shadow, (x0 - pad + offset[0], y0 - pad + offset[1]))


def paste_rounded(
    base: Image.Image,
    box: tuple[int, int, int, int],
    radius: int,
    color: tuple[int, int, int],
) -> None:
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    layer = Image.new("RGBA", (w, h), (*color, 255))
    base.paste(layer, (x0, y0), rounded_rect_mask(w, h, radius))


def render() -> Image.Image:
    bg = radial_background(SIZE).convert("RGBA")
    s = SCALE

    body = (250 * s, 370 * s, 950 * s, 850 * s)
    body_r = 80 * s

    drop_shadow(bg, body, body_r, blur=52 * s, offset=(0, 24 * s), alpha=48)
    paste_rounded(bg, body, body_r, WHITE)

    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (body[0], body[1], body[2] - 1, body[3] - 1),
        radius=body_r,
        fill=255,
    )
    crease = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(crease).line(
        [(278 * s, 402 * s), (600 * s, 652 * s), (922 * s, 402 * s)],
        fill=(*ACCENT, 255),
        width=22 * s,
        joint="curve",
    )
    crease = crease.filter(ImageFilter.GaussianBlur(0.8 * s))
    clipped = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    clipped.paste(crease, (0, 0), mask)
    bg.alpha_composite(clipped)
    return bg


def main() -> None:
    img = render().resize((1200, 1200), Image.Resampling.LANCZOS).convert("RGB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    print(f"wrote {OUT} {img.size} {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
