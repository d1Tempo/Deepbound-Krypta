/**
 * tests/batalha.test.js
 * Quem entra na batalha (só os próximos e à vista; a vitória não espera os do resto do mapa) e o clima de entrada e saída: faixa, borda
 * vermelha, marca de "SUA VEZ" e mudança do som. Usa os arquivos reais. Rode:   node tests/batalha.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js'];
const moodSource = read('combat/battle-mood.js');
const source = `
const TILE_FREE = 0, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const fatigueCalls = []; const PartyFatigue = { strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
function isOpaqueForVision(x, y) { return wallCells.has(x + ',' + y); } const wallCells = new Set();
const sfxModes = []; const Sfx = { play() {}, setMode(m) { sfxModes.push(m); return true; } };
const nodes = []; const timeouts = [];
function mk(tag) { return { tag, className: '', textContent: '', children: [], firstChild: null, setAttribute() {}, appendChild(c) { this.children.push(c); this.firstChild = this.children[0]; return c; } }; }
const wrapper = mk('div');
const document = { hidden: false, createElement: mk, querySelector: () => wrapper };
function setTimeout(fn, ms) { timeouts.push([fn, ms]); return timeouts.length; } function clearTimeout() {}
${files.map(read).join('\n')}
${moodSource}
return { BattleMood, wrapper, sfxModes, wallCells, player, dungeonMap, document, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, Combat, Turns, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { BattleMood, wrapper, sfxModes, wallCells, player, dungeonMap, document, PartyState, PartyInventory: PI, Enemies, EnemyCatalog, Combat, Turns, I18n, toasts, fxPlayed, fatigueCalls } = G;


let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
let now = 1000000;
Enemies.setClock(() => now); Turns.setClock(() => now); Combat.setClock(() => now);
const ended = []; Turns.onEnd((r, c) => ended.push([r, c]));
async function fresh() {
  await PartyState.init();
  Turns.stop(); Enemies.clear(); wallCells.clear();
  player.x = 5; player.y = 10; player.dir = 0; ended.length = 0; now += 100000; sfxModes.length = 0;
  Turns.setRng(Math.random); Turns.setTimeLimit(null);
}
const kill = e => Enemies.damage(e, 999);

(async function () {
  // ---------- A batalha só inclui os inimigos próximos
  await fresh();
  const near = Enemies.create('goblin', 5, 9);                       // ao lado
  const mapFar = Enemies.create('goblin', 30, 30);                   // do outro lado do mapa
  const aside = Enemies.create('skeleton', 12, 10);                  // na linha, mas longe
  check('só o inimigo ao lado entra na luta (os longe, não)', Turns.engageable().length === 1 && Turns.engageable()[0] === near);
  Turns.start();
  check('a ordem tem 4 personagens + 1 inimigo', Turns.order().length === 5, Turns.order().length);
  check('os de longe não ficam marcados', !mapFar.engaged && !aside.engaged && near.engaged);
  kill(near);
  Turns.tick(now);
  Turns.pass && Turns.pass();
  // terminar a vez do personagem ativo ou do inimigo
  for (let i = 0; i < 40 && Turns.isActive(); i++) { now += 3000; Enemies.update(now); if (Turns.phase() === 'party') Turns.pass(); else Turns.tick(now); }
  eq('matou o único inimigo da luta: a batalha acaba em vitória, mesmo com outros no mapa', [Turns.isActive(), ended[ended.length - 1] && ended[ended.length - 1][0]], [false, 'victory']);
  check('os outros seguem vivos no mapa, sem marca de luta', mapFar.hp > 0 && aside.hp > 0 && !mapFar.engaged && !aside.engaged);
  check('depois da vitória, pode andar (nenhum inimigo marcado e fora da luta)', Turns.inFight() === false);

  // ---------- Quem está em linha e à vista entra; parede no meio tira
  await fresh();
  const front = Enemies.create('goblin', 5, 7);                      // a 3 casas na frente
  const adj = Enemies.create('goblin', 4, 10);                       // colado
  eq('o da frente (3 casas, em linha e à vista) e o do lado entram', Turns.engageable().length, 2);
  wallCells.add('5,8');
  eq('com uma parede no meio, o de 3 casas sai', Turns.engageable().length, 1);
  wallCells.clear();
  Turns.start();
  check('o grupo todo marcado', front.engaged && adj.engaged);
  Turns.stop();
  check('stop() desmarca todos', !front.engaged && !adj.engaged);

  // ---------- O ⚔ e o ✦ aparecem com inimigo à vista, onde estiver à frente
  await fresh();
  Enemies.create('goblin', 5, 3);                                    // a 7 casas, à frente
  check('inimigo à vista (7 casas à frente) conta como "em luta" para os botões, sem entrar na batalha', Turns.inFight() && Turns.engageable().length === 0 && !Turns.isActive());
  wallCells.add('5,6');
  check('parede no meio: não está à vista', !Turns.inFight());
  wallCells.clear();
  player.dir = 2;
  check('de costas para ele, não vê', !Turns.inFight());
  player.dir = 0;

  // ---------- Fugir leva só os da luta; os outros não perseguem
  await fresh();
  const a = Enemies.create('goblin', 5, 9); const far2 = Enemies.create('goblin', 20, 20);
  Turns.setRng(() => 0.99);     // 20 natural: a fuga dá certo
  Turns.start({ opener: 0 });
  Turns.setRng(() => 0.99);
  if (Turns.phase() !== 'party') { for (let i = 0; i < 20 && Turns.phase() !== 'party' && Turns.isActive(); i++) { now += 3000; Turns.tick(now); } }
  const fled = Turns.isActive() ? Turns.flee() : { ok: false };
  check('a fuga funciona e os marcados são limpos', fled.ok && !a.engaged && !far2.engaged, JSON.stringify(fled));

  // ---------- Clima da batalha (faixa, borda e som)
  await fresh();
  BattleMood.init();
  check('BattleMood montou a borda e a faixa', wrapper.children.length === 2);
  Enemies.create('goblin', 5, 9);
  Turns.setRng(() => 0.5);
  Turns.start();
  check('ao entrar na batalha o som muda para "battle" e a borda acende', sfxModes[sfxModes.length - 1] === 'battle' && BattleMood.isOn());
  check('a faixa avisa a batalha', /BATALHA/.test(wrapper.children[1].firstChild.textContent) && /visible/.test(wrapper.children[1].className) && /Fugir/.test(wrapper.children[1].children[1].textContent));
  Turns.stop();
  check('ao parar (troca de mapa), o som volta para "explore"', sfxModes[sfxModes.length - 1] === 'explore' && !BattleMood.isOn());
  await fresh();
  Enemies.create('goblin', 5, 9);
  Turns.setRng(() => 0.5); Turns.start();
  for (const e of Enemies.all()) kill(e);
  Turns.actionDone && Turns.actionDone(Turns.activeIndex());
  for (let i = 0; i < 40 && Turns.isActive(); i++) { now += 3000; if (Turns.phase() === 'party') Turns.pass(); else Turns.tick(now); }
  check('ao vencer, aparece a faixa "A batalha terminou" e o som volta ao normal', /terminou/.test(wrapper.children[1].firstChild.textContent) && sfxModes[sfxModes.length - 1] === 'explore' && !BattleMood.isOn());

  // ---------- Arquivos: HUD, CSS, textos, carga no jogo
  const css = fs.readFileSync(path.join(base, 'css', 'party.css'), 'utf8') + fs.readFileSync(path.join(base, 'css', 'style.css'), 'utf8');
  check('CSS: marca da vez, equipe escurecida e borda de batalha', /\.party-turn-tag/.test(css) && /turn-mode/.test(css) && /\.battle-overlay\.on/.test(css) && /\.battle-banner/.test(css));
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  check('index.html carrega battle-mood depois de turns', html.indexOf('combat/battle-mood.js') > html.indexOf('combat/turns.js'));
  const main = read('main.js');
  const hudSrc = read('party/party-hud.js');
  check('o HUD (carregado antes dos turnos) liga-se aos turnos depois, em main.js', /function bindTurns/.test(hudSrc) && /PartyHud\.bindTurns/.test(main) && html.indexOf('party/party-hud.js') < html.indexOf('combat/turns.js'));
  check('main.js inicia o BattleMood', /BattleMood\.init/.test(main));
  for (const k of ['turn.tag', 'battle.banner', 'battle.hint', 'battle.over', 'battle.over.hint', 'battle.fled', 'battle.fled.hint']) check('texto ' + k, I18n.t(k) !== k);
  const au = read('core/audio.js');
  check('Sfx tem setMode com explore/battle e a música opcional battle.mp3', /function setMode/.test(au) && /bgm\/battle\.mp3/.test(au));

  console.log(`  Testes do clima da batalha aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
