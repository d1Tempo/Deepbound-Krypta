#!/usr/bin/env python3
"""
tools/gerar_chefes_espectrais.py
Gera a arte PROVISÓRIA de combate dos 3 chefes com aparência de espectro: azulada, translúcida, com as pernas se desvanecendo e o corpo flutuando
(sobe e desce de leve). Parte das folhas do zumbi, do esqueleto e da sombra (10 quadros de 128 x 128) e grava assets/enemies/<id>_{idle,attack,death}.png.
Para trocar pela sua arte, veja docs/arte_chefes.md.   Uso:  python3 tools/gerar_chefes_espectrais.py
"""
from PIL import Image, ImageFilter, ImageChops
import math, os

F, N = 128, 10
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'enemies')
# id do chefe: (folha de origem, cor das sombras, cor das luzes, opacidade do corpo)
BOSSES = {
    'clerigo_sombrio':       ('zombie',   (14, 40, 78),  (150, 225, 255), 0.62),
    'general_espectral':     ('skeleton', (18, 46, 96),  (170, 215, 255), 0.66),
    'feiticeira_dos_mortos': ('shadow',   (26, 40, 110), (175, 190, 255), 0.60),
}
FADE_FROM = 0.50      # a partir desta altura do corpo (0 = cabeça, 1 = pés) ele começa a sumir
FLOAT = 9             # quantos pixels o corpo fica acima do chão
BOB = 3               # vaivém da flutuação

def ghost(frame, dark, light, opacity, lift):
    px = frame.convert('RGBA'); a = px.getchannel('A')
    box = a.point(lambda v: 255 if v > 20 else 0).getbbox()
    if not box: return frame
    top, bot = box[1], box[3]
    lum = px.convert('L'); lo, hi = lum.getextrema()
    lum = lum.point(lambda v: int(255 * min(1, max(0, (v - lo) / max(1, hi - lo))) ** 0.8))
    tinted = Image.merge('RGB', [lum.point(lambda v, d=d, l=l: int(d + (l - d) * v / 255)) for d, l in zip(dark, light)])
    # opacidade: translúcido no corpo, sumindo nas pernas
    grad = Image.new('L', (F, F), 0); gp = grad.load()
    for y in range(F):
        t = (y - top) / max(1, bot - top)
        k = 1.0 if t <= FADE_FROM else max(0.0, 1 - ((t - FADE_FROM) / (1 - FADE_FROM)) ** 0.9)
        for x in range(F): gp[x, y] = int(255 * opacity * k)
    alpha = ImageChops.multiply(a, grad)
    body = tinted.convert('RGBA'); body.putalpha(alpha)
    # brilho azulado em volta
    halo = Image.new('RGBA', (F, F), light + (0,)); halo.putalpha(alpha.filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.55)))
    out = Image.alpha_composite(halo, body)
    res = Image.new('RGBA', (F, F), (0, 0, 0, 0)); res.alpha_composite(out, (0, -lift))
    return res

for bid, (src, dark, light, opacity) in BOSSES.items():
    for kind in ('idle', 'attack', 'death'):
        sheet = Image.open(os.path.join(ROOT, '%s_%s.png' % (src, kind))).convert('RGBA')
        out = Image.new('RGBA', (F * N, F), (0, 0, 0, 0))
        for i in range(N):
            lift = FLOAT + int(round(BOB * math.sin(i / N * 2 * math.pi)))
            if kind == 'death': lift += int(i * 1.2)                 # ao cair, o espectro sobe e se dissolve
            frame = ghost(sheet.crop((i * F, 0, (i + 1) * F, F)), dark, light, opacity * (1 - 0.09 * i if kind == 'death' else 1), lift)
            out.alpha_composite(frame, (i * F, 0))
        out.save(os.path.join(ROOT, '%s_%s.png' % (bid, kind))); print('gerado %s_%s.png' % (bid, kind))
