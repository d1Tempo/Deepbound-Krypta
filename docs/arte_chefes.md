# Arte das cenas dos chefes

Cada chefe tem **duas cenas** de **640 × 400** (mesmo formato das cenas de descanso, morte e recruta), hoje com **arte provisória** (`python3 tools/gerar_cenas_chefes.py`):

| Chefe | Chegada | Queda |
|---|---|---|
| Clérigo Sombrio | `assets/ui/boss_clerigo_sombrio.png` | `assets/ui/boss_clerigo_sombrio_fall.png` |
| General Espectral | `assets/ui/boss_general_espectral.png` | `assets/ui/boss_general_espectral_fall.png` |
| Feiticeira dos Mortos | `assets/ui/boss_feiticeira_dos_mortos.png` | `assets/ui/boss_feiticeira_dos_mortos_fall.png` |

- O **alto da imagem (cerca de 30%)** deve ficar escuro e liso: o jogo escreve ali o título e as duas falas.
- Chegada: o chefe em pose de ameaça, de frente. Queda: o mesmo cenário, o chefe se desfazendo (fagulhas, poeira, luz apagando).

## Prompts (versão espectral, com as suas referências)

Referências escolhidas: **Clérigo** = capuz com caveira, cruz nas costas e correntes, corpo que vira chama azul (a da cruz), com o velho de cajado e caveiras e o corcunda de sinos como inspiração de idade e adereços; **General** = armadura com ombreiras e tórax brilhante (a 1ª), espadão com caveira na guarda (a do capuz azul) e o elfo de armadura com as pernas virando véu; **Feiticeira** = a mulher de capuz, vestido que some e correntes (a da lanterna) e as faixas rúnicas com orbe no cinto (a da caveira azul).

### Bloco comum das folhas de combate (cole antes da descrição do chefe)
`Sprite sheet, 2 rows x 5 columns = 10 animation frames of the SAME character, same size and same position in every cell, seen from the FRONT facing the viewer, full body centered, the bottom of the figure on the same baseline in all cells, flat solid magenta (#FF00FF) background, no text, no grid lines, no shadows on the ground, 16-bit pixel art, clean black outline, bold readable silhouette (it will be shown at 128x128 px), translucent pale-blue ghost look, lower body dissolving into mist with NO legs, floating above the ground.`

### Descrição de cada chefe (cole depois do bloco comum)
- **Clérigo Sombrio** — `an evil ghostly cleric: hooded skull face with glowing cyan eyes and a wispy beard of mist, tattered dark-blue hooded robe, a heavy wooden cross strapped across his back, rusty chains wrapped around his waist and wrists with a broken manacle hanging from one hand, ice-like clawed hands, the body below the waist turning into a twisting column of pale-blue spectral flame`
- **General Espectral** — `a towering ghostly general: a hooded skull with glowing blue eyes, spectral plate armor with large rounded pauldrons and engraved gauntlets, a glowing blue ribcage visible in the chest, a broad belt with a skull buckle, holding a huge glowing runic greatsword with a skull on the crossguard, below the waist the armor fades into long ragged strips of translucent veil and mist`
- **Feiticeira dos Mortos** — `a ghostly sorceress: a woman in a pale hood with long flowing hair and a thin crown of thorns, hollow glowing eyes, a long translucent gown that dissolves into drifting mist below the hips, runic cloth stoles hanging from her shoulders, a glowing orb at her belt, thin spectral chains floating around her, a tall staff topped with a glowing blue-violet orb, cold calm smile`

### Linha de animação (cole no fim; uma grade por linha)
- **Parado** — `Idle loop: slow floating bob of about 5% of the body height, robes, hair and mist swaying gently, eyes glowing; frame 10 almost identical to frame 1 for a seamless loop.`
- **Ataque** — `Attack animation: frames 1-3 wind up and pull back, frame 5 the strike at full extension (impact, bright flash), frames 6-10 return to the idle pose.` E acrescente o golpe de cada um:
  - Clérigo: `he lashes forward with the heavy chain and manacle like a flail, the cross on his back glowing`
  - General: `he swings the greatsword in a wide overhead slash, a blue trail following the blade`
  - Feiticeira: `she thrusts the staff forward, the orb flares and a beam of blue-violet energy bursts out`
- **Morte** — `Death animation: frames 1-3 recoil and flicker, frames 4-7 the body breaks apart into glowing blue particles and mist, frames 8-10 only a few fading sparks and a faint glow remain at the center, the last frame almost empty.`

### Cenas (640 × 400; gere maior, ex. 1280 × 800, e reduza)
Bloco comum: `dark fantasy illustration, 16:10, cinematic, the TOP 30% of the image is dark, empty and fading to black (space for text), the boss is centered in the lower 70% facing the viewer, translucent pale-blue ghost with glow, lower body dissolving into mist, floating above the floor, cold blue and teal lighting, no text, no watermark.`
- **Clérigo — chegada**: `... in a ruined crypt chapel with a desecrated altar and broken pews, [descrição do Clérigo], arms spread in a threatening pose, chains floating around him, green-blue mist on the floor`
- **General — chegada**: `... in a vast ancient war hall with torn banners and cracked stone columns, [descrição do General], both hands on the hilt of the greatsword planted in front of him, blue mist crawling on the floor`
- **Feiticeira — chegada**: `... in a circular necromancer's sanctum with floating runes, an empty stone throne and a stone sarcophagus behind her, [descrição da Feiticeira], one hand raised casting, swirling spectral ribbons of light around her`
- **Queda (os três)**: o mesmo prompt da chegada, mais `the figure is dissolving into glowing blue dust and sparks rising upward, becoming more transparent, the light fading, a hint of a smile as if saying "I will return", calm ominous aftermath mood`. Importante: **a mesma composição** da chegada (peça com a imagem da chegada como referência) para a queda parecer a continuação.

Dicas: peça a mesma descrição em todas as imagens do mesmo chefe (a folha e as duas cenas) para manter o rosto e a roupa. Se a névoa da base ficar dura depois de tirar o fundo magenta, me avise: dá para aplicar o desvanecer das pernas por código na montagem. Estilo: os prompts das cenas pedem pintura de fantasia sombria como nas suas referências; se preferir pixel art para combinar com as outras cenas do jogo, troque `dark fantasy illustration` por `16-bit pixel art scene`.

## Arte do chefe em combate
Por enquanto os chefes usam as folhas do zumbi (clérigo), do esqueleto (general) e da sombra (arquimago), em tamanho grande (`size: 4`, ocupam a casa inteira). Quando tiver arte própria, troque os arquivos em `js/combat/enemy-catalog.js` (campos `idle`, `attack`, `death`) e, no mesmo lugar, o campo `sound` pelos sons próprios (veja `docs/sons.md`).

## Aparência: espectros

Os três chefes são **espectros**: figuras de tom **azulado e translúcidas**, com as **pernas se desvanecendo aos poucos** (o corpo termina em névoa, sem pés), **flutuando no ar**. Vale para a arte de combate e para as cenas.
Ao pedir a uma IA de imagem, acrescente: *translucent ghost, pale blue glow, lower body fading into mist, no legs, floating above the ground*.
A arte atual é provisória: `python3 tools/gerar_chefes_espectrais.py` (folhas de combate, a partir do zumbi, do esqueleto e da sombra) e `python3 tools/gerar_cenas_chefes.py` (cenas).
