#!/usr/bin/env python3
"""
tools/gerar_mortos_vivos.py
Gera a arte PROVISÓRIA do zumbi, da sombra e do carniçal (pixel art de código, vistos de frente) em assets/enemies/<id>_idle.png, _attack.png e _death.png.
Mesmo formato dos outros inimigos: cada folha é UMA fileira de 10 quadros de 128 x 128, fundo transparente; o golpe acerta no 5º quadro (índice 4).
Reaproveita a animação de tools/gerar_animais.py. Para trocar pela sua arte, veja docs/arte_mortos_vivos.md.
Uso:  python3 tools/gerar_mortos_vivos.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
import gerar_animais as ga
from gerar_animais import S, outline, make

def humanoid(skin, skin_d, cloth, cloth_d, eye, bob=0, sway=0, jaw=0.0, lunge=0.0, claws=False, hunch=0, ragged=True):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cx = 24 + sway; hy = 11 + bob + hunch + int(lunge * 2)
    d.rectangle([cx - 6, 36, cx - 2, 46], fill=skin_d); d.rectangle([cx + 2, 36, cx + 6, 46], fill=skin_d)           # pernas
    d.rectangle([cx - 7, 45, cx - 1, 47], fill=(40, 36, 36, 255)); d.rectangle([cx + 1, 45, cx + 7, 47], fill=(40, 36, 36, 255))
    d.polygon([(cx - 9, 21 + bob + hunch), (cx + 9, 21 + bob + hunch), (cx + 8, 38), (cx - 8, 38)], fill=cloth)         # tronco com trapos
    d.polygon([(cx - 4, 21 + bob + hunch), (cx + 4, 21 + bob + hunch), (cx + 3, 30), (cx - 3, 30)], fill=skin)
    if ragged:
        for i in range(-8, 9, 4): d.polygon([(cx + i, 37), (cx + i + 3, 37), (cx + i + 1, 41 + (i % 3))], fill=cloth_d)
    reach = int(lunge * 5)
    for sx in (-1, 1):                                                                                                  # braços estendidos para a frente
        ax = cx + sx * 10
        d.rectangle([ax - 2, 22 + bob + hunch - reach, ax + 2, 34 + hunch], fill=skin)
        d.rectangle([ax - 3, 31 + hunch - reach, ax + 3, 35 + hunch - reach], fill=skin_d)
        if claws:
            for k in (-2, 0, 2): d.line([(ax + k, 35 + hunch - reach), (ax + k + sx, 40 + hunch - reach)], fill=(236, 232, 214, 255), width=1)
    d.ellipse([cx - 7, hy - 6, cx + 7, hy + 8], fill=skin)                                                              # cabeça
    d.rectangle([cx - 6, hy - 6, cx - 3, hy - 4], fill=skin_d)
    for sx in (-1, 1):
        d.rectangle([cx + sx * 3 - 1, hy - 1, cx + sx * 3 + 1, hy + 1], fill=eye)
    g = int(jaw * 3)
    d.rectangle([cx - 3, hy + 4, cx + 3, hy + 4 + g], fill=(60, 14, 18, 255))
    if claws or g > 1:
        for k in (-2, 0, 2): d.point((cx + k, hy + 4), fill=(240, 236, 220, 255))
    return outline(im)

def zombie(bob=0, sway=0, jaw=0.0, lunge=0.0):
    return humanoid((110, 138, 96, 255), (78, 100, 68, 255), (84, 70, 56, 255), (58, 48, 40, 255), (230, 220, 150, 255), bob, sway, jaw, lunge, hunch=1)

def ghoul(bob=0, sway=0, jaw=0.0, lunge=0.0):
    return humanoid((150, 150, 158, 255), (104, 104, 114, 255), (70, 60, 70, 255), (46, 40, 48, 255), (250, 210, 60, 255), bob, sway, jaw, lunge, claws=True, hunch=3)

def shadow(bob=0, sway=0, jaw=0.0, lunge=0.0, body=(44, 40, 74, 235), body_d=(26, 22, 48, 235), eye=(150, 255, 240, 255)):
    """vulto escuro e translúcido: cabeça encapuzada, olhos brilhantes e uma cauda de fumaça no lugar das pernas"""
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cx = 24 + sway; hy = 12 + bob + int(lunge * 3)
    d.polygon([(cx - 11, 22 + bob), (cx + 11, 22 + bob), (cx + 9, 36), (cx + 4, 47), (cx + 1, 41), (cx - 3, 47), (cx - 7, 38)], fill=body)
    d.polygon([(cx - 6, 26 + bob), (cx + 6, 26 + bob), (cx + 4, 38), (cx - 4, 38)], fill=body_d)
    reach = int(lunge * 6)
    for sx in (-1, 1):                                                                                                 # braços compridos que se esticam
        d.polygon([(cx + sx * 9, 23 + bob), (cx + sx * 13, 23 + bob), (cx + sx * 16, 38 - reach), (cx + sx * 12, 40 - reach)], fill=body)
        for k in (-1, 0, 1): d.line([(cx + sx * 14 + k, 38 - reach), (cx + sx * 15 + k * 2, 44 - reach)], fill=body_d, width=1)
    d.ellipse([cx - 8, hy - 8, cx + 8, hy + 9], fill=body)                                                             # capuz
    d.ellipse([cx - 5, hy - 4, cx + 5, hy + 7], fill=(10, 8, 20, 245))
    for sx in (-1, 1):
        d.rectangle([cx + sx * 3 - 1, hy, cx + sx * 3 + 1, hy + 1], fill=eye)
    if jaw > 0.4: d.rectangle([cx - 2, hy + 4, cx + 2, hy + 4 + int(jaw * 2)], fill=eye)
    return outline(im, (10, 8, 22, 255))

def ogre(bob=0, sway=0, jaw=0.0, lunge=0.0):
    return humanoid((176, 146, 92, 255), (130, 104, 64, 255), (96, 70, 44, 255), (66, 48, 30, 255), (230, 70, 50, 255), bob, sway, jaw, lunge, hunch=2)

def mummy(bob=0, sway=0, jaw=0.0, lunge=0.0):
    return humanoid((206, 192, 156, 255), (160, 146, 112, 255), (190, 176, 140, 255), (140, 126, 96, 255), (255, 150, 40, 255), bob, sway, jaw, lunge, hunch=1)

def wight(bob=0, sway=0, jaw=0.0, lunge=0.0):
    return humanoid((130, 150, 142, 255), (90, 108, 102, 255), (46, 54, 66, 255), (28, 34, 44, 255), (255, 70, 70, 255), bob, sway, jaw, lunge, hunch=0)

def wraith(bob=0, sway=0, jaw=0.0, lunge=0.0):
    return shadow(bob, sway, jaw, lunge, body=(96, 136, 160, 215), body_d=(54, 84, 106, 215), eye=(255, 255, 255, 255))

if __name__ == '__main__':
    make('ogre', ogre); make('mummy', mummy); make('wight', wight); make('wraith', wraith)
    make('zombie', zombie); make('ghoul', ghoul); make('shadow', shadow)
    print('Sprites dos mortos-vivos e dos monstros fundos gerados em assets/enemies/')
