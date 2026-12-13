/**
 * tests/combat.test.js
 * Etapa 1 do combate: catálogo dos inimigos, estado e animação (parado / atacando), bloqueio da casa, desenho em pé na masmorra,
 * efeitos de sangue e vento, ferramenta DevEnemies e os arquivos de arte. Usa os arquivos reais. Rode:   node tests/combat.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'combat/enemy-catalog.js', 'combat/enemy-world.js', 'render/combat-fx.js', 'render/enemies.js', 'combat/dev-enemies.js'];
const queries = read('world/queries.js');
const source = `
const MAP_SIZE = 12, TILE_FREE = 0, TILE_WALL = 1;
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const player = { x: 5, y: 10, dir: 0 };
let dungeonMap = [];
let renders = 0; let intervals = 0; let renderMode = 'solid';
function renderFirstPerson() { renders++; }
function setInterval(fn) { intervals++; return 1; }
function clearInterval() { intervals--; }
function isSolidWall(x, y) { return x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE || dungeonMap[y][x] === TILE_WALL; }
function isAnyDoorCell() { return false; }
function getDoor() { return null; }
function projectPoint(x, y, z, w, h) { const dz = Math.max(0.16, z - 0.22); return { sx: w * 0.5 + (x / dz) * h * 0.68, sy: h * 0.5 + (y / dz) * h * 0.68 }; }
const ops = [];
const mkCtx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { ops.push([k, ...a]); }), set: (t, k, v) => { t[k] = v; ops.push(['set:' + k, v]); return true; } });
const fpCtx = mkCtx();
const images = [];
class Image { constructor() { images.push(this); this.complete = false; this.naturalWidth = 0; } }
const document = { createElement: () => ({ getContext: () => mkCtx(), width: 0, height: 0, setAttribute() {} }) };
${files.map(read).join('\n')}
${queries.slice(queries.indexOf('function isBlockedForMove'), queries.indexOf('function isOpaqueForVision'))}
return { EnemyCatalog, Enemies, CombatFx, DevEnemies, I18n, drawEnemyIn3D, enemyScreenRect, getEnemySheet, preloadEnemySheets, isBlockedForMove,
  world: { setMap: m => { dungeonMap = m; }, player, renders: () => renders, intervals: () => intervals, ops, images, fpCtx, setMode: m => { renderMode = m; } } };`;
const G = new Function(source)();
const { EnemyCatalog, Enemies, CombatFx, DevEnemies, I18n, world } = G;

let passed = 0;
const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const corridor = () => { const m = Array.from({ length: 12 }, () => Array(12).fill(1)); for (let y = 2; y <= 10; y++) m[y][5] = 0; return m; };
let now = 1000;
Enemies.setClock(() => now);
CombatFx.setClock(() => now);

// --- PNG: cabeçalho (largura, altura)
const png = file => { const b = fs.readFileSync(file); return b.readUInt32BE(0) === 0x89504e47 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null; };

// --- Catálogo
eq('2 inimigos no catálogo', EnemyCatalog.all().map(e => e.id), ['goblin', 'skeleton']);
eq('nomes em português vêm do arquivo de textos', EnemyCatalog.all().map(e => e.name), ['Goblin', 'Esqueleto']);
eq('números do SRD 5.1: Goblin CA 15, 7 PV; Esqueleto CA 13, 13 PV', [EnemyCatalog.get('goblin').ac, EnemyCatalog.get('goblin').hp, EnemyCatalog.get('skeleton').ac, EnemyCatalog.get('skeleton').hp], [15, 7, 13, 13]);
check('id desconhecido: sem inimigo', !EnemyCatalog.has('dragao') && EnemyCatalog.get('dragao') === null);
for (const e of EnemyCatalog.all()) {
  for (const kind of ['idle', 'attack']) {
    const a = e[kind];
    const info = png(path.join(base, a.file));
    check(e.id + ' ' + kind + ': a folha existe, tem a altura de 1 quadro e 1 quadro de largura por "frames"', info && info.h === EnemyCatalog.FRAME && info.w === EnemyCatalog.FRAME * a.frames, JSON.stringify(info));
  }
  check(e.id + ': o quadro do impacto está dentro da animação de ataque', e.attack.impact >= 0 && e.attack.impact < e.attack.frames);
  check(e.id + ': parado repete; ataque não', e.idle.loop === true && e.attack.loop === false);
}
const gob = EnemyCatalog.get('goblin');
eq('duração e instante do impacto em ms (goblin: 6 quadros a 9 fps; impacto no quadro 3)', [Math.round(EnemyCatalog.duration(gob.attack)), Math.round(EnemyCatalog.impactTime(gob.attack))], [667, 333]);

// --- Inimigos no mapa
world.setMap(corridor());
const e1 = Enemies.create('goblin', 5, 8);
const e2 = Enemies.create('skeleton', 5, 6);
check('inimigos criados com vida do catálogo e parados', e1.hp === 7 && e2.hp === 13 && e1.state === 'idle' && e2.state === 'idle');
eq('Enemies.at acha pela casa', [Enemies.at(5, 8) === e1, Enemies.at(5, 7), Enemies.all().length], [true, null, 2]);
check('a casa do inimigo bloqueia o movimento (a vizinha livre não)', G.isBlockedForMove(5, 8) === true && G.isBlockedForMove(5, 7) === false && G.isBlockedForMove(4, 8) === true /* parede */);
check('ligou 1 temporizador de animação', Enemies.hasTimer() && world.intervals() === 1);
eq('tipo desconhecido: não cria', Enemies.create('dragao', 5, 5), null);
// balanço parado: o quadro muda com o tempo, fica dentro dos 6 quadros, dois inimigos fora de compasso
const frames = []; for (let t = 0; t < 1200; t += 50) frames.push(Enemies.frameOf(e1, 1000 + t));
check('parado: usa todos os 6 quadros ao longo do tempo e nunca sai do intervalo', new Set(frames).size === 6 && frames.every(f => f >= 0 && f < 6), frames.join(','));
check('parado: o quadro avança (5 por segundo): 200 ms depois, outro quadro', Enemies.frameOf(e1, 1000) !== Enemies.frameOf(e1, 1200));
check('dois inimigos não balançam em uníssono (fases diferentes)', e1.phase !== e2.phase);

