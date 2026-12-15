# Arte das cenas dos chefes

Cada chefe tem **duas cenas** de **640 × 400** (mesmo formato das cenas de descanso, morte e recruta), hoje com **arte provisória** (`python3 tools/gerar_cenas_chefes.py`):

| Chefe | Chegada | Queda |
|---|---|---|
| Clérigo Sombrio (masmorras 5, 20, 35…) | `assets/ui/boss_clerigo_sombrio.png` | `assets/ui/boss_clerigo_sombrio_fall.png` |
| General Espectral (10, 25, 40…) | `assets/ui/boss_general_espectral.png` | `assets/ui/boss_general_espectral_fall.png` |
| Feiticeira dos Mortos (15, 30, 45…) | `assets/ui/boss_feiticeira_dos_mortos.png` | `assets/ui/boss_feiticeira_dos_mortos_fall.png` |

- O **alto da imagem (cerca de 30%)** deve ficar escuro e liso: o jogo escreve ali o título e as duas falas.
- Chegada: o chefe em pose de ameaça, de frente. Queda: o mesmo cenário, o chefe se desfazendo (fagulhas, poeira, luz apagando).

## Prompts sugeridos
- **Clérigo Sombrio** — `pixel art scene, 640x400, dark crypt chapel with a desecrated altar, an evil cleric in black hooded robes holding a spiked mace, sickly green glow in his hands and eyes, top third of the image dark and empty, 16-bit dark fantasy style, black outline`
- **General Espectral** — `... a towering spectral general in ancient plate armor with an empty helmet and glowing blue eyes, holding a huge sword, pale blue mist on the floor, ...`
- **Feiticeira dos Mortos** — `... a ghostly sorceress, a woman in a flowing dark violet gown and hood with long pale hair and a crown of thorns, staff topped with a glowing purple orb, floating purple runes in the air, cold smile, ...`
- Queda: o mesmo prompt com `the figure dissolving into dust and glowing sparks rising, the light fading, calm aftermath mood`.

## Arte do chefe em combate
Por enquanto os chefes usam as folhas do zumbi (clérigo), do esqueleto (general) e da sombra (arquimago), em tamanho grande (`size: 4`, ocupam a casa inteira). Quando tiver arte própria, troque os arquivos em `js/combat/enemy-catalog.js` (campos `idle`, `attack`, `death`) e, no mesmo lugar, o campo `sound` pelos sons próprios (veja `docs/sons.md`).
