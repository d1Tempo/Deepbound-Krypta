/**
 * tests/armadilhas.test.js
 * Armadilhas: planejamento (gerador REAL, 600 mapas), runa de aviso, disparo (dardos, guilhotina, alarme), inércia, e as habilidades do ladino
 * (procurar e desarmar). Rode:   node tests/armadilhas.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const utilsStub = `
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
`;
// 1) planejamento com o gerador real
const g = new Function(read('core/rng.js') + '\n' + utilsStub + read('core/config.js') + '\n' + read('dungeon/traps.js') + '\n' + read('dungeon/spawn-table.js') + '\n' + read('dungeon/spawns.js') + '\n' + read('dungeon/generator.js') +
  `\nreturn { gen: generateProceduralDungeon, Traps, TILE_FREE, TILE_WALL, TILE_DOOR, DIRECTIONS,
    get plan() { return trapPlan; }, get spawns() { return enemySpawns; }, get keys() { return keysOnFloor; }, get coins() { return coinsOnFloor; }, get items() { return itemsOnFloor; },
    get start() { return START_POS; }, get goal() { return GOAL_POS; }, get arrival() { return ARRIVAL_POS; } };`)();
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));

const bad = [];
let withTrap = 0, types = new Set(), total = 0, perMap = { 1: 0, 2: 0, 4: 0 }, maps = { 1: 0, 2: 0, 4: 0 };
for (let i = 0; i < 600; i++) {
  const mapIndex = [1, 2, 4][i % 3];
  const res = g.gen(mapIndex);
  const grid = res.grid, rooms = res.rooms, plan = g.plan;
  maps[mapIndex]++; perMap[mapIndex] += plan.length; if (plan.length) withTrap++;
  if (plan.length > g.Traps.count(mapIndex)) bad.push('mais armadilhas que o limite');
  const seen = new Set();
  const roomOf = (x, y) => rooms.findIndex(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
  for (const t of plan) {
    total++; types.add(t.type);
    if (!['dart', 'guillotine', 'alarm'].includes(t.type)) bad.push('tipo ' + t.type);
    if (mapIndex === 1 && t.type === 'guillotine') bad.push('guilhotina no mapa 1');
    if (grid[t.y][t.x] !== g.TILE_FREE) bad.push('armadilha fora do chão');
    if (roomOf(t.x, t.y) >= 0) bad.push('armadilha dentro de sala');
    if (seen.has(t.x + ',' + t.y)) bad.push('duas na mesma casa'); seen.add(t.x + ',' + t.y);
    for (const [dx, dy] of [[0,-1],[1,0],[0,1],[-1,0]]) { const v = grid[t.y + dy][t.x + dx]; if (v !== g.TILE_FREE && v !== g.TILE_WALL) bad.push('colada em porta'); }
    for (const f of [g.start, g.goal, g.arrival]) if (Math.abs(f.x - t.x) + Math.abs(f.y - t.y) < g.Traps.MIN_FROM_FIXED) bad.push('perto da partida/saída/chegada');
    for (const o of [g.keys, g.coins, g.items, g.spawns]) if (o.some(k => k.x === t.x && k.y === t.y)) bad.push('em cima de item ou inimigo');
    // a runa: parede maciça, na linha da boca do corredor, com a casa da sala diante dela
    const r = t.rune;
    if (!r || grid[r.y][r.x] !== g.TILE_WALL) bad.push('runa fora de parede');
    else {
      const d = g.DIRECTIONS[r.face];
      const fx = r.x + d.dx, fy = r.y + d.dy;
      if (grid[fy][fx] !== g.TILE_FREE || roomOf(fx, fy) !== t.room) bad.push('runa sem casa de sala diante');
      // o corredor armado começa ao lado da runa
      const out = g.DIRECTIONS[(r.face + 2) % 4];
      let found = false;
      for (const s of [1, 3]) { const sd = g.DIRECTIONS[(t.dir + s) % 4]; if (r.x - sd.dx >= 0) { const mx = r.x - sd.dx, my = r.y - sd.dy; if (grid[my][mx] === g.TILE_FREE && Math.abs(t.x - mx) + Math.abs(t.y - my) <= 3 && (t.x === mx || t.y === my)) found = true; } }
      if (!found) bad.push('runa não fica ao lado do corredor da armadilha');
    }
    // sala com pelo menos 2 corredores: a armadilha nunca está em todos (ao menos uma boca sem armadilha na mesma sala)
    if (plan.filter(o => o.room === t.room).length > 1) bad.push('duas armadilhas na mesma sala');
  }
}
eq('nenhum problema no planejamento (600 mapas)', [...new Set(bad)], []);
check('há armadilhas em boa parte dos mapas', withTrap > 300, withTrap);
check('mapa 1 tem no máximo 1 e mapa 4 tem mais que o mapa 1 na média', perMap[1] / maps[1] <= 1 && perMap[4] / maps[4] > perMap[1] / maps[1], JSON.stringify(perMap));
check('os três tipos aparecem', types.size === 3, [...types].join());

// 2) comportamento com módulos reais (Skills, Poison, PartyState...) e DOM/jogo simulado
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/poison.js', 'dungeon/traps.js', 'party/skills.js'];
const source = `
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
const DIRECTIONS = [{dx:0,dy:-1},{dx:1,dy:0},{dx:0,dy:1},{dx:-1,dy:0}]; const TILE_WALL = 1, TILE_DOOR = 2, TILE_ENTRANCE_DOOR = 3, TILE_SPECIAL_DOOR = 4;
const player = { x: 5, y: 5, dir: 0, steps: 0 };
let doors = {}; function getDoor() {} function isAnyDoorCell() { return false; } function isSecretDoorCell() { return false; }
let currentVisibleSet = new Set(); let currentMapIndex = 2;
let battle = false; const Turns = { isActive: () => battle };
const chased = []; const Pursuit = { add: e => { chased.push(...e); return true; } };
const enemies = []; const Enemies = { all: () => enemies };
const sfx = []; const Sfx = { play: id => sfx.push(id) };
let updates = 0; function updateAll() { updates++; } function renderFirstPerson() {}
${files.map(read).join('\n')}
return { Skills, Traps, Poison, PartyState, I18n, toasts, player, chased, enemies, sfx, setVisible: s => { currentVisibleSet = s; }, setBattle: b => { battle = b; } };`;
const G = new Function(source)();
const { Skills, Traps, PartyState, toasts, player } = G;
const hpOf = i => PartyState.getMember(i).character.progress.hp;
const mk = (type, x, y, extra) => Object.assign({ id: 1, type, x, y, dir: 0, room: 0, rune: { x: x + 1, y: y, face: 3 }, state: 'armed', found: false }, extra || {});

(async () => {
  await PartyState.init();
  Skills.setRng(() => 0.99);
  const rng = () => 0.5;          // determinístico (resistência ao veneno: 1+10=11 < 14 → falha)

  // dardos
  PartyState.getMembers().forEach((m, i) => { m.character.progress.hp = m.derived.maxHp; });
  Traps.load([mk('dart', 5, 4)]);
  check('pisar numa casa sem armadilha não faz nada', Traps.onEnter(1, 1, { rng }) === null);
  const before = [0, 1, 2, 3].map(hpOf);
  const r1 = Traps.onEnter(5, 4, { rng });
  check('dardos: dispara e fere um personagem', r1 && r1.type === 'dart' && r1.hurt.length === 1 && hpOf(r1.victim) < before[r1.victim], JSON.stringify(r1));
  check('dardos: o ferido fica envenenado (rng fixo)', r1.poisoned === true && PartyState.getMember(r1.victim).character.progress.poison === true);
  check('depois de pisada, a armadilha fica inerte e não dispara de novo', Traps.at(5, 4).state === 'triggered' && Traps.onEnter(5, 4, { rng }) === null && hpOf(r1.victim) === hpOf(r1.victim));
  check('toca o som e avisa', G.sfx.includes('trap_dart') && G.toasts.some(t => /Dardos/.test(t.m)));

  // guilhotina: fere a frente (0 e 1), não a retaguarda; nunca abaixo de 1
  PartyState.getMembers().forEach(m => { m.character.progress.hp = m.derived.maxHp; m.character.progress.poison = false; });
  Traps.load([mk('guillotine', 5, 4)]);
  const b2 = [0, 1, 2, 3].map(hpOf);
  const r2 = Traps.onEnter(5, 4, { rng });
  eq('guilhotina: fere só a frente', r2.hurt, [0, 1]);
  check('guilhotina: a retaguarda não perde Vida', hpOf(2) === b2[2] && hpOf(3) === b2[3] && hpOf(0) < b2[0] && hpOf(1) < b2[1]);
  PartyState.getMember(0).character.progress.hp = 2; PartyState.getMember(1).character.progress.hp = 1;
  Traps.load([mk('guillotine', 5, 4)]); Traps.onEnter(5, 4, { rng });
  check('guilhotina nunca derruba (Vida mínima 1)', hpOf(0) >= 1 && hpOf(1) === 1);

  // alarme
  G.enemies.push({ hp: 5, x: 5, y: 12, awake: false, chasing: false }, { hp: 5, x: 5, y: 30, awake: false, chasing: false }, { hp: 0, x: 1, y: 1, awake: false });
  Traps.load([mk('alarm', 5, 4)]);
  const r3 = Traps.onEnter(5, 4, { rng });
  check('alarme: acorda todos os vivos e manda perseguir os que estão perto (os longe, não)', G.enemies[0].awake && G.enemies[1].awake && !G.enemies[2].awake && G.enemies[0].chasing && !G.enemies[1].chasing && r3.woke === 1 && G.chased.length === 1);
  check('alarme: sem espera extra (a demora é só o deslocamento)', !/setTimeout\(fn, ms\)|ALARM_DELAY/.test(read('dungeon/traps.js')));
  check('o alarme é só sonoro: sem efeito de tela', !/trap-alarm-flash/.test(read('dungeon/traps.js')) && !/trap-alarm-flash/.test(fs.readFileSync(path.join(__dirname, '..', 'css/style.css'), 'utf8')));

  // não dispara durante a batalha
  Traps.load([mk('dart', 5, 4)]); G.setBattle(true); check('em batalha não dispara', Traps.onEnter(5, 4, { rng }) === null); G.setBattle(false);

  // runa de aviso
  Traps.load([mk('dart', 5, 4, { rune: { x: 6, y: 3, face: 3 } })]);
  check('warningAt só na parede e face da runa', Traps.warningAt(6, 3, 3) && !Traps.warningAt(6, 3, 1) && !Traps.warningAt(7, 3, 3));

  eq('a runa é vermelha (danger) com a armadilha armada', Traps.warningVariant(6, 3, 3), 'danger');
  check('outras paredes não são de aviso', Traps.warningVariant(6, 3, 1) === null && Traps.warningVariant(7, 3, 3) === null);
  Traps.all()[0].state = 'disarmed'; eq('desarmada: a mesma parede vira a runa azul comum (rune)', Traps.warningVariant(6, 3, 3), 'rune');
  Traps.all()[0].state = 'triggered'; eq('disparada (não desarmada): continua vermelha', Traps.warningVariant(6, 3, 3), 'danger');

  // habilidades do ladino
  eq('o ladino tem 4 habilidades', Skills.forMember(PartyState.getMember(2)).map(s => s.id), ['search_secrets', 'pick_lock', 'search_traps', 'disarm_trap']);
  eq('os outros não têm', [0, 1, 3].map(i => Skills.forMember(PartyState.getMember(i)).length), [0, 0, 0]);
  for (const k of ['skill.search_traps', 'skill.search_traps.desc', 'skill.disarm_trap', 'skill.disarm_trap.desc', 'skill.traps.found', 'skill.traps.found.many', 'skill.traps.none', 'skill.disarm.none', 'skill.disarm.inert',
    'skill.disarm.dart', 'skill.disarm.guillotine', 'skill.disarm.alarm', 'trap.dart.hit', 'trap.guillotine.hit', 'trap.alarm.woke', 'trap.alarm.quiet']) check('texto ' + k, G.I18n.t(k, { name: 'X' }) !== k);

  player.x = 5; player.y = 6; player.dir = 0;
  Traps.load([mk('guillotine', 5, 4), mk('dart', 5, 5, { id: 2 })]);
  G.setVisible(new Set(['5,4', '5,5']));
  const s0 = Skills.use(2, 'search_traps');
  check('procurar: acha as armadilhas à vista, só até 5 casas', s0.ok && s0.found === 2 && Traps.at(5, 4).found && Traps.at(5, 5).found);
  check('procurar de novo: nada novo', Skills.use(2, 'search_traps').found === 0);
  Traps.load([mk('guillotine', 5, 1)]); G.setVisible(new Set(['5,1'])); player.y = 8;
  check('muito longe (7 casas): não acha', Skills.use(2, 'search_traps').found === 0 && !Traps.at(5, 1).found);
  Traps.load([mk('guillotine', 5, 9)]); G.setVisible(new Set());
  player.y = 8; check('fora da visão: não acha', Skills.use(2, 'search_traps').found === 0);

  Traps.load([mk('guillotine', 5, 7)]); player.y = 8; player.dir = 0;
  check('desarmar sem achar: recusa (e não revela)', Skills.use(2, 'disarm_trap').ok === false && Traps.at(5, 7).state === 'armed' && !Traps.at(5, 7).found);
  Traps.at(5, 7).found = true;
  const hpA = [0, 1, 2, 3].map(hpOf);
  check('desarmar a achada à frente: fica inerte', Skills.use(2, 'disarm_trap').ok === true && Traps.at(5, 7).state === 'disarmed');
  check('e pisar nela depois não dispara', Traps.onEnter(5, 7, { rng }) === null && [0, 1, 2, 3].every(i => hpOf(i) === hpA[i]));
  check('desarmar outra vez: já inerte', Skills.use(2, 'disarm_trap').reason === 'inert');
  // Testes de dado: achar e desarmar dependem do d20 + ficha do ladino
  {
    const dv = G.PartyState.getMember(2).derived, dice = d20 => () => (d20 - 1) / 20 + 0.001;
    Traps.load([mk('guillotine', 5, 4)]); G.setVisible(new Set(['5,4'])); player.x = 5; player.y = 6; player.dir = 0;
    let r = Skills.use(2, 'search_traps', { rng: dice(1) });
    check('dado 1: não acha a armadilha (e ela segue oculta)', r.found === 0 && !Traps.at(5, 4).found);
    r = Skills.use(2, 'search_traps', { rng: dice(20) });
    check('repetir do mesmo lugar: sem nova chance', r.tried === true && !Traps.at(5, 4).found);
    player.y = 7; r = Skills.use(2, 'search_traps', { rng: dice(20) });
    check('de outra casa, dado 20 acha', r.found === 1 && Traps.at(5, 4).found);
    // desarmar: CD da guilhotina e a ficha do ladino
    const dc = Skills.DC.disarm.guillotine, bonus = dv.tools.thieves_tools.bonus;
    Traps.load([mk('guillotine', 5, 7, { found: true })]); player.y = 8; player.dir = 0;
    const hp0 = [0, 1, 2, 3].map(hpOf);
    const smallMiss = dc - bonus - 1;               // erra por 1
    r = Skills.use(2, 'disarm_trap', { rng: dice(Math.max(2, smallMiss)) });
    check('errar por pouco: a armadilha segue armada, ninguém se fere, dá para tentar de novo', smallMiss < 2 || (r.reason === 'failed' && Traps.at(5, 7).state === 'armed' && [0, 1, 2, 3].every(i => hpOf(i) === hp0[i])), JSON.stringify([r.reason, Traps.at(5, 7).state]));
    r = Skills.use(2, 'disarm_trap', { rng: dice(1) });
    check('1 natural (ou errar por 5+): a armadilha dispara', r.reason === 'blunder' && Traps.at(5, 7).state === 'triggered', JSON.stringify([r.reason, Traps.at(5, 7).state]));
    Traps.load([mk('guillotine', 5, 7, { found: true })]);
    r = Skills.use(2, 'disarm_trap', { rng: dice(Math.min(20, Math.max(1, dc - bonus))) });
    check('dado exatamente na CD: desarma', r.ok === true && r.roll.total === dc && Traps.at(5, 7).state === 'disarmed', JSON.stringify(r.roll));
  }

  Traps.load([mk('alarm', 5, 4)]); Traps.at(5, 4).found = true; player.y = 8;
  check('armadilha não está logo à frente (2+ casas): recusa', Skills.use(2, 'disarm_trap').ok === false);
  Traps.load([mk('alarm', 5, 7, { found: true })]); G.setBattle(true);
  check('em batalha: não procura nem desarma', Skills.use(2, 'search_traps').ok === false && Skills.use(2, 'disarm_trap').ok === false); G.setBattle(false);
  PartyState.getMember(2).character.progress.hp = 0;
  check('ladino caído: não usa', Skills.use(2, 'disarm_trap').ok === false);
  PartyState.getMember(2).character.progress.hp = 10;

  // arquivos: textura, render, minimapa, movimento, índice, sons
  const base = path.join(__dirname, '..');
  for (const f of ['danger.png', 'danger_side_left.png', 'danger_side_right.png']) check('arte ' + f, fs.existsSync(path.join(base, 'assets/walls', f)));
  check('variants usa a variante do aviso (danger ou, desarmada, rune)', /Traps\.warningVariant/.test(read('dungeon/variants.js')));
  check('walls.js usa as texturas danger', /danger_side_left/.test(read('render/walls.js')) && /danger_side_left/.test(read('render/textures.js')));
  check('estrelinhas no chão (achada), nenhuma placa no chão da armadilha inerte, e minimapa', /addTrapAnchor/.test(read('render/first-person.js')) && !/drawTrapMarkIn3D/.test(read('render/first-person.js')) && !/function drawTrapMarkIn3D/.test(read('render/objects.js')) && /Traps\.all\(\)/.test(read('render/minimap.js')));
  check('movimento dispara a armadilha; game.js carrega', /Traps\.onEnter/.test(read('player/movement.js')) && /Traps\.load\(trapPlan\)/.test(read('game.js')));
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  check('index.html carrega traps.js antes do gerador', html.indexOf('dungeon/traps.js') > 0 && html.indexOf('dungeon/traps.js') < html.indexOf('dungeon/generator.js'));
  const cat = read('core/sfx-catalog.js');
  for (const id of ['trap_dart', 'trap_guillotine', 'trap_alarm', 'trap_disarm']) check('som ' + id, cat.includes(id + ':'));

  console.log(`  Testes das armadilhas aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
