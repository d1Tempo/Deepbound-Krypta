/**
 * tests/segunda-leva.test.js
 * Segunda leva de inimigos fortes (ogro, múmia, espectro, aparição): catálogo, casa inteira do ogro, 2 ações da aparição, dreno de Vida máxima (e o descanso que a devolve) e a tabela de aparição. Usa os arquivos reais. Rode:   node tests/segunda-leva.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/paralysis.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js', 'dungeon/spawn-table.js', 'party/party-fatigue.js'];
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
const fatigueCalls = [];
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { CharacterRules, PartyFatigue, player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, Paralysis, SpawnTable, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { CharacterRules, PartyFatigue, Status, Paralysis, SpawnTable, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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
  const O = EnemyCatalog.get('ogre'), Mu = EnemyCatalog.get('mummy'), Wr = EnemyCatalog.get('wraith'), Wi = EnemyCatalog.get('wight');
  check('ogro: ocupa a casa inteira, forte e vivo (não é morto-vivo)', O.size === 4 && O.hp >= 50 && !O.undead);
  check('múmia: morto-vivo, paraliza e é vulnerável a fogo', Mu.undead && Mu.paralyze && Mu.vulnerable.includes('fire'));
  check('espectro e aparição drenam a Vida máxima; aparição age duas vezes', Wr.lifeDrain && Wi.lifeDrain && Wi.actions === 2 && !Wr.actions);
  check('espectro resiste a armas comuns e é vulnerável a radiante', ['slashing', 'piercing', 'bludgeoning'].every(t => CombatRules.affinity(Wr, t) === 'resistant') && CombatRules.affinity(Wr, 'radiant') === 'vulnerable');
  check('todos têm XP de inimigo forte', [O, Mu, Wr, Wi].every(t => t.xp >= 400));

  // ---------- o ogro ocupa a casa
  const og = spawn('ogre', 3);
  check('o ogro ocupa a casa inteira', og && spawn('goblin', 3) === null);
  Enemies.clear();

  // ---------- aparição: duas vezes na ordem
  const wi = spawn('wight', 1);
  Turns.setRng(initFoesFirst(1));
  Turns.start();
  check('a aparição aparece duas vezes na ordem de iniciativa', Turns.order().filter(o => o.id === wi.id).length === 2);
  Turns.stop(); Enemies.clear();

  // ---------- dreno de Vida máxima
  await fresh();
  const maxBefore = m(0).derived.maxHp;
  prog(0).hp = maxBefore;
  const wr = spawn('wraith', 1);
  Turns.setRng(queue(...Array(4).fill(nat(20)), nat(1), 0.99, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5));
  Turns.start();
  let guard = 0;
  while (!(prog(0).maxHpLoss > 0 || prog(1).maxHpLoss > 0 || prog(2).maxHpLoss > 0 || prog(3).maxHpLoss > 0) && guard++ < 200) { if (Turns.phase() === 'party') Turns.pass(); now += 500; Enemies.update(now); Turns.tick(now); }
  const hurtIdx = [0, 1, 2, 3].find(i => prog(i).maxHpLoss > 0);
  check('o golpe do espectro tira Vida máxima do alvo', hurtIdx !== undefined, guard);
  if (hurtIdx !== undefined) {
    const loss = prog(hurtIdx).maxHpLoss;
    check('a Vida máxima derivada cai exatamente isso (ao menos 1)', loss >= 1 && m(hurtIdx).derived.maxHp === CharacterRulesMax(hurtIdx) - loss, loss);
    check('a Vida atual nunca passa da nova máxima', prog(hurtIdx).hp <= m(hurtIdx).derived.maxHp);
    check('o aviso não tem números', /vitalidade/.test(allText()) && !/\d/.test(toasts.filter(t => /vitalidade/.test(t.m)).map(t => t.m).join('')));
  }
  Turns.stop(); Enemies.clear();
  function CharacterRulesMax(i) { const c = m(i).character; const keep = c.progress.maxHpLoss; c.progress.maxHpLoss = 0; const v = CharacterRules.derive(c).maxHp; c.progress.maxHpLoss = keep; return v; }

  // ---------- o descanso devolve a Vida máxima
  await fresh();
  prog(2).maxHpLoss = 4; PartyState.touch();
  const mx = m(2).derived.maxHp;
  const rest = PartyFatigue.rest({ location: 'room', ambushChance: 0, rng: () => 0.99, mapIndex: 1 });
  check('descansar (sem emboscada) zera a perda', rest.ok && prog(2).maxHpLoss === 0 && m(2).derived.maxHp === mx + 4, JSON.stringify(rest).slice(0, 120));
  prog(1).maxHpLoss = 3; PartyState.touch();
  const amb = PartyFatigue.rest({ location: 'room', ambushChance: 1, rng: () => 0.0, mapIndex: 1 });
  check('descanso interrompido por emboscada não devolve', prog(1).maxHpLoss === 3, JSON.stringify(amb).slice(0, 80));

  // ---------- a tabela de aparição
  const seen = {};
  for (const map of [1, 5, 6, 7, 8, 9, 12]) { seen[map] = new Set(); for (let k = 0; k < 600; k++) for (const place of ['room', 'dead_end', 'ambush']) for (const t of SpawnTable.compose(place, map, Math.random)) seen[map].add(t); }
  check('antes do mapa 6 não há ogro, múmia, espectro nem aparição', [1, 5].every(mp => ['ogre', 'mummy', 'wraith', 'wight'].every(t => !seen[mp].has(t))));
  check('ogro a partir do mapa 6; múmia do 7; espectro do 8; aparição do 9', seen[6].has('ogre') && !seen[6].has('mummy') && seen[7].has('mummy') && !seen[7].has('wraith') && seen[8].has('wraith') && !seen[8].has('wight') && seen[9].has('wight'));
  check('no mapa 12 todos podem aparecer', ['ogre', 'mummy', 'wraith', 'wight'].every(t => seen[12].has(t)));
  check('o ogro sempre sozinho', (() => { for (let k = 0; k < 500; k++) { const g = SpawnTable.compose('room', 8, Math.random); if (g.includes('ogre') && g.length !== 1) return false; } return true; })());

  console.log(`Testes da segunda leva de inimigos aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('FALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
