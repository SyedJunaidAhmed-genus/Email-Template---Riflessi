#!/usr/bin/env python3
"""Render the Email Popup Shopify featured image at 1600x900."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parents[1] / "assets" / "shopify-featured-image.png"
SCALE = 2
W, H = 1600 * SCALE, 900 * SCALE

CANVAS = (239, 238, 236)  # #EFEEEC
PAPER = (251, 249, 244)  # #FBF9F4
WHITE = (255, 255, 255)
ACCENT = (196, 58, 34)  # #C43A22
HAIRLINE = (223, 218, 206)  # #DFDACE
INK = (23, 21, 15)


def rounded_mask(w: int, h: int, radius: int) -> Image.Image:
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
    shadow.paste(layer, (pad, pad), rounded_mask(w, h, radius))
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur))
    base.alpha_composite(shadow, (x0 - pad + offset[0], y0 - pad + offset[1]))


def paste_rounded(base: Image.Image, box: tuple[int, int, int, int], radius: int, color: tuple[int, int, int]) -> None:
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    layer = Image.new("RGBA", (w, h), (*color, 255))
    base.paste(layer, (x0, y0), rounded_mask(w, h, radius))


def draw_wheel(base: Image.Image, cx: int, cy: int, r: int) -> None:
    bbox = (cx - r, cy - r, cx + r, cy + r)
    draw = ImageDraw.Draw(base)
    slices = 8
    for i in range(slices):
        start = -90 + i * (360 / slices)
        end = start + (360 / slices)
        color = ACCENT if i % 2 == 0 else PAPER
        draw.pieslice(bbox, start, end, fill=color)
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=WHITE, width=max(6, r // 28))
    hub = max(18, r // 8)
    draw.ellipse((cx - hub, cy - hub, cx + hub, cy + hub), fill=ACCENT, outline=WHITE, width=max(4, r // 40))
    # Pointer at top
    tip = (cx, cy - r - max(8, r // 16))
    left = (cx - max(16, r // 10), cy - r + max(10, r // 14))
    right = (cx + max(16, r // 10), cy - r + max(10, r // 14))
    draw.polygon([tip, left, right], fill=WHITE)
    draw.polygon([tip, left, right], outline=ACCENT)


def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in (
        "/System/Library/Fonts/SFNS.ttf",
        "/System/Library/Fonts/SFNSText.ttf",
        "/System/Library/Fonts/HelveticaNeue.ttc",
        "/Library/Fonts/Arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    ):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def render() -> Image.Image:
    img = Image.new("RGBA", (W, H), (*CANVAS, 255))

    card_w, card_h = 520 * SCALE, 680 * SCALE
    card_x = (W - card_w) // 2
    card_y = (H - card_h) // 2
    card = (card_x, card_y, card_x + card_w, card_y + card_h)
    radius = 36 * SCALE

    drop_shadow(img, card, radius, blur=36 * SCALE, offset=(0, 18 * SCALE), alpha=28)
    paste_rounded(img, card, radius, WHITE)

    wheel_r = 168 * SCALE
    wheel_cx = card_x + card_w // 2
    wheel_cy = card_y + 70 * SCALE + wheel_r
    draw_wheel(img, wheel_cx, wheel_cy, wheel_r)

    field_w, field_h = 360 * SCALE, 52 * SCALE
    field_x = card_x + (card_w - field_w) // 2
    field_y = wheel_cy + wheel_r + 36 * SCALE
    paste_rounded(img, (field_x, field_y, field_x + field_w, field_y + field_h), 12 * SCALE, WHITE)
    ImageDraw.Draw(img).rounded_rectangle(
        (field_x, field_y, field_x + field_w - 1, field_y + field_h - 1),
        radius=12 * SCALE,
        outline=HAIRLINE,
        width=3 * SCALE,
    )

    btn_y = field_y + field_h + 20 * SCALE
    paste_rounded(img, (field_x, btn_y, field_x + field_w, btn_y + field_h), 12 * SCALE, ACCENT)

    label = "SPIN"
    fnt = font(22 * SCALE)
    draw = ImageDraw.Draw(img)
    bbox = draw.textbbox((0, 0), label, font=fnt)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(
        (field_x + (field_w - tw) / 2, btn_y + (field_h - th) / 2 - bbox[1]),
        label,
        fill=WHITE,
        font=fnt,
    )
    return img


def main() -> None:
    img = render().resize((1600, 900), Image.Resampling.LANCZOS).convert("RGB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    print(f"wrote {OUT} {img.size} {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
