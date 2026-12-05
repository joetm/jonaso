#!/usr/bin/env python3
"""Render the 1200x630 social preview card (og:image / twitter:image).

Name and role on the left, the research-areas bubbles on the right.
Run by hand when the text or the bubbles image changes:

    python3 scripts/make-og-image.py

Writes static/img/og-image.jpg (referenced in src/layouts/Bare.astro).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BUBBLES = ROOT / "static/img/research-areas-bubbles-creative-genAI.jpg"
OUT = ROOT / "static/img/og-image.jpg"
FONTS = Path("/usr/share/fonts/truetype/noto")

W, H = 1200, 630
PAD = 72

NAME = "Jonas Oppenlaender"
LINES = [
    "AI & Creativity Researcher",
    "Docent in Creative Generative AI",
    "University of Oulu",
]
URL = "jonaso.de"


def main():
    card = Image.new("RGB", (W, H), "white")

    bubbles = Image.open(BUBBLES).convert("RGB")
    side = H - 2 * 60
    bubbles.thumbnail((side, side), Image.LANCZOS)
    card.paste(bubbles, (W - bubbles.width - 50, (H - bubbles.height) // 2))

    d = ImageDraw.Draw(card)
    bold = ImageFont.truetype(str(FONTS / "NotoSans-Bold.ttf"), 48)
    reg = ImageFont.truetype(str(FONTS / "NotoSans-Regular.ttf"), 30)
    small = ImageFont.truetype(str(FONTS / "NotoSans-Regular.ttf"), 26)

    y = 170
    d.text((PAD, y), NAME, font=bold, fill=(0, 0, 0))
    y += 90
    for line in LINES:
        d.text((PAD, y), line, font=reg, fill=(60, 60, 60))
        y += 46
    d.line((PAD, H - 120, PAD + 80, H - 120), fill=(65, 131, 196), width=4)
    d.text((PAD, H - 105), URL, font=small, fill=(65, 131, 196))

    card.save(OUT, "JPEG", quality=85, optimize=True, progressive=True)
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
