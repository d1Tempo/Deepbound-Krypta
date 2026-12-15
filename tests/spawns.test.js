/**
 * tests/spawns.test.js
 * Inimigos no mapa: planejamento (gerador REAL em 600 mapas) e vigilância (Guardians + Pursuit). Rode:   node tests/spawns.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const utilsStub = `
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
`;
const g = new Function(read('core/rng.js') + '\n' + utilsStub + read('core/config.js') + '\n' + read('dungeon/spawn-table.js') + '\n' + read('dungeon/spawns.js') + '\n' + read('dungeon/generator.js') +
  `\nreturn { gen: generateProceduralDungeon, EnemySpawns, SpawnTable, TILE_FREE, TILE_DOOR, MAP_SIZE,
    get spawns() { return enemySpawns; }, get keys() { return keysOnFloor; }, get coins() { return coinsOnFloor; }, get items() { return itemsOnFloor; },
    get start() { return START_POS; }, get goal() { return GOAL_POS; }, get arrival() { return ARRIVAL_POS; } };`)();
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

const counts = { 1: [], 2: [], 4: [] };
const bad = [];
let spiders = 0, anyAwake = 0, anyDead = 0, anySkel1 = 0, anyRoom = 0, total = 0;
for (let i = 0; i < 600; i++) {
  const mapIndex = [1, 2, 4][i % 3];
  const res = g.gen(mapIndex);
  const sp = g.spawns, grid = res.grid;
  counts[mapIndex].push(sp.length);
  const problems = [];
  const cells = new Map();
  for (const s of sp) {
    total++;
    if (!g.SpawnTable.typesFor(s.place, mapIndex).includes(s.type)) problems.push('tipo ' + s.type + ' fora da tabela em ' + s.place + ' no mapa ' + mapIndex);   // só sai o que a tabela única permite
    if (s.type === 'wolf' && mapIndex < 2) problems.push('lobo antes do mapa 2');
    if (s.type === 'giant_spider') { spiders++; if (mapIndex < 3) problems.push('aranha antes do mapa 3'); if (s.place !== 'room') problems.push('aranha fora de salão'); if (sp.filter(o => o.x === s.x && o.y === s.y).length !== 1) problems.push('aranha dividindo a casa'); }
    if (s.type === 'skeleton' && mapIndex === 1) anySkel1++;
    if (grid[s.y][s.x] !== g.TILE_FREE) problems.push('fora do chão');
    if (Math.abs(s.x - g.start.x) + Math.abs(s.y - g.start.y) < 3) problems.push('perto da partida');
    if (Math.abs(s.x - g.goal.x) + Math.abs(s.y - g.goal.y) < 3) problems.push('perto da saída');
    if (Math.abs(s.x - g.arrival.x) + Math.abs(s.y - g.arrival.y) < 3) problems.push('perto da chegada');
    for (const o of [g.keys, g.coins, g.items]) if (o.some(k => k.x === s.x && k.y === s.y)) problems.push('em cima de item');
    for (const [dx, dy] of [[0,1],[1,0],[0,-1],[-1,0]]) { const v = grid[s.y + dy] && grid[s.y + dy][s.x + dx]; if (v !== undefined && v !== g.TILE_FREE && v !== 1) problems.push('colado em porta'); }
    if (s.awake) anyAwake++;
    if (s.awake && s.place !== 'room') problems.push('guardião de beco desperto');
    if (s.place === 'dead_end') anyDead++; else anyRoom++;
    const k = s.x + ',' + s.y;
    if (!cells.has(k)) cells.set(k, { n: 0, group: s.group });
    const c = cells.get(k); c.n++;
    if (c.group !== s.group) problems.push('dois grupos na mesma casa');
  }
  for (const [, c] of cells) if (c.n > 4) problems.push('mais de 4 na casa');
  if (mapIndex === 1 && sp.some(s => s.type === 'skeleton')) problems.push('esqueleto no mapa 1');
  if (problems.length) bad.push('mapa ' + i + ': ' + [...new Set(problems)].join('; '));
}
check('planejamento sem problemas em 600 mapas', bad.length === 0, bad.slice(0, 3).join(' | '));
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
check('guardiões de beco respeitam o limite', (() => { for (let i = 0; i < 100; i++) { g.gen(1); const n = new Set(g.spawns.filter(s => s.place === 'dead_end').map(s => s.group)).size; if (n > g.EnemySpawns.maxGuards(1)) return false; } return true; })());
check('mapa 1 tem poucos inimigos e mapa 4 tem mais', avg(counts[1]) < avg(counts[4]), avg(counts[1]).toFixed(1) + ' vs ' + avg(counts[4]).toFixed(1));
check('aranhas aparecem no mapa 4 e respeitam o limite', spiders > 0 && g.EnemySpawns.maxSpiders(2) === 0 && g.EnemySpawns.maxSpiders(4) === 1);
check('todo mapa 1 tem ao menos um grupo', counts[1].every(n => n > 0));
check('há inimigos despertos', anyAwake > 0);
check('há guardiões de beco', anyDead > 0);
check('há grupos em salões', anyRoom > 0);
check('percentual de despertos razoável', anyAwake / anyRoom > 0.15 && anyAwake / anyRoom < 0.6, (anyAwake / anyRoom).toFixed(2));

// ---- vigilância ----
const enemyCat = { goblin: { id: 'goblin', hp: 7, size: 1 } };
const h = new Function(`
  const TILE_WALL = 1, TILE_FREE = 0;
  const grid = [
    [1,1,1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1,1,1,1,1]
  ];
  let wallAt = null;
  const player = { x: 1, y: 1 };
  function isOpaqueForVision(x, y) { return grid[y][x] === 1 || (wallAt && wallAt.x === x && wallAt.y === y); }
  let active = false;
  const Turns = { isActive: () => active };
  const list = [];
  const Enemies = { all: () => list.filter(e => e.hp > 0), create(t, x, y) { const e = { typeId: t, x, y, hp: 7 }; list.push(e); return e; } };
  const added = [];
  const Pursuit = { add(es) { added.push(...es); return true; } };
  ${read('combat/guardians.js')}
  return { Guardians, player, list, added, setActive: v => { active = v; }, setWall: w => { wallAt = w; } };
`)();
const G = h.Guardians;
const made = G.spawnAll([
  { type: 'goblin', x: 5, y: 1, group: 1, place: 'room', awake: true },
  { type: 'goblin', x: 5, y: 1, group: 1, place: 'room', awake: true },
  { type: 'goblin', x: 8, y: 1, group: 2, place: 'room', awake: false }
], { noTimer: true });
check('spawnAll cria os inimigos com grupo e desperto', made.length === 3 && made[0].group === 1 && made[0].awake === true && made[2].awake === false);
check('vê em linha reta', G.sees(5, 1));
h.setWall({ x: 3, y: 1 });
check('parede/porta fechada no meio tira a visão', !G.sees(5, 1));
h.setWall(null);
h.setActive(true);
check('não vigia durante a batalha', G.check().length === 0);
h.setActive(false);
const woke = G.check();
check('acorda o grupo inteiro que viu a equipe', woke.length === 2 && h.added.length === 2);
check('o parado não acorda', !made[2].chasing);
check('não acorda duas vezes', G.check().length === 0);
h.player.x = 1; made[0].chasing = false; made[1].chasing = false;
h.player.x = 1;
check('longe demais não vê', !G.sees(1 + G.SIGHT + 1, 1) && G.sees(1 + G.SIGHT, 1));
console.log(`spawns.test: ${passed} ok, ${failures.length} falhas`);
for (const f of failures) console.log(' - ' + f);
process.exit(failures.length ? 1 : 0);
