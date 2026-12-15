# Efeitos sonoros (guia)

Como trabalhamos: **você** cria os sons (por exemplo no ElevenLabs, em "Sound Effects") e **eu** cuido do código. O jogo lê o catálogo
`js/core/sfx-catalog.js`; cada som tem um nome-base ("stem") e variações numeradas. Se um arquivo não existe, aquele som simplesmente fica em silêncio.

## Como adicionar um som
1. Gere o efeito (curto e **seco**, sem música nem eco longo; cortar o silêncio do começo ajuda a sincronia). Exporte em **mp3** (ou ogg/wav).
2. Salve em `assets/audio/sfx/` com o nome `<stem>_1.mp3`, `<stem>_2.mp3`... (a tabela abaixo diz o nome exato). Quanto mais variações, menos repetitivo: o jogo sorteia uma por vez e nunca repete a anterior.
3. Rode `python3 tools/sons.py` (atualiza `assets/audio/sfx/manifest.json` e mostra o que falta). Se você não roda comandos, me peça: eu rodo e publico.
4. Teste no jogo. Teclas: **M** liga/desliga o som. No Console: `Sfx.play("swing_melee")` toca um som; `Sfx.setVolume("sfx", 0.5)` e `Sfx.setVolume("music", 0.3)` ajustam os volumes (a escolha fica guardada).

## Dicas de sincronia e volume
- O golpe do inimigo acerta uns **0,33 s** depois de começar a animação. Por isso há dois sons por ataque: o do **começo** (grito, swing, disparo) e o do **impacto** (acerto ou erro).
- Efeitos de impacto: 0,3 a 0,8 s. Gritos e magias: até 1 s. Vitória e derrota: até 3 s. Mais comprido que isso atrapalha a sequência dos turnos.
- Volume: deixe os arquivos com volume parecido (normalizados); o volume de cada som no jogo é ajustado no catálogo (campo `volume`), sem regerar o arquivo.

## Lista dos sons

