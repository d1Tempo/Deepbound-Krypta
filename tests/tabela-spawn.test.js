/**
 * tests/tabela-spawn.test.js
 * A tabela única de aparição (SpawnTable) e as regras gerais que dependem de uma só fonte: quem aparece onde e quando, tamanhos de grupo, o gerador e a emboscada
 * pedindo à tabela, o grupo inicial explícito e as constantes únicas de alcance e fileira. Rode:   node tests/tabela-spawn.test.js
 */
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
let passed = 0; const failures = [];
const check = (name, cond, detail) => { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); };
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));

const G = new Function(read('core/rng.js') + '\n' + read('dungeon/spawn-table.js') + '\n' + read('combat/enemy-catalog.js').replace(/I18n\.t\([^)]*\)/g, "''") + '\nreturn { SpawnTable, Rng, EnemyCatalog };')();
const { SpawnTable, EnemyCatalog } = G;
const lcg = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const many = (place, map, n, opts) => { const r = lcg(1234 + map * 7 + place.length); return Array.from({ length: n }, () => SpawnTable.compose(place, map, r, opts)); };

// quem pode aparecer onde
eq('mapa 1, salão: goblin e rato (nada de esqueleto, lobo ou aranha)', SpawnTable.typesFor('room', 1).sort(), ['giant_rat', 'goblin']);
eq('mapa 2, salão: entram esqueleto e lobo', SpawnTable.typesFor('room', 2).sort(), ['giant_rat', 'goblin', 'skeleton', 'wolf']);
eq('mapa 3, salão: entra a aranha gigante', SpawnTable.typesFor('room', 3).sort(), ['giant_rat', 'giant_spider', 'goblin', 'skeleton', 'wolf']);
check('beco sem saída: sem lobo e sem aranha', !SpawnTable.typesFor('dead_end', 5).includes('wolf') && !SpawnTable.typesFor('dead_end', 5).includes('giant_spider'));
check('emboscada: tem lobo e aranha (do mapa 3)', SpawnTable.typesFor('ambush', 3).includes('wolf') && SpawnTable.typesFor('ambush', 3).includes('giant_spider') && !SpawnTable.typesFor('ambush', 2).includes('giant_spider'));

// o que o sorteio devolve nunca foge da tabela, cabe na casa e existe no catálogo
for (const place of ['room', 'dead_end', 'ambush']) for (const map of [1, 2, 3, 5, 8]) {
  const groups = many(place, map, 400, { spidersLeft: 2 });
  const allowed = new Set(SpawnTable.typesFor(place, map));
  check('sorteio ' + place + ' mapa ' + map + ': só tipos da tabela, de 1 a 4 por grupo', groups.every(g => g.length >= 1 && g.length <= 4 && g.every(t => allowed.has(t))), JSON.stringify(groups.find(g => !g.every(t => allowed.has(t)))));
  check('sorteio ' + place + ' mapa ' + map + ': todo tipo existe no catálogo', groups.every(g => g.every(t => EnemyCatalog.has(t))));
}
// formas dos grupos
const rooms2 = many('room', 2, 1500);
const wolves = rooms2.filter(g => g[0] === 'wolf');
check('mapa 2: aparecem matilhas de lobos, sempre de 2 ou 3, só lobos', wolves.length > 50 && wolves.every(g => (g.length === 2 || g.length === 3) && g.every(t => t === 'wolf')), wolves.length);
const rats = many('room', 1, 1500).filter(g => g[0] === 'giant_rat');
check('mapa 1: aparecem grupos de ratos gigantes (2 a 4), só ratos', rats.length > 50 && rats.every(g => g.length >= 2 && g.length <= 4 && g.every(t => t === 'giant_rat')), rats.length);
const guards = many('dead_end', 3, 1500).filter(g => g[0] === 'giant_rat');
check('guardião de beco: rato em grupo de 1 ou 2', guards.length > 20 && guards.every(g => g.length <= 2));
const bands = rooms2.filter(g => g[0] === 'goblin' || g[0] === 'skeleton');
check('o bando misto continua existindo (goblins e esqueletos no mapa 2)', bands.length > 300 && bands.some(g => g.includes('skeleton')) && bands.some(g => g.includes('goblin')));
check('mapa 1: nunca esqueleto', many('room', 1, 800).every(g => !g.includes('skeleton')) && many('ambush', 1, 800).every(g => !g.includes('skeleton')));
// aranha: sozinha, e o salão respeita o limite por mapa
const withSpider = many('room', 3, 1500, { spidersLeft: 1 }).filter(g => g.includes('giant_spider'));
check('aranha no salão: sempre sozinha', withSpider.length > 100 && withSpider.every(g => g.length === 1));
check('sem aranha sobrando no mapa, o salão não sorteia aranha', many('room', 3, 800, { spidersLeft: 0 }).every(g => !g.includes('giant_spider')));
eq('limite de aranhas por mapa', [1, 2, 3, 5, 6, 9].map(m => SpawnTable.maxSpiders(m)), [0, 0, 1, 1, 2, 2]);
check('emboscada a partir do mapa 3 às vezes é a aranha', many('ambush', 3, 800).some(g => g[0] === 'giant_spider') && many('ambush', 2, 800).every(g => !g.includes('giant_spider')));
// determinismo: a mesma semente dá o mesmo grupo
eq('mesma semente, mesmo grupo', [many('room', 4, 30), many('room', 4, 30)].map(x => JSON.stringify(x)).filter((v, i, a) => a.indexOf(v) === i).length, 1);

