#!/usr/bin/env python3
"""Monta as folhas de sprites de um inimigo a partir das grades 2 linhas x 5 colunas (10 quadros) feitas por IA.
Uso:  python3 tools/montar_inimigo.py <id> <grade_idle.png> <grade_attack.png> [tamanho_do_quadro=128]
Ex.:  python3 tools/montar_inimigo.py goblin goblin_idle_grade.png goblin_attack_grade.png
Gera assets/enemies/<id>_idle.png e <id>_attack.png: UMA fileira de 10 quadros (tamanho x tamanho cada), fundo transparente.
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

def build(grid_path, out_path, size):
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
        sheet.alpha_composite(Image.fromarray(a), (i * size, 0))
    sheet.save(out_path)
    return sheet.size

if __name__ == '__main__':
    if len(sys.argv) < 4:
        print(__doc__); sys.exit(1)
    name, idle, atk = sys.argv[1:4]; size = int(sys.argv[4]) if len(sys.argv) > 4 else 128
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'enemies')
    print(name, 'parado', build(idle, os.path.join(out, name + '_idle.png'), size), 'ataque', build(atk, os.path.join(out, name + '_attack.png'), size))
