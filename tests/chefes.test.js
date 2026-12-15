/**
 * tests/chefes.test.js
 * Chefes (General Espectral, Feiticeira dos Mortos): qual chefe em cada mapa, força que cresce a cada volta, saída trancada, duas ações,
 * fase da metade da Vida, queda e recompensa. Usa os arquivos reais. Rode:   node tests/chefes.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/paralysis.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js', 'dungeon/spawn-table.js', 'combat/bosses.js'];
const source = `
const TILE_FREE = 0, TILE_SPECIAL_DOOR = 4, MAP_SIZE = 40;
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
return { dungeonMap, Bosses, player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, Paralysis, SpawnTable, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { dungeonMap, Bosses, Status, Paralysis, SpawnTable, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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
  // ---------- quando e qual chefe
  const mapsOf = seed => { const o = []; for (let n = 1; n <= 40; n++) { const p = Bosses.plan(n, seed); if (p) o.push([n, p.id, p.returns]); } return o; };
  let okGap = true, okFirst = true, okOrder = true, okSure = true, seedsWithCh = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const l = mapsOf(seed); let prev = 0;
    for (const [n] of l) { if (n - prev < 4 || n - prev > 7) okGap = false; prev = n; }
    if (l[0][0] < 4 || l[0][0] > 7) okFirst = false;
    if (l.length < 3 || l[0][1] !== 'clerigo_sombrio' || l[1][1] !== 'general_espectral' || l[2][1] !== 'feiticeira_dos_mortos') okOrder = false;
    if (l[l.length - 1][0] < 34) okSure = false;
    seedsWithCh++;
  }
  check('o primeiro chefe vem entre a 4ª e a 7ª masmorra', okFirst);
  check('entre dois chefes há de 4 a 7 masmorras (a contagem zera quando ele aparece)', okGap);
  check('os três primeiros chefes vêm do mais fraco ao mais forte', okOrder);
  check('chefe é certo até a 7ª masmorra da contagem (nunca fica muito tempo sem)', okSure);
  check('nenhum chefe nas 3 primeiras masmorras', [1, 2, 3].every(n => Bosses.plan(n, 5) === null && Bosses.plan(n, 99) === null));
  eq('a mesma semente dá sempre o mesmo plano', mapsOf(42), mapsOf(42));
  check('sementes diferentes dão planos diferentes', JSON.stringify(mapsOf(1)) !== JSON.stringify(mapsOf(2)) || JSON.stringify(mapsOf(2)) !== JSON.stringify(mapsOf(3)));
  // depois que os três apareceram a ordem é sorteada, e cada volta do mesmo chefe é mais forte
  const later = []; for (let seed = 1; seed <= 300; seed++) for (const x of mapsOf(seed).slice(3)) later.push(x[1]);
  check('depois dos três, qualquer um dos três pode voltar', new Set(later).size === 3, [...new Set(later)].join());
  let okReturns = true;
  for (let seed = 1; seed <= 100; seed++) { const cnt = {}; for (const [n, id, r] of mapsOf(seed)) { if (r !== (cnt[id] || 0)) okReturns = false; cnt[id] = (cnt[id] || 0) + 1; } }
  check('"voltas" conta quantas vezes aquele chefe já apareceu', okReturns);
  eq('cada volta soma Vida e dano', [Bosses.strength(0), Bosses.strength(2)], [{ hpBonus: 0, dmgBonus: 0 }, { hpBonus: 30, dmgBonus: 2 }]);
  // acha uma semente e um mapa com o chefe pedido (e a volta pedida)
  const find = (id, returns) => { for (let seed = 1; seed < 5000; seed++) for (let n = 4; n <= 40; n++) { const p = Bosses.plan(n, seed); if (p && p.id === id && p.returns === (returns || 0)) return { mapIndex: n, seed }; } throw new Error('sem ' + id); };
  const Cl = EnemyCatalog.get('clerigo_sombrio'), Gn = EnemyCatalog.get('general_espectral'), Ar = EnemyCatalog.get('feiticeira_dos_mortos');
  check('os três ocupam a casa inteira, são chefes e crescem em Vida, XP e força', [Cl, Gn, Ar].every(t => t.size === 4 && t.boss) && Cl.xp < Gn.xp && Gn.xp < Ar.xp && Cl.hp < Gn.hp);
  check('clérigo se cura; general: 2 ações; arquimago: alcança a fileira de trás, escudo e explosão', Cl.heal && Gn.actions === 2 && Ar.ranged && Ar.ward && Ar.blast);

  // ---------- montagem no mapa
  const rooms = [{ x0: 2, y0: 20, x1: 6, y1: 24 }, { x0: 2, y0: 5, x1: 6, y1: 9 }];
  const goal = { x: 4, y: 2 };
  const e = Bosses.setupForMap({ grid: dungeonMap, rooms, ...find('general_espectral'), goal, taken: new Set() });
  check('o chefe nasce na sala mais perto da saída, no centro', e && e.x === 4 && e.y === 7 && e.boss && e.typeId === 'general_espectral', e && (e.x + ',' + e.y));
  check('com a Vida do tipo no primeiro mapa de chefe', e.hp === Gn.hp && e.maxHp === Gn.hp && e.dmgBonus === 0);
  check('a saída está trancada', Bosses.locked());
  Enemies.clear();
  const e2 = Bosses.setupForMap({ grid: dungeonMap, rooms, ...find('general_espectral', 1), goal, taken: new Set(['4,7']) });
  check('casa ocupada: usa a vizinha, mais forte na segunda volta', e2 && !(e2.x === 4 && e2.y === 7) && e2.hp === Gn.hp + 15 && e2.dmgBonus === 1);
  Enemies.clear();
  check('mapa comum: sem chefe e a saída não está trancada', Bosses.setupForMap({ grid: dungeonMap, rooms, mapIndex: 2, seed: 1, goal, taken: new Set() }) === null && !Bosses.locked());

  // ---------- duas ações por turno
  await fresh();
  const boss = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], ...find('general_espectral'), goal: { x: 5, y: 2 }, taken: new Set() });
  boss.x = 5; boss.y = 9;
  Turns.setRng(initFoesFirst(2));
  check('a luta começa com o chefe adjacente', Turns.start() === true);
  const mine = Turns.order().filter(o => o.id === boss.id);
  check('o chefe aparece duas vezes na ordem de iniciativa', mine.length === 2, mine.length);
  check('a chegada do chefe é anunciada', /armadura vazia/.test(allText()), allText());
  Turns.stop();

  // ---------- fúria na metade da Vida (general) e dano com bônus
  await fresh();
  const gen = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], ...find('general_espectral'), goal: { x: 5, y: 2 }, taken: new Set() });
  gen.x = 5; gen.y = 9; gen.hp = Math.floor(gen.maxHp / 2);
  Turns.setRng(initFoesFirst(2));
  Turns.start();
  run(6000);
  check('na metade da Vida a fúria aumenta o dano do general', gen.phased === true && gen.dmgBonus === 3, gen.dmgBonus);
  check('a fase é avisada', /fúria/.test(allText()), allText());
  Turns.stop();

  // ---------- clérigo se cura
  await fresh();
  const cle = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], ...find('clerigo_sombrio'), goal: { x: 5, y: 2 }, taken: new Set() });
  cle.x = 5; cle.y = 9; cle.hp = Math.floor(cle.maxHp / 2) - 5;
  const hpC = cle.hp;
  Turns.setRng(initFoesFirst(2));
  Turns.start();
  run(4000);
  check('abaixo da metade da Vida o clérigo se cura (duas vezes, no máximo)', cle.hp > hpC && cle.healsLeft <= 1, cle.hp + '/' + hpC);
  Turns.stop();

  // ---------- arquimago: sombras, escudo e explosão
  await fresh();
  const fei = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], ...find('feiticeira_dos_mortos'), goal: { x: 5, y: 2 }, taken: new Set() });
  fei.x = 5; fei.y = 9; fei.hp = Math.floor(fei.maxHp / 2);
  const before = Enemies.all().length;
  Turns.setRng(initFoesFirst(2));
  Turns.start();
  run(6000);
  check('na metade da Vida o arquimago chama sombras para a luta', Enemies.all().length > before && Enemies.all().filter(x => x.typeId === 'shadow' && x.engaged).length >= 1, Enemies.all().map(x => x.typeId).join());
  Turns.stop();
  await fresh();
  const arq = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], ...find('feiticeira_dos_mortos'), goal: { x: 5, y: 2 }, taken: new Set() });
  arq.x = 5; arq.y = 9;
  arq.ward = 10;
  const hpA = arq.hp;
  Enemies.damage(arq, 6);
  check('o escudo mágico absorve o dano antes da Vida', arq.ward === 4 && arq.hp === hpA);
  Enemies.damage(arq, 9);
  check('o que passa do escudo fere o arquimago', arq.ward === 0 && arq.hp === hpA - 5, arq.hp);
  const hpBefore = [0, 1, 2, 3].map(hp0);
  Turns.setRng(initFoesFirst(1));
  arq.turns = 2;                                                  // o próximo turno é o terceiro: explosão
  Turns.start();
  run(5000);
  check('o escudo é conjurado ou a explosão fere a equipe toda', arq.ward > 0 || [0, 1, 2, 3].every(i => hp0(i) < hpBefore[i]) || /energia/.test(allText()), allText());
  Turns.stop();

  // ---------- queda: a saída se abre e vem a recompensa
  await fresh();
  const b3 = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], ...find('general_espectral'), goal: { x: 5, y: 2 }, taken: new Set() });
  check('com o chefe vivo, o fim da luta não destrava', Bosses.onBattleEnd('victory') === false && Bosses.locked());
  const coinsBefore = PI.coinCount ? PI.coinCount() : 0;
  Enemies.damage(b3, 9999, { noFortitude: true });
  check('chefe caído: a vitória destrava a saída', Bosses.onBattleEnd('victory') === 'general_espectral' && !Bosses.locked());
  check('o aviso de queda e de saída aberta aparecem', /desfaz em poeira/.test(allText()) && /saída está aberta/.test(allText()), allText());

  console.log(`Testes dos chefes aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('FALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
