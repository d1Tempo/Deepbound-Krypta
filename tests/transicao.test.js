/**
 * tests/transicao.test.js
 * Transição entre masmorras: atrás da partida há a CURVA vinda da masmorra anterior (casa da curva, corredor de 3 casas e a porta de saída
 * anterior, trancada). Usa o gerador REAL em 400 mapas. Rode:   node tests/transicao.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const utilsStub = `
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
`;
const g = new Function(read('core/rng.js') + '\n' + utilsStub + read('core/config.js') + '\n' + read('dungeon/generator.js') +
  '\nreturn { gen: generateProceduralDungeon, solvable: isDungeonSolvable, TILE_FREE, TILE_WALL, TILE_ENTRANCE_DOOR, MAP_SIZE, get start() { return START_POS; }, get door() { return ENTRANCE_DOOR_POS; }, get arrival() { return ARRIVAL_POS; } };')();
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

let bad = [];
for (let i = 0; i < 400; i++) {
  const res = g.gen(1 + (i % 6));
  const { grid, doorList } = res; const s = g.start, d = g.door, a = g.arrival;
  const step = Math.sign(d.x - s.x);
  const problems = [];
  if (d.y !== (s.y === 33 ? 34 : 1)) problems.push('porta fora da linha da curva');
  if (Math.abs(d.x - s.x) !== 4 || Math.abs(a.x - s.x) !== 3 || a.y !== d.y) problems.push('distâncias');
  if (step !== (s.x < 18 ? 1 : -1)) problems.push('rumo do corredor (deve ir para dentro do mapa)');
  for (let k = 0; k <= 3; k++) if (grid[d.y][s.x + k * step] !== g.TILE_FREE) problems.push('casa ' + k + ' do corredor não é livre');
  if (grid[d.y][d.x] !== g.TILE_ENTRANCE_DOOR) problems.push('a porta anterior não está no mapa');
  if (grid[s.y][s.x] !== g.TILE_FREE) problems.push('partida');
  // a curva fica colada na partida (na linha de trás)
  if (Math.abs(s.y - d.y) !== 1) problems.push('curva não encosta na partida');
  // olhando da chegada, a equipe anda em direção à curva
  if (a.dir !== (step === 1 ? 3 : 1)) problems.push('direção da chegada');
  // o resto do corredor é parede (nada de buracos para fora)
  const rowOther = d.y === 34 ? 35 : 0;
  for (let k = 0; k <= 4; k++) if (grid[rowOther][s.x + k * step] !== g.TILE_WALL) problems.push('borda aberta');
  if (!doorList.some(x => x.type === g.TILE_ENTRANCE_DOOR && x.x === d.x && x.y === d.y)) problems.push('registro da porta');
  if (!g.solvable(res)) problems.push('masmorra sem solução');
  if (problems.length) bad.push('mapa ' + i + ': ' + problems.join('; '));
}
check('400 masmorras: a curva, o corredor e a porta anterior estão corretos e a masmorra tem solução', bad.length === 0, bad.slice(0, 3).join(' | '));

// o fluxo do jogo: atravessar a Porta Especial aberta carrega o próximo mapa na chegada
const mv = read('player/movement.js'), it = read('player/interactions.js'), game = read('game.js');
check('andar sobre a Porta Especial aberta carrega o mapa seguinte com fromExit', /TILE_SPECIAL_DOOR\) \{[\s\S]*loadMap\(next, \{ fromExit: true \}\)/.test(mv));
check('a porta de saída já nasce aberta e sem mecanismo (só a porta de ouro vem antes)', /TILE_SPECIAL_DOOR\) \{[^}]*open = true; doors\[key\]\.anim = 1/.test(read('dungeon/doors.js')) && !/btn\.isSpecial \|\| door\.type === TILE_SPECIAL_DOOR/.test(it) && /burnMapAtExit/.test(mv));
check('não há mais exigência de duas chaves na saída', !/Porta Especial continua trancada/.test(it) && !/Porta Especial de saída está bloqueada/.test(mv));
check('loadMap com fromExit põe a equipe na chegada, olhando para a curva', /opts && opts\.fromExit/.test(game) && /ARRIVAL_POS\.dir/.test(game));
console.log('\n  Testes da transição aprovados: ' + passed + ' | falhas: ' + failures.length);
if (failures.length) { console.log('  FALHAS:'); failures.forEach(f => console.log('   - ' + f)); process.exit(1); }
