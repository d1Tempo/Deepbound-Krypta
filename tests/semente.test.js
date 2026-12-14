/**
 * tests/semente.test.js
 * Sorteio com semente (js/core/rng.js): a mesma semente repete a mesma sequência; withSeed devolve o estado; e o GERADOR REAL de masmorras
 * produz exatamente o mesmo mapa (paredes, portas, itens, inimigos e armadilhas) a partir da mesma semente da partida, em qualquer ordem.
 * Rode:   node tests/semente.test.js
 */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

// --- o módulo sozinho
const Rng = new Function(read('core/rng.js') + '\nreturn Rng;')();
const seq = (n, k) => { Rng.seed(n); const a = []; for (let i = 0; i < k; i++) a.push(Rng.random()); Rng.unseed(); return a; };
check('mesma semente, mesma sequência', JSON.stringify(seq(42, 50)) === JSON.stringify(seq(42, 50)));
check('sementes diferentes, sequências diferentes (inclusive vizinhas)', JSON.stringify(seq(42, 20)) !== JSON.stringify(seq(43, 20)) && JSON.stringify(seq(0, 20)) !== JSON.stringify(seq(1, 20)));
const many = seq(7, 20000);
check('valores de 0 (inclusive) a 1 (exclusive)', many.every(v => v >= 0 && v < 1));
const mean = many.reduce((a, b) => a + b, 0) / many.length;
const buckets = Array(10).fill(0); for (const v of many) buckets[Math.floor(v * 10)]++;
check('distribuição uniforme (média ~0,5 e cada décimo com 8% a 12%)', Math.abs(mean - 0.5) < 0.01 && buckets.every(b => b / many.length > 0.08 && b / many.length < 0.12), mean.toFixed(3) + ' ' + buckets.join(','));
Rng.seed(5); const ints = new Set(); for (let i = 0; i < 500; i++) ints.add(Rng.int(2, 6)); Rng.unseed();
check('Rng.int cobre o intervalo inteiro e só ele', [...ints].sort().join() === '2,3,4,5,6');
check('sem semente é imprevisível (Math.random)', !Rng.isSeeded() && Rng.random() !== Rng.random());
Rng.seed(9); const a1 = Rng.random(); const viaWith = Rng.withSeed(1234, () => [Rng.random(), Rng.random()]); const a2 = Rng.random();
Rng.seed(9); const b1 = Rng.random(), b2 = Rng.random();
check('withSeed devolve o sorteio ao estado anterior (a sequência de fora segue como se nada tivesse acontecido)', a1 === b1 && a2 === b2);
check('withSeed repete o mesmo resultado', JSON.stringify(Rng.withSeed(1234, () => [Rng.random(), Rng.random()])) === JSON.stringify(viaWith));
Rng.unseed();
let threw = false; try { Rng.withSeed(1, () => { throw new Error('x'); }); } catch (e) { threw = true; }
check('withSeed devolve o estado mesmo se der erro lá dentro', threw && !Rng.isSeeded());
const ms = [1, 2, 3, 4, 5].map(n => Rng.mapSeed(99, n));
check('semente de cada mapa: estável e diferente por mapa e por partida', ms.join() === [1, 2, 3, 4, 5].map(n => Rng.mapSeed(99, n)).join() && new Set(ms).size === 5 && Rng.mapSeed(99, 1) !== Rng.mapSeed(100, 1));
check('a semente da partida é guardada até pedirem outra', Rng.newGameSeed(777) === 777 && Rng.gameSeed() === 777 && Rng.newGameSeed() !== 777);
check('semente nova é imprevisível', Rng.freshSeed() !== Rng.freshSeed());

// --- o gerador real
const lootFiles = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/loot-tables.js', 'items/loot-rules.js'];
const G = new Function(read('core/rng.js') + '\n' + read('core/utils.js') + '\n' + lootFiles.map(read).join('\n') + read('core/config.js') + '\n' + read('dungeon/traps.js') + '\n' + read('dungeon/spawns.js') + '\n' + read('dungeon/generator.js') + `
function genMap(gameSeed, n) {          // o mesmo caminho do loadMap (js/game.js)
  if (n === 1) lastCornerChoice = -1;
  const res = Rng.withSeed(Rng.mapSeed(gameSeed, n), () => generateProceduralDungeon(n));
  return JSON.stringify({ grid: res.grid, rooms: res.rooms, doors: res.doorList, keys: keysOnFloor, coins: coinsOnFloor, items: itemsOnFloor, spawns: enemySpawns, traps: trapPlan, start: START_POS, goal: GOAL_POS });
}
function newGame() { LootRules.resetState(); lastCornerChoice = -1; }
return { genMap, newGame, Rng };`)();
function run(seed, maps) { G.newGame(); return maps.map(n => G.genMap(seed, n)); }
const A = run(123456, [1, 2, 3, 4]), B = run(123456, [1, 2, 3, 4]);
check('a mesma semente gera os mesmos 4 mapas (paredes, portas, itens, inimigos, armadilhas)', A.every((m, i) => m === B[i]));
const C = run(123457, [1, 2, 3, 4]);
check('outra semente gera outros mapas', A.every((m, i) => m !== C[i]));
const D = run(123456, [1, 2, 3, 4, 5]);
check('pedir um mapa a mais não muda os anteriores', A.every((m, i) => m === D[i]));
check('gerar mapas de uma semente não mexe no sorteio de fora', (() => { G.Rng.seed(31); const x = G.Rng.random(); G.Rng.seed(31); run(5, [1, 2]); return G.Rng.random() === x; })());
G.Rng.unseed();
let same = 0; for (let s = 1; s <= 40; s++) { const x = run(s * 7919, [1, 2]); const y = run(s * 7919, [1, 2]); if (x[0] === y[0] && x[1] === y[1]) same++; }
check('40 sementes: cada uma reproduz exatamente seus mapas', same === 40, same);
const first = new Set(); for (let s = 1; s <= 60; s++) first.add(JSON.parse(run(s * 104729, [1])[0]).start.x + ',' + JSON.parse(run(s * 104729, [1])[0]).start.y);
check('a partida do mapa 1 varia com a semente (cantos diferentes)', first.size >= 3, first.size);

// --- ligações no jogo
const game = read('game.js'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
check('loadMap gera o mapa dentro de withSeed(mapSeed(...))', /Rng\.withSeed\(Rng\.mapSeed\(Rng\.gameSeed\(\), currentMapIndex\)/.test(game) && /if \(mapIndex === 1\) \{[^}]*lastCornerChoice = -1;[^}]*LootRules\.resetState\(\)/.test(game));
check('nova partida troca a semente', /Rng\.newGameSeed\(\)/.test(game));
check('rng.js é carregado antes de utils.js e do gerador', html.indexOf('core/rng.js') > 0 && html.indexOf('core/rng.js') < html.indexOf('core/utils.js') && html.indexOf('core/rng.js') < html.indexOf('dungeon/generator.js'));
const left = [];
for (const f of (function walk(d) { const out = []; for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) out.push(...walk(p)); else if (p.endsWith('.js')) out.push(p); } return out; })('.'))
  if (/Math\.random/.test(read(f)) && !/core[\\/](rng|audio)\.js|dev-enemies\.js/.test(f)) left.push(f);
check('nenhum sorteio do jogo fora do Rng (só som, enfeites e ferramentas de desenvolvedor)', left.length === 0, left.join());

console.log(`  Testes da semente aprovados: ${passed} | falhas: ${failures.length}`);
if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
