"""Draws the app icons (icons/*.png): a microphone over text lines on a teal square. Run: python3 scripts/icons.py"""
from PIL import Image, ImageDraw

BG, FG, ACC = (15, 76, 92), (250, 250, 245), (255, 196, 61)

def icon(size, maskable):
    s = 4  # supersample
    n = size * s
    im = Image.new("RGB", (n, n), BG)
    d = ImageDraw.Draw(im)
    pad = 0.2 if maskable else 0.1  # maskable: keep everything in the safe circle
    u = lambda f: int(n * (pad + (1 - 2 * pad) * f))
    # microphone
    d.rounded_rectangle([u(0.36), u(0.06), u(0.64), u(0.52)], radius=int(n * 0.11 * (1 - 2 * pad)), fill=FG)
    w = max(2, int(n * 0.045 * (1 - 2 * pad)))
    d.arc([u(0.26), u(0.22), u(0.74), u(0.66)], 0, 180, fill=FG, width=w)
    d.line([u(0.5), u(0.66), u(0.5), u(0.76)], fill=FG, width=w)
    # text lines
    for y, x1 in [(0.85, 0.92), (0.96, 0.7)]:
        d.rounded_rectangle([u(0.08), u(y) - w // 2, u(x1), u(y) + w // 2], radius=w // 2, fill=ACC)
    return im.resize((size, size), Image.LANCZOS)

for size in (192, 512):
    icon(size, False).save(f"icons/icon-{size}.png")
    icon(size, True).save(f"icons/maskable-{size}.png")