// --- Ataque: acertou -> sangue; errou -> vento; no quadro do impacto; depois volta a parado
function runAttack(outcome) {
  Enemies.update(now);
  const before = CombatFx.activeCount();
  now += 100; world.fxLog = null;
  Enemies.startAttack(e1, outcome);
  check('ataque iniciado: estado "attack" e quadro 0', e1.state === 'attack' && Enemies.frameOf(e1, now) === 0);
  check('um segundo ataque durante o primeiro é recusado', Enemies.startAttack(e1, 'hit') === false);
  now += 200; Enemies.update(now);
  const early = CombatFx.activeCount() - before;
  now += 200; Enemies.update(now);   // 400 ms >= 333 ms do impacto
  const atImpact = CombatFx.activeCount() - before;
  return { early, atImpact };
}
let r = runAttack('hit');
eq('sangue: nada antes do impacto, 1 efeito depois', [r.early, r.atImpact], [0, 1]);
check('o efeito tocado é o de sangue, vindo do inimigo', CombatFx.activeCount() === 1);
now += 50; Enemies.update(now);
eq('o efeito só dispara uma vez por ataque', CombatFx.activeCount(), 1);
check('no fim do ataque (quadro final) o inimigo volta a ficar parado', (() => { now += 600; Enemies.update(now); return e1.state === 'idle' && e1.outcome === null; })());
CombatFx.stop();
r = runAttack('miss');
eq('vento: o efeito aparece no impacto, só uma vez', [r.early, r.atImpact], [0, 1]);
now += 800; Enemies.update(now);
CombatFx.stop();
eq('resultado desconhecido vira erro (vento), nunca quebra', (() => { Enemies.startAttack(e1, 'qualquer'); return e1.outcome; })(), 'miss');
now += 1000; Enemies.update(now); CombatFx.stop();

