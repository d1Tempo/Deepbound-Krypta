/**
 * tests/mortos-vivos.test.js
 * Mortos-vivos (zumbi, carniçal, sombra): catálogo, zumbi lento, Fortitude dos Mortos, resistência da sombra a armas comuns, dreno de Fadiga, paralisia do carniçal
 * (resistir, perder a vez, acabar com a luta) e a tabela de aparição. Usa os arquivos reais. Rode:   node tests/mortos-vivos.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/paralysis.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js', 'dungeon/spawn-table.js'];
const source = `
const TILE_FREE = 0, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const document = { hidden: false };
const Rng = { random: Math.random };
const fatigueCalls = []; const PartyFatigue = { drain(i, n) { const p = PartyState.getMember(i).character.progress; const l = Math.min(n, p.fp); p.fp -= l; return l; }, strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, Paralysis, SpawnTable, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { Status, Paralysis, SpawnTable, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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
  await fresh();
  // ---------- catálogo
  const Z = EnemyCatalog.get('zombie'), Gh = EnemyCatalog.get('ghoul'), Sh = EnemyCatalog.get('shadow');
  check('os três são mortos-vivos e imunes a Sono', [Z, Gh, Sh].every(t => t.undead && t.immuneStatus.includes('asleep')));
  check('zumbi: lento, Fortitude dos Mortos, CA 8 e 22 de Vida', Z.sluggish && Z.undeadFortitude && Z.ac === 8 && Z.hp === 22);
  check('carniçal paraliza (CD 10); sombra drena 2 de Fadiga', Gh.paralyze.dc === 10 && Gh.paralyze.turns === 1 && Sh.drain.fatigue === 2);
  eq('sombra: resiste a arma comum e é vulnerável a radiante', [CombatRules.affinity(Sh, 'slashing'), CombatRules.affinity(Sh, 'piercing'), CombatRules.affinity(Sh, 'bludgeoning'), CombatRules.affinity(Sh, 'radiant'), CombatRules.affinity(Sh, 'fire')], ['resistant', 'resistant', 'resistant', 'vulnerable', null]);
  check('os outros inimigos não têm as novas manias', ['goblin', 'skeleton', 'wolf', 'giant_spider'].every(id => { const t = EnemyCatalog.get(id); return !t.sluggish && !t.undeadFortitude && !t.paralyze && !t.drain; }));

  // ---------- zumbi lento
  const z = spawn('zombie', 3);
  eq('zumbi age em turnos alternados (perde a vez, age, perde, age)', [1, 2, 3, 4].map(() => { const st = Status.startTurn(z, () => 0.9); return st.skip ? st.kind : 'age'; }), ['sluggish', 'age', 'sluggish', 'age']);
  const g0 = spawn('goblin', 3, { slot: 1 });
  check('o goblin não é lento', !Status.startTurn(g0, () => 0.9).skip);

  // ---------- Fortitude dos Mortos
  Enemies.clear();
  let zz = spawn('zombie', 3); zz.hp = 5;
  let r = Enemies.damage(zz, 6, { rng: () => nat(10), damageType: 'slashing' });        // 10 + 3 = 13 >= 5 + 6
  check('Fortitude: o teste passa, ele fica com 1 de Vida e não morre', !r.killed && r.fortified && zz.hp === 1, JSON.stringify(r));
  zz = spawn('zombie', 3, { slot: 1 }); zz.hp = 5;
  r = Enemies.damage(zz, 6, { rng: () => nat(2), damageType: 'slashing' });             // 2 + 3 = 5 < 11
  check('Fortitude: o teste falha e ele morre', r.killed && !r.fortified && zz.hp === 0);
  zz = spawn('zombie', 3, { slot: 2 }); zz.hp = 5;
  r = Enemies.damage(zz, 6, { rng: () => nat(20), damageType: 'radiant' });
  check('dano radiante ignora a Fortitude', r.killed && !r.fortified);
  zz = spawn('zombie', 3, { slot: 3 }); zz.hp = 5;
  r = Enemies.damage(zz, 6, { rng: () => nat(20), noFortitude: true });
  check('golpe crítico / Punição Divina ignoram a Fortitude (noFortitude)', r.killed);
  const gb = spawn('goblin', 2); gb.hp = 3;
  check('goblin cai normalmente', Enemies.damage(gb, 9, { rng: () => nat(20) }).killed);
  Enemies.clear();
  zz = spawn('zombie', 2); zz.hp = 22;
  check('dano que não zera não testa nada', !Enemies.damage(zz, 4, { rng: () => nat(20) }).fortified && zz.hp === 18);

  // Combat.attack de verdade: o zumbi com 1 de Vida resiste ao golpe (sem crítico) e a mensagem avisa
  await fresh();
  const zc = spawn('zombie', 1); zc.hp = 1;
  const at = Combat.attack(0, zc, { rng: () => nat(15) });
  check('ataque do guerreiro: zumbi com 1 de Vida resiste (Fortitude) e o aviso aparece', at.ok && at.hit && !at.killed && zc.hp === 1 && /se recusa a cair/.test(allText()), allText());
  Turns.stop(); Enemies.clear();

  // ---------- dreno de Fadiga (sombra)
  await fresh();
  spawn('shadow', 1);
  const fp0 = prog(0).fp;
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.5, 0.5));
  run(Turns.ENEMY_WAIT_MS + 1400);
  check('a sombra acerta: o alvo perde Vida e 2 de Fadiga, com aviso', prog(0).hp < 13 && prog(0).fp === fp0 - 2 && /suga as forças/.test(allText()), JSON.stringify([prog(0).hp, prog(0).fp, fp0]) + ' ' + allText());
  Turns.stop();
  await fresh();
  spawn('shadow', 1); prog(0).fp = 1;
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.5, 0.5));
  run(Turns.ENEMY_WAIT_MS + 1400);
  eq('a Fadiga nunca fica abaixo de 0', prog(0).fp, 0);
  Turns.stop();
  await fresh();
  spawn('shadow', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(1), 0.5, 0.5));
  const fpMiss = prog(0).fp;
  run(Turns.ENEMY_WAIT_MS + 1400);
  eq('errou: sem dreno', prog(0).fp, fpMiss);
  Turns.stop();

  // ---------- paralisia (carniçal)
  await fresh();
  check('paralisia: aplicar, perder uma vez e acabar', Paralysis.apply(0, 1) && Paralysis.is(0) && Paralysis.consume(0) && !Paralysis.is(0) && !Paralysis.consume(0));
  Paralysis.apply(1, 3); Paralysis.apply(1, 1);
  eq('renovar não soma (fica o maior)', [Paralysis.consume(1), Paralysis.consume(1), Paralysis.consume(1), Paralysis.consume(1)], [true, true, true, false]);
  Paralysis.apply(2, 2); Paralysis.clearAll();
  check('clearAll limpa tudo', !Paralysis.is(2));
  check('caído não é paralisado', (prog(3).hp = 0, !Paralysis.apply(3, 1)));
  await fresh();
  spawn('ghoul', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.5, 0.5, nat(1)));                                   // alvo, ataque, 2d4, teste de Constituição: 1
  run(Turns.ENEMY_WAIT_MS + 1400);
  check('carniçal acerta e o alvo falha na Constituição: fica paralisado', Paralysis.is(0) && /paralisado!/.test(allText()), allText());
  Turns.stop();
  check('a paralisia acaba quando a luta acaba', !Paralysis.is(0));
  await fresh();
  spawn('ghoul', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.5, 0.5, nat(20)));
  run(Turns.ENEMY_WAIT_MS + 1400);
  check('Constituição passou: resistiu à paralisia', !Paralysis.is(0) && /resistiu à paralisia/.test(allText()), allText());
  Turns.stop();
  // o paralisado perde de fato a vez dele no turno seguinte
  await fresh();
  spawn('ghoul', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(19), 0.5, 0.5, nat(1), nat(1), nat(1), nat(1), nat(1), nat(1)));
  run(Turns.ENEMY_WAIT_MS + 1400);
  const firstTarget = [0, 1].find(i => Paralysis.is(i));
  check('(sorteio fixo) o paralisado é o personagem 0', firstTarget === 0);
  let guard = 0; while (Turns.activeIndex() !== 0 && guard++ < 400) { if (Turns.phase() === 'party') Turns.pass(); run(100); }
  check('na vez do paralisado o jogo avisa, pula e a paralisia acaba', /está paralisado e perde a vez/.test(allText()) && !Paralysis.is(0), allText());
  Turns.stop();

  // ---------- tabela de aparição
  const firstMap = id => { for (let mp = 1; mp <= 12; mp++) for (const pl of ['room', 'dead_end', 'ambush']) if (SpawnTable.typesFor(pl, mp).includes(id)) return mp; return null; };
  eq('zumbi a partir do mapa 4; carniçal e sombra a partir do mapa 5', [firstMap('zombie'), firstMap('ghoul'), firstMap('shadow')], [4, 5, 5]);
  check('mapa 3 sem mortos-vivos novos', ['zombie', 'ghoul', 'shadow'].every(id => !['room', 'dead_end', 'ambush'].some(pl => SpawnTable.typesFor(pl, 3).includes(id))));
  let ok = true, seen = new Set();
  for (let mp = 4; mp <= 9; mp++) for (const pl of ['room', 'dead_end', 'ambush']) for (let k = 0; k < 300; k++) {
    const grp = SpawnTable.compose(pl, mp, Math.random);
    if (grp.length < 1 || grp.length > 4 || (grp.includes('giant_spider') && grp.length !== 1)) ok = false;
    grp.forEach(t => seen.add(t));
  }
  check('grupos de mapa fundo sempre válidos (1 a 4)', ok);
  check('com o tempo aparecem zumbi, carniçal e sombra', ['zombie', 'ghoul', 'shadow'].every(t => seen.has(t)), [...seen].join());
  check('carniçal só em grupo de 2 ou 3 no salão', (() => { for (let k = 0; k < 300; k++) { const grp = SpawnTable.compose('room', 6, Math.random); if (grp[0] === 'ghoul' && (grp.length < 2 || grp.length > 3)) return false; } return true; })());

  console.log('\nTestes dos mortos-vivos aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