// ninguém mais escolhe tipos de inimigo fora da tabela
const spawnsSrc = read('dungeon/spawns.js'), ambushSrc = read('combat/ambush.js');
check('spawns.js e ambush.js não citam goblin nem esqueleto: pedem à tabela', !/'goblin'|'skeleton'/.test(spawnsSrc.replace(/\/\*[\s\S]*?\*\//, '')) && !/'goblin'|'skeleton'/.test(ambushSrc.replace(/\/\*[\s\S]*?\*\//, '')) && /SpawnTable\.compose/.test(spawnsSrc) && /SpawnTable\.compose/.test(ambushSrc));
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
check('index.html carrega a tabela antes do gerador de spawns e da emboscada', html.indexOf('spawn-table.js') > 0 && html.indexOf('spawn-table.js') < html.indexOf('dungeon/spawns.js') && html.indexOf('spawn-table.js') < html.indexOf('combat/ambush.js'));

// regras gerais com uma só fonte
const presets = new Function(read('party/character-presets.js') + '\nreturn CharacterPresets;')();
eq('grupo inicial explícito: guerreiro, clériga, ladino, maga', presets.STARTING_GROUP, ['preset-guerreiro-anao-m', 'preset-clerigo-anao-f', 'preset-ladino-elfo-m', 'preset-mago-elfo-f']);
check('Cassian e Elara não estão no grupo inicial', !presets.STARTING_GROUP.includes('preset-paladino-humano-m') && !presets.STARTING_GROUP.includes('preset-ladino-humano-f'));
const rules = new Function('const Rng = { random: Math.random };\n' + read('combat/combat-rules.js') + '\nreturn CombatRules;')();
const turnsSrc = read('combat/turns.js'), hudSrc = read('party/party-hud.js'), devSrc = read('combat/dev-enemies.js');
check('alcance de 4 casas numa constante só (CombatRules.MAX_RANGE)', rules.MAX_RANGE === 4 && /ENGAGE_RANGE = CombatRules\.MAX_RANGE/.test(turnsSrc) && !/dist <= 4/.test(devSrc));
check('as fileiras usam CombatRules.FRONT_ROW_SIZE (nada de "row < 2" fixo no HUD)', rules.FRONT_ROW_SIZE === 2 && /FRONT_ROW_SIZE/.test(hudSrc) && !/row < 2/.test(hudSrc));
check('uma só regra de proficiência com arma (CombatRules usa EquipmentRules)', /EquipmentRules\.isWeaponProficient/.test(read('combat/combat-rules.js')));

console.log(`Testes da tabela de aparição e regras gerais aprovados: ${passed} | falhas: ${failures.length}`);
if (failures.length) { console.log('\nFALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
