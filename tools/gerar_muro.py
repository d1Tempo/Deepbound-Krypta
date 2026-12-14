#!/usr/bin/env python3
"""Gera assets/ui/muro.png: textura de muro de pedra (cinza-azulada, escura) que se repete, para o fundo do jogo.
Provisório: troque o PNG por uma arte sua quando quiser (precisa se repetir sem emenda). Uso: python3 tools/gerar_muro.py"""
import random
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps

W = H = 256
random.seed(11)
rows = [0, 46, 88, 134, 176, 220, 256]            # a última fileira fecha com a primeira: a imagem se repete na vertical


def jitter(v, a=2):
    return v + random.randint(-a, a)


# máscara dos blocos e mapa de tom por bloco (desenhados também deslocados de ±W para a emenda lateral sumir)
mask = Image.new("L", (W, H), 0)
tone = Image.new("L", (W, H), 0)
md, td = ImageDraw.Draw(mask), ImageDraw.Draw(tone)
for r in range(len(rows) - 1):
    y0, y1 = rows[r], rows[r + 1]
    x = -random.randint(10, 70) if r % 2 else 0
    cuts = []
    while x < W:
        bw = random.randint(54, 96)
        cuts.append((x, min(bw, W + 100 - x)))
        x += bw
    # ajusta a última pedra para a fileira fechar em W exato (repetição horizontal)
    start = cuts[0][0]
    total = sum(w for _, w in cuts)
    scale = W / total
    x = start
    for _, w in cuts:
        w = max(40, round(w * scale))
        t = random.randint(70, 150)
        for ox in (-W, 0, W):
            pts = [(jitter(x + ox + 3), jitter(y0 + 3)), (jitter(x + ox + w // 2), jitter(y0 + 2, 1)), (jitter(x + ox + w - 3), jitter(y0 + 3)),
                   (jitter(x + ox + w - 2), jitter((y0 + y1) // 2)), (jitter(x + ox + w - 3), jitter(y1 - 3)),
                   (jitter(x + ox + w // 2), jitter(y1 - 2, 1)), (jitter(x + ox + 3), jitter(y1 - 3)), (jitter(x + ox + 2), jitter((y0 + y1) // 2))]
            md.polygon(pts, fill=255)
            td.polygon(pts, fill=t)
        x += w
# grão em duas escalas (mesma imagem em toda a textura, então se repete)
fine = Image.effect_noise((W, H), 40).convert("L")
coarse = Image.effect_noise((W // 4, H // 4), 60).convert("L").resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2))
grain = ImageChops.blend(fine, coarse, 0.55)
# cor: pedra azulada; o tom do bloco e o grão variam o brilho
base = Image.merge("RGB", (Image.new("L", (W, H), 36), Image.new("L", (W, H), 46), Image.new("L", (W, H), 64)))
lum = ImageChops.blend(tone, grain, 0.5)
lum = ImageOps.autocontrast(lum, cutoff=1).point(lambda v: 0.55 + 0.9 * v / 255 and int(40 + v * 0.55))
stone = Image.merge("RGB", (lum.point(lambda v: int(v * 0.62)), lum.point(lambda v: int(v * 0.78)), lum.point(lambda v: min(255, int(v * 1.05)))))
mortar = Image.new("RGB", (W, H), (11, 15, 23))
img = Image.composite(stone, mortar, mask.filter(ImageFilter.GaussianBlur(0.7)))
# volume: luz em cima e à esquerda, sombra embaixo e à direita de cada pedra (deslocamento circular: mantém a repetição)
def shift(m, dx, dy):
    return ImageChops.offset(m, dx, dy)
light = ImageChops.subtract(mask, shift(mask, 2, 2))
shade = ImageChops.subtract(mask, shift(mask, -2, -2))
img = ImageChops.add(img, Image.merge("RGB", (light.point(lambda v: v // 8), light.point(lambda v: v // 6), light.point(lambda v: v // 5))))
img = ImageChops.subtract(img, Image.merge("RGB", (shade.point(lambda v: v // 5), shade.point(lambda v: v // 5), shade.point(lambda v: v // 6))))
# rachaduras finas
cr = Image.new("L", (W, H), 0)
cd = ImageDraw.Draw(cr)
for _ in range(7):
    x, y = random.randrange(W), random.randrange(H)
    pts = [(x, y)]
    for _ in range(random.randint(4, 8)):
        x += random.randint(-6, 6); y += random.randint(4, 10); pts.append((x % W, y % H))
    for a, b in zip(pts, pts[1:]):
        if abs(a[0] - b[0]) < 20 and abs(a[1] - b[1]) < 20:
            cd.line([a, b], fill=170, width=1)
img = ImageChops.subtract(img, Image.merge("RGB", (cr.point(lambda v: v // 4),) * 3))
img = img.point(lambda v: int(v * 0.42))            # bem escuro: o muro é fundo, não pode competir com o jogo
img = img.filter(ImageFilter.GaussianBlur(0.4)).quantize(colors=96, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
img.save("assets/ui/muro.png", optimize=True)
print("assets/ui/muro.png", img.size)
