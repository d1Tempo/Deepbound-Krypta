#!/usr/bin/env python3
"""
tools/gerar_cenas_chefes.py
Gera a arte PROVISÓRIA das cenas dos chefes (640 x 400): assets/ui/boss_<id>.png (a chegada) e assets/ui/boss_<id>_fall.png (a queda), para
clerigo_sombrio, general_espectral e feiticeira_dos_mortos: uma câmara escura com a silhueta do chefe. O alto da imagem fica escuro (o jogo escreve o título e as falas).
Para trocar pela sua arte: docs/arte_chefes.md.   Uso:  python3 tools/gerar_cenas_chefes.py
"""
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import os, random

W, H = 640, 400
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui')

def room(seed, tint):
    random.seed(seed)
    img = Image.new('RGB', (W, H), (8, 8, 14)); d = ImageDraw.Draw(img)
    for row in range(0, 250, 26):
        off = 0 if (row // 26) % 2 == 0 else 32
        for x in range(-64 + off, W, 64):
            v = random.randint(20, 32)
            d.rectangle([x + 1, row + 1, x + 62, row + 24], fill=(v + tint[0] // 8, v + tint[1] // 8, v + tint[2] // 8))
    d.rectangle([0, 250, W, H], fill=(14, 14, 22))
    for i in range(8):
        y = 250 + i * i * 3; d.line([(0, y), (W, y)], fill=(28, 28, 40))
    for k in range(-6, 7):
        d.line([(W // 2 + k * 14, 250), (W // 2 + k * 90, H)], fill=(26, 26, 38))
    return img.convert('RGBA')

def glow(img, pts, color, r):
    g = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
    for (x, y) in pts: gd.ellipse([x - r, y - r, x + r, y + r], fill=color)
    g = g.filter(ImageFilter.GaussianBlur(r)); return Image.alpha_composite(img, g)

def figure(kind, alpha):
    f = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(f); a = alpha; cx = W // 2
    body = (12, 12, 18, a)
    if kind == 'clerigo_sombrio':            # túnica com capuz e maça
        d.polygon([(cx - 70, 380), (cx - 40, 150), (cx + 40, 150), (cx + 70, 380)], fill=body)
        d.ellipse([cx - 34, 100, cx + 34, 170], fill=body)
        d.line([(cx + 90, 380), (cx + 90, 170)], fill=(30, 26, 20, a), width=7); d.ellipse([cx + 72, 140, cx + 108, 176], fill=(40, 36, 30, a))
        eyes = (80, 255, 120)
    elif kind == 'general_espectral':        # armadura alta, ombreiras, espada
        d.rectangle([cx - 55, 150, cx + 55, 330], fill=body); d.rectangle([cx - 40, 330, cx - 8, 392], fill=body); d.rectangle([cx + 8, 330, cx + 40, 392], fill=body)
        d.ellipse([cx - 62, 135, cx - 18, 175], fill=body); d.ellipse([cx + 18, 135, cx + 62, 175], fill=body)
        d.rectangle([cx - 24, 84, cx + 24, 150], fill=body); d.polygon([(cx - 6, 60), (cx + 6, 60), (cx + 10, 90), (cx - 10, 90)], fill=body)
        d.polygon([(cx + 88, 392), (cx + 96, 60), (cx + 104, 392)], fill=(60, 70, 90, a)); d.rectangle([cx + 74, 230, cx + 118, 240], fill=(60, 70, 90, a))
        eyes = (110, 170, 255)
    else:                                     # feiticeira: capuz com cabelos longos, vestido esvoaçante, cajado com orbe
        d.polygon([(cx - 90, 392), (cx - 30, 160), (cx + 30, 160), (cx + 90, 392)], fill=body)
        d.polygon([(cx - 40, 112), (cx, 78), (cx + 40, 112), (cx + 62, 300), (cx - 62, 300)], fill=body)   # capuz e cabelos longos
        d.ellipse([cx - 28, 110, cx + 28, 176], fill=body)
        d.polygon([(cx - 20, 92), (cx, 56), (cx + 20, 92)], fill=body); d.polygon([(cx - 26, 84), (cx - 12, 72), (cx - 6, 92)], fill=body); d.polygon([(cx + 26, 84), (cx + 12, 72), (cx + 6, 92)], fill=body)   # coroa de espinhos
        d.line([(cx + 100, 392), (cx + 100, 120)], fill=(40, 30, 50, a), width=6)
        eyes = (200, 120, 255)
    ex = [(cx - 12, 150 if kind != 'general_espectral' else 112), (cx + 12, 150 if kind != 'general_espectral' else 112)]
    return f, ex, eyes

def espectro(f, kind, k):
    """aparência de espectro: azulado, translúcido, com as pernas se desvanecendo (o corpo flutua)"""
    a = f.getchannel('A'); a = a.point(lambda v: 255 if v > 0 else 0)
    cor = {'clerigo_sombrio': (110, 190, 235), 'general_espectral': (130, 175, 255), 'feiticeira_dos_mortos': (150, 150, 255)}[kind]
    box = a.getbbox(); top, bot = box[1], box[3]
    grad = Image.new('L', (W, H), 0); gp = grad.load()
    for y in range(H):
        t = (y - top) / max(1, bot - top)
        v = 1.0 if t <= 0.45 else max(0.0, 1 - (t - 0.45) / 0.55)
        for x in range(W): gp[x, y] = int(255 * 0.6 * k * v)
    mask = ImageChops.multiply(a, grad)
    body = Image.new('RGBA', (W, H), cor + (0,)); body.putalpha(mask)
    luz = Image.new('RGBA', (W, H), cor + (0,)); luz.putalpha(mask.filter(ImageFilter.GaussianBlur(14)).point(lambda v: min(255, int(v * 0.9))))
    return Image.alpha_composite(luz, body)

def scene(kind, fall):
    tint = {'clerigo_sombrio': (0, 40, 10), 'general_espectral': (10, 20, 60), 'feiticeira_dos_mortos': (40, 0, 60)}[kind]
    img = room(hash(kind) & 0xffff, tint)
    f, ex, eyes = figure(kind, 90 if fall else 255)
    f = espectro(f, kind, 0.5 if fall else 1.0)
    if fall:
        random.seed(5)
        f = f.filter(ImageFilter.GaussianBlur(3))
    img = Image.alpha_composite(img, f)
    col = eyes + (255,)
    if not fall: img = glow(img, ex, col, 9)
    if kind == 'feiticeira_dos_mortos': img = glow(img, [(W // 2 + 100, 110)], (190, 110, 255, 255) if not fall else (190, 110, 255, 90), 16)
    if kind == 'clerigo_sombrio': img = glow(img, [(W // 2 + 90, 158)], (80, 255, 120, 200 if not fall else 60), 18)
    d = ImageDraw.Draw(img)
    if fall:                                   # o corpo se desfaz em fagulhas que sobem
        for _ in range(160):
            x = W // 2 + random.randint(-90, 90); y = random.randint(60, 380); s = random.choice((1, 2, 2, 3))
            c = random.choice((eyes + (255,), (255, 255, 255, 230)))
            d.rectangle([x, y, x + s, y + s], fill=c)
    top = Image.new('RGBA', (W, H), (0, 0, 0, 0)); td = ImageDraw.Draw(top)
    for y in range(0, 130): td.line([(0, y), (W, y)], fill=(0, 0, 0, int(235 * (1 - y / 130))))
    img = Image.alpha_composite(img, top).convert('RGB')
    name = 'boss_%s%s.png' % (kind, '_fall' if fall else '')
    img.save(os.path.join(OUT, name)); print('gerado', name)

for k in ('clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos'):
    scene(k, False); scene(k, True)
