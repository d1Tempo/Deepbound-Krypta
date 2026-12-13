#!/usr/bin/env python3
"""Gera a arte PROVISÓRIA da Poção contra Veneno (potion_antidote) a partir da Poção de Cura, trocando o líquido vermelho por verde.
Ícone 24x24 em assets/items/potion_antidote.png e arte de chão em assets/items/floor/potion_antidote.png. Troque pelos seus quando quiser.
Rode: python3 tools/gerar_antidoto.py"""
from PIL import Image
import os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
for sub in ('', 'floor'):
    src = Image.open(os.path.join(ROOT, 'assets', 'items', sub, 'potion_healing.png')).convert('RGBA'); px = src.load()
    for y in range(src.height):
        for x in range(src.width):
            r, g, b, a = px[x, y]
            if a > 0 and r > g + 60 and r > b + 50:
                k = r / 196.0
                px[x, y] = (min(255, int(40 * k)), min(255, int(190 * k)), min(255, int(70 * k)), a)
    src.save(os.path.join(ROOT, 'assets', 'items', sub, 'potion_antidote.png'))
print('ok potion_antidote')
