/**
 * tests/tracos.test.js
 * Traços de classe com efeito: Ataque Extra (dois golpes por ação) e Ataque Furtivo do ladino (dano extra em alvo distraído). Usa os arquivos reais. Rode:   node tests/tracos.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/class-features.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/battle-hints.js', 'combat/combat.js'];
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
return { player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, ClassFeatures, BattleHints, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { Status, ClassFeatures, BattleHints, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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
const setLevel = (i, lv) => { prog(i).level = lv; PartyState.touch(); prog(i).hp = m(i).derived.maxHp; prog(i).fp = m(i).derived.maxFp; };
const tough = (type, d, opts) => { const e = spawn(type, d, opts); e.hp = 500; return e; };

(async function () {
  await fresh();
  // ---------- Ataque Extra
  setLevel(0, 5);
  eq('golpes por ação: guerreiro nível 4 = 1, nível 5 = 2; ladino 1; paladino nível 5 = 2', [(() => { setLevel(0, 4); return ClassFeatures.attacksPerAction(m(0)); })(), (() => { setLevel(0, 5); return ClassFeatures.attacksPerAction(m(0)); })(), ClassFeatures.attacksPerAction(m(2))], [1, 2, 1]);
  await fresh(); setLevel(0, 4);
  let g = tough('goblin', 1);
  let r = Combat.attack(0, g, { rng: () => nat(15) });
  check('nível 4: um golpe e a vez passa', r.ok && Turns.activeIndex() !== 0, Turns.activeIndex());
  Turns.stop(); Enemies.clear();
  await fresh(); setLevel(0, 5);
  g = tough('goblin', 1);
  r = Combat.attack(0, g, { rng: () => nat(15) });
  check('nível 5: depois do 1º golpe a vez CONTINUA com o mesmo personagem, com aviso', r.ok && Turns.activeIndex() === 0 && /pode atacar de novo/.test(allText()), allText());
  const c1 = Turns.canAct(0), c2 = Turns.canAct(0, 'attack');
  check('no meio do ataque só se pode atacar de novo (magia e itens ficam bloqueados, com aviso)', !c1.ok && c1.reason === 'attacking' && c2.ok && /já começou a atacar/.test(allText()), JSON.stringify([c1, c2]));
  const hp1 = g.hp;
  r = Combat.attack(0, g, { rng: () => nat(15) });
  check('2º golpe acerta o mesmo alvo e a vez passa', r.ok && g.hp < hp1 && Turns.activeIndex() !== 0, JSON.stringify([g.hp, hp1, Turns.activeIndex()]));
  Turns.stop(); Enemies.clear();
  await fresh(); setLevel(0, 5);
  g = tough('goblin', 1);
  Combat.attack(0, g, { rng: () => nat(15) });
  check('passar a vez no meio do Ataque Extra é permitido', Turns.pass() && Turns.activeIndex() !== 0);
  Turns.stop(); Enemies.clear();
  await fresh(); setLevel(0, 5);
  g = spawn('goblin', 1); g.hp = 1;
  r = Combat.attack(0, g, { rng: () => nat(15) });
  check('matar o último inimigo no 1º golpe encerra a luta (não fica esperando o 2º)', r.killed && !Turns.isActive());
  Turns.stop(); Enemies.clear();
  await fresh(); setLevel(1, 5); setLevel(0, 1);
  eq('clérigo nível 5 NÃO ganha Ataque Extra', ClassFeatures.attacksPerAction(m(1)), 1);
  eq('o tempo da vez recomeça no 2º golpe', (() => { setLevel(0, 5); Turns.stop(); Enemies.clear(); const e = tough('goblin', 1); Combat.attack(0, e, { rng: () => nat(15) }); return Turns.remaining(); })() > 0.99, true);
  Turns.stop(); Enemies.clear();

  // ---------- Ataque Furtivo
  await fresh();
  const sylvar = m(2);
  eq('ladino nível 1: 1d6; nível 5: 3d6', [sylvar.derived.sneakAttackDice, (setLevel(2, 5), m(2).derived.sneakAttackDice)], ['1d6', '3d6']);
  setLevel(2, 1);
  const bow = CombatRules.profile(m(2));
  check('arco curto e armas de acuidade servem; maça, não', ClassFeatures.weaponFits(bow) && ClassFeatures.weaponFits({ weapon: { kind: 'melee', properties: ['finesse'] } }) && !ClassFeatures.weaponFits({ weapon: { kind: 'melee', properties: [] } }) && !ClassFeatures.weaponFits({ unarmed: true }));
  // alvo acordado e sozinho: sem furtivo
  g = tough('goblin', 2);
  r = Combat.attack(2, g, { rng: () => nat(15) });
  check('alvo desatento (acordado, ninguém o feriu): sem ataque furtivo', r.ok && r.hit && !r.sneak, JSON.stringify(r));
  const plain = 500 - g.hp;
  Turns.stop(); Enemies.clear();
  // alvo dormindo
  await fresh();
  g = tough('goblin', 2); Status.apply(g, 'asleep', 3);
  r = Combat.attack(2, g, { rng: () => nat(15) });
  check('alvo dormindo: ataque furtivo (aviso em palavras) e mais dano que o golpe simples', r.ok && r.sneak && 500 - g.hp > plain && /ataque furtivo/.test(allText()) && !/\d/.test(allText().replace(/Sylvar|Goblin/g, '')), JSON.stringify([r, 500 - g.hp, plain]) + allText());
  Turns.stop(); Enemies.clear();
  // alvo atordoado
  await fresh();
  g = tough('goblin', 2); Status.apply(g, 'stunned', 1);
  check('alvo atordoado: vale', Combat.attack(2, g, { rng: () => nat(15) }).sneak === true);
  Turns.stop(); Enemies.clear();
  // aliado feriu antes
  await fresh();
  g = tough('goblin', 1);
  Combat.attack(0, g, { rng: () => nat(15) });                       // Durgan fere o goblin (abre a luta)
  check('Durgan feriu: o furtivo do Sylvar vale; o do próprio Durgan (outro ladino hipotético) não conta a si mesmo', ClassFeatures.sneakPreview(2, bow, g) !== null && Turns.distractedBy(g, 0) === false && Turns.distractedBy(g, 2) === true);
  eq('só uma vez por turno', (() => { const a = ClassFeatures.sneakPreview(2, bow, g) !== null; Turns.useSneak(); return [a, ClassFeatures.sneakPreview(2, bow, g)]; })(), [true, null]);
  Turns.stop(); Enemies.clear();
  // crítico dobra os dados; errar não gasta nada
  await fresh();
  g = tough('goblin', 2); Status.apply(g, 'asleep', 3);
  const miss = Combat.attack(2, g, { rng: () => nat(2) });
  check('errar não usa o furtivo (o alvo continua dormindo e o furtivo, disponível)', !miss.hit && !miss.sneak && Turns.sneakAvailable() && Status.has(g, 'asleep'));
  Turns.stop(); Enemies.clear();
  // quem não é ladino nunca tem furtivo
  await fresh();
  g = tough('goblin', 1); Status.apply(g, 'asleep', 3);
  check('guerreiro contra alvo dormindo: sem furtivo', Combat.attack(0, g, { rng: () => nat(15) }).sneak === false);
  Turns.stop(); Enemies.clear();
  // magia também distrai: a maga fere, o ladino aproveita
  await fresh();
  g = tough('goblin', 2);
  Combat.cast(3, 'magic_missile', g, { rng: () => 0.5 });
  check('ferido por magia de outro personagem: o ladino aproveita', ClassFeatures.sneakPreview(2, bow, g) !== null);
  Turns.stop(); Enemies.clear();
  // vantagem em vestir: a marca vale só por um ciclo
  await fresh();
  g = tough('goblin', 1);
  Combat.attack(0, g, { rng: () => nat(15) });
  const before = ClassFeatures.sneakPreview(2, bow, g) !== null;
  Turns.setRng(() => 0.99);
  for (let k = 0; k < 40; k++) { if (Turns.phase() === 'party') Turns.pass(); else run(500); }          // passam vários ciclos sem ninguém ferir o goblin
  for (let i = 0; i < 4; i++) { prog(i).hp = 99; }
  eq('a marca de "distraído" expira depois de um ciclo de turnos', [before, ClassFeatures.sneakPreview(2, bow, g)], [true, null]);
  Turns.stop(); Enemies.clear();

  // ---------- dica de batalha: o furtivo entra na conta
  await fresh();
  PartyState.select(2);
  g = tough('goblin', 2);
  Turns.start({ opener: 2 });
  const score = () => (BattleHints.options(2).find(o => o.id === 'attack') || {}).score || 0;
  const awake = score();
  Status.apply(g, 'asleep', 3);
  check('a dica vê o furtivo: contra o alvo dormindo o ataque vale mais', score() > awake, JSON.stringify([awake, score()]));
  Turns.stop(); Enemies.clear();

  console.log('\nTestes dos traços de classe aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
