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

# Segunda leva: monstros das masmorras fundas

Mesmo formato (folhas `assets/enemies/<id>_idle.png`, `_attack.png`, `_death.png`: uma fileira de 10 quadros de 128 × 128, fundo transparente, o golpe acerta no 5º quadro). Hoje com arte provisória (`python3 tools/gerar_mortos_vivos.py`). Aparecem do mapa 6 (ogro), 7 (múmia), 8 (espectro) e 9 (aparição). O ogro ocupa a casa inteira (como a aranha): desenhe-o grande, centralizado.

## Ogro (`ogre`)
- **Parado:** `... a huge brutish ogre seen from the front, hunched, thick tan skin, fur loincloth and leather straps, small red eyes, big hands hanging low, heavy breathing idle cycle ...`
- **Ataque:** `... the same ogre: raises a huge fist (1-3), slams it down at the viewer at frame 5 (impact), recovers (6-10) ...`
- **Morte:** `... the same ogre: staggers, falls to its knees and crashes face-down ...`

## Múmia (`mummy`)
- **Parado:** `... an ancient mummy seen from the front, wrapped in yellowed linen bandages with loose trailing ends, glowing orange eyes, stiff arms forward, slow swaying idle ...`
- **Ataque:** `... the same mummy: draws back (1-3), lunges and swings a stiff arm at the viewer at frame 5 (impact), recovers (6-10) ...`
- **Morte:** `... the same mummy: crumbles into dust and loose bandages, the last frames show a small pile ...`

## Espectro (`wraith`)
Translúcido: fundo magenta, corpo de névoa azul-acinzentada, olhos brancos.
- **Parado:** `... a pale blue-grey wraith seen from the front, hooded, tattered ghostly robes fading into mist, glowing white eyes, long thin hands, floating idle cycle ...`
- **Ataque:** `... the same wraith: recoils (1-3), surges forward and touches the viewer with a cold hand at frame 5 (impact), drifts back (6-10) ...`
- **Morte:** `... the same wraith: lets out a silent scream and dissolves into mist ...`

## Aparição (`wight`)
- **Parado:** `... a gaunt armored wight seen from the front, grey-green skin, rusted dark armor and a tattered cloak, glowing red eyes, holding a notched longsword, cold standing idle cycle ...`
- **Ataque:** `... the same wight: raises the sword (1-3), slashes down at the viewer at frame 5 (impact), recovers (6-10) ...`
- **Morte:** `... the same wight: drops the sword, collapses into a heap of armor and dust ...`

Sons: por enquanto reaproveitam os do zumbi (ogro e múmia), da sombra (espectro) e do esqueleto (aparição), pelo campo `sound` do catálogo (`js/combat/enemy-catalog.js`). Quando tiver sons próprios, adicione as linhas em `docs/sons.md` e troque o `sound`.
