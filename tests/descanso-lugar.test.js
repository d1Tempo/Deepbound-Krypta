/**
 * tests/descanso-lugar.test.js
 * A chance de o descanso ser interrompido depende do lugar: salão, corredor ou fim de beco sem saída. Rode:   node tests/descanso-lugar.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-fatigue.js'];
const preamble = `
const TILE_WALL = 1; const dungeonMap = []; for (let y = 0; y < 20; y++) dungeonMap.push(new Array(20).fill(1));
const currentRooms = [{ x0: 2, y0: 2, x1: 6, y1: 6 }];
const player = { x: 4, y: 4, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0 };
let currentMapIndex = 1;
const toasts = [];
function showToast(msg, kind) { toasts.push({ msg, kind }); }
const docListeners = {};
const document = {
  addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); },
  createElement() { return { className: '', attrs: {}, listeners: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this.listeners[t] = fn; } }; },
  getElementById() { return null; }
};
function fireKey(ev) { (docListeners.keydown || []).forEach(fn => fn(ev)); }
`;
const source = preamble + files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nreturn { dungeonMap, currentRooms, player, toasts, fireKey, PartyState, PartyInventory, PartyFatigue, CharacterSchema, ItemCatalog, setMap: v => { currentMapIndex = v; } };';
const g = new Function(source)();
const { dungeonMap, currentRooms, player, toasts, fireKey, PartyState, PartyInventory: PI, PartyFatigue: PF, CharacterSchema } = g;


let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
// mapa de teste: um salão (2..6), um corredor reto na linha 10 (x 3..12) com saída no fim (beco em x=12)
for (let x = 2; x <= 6; x++) for (let y = 2; y <= 6; y++) dungeonMap[y][x] = 0;
for (let x = 3; x <= 12; x++) dungeonMap[10][x] = 0;
for (let y = 7; y <= 10; y++) dungeonMap[y][3] = 0;        // liga o salão ao corredor
eq('dentro do salão', PF.locationKind(4, 4), 'room');
eq('casa do meio do corredor', PF.locationKind(8, 10), 'corridor');
eq('casa da curva do corredor', PF.locationKind(3, 10), 'corridor');
eq('fim do corredor sem saída (beco)', PF.locationKind(12, 10), 'dead_end');
check('chances: salão > corredor > beco, e todas baixas', PF.AMBUSH_CHANCE.room > PF.AMBUSH_CHANCE.corridor && PF.AMBUSH_CHANCE.corridor > PF.AMBUSH_CHANCE.dead_end && PF.AMBUSH_CHANCE.room <= 0.1);
check('no beco é mais fácil perceber quem chega (dificuldade menor)', PF.DC_BY_PLACE.dead_end < PF.DC_BY_PLACE.corridor && PF.DC_BY_PLACE.corridor < PF.DC_BY_PLACE.room);

// frequência real: 4000 descansos por lugar, com o rng por sorteio
function rate(x, y) {
  let hits = 0; const N = 4000;
  player.x = x; player.y = y;
  for (let i = 0; i < N; i++) { const r = PF.rest({ rng: Math.random }); if (r.ambush) hits++; }
  return hits / N;
}
(async () => {
  await PartyState.init();
  const room = rate(4, 4), corridor = rate(8, 10), deadEnd = rate(12, 10);
  check('salão: cerca de 28% dos descansos têm batalha (entre 22% e 34%)', room > 0.22 && room < 0.34, room.toFixed(3));
  check('corredor: cerca de 13% (entre 9% e 17%)', corridor > 0.09 && corridor < 0.17, corridor.toFixed(3));
  check('beco sem saída: cerca de 5% (entre 2% e 8%)', deadEnd > 0.02 && deadEnd < 0.08, deadEnd.toFixed(3));
  check('o lugar fica registrado na emboscada', (() => { player.x = 8; player.y = 10; let r; for (let i = 0; i < 400 && !(r && r.ambush); i++) r = PF.rest({ rng: () => 0.001 }); return r && r.ambush && r.ambush.place === 'corridor'; })());
  const forced = PF.rest({ location: 'dead_end', rng: () => 0.001 });
  check('com o lugar informado, vale o lugar (e a dificuldade dele)', forced.ambush && forced.ambush.place === 'dead_end' && forced.ambush.dc === 12 - 3);
  console.log(`  Testes do descanso por lugar aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
})();
