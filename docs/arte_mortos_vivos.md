# Arte do Zumbi, do Carniçal e da Sombra

Hoje os três usam **arte provisória** gerada por código (`python3 tools/gerar_mortos_vivos.py`). Para trocar pela sua, faça **3 grades por criatura** (parado, ataque, morte) e monte com `tools/montar_inimigo.py`, como no goblin. Formato igual ao dos outros inimigos (veja `docs/arte_animais.md`): grade 2 × 5 = 10 quadros, vistos **de frente**, fundo liso (magenta) ou transparente, pés na mesma linha, golpe no **5º quadro**; saída 1280×128.

```
python3 tools/montar_inimigo.py zombie parado=zumbi_parado.png ataque=zumbi_ataque.png morte=zumbi_morte.png
python3 tools/montar_inimigo.py ghoul  parado=carnical_parado.png ataque=carnical_ataque.png morte=carnical_morte.png
python3 tools/montar_inimigo.py shadow parado=sombra_parado.png ataque=sombra_ataque.png morte=sombra_morte.png
```

Estilo (todos): pixel art 16-bit sombrio de masmorra, contorno escuro, luz de tocha à esquerda, fundo magenta liso, mesma posição e escala em todos os quadros.

## Zumbi (`zombie`)
- **Parado:** `pixel art sprite sheet, 2 rows x 5 columns, 10 frames, a rotting zombie seen from the front, hunched, arms hanging forward, tattered brown rags, grey-green decayed skin, glowing pale yellow eyes, slow swaying idle cycle, dark fantasy dungeon style, 16-bit, black outline, flat magenta background`
- **Ataque:** `... the same zombie: lurches back (frames 1-3), lunges forward with both arms swinging down at the viewer at frame 5 (impact, biggest and closest), then shambles back (frames 6-10) ...`
- **Morte:** `... the same zombie: staggers, falls forward onto its knees and collapses face-down, lying still in the last 3 frames ...`

## Carniçal (`ghoul`)
- **Parado:** `... a gaunt ghoul seen from the front, hunched, pale grey skin stretched over bones, long black claws, glowing yellow eyes, tattered grave clothes, restless twitchy idle cycle ...`
- **Ataque:** `... the same ghoul: coils back (1-3), lunges and rakes both claws at the viewer at frame 5 (impact), recoils (6-10) ...`
- **Morte:** `... the same ghoul: shrieks, claws at the air, crumples to the floor and lies still ...`

## Sombra (`shadow`)
Translúcida: use fundo magenta e corpo de fumaça escura azulada, olhos ciano brilhantes.
- **Parado:** `... a wraith-like shadow seen from the front, hooded dark violet-blue smoke body with a tattered tail instead of legs, glowing cyan eyes, long thin arms, floating and drifting idle cycle ...`
- **Ataque:** `... the same shadow: draws back (1-3), surges forward and reaches long grasping hands at the viewer at frame 5 (impact), drifts back (6-10) ...`
- **Morte:** `... the same shadow: writhes, dissolves into wisps of smoke and fades away; the last frames are almost empty ...`

## Sons
Veja as linhas `zombie`, `ghoul` e `shadow` em `docs/sons.md`.
