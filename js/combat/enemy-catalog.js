/**
 * js/combat/enemy-catalog.js
 * Catálogo dos inimigos (dados puros). Números do SRD 5.1: CA, pontos de vida, bônus de ataque e dano.
 * O nome vem de I18n (enemy.<id>). Cada inimigo tem DUAS folhas de sprites (fila de quadros de 128x128, fundo transparente):
 *   assets/enemies/<id>_idle.png    parado, em posição de ataque (balança no lugar)
 *   assets/enemies/<id>_attack.png  atacando (recua, avança e golpeia); "impact" é o índice (a partir de 0) do quadro em que o golpe acerta: 4 = o 5º quadro, o do meio de 10
 * "dex" (Destreza) entra na iniciativa; "coins" [mín, máx] são os dobrões achados nos corpos quando a equipe vence.
 * "immuneStatus" (padrão []): estados das magias de controle a que é imune (asleep, stunned, slowed, confused, weakened); ver status.js.
 * "packTactics" (padrão false): o golpe do inimigo tem vantagem quando há outro inimigo na luta. "moves" (padrão 1): casas que anda por turno.
 * "size" (padrão 1): quantas das 4 posições da casa o inimigo ocupa (a aranha gigante ocupa as 4). "damageBonus": soma ao dano. "poison": { dc } a mordida pode envenenar.
 * "vulnerable"/"resistant": tipos de dano (slashing, piercing, bludgeoning, fire, cold, lightning, radiant, force) que ferem em dobro / pela metade.
 * "sluggish" (só zumbi): age em turnos alternados. "undeadFortitude" + "con": Fortitude dos Mortos. "paralyze" { dc, turns } e "drain" { fatigue }: efeitos do golpe do inimigo sobre a equipe.
 * "xp": pontos de experiência que a equipe ganha ao derrotá-lo (valores do ND do SRD; ver js/party/leveling.js).
 * "death" (opcional): folha da animação de morte (toca uma vez; o último quadro fica no chão por um instante e o corpo some). Sem ela, o inimigo derrotado desaba e some por efeito de código.
 * "ground" (0 a 1): a altura, no quadro, onde os pés tocam o chão (o desenho deixa uma folga embaixo); o jogo apoia esse ponto no chão da casa, para a sombra e o círculo do alvo ficarem sob os pés. Veja pelo último pixel opaco do idle: pé em y=117 de 128 dá 118/128 = 0,92.
 * "fps" é a velocidade de cada animação; "loop" repete. "scale" é a altura do quadro de 128x128 em alturas de parede (1 = o quadro tem a altura de uma parede); o boneco ocupa cerca de 70% do quadro.
 * Goblin, esqueleto e aranha têm arte definitiva (montada por tools/montar_inimigo.py a partir de grades 2x5 feitas por IA). Para trocar: substitua os PNGs e, se mudar o número de quadros, ajuste "frames".
 */