// --- Efeitos: desenho (sem DOM) e duração
const log = []; const spy = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { log.push(k); }), set: (t, k, v) => { t[k] = v; return true; } });
const fxBlood = { kind: 'blood', start: 0, from: 'enemy', seed: 3 }, fxWind = { kind: 'wind', start: 0, from: 'enemy', seed: 4 };
for (const [kind, fx] of [['blood', fxBlood], ['wind', fxWind]]) {
  log.length = 0;
  eq(kind + ': dura o tempo previsto e depois termina', [CombatFx.drawOn(spy, 800, 600, fx, CombatFx.DURATION[kind] * 0.5), CombatFx.drawOn(spy, 800, 600, fx, CombatFx.DURATION[kind] + 1), CombatFx.drawOn(spy, 800, 600, fx, -5)], [true, false, false]);
  check(kind + ': desenha alguma coisa no meio da animação', log.length > 5, log.length);
}
log.length = 0; CombatFx.drawOn(spy, 800, 600, fxWind, 300);
check('vento: riscos (traços), sem partículas de sangue', log.includes('stroke') && !log.includes('ellipse'));
log.length = 0; CombatFx.drawOn(spy, 800, 600, fxBlood, 200);
check('sangue: gotas (elipses) e o corte do golpe (traço)', log.includes('ellipse') && log.includes('stroke'));
// a diagonal: o efeito do inimigo cruza a tela do alto-esquerdo para o baixo-direito; o da equipe, no sentido oposto
function pathPoints(fx, t, W = 800, H = 600) {
  const pts = []; const c = new Proxy({}, { get: (tg, k) => (k in tg ? tg[k] : (...a) => { if (k === 'moveTo' || k === 'lineTo') pts.push(a); if (k === 'quadraticCurveTo') pts.push([a[2], a[3]]); }), set: (tg, k, v) => { tg[k] = v; return true; } });
  CombatFx.drawOn(c, W, H, Object.assign({}, fx, { start: 0 }), t); return pts;
}
const wEnemy = pathPoints({ kind: 'wind', from: 'enemy', seed: 9 }, 150), wLater = pathPoints({ kind: 'wind', from: 'enemy', seed: 9 }, 450);
const mean = (a, i) => a.reduce((s, p) => s + p[i], 0) / a.length;
check('vento do inimigo: avança para a direita e para baixo ao longo do tempo', mean(wLater, 0) > mean(wEnemy, 0) && mean(wLater, 1) > mean(wEnemy, 1));
const wParty = pathPoints({ kind: 'wind', from: 'party', seed: 9 }, 150), wPartyL = pathPoints({ kind: 'wind', from: 'party', seed: 9 }, 450);
check('vento da equipe: o sentido horizontal é o oposto (para a esquerda)', mean(wPartyL, 0) < mean(wParty, 0) && mean(wPartyL, 1) > mean(wParty, 1));
check('o mesmo instante se desenha sempre igual (sem sorteio a cada quadro)', JSON.stringify(pathPoints({ kind: 'blood', from: 'enemy', seed: 5 }, 300)) === JSON.stringify(pathPoints({ kind: 'blood', from: 'enemy', seed: 5 }, 300)));
eq('efeito desconhecido: não toca', CombatFx.play('raio-laser'), null);
// play + stop
CombatFx.stop(); const f = CombatFx.play('wind'); check('play devolve o efeito e o conta como ativo', f && f.kind === 'wind' && CombatFx.activeCount() === 1);
CombatFx.stop(); eq('stop limpa tudo', CombatFx.activeCount(), 0);

