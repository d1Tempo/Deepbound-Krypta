#!/usr/bin/env python3
"""Monta a fileira de quadros de um efeito de combate a partir da grade 2 linhas x 5 colunas (10 quadros) feita por IA.
Uso:  python3 tools/montar_efeito.py <sangue|veneno|vento|guilhotina|dardos|arcano|fogo|gelo|raio|luz> [grade=assets/fx/<id>_grade.png] [largura=140] [altura=150]
Ex.:  python3 tools/montar_efeito.py sangue
Gera assets/fx/<blood|venom|wind>.png: UMA fileira de 10 quadros (largura x altura cada).
Cada célula da grade é cortada em partes iguais (largura/5 x altura/2) e reduzida para o quadro SEM deformar mais do que o necessário
(o quadro tem a mesma proporção da célula; use os valores padrão para células de proporção parecida com 140x150).
Fundos: sangue e veneno em magenta chapado (#FF00FF) viram transparência (inclusive o tom arroxeado das bordas do JPEG);
vento em preto: o brilho vira opacidade (o preto some, o traço claro fica). Bordas nítidas, sem meio-transparente (pixel art)."""
import os, sys
import numpy as np
from PIL import Image

COLS, ROWS = 5, 2
BORDA_SUAVE = {'lightning', 'holy'}   # efeitos de fundo preto cujo clarão chega à borda do quadro: esmaece à esquerda, à direita e embaixo (o alto fica, é por onde o raio entra)
EFEITOS = {'sangue': ('blood', 'magenta', 140, 150), 'veneno': ('venom', 'magenta', 140, 150), 'vento': ('wind', 'preto', 140, 150), 'guilhotina': ('guillotine', 'magenta', 150, 150), 'dardos': ('dart', 'magenta', 150, 150),
           'arcano': ('arcane', 'preto', 140, 150),
           'fogo': ('fire', 'magenta', 140, 150),
           'gelo': ('ice', 'magenta', 150, 150),
           'raio': ('lightning', 'preto', 150, 150),
           'luz': ('holy', 'preto', 150, 150)}
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def tira_magenta(a):
    r, g, b = [a[..., i].astype(int) for i in range(3)]
    magenta = (np.abs(r - 255) + g + np.abs(b - 255) < 150) | ((b > 80) & (b > g + 40) & (r > g + 40) & (b > r * 0.55))
    a[..., 3] = np.where(magenta, 0, 255)
    return a

def tira_preto(a):
    lum = a[..., :3].astype(int).max(-1)
    a[..., 3] = np.where(lum < 40, 0, np.clip(lum * 1.4, 0, 255)).astype(np.uint8)
    return a

def esmaece(peso, f=0.12):
    h, w = peso.shape; yy, xx = np.mgrid[0:h, 0:w]
    r = np.minimum(np.minimum(xx, w - 1 - xx) / (w * f), (h - 1 - yy) / (h * f))
    return peso * np.clip(r, 0, 1)

def montar(grade, saida, modo, w, h, suave=False):
    im = Image.open(grade).convert('RGBA'); W, H = im.size; cw, ch = W // COLS, H // ROWS
    folha = Image.new('RGBA', (w * COLS * ROWS, h), (0, 0, 0, 0))
    for i in range(COLS * ROWS):
        r, c = divmod(i, COLS)
        a = np.array(im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)))
        a = tira_magenta(a) if modo == 'magenta' else tira_preto(a)
        cel = Image.fromarray(a)
        # cor e opacidade reduzidas separadamente: evita a borda "suja" de misturar com a cor do fundo removido
        rgb = Image.fromarray(np.where(a[..., 3:4] > 0, a[..., :3], 0).astype(np.uint8)).resize((w, h), Image.BOX)
        al = cel.getchannel('A').resize((w, h), Image.BOX)
        peso = np.array(al).astype(float) / 255.0
        cor = np.array(rgb).astype(float) / np.maximum(peso[..., None], 1e-3)
        if suave: peso = esmaece(peso)
        q = np.zeros((h, w, 4), np.uint8)
        q[..., :3] = np.clip(cor, 0, 255)
        q[..., 3] = np.where(peso >= 0.4, 255, 0) if modo == 'magenta' else np.clip(peso * 255, 0, 255)   # fundo preto: meia-transparência mantida (brilho suave)
        q[q[..., 3] == 0, :3] = 0
        folha.alpha_composite(Image.fromarray(q), (i * w, 0))
    folha.save(saida)
    return folha.size

if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args[0] in ('-h', '--help') or args[0] not in EFEITOS:
        print(__doc__); sys.exit(1)
    nome = args[0]; ident, modo, w, h = EFEITOS[nome]
    grade = os.path.join(RAIZ, 'assets', 'fx', ident + '_grade.png')
    for a in args[1:]:
        k, _, v = a.partition('=')
        if k == 'grade': grade = v
        elif k == 'largura': w = int(v)
        elif k == 'altura': h = int(v)
        else: print('Argumento desconhecido:', a); sys.exit(1)
    saida = os.path.join(RAIZ, 'assets', 'fx', ident + '.png')
    os.makedirs(os.path.dirname(saida), exist_ok=True)
    print(saida, montar(grade, saida, modo, w, h, ident in BORDA_SUAVE))
