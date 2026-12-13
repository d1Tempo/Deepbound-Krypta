#!/usr/bin/env python3
"""
tools/gerar_inimigos.py
Gera a arte PROVISÓRIA dos inimigos (sprite sheets em pixel art) em assets/enemies/<id>_idle.png e <id>_attack.png.
Cada sheet é uma fila de quadros de 64x64 (transparente). Para trocar por arte sua, basta substituir os PNGs mantendo o
número de quadros do catálogo (js/combat/enemy-catalog.js) ou ajustar "frames" lá. Uso:  python3 tools/gerar_inimigos.py
"""
from PIL import Image, ImageDraw
import math, os

F = 64          # tamanho do quadro
S = 48          # área de desenho do boneco (centrado embaixo)
OUT = (18, 16, 22, 255)

def outline(im, color=OUT):
    """contorno escuro de 1 px em volta de tudo o que foi desenhado"""
    w, h = im.size; px = im.load(); res = im.copy(); rp = res.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0:
                for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    nx, ny = x+dx, y+dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] > 0:
                        rp[x, y] = color; break
    return res

def limb(d, p0, p1, w, col):
    d.line([p0, p1], fill=col, width=w)

def goblin(sway=0, bob=0, arm=0.0, lean=0, weapon_up=0.0):
    """arm: -1 (arma baixa) a 1 (arma bem erguida); lean: inclinação do tronco para a frente (px); weapon_up controla a arma"""
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    skin, skin_d = (96, 168, 74, 255), (66, 128, 54, 255)
    tunic, tunic_d = (140, 92, 52, 255), (98, 62, 34, 255)
    cx = 24 + sway; top = 6 + bob
    # pernas
    d.rectangle([cx-7, 36+bob, cx-3, 46], fill=skin_d); d.rectangle([cx+3, 36+bob, cx+7, 46], fill=skin_d)
    d.rectangle([cx-8, 45, cx-2, 47], fill=(60, 44, 30, 255)); d.rectangle([cx+2, 45, cx+8, 47], fill=(60, 44, 30, 255))
    # tronco (túnica)
    d.rectangle([cx-8+lean, top+17, cx+8+lean, 37+bob], fill=tunic); d.rectangle([cx-8+lean, 32+bob, cx+8+lean, 37+bob], fill=tunic_d)
    d.rectangle([cx-3+lean, top+17, cx+3+lean, 36+bob], fill=(120, 76, 42, 255))
    # braço esquerdo (livre) e direito (arma)
    shL = (cx-8+lean, top+19); shR = (cx+8+lean, top+19)
    limb(d, shL, (cx-13+lean, top+30-int(arm*3)), 4, skin)
    hand = (cx+13+lean + int(weapon_up*0), top+27 - int(arm*14))
    limb(d, shR, hand, 4, skin)
    # arma: adaga/porrete que sobe e desce com o braço
    tip = (hand[0]+3, hand[1]-11 if arm > -0.2 else hand[1]+2)
    if arm > -0.2:
        limb(d, hand, tip, 3, (170, 170, 180, 255)); d.point(tip, fill=(235, 235, 240, 255))
        d.rectangle([hand[0]-2, hand[1]-1, hand[0]+2, hand[1]+1], fill=(90, 60, 30, 255))
    else:
        limb(d, hand, (hand[0]+2, hand[1]+10), 3, (170, 170, 180, 255))
    # cabeça, orelhas pontudas
    hx, hy = cx+lean, top+8
    d.polygon([(hx-7, hy-1), (hx-16, hy-6), (hx-8, hy+4)], fill=skin); d.polygon([(hx+7, hy-1), (hx+16, hy-6), (hx+8, hy+4)], fill=skin)
    d.ellipse([hx-9, hy-8, hx+9, hy+9], fill=skin)
    d.ellipse([hx-9, hy+1, hx+9, hy+9], fill=skin_d) if False else None
    # olhos amarelos, nariz e presas
    d.rectangle([hx-6, hy-2, hx-3, hy], fill=(250, 220, 40, 255)); d.rectangle([hx+3, hy-2, hx+6, hy], fill=(250, 220, 40, 255))
    d.point((hx-4, hy-1), fill=(40, 20, 0, 255)); d.point((hx+4, hy-1), fill=(40, 20, 0, 255))
    d.rectangle([hx-1, hy+1, hx, hy+3], fill=skin_d)
    d.rectangle([hx-5, hy+5, hx+5, hy+6], fill=(40, 20, 24, 255)); d.point((hx-3, hy+7), fill=(240, 240, 220, 255)); d.point((hx+3, hy+7), fill=(240, 240, 220, 255))
    return outline(im)

