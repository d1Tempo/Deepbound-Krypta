#!/usr/bin/env python3
"""
tools/gerar_cenas_historia.py
Gera a arte PROVISÓRIA das 4 cenas de abertura da história (640 x 400): assets/ui/story_intro_1.png a story_intro_4.png.
  1 Pedralume à noite (vila, castelo, vultos subindo das catacumbas, o Irmão Aurélio de lanterna)
  2 A sala do trono (o rei, e dois anões: Durgan, de barba e elmo, e Helga, de capuz e símbolo sagrado)
  3 A estrada dos bosques (dois elfos: Sylvar, de capuz e adagas, e Aelindra, de chapéu pontudo e cajado)
  4 A boca das catacumbas (escadaria, tochas, os quatro de costas e o Irmão Aurélio)
O alto da imagem fica escuro (o jogo escreve o título e as falas ali). Para trocar pela sua arte: docs/arte_historia.md.   Uso:  python3 tools/gerar_cenas_historia.py
"""
from PIL import Image, ImageDraw, ImageFilter
import os, random, math

W, H = 640, 400
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui')

def sky(top, bottom):
    im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H; d.line([(0, y), (W, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))
    return im

def glow(im, pts, color, r):
    g = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
    for (x, y) in pts: gd.ellipse([x - r, y - r, x + r, y + r], fill=color)
    return Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(r * 0.8)))

def person(d, x, base, h, body, kind, col=None):
    """silhueta simples: x centro, base = y dos pés, h = altura"""
    hw = h * 0.16
    d.polygon([(x - hw * 1.5, base), (x - hw, base - h * 0.62), (x + hw, base - h * 0.62), (x + hw * 1.5, base)], fill=body)
    d.ellipse([x - hw * 0.7, base - h * 0.86, x + hw * 0.7, base - h * 0.62], fill=body)
    if kind == 'dwarf_f':
        d.polygon([(x - hw, base - h * 0.78), (x, base - h * 0.98), (x + hw, base - h * 0.78)], fill=body)           # capuz
    if kind == 'dwarf_m':
        d.rectangle([x - hw * 0.8, base - h * 0.8, x + hw * 0.8, base - h * 0.74], fill=(70, 70, 80, 255))           # elmo
        d.polygon([(x - hw * 0.6, base - h * 0.7), (x, base - h * 0.5), (x + hw * 0.6, base - h * 0.7)], fill=(110, 70, 40, 255))   # barba
    if kind == 'mage':
        d.polygon([(x - hw * 0.9, base - h * 0.8), (x, base - h * 1.2), (x + hw * 0.9, base - h * 0.8)], fill=body)
    if kind == 'rogue':
        d.polygon([(x - hw, base - h * 0.78), (x, base - h * 0.96), (x + hw, base - h * 0.78)], fill=body)
    if kind == 'old':
        d.polygon([(x - hw, base - h * 0.78), (x, base - h * 0.95), (x + hw, base - h * 0.78)], fill=body)
    if col: d.ellipse([x + hw * 2 - 4, base - h * 0.5 - 4, x + hw * 2 + 4, base - h * 0.5 + 4], fill=col)

def top_dark(im):
    t = Image.new('RGBA', (W, H), (0, 0, 0, 0)); td = ImageDraw.Draw(t)
    for y in range(0, 130): td.line([(0, y), (W, y)], fill=(0, 0, 0, int(235 * (1 - y / 130))))
    return Image.alpha_composite(im, t).convert('RGB')

