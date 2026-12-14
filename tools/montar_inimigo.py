#!/usr/bin/env python3
"""Monta as folhas de sprites de um inimigo a partir das grades 2 linhas x 5 colunas (10 quadros) feitas por IA.
Uso:  python3 tools/montar_inimigo.py <id> [parado=grade.png] [ataque=grade.png] [morte=grade.png] [tamanho=128]
Ex.:  python3 tools/montar_inimigo.py goblin morte=goblin_morte_grade.png
Gera assets/enemies/<id>_idle.png, <id>_attack.png e/ou <id>_death.png (só as que você passar): UMA fileira de 10 quadros (tamanho x tamanho cada), fundo transparente.
Cada célula da grade é cortada em partes iguais (largura/5 x altura/2); se não for quadrada, é completada com transparência (centrada, base alinhada), sem deformar. Os pés ficam na mesma linha de base de todos os quadros.
O tamanho do quadro tem de ser igual a EnemyCatalog.FRAME (js/combat/enemy-catalog.js).
Se o fundo vier branco ou magenta (sem transparência), ele é removido pelas bordas."""
import os, sys
import numpy as np
from PIL import Image

COLS, ROWS = 5, 2

def remove_bg(im):
    a = np.array(im.convert('RGBA'))
    if (a[..., 3] < 250).mean() > 0.2:               # já tem transparência
        a[a[..., 3] < 40] = 0
        return Image.fromarray(a)
    corner = a[0, 0, :3].astype(int)                  # fundo chapado: remove o que é parecido com o canto
    diff = np.abs(a[..., :3].astype(int) - corner).sum(-1)
    a[diff < 40, 3] = 0
    return Image.fromarray(a)

def build(grid_path, out_path, size, base=None, centro=None):
    im = remove_bg(Image.open(grid_path))
    W, H = im.size; cw, ch = W // COLS, H // ROWS
    sheet = Image.new('RGBA', (size * COLS * ROWS, size), (0, 0, 0, 0))
    for i in range(COLS * ROWS):
        r, c = divmod(i, COLS)
        cell = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
        if cw != ch:                                     # célula não quadrada: completa com transparência (sem deformar o desenho)
            lado = max(cw, ch); quad = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
            quad.alpha_composite(cell, ((lado - cw) // 2, lado - ch)); cell = quad
        cell = cell.resize((size, size), Image.BOX)
        a = np.array(cell)
        a[..., 3] = np.where(a[..., 3] >= 110, 255, 0)  # bordas nítidas (pixel art, sem meio-transparente)
        fr = Image.fromarray(a)
        if base is not None and (a[..., 3] > 0).any():     # alinha a parte mais baixa do quadro à linha de base do "parado" (sem pulo ao trocar de animação)
            baixo = int(np.where((a[..., 3] > 0).any(1))[0].max()); dx = 0
            if centro is not None:                          # o corpo volta aos poucos ao centro do "parado": cai no lugar, sem dar passo para o lado
                massa = float(np.where(a[..., 3] > 0)[1].mean()); dx = int(round((centro - massa) * min(1.0, i / 4.0)))
            fr = fr.transform(fr.size, Image.AFFINE, (1, 0, -dx, 0, 1, baixo - base), Image.NEAREST)
        sheet.alpha_composite(fr, (i * size, 0))
    sheet.save(out_path)
    return sheet.size

if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args[0] in ('-h', '--help'):
        print(__doc__); sys.exit(1)
    name = args[0]; grids = {}; size = 128
    for a in args[1:]:
        k, _, v = a.partition('=')
        if k == 'tamanho': size = int(v)
        elif k in ('parado', 'ataque', 'morte'): grids[k] = v
        else: print('Argumento desconhecido:', a); sys.exit(1)
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'enemies')
    for k, suf in (('parado', 'idle'), ('ataque', 'attack'), ('morte', 'death')):
        if k not in grids: continue
        base = centro = None
        idle = os.path.join(out, name + '_idle.png')
        if k == 'morte' and os.path.exists(idle):          # a morte usa a linha de base do "parado"
            ia = np.array(Image.open(idle).convert('RGBA')); size_i = ia.shape[0]
            bots = [int(np.where(ia[:, j * size_i:(j + 1) * size_i, 3].max(1) > 0)[0].max()) for j in range(ia.shape[1] // size_i)]
            base = int(np.median(bots))
            centro = float(np.mean([np.where(ia[:, j * size_i:(j + 1) * size_i, 3] > 0)[1].mean() for j in range(ia.shape[1] // size_i)]))
        print(name, k, build(grids[k], os.path.join(out, name + '_' + suf + '.png'), size, base, centro))