const EnemyCatalog = (function () {
  const FRAME = 128;
  const LIST = [
    { id: 'goblin', xp: 50,   name: 'Goblin',   ac: 15, hp: 7,  attackBonus: 4, damage: '1d6', dex: 14, coins: [1, 3], scale: 1.0, ground: 0.92,
      idle:   { file: 'assets/enemies/goblin_idle.png',     frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/goblin_attack.png',   frames: 10, fps: 15, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/goblin_death.png',    frames: 10, fps: 12, loop: false } },
    { id: 'skeleton', xp: 50, name: 'Esqueleto', ac: 13, hp: 13, attackBonus: 4, damage: '1d6', dex: 14, coins: [2, 4], scale: 1.15, ground: 0.94,
      idle:   { file: 'assets/enemies/skeleton_idle.png',   frames: 10, fps: 7, loop: true },
      attack: { file: 'assets/enemies/skeleton_attack.png', frames: 10, fps: 13, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/skeleton_death.png',  frames: 10, fps: 11, loop: false },
      undead: true, immuneStatus: ['asleep'], vulnerable: ['bludgeoning'], resistant: ['piercing'] },
    // Animais (SRD 5.1). Não carregam dobrões (coins [0, 0]). "packTactics": o golpe tem vantagem (rola duas vezes e fica com o melhor) quando outro inimigo está na luta.
    // "moves": quantas casas anda por turno para chegar à equipe (o lobo é veloz: 2). Arte provisória gerada por tools/gerar_animais.py.
    { id: 'giant_rat', xp: 25, name: 'Rato Gigante', ac: 12, hp: 7, attackBonus: 4, damage: '1d4', damageBonus: 2, dex: 15, coins: [0, 0], scale: 0.95, ground: 0.95, packTactics: true,
      figure: { w: 0.42, h: 0.5 },
      idle:   { file: 'assets/enemies/giant_rat_idle.png',   frames: 10, fps: 9, loop: true },
      attack: { file: 'assets/enemies/giant_rat_attack.png', frames: 10, fps: 16, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/giant_rat_death.png',  frames: 10, fps: 12, loop: false } },
    { id: 'wolf', xp: 50, name: 'Lobo', ac: 13, hp: 11, attackBonus: 4, damage: '2d4', damageBonus: 2, dex: 15, coins: [0, 0], scale: 1.1, ground: 0.95, packTactics: true, moves: 2,
      figure: { w: 0.52, h: 0.64 },
      idle:   { file: 'assets/enemies/wolf_idle.png',   frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/wolf_attack.png', frames: 10, fps: 15, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/wolf_death.png',  frames: 10, fps: 11, loop: false } },
    // Mortos-vivos (SRD 5.1). Todos imunes a Sono. Arte provisória gerada por tools/gerar_mortos_vivos.py.
    // Zumbi: "sluggish" (age em turnos alternados) e "undeadFortitude" (Fortitude dos Mortos: ao cair a 0 de Vida, teste de Constituição (CD 5 + dano) para ficar com 1; não vale contra dano radiante nem contra a Punição Divina). "con" é o atributo usado no teste.
    { id: 'zombie', xp: 50, name: 'Zumbi', ac: 8, hp: 22, attackBonus: 3, damage: '1d6', damageBonus: 1, dex: 6, con: 16, coins: [1, 3], scale: 1.1, ground: 0.95,
      sluggish: true, undeadFortitude: true, undead: true, immuneStatus: ['asleep'], vulnerable: [], resistant: [],
      idle:   { file: 'assets/enemies/zombie_idle.png',   frames: 10, fps: 6, loop: true },
      attack: { file: 'assets/enemies/zombie_attack.png', frames: 10, fps: 12, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/zombie_death.png',  frames: 10, fps: 10, loop: false } },
    // Carniçal: em grupo; as garras PARALISAM ("paralyze": { dc, turns }: teste de Constituição de quem foi ferido; quem falha perde as próximas "turns" vezes).
    { id: 'ghoul', xp: 200, name: 'Carniçal', ac: 12, hp: 22, attackBonus: 4, damage: '2d4', damageBonus: 2, dex: 15, coins: [2, 5], scale: 1.1, ground: 0.95,
      paralyze: { dc: 10, turns: 1 }, undead: true, immuneStatus: ['asleep'],
      idle:   { file: 'assets/enemies/ghoul_idle.png',   frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/ghoul_attack.png', frames: 10, fps: 14, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/ghoul_death.png',  frames: 10, fps: 11, loop: false } },
    // Sombra: resiste a golpes de arma comum (corte, perfuração e pancada; ainda não há armas mágicas) e é vulnerável ao dano radiante. O toque "drena" Fadiga ("drain": { fatigue }: tira esses pontos de Fadiga de quem foi ferido).
    { id: 'shadow', xp: 100, name: 'Sombra', ac: 12, hp: 16, attackBonus: 4, damage: '1d8', damageBonus: 2, dex: 14, coins: [0, 0], scale: 1.1, ground: 0.95,
      drain: { fatigue: 2 }, undead: true, immuneStatus: ['asleep'], vulnerable: ['radiant'], resistant: ['slashing', 'piercing', 'bludgeoning'],
      idle:   { file: 'assets/enemies/shadow_idle.png',   frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/shadow_attack.png', frames: 10, fps: 15, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/shadow_death.png',  frames: 10, fps: 11, loop: false } },
    // Aranha Gigante (SRD 5.1): ocupa a casa INTEIRA (size 4 = as quatro posições) e aparece grande, no centro. A mordida pode envenenar
    // (poison.dc: teste de Constituição de quem foi mordido). As teias queimam: vulnerável a fogo. "figure" é a parte do quadro que o corpo ocupa.
    { id: 'giant_spider', xp: 200, name: 'Aranha Gigante', ac: 14, hp: 26, attackBonus: 5, damage: '1d8', damageBonus: 3, dex: 16, coins: [4, 8], scale: 1.2, size: 4, ground: 0.915,
      figure: { w: 0.9, h: 0.62 }, poison: { dc: 11 }, vulnerable: ['fire'], resistant: [],
      idle:   { file: 'assets/enemies/giant_spider_idle.png',   frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/giant_spider_attack.png', frames: 10, fps: 15, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/giant_spider_death.png',  frames: 10, fps: 11, loop: false } },
    // SEGUNDA LEVA de inimigos fortes (masmorras fundas). Arte provisória (tools/gerar_mortos_vivos.py); sons: reaproveitam os de outros inimigos (campo "sound").
    // Ogro: ocupa a casa inteira, bate forte. Múmia: o olhar paralisa e queima fácil. Espectro e Aparição: o toque drena a Vida MÁXIMA (lifeDrain) até o descanso.
    { id: 'ogre', xp: 450, name: 'Ogro', ac: 11, hp: 59, attackBonus: 6, damage: '2d8', damageBonus: 4, dex: 8, coins: [8, 16], scale: 1.45, size: 4, ground: 0.94, sound: 'zombie',
      figure: { w: 0.7, h: 0.8 }, resistant: [], vulnerable: [],
      idle:   { file: 'assets/enemies/ogre_idle.png',   frames: 10, fps: 6, loop: true },
      attack: { file: 'assets/enemies/ogre_attack.png', frames: 10, fps: 12, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/ogre_death.png',  frames: 10, fps: 10, loop: false } },
    { id: 'mummy', xp: 450, name: 'Múmia', ac: 11, hp: 58, attackBonus: 5, damage: '2d6', damageBonus: 3, dex: 8, wis: 8, coins: [4, 10], scale: 1.2, ground: 0.94, sound: 'zombie',
      paralyze: { dc: 11, turns: 1 }, undead: true, immuneStatus: ['asleep'], vulnerable: ['fire'], resistant: ['necrotic'],
      idle:   { file: 'assets/enemies/mummy_idle.png',   frames: 10, fps: 6, loop: true },
      attack: { file: 'assets/enemies/mummy_attack.png', frames: 10, fps: 12, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/mummy_death.png',  frames: 10, fps: 10, loop: false } },
    { id: 'wraith', xp: 450, name: 'Espectro', ac: 13, hp: 36, attackBonus: 6, damage: '2d6', damageBonus: 2, dex: 16, coins: [0, 0], scale: 1.15, ground: 0.95, sound: 'shadow',
      lifeDrain: true, undead: true, immuneStatus: ['asleep'], vulnerable: ['radiant'], resistant: ['slashing', 'piercing', 'bludgeoning', 'necrotic'],
      idle:   { file: 'assets/enemies/wraith_idle.png',   frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/wraith_attack.png', frames: 10, fps: 15, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/wraith_death.png',  frames: 10, fps: 11, loop: false } },
    { id: 'wight', xp: 450, name: 'Aparição', ac: 14, hp: 45, attackBonus: 6, damage: '1d8', damageBonus: 3, dex: 14, coins: [6, 14], scale: 1.2, ground: 0.94, sound: 'skeleton',
      actions: 2, lifeDrain: true, undead: true, immuneStatus: ['asleep'], vulnerable: ['radiant'], resistant: ['necrotic'],
      idle:   { file: 'assets/enemies/wight_idle.png',   frames: 10, fps: 7, loop: true },
      attack: { file: 'assets/enemies/wight_attack.png', frames: 10, fps: 13, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/wight_death.png',  frames: 10, fps: 11, loop: false } },
    // CHEFES (js/combat/bosses.js): um a cada 5 masmorras, na sala do fim; a saída só abre quando caem. Ocupam a casa inteira. Três, do mais fraco ao mais forte.
    // "actions": ações por turno. "phase": ao chegar à metade da Vida mudam (rage = mais dano; summon = chama sombras). "ranged": acerta também a fileira de trás.
    // "heal": se cura ao ficar abaixo da metade (dice + bonus, "times" vezes). "ward": escudo mágico que absorve dano (amount), renovado de tempos em tempos.
    // "blast": a cada "every" turnos, uma explosão que fere toda a equipe. Aparência de espectro (azulada, translúcida, pernas se desvanecendo, flutuando): arte provisória gerada por tools/gerar_chefes_espectrais.py a partir do zumbi, do esqueleto e da sombra.
    { id: 'clerigo_sombrio', boss: true, sound: 'zombie', xp: 400, name: 'Clérigo Sombrio', ac: 13, hp: 40, attackBonus: 5, damage: '1d10', damageBonus: 2, dex: 10, coins: [20, 35], scale: 1.6, size: 4, ground: 0.94,
      figure: { w: 0.6, h: 0.8 }, actions: 1, heal: { dice: '2d8', bonus: 4, times: 2, below: 0.5 },
      idle:   { file: 'assets/enemies/clerigo_sombrio_idle.png',   frames: 10, fps: 6, loop: true },
      attack: { file: 'assets/enemies/clerigo_sombrio_attack.png', frames: 10, fps: 12, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/clerigo_sombrio_death.png',  frames: 10, fps: 10, loop: false } },
    { id: 'general_espectral', boss: true, sound: 'skeleton', xp: 700, name: 'General Espectral', ac: 16, hp: 70, attackBonus: 7, damage: '2d8', damageBonus: 2, dex: 12, coins: [30, 50], scale: 1.7, size: 4, ground: 0.94,
      figure: { w: 0.7, h: 0.8 }, actions: 2, phase: { rage: 3 }, drain: { fatigue: 2 }, undead: true, immuneStatus: ['asleep'], vulnerable: ['radiant'], resistant: ['slashing', 'piercing'],
      idle:   { file: 'assets/enemies/general_espectral_idle.png',   frames: 10, fps: 7, loop: true },
      attack: { file: 'assets/enemies/general_espectral_attack.png', frames: 10, fps: 13, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/general_espectral_death.png',  frames: 10, fps: 11, loop: false } },
    { id: 'feiticeira_dos_mortos', boss: true, sound: 'shadow', xp: 1000, name: 'Feiticeira dos Mortos', ac: 14, hp: 55, attackBonus: 7, damage: '2d10', damageBonus: 0, dex: 14, coins: [40, 70], scale: 1.6, size: 4, ground: 0.95,
      figure: { w: 0.6, h: 0.8 }, actions: 1, ranged: true, ward: { amount: 14 }, blast: { every: 3, dice: '2d6' }, phase: { summon: 'shadow' }, paralyze: { dc: 13, turns: 1 },
      undead: true, immuneStatus: ['asleep'], vulnerable: ['radiant'], resistant: ['necrotic'],
      idle:   { file: 'assets/enemies/feiticeira_dos_mortos_idle.png',   frames: 10, fps: 8, loop: true },
      attack: { file: 'assets/enemies/feiticeira_dos_mortos_attack.png', frames: 10, fps: 15, loop: false, impact: 4 },
      death:  { file: 'assets/enemies/feiticeira_dos_mortos_death.png',  frames: 10, fps: 11, loop: false } }
  ];
  const byId = {};
  for (const e of LIST) {
    const copy = Object.assign({ ground: 1, size: 1, damageBonus: 0, vulnerable: [], resistant: [], immuneStatus: [], xp: 0, moves: 1, packTactics: false, sluggish: false, undeadFortitude: false, con: 10, paralyze: null, drain: null, figure: { w: 0.46, h: 0.74 } }, e);
    Object.defineProperty(copy, 'name', { enumerable: true, get: () => I18n.t('enemy.' + e.id) });
    byId[e.id] = Object.freeze(copy);
  }
  function has(id) { return Object.prototype.hasOwnProperty.call(byId, id); }
  function get(id) { return has(id) ? byId[id] : null; }
  function all() { return Object.values(byId); }
  // Duração em milissegundos de uma animação (um ciclo inteiro) e o instante do impacto do golpe.
  function duration(anim) { return anim.frames / anim.fps * 1000; }
  // Tempo que o inimigo derrotado leva para cair e sumir: a animação de morte (se tiver) + o corpo parado no chão + o sumiço. Sem animação, o efeito curto de queda.
  const DEATH_HOLD_MS = 900, DEATH_FADE_MS = 500, DYING_FALLBACK_MS = 750;
  function dyingTime(type) { return type && type.death ? duration(type.death) + DEATH_HOLD_MS + DEATH_FADE_MS : DYING_FALLBACK_MS; }
  function impactTime(anim) { return anim.impact === undefined ? duration(anim) : anim.impact / anim.fps * 1000; }
  return { FRAME, has, get, all, duration, impactTime, dyingTime, DEATH_FADE_MS, DYING_FALLBACK_MS };
})();