def scene1():
    random.seed(1); im = sky((6, 8, 24), (24, 28, 56)); d = ImageDraw.Draw(im)
    for _ in range(70): x, y = random.randint(0, W), random.randint(0, 170); d.point((x, y), fill=(230, 230, 255, 255))
    d.ellipse([500, 40, 556, 96], fill=(240, 240, 215, 255))
    d.polygon([(0, 300), (80, 250), (200, 285), (330, 230), (460, 280), (640, 240), (640, 400), (0, 400)], fill=(14, 14, 24, 255))
    d.rectangle([230, 150, 330, 250], fill=(18, 18, 30, 255)); d.polygon([(230, 150), (280, 110), (330, 150)], fill=(18, 18, 30, 255))   # castelo
    for x in (240, 300): d.rectangle([x, 120, x + 18, 160], fill=(18, 18, 30, 255)); d.polygon([(x - 3, 120), (x + 9, 96), (x + 21, 120)], fill=(18, 18, 30, 255))
    for x in range(20, 600, 46):                                                                                   # casas da vila
        hgt = random.randint(34, 56); d.rectangle([x, 330 - hgt, x + 34, 330], fill=(10, 10, 18, 255)); d.polygon([(x - 4, 330 - hgt), (x + 17, 310 - hgt), (x + 38, 330 - hgt)], fill=(10, 10, 18, 255))
        if random.random() < 0.6: d.rectangle([x + 12, 330 - hgt // 2, x + 20, 330 - hgt // 2 + 8], fill=(255, 200, 100, 255))
    d.polygon([(0, 330), (640, 330), (640, 400), (0, 400)], fill=(8, 8, 14, 255))
    im = glow(im, [(70, 330), (580, 300)], (110, 255, 190, 90), 40)
    d = ImageDraw.Draw(im)
    for k in range(8):                                                                                             # vultos subindo
        x = 70 + random.randint(-20, 20) if k < 4 else 580 + random.randint(-20, 20); y = 330 - k * 22 % 160
        d.polygon([(x - 8, y), (x + 8, y), (x + 4, y - 26), (x - 4, y - 30)], fill=(150, 255, 210, 110))
    person(d, 360, 392, 130, (20, 18, 24, 255), 'old', (255, 210, 120, 255))
    im = glow(im, [(412, 346)], (255, 200, 110, 200), 26)
    return top_dark(im)

def scene2():
    im = Image.new('RGBA', (W, H), (14, 12, 20, 255)); d = ImageDraw.Draw(im)
    for x in range(0, W, 80): d.rectangle([x + 4, 0, x + 76, 300], fill=(22, 20, 32, 255))
    d.rectangle([0, 300, W, H], fill=(20, 16, 18, 255)); d.polygon([(250, 400), (390, 400), (350, 300), (290, 300)], fill=(90, 20, 28, 255))   # tapete
    for x in (60, 540): d.polygon([(x - 26, 60), (x + 26, 60), (x + 26, 230), (x, 250), (x - 26, 230)], fill=(110, 24, 32, 255))                    # estandartes
    d.rectangle([290, 140, 350, 300], fill=(50, 38, 20, 255)); d.polygon([(290, 140), (320, 100), (350, 140)], fill=(50, 38, 20, 255))             # trono
    person(d, 320, 270, 120, (22, 18, 30, 255), 'old'); d.polygon([(300, 176), (320, 160), (340, 176)], fill=(220, 180, 70, 255))                 # rei com coroa
    im = glow(im, [(60, 140), (540, 140)], (255, 190, 90, 90), 40)
    d = ImageDraw.Draw(im)
    person(d, 200, 392, 150, (30, 30, 38, 255), 'dwarf_m'); person(d, 450, 392, 140, (36, 30, 44, 255), 'dwarf_f')
    d.ellipse([456, 300, 470, 314], fill=(255, 220, 120, 255))                                                                                      # símbolo sagrado
    return top_dark(im)

def scene3():
    random.seed(3); im = sky((12, 20, 30), (40, 70, 60)); d = ImageDraw.Draw(im)
    for x in range(-20, 700, 60):                                                                                   # bosque
        h = random.randint(150, 260); d.polygon([(x, 330), (x + 30, 330 - h), (x + 60, 330)], fill=(10, 26, 22, 255))
    d.rectangle([0, 330, W, H], fill=(14, 22, 18, 255)); d.polygon([(250, 400), (390, 400), (340, 330), (300, 330)], fill=(60, 54, 44, 255))
    im = glow(im, [(320, 300)], (200, 255, 220, 60), 90); d = ImageDraw.Draw(im)
    person(d, 230, 392, 190, (18, 24, 22, 255), 'rogue'); d.line([(262, 330), (278, 372)], fill=(200, 200, 210, 255), width=3)
    person(d, 420, 392, 200, (30, 24, 44, 255), 'mage'); d.line([(466, 392), (466, 230)], fill=(60, 44, 30, 255), width=4)
    im = glow(im, [(466, 226)], (190, 140, 255, 220), 18)
    return top_dark(im)

def scene4():
    random.seed(4); im = Image.new('RGBA', (W, H), (8, 8, 14, 255)); d = ImageDraw.Draw(im)
    for row in range(0, 300, 26):
        off = 0 if (row // 26) % 2 == 0 else 32
        for x in range(-64 + off, W, 64): v = random.randint(20, 32); d.rectangle([x + 1, row + 1, x + 62, row + 24], fill=(v, v + 2, v + 8, 255))
    d.polygon([(190, 400), (450, 400), (390, 150), (250, 150)], fill=(4, 4, 8, 255))                                # boca escura
    for i in range(9): y = 400 - i * 28; d.polygon([(190 + i * 12, y), (450 - i * 12, y), (450 - i * 12 - 6, y - 5), (190 + i * 12 + 6, y - 5)], fill=(26 + i * 2, 26 + i * 2, 34 + i * 2, 255))   # degraus
    d.arc([170, 110, 470, 330], 180, 360, fill=(40, 40, 52, 255), width=18)                                         # arco
    im = glow(im, [(130, 200), (510, 200)], (255, 170, 70, 150), 46); d = ImageDraw.Draw(im)
    for x in (130, 510): d.rectangle([x - 4, 200, x + 4, 260], fill=(60, 40, 24, 255)); d.polygon([(x - 8, 200), (x, 170), (x + 8, 200)], fill=(255, 210, 110, 255))
    person(d, 270, 392, 150, (24, 24, 30, 255), 'dwarf_m'); person(d, 330, 392, 140, (30, 26, 38, 255), 'dwarf_f')
    person(d, 390, 392, 190, (16, 22, 20, 255), 'rogue'); person(d, 450, 392, 200, (28, 22, 40, 255), 'mage')
    person(d, 110, 392, 150, (20, 18, 24, 255), 'old', (255, 210, 120, 255))
    return top_dark(im)

for i, fn in enumerate((scene1, scene2, scene3, scene4), 1):
    fn().save(os.path.join(OUT, 'story_intro_%d.png' % i)); print('gerado story_intro_%d.png' % i)
