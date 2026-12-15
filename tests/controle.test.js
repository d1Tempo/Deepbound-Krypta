/**
 * tests/controle.test.js
 * Estados dos inimigos e magias de controle: Sono, Riso Incontrolável, Comando, Maldição e o Raio de Gelo lento. Estados (Status), resolução, conjuração,
 * perda de vez no turno do inimigo, desvantagem do enfraquecido, imunidades e acordar com dano. Usa os arquivos reais. Rode:   node tests/controle.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js'];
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
return { player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { Status, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const nat = n => (n - 0.5) / 20;
const queue = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const m = i => PartyState.getMember(i);
const prog = i => m(i).character.progress;
const last = () => toasts[toasts.length - 1] && toasts[toasts.length - 1].m;
const allText = () => toasts.map(t => t.m).join(' | ');
let now = 5000000;
Enemies.setClock(() => now); Turns.setClock(() => now); Combat.setClock(() => now);
async function fresh() {
  await PartyState.init();
  Turns.stop(); Enemies.clear();
  player.x = 5; player.y = 10; player.dir = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS);
}
const spawn = (type, d, opts) => Enemies.create(type, 5, 10 - d, opts);

function run(ms) { const end = now + ms; while (now < end) { now += 50; Enemies.update(now); Turns.tick(now); } }
const initFoesFirst = n => queue(...Array(4).fill(nat(1)), ...Array(n).fill(nat(20)));
const hp0 = i => prog(i).hp;

(async function () {
  // ---------- catálogo
  const ids = i => SpellCatalog.forMember(m(i)).map(s => s.id);
  await fresh();
  eq('controle: tipos e durações', ['sleep', 'hideous_laughter', 'command', 'bane', 'ray_of_frost'].map(id => SpellCatalog.get(id).control.kind + ':' + SpellCatalog.get(id).control.dur), ['asleep:4', 'confused:3', 'stunned:1', 'weakened:4', 'slowed:3']);
  check('a maga tem Sono e Riso Incontrolável; a clériga, Comando e Maldição; o paladino nenhuma', ids(3).includes('sleep') && ids(3).includes('hideous_laughter') && ids(1).includes('command') && ids(1).includes('bane') && !ids(0).some(id => SpellCatalog.get(id).control));
  check('magias de controle contam como magias que atingem inimigos (não são cura nem poder)', ['sleep', 'command', 'bane', 'hideous_laughter'].every(id => SpellCatalog.isAttack(id)));
  check('esqueleto é imune a Sono; goblin não', EnemyCatalog.get('skeleton').immuneStatus.includes('asleep') && !EnemyCatalog.get('goblin').immuneStatus.includes('asleep'));

  // ---------- Status (unidade)
  const g = spawn('goblin', 3), sk = spawn('skeleton', 4);
  check('aplicar: goblin sim; esqueleto não dorme (imune)', Status.apply(g, 'asleep', 3) === true && Status.apply(sk, 'asleep', 3) === false && Status.has(g, 'asleep') && !Status.has(sk, 'asleep'));
  check('esqueleto aceita outros estados (atordoado)', Status.apply(sk, 'stunned', 1) === true);
  eq('lista de estados', Status.list(g), ['asleep']);
  eq('dormindo: perde a vez durante dur turnos e depois acorda', [1, 2, 3, 4].map(() => Status.startTurn(g, () => 0.9).skip), [true, true, true, false]);
  Status.apply(g, 'asleep', 3); Enemies.damage(g, 1);
  check('o dano acorda quem dorme', !Status.has(g, 'asleep'));
  Status.apply(g, 'stunned', 1);
  eq('atordoado: perde só a próxima vez', [Status.startTurn(g, () => 0.9).skip, Status.startTurn(g, () => 0.9).skip], [true, false]);
  Status.apply(g, 'slowed', 4);
  eq('lento: age em turnos alternados', [1, 2, 3, 4].map(() => Status.startTurn(g, () => 0.9).skip), [true, false, true, false]);
  Status.apply(g, 'confused', 3);
  eq('confuso: com sorteio baixo perde a vez, com alto age', [Status.startTurn(g, () => 0.1).skip, Status.startTurn(g, () => 0.9).skip], [true, false]);
  Status.apply(g, 'weakened', 2);
  eq('enfraquecido: ataca com desvantagem por dur turnos', [Status.startTurn(g, () => 0.9).weakened, Status.startTurn(g, () => 0.9).weakened, Status.startTurn(g, () => 0.9).weakened], [true, true, false]);
  Status.apply(g, 'stunned', 1); Status.apply(g, 'stunned', 3);
  eq('reaplicar renova a duração, sem somar', g.status.stunned.dur, 3);
  Status.clear(g);
  eq('limpar', Status.list(g), []);

  // ---------- resolução das magias
  await fresh();
  const a = spawn('goblin', 1, { slot: 0 }), b = spawn('goblin', 1, { slot: 1 }), c = spawn('goblin', 1, { slot: 2 });
  const caster = { attackBonus: 5, saveDc: 13 };
  const r1 = CombatRules.resolveSpell(SpellCatalog.get('sleep'), caster, [a, b, c], () => 0.5);          // 5d8 com 0.5 = 5 cada = 25; cada goblin tem 7: cabem 3
  eq('Sono: o total de Vida (5d8) adormece os três goblins (7 de Vida cada)', r1.map(r => r.applied), [true, true, true]);
  const r2 = CombatRules.resolveSpell(SpellCatalog.get('sleep'), caster, [a, b, c], () => 0.1);          // 5d8 com 0.1 = 1 cada = 5: nenhum cabe
  eq('Sono: com total baixo ninguém adormece', r2.map(r => r.applied), [false, false, false]);
  const skel = spawn('skeleton', 2, { slot: 0 });
  check('Sono: esqueleto imune', CombatRules.resolveSpell(SpellCatalog.get('sleep'), caster, [skel], () => 0.9)[0].immune === true);
  const e1 = CombatRules.resolveSpell(SpellCatalog.get('command'), caster, [a], queue(nat(2)))[0];
  const e2 = CombatRules.resolveSpell(SpellCatalog.get('command'), caster, [a], queue(nat(20)))[0];
  eq('Comando: teste de Sabedoria do inimigo contra a CD (2 falha, 20 resiste)', [e1.applied, e1.saved, e2.applied, e2.saved], [true, false, false, true]);
  eq('a magia de controle não causa dano', [e1.damage, e1.hit], [0, false]);

  // ---------- conjurar de verdade (Combat.cast)
  await fresh();
  const g1 = spawn('goblin', 1, { slot: 0 }), g2 = spawn('goblin', 1, { slot: 1 });
  const res = Combat.cast(3, 'sleep', g1, { rng: () => 0.5 });
  check('Sono conjurado: os dois goblins da casa dormem e o aviso diz quantos', res.ok && g1.status.asleep && g2.status.asleep && res.affected === 2 && /2 inimigos adormeceram\./.test(allText()), allText());
  check('o efeito é mostrado nos que foram afetados', fxPlayed.some(f => f.kind === 'arcane' && f.opts.targets.length === 2));
  Turns.stop(); Enemies.clear(); toasts.length = 0;
  const g3 = spawn('goblin', 1);
  const res2 = Combat.cast(3, 'hideous_laughter', g3, { rng: queue(nat(1)) });
  check('Riso Incontrolável: falhou no teste, está às gargalhadas', res2.ok && g3.status.confused && /gargalhadas/.test(allText()), allText());
  Turns.stop(); Enemies.clear(); toasts.length = 0;
  const g4 = spawn('goblin', 1);
  Combat.cast(3, 'hideous_laughter', g4, { rng: queue(nat(20)) });
  check('resistiu: sem estado e com aviso', !g4.status && /resistiu/.test(allText()) || (g4.status && !g4.status.confused), allText());
  Turns.stop(); Enemies.clear(); toasts.length = 0;
  const g5 = spawn('skeleton', 1);
  Combat.cast(3, 'sleep', g5, { rng: () => 0.9 });
  check('esqueleto: Sono não funciona e avisa', !Status.has(g5, 'asleep') && /Nenhum inimigo foi afetado/.test(allText()), allText());
  Turns.stop(); Enemies.clear(); toasts.length = 0;
  const g6 = spawn('goblin', 1);
  const fr = Combat.cast(3, 'ray_of_frost', g6, { rng: queue(nat(19), 0.5) });
  check('Raio de Gelo: acerta, fere e deixa lento', fr.ok && g6.hp < 7 && Status.has(g6, 'slowed') && /lento/.test(allText()), allText());
  Turns.stop(); Enemies.clear(); toasts.length = 0;
  const g7 = spawn('goblin', 1);
  Combat.cast(1, 'bane', g7, { rng: queue(nat(2)) });
  check('Maldição (clériga): inimigo enfraquecido', Status.has(g7, 'weakened'), allText());
  Turns.stop(); Enemies.clear();
  const g8 = spawn('goblin', 1);
  Combat.cast(1, 'command', g8, { rng: queue(nat(2)) });
  check('Comando (clériga): inimigo atordoado', Status.has(g8, 'stunned'), allText());
  Turns.stop(); Enemies.clear();

  // ---------- no turno do inimigo
  await fresh();
  const sleeper = spawn('goblin', 1);
  Status.apply(sleeper, 'asleep', 3);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.6, 0.6));
  const before = hp0(0);
  run(Turns.ENEMY_WAIT_MS + 1400);
  eq('inimigo dormindo não ataca e o aviso diz que dorme', [hp0(0), /dorme/.test(allText())], [before, true]);
  Turns.stop();
  await fresh();
  const stun = spawn('goblin', 1);
  Status.apply(stun, 'stunned', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.6, 0.6));
  const sb = hp0(0);
  run(Turns.ENEMY_WAIT_MS + 1400);
  check('atordoado perde a vez (avisa) e o estado acaba', hp0(0) === sb && /atordoado e perde a vez/.test(allText()) && !Status.has(stun, 'stunned'), allText());
  Turns.stop();
  await fresh();
  const weak = spawn('goblin', 1);
  Status.apply(weak, 'weakened', 4);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), nat(1), 0.6, 0.6));          // alvo; 19 e 1: com desvantagem vale o 1 natural (erra)
  const wb = hp0(0);
  run(Turns.ENEMY_WAIT_MS + 1100);
  eq('enfraquecido: com desvantagem o pior dado vale e o golpe erra', hp0(0), wb);
  Turns.stop();
  await fresh();
  const normal = spawn('goblin', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), nat(1), 0.6, 0.6));
  const nb = hp0(0);
  run(Turns.ENEMY_WAIT_MS + 1100);
  check('sem estado, o mesmo dado (19) acerta', hp0(0) < nb);
  Turns.stop();

  console.log('\nTestes dos estados e das magias de controle aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
