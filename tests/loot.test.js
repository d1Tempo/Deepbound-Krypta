/**
 * tests/loot.test.js
 * Testes do sorteio dos itens (LootRules, LootTables) e da colocação deles pelo gerador de masmorras REAL (js/dungeon/generator.js).
 * Suprimentos (rações) em todo mapa; tesouros (armas, peças, poções) raros: um a cada duas ou três masmorras.
 * Rode com Node, dentro da pasta do projeto:   node tests/loot.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
// funções de apoio que vivem em js/core/utils.js
const utilsStub = `
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
`;
const lootFiles = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/loot-tables.js', 'items/loot-rules.js'];
const exportsSrc = `
return { gen: generateProceduralDungeon, solvable: isDungeonSolvable, LootRules, LootTables, ItemCatalog, I18n,
  get items() { return itemsOnFloor; }, get coins() { return coinsOnFloor; }, get keys() { return keysOnFloor; }, get start() { return START_POS; }, get goal() { return GOAL_POS; } };`;
const g = new Function(read('core/rng.js') + '\n' + utilsStub + lootFiles.map(read).join('\n') + read('core/config.js') + '\n' + read('dungeon/generator.js') + exportsSrc)();
const { LootRules, LootTables, ItemCatalog, I18n } = g;
// mesmo gerador, sem as regras de itens carregadas
const noLoot = new Function(read('core/rng.js') + '\n' + utilsStub + read('core/config.js') + '\n' + read('dungeon/generator.js') + '\nreturn { gen: generateProceduralDungeon, get items() { return itemsOnFloor; } };')();

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
// gerador de números pseudoaleatórios com semente (determinístico)
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const always = v => () => v;

// --- Regras de raridade e lugares
eq('suprimentos: 3 rações e 2 Poções de Cura em todo mapa', LootTables.SUPPLIES, [{ id: 'ration', count: 3 }, { id: 'potion_healing', count: 2 }]);
eq('tesouros raros: chance 25% por mapa, garantia depois de 2 mapas sem, 15% de um segundo', LootTables.TREASURE, { chance: 0.25, pityAfter: 2, extraChance: 0.15 });
eq('raridade nos mapas 1 e 2 (comum/incomum/raro/mágico)', [1, 2].map(m => Object.values(LootRules.tierWeightsFor(m))), [[75, 22, 3, 0], [75, 22, 3, 0]]);
eq('raridade nos mapas 3 e 4', [3, 4].map(m => Object.values(LootRules.tierWeightsFor(m))), [[55, 35, 9, 1], [55, 35, 9, 1]]);
eq('raridade do mapa 5 em diante', [5, 9].map(m => Object.values(LootRules.tierWeightsFor(m))), [[40, 40, 17, 3], [40, 40, 17, 3]]);
check('cada linha de raridade soma 100%', LootTables.TIER_WEIGHTS.every(r => Object.values(r.weights).reduce((a, b) => a + b, 0) === 100));
check('cada tabela de lugares soma 100%', Object.keys(LootTables.PLACES).every(t => LootRules.placeTable(t).reduce((a, e) => a + e.pct, 0) === 100));
eq('raridade desconhecida usa a tabela de lugares do comum', LootRules.placeTable('x'), LootRules.placeTable('common'));

// --- Consistência das tabelas com o catálogo, os ícones e os textos
const tableIds = [];
for (const tier of Object.keys(LootTables.TIERS)) for (const e of LootTables.TIERS[tier]) tableIds.push([tier, e]);
check('todo tesouro das tabelas existe no catálogo, tem ícone no disco e nome no arquivo de idiomas', tableIds.every(([t, e]) => ItemCatalog.has(e.id) && fs.existsSync(path.join(__dirname, '..', ItemCatalog.get(e.id).icon)) && I18n.has('item.' + e.id)),
  tableIds.filter(([t, e]) => !ItemCatalog.has(e.id)).map(x => x[1].id).join(','));
check('a ração é suprimento: não está nas tabelas de tesouro', tableIds.every(([t, e]) => e.id !== 'ration'));
check('nenhum item aparece em duas raridades', new Set(tableIds.map(x => x[1].id)).size === tableIds.length);
check('pesos positivos e limites coerentes', tableIds.every(([t, e]) => e.weight > 0 && (e.minMap === undefined || e.minMap >= 1) && (e.maxPerMap === undefined || e.maxPerMap >= 1)));
check('os suprimentos existem no catálogo', LootTables.SUPPLIES.every(s => ItemCatalog.has(s.id) && s.count >= 1));
check('chaves, Mapa e moedas NÃO estão nas tabelas', tableIds.every(([t, e]) => !['key_iron', 'key_gold', 'enchanted_map', 'gold_coin'].includes(e.id)));
check('os tesouros são armas, armaduras, peças, escudo, poções e pergaminhos (nada de comida nem de moeda)', tableIds.every(([t, e]) => ['weapon', 'armor', 'piece', 'shield', 'potion', 'scroll'].includes(ItemCatalog.get(e.id).type)));
eq('raridade de alguns itens', ['ration', 'potion_healing', 'potion_vigor', 'longsword', 'greatsword', 'plate', 'desconhecido'].map(id => LootRules.tierOf(id)), ['common', 'common', 'uncommon', 'uncommon', 'rare', 'rare', 'common']);
check('o arquivo de idiomas tem os textos novos usados no jogo', I18n.has('loot.picked') && I18n.has('loot.tooFar'));

// --- O plano de cada mapa: tesouro raro, com garantia e memória entre mapas
LootRules.resetState();
eq('a memória começa em zero', [LootRules.state.mapsSinceTreasure, LootRules.getPlan()], [0, null]);
let p = LootRules.planMap(1, always(0.99));
eq('sem sorte: nenhum tesouro no mapa 1; a memória conta 1 mapa sem', [p.treasureCount, p.forced, LootRules.state.mapsSinceTreasure, LootRules.getPlan() === p], [0, false, 1, true]);
p = LootRules.planMap(2, always(0.99));
eq('mapa 2 também sem tesouro (2 seguidos)', [p.treasureCount, p.forced, LootRules.state.mapsSinceTreasure], [0, false, 2]);
p = LootRules.planMap(3, always(0.99));
eq('o 3º mapa tem tesouro garantido, mesmo sem sorte (nunca mais de 2 seguidos sem)', [p.treasureCount, p.forced, LootRules.state.mapsSinceTreasure], [1, true, 0]);
p = LootRules.planMap(4, always(0.99));
eq('depois de um tesouro a contagem recomeça: o mapa 4 volta a ser raro', [p.treasureCount, p.forced, LootRules.state.mapsSinceTreasure], [0, false, 1]);
LootRules.resetState();
eq('com muita sorte (0) o mapa vem com 2 tesouros', LootRules.planMap(1, always(0)).treasureCount, 2);
LootRules.resetState();
eq('chance exatamente no limite (0,25) não dá tesouro', LootRules.planMap(1, always(0.25)).treasureCount, 0);
LootRules.resetState(); LootRules.planMap(1, always(0.99));
LootRules.resetState();
eq('nova partida (resetState) zera a memória e o plano', [LootRules.state.mapsSinceTreasure, LootRules.getPlan()], [0, null]);
check('planMap registra o mapa e o plano é um objeto simples', (() => { const x = LootRules.planMap(7, always(0.99)); return x.mapIndex === 7 && Object.keys(x).sort().join() === 'forced,mapIndex,treasureCount'; })());
LootRules.resetState();

// --- Sorteio dos itens de um mapa
let loot = LootRules.rollMapLoot(1, seeded(5), { mapIndex: 1, treasureCount: 0 });
const noAmmo = l => l.filter(x => x.kind !== 'ammo' && x.kind !== 'tool');   // sem a munição solta e sem o Saco de Gazuas (que sai por sorteio próprio)
eq('sem tesouro: 3 rações e 2 Poções de Cura (suprimentos) e 3 munições soltas, em todo mapa', [loot.filter(x => x.kind !== 'tool').length, noAmmo(loot).map(x => x.id), noAmmo(loot).map(x => x.kind), loot.filter(x => x.kind === 'ammo').length], [8, ['ration', 'ration', 'ration', 'potion_healing', 'potion_healing'], ['supply', 'supply', 'supply', 'supply', 'supply'], 3]);
check('a munição vem SOLTA: cada unidade é um item avulso (texto simples, sem contagem), de um tipo de munição', loot.filter(x => x.kind === 'ammo').every(x => typeof x.ref === 'string' && ['arrow', 'bolt', 'sling_bullet'].includes(x.id)));
loot = LootRules.rollMapLoot(1, seeded(5), { mapIndex: 1, treasureCount: 1 });
check('com 1 tesouro: os 5 suprimentos e 1 tesouro (que não é ração)', noAmmo(loot).length === 6 && loot.filter(x => x.kind === 'treasure').length === 1 && loot.filter(x => x.kind === 'treasure')[0].id !== 'ration', JSON.stringify(loot.map(x => x.id)));
loot = LootRules.rollMapLoot(1, seeded(5), { mapIndex: 1, treasureCount: 2 });
eq('com 2 tesouros: 7 itens (fora a munição)', [noAmmo(loot).length, loot.filter(x => x.kind === 'treasure').length], [7, 2]);
eq('mesma semente, mesmo sorteio', JSON.stringify(LootRules.rollMapLoot(3, seeded(99), { mapIndex: 3, treasureCount: 2 })), JSON.stringify(LootRules.rollMapLoot(3, seeded(99), { mapIndex: 3, treasureCount: 2 })));
check('sementes diferentes dão tesouros diferentes', JSON.stringify(LootRules.rollMapLoot(3, seeded(1), { mapIndex: 3, treasureCount: 2 })) !== JSON.stringify(LootRules.rollMapLoot(3, seeded(2), { mapIndex: 3, treasureCount: 2 })));
loot = LootRules.rollMapLoot(2, seeded(5), { mapIndex: 9, treasureCount: 2 });
check('plano de outro mapa é ignorado (sorteio próprio, sem garantia)', noAmmo(loot).length >= 3 && noAmmo(loot).length <= 5);
const stateBefore = JSON.stringify(LootRules.state);
LootRules.rollMapLoot(4, seeded(3)); LootRules.rollMapLoot(4, seeded(4), null);
eq('rollMapLoot não mexe na memória entre os mapas (só planMap mexe)', JSON.stringify(LootRules.state), stateBefore);
const treasures = (m, n, count) => { const out = []; for (let i = 0; i < n; i++) out.push(...LootRules.rollMapLoot(m, seeded(i * 7919 + m), { mapIndex: m, treasureCount: count }).filter(x => x.kind === 'treasure')); return out; };
const t1 = treasures(1, 4000, 1), t2 = treasures(2, 3000, 1), t3 = treasures(3, 4000, 1), t4 = treasures(4, 4000, 1), t5 = treasures(5, 4000, 1), t8 = treasures(8, 4000, 2);
const has = (list, ids) => list.some(x => ids.includes(x.id));
check('mapas 1 e 2: sem armadura média nem pesada (antes do mapa mínimo)', !has(t1, ['scale_mail', 'breastplate', 'ring_mail', 'half_plate', 'chain_mail', 'splint', 'plate']) && !has(t2, ['scale_mail', 'breastplate', 'ring_mail', 'half_plate', 'chain_mail', 'splint', 'plate']));
check('armadura pesada (cota de malha e meia-armadura) só do mapa 4 em diante', !has(t3, ['chain_mail', 'half_plate']) && has(t4, ['chain_mail', 'half_plate']));
check('talas e placas só do mapa 5 em diante', !has(t4, ['splint', 'plate']) && has(t5, ['splint', 'plate']));
check('limite de cópias por mapa (escudo, elmo, braceletes, grevas, amuleto, armaduras raras: no máximo 1), mesmo com 2 tesouros', (() => { for (let i = 0; i < 3000; i++) { const l = LootRules.rollMapLoot(8, seeded(i), { mapIndex: 8, treasureCount: 2 }); for (const id of ['shield', 'iron_helm', 'iron_bracers', 'iron_greaves', 'bronze_amulet', 'chain_mail', 'plate', 'breastplate']) if (l.filter(x => x.id === id).length > 1) return false; } return true; })());
check('os tesouros variam bastante (muitos itens diferentes)', new Set(t5.map(x => x.id)).size >= 25, new Set(t5.map(x => x.id)).size);
check('mágicos ainda não existem: a raridade mágica cai para rara e nada fica sem tesouro', t5.every(x => x.tier !== 'magical') && t5.length === 4000 && t5.some(x => x.tier === 'rare'));
check('armas vêm com durabilidade entre 50% e 100% do máximo; o resto é só o id', t8.every(x => { const item = ItemCatalog.get(x.id); if (item.type === 'weapon') { const d = x.ref.durability; return d >= Math.max(1, Math.round(item.maxDurability * 0.5)) && d <= item.maxDurability && x.ref.id === x.id; } return x.ref === x.id; }));
check('as armas gastas variam (nem todas no máximo)', new Set(t8.filter(x => typeof x.ref === 'object').map(x => x.ref.durability / ItemCatalog.get(x.id).maxDurability < 1)).size === 2);
check('todo tesouro tem peso, ícone e nome', t8.every(x => ItemCatalog.get(x.id).weight >= 0 && ItemCatalog.get(x.id).icon && ItemCatalog.get(x.id).name));

// --- Uma longa sequência de mapas: com que frequência aparecem os tesouros, e quanta Fadiga os itens devolvem
LootRules.resetState();
const SEQ = 30000;
let gaps = [], since = 0, maxSince = 0, withTreasure = 0, itemTotal = 0, fp = 0, healing = 0, rationsOk = true;
const stream = seeded(20261212);   // UMA sequência para todos os mapas (uma semente nova por mapa daria números mal distribuídos)
for (let m = 1; m <= SEQ; m++) {
  const mapIndex = 1 + (m % 8);
  const plan = LootRules.planMap(mapIndex, stream);
  const l = LootRules.rollMapLoot(mapIndex, stream, plan);
  itemTotal += l.filter(x => x.kind !== 'ammo' && x.kind !== 'tool').length;
  if (l.filter(x => x.id === 'ration').length !== 3) rationsOk = false;
  fp += l.filter(x => x.id === 'ration').length * 6 + l.filter(x => x.id === 'potion_vigor').length * 10;
  healing += l.filter(x => x.id === 'potion_healing').length;
  if (plan.treasureCount > 0) { withTreasure++; gaps.push(since + 1); since = 0; } else { since++; maxSince = Math.max(maxSince, since); }
}
const meanGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
eq('nunca mais de 2 mapas seguidos sem tesouro', maxSince, 2);
check('um tesouro a cada 2 a 3 mapas, em média (aqui ' + meanGap.toFixed(2) + ')', meanGap >= 2.1 && meanGap <= 2.5, meanGap.toFixed(2));
check('tesouro em cerca de 43% dos mapas (entre 38% e 48%)', withTreasure / SEQ > 0.38 && withTreasure / SEQ < 0.48, (withTreasure / SEQ).toFixed(3));
check('Saco de Gazuas: sai em cerca de 60% dos mapas, no máximo um, como ferramenta', (() => { let n = 0; const N = 3000; for (let i = 0; i < N; i++) { const l = LootRules.rollMapLoot(2, Math.random, { mapIndex: 2, treasureCount: 0 }); const k = l.filter(x => x.id === 'lockpicks'); if (k.length > 1 || (k[0] && k[0].kind !== 'tool')) return false; n += k.length; } return n / N > 0.54 && n / N < 0.66; })());
check('cerca de 5,5 itens por mapa (3 rações, 2 Poções de Cura e os tesouros)', itemTotal / SEQ > 5.3 && itemTotal / SEQ < 5.7, (itemTotal / SEQ).toFixed(2));
check('toda masmorra tem exatamente 3 rações', rationsOk);
const coverage = fp / SEQ / 62.7;
check('rações e poções de vigor devolvem cerca de 30% da Fadiga de uma exploração média (entre 25% e 36%): o resto vem do descanso', coverage > 0.25 && coverage < 0.36, coverage.toFixed(3));
check('Poção de Cura: 2 garantidas por mapa, mais as raras dos tesouros (entre 2,0 e 2,3 por mapa)', healing / SEQ >= 2 && healing / SEQ < 2.3, (healing / SEQ).toFixed(3));

// --- Gerador de verdade: colocação dos itens, mapa a mapa, com a memória entre mapas
LootRules.resetState();
const N = 500;
let allSolvable = true, short = 0, placedTotal = 0, plannedTotal = 0, badTile = 0, dupTile = 0, unreachable = 0, badFields = 0, startGoal = 0, stateOk = true;
let sinceT = 0, maxSinceT = 0, prevState = 0;
function reachable(res) {
  const seen = new Set([g.start.x + ',' + g.start.y]); const stack = [[g.start.x, g.start.y]];
  while (stack.length) { const [x, y] = stack.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= 36 || ny >= 36 || res.grid[ny][nx] === 1 || seen.has(nx + ',' + ny)) continue; seen.add(nx + ',' + ny); stack.push([nx, ny]); } }
  return seen;
}
const supplyShare = { room: 0, dead_end: 0, secret: 0 };
for (let i = 0; i < N; i++) {
  const mapIndex = 1 + (i % 8);
  const res = g.gen(mapIndex);
  if (!g.solvable(res)) allSolvable = false;
  const plan = LootRules.getPlan();
  // a memória entre mapas muda UMA vez por mapa, mesmo se o gerador tentou o mapa mais de uma vez
  const expectedState = plan.treasureCount > 0 ? 0 : prevState + 1;
  if (LootRules.state.mapsSinceTreasure !== expectedState || plan.mapIndex !== mapIndex) stateOk = false;
  prevState = LootRules.state.mapsSinceTreasure;
  if (plan.treasureCount > 0) sinceT = 0; else { sinceT++; maxSinceT = Math.max(maxSinceT, sinceT); }
  const items = g.items;
  const expected = 3 + plan.treasureCount;
  plannedTotal += expected; placedTotal += items.length; if (items.length < expected) short++;
  const taken = new Set([...g.keys, ...g.coins].map(o => o.x + ',' + o.y));
  const seen = reachable(res);
  const mine = new Set();
  for (const it of items) {
    const k = it.x + ',' + it.y;
    if (res.grid[it.y][it.x] !== 0) badTile++;
    if (taken.has(k) || mine.has(k)) dupTile++;
    if (!seen.has(k)) unreachable++;
    if (k === g.start.x + ',' + g.start.y || k === g.goal.x + ',' + g.goal.y) startGoal++;
    if (!['room', 'dead_end', 'secret'].includes(it.place) || !['room', 'dead_end', 'secret'].includes(it.rolledPlace) || it.spot !== 'floor' || it.type !== 'item' || it.collected !== false || !['supply', 'tool', 'treasure', 'ammo'].includes(it.kind)) badFields++;
    mine.add(k);
    if (it.kind === 'supply') supplyShare[it.place]++;
  }
}
check('500 masmorras com itens continuam todas resolvíveis', allSolvable);
check('todos os itens do plano são colocados (99% ou mais)', placedTotal / plannedTotal > 0.99, placedTotal + '/' + plannedTotal + ' em ' + short + ' mapas com falta');
check('a memória dos tesouros muda uma vez por mapa, mesmo quando o gerador tenta o mapa de novo', stateOk);
eq('na sequência do gerador, nunca mais de 2 mapas seguidos sem tesouro', maxSinceT <= 2, true);
eq('nenhum item em parede, porta, nem na casa de outro item, chave ou moeda', [badTile, dupTile], [0, 0]);
eq('nenhum item na casa de partida ou de chegada', startGoal, 0);
eq('todo item é alcançável a partir da partida', unreachable, 0);
eq('campos dos itens do chão válidos (lugar, tipo, chão, não coletado, suprimento ou tesouro)', badFields, 0);
const supplyTotal = supplyShare.room + supplyShare.dead_end + supplyShare.secret;
check('as rações ficam mais nas salas (cerca de 60%)', supplyShare.room / supplyTotal > 0.5 && supplyShare.room / supplyTotal < 0.7, (supplyShare.room / supplyTotal).toFixed(2));
let maxItems = 0; for (let i = 0; i < 300; i++) { g.gen(2); maxItems = Math.max(maxItems, g.items.length); }
check('os itens são sorteados de novo a cada mapa (não acumulam)', maxItems > 0 && maxItems <= 14, maxItems);
const withoutLoot = noLoot.gen(1);
eq('sem as regras de itens carregadas, o gerador funciona e não coloca item nenhum', [Array.isArray(withoutLoot.grid), noLoot.items.length], [true, 0]);
check('nomes dos itens do mapa existem no idioma', (g.gen(4), g.items.every(it => ItemCatalog.resolve(it.ref).name.length > 0)));

console.log('\nTestes dos itens aprovados: ' + passed + ' | falhas: ' + failures.length);
if (failures.length) {
  console.log('\nFALHAS:');
  failures.forEach(f => console.log(' - ' + f));
  process.exit(1);
}
