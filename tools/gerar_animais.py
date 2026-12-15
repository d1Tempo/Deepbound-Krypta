#!/usr/bin/env python3
"""
tools/gerar_animais.py
Gera a arte PROVISÓRIA do lobo e do rato gigante (pixel art de código, vistos de frente) em assets/enemies/<id>_idle.png, _attack.png e _death.png:
cada folha é UMA fileira de 10 quadros de 128 x 128, fundo transparente (o mesmo formato dos outros inimigos; o golpe acerta no 5º quadro, índice 4).
Para trocar pela sua arte: monte as folhas com tools/montar_inimigo.py (veja docs/arte_animais.md) e substitua os PNGs.
Uso:  python3 tools/gerar_animais.py
"""
from PIL import Image, ImageDraw
import os

F = 64; FRAME_JOGO = 128; S = 48
OUT = (18, 16, 22, 255)

def outline(im, color=OUT):
    w, h = im.size; px = im.load(); res = im.copy(); rp = res.load()
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] > 0:
                        rp[x, y] = color; break
    return res

def wolf(bob=0, sway=0, jaw=0.0, lunge=0.0):
    """lobo de frente, agachado e rosnando. jaw: 0..1 abertura da boca; lunge: 0..1 cabeça mais à frente (maior)"""
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    fur, fur_d, fur_l = (122, 124, 132, 255), (78, 80, 90, 255), (176, 178, 184, 255)
    cx = 24 + sway; hy = 15 + bob + int(lunge * 2)
    d.ellipse([cx - 14, 24 + bob, cx + 14, 42], fill=fur_d)                       # ancas, atrás
    d.ellipse([cx - 11, 22 + bob, cx + 11, 41], fill=fur)                          # peito
    d.ellipse([cx - 8, 28 + bob, cx + 8, 41], fill=fur_l)                           # pelo claro do peito
    for sx in (-6, 6):                                                              # patas dianteiras
        d.rectangle([cx + sx - 3, 34 + bob, cx + sx + 2, 46], fill=fur_d)
        d.rectangle([cx + sx - 4, 45, cx + sx + 3, 47], fill=(52, 52, 60, 255))
    d.polygon([(cx - 12, hy + 4), (cx, hy + 14), (cx + 12, hy + 4), (cx + 9, hy + 13), (cx - 9, hy + 13)], fill=fur_l)   # gola de pelo
    d.polygon([(cx - 9, hy - 1), (cx - 8, hy - 11), (cx - 2, hy - 5)], fill=fur_d); d.polygon([(cx + 9, hy - 1), (cx + 8, hy - 11), (cx + 2, hy - 5)], fill=fur_d)  # orelhas
    d.ellipse([cx - 9, hy - 7, cx + 9, hy + 9], fill=fur)                           # cabeça
    d.ellipse([cx - 5, hy + 1, cx + 5, hy + 11 + int(jaw * 2)], fill=fur_l)         # focinho
    for sx in (-1, 1):                                                              # olhos amarelos, sobrancelha franzida
        ex = cx + sx * 5
        d.rectangle([ex - 2, hy - 1, ex + 2, hy + 1], fill=(250, 214, 60, 255)); d.point((ex, hy), fill=(40, 20, 0, 255))
        d.line([(ex - 3 * sx, hy - 4), (ex + 2 * sx, hy - 2)], fill=fur_d, width=1)
    d.rectangle([cx - 2, hy + 3, cx + 2, hy + 5], fill=(24, 20, 24, 255))           # nariz
    g = int(jaw * 4)                                                                # boca: abre no ataque
    d.rectangle([cx - 4, hy + 8, cx + 4, hy + 8 + g], fill=(120, 24, 32, 255) if g else (40, 20, 24, 255))
    d.polygon([(cx - 4, hy + 7), (cx - 2, hy + 7), (cx - 3, hy + 10 + g)], fill=(240, 236, 220, 255)); d.polygon([(cx + 4, hy + 7), (cx + 2, hy + 7), (cx + 3, hy + 10 + g)], fill=(240, 236, 220, 255))
    return outline(im)

