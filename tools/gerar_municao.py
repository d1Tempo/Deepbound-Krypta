#!/usr/bin/env python3
"""Gera a arte PROVISÓRIA da munição: flecha, virote e projétil de funda.
Ícone 24x24 em assets/items/<id>.png e arte de chão 160x112 em assets/items/floor/<id>.png.
Troque os PNGs pelos seus quando quiser (mesmos nomes). Rode: python3 tools/gerar_municao.py"""
from PIL import Image, ImageDraw, ImageFilter
import os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WOOD, WOOD_D, WOOD_L = (176, 128, 74, 255), (112, 76, 40, 255), (214, 170, 108, 255)
STEEL, STEEL_D, STEEL_L = (150, 158, 170, 255), (84, 92, 106, 255), (214, 222, 232, 255)
FEATHER, FEATHER_D = (226, 226, 214, 255), (150, 150, 136, 255)
RED, RED_D = (196, 52, 48, 255), (122, 30, 30, 255)
LEAD, LEAD_D, LEAD_L = (122, 126, 136, 255), (66, 70, 82, 255), (190, 194, 204, 255)

def line(d, a, b, col):
    d.line([a, b], fill=col, width=1)

def icon_arrow():
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    line(d, (4, 19), (18, 5), WOOD); line(d, (5, 19), (19, 5), WOOD_D)           # haste
    for p in [(18, 4), (19, 3), (19, 4), (20, 4), (20, 5), (21, 3), (20, 2), (19, 5)]: d.point(p, fill=STEEL)
    d.point((21, 2), fill=STEEL_L); d.point((20, 3), fill=STEEL_L); d.point((19, 5), fill=STEEL_D)   # ponta
    for p in [(3, 20), (4, 21), (2, 19), (5, 21), (3, 18), (1, 19)]: d.point(p, fill=FEATHER)        # penas
    for p in [(2, 20), (3, 21), (4, 22), (2, 18)]: d.point(p, fill=FEATHER_D)
    d.point((3, 19), fill=RED); d.point((4, 20), fill=RED)
    return im

def icon_bolt():
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for k in range(3, 17):
        d.point((k + 2, 21 - k), fill=WOOD); d.point((k + 3, 21 - k), fill=WOOD_D); d.point((k + 1, 21 - k), fill=WOOD_L if k % 3 == 0 else WOOD)
    for p in [(18, 4), (19, 4), (19, 3), (20, 3), (20, 2), (21, 2), (19, 5), (20, 4), (18, 5), (21, 1)]: d.point(p, fill=STEEL_D)
    for p in [(19, 3), (20, 2), (20, 3)]: d.point(p, fill=STEEL_L)
    for p in [(4, 19), (5, 20), (3, 18), (4, 20), (5, 19), (2, 19), (3, 20)]: d.point(p, fill=RED_D)   # cauda curta
    d.point((4, 19), fill=RED)
    return im

def icon_bullet():
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((6, 7, 17, 17), fill=LEAD_D); d.ellipse((6, 6, 16, 16), fill=LEAD)
    d.ellipse((8, 8, 11, 11), fill=LEAD_L); d.point((12, 13), fill=LEAD_D); d.point((13, 12), fill=LEAD_D)
    return im

def scaled(icon, scale, rot=0):
    big = icon.resize((24 * scale, 24 * scale), Image.NEAREST)
    return big.rotate(rot, expand=True, resample=Image.NEAREST) if rot else big

def floor_art(icon, pieces):
    """Chão: sombra suave e as peças (ícone, escala, rotação, posição) deitadas, vistas de cima."""
    im = Image.new('RGBA', (160, 112), (0, 0, 0, 0))
    sh = Image.new('RGBA', (160, 112), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.ellipse((22, 36, 138, 100), fill=(0, 0, 0, 90))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)))
    for (ic, scale, rot, pos) in pieces:
        s = scaled(ic, scale, rot)
        sx = Image.new('RGBA', s.size, (0, 0, 0, 0)); sx.paste((0, 0, 0, 110), mask=s.split()[3])
        x, y = (160 - s.size[0]) // 2 + pos[0], (112 - s.size[1]) // 2 + pos[1]
        im.alpha_composite(sx, (x + 3, y + 4)); im.alpha_composite(s, (x, y))
    return im

def main():
    a, b, c = icon_arrow(), icon_bolt(), icon_bullet()
    out = {'arrow': (a, [(a, 5, -38, (0, -4))]), 'bolt': (b, [(b, 5, -32, (0, -2))]), 'sling_bullet': (c, [(c, 4, 0, (0, 0))])}
    for id_, (ic, pieces) in out.items():
        ic.save(os.path.join(ROOT, 'assets', 'items', id_ + '.png'))
        floor_art(ic, pieces).save(os.path.join(ROOT, 'assets', 'items', 'floor', id_ + '.png'))
        print('ok', id_)

if __name__ == '__main__':
    main()
