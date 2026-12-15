/**
 * js/core/sfx-catalog.js
 * Catálogo dos efeitos sonoros (dados puros). Cada som tem um "stem": os arquivos ficam em assets/audio/sfx/<stem>_1.mp3, <stem>_2.mp3...
 * (também vale .ogg ou .wav). "variants" é quantas variações o jogo espera; ele sorteia uma a cada vez, sem repetir a anterior.
 * Quem tem menos arquivos que "variants" usa os que existem; quem não tem nenhum fica em silêncio (o jogo continua normal).
 * Campos: volume (0 a 1), pitch (variação aleatória de tom, 0.04 = ±4%), cooldown (ms mínimos entre dois toques do mesmo som),
 * desc (para que serve, em português), prompt (sugestão de pedido para o gerador de efeitos, em inglês), bus ('sfx').
 * Depois de colocar arquivos novos, rode:  python3 tools/sons.py   (atualiza o manifesto e mostra o que ainda falta).
 * O guia completo está em docs/sons.md.
 */
const SFX_CATALOG = {
  // --- já existentes ---------------------------------------------------------------------------------------------------------
  footstep:   { stem: 'passo',      variants: 4, volume: 0.5, pitch: 0, desc: 'Passo da equipe na pedra', prompt: 'single footstep on stone dungeon floor, dry, short' },
  lever:      { stem: 'mecha',      variants: 4, volume: 0.9, pitch: 0, desc: 'Alavanca ou mecanismo de parede', prompt: 'heavy stone dungeon lever being pulled, mechanical clunk with chains' },
  door_iron:  { stem: 'iron_door',  variants: 3, volume: 0.8, pitch: 0, desc: 'Porta de ferro, grade ou secreta abrindo', prompt: 'heavy iron dungeon door grinding open, rusty hinges, echo' },
  door_wood:  { stem: 'wooden_door', variants: 4, volume: 0.8, pitch: 0, desc: 'Porta de madeira abrindo', prompt: 'old wooden dungeon door creaking open slowly' },
  // --- ataque: o golpe de quem ataca ----------------------------------------------------------------------------------------
  swing_melee:   { stem: 'combat/swing_melee',   variants: 3, volume: 0.8, pitch: 0.05, desc: 'Personagem golpeia com arma corpo a corpo (toca ao começar o golpe)', prompt: 'sword swing whoosh through air, fast, short, no impact' },
  swing_unarmed: { stem: 'combat/swing_unarmed', variants: 2, volume: 0.8, pitch: 0.05, desc: 'Personagem ataca desarmado', prompt: 'fast punch swing whoosh, short' },
  bow_shot:      { stem: 'combat/bow_shot',      variants: 2, volume: 0.8, pitch: 0.05, desc: 'Disparo de arco', prompt: 'bow string release and arrow whoosh, short' },
  crossbow_shot: { stem: 'combat/crossbow_shot', variants: 2, volume: 0.8, pitch: 0.05, desc: 'Disparo de besta', prompt: 'crossbow trigger release with a twang and bolt flying, short' },
  sling_shot:    { stem: 'combat/sling_shot',    variants: 2, volume: 0.8, pitch: 0.05, desc: 'Disparo de funda', prompt: 'leather sling whirr and stone release, short' },
  // --- ataque: o resultado (toca no quadro de impacto, junto do sangue ou do vento) ------------------------------------------------
  impact_on_enemy: { stem: 'combat/impact_on_enemy', variants: 3, volume: 0.9, pitch: 0.06, desc: 'A equipe acerta o inimigo', prompt: 'blade hitting flesh and bone, meaty impact, short, dry' },
  impact_on_party: { stem: 'combat/impact_on_party', variants: 3, volume: 0.9, pitch: 0.06, desc: 'O inimigo acerta alguém da equipe', prompt: 'heavy hit on armor and flesh, painful thud, short' },
  impact_crit:     { stem: 'combat/impact_crit',     variants: 2, volume: 1.0, pitch: 0.04, desc: 'Golpe crítico (por cima do acerto comum)', prompt: 'brutal critical hit, heavy crunch and low boom, short' },
  miss_by_party:   { stem: 'combat/miss_by_party',   variants: 3, volume: 0.7, pitch: 0.06, desc: 'A equipe erra o golpe (vento)', prompt: 'weapon swish missing the target, air whoosh, short' },
  miss_by_enemy:   { stem: 'combat/miss_by_enemy',   variants: 3, volume: 0.7, pitch: 0.06, desc: 'O inimigo erra o golpe (vento)', prompt: 'weapon whoosh passing close, near miss, short' },
  weapon_break:    { stem: 'combat/weapon_break',    variants: 1, volume: 0.9, pitch: 0, desc: 'A arma quebra', prompt: 'sword blade snapping and metal pieces falling' },
  // --- inimigos --------------------------------------------------------------------------------------------------------------
  enemy_attack_goblin:       { stem: 'enemy/goblin_attack',  variants: 2, volume: 0.8, pitch: 0.05, desc: 'Goblin parte para o ataque (grito curto)', prompt: 'small goblin creature snarl and war cry, short, aggressive' },
  enemy_attack_skeleton:     { stem: 'enemy/skeleton_attack', variants: 2, volume: 0.8, pitch: 0.05, desc: 'Esqueleto ataca (ossos rangendo)', prompt: 'skeleton bones rattling and clacking as it lunges, short' },
  enemy_attack_giant_spider: { stem: 'enemy/spider_attack',  variants: 2, volume: 0.9, pitch: 0.05, desc: 'Aranha gigante investe (chiado)', prompt: 'giant spider hissing and clicking mandibles as it lunges, short' },
  enemy_die_goblin:          { stem: 'enemy/goblin_die',     variants: 2, volume: 0.8, pitch: 0.05, desc: 'Goblin morre', prompt: 'goblin creature death cry and fall, short' },
  enemy_die_skeleton:        { stem: 'enemy/skeleton_die',   variants: 2, volume: 0.8, pitch: 0.05, desc: 'Esqueleto desmonta', prompt: 'skeleton collapsing into a pile of bones, rattling' },
  enemy_die_giant_spider:    { stem: 'enemy/spider_die',     variants: 2, volume: 0.9, pitch: 0.05, desc: 'Aranha gigante morre', prompt: 'giant spider dying screech and curling up, squelch' },
  enemy_attack_giant_rat:    { stem: 'enemy/rat_attack',     variants: 2, volume: 0.8, pitch: 0.08, desc: 'Rato gigante morde (guincho)', prompt: 'giant rat shrill squeak and snarl as it lunges, short' },
  enemy_attack_wolf:         { stem: 'enemy/wolf_attack',    variants: 2, volume: 0.9, pitch: 0.05, desc: 'Lobo rosna e morde', prompt: 'wolf snarl and snapping bite as it lunges, short, aggressive' },
  enemy_die_giant_rat:       { stem: 'enemy/rat_die',        variants: 2, volume: 0.8, pitch: 0.08, desc: 'Rato gigante morre', prompt: 'giant rat dying squeal, short' },
  enemy_die_wolf:            { stem: 'enemy/wolf_die',       variants: 2, volume: 0.9, pitch: 0.05, desc: 'Lobo morre (ganido)', prompt: 'wolf whimper and howl cut short, dying, short' },
  enemy_attack_zombie:       { stem: 'enemy/zombie_attack', variants: 2, volume: 0.9, pitch: 0.05, desc: 'Zumbi geme e golpeia', prompt: 'zombie groan and a heavy wet swipe as it lunges, short, guttural' },
  enemy_die_zombie:          { stem: 'enemy/zombie_die', variants: 2, volume: 0.9, pitch: 0.05, desc: 'Zumbi desaba', prompt: 'zombie dying groan and a heavy wet collapse, short' },
  enemy_attack_ghoul:        { stem: 'enemy/ghoul_attack', variants: 2, volume: 0.9, pitch: 0.05, desc: 'Carniçal rosna e arranha', prompt: 'ghoul hissing snarl and claws slashing as it lunges, short, feral' },
  enemy_die_ghoul:           { stem: 'enemy/ghoul_die', variants: 2, volume: 0.9, pitch: 0.05, desc: 'Carniçal morre', prompt: 'ghoul dying shriek and rattling gasp, short' },
  enemy_attack_shadow:       { stem: 'enemy/shadow_attack', variants: 2, volume: 0.8, pitch: 0.05, desc: 'Sombra sussurra e toca', prompt: 'ghostly shadow whispering hiss and a cold draining touch as it lunges, short, ethereal' },
  enemy_die_shadow:          { stem: 'enemy/shadow_die', variants: 2, volume: 0.8, pitch: 0.05, desc: 'Sombra se dissipa', prompt: 'shadow wraith dissolving with a fading ghostly wail, short, ethereal' },
  venom_splash:              { stem: 'enemy/venom_splash',   variants: 2, volume: 0.9, pitch: 0.04, desc: 'Mordida que envenena: estouro de gosma verde', prompt: 'toxic green slime splatter burst with a wet hiss' },
  // --- equipe ----------------------------------------------------------------------------------------------------------------
  level_up:      { stem: 'party/level_up',    variants: 1, volume: 0.9, pitch: 0,    desc: 'Personagem sobe de nível', prompt: 'short triumphant magical chime rising upward with a soft heroic shimmer, level up jingle, about two seconds' },
  party_fall:    { stem: 'party/fall',        variants: 2, volume: 0.8, pitch: 0.04, desc: 'Personagem cai desacordado', prompt: 'adventurer groan and body falling to the ground, armor clatter' },
  trap_dart:       { stem: 'traps/dart',       variants: 2, volume: 0.8, pitch: 0.04, desc: 'Dardos saem da parede (armadilha)', prompt: 'several thin darts whizzing out of a stone wall and thudding into flesh and armor, short' },
  trap_guillotine: { stem: 'traps/guillotine', variants: 2, volume: 0.9, pitch: 0.03, desc: 'A lâmina de pêndulo despenca do teto (armadilha)', prompt: 'heavy swinging blade whoosh, chains rattling, then a metallic slash and clang, short' },
  trap_alarm:      { stem: 'traps/alarm',      variants: 1, volume: 0.9, pitch: 0,    desc: 'O gongo de alarme ressoa (armadilha)', prompt: 'a large bronze gong struck hard in a stone dungeon, long echoing reverb' },
  trap_disarm:     { stem: 'traps/disarm',     variants: 2, volume: 0.7, pitch: 0.04, desc: 'O ladino desarma uma armadilha', prompt: 'delicate lockpick tools clicking and a small mechanism releasing, short' },
  poison_tick:   { stem: 'party/poison_tick', variants: 3, volume: 0.8, pitch: 0.05, desc: 'Grito rápido de dor a cada Vida perdida por veneno (junto do flash verde no cartão)', prompt: 'very short sharp cry of pain, a quick pained gasp and yelp of a person, brief, dry' },
  poison_cured:  { stem: 'party/poison_cured', variants: 1, volume: 0.8, pitch: 0, desc: 'O veneno cessa', prompt: 'relieving magical purification chime and exhale' },
  // --- magias ----------------------------------------------------------------------------------------------------------------
  spell_arcane:    { stem: 'magic/arcane',    variants: 2, volume: 0.85, pitch: 0.04, desc: 'Dardo Mágico (energia arcana)', prompt: 'magic missile darts of arcane energy zapping, short' },
  spell_fire:      { stem: 'magic/fire',      variants: 2, volume: 0.9, pitch: 0.04, desc: 'Raio de Fogo e Bola de Fogo', prompt: 'fireball launch whoosh and explosion with roaring flames' },
  spell_ice:       { stem: 'magic/ice',       variants: 2, volume: 0.9, pitch: 0.04, desc: 'Raio de Gelo e Bola de Gelo', prompt: 'ice spell cast, frost crackle and shattering ice shards' },
  spell_lightning: { stem: 'magic/lightning', variants: 2, volume: 0.9, pitch: 0.04, desc: 'Relâmpago', prompt: 'lightning bolt strike crack and thunder, electric sizzle' },
  spell_holy:      { stem: 'magic/holy',      variants: 2, volume: 0.85, pitch: 0.04, desc: 'Chama Sagrada e Raio Guia (luz divina)', prompt: 'divine holy light descending with choir shimmer and bright chime' },
  spell_heal:      { stem: 'magic/heal',      variants: 2, volume: 0.8, pitch: 0.03, desc: 'Curar Ferimentos', prompt: 'soft healing magic, warm gentle chime sparkle rising' },
  // --- batalha ---------------------------------------------------------------------------------------------------------------
  battle_start:  { stem: 'battle/start',   variants: 1, volume: 0.8, pitch: 0, desc: 'A batalha começa', prompt: 'short tense battle start sting, war drum hit and metallic clash' },
  victory:       { stem: 'battle/victory', variants: 1, volume: 0.8, pitch: 0, desc: 'A equipe vence', prompt: 'short heroic victory fanfare, brass and relief, dungeon fantasy' },
  defeat:        { stem: 'battle/defeat',  variants: 1, volume: 0.8, pitch: 0, desc: 'Derrota total', prompt: 'short dark defeat sting, low doom drone and fading heartbeat' },
  flee:          { stem: 'battle/flee',    variants: 1, volume: 0.8, pitch: 0, desc: 'A equipe foge', prompt: 'hurried footsteps and gear rattling running away, short' },
  // --- itens e moedas --------------------------------------------------------------------------------------------------------
  drink_potion:  { stem: 'item/drink_potion', variants: 2, volume: 0.8, pitch: 0.04, desc: 'Beber uma poção', prompt: 'glass potion bottle cork pop and glug gulp, short' },
  eat:           { stem: 'item/eat',          variants: 2, volume: 0.7, pitch: 0.04, desc: 'Comer uma ração', prompt: 'biting and chewing dry bread, short' },
  scroll_read:   { stem: 'item/scroll_read',  variants: 2, volume: 0.8, pitch: 0.04, desc: 'Ler um pergaminho mágico', prompt: 'parchment scroll unrolling with a faint magical shimmer' },
  coin:          { stem: 'item/coin',         variants: 3, volume: 0.7, pitch: 0.05, cooldown: 60, desc: 'Moedas recebidas', prompt: 'gold coins jingling into a leather pouch, short' }
};
