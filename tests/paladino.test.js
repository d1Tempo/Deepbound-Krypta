/**
 * tests/paladino.test.js
 * Poderes do paladino (todos gastam Fadiga): Mãos Consagradas (cura e cessa o veneno), Punição Divina (prepara o golpe; o dano radiante extra e a
 * Fadiga só vêm no acerto) e Sentido Divino (sente mortos-vivos por perto, com direção e distância). Cassian só conjura a partir do nível 2.
 * Usa os arquivos reais. Rode:   node tests/paladino.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/poison.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/combat-rules.js', 'combat/turns.js', 'party/paladin-powers.js', 'combat/combat.js'];
const source = `
const TILE_FREE = 0, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const document = { hidden: false };
const fatigueCalls = []; const PartyFatigue = { strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { player, PartyState, PartyInventory, CharacterPresets, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, PaladinPowers, CharacterRules, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { player, PartyState, CharacterPresets, Enemies, EnemyCatalog, SpellCatalog, Combat, Turns, PaladinPowers, CharacterRules, toasts, fxPlayed, fatigueCalls } = G;

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const nat = n => (n - 0.5) / 20;
const queue = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const m = i => PartyState.getMember(i);
const prog = i => m(i).character.progress;
const allText = () => toasts.map(t => t.m).join(' | ');
let now = 9000000;
Enemies.setClock(() => now); Turns.setClock(() => now); Combat.setClock(() => now);
async function fresh(level) {
  await PartyState.init(['preset-paladino-humano-m', 'preset-clerigo-anao-f', 'preset-ladino-elfo-m', 'preset-mago-elfo-f']);
  if (level > 1) { const raw = CharacterPresets.get('preset-paladino-humano-m'); raw.identity.level = level; PartyState.replaceMember(0, raw); }
  Turns.stop(); Enemies.clear(); PaladinPowers.reset();
  player.x = 5; player.y = 10; player.dir = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS);
}
const spawn = (type, x, y) => Enemies.create(type, x, y);

(async function () {
  // ---------- Catálogo
  await fresh(1);
  eq('Cassian nível 1 ainda não conjura: nenhum poder', SpellCatalog.forMember(m(0)).map(s => s.id), []);
  await fresh(2);
  eq('Cassian nível 2 conhece os três poderes', SpellCatalog.forMember(m(0)).map(s => s.id), ['lay_on_hands', 'divine_smite', 'divine_sense']);
  eq('custos de Fadiga: Mãos 2, Punição 2, Sentido 1', ['lay_on_hands', 'divine_smite', 'divine_sense'].map(id => SpellCatalog.get(id).cost), [2, 2, 1]);
  check('nenhum é magia de ataque (não vão para Combat.cast)', ['lay_on_hands', 'divine_smite', 'divine_sense'].every(id => !SpellCatalog.isAttack(id)));
  check('outros não os conhecem', [1, 2, 3].every(i => !SpellCatalog.forMember(m(i)).some(s => ['lay_on_hands', 'divine_smite', 'divine_sense'].includes(s.id))));
  check('nomes em português', SpellCatalog.get('lay_on_hands').name === 'Mãos Consagradas' && SpellCatalog.get('divine_smite').name === 'Punição Divina' && SpellCatalog.get('divine_sense').name === 'Sentido Divino');
  check('Acrobacia saiu do jogo', !('acrobatics' in CharacterRules.SKILLS) && CharacterPresets.all().every(p => !p.base.skillProficiencies.includes('acrobatics')));

  // ---------- Mãos Consagradas
  prog(2).hp = 2;                                              // o ladino, ferido
  const before = prog(2).hp;
  let r = Combat.heal(0, 'lay_on_hands', 2, { rng: queue(0.99, 0.99, 0.99) });
  check('Mãos Consagradas cura (2d6 máximo + Carisma) e gasta 2 de Fadiga', r.ok && r.amount === 8 && prog(2).hp === m(2).derived.maxHp && prog(2).hp > before && JSON.stringify(fatigueCalls) === '[[0,2]]', JSON.stringify([r, fatigueCalls]));
  fatigueCalls.length = 0;
  r = Combat.heal(0, 'lay_on_hands', 2);
  check('sem nada a curar não gasta nada', !r.ok && fatigueCalls.length === 0);
  prog(1).hp = prog(1).hp - 3; prog(1).poison = true;
  r = Combat.heal(0, 'lay_on_hands', 1, { rng: queue(0.5, 0.5, 0.5) });
  check('cessa o veneno, com a fala do toque consagrado', r.ok && r.curedPoison === true && !prog(1).poison && allText().includes('toque consagrado'), allText());

  // ---------- Punição Divina
  await fresh(2);
  let a = PaladinPowers.arm(0);
  check('fora de luta não prepara', !a.ok && a.reason === 'no_fight' && !PaladinPowers.isArmed(m(0)));
  const gob = spawn('goblin', 5, 9);                           // ao lado da equipe: a luta começa
  a = PaladinPowers.arm(0);
  check('com inimigo ao lado, prepara de graça (sem Fadiga)', a.ok && a.armed && PaladinPowers.isArmed(m(0)) && fatigueCalls.length === 0, JSON.stringify(a));
  a = PaladinPowers.arm(0);
  check('apertar de novo desprepara', a.ok && !a.armed && !PaladinPowers.isArmed(m(0)));
  PaladinPowers.arm(0);
  const withSmite = Combat.attack(0, gob, { rng: queue(nat(15), 0.99, 0.99, 0.99, 0.99, 0.99, 0.99) });
  check('o golpe acertou com a Punição: 2d8 extra (máximo 16) e a luz sagrada', withSmite.ok && withSmite.hit && withSmite.smite === true && fxPlayed.some(f => f.kind === 'holy') && allText().includes('luz sagrada'), JSON.stringify(withSmite));
  eq('a Fadiga: 1 do golpe e 2 da Punição (só agora)', fatigueCalls, [[0, 1], [0, 2]]);
  check('a preparação acabou depois de usada', !PaladinPowers.isArmed(m(0)));
  // o mesmo golpe sem a Punição causa exatamente 16 a menos
  await fresh(2);
  const gob2 = spawn('goblin', 5, 9);
  const plain = Combat.attack(0, gob2, { rng: queue(nat(15), 0.99, 0.99, 0.99, 0.99, 0.99, 0.99) });
  check('sem a Punição, o mesmo golpe causa 16 a menos', plain.hit && !plain.smite && withSmite.damage - plain.damage === 16, [withSmite.damage, plain.damage].join(' vs '));
  // errar não gasta nem consome
  await fresh(2);
  const gob3 = spawn('goblin', 5, 9);
  PaladinPowers.arm(0);
  const missed = Combat.attack(0, gob3, { rng: queue(nat(2)) });
  check('errou: nada de Punição gasta, e continua preparada', !missed.hit && !missed.smite && JSON.stringify(fatigueCalls) === '[[0,1]]' && PaladinPowers.isArmed(m(0)), JSON.stringify([missed, fatigueCalls]));
  // consume direto: morto-vivo leva 1d8 a mais; arma de longo alcance não usa; afinidade radiante
  const fixed = () => 0.99;
  const gobT = EnemyCatalog.get('goblin'), skelT = EnemyCatalog.get('skeleton');
  check('contra mortos-vivos, 2d8 + 1d8 (24 no máximo); contra goblin, 16', PaladinPowers.consume(0, {}, skelT, fixed).damage === 24 && (PaladinPowers.arm(0), PaladinPowers.consume(0, {}, gobT, fixed).damage === 16));
  PaladinPowers.arm(0);
  check('arma de longo alcance não gasta a Punição', PaladinPowers.consume(0, { ammoType: 'arrow' }, gobT, fixed) === null && PaladinPowers.isArmed(m(0)));
  // a batalha acaba: desprepara sem gastar
  Enemies.clear(); Turns.stop(); fatigueCalls.length = 0;
  check('fim da batalha: a preparação some sem gasto', !PaladinPowers.isArmed(m(0)) && fatigueCalls.length === 0);

  // ---------- Sentido Divino
  await fresh(2);
  let s = PaladinPowers.sense(0);
  check('nenhum morto-vivo: a calma, e gasta 1 de Fadiga', s.ok && s.found === 0 && allText().includes('nenhuma presença profana') && JSON.stringify(fatigueCalls) === '[[0,1]]', allText());
  spawn('goblin', 5, 9);                                       // goblin não é morto-vivo
  toasts.length = 0; Enemies.clear();
  const place = (x, y) => { Enemies.clear(); spawn('skeleton', x, y); toasts.length = 0; return PaladinPowers.sense(0); };
  player.dir = 0;                                              // de frente para o norte
  eq('à frente, bem perto', (s = place(5, 7), [s.dir, s.range]), ['front', 'near']);
  eq('atrás', (s = place(5, 13), [s.dir]), ['back']);
  eq('à direita (leste), não muito longe', (s = place(9, 10), [s.dir, s.range]), ['right', 'mid']);
  eq('à esquerda (oeste)', (s = place(1, 10), [s.dir]), ['left']);
  eq('ao longe: 7 casas à frente', (s = place(5, 3), [s.dir, s.range]), ['front', 'far']);
  player.dir = 1;                                              // de frente para o leste: o que era à direita passa a ser atrás
  eq('virando para o leste, o esqueleto a leste fica à frente', (s = place(9, 10), [s.dir]), ['front']);
  eq('e o do norte fica à esquerda', (s = place(5, 7), [s.dir]), ['left']);
  check('a fala diz a direção e a distância', allText().includes('presença profana à esquerda, bem perto'), allText());
  s = place(5, 0);
  check('longe demais (mais de 8 casas): nada', s.ok && s.found === 0);
  // esqueleto morto não conta; em batalha não funciona
  Enemies.clear(); const sk = spawn('skeleton', 5, 7); sk.hp = 0; toasts.length = 0;
  check('esqueleto morto não conta', PaladinPowers.sense(0).found === 0);
  Enemies.clear(); spawn('goblin', 5, 9); Turns.start({ opener: 0 }); fatigueCalls.length = 0; toasts.length = 0;
  const inBattle = PaladinPowers.sense(0);
  check('em batalha (turnos) não funciona e não gasta', !inBattle.ok && inBattle.reason === 'battle' && fatigueCalls.length === 0 && allText().includes('batalha'));
  Turns.stop(); Enemies.clear();
  check('o esqueleto é o morto-vivo do catálogo', EnemyCatalog.get('skeleton').undead === true && !EnemyCatalog.get('goblin').undead && !EnemyCatalog.get('giant_spider').undead);

  console.log(`Testes do paladino aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('\nFALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
