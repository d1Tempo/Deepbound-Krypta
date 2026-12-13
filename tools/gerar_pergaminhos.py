#!/usr/bin/env python3
"""Gera a arte PROVISÓRIA dos pergaminhos de ataque a partir do pergaminho de Curar Ferimentos (troca só a cor do selo):
Dardo Mágico (azul-violeta), Bola de Fogo (laranja), Bola de Gelo (ciano) e Relâmpago (amarelo).
Ícone 24x24 em assets/items/<id>.png e arte de chão 160x112 em assets/items/floor/<id>.png.
Troque os PNGs pelos seus quando quiser (mesmos nomes). Rode: python3 tools/gerar_pergaminhos.py"""
from PIL import Image
import os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
COLORS = {'scroll_missile': (130, 140, 255), 'scroll_fireball': (245, 130, 30), 'scroll_ice': (90, 205, 245), 'scroll_lightning': (250, 225, 60)}

def recolor(img, rgb):
    out = img.convert('RGBA'); px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a > 0 and r > g + 40 and r > b + 40:          # o selo vermelho
                k = r / 214.0
                px[x, y] = (min(255, int(rgb[0] * k)), min(255, int(rgb[1] * k)), min(255, int(rgb[2] * k)), a)
    return out

def main():
    for id_, rgb in COLORS.items():
        for sub in ('', 'floor'):
            src = Image.open(os.path.join(ROOT, 'assets', 'items', sub, 'scroll_healing.png'))
            recolor(src, rgb).save(os.path.join(ROOT, 'assets', 'items', sub, id_ + '.png'))
        print('ok', id_)

if __name__ == '__main__':
    main()
