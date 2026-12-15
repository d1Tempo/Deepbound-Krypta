/**
 * js/combat/spells.js
 * Catálogo das magias de ATAQUE (dados puros, números do SRD 5.1). O nome vem de I18n (spell.<id>).
 *   level   0 = truque; 1 = magia de 1º nível; 3 = só em pergaminho (os personagens são de nível 1 e não evoluem)
 *   cure_wounds (heal): magia de CURA do clérigo, em um aliado (1d8 + Sabedoria); cura também o veneno. Pode ser usada fora do combate.
 *   roll    'attack' (d20 + bônus de ataque de magia contra a CA; 20 natural é crítico), 'auto' (acerta sempre: Dardo Mágico) ou
 *           'save' (o inimigo faz um teste de resistência de Destreza contra a CD da magia; onSave: 'half' = metade do dano, 'none' = nada)
 *   area    'single' (o alvo), 'cell' (todos os inimigos da casa do alvo) ou 'line' (todos os inimigos na linha reta à frente)
 *   element define a animação: 'arcane' | 'fire' | 'ice' | 'lightning' | 'holy'
 *   control (magias de controle, sem dano, ou com um efeito extra): { kind, dur } = o estado (js/combat/status.js) e por quantos turnos do inimigo.
 *           roll 'control': o inimigo faz um teste de resistência (saveAbility: wis, cha, ...) contra a CD da magia; se falha, sofre o estado. Sem teste se tiver
 *           pool (Sono: um total de Vida, 5d8, que adormece os mais fracos da casa primeiro). Em roll 'attack' (Raio de Gelo), o estado vem do acerto.
 *   classes quem a conhece (a partir da lista de truques e magias da classe); scrollOnly: só existe em pergaminho
 * Custo: conjurar gasta Fadiga (diretriz 14): 1 por nível da magia, truque = 1. Ler um pergaminho não gasta Fadiga.
 */
const SpellCatalog = (function () {
  const LIST = [
    { id: 'fire_bolt',      level: 0, roll: 'attack', dice: '1d10', area: 'single', element: 'fire',      classes: ['wizard'] },
    { id: 'ray_of_frost',   level: 0, roll: 'attack', dice: '1d8',  area: 'single', element: 'ice',       classes: ['wizard'], control: { kind: 'slowed', dur: 3 } },
    { id: 'sacred_flame',   level: 0, roll: 'save',   dice: '1d8',  area: 'single', element: 'holy',      classes: ['cleric'], onSave: 'none' },
    { id: 'magic_missile',  level: 1, roll: 'auto',   dice: '1d4',  bonus: 1, darts: 3, area: 'single', element: 'arcane', classes: ['wizard'] },
    { id: 'guiding_bolt',   level: 1, roll: 'attack', dice: '4d6',  area: 'single', element: 'holy',      classes: ['cleric'] },
    // Magias de CONTROLE (SRD 5.1, nível 1): enfraquecer, atordoar, confundir e adormecer. Não causam dano.
    { id: 'sleep',             level: 1, roll: 'control', area: 'cell',   element: 'arcane', classes: ['wizard'], control: { kind: 'asleep',   dur: 4 }, pool: '5d8' },
    { id: 'hideous_laughter',  level: 1, roll: 'control', area: 'single', element: 'arcane', classes: ['wizard'], control: { kind: 'confused', dur: 3 }, saveAbility: 'wis' },
    { id: 'command',           level: 1, roll: 'control', area: 'single', element: 'holy',   classes: ['cleric'], control: { kind: 'stunned',  dur: 1 }, saveAbility: 'wis' },
    { id: 'bane',              level: 1, roll: 'control', area: 'cell',   element: 'holy',   classes: ['cleric'], control: { kind: 'weakened', dur: 4 }, saveAbility: 'cha' },
    { id: 'cure_wounds',    level: 1, roll: 'heal',   dice: '1d8',  area: 'ally',   element: 'holy',      classes: ['cleric'], heal: true },
    // Poderes do PALADINO (gastam Fadiga como as magias; não são pergaminho). lay_on_hands: cura um aliado (2d6 + Carisma) e cessa o veneno;
    // divine_smite (power 'smite'): prepara o próximo golpe corpo a corpo, que causa dano radiante extra (2d8, +1d8 contra mortos-vivos) e gasta a Fadiga ao acertar;
    // divine_sense (power 'sense'): sente a presença profana (mortos-vivos) por perto, fora de batalha. Ver js/party/paladin-powers.js.
    { id: 'lay_on_hands',   level: 1, roll: 'heal', dice: '2d6', area: 'ally', element: 'holy', classes: ['paladin'], heal: true, cost: 2 },
    { id: 'divine_smite',   level: 1, power: 'smite', element: 'holy', classes: ['paladin'], cost: 2 },
    { id: 'divine_sense',   level: 1, power: 'sense', element: 'holy', classes: ['paladin'], cost: 1 },
    { id: 'fireball',       level: 3, roll: 'save',   dice: '8d6',  area: 'cell',   element: 'fire',      classes: [], onSave: 'half', scrollOnly: true },
    { id: 'ice_ball',       level: 3, roll: 'save',   dice: '6d6',  area: 'cell',   element: 'ice',       classes: [], onSave: 'half', scrollOnly: true },
    { id: 'lightning_bolt', level: 3, roll: 'save',   dice: '8d6',  area: 'line',   element: 'lightning', classes: [], onSave: 'half', scrollOnly: true }
  ];
  // Tipo de dano de cada efeito (para fraquezas e resistências dos inimigos).
  const DAMAGE_TYPE = { arcane: 'force', fire: 'fire', ice: 'cold', lightning: 'lightning', holy: 'radiant' };
  const byId = {};
  for (const s of LIST) {
    const copy = Object.assign({ cost: Math.max(1, s.level), damageType: DAMAGE_TYPE[s.element] }, s);
    Object.defineProperty(copy, 'name', { enumerable: true, get: () => I18n.t('spell.' + s.id) });
    Object.defineProperty(copy, 'description', { enumerable: true, get: () => I18n.t('spell.' + s.id + '.desc') });
    byId[s.id] = Object.freeze(copy);
  }
  function has(id) { return Object.prototype.hasOwnProperty.call(byId, id); }
  function get(id) { return has(id) ? byId[id] : null; }
  function all() { return Object.values(byId); }
  // Magia de ataque (acerta inimigos); as de cura (heal) são outra coisa: acertam aliados.
  function isAttack(id) { return has(id) && !byId[id].heal && !byId[id].power; }
  // Magias de ataque que o personagem conhece: da classe, e só se ele conjura (truques e magias de 1º nível).
  function forMember(member) {
    const sc = member && member.derived && member.derived.spellcasting;
    if (!sc) return [];
    const cls = member.character.identity.class;
    return LIST.filter(s => !s.scrollOnly && s.classes.includes(cls) && (s.level === 0 ? sc.cantrips > 0 : (sc.slots && sc.slots.length > 0 && sc.slots[0] > 0))).map(s => byId[s.id]);
  }
  return { has, get, all, isAttack, forMember };
})();
