# Arte da história (cenas de abertura)

Quatro imagens (cada uma serve a **duas cenas seguidas** da abertura, de uma frase cada: 1-2 Pedralume e o Irmão Aurélio; 3-4 o rei e os anões; 5-6 os elfos; 7-8 a descida) de **640 × 400 px** (PNG) em `assets/ui/`. O alto da imagem (cerca de 30%) deve ficar escuro e vazio: o jogo escreve ali o título e as falas.
A arte atual é provisória, gerada por `python3 tools/gerar_cenas_historia.py`. Para trocar, basta substituir os arquivos com o mesmo nome.

| Arquivo | Cena | Prompt sugerido |
|---|---|---|
| `story_intro_1.png` | Pedralume à meia-noite | Dark fantasy painting, medieval village at night under a full moon, small castle on the hill, an old holy man holding a lantern in the foreground, pale green ghostly wisps rising from a catacomb entrance, dark sky at the top, 640x400, retro 1991 dungeon crawler style |
| `story_intro_2.png` | Sala do trono | Dark fantasy throne hall, an old king with a gold crown on a wooden throne, red banners, torches, a bearded dwarf warrior with helmet and a hooded dwarf woman cleric holding a holy symbol in front, dark upper area, 640x400, retro 1991 style |
| `story_intro_3.png` | Estrada dos bosques | Moonlit pine forest road, two elves seen from the front: a hooded rogue with daggers and a mage with a tall pointed hat and a glowing staff, dark upper area, 640x400, retro 1991 style |
| `story_intro_4.png` | Boca das catacumbas | Stone catacomb gate with a dark staircase going down, torches on both sides, four adventurers seen from behind (dwarf warrior, dwarf cleric, elf rogue, elf mage) and an old holy man with a lantern, dark upper area, 640x400, retro 1991 style |

As cenas dos chefes (`boss_<id>.png` e `boss_<id>_fall.png`) estão em `docs/arte_chefes.md`.
Se uma imagem faltar, a cena aparece sem arte, só com o texto.
