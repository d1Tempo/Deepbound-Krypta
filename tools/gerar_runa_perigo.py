#!/usr/bin/env python3
"""Gera a runa de PERIGO provisória: assets/walls/danger.png, danger_side_left.png e danger_side_right.png (160x160, sobre a pedra de base.png).
Avisa, na sala, que um dos corredores que saem dela tem armadilha. Troque os PNG pela sua arte quando quiser (mesmo tamanho, pedra de base.png).
Uso: python3 tools/gerar_runa_perigo.py"""
from PIL import Image, ImageDraw, ImageFilter

S = 160
base = Image.open("assets/walls/base.png").convert("RGBA")


def glyph(w, h):
    """Um triângulo de aviso com uma runa angulosa no meio, em vermelho, num quadro w x h (pixel art, desenhada em 40x40 e ampliada)."""
    g = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    red, hot, dark = (214, 40, 40, 255), (255, 120, 90, 255), (70, 8, 10, 255)
    d.polygon([(20, 3), (37, 34), (3, 34)], fill=dark)                       # fundo escuro do triângulo
    d.line([(20, 3), (37, 34), (3, 34), (20, 3)], fill=red, width=2)         # contorno
    d.line([(20, 12), (20, 25)], fill=hot, width=3)                          # runa: haste
    d.line([(14, 18), (20, 14), (26, 18)], fill=hot, width=2)                # runa: setas
    d.line([(15, 28), (25, 28)], fill=hot, width=2)                          # runa: base
    return g.resize((w, h), Image.NEAREST)


def make(name, gw):
    im = base.copy()
    g = glyph(gw, 88)
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    glow.paste(g, ((S - gw) // 2, 34), g)
    halo = glow.filter(ImageFilter.GaussianBlur(9))
    r, gr, b, a = halo.split()
    halo = Image.merge("RGBA", (r, gr, b, a.point(lambda v: min(255, int(v * 1.6)))))
    im = Image.alpha_composite(im, halo)
    im = Image.alpha_composite(im, glow)
    im.save("assets/walls/" + name)


make("danger.png", 88)
make("danger_side_left.png", 60)
make("danger_side_right.png", 60)
print("ok")
