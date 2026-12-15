/**
 * tests/historia.test.js
 * A história: textos e arte da abertura (4 cenas), pistas (ordem, sorteio por semente, leitura no chão, estado salvo), chefes (cena de chegada e de ameaça de retorno só
 * na 1ª vez; depois só uma linha de texto). Usa os arquivos reais. Rode:   node tests/historia.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'i18n/pt-BR-historia.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/paralysis.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js', 'dungeon/spawn-table.js', 'story/story.js', 'combat/bosses.js'];
const source = `
const TILE_FREE = 0, TILE_SPECIAL_DOOR = 4, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const scenes = []; const BossScene = { show(id, kind, o) { scenes.push(['boss', id, kind]); if (o && o.onClose) o.onClose(); return true; }, isOpen: () => false };
const StoryScene = { play(pages, o) { scenes.push(['story', pages.map(p => p.base)]); return true; }, isOpen: () => false };
const itemsOnFloor = [];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const document = { hidden: false };
const Rng = { random: Math.random };
const fatigueCalls = []; const PartyFatigue = { drain(i, n) { const p = PartyState.getMember(i).character.progress; const l = Math.min(n, p.fp); p.fp -= l; return l; }, strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { scenes, itemsOnFloor, Story, I18n, dungeonMap, Bosses, player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, Paralysis, SpawnTable, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { scenes, itemsOnFloor, Story, I18n: I, dungeonMap, Bosses, Status, Paralysis, SpawnTable, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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
  // ---------- textos e arte
  const miss = [];
  const need = k => { if (!I.has(k)) miss.push(k); };
  for (let n = 1; n <= 4; n++) { need('story.intro.' + n + '.title'); for (let k = 1; k <= 3; k++) need('story.intro.' + n + '.' + k); }
  for (const c of Story.CLUES) { need('story.clue.' + c + '.title'); need('story.clue.' + c + '.1'); need('story.clue.' + c + '.2'); }
  for (const b of ['clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos']) {
    for (const v of ['first', 'fall']) { need('boss.scene.' + b + '.' + v + '.title'); for (let k = 1; k <= 3; k++) need('boss.scene.' + b + '.' + v + '.' + k); }
    need('boss.return.' + b); need('boss.vanish.' + b); need('boss.intro.' + b); need('boss.fall.' + b);
  }
  ['story.skip', 'story.next', 'story.begin', 'story.clue.found', 'story.clue.close', 'boss.scene.fight', 'boss.scene.continue'].forEach(need);
  eq('todos os textos da história existem', miss, []);
  for (let n = 1; n <= 4; n++) check('arte da cena de abertura ' + n + ' (640 x 400)', (() => { const f = path.join(base, 'assets', 'ui', 'story_intro_' + n + '.png'); if (!fs.existsSync(f)) return false; const b = fs.readFileSync(f); return b.readUInt32BE(16) === 640 && b.readUInt32BE(20) === 400; })());
  for (const b of ['clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos']) for (const suf of ['', '_fall']) check('arte da cena do chefe ' + b + suf, fs.existsSync(path.join(base, 'assets', 'ui', 'boss_' + b + suf + '.png')));
  check('a abertura apresenta os quatro heróis pelo nome', ['Durgan Pedraforte', 'Helga Forjaluz', 'Sylvar Ventofino', 'Aelindra Lúmen'].every(nm => Array.from({ length: 4 }, (_, i) => [1, 2, 3].map(k => I.t('story.intro.' + (i + 1) + '.' + k)).join(' ')).join(' ').includes(nm)));
  check('os textos da abertura e das pistas não têm números de jogo', Array.from({ length: 4 }, (_, i) => [1, 2, 3].map(k => I.t('story.intro.' + (i + 1) + '.' + k)).join(' ')).join(' ').search(/\d/) < 0);

  // ---------- abertura
  Story.reset();
  check('a abertura toca uma vez só', Story.playIntro() === true && Story.playIntro() === false);
  eq('são 4 páginas', scenes[0][1], ['story.intro.1', 'story.intro.2', 'story.intro.3', 'story.intro.4']);
  Story.reset({ keepIntro: true });
  check('nova partida mantém a abertura como vista', Story.state.introSeen === true);

  // ---------- pistas
  Story.reset(); itemsOnFloor.length = 0;
  const rooms = [{ x0: 2, y0: 5, x1: 6, y1: 9 }, { x0: 10, y0: 5, x1: 14, y1: 9 }, { x0: 20, y0: 20, x1: 24, y1: 24 }];
  eq('as pistas vêm numa ordem fixa', Story.CLUES, ['guardian', 'letter', 'mortimer', 'valdrek', 'morwenna', 'captains', 'lord']);
  check('nenhuma pista na masmorra 1', (() => { for (let sd = 1; sd < 200; sd++) if (Story.setupForMap({ grid: dungeonMap, rooms, mapIndex: 1, seed: sd, taken: new Set() })) return false; return true; })());
  let placed = 0, tries = 300;
  for (let sd = 1; sd <= tries; sd++) { itemsOnFloor.length = 0; if (Story.setupForMap({ grid: dungeonMap, rooms, mapIndex: 3, seed: sd, taken: new Set() })) placed++; }
  check('mais ou menos 60% das masmorras têm pista', placed > tries * 0.45 && placed < tries * 0.75, placed);
  itemsOnFloor.length = 0;
  let o1 = null, sdUsed = 0; for (let sd = 1; sd < 100 && !o1; sd++) { itemsOnFloor.length = 0; o1 = Story.setupForMap({ grid: dungeonMap, rooms, mapIndex: 3, seed: sd, taken: new Set() }); sdUsed = sd; }
  itemsOnFloor.length = 0; const o2 = Story.setupForMap({ grid: dungeonMap, rooms, mapIndex: 3, seed: sdUsed, taken: new Set() });
  check('mesma semente, mesma pista no mesmo lugar', o1 && o2 && o1.x === o2.x && o1.y === o2.y && o1.lore === 'guardian');
  check('a pista fica numa sala, numa casa livre e não ocupada', rooms.some(r => o1.x >= r.x0 && o1.x <= r.x1 && o1.y >= r.y0 && o1.y <= r.y1) && o1.collected === false && o1.ref === 'scroll_detect');
  const blocked = new Set(); for (const r of rooms) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) blocked.add(x + ',' + y);
  itemsOnFloor.length = 0;
  check('sem casa livre, sem pista', Story.setupForMap({ grid: dungeonMap, rooms, mapIndex: 3, seed: sdUsed, taken: blocked }) === null);
  scenes.length = 0; toasts.length = 0;
  check('ler a pista abre a página e a registra', Story.readClue(o1) === true && o1.collected && Story.state.clues.join() === 'guardian' && scenes[0][1][0] === 'story.clue.guardian');
  check('não lê duas vezes a mesma', Story.readClue(o1) === false && Story.state.clues.length === 1);
  check('a próxima pista passa a ser a seguinte', Story.nextClue() === 'letter');
  check('lê tudo e depois não há mais pistas', (() => { for (const c of Story.CLUES) if (!Story.state.clues.includes(c)) Story.state.clues.push(c); return Story.nextClue() === null && Story.setupForMap({ grid: dungeonMap, rooms, mapIndex: 3, seed: sdUsed, taken: new Set() }) === null; })());

  // ---------- estado salvo
  const snap = Story.exportState();
  Story.reset(); Story.importState(snap);
  eq('exportar e importar o estado', Story.exportState(), snap);
  Story.importState({ clues: ['inexistente', 'letter'], bosses: { seen: 'x' } });
  check('estado estragado é limpo', Story.state.clues.join() === 'letter' && Story.state.bosses.seen.length === 0);

  // ---------- chefes: chegada e queda, só na 1ª vez
  const mk = async id => {
    await fresh();
    const b = Bosses.setupForMap({ grid: dungeonMap, rooms: [{ x0: 5, y0: 6, x1: 5, y1: 8 }], goal: { x: 5, y: 2 }, taken: new Set(), ...find(id) });
    b.x = 5; b.y = 9; return b;
  };
  const find = id => { for (let seed = 1; seed < 5000; seed++) for (let n = 4; n <= 40; n++) { const p = Bosses.plan(n, seed); if (p && p.id === id) return { mapIndex: n, seed }; } throw new Error(id); };
  Story.reset({ keepIntro: true }); scenes.length = 0;
  let b = await mk('clerigo_sombrio');
  Turns.setRng(initFoesFirst(2)); Turns.start();
  eq('1ª chegada: a cena com a fala do chefe', scenes.filter(x => x[0] === 'boss'), [['boss', 'clerigo_sombrio', 'intro']]);
  check('o chefe passa a ser conhecido', Story.bossSeen('clerigo_sombrio'));
  Turns.stop();
  Enemies.damage(b, 9999, { noFortitude: true }); toasts.length = 0; scenes.length = 0;
  Bosses.onBattleEnd('victory');
  eq('1ª queda: a cena de ameaça de retorno', scenes, [['boss', 'clerigo_sombrio', 'fall']]);
  check('o chefe passa a ser derrotado', Story.bossDefeated('clerigo_sombrio'));
  scenes.length = 0; toasts.length = 0;
  b = await mk('clerigo_sombrio');
  Turns.setRng(initFoesFirst(2)); Turns.start();
  check('2ª chegada: sem cena, só uma linha de texto', scenes.length === 0 && /volta do Véu/.test(allText()), allText());
  Turns.stop();
  Enemies.damage(b, 9999, { noFortitude: true }); toasts.length = 0;
  Bosses.onBattleEnd('victory');
  check('2ª queda: sem cena, só o texto de que sumiu e pode voltar', scenes.length === 0 && /ainda pode devolvê-lo/.test(allText()) && /saída está aberta/.test(allText()), allText());
  scenes.length = 0;
  b = await mk('general_espectral');
  Turns.setRng(initFoesFirst(2)); Turns.start();
  check('cada chefe tem a sua 1ª vez', scenes.length === 1 && scenes[0][1] === 'general_espectral' && scenes[0][2] === 'intro');
  Turns.stop();

  console.log(`Testes da história aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('FALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
