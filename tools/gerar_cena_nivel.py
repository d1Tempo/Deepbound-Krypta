#!/usr/bin/env python3
"""
tools/gerar_cena_nivel.py
Gera a arte PROVISÓRIA da tela de subida de nível (assets/ui/levelup_scene.png, 640 x 400): uma cripta escura com uma coluna de luz dourada caindo sobre um círculo
de runas no chão e faíscas subindo. O alto da imagem fica escuro (o jogo escreve o título e o aviso ali). Para trocar pela sua arte: docs/arte_subida_de_nivel.md.
Uso:  python3 tools/gerar_cena_nivel.py
"""
from PIL import Image, ImageDraw, ImageFilter
import math, os, random

W, H = 640, 400
random.seed(7)
img = Image.new('RGB', (W, H), (10, 10, 18))
d = ImageDraw.Draw(img)
# paredes de pedra (tijolos escuros)
for row in range(0, 250, 26):
    off = 0 if (row // 26) % 2 == 0 else 32
    for x in range(-64 + off, W, 64):
        v = random.randint(22, 34)
        d.rectangle([x + 1, row + 1, x + 62, row + 24], fill=(v, v + 2, v + 10))
# chão de lajes em perspectiva simples
for i in range(8):
    y = 250 + i * i * 3
    d.rectangle([0, y, W, y + 2], fill=(18, 18, 26))
d.rectangle([0, 250, W, H], fill=(16, 16, 24))
for i in range(8):
    y = 250 + i * i * 3
    d.line([(0, y), (W, y)], fill=(30, 30, 44), width=1)
for k in range(-6, 7):
    d.line([(W // 2 + k * 14, 250), (W // 2 + k * 90, H)], fill=(28, 28, 40), width=1)
# coluna de luz
beam = Image.new('RGBA', (W, H), (0, 0, 0, 0))
bd = ImageDraw.Draw(beam)
bd.polygon([(W // 2 - 40, 0), (W // 2 + 40, 0), (W // 2 + 120, 330), (W // 2 - 120, 330)], fill=(255, 214, 120, 110))
bd.polygon([(W // 2 - 18, 0), (W // 2 + 18, 0), (W // 2 + 60, 330), (W // 2 - 60, 330)], fill=(255, 240, 190, 120))
beam = beam.filter(ImageFilter.GaussianBlur(10))
img = Image.alpha_composite(img.convert('RGBA'), beam)
# círculo de runas no chão
glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([W // 2 - 170, 300, W // 2 + 170, 380], outline=(255, 214, 120, 255), width=3)
gd.ellipse([W // 2 - 130, 396 - 78, W // 2 + 130, 372], outline=(255, 190, 90, 200), width=2)
for a in range(0, 360, 30):
    r = math.radians(a)
    x = W // 2 + math.cos(r) * 150; y = 340 + math.sin(r) * 34
    gd.rectangle([x - 4, y - 3, x + 4, y + 3], fill=(255, 226, 150, 255))
glow2 = glow.filter(ImageFilter.GaussianBlur(5))
img = Image.alpha_composite(img, glow2); img = Image.alpha_composite(img, glow)
# faíscas subindo
sp = ImageDraw.Draw(img)
for _ in range(90):
    x = W // 2 + random.randint(-130, 130); y = random.randint(60, 360); s = random.choice((1, 1, 2, 2, 3))
    c = random.choice(((255, 236, 170), (255, 214, 120), (255, 255, 255)))
    sp.rectangle([x, y, x + s, y + s], fill=c)
# o topo escuro para o texto
top = Image.new('RGBA', (W, H), (0, 0, 0, 0)); td = ImageDraw.Draw(top)
for y in range(0, 120):
    td.line([(0, y), (W, y)], fill=(0, 0, 0, int(230 * (1 - y / 120))))
img = Image.alpha_composite(img, top).convert('RGB')
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui', 'levelup_scene.png')
img.save(out)
print('Arte provisória gerada em assets/ui/levelup_scene.png')