def skeleton(sway=0, bob=0, arm=0.0, lean=0):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    bone, bone_d = (232, 226, 204, 255), (170, 162, 140, 255)
    cx = 24 + sway; top = 4 + bob
    # pernas
    for sx in (-5, 5):
        limb(d, (cx+sx, 33+bob), (cx+sx, 46), 3, bone); d.rectangle([cx+sx-3, 45, cx+sx+3, 47], fill=bone_d)
    # pelve e costelas
    d.rectangle([cx-6, 31+bob, cx+6, 34+bob], fill=bone_d)
    limb(d, (cx+lean, top+16), (cx+lean, 31+bob), 3, bone)
    for i in range(4):
        y = top + 17 + i*3
        d.line([(cx-8+lean, y), (cx+8+lean, y)], fill=bone, width=2)
        d.point((cx-8+lean, y+1), fill=bone_d); d.point((cx+8+lean, y+1), fill=bone_d)
    # braços e espada enferrujada
    shL = (cx-8+lean, top+17); shR = (cx+8+lean, top+17)
    limb(d, shL, (cx-12+lean, top+30-int(arm*3)), 3, bone)
    hand = (cx+13+lean, top+26 - int(arm*14))
    limb(d, shR, hand, 3, bone)
    rust, rust_l = (150, 110, 84, 255), (200, 160, 120, 255)
    if arm > -0.2:
        limb(d, hand, (hand[0]+2, hand[1]-15), 3, rust); d.point((hand[0]+2, hand[1]-15), fill=rust_l)
        d.rectangle([hand[0]-3, hand[1]-1, hand[0]+3, hand[1]], fill=(80, 56, 36, 255))
    else:
        limb(d, hand, (hand[0]+2, hand[1]+13), 3, rust)
        d.rectangle([hand[0]-3, hand[1]-1, hand[0]+3, hand[1]], fill=(80, 56, 36, 255))
    # crânio
    hx, hy = cx+lean, top+8
    d.ellipse([hx-8, hy-8, hx+8, hy+7], fill=bone)
    d.rectangle([hx-5, hy+5, hx+5, hy+9], fill=bone_d)
    d.rectangle([hx-5, hy-3, hx-2, hy+1], fill=(14, 10, 18, 255)); d.rectangle([hx+2, hy-3, hx+5, hy+1], fill=(14, 10, 18, 255))
    d.point((hx-3, hy-1), fill=(230, 60, 40, 255)); d.point((hx+3, hy-1), fill=(230, 60, 40, 255))
    d.rectangle([hx-1, hy+2, hx, hy+3], fill=(14, 10, 18, 255))
    for i in range(-4, 5, 2): d.line([(hx+i, hy+6), (hx+i, hy+8)], fill=(40, 34, 40, 255))
    return outline(im)

def place(sprite, scale=1.0, dy=0, dx=0):
    """coloca o boneco num quadro 64x64, com os pés na base; scale simula avançar/recuar em direção ao jogador"""
    if scale != 1.0:
        w = max(1, round(sprite.width*scale)); sprite = sprite.resize((w, w), Image.NEAREST)
    fr = Image.new('RGBA', (F, F), (0, 0, 0, 0))
    fr.alpha_composite(sprite, ((F-sprite.width)//2 + dx, F-sprite.height-1+dy))
    return fr

def sheet(frames, path):
    im = Image.new('RGBA', (F*len(frames), F), (0, 0, 0, 0))
    for i, f in enumerate(frames): im.alpha_composite(f, (i*F, 0))
    im.save(path)

def make(name, fn):
    # parado, em posição de ataque: balança de um lado para o outro e sobe e desce a arma (6 quadros)
    sway = [-1, 0, 1, 1, 0, -1]; bob = [0, 1, 1, 0, 1, 0]; arm = [0.8, 0.9, 1.0, 0.9, 0.8, 0.7]
    idle = [place(fn(sway=sway[i], bob=bob[i], arm=arm[i])) for i in range(6)]
    # ataque (6 quadros): recua e ergue a arma, avança de uma vez, golpeia, mantém e recolhe
    atk = [
        place(fn(sway=0, bob=1, arm=1.0, lean=-1), 0.96, 0),
        place(fn(sway=0, bob=1, arm=1.4, lean=-2), 0.92, 1),
        place(fn(sway=0, bob=0, arm=0.2, lean=2), 1.12, -1),
        place(fn(sway=0, bob=0, arm=-1.0, lean=3), 1.26, -2),      # quadro do impacto (índice 3)
        place(fn(sway=0, bob=0, arm=-0.8, lean=2), 1.18, -1),
        place(fn(sway=0, bob=0, arm=0.4, lean=0), 1.04, 0),
    ]
    here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'assets', 'enemies')
    os.makedirs(out, exist_ok=True)
    sheet(idle, os.path.join(out, name + '_idle.png')); sheet(atk, os.path.join(out, name + '_attack.png'))

if __name__ == '__main__':
    make('goblin', goblin)
    make('skeleton', skeleton)
    print('Sprites gerados em assets/enemies/')
