# Arte do Lobo e do Rato Gigante

Hoje os dois usam **arte provisória** gerada por código (`python3 tools/gerar_animais.py`). Para trocar pela sua, faça **3 grades por animal** (parado, ataque, morte) e monte com `tools/montar_inimigo.py`, como foi feito com o goblin.

## Formato (igual ao dos outros inimigos)
- Cada grade: **2 linhas × 5 colunas = 10 quadros**, fundo liso (magenta ou branco) ou transparente. Cada célula quadrada (ideal 256×256, grade de 1280×512).
- Vistos **de frente**, pés/patas na mesma linha em todos os quadros, o animal ocupando cerca de 70% da célula.
- **Ataque:** o golpe (mordida) acerta no **5º quadro** (o primeiro da segunda linha é o 6º; o 5º é o último da primeira linha).
- **Morte:** tomba, fica no chão (o último quadro é o corpo deitado) e some.
- Montagem (gera `assets/enemies/<id>_idle.png`, `_attack.png` e `_death.png`, 1280×128 cada):

```
python3 tools/montar_inimigo.py wolf parado=lobo_parado.png ataque=lobo_ataque.png morte=lobo_morte.png
python3 tools/montar_inimigo.py giant_rat parado=rato_parado.png ataque=rato_ataque.png morte=rato_morte.png
```

## Lobo (`wolf`)
Estilo: pixel art 16-bit sombrio de masmorra (como o goblin e o esqueleto), contorno escuro, luz de tocha à esquerda.

**Parado (10 quadros, ciclo em loop):**
> pixel art sprite sheet, 2 rows x 5 columns, 10 animation frames, a snarling grey wolf seen from the front in a low crouch, yellow eyes, ears back, fur ruff, subtle breathing and head sway cycle, dark fantasy dungeon style, 16-bit, black outline, flat magenta background, same position and scale in every frame, feet on the same line

**Ataque (10 quadros):**
> pixel art sprite sheet, 2 rows x 5 columns, 10 frames, the same grey wolf seen from the front: crouches back (frames 1-3), leaps toward the viewer and bites with jaws wide open at frame 5 (the impact frame, biggest and closest), then pulls back to the crouch (frames 6-10), dark fantasy 16-bit, black outline, flat magenta background

**Morte (10 quadros):**
> pixel art sprite sheet, 2 rows x 5 columns, 10 frames, the same grey wolf seen from the front: yelps, staggers, collapses onto its side and lies still on the floor in the last 3 frames, dark fantasy 16-bit, black outline, flat magenta background

## Rato gigante (`giant_rat`)
Do tamanho de um cão pequeno, pelo marrom sujo, olhos vermelhos, dentes de roedor, rabo rosado.

**Parado:**
> pixel art sprite sheet, 2 rows x 5 columns, 10 frames, a giant sewer rat the size of a dog seen from the front, hunched, dirty brown fur, red eyes, big yellow incisors, pink tail curled to the side, twitching whiskers and nose idle loop, dark fantasy dungeon 16-bit, black outline, flat magenta background, same position in every frame

**Ataque:**
> pixel art sprite sheet, 2 rows x 5 columns, 10 frames, the same giant rat seen from the front: rears back (1-3), lunges at the viewer biting with open mouth at frame 5 (impact, largest), recoils (6-10), dark fantasy 16-bit, black outline, flat magenta background

**Morte:**
> pixel art sprite sheet, 2 rows x 5 columns, 10 frames, the same giant rat: squeals, flips onto its side and lies still with legs curled in the last 3 frames, dark fantasy 16-bit, black outline, flat magenta background

## Sons (opcional; nomes em `docs/sons.md`)
`enemy/rat_attack_1..2.mp3`, `enemy/rat_die_1..2.mp3`, `enemy/wolf_attack_1..2.mp3`, `enemy/wolf_die_1..2.mp3` (depois `python3 tools/sons.py`). Sem os arquivos o jogo segue em silêncio nesses eventos.

## Ajustes no catálogo
Se o animal ficar grande ou pequeno demais na tela, ajuste `scale`, `figure` e `ground` em `js/combat/enemy-catalog.js` (veja o comentário no alto do arquivo).
