#!/usr/bin/env python3
"""Gera a textura PROVISÓRIA de papel velho e desbotado do Mapa Encantado: assets/ui/map_paper.png (800x600).
Para trocar pela sua arte, basta substituir o PNG (qualquer tamanho, de preferência 4:3: o jogo ajusta para cobrir a visão)."""
import os
import numpy as np
from PIL import Image, ImageFilter

W, H = 800, 600
rng = np.random.default_rng(1991)

def ruido(escala, amp=1.0):
    """Ruído suave (valor aleatório em grade pequena, ampliado com suavização)."""
    gw, gh = max(2, W // escala), max(2, H // escala)
    g = Image.fromarray((rng.random((gh, gw)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    return (np.array(g).astype(float) / 255.0 - 0.5) * amp

# fibras e manchas em várias escalas
t = (ruido(160, 1.0) * 0.55 + ruido(60, 1.0) * 0.30 + ruido(18, 1.0) * 0.18 + ruido(4, 1.0) * 0.10) * 0.45
grao = rng.normal(0, 1, (H, W)) * 0.035

# fibras longas, quase horizontais
fib = np.zeros((H, W))
for _ in range(900):
    x, y = rng.integers(0, W), rng.integers(0, H); n = rng.integers(10, 60); a = rng.uniform(-0.25, 0.25)
    for i in range(n):
        xx, yy = int(x + i), int(y + i * a)
        if 0 <= xx < W and 0 <= yy < H: fib[yy, xx] += rng.uniform(-0.05, 0.06)

# manchas de umidade (círculos fracos com borda mais escura) e pontinhos de ferrugem
mancha = np.zeros((H, W)); yy, xx = np.mgrid[0:H, 0:W]
for _ in range(7):
    cx, cy, r = rng.integers(0, W), rng.integers(0, H), rng.integers(50, 150)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r
    mancha += np.where(d < 1, 0.05 * np.maximum(1 - d, 0) ** 0.5, 0) + np.where(np.abs(d - 1) < 0.04, 0.045, 0) * rng.uniform(0.4, 1)
for _ in range(160):
    cx, cy = rng.integers(0, W), rng.integers(0, H); r = rng.uniform(0.8, 2.4)
    mancha += np.where(np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) < r, 0.22, 0)

# bordas escurecidas (envelhecimento) com irregularidade
dx = np.minimum(xx, W - 1 - xx) / (W / 2); dy = np.minimum(yy, H - 1 - yy) / (H / 2)
borda = np.clip(1 - np.minimum(dx * 1.1, dy * 1.4), 0, 1) ** 2.6
borda = np.clip(borda + ruido(30, 0.6) * borda, 0, 1)

claro = t + grao * 0.7 + fib * 0.7 - mancha * 0.5 - borda * 0.16
# cores: papel bege desbotado (pouco saturado), bordas puxando para marrom
base = np.array([214, 200, 165], float); escuro = np.array([186, 164, 120], float)   # tom das manchas e das bordas: só um pouco mais escuro que o papel
mix = np.clip(borda[..., None] * 0.8 + mancha[..., None] * 0.6, 0, 1)
img = (base * (1 - mix) + escuro * mix) * (1 + claro[..., None] * 0.3)
img = np.clip(img, 0, 255).astype(np.uint8)
out = Image.fromarray(img).filter(ImageFilter.GaussianBlur(0.4))
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui', 'map_paper.png')
out.save(dest, optimize=True); print(dest, out.size)