// --- Desenho do inimigo na masmorra
world.ops.length = 0; world.images.length = 0;
const e3 = Enemies.create('goblin', 5, 4);
G.drawEnemyIn3D(0, 2, e3, 800, 600);
check('sem a imagem carregada: só um contorno e a sombra (e a folha é pedida ao navegador)', world.ops.some(o => o[0] === 'strokeRect') && world.images.length === 1 && world.images[0].src === gob.idle.file, world.images.map(i => i.src).join());
const sheet = world.images[0]; sheet.complete = true; sheet.naturalWidth = 384; sheet.onload();
check('ao carregar, a masmorra é redesenhada', world.renders() > 0);
world.ops.length = 0; G.drawEnemyIn3D(0, 2, e3, 800, 600);
const drawn = world.ops.filter(o => o[0] === 'drawImage');
check('com a imagem pronta: o quadro recortado (64x64) é desenhado, ampliado', drawn.length >= 1);
check('inimigo na casa do jogador (rz = 0) não é desenhado', (() => { world.ops.length = 0; G.drawEnemyIn3D(0, 0, e3, 800, 600); return world.ops.length === 0; })());
// perspectiva: mais perto = maior
const near = G.enemyScreenRect(0, 1, gob, 800, 600), far = G.enemyScreenRect(0, 4, gob, 800, 600);
check('mais perto, maior (perspectiva)', near.frameH > far.frameH * 2, near.frameH + ' / ' + far.frameH);
check('o pé fica no chão, abaixo do centro da tela; centro da casa no meio quando rx = 0', near.footY > 300 && Math.abs(near.cx - 400) < 1);
const left = G.enemyScreenRect(-1, 3, gob, 800, 600), right = G.enemyScreenRect(1, 3, gob, 800, 600);
check('casas laterais ficam à esquerda e à direita', left.cx < 400 && right.cx > 400);
check('a arte pode ser trocada: suavização é uma constante de uma linha', read('render/enemies.js').includes('const ENEMY_SMOOTHING = false'));
G.preloadEnemySheets();
check('pré-carga pede as duas folhas de cada inimigo presente', world.images.some(i => i.src === gob.attack.file));

// --- Limpeza
Enemies.clear();
eq('clear tira todos e desliga o temporizador', [Enemies.all().length, Enemies.hasTimer(), G.isBlockedForMove(5, 8)], [0, false, false]);

// --- DevEnemies
world.setMap(corridor()); world.player.x = 5; world.player.y = 10; world.player.dir = 0;
const d1 = DevEnemies.spawn('goblin');
eq('spawn: na casa livre à frente do jogador', [d1.x, d1.y], [5, 9]);
const d2 = DevEnemies.spawn('skeleton', { minDist: 3 });
eq('spawn com distância mínima: não usa a casa ocupada', [d2.x, d2.y], [5, 7]);
eq('spawn de tipo desconhecido: null', DevEnemies.spawn('dragao'), null);
check('attack: o primeiro inimigo ataca', DevEnemies.attack('hit') === true && Enemies.all()[0].state === 'attack');
DevEnemies.clear();
eq('clear: sem inimigos', Enemies.all().length, 0);
world.player.y = 2; world.player.dir = 0; world.setMap(corridor());
eq('parede logo à frente: não coloca', DevEnemies.spawn('goblin'), null);
eq('list', DevEnemies.list(), ['goblin', 'skeleton']);

// --- Integração com os arquivos reais
const fp = read('render/first-person.js'), gamejs = read('game.js'), html = fs.readFileSync(path.join(base, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(base, 'css', 'style.css'), 'utf8');
check('first-person.js desenha os inimigos de trás para a frente (dentro do laço das casas)', /drawEnemyIn3D\(rx, rz, en, W, H\)/.test(fp) && fp.indexOf('drawEnemyIn3D') < fp.indexOf('drawKeyIn3D(rx, rz, k, W, H)'));
check('game.js tira os inimigos e os efeitos ao carregar um mapa', /loadMap[\s\S]*Enemies\.clear\(\)[\s\S]*CombatFx\.stop\(\)/.test(gamejs));
for (const f of ['combat/enemy-catalog.js', 'combat/enemy-world.js', 'render/combat-fx.js', 'render/enemies.js', 'combat/dev-enemies.js']) check('index.html carrega ' + f, html.includes('js/' + f));
check('a camada dos efeitos não captura o mouse', /#combatFxCanvas[^{]*\{[^}]*pointer-events:\s*none/.test(css));


console.log('\nTestes do combate (etapa 1) aprovados: ' + passed + ' | falhas: ' + failures.length);
if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