| Situação | Arquivo (stem) | Variações | Pedido sugerido (inglês) | Status |
|---|---|---|---|---|
| Passo da equipe na pedra | `passo_N` | 4 | single footstep on stone dungeon floor, dry, short | ✅ 4/4 |
| Alavanca ou mecanismo de parede | `mecha_N` | 4 | heavy stone dungeon lever being pulled, mechanical clunk with chains | ✅ 4/4 |
| Porta de ferro, grade ou secreta abrindo | `iron_door_N` | 3 | heavy iron dungeon door grinding open, rusty hinges, echo | ✅ 3/3 |
| Porta de madeira abrindo | `wooden_door_N` | 4 | old wooden dungeon door creaking open slowly | ✅ 4/4 |
| Personagem golpeia com arma corpo a corpo (toca ao começar o golpe) | `combat/swing_melee_N` | 3 | sword swing whoosh through air, fast, short, no impact | ⬜ falta |
| Personagem ataca desarmado | `combat/swing_unarmed_N` | 2 | fast punch swing whoosh, short | ⬜ falta |
| Disparo de arco | `combat/bow_shot_N` | 2 | bow string release and arrow whoosh, short | ⬜ falta |
| Disparo de besta | `combat/crossbow_shot_N` | 2 | crossbow trigger release with a twang and bolt flying, short | ⬜ falta |
| Disparo de funda | `combat/sling_shot_N` | 2 | leather sling whirr and stone release, short | ⬜ falta |
| A equipe acerta o inimigo | `combat/impact_on_enemy_N` | 3 | blade hitting flesh and bone, meaty impact, short, dry | ⬜ falta |
| O inimigo acerta alguém da equipe | `combat/impact_on_party_N` | 3 | heavy hit on armor and flesh, painful thud, short | ⬜ falta |
| Golpe crítico (por cima do acerto comum) | `combat/impact_crit_N` | 2 | brutal critical hit, heavy crunch and low boom, short | ⬜ falta |
| A equipe erra o golpe (vento) | `combat/miss_by_party_N` | 3 | weapon swish missing the target, air whoosh, short | ⬜ falta |
| O inimigo erra o golpe (vento) | `combat/miss_by_enemy_N` | 3 | weapon whoosh passing close, near miss, short | ⬜ falta |
| A arma quebra | `combat/weapon_break_N` | 1 | sword blade snapping and metal pieces falling | ⬜ falta |
| Goblin parte para o ataque (grito curto) | `enemy/goblin_attack_N` | 2 | small goblin creature snarl and war cry, short, aggressive | ⬜ falta |
| Esqueleto ataca (ossos rangendo) | `enemy/skeleton_attack_N` | 2 | skeleton bones rattling and clacking as it lunges, short | ⬜ falta |
| Aranha gigante investe (chiado) | `enemy/spider_attack_N` | 2 | giant spider hissing and clicking mandibles as it lunges, short | ⬜ falta |
| Goblin morre | `enemy/goblin_die_N` | 2 | goblin creature death cry and fall, short | ⬜ falta |
| Esqueleto desmonta | `enemy/skeleton_die_N` | 2 | skeleton collapsing into a pile of bones, rattling | ⬜ falta |
| Aranha gigante morre | `enemy/spider_die_N` | 2 | giant spider dying screech and curling up, squelch | ⬜ falta |
| Rato gigante morde (guincho) | `enemy/rat_attack_N` | 2 | giant rat shrill squeak and snarl as it lunges, short | ⬜ falta |
| Lobo rosna e morde | `enemy/wolf_attack_N` | 2 | wolf snarl and snapping bite as it lunges, short, aggressive | ⬜ falta |
| Rato gigante morre | `enemy/rat_die_N` | 2 | giant rat dying squeal, short | ⬜ falta |
| Lobo morre (ganido) | `enemy/wolf_die_N` | 2 | wolf whimper and howl cut short, dying, short | ⬜ falta |
| Zumbi geme e golpeia | `enemy/zombie_attack_N` | 2 | zombie groan and a heavy wet swipe as it lunges, short, guttural | ⬜ falta |
| Zumbi desaba | `enemy/zombie_die_N` | 2 | zombie dying groan and a heavy wet collapse, short | ⬜ falta |
| Carniçal rosna e arranha | `enemy/ghoul_attack_N` | 2 | ghoul hissing snarl and claws slashing as it lunges, short, feral | ⬜ falta |
| Carniçal morre | `enemy/ghoul_die_N` | 2 | ghoul dying shriek and rattling gasp, short | ⬜ falta |
| Sombra sussurra e toca | `enemy/shadow_attack_N` | 2 | ghostly shadow whispering hiss and a cold draining touch as it lunges, short, ethereal | ⬜ falta |
| Sombra se dissipa | `enemy/shadow_die_N` | 2 | shadow wraith dissolving with a fading ghostly wail, short, ethereal | ⬜ falta |
| Personagem sobe de nível | `party/level_up_N` | 1 | short triumphant magical chime rising upward with a soft heroic shimmer, level up jingle, about two seconds | ⬜ falta |
| Mordida que envenena: estouro de gosma verde | `enemy/venom_splash_N` | 2 | toxic green slime splatter burst with a wet hiss | ⬜ falta |
| Personagem cai desacordado | `party/fall_N` | 2 | adventurer groan and body falling to the ground, armor clatter | ⬜ falta |
| Dardos saem da parede (armadilha) | `traps/dart_N` | 2 | several thin darts whizzing out of a stone wall and thudding into flesh and armor, short | ⬜ falta |
| A lâmina de pêndulo despenca do teto (armadilha) | `traps/guillotine_N` | 2 | heavy swinging blade whoosh, chains rattling, then a metallic slash and clang, short | ⬜ falta |
| O gongo de alarme ressoa (armadilha) | `traps/alarm_N` | 1 | a large bronze gong struck hard in a stone dungeon, long echoing reverb | ⬜ falta |
| O ladino desarma uma armadilha | `traps/disarm_N` | 2 | delicate lockpick tools clicking and a small mechanism releasing, short | ⬜ falta |
| Grito rápido de dor a cada Vida perdida por veneno (junto do flash verde no cartão) | `party/poison_tick_N` | 3 | very short sharp cry of pain, a quick pained gasp and yelp of a person, brief, dry | ⬜ falta |
| O veneno cessa | `party/poison_cured_N` | 1 | relieving magical purification chime and exhale | ⬜ falta |
| Dardo Mágico (energia arcana) | `magic/arcane_N` | 2 | magic missile darts of arcane energy zapping, short | ⬜ falta |
| Raio de Fogo e Bola de Fogo | `magic/fire_N` | 2 | fireball launch whoosh and explosion with roaring flames | ⬜ falta |
| Raio de Gelo e Bola de Gelo | `magic/ice_N` | 2 | ice spell cast, frost crackle and shattering ice shards | ⬜ falta |
| Relâmpago | `magic/lightning_N` | 2 | lightning bolt strike crack and thunder, electric sizzle | ⬜ falta |
| Chama Sagrada e Raio Guia (luz divina) | `magic/holy_N` | 2 | divine holy light descending with choir shimmer and bright chime | ⬜ falta |
| Curar Ferimentos | `magic/heal_N` | 2 | soft healing magic, warm gentle chime sparkle rising | ⬜ falta |
| A batalha começa | `battle/start_N` | 1 | short tense battle start sting, war drum hit and metallic clash | ⬜ falta |
| A equipe vence | `battle/victory_N` | 1 | short heroic victory fanfare, brass and relief, dungeon fantasy | ⬜ falta |
| Derrota total | `battle/defeat_N` | 1 | short dark defeat sting, low doom drone and fading heartbeat | ⬜ falta |
| A equipe foge | `battle/flee_N` | 1 | hurried footsteps and gear rattling running away, short | ⬜ falta |
| Beber uma poção | `item/drink_potion_N` | 2 | glass potion bottle cork pop and glug gulp, short | ⬜ falta |
| Comer uma ração | `item/eat_N` | 2 | biting and chewing dry bread, short | ⬜ falta |
| Ler um pergaminho mágico | `item/scroll_read_N` | 2 | parchment scroll unrolling with a faint magical shimmer | ⬜ falta |
| Moedas recebidas | `item/coin_N` | 3 | gold coins jingling into a leather pouch, short | ⬜ falta |

Música de fundo: `assets/audio/bgm/Crypt_of_Quiet_Ages.mp3`. Vento em laço: `assets/audio/sfx/vento_1.ogg`.

## Quando cada som toca (para eu ligar no código)

- `swing_*`, `bow_shot`, `crossbow_shot`, `sling_shot`: no começo do ataque de um personagem (conforme a arma).
- `impact_on_enemy`/`impact_on_party`/`miss_by_*`/`venom_splash`: junto da animação (sangue, vento ou gosma verde); `impact_crit` soma-se ao golpe crítico.
- `enemy_attack_<inimigo>`: quando o inimigo começa a animação de ataque; `enemy_die_<inimigo>`: quando cai.
- `spell_*`: junto da animação de cada magia; `spell_heal`: Curar Ferimentos. `poison_tick`: perda de Vida por veneno; `poison_cured`: veneno cessou.
- `battle_start`, `victory`, `defeat`, `flee`, `party_fall`, `weapon_break`, `drink_potion`, `eat`, `scroll_read`, `coin`.

Para um **novo inimigo**, basta criar `enemy_attack_<id>` e `enemy_die_<id>` no catálogo (me peça, ou copie uma linha existente).