def rat(bob=0, sway=0, jaw=0.0, lunge=0.0):
    """rato gigante de frente: corpo curvado, orelhas redondas, dentes de roedor e o rabo rosado de lado"""
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    fur, fur_d, fur_l = (120, 96, 78, 255), (82, 64, 52, 255), (160, 132, 108, 255)
    pink = (226, 150, 160, 255)
    cx = 24 + sway; hy = 26 + bob + int(lunge * 3)
    d.line([(cx + 10, 44), (cx + 17, 40), (cx + 19, 32), (cx + 15, 27)], fill=pink, width=2)        # rabo
    d.ellipse([cx - 12, 30 + bob, cx + 12, 46], fill=fur_d)                                          # corpo
    d.ellipse([cx - 9, 31 + bob, cx + 9, 45], fill=fur)
    for sx in (-5, 5):                                                                               # patinhas
        d.rectangle([cx + sx - 2, 42, cx + sx + 2, 46], fill=pink)
    d.ellipse([cx - 11, hy - 11, cx - 3, hy - 3], fill=fur_d); d.ellipse([cx + 3, hy - 11, cx + 11, hy - 3], fill=fur_d)      # orelhas
    d.ellipse([cx - 9, hy - 9, cx - 5, hy - 5], fill=pink); d.ellipse([cx + 5, hy - 9, cx + 9, hy - 5], fill=pink)
    d.ellipse([cx - 9, hy - 6, cx + 9, hy + 9], fill=fur)                                            # cabeça
    d.ellipse([cx - 4, hy + 1, cx + 4, hy + 9 + int(jaw * 2)], fill=fur_l)                           # focinho
    for sx in (-1, 1):
        d.rectangle([cx + sx * 5 - 1, hy - 2, cx + sx * 5 + 1, hy], fill=(220, 40, 40, 255))        # olhos vermelhos
        for k in (-1, 1): d.line([(cx + sx * 4, hy + 4 + k), (cx + sx * 12, hy + 3 + 2 * k)], fill=(210, 200, 190, 255), width=1)   # bigodes
    d.rectangle([cx - 1, hy + 2, cx + 1, hy + 3], fill=pink)                                         # nariz
    g = int(jaw * 3)
    d.rectangle([cx - 3, hy + 6, cx + 3, hy + 6 + g], fill=(110, 20, 30, 255) if g else (60, 36, 36, 255))
    d.rectangle([cx - 2, hy + 5, cx - 1, hy + 8 + g], fill=(244, 238, 214, 255)); d.rectangle([cx + 1, hy + 5, cx + 2, hy + 8 + g], fill=(244, 238, 214, 255))     # dentes
    return outline(im)

def place(sprite, scale=1.0, dy=0, dx=0, rot=0.0, alpha=1.0):
    if scale != 1.0:
        w = max(1, round(sprite.width * scale)); sprite = sprite.resize((w, w), Image.NEAREST)
    if rot:
        sprite = sprite.rotate(rot, resample=Image.NEAREST, expand=True)
    fr = Image.new('RGBA', (F, F), (0, 0, 0, 0))
    fr.alpha_composite(sprite, ((F - sprite.width) // 2 + dx, F - sprite.height - 1 + dy))
    if alpha < 1.0:
        a = fr.getchannel('A').point(lambda v: int(v * alpha)); fr.putalpha(a)
    return fr

def sheet(frames, path):
    im = Image.new('RGBA', (F * len(frames), F), (0, 0, 0, 0))
    for i, f in enumerate(frames): im.alpha_composite(f, (i * F, 0))
    im.resize((im.width * FRAME_JOGO // F, FRAME_JOGO), Image.NEAREST).save(path)

def make(name, fn):
    sway = [-1, -1, 0, 0, 1, 1, 1, 0, 0, -1]; bob = [0, 0, 1, 1, 1, 0, 0, 1, 1, 0]; jaw = [0.2, 0.3, 0.4, 0.5, 0.6, 0.5, 0.4, 0.3, 0.2, 0.2]
    idle = [place(fn(bob=bob[i], sway=sway[i], jaw=jaw[i] * 0.5)) for i in range(10)]
    # ataque: encolhe, salta para a frente e morde no quadro 5 (índice 4), recolhe
    atk = [place(fn(bob=bo, jaw=ja, lunge=lu), sc, dy) for bo, ja, lu, sc, dy in (
        (1, 0.2, 0.0, 0.96, 0), (1, 0.2, -0.2, 0.93, 1), (2, 0.3, -0.4, 0.91, 1), (0, 0.6, 0.4, 1.04, 0),
        (0, 1.0, 1.0, 1.28, -2),      # impacto (índice 4)
        (0, 1.0, 1.0, 1.22, -2), (0, 0.8, 0.8, 1.16, -1), (0, 0.5, 0.5, 1.10, -1), (0, 0.3, 0.2, 1.04, 0), (0, 0.2, 0.0, 1.0, 0))]
    # morte: tomba de lado, fica no chão e o último quadro é o corpo deitado
    dead = []
    base = fn(bob=1, jaw=0.6)
    for i, (rot, dy, sc) in enumerate(((0, 0, 1.0), (8, 0, 1.0), (22, 1, 1.0), (40, 2, 0.98), (58, 4, 0.96), (74, 7, 0.94), (86, 9, 0.92), (90, 10, 0.92), (90, 10, 0.92), (90, 10, 0.92))):
        dead.append(place(base, sc, dy, rot=rot))
    here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'assets', 'enemies')
    os.makedirs(out, exist_ok=True)
    for kind, frames in (('idle', idle), ('attack', atk), ('death', dead)):
        sheet(frames, os.path.join(out, name + '_' + kind + '.png'))

if __name__ == '__main__':
    make('wolf', wolf)
    make('giant_rat', rat)
    print('Sprites do lobo e do rato gigante gerados em assets/enemies/')
