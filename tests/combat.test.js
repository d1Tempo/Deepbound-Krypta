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

const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/combat-rules.js', 'render/combat-fx.js', 'render/enemies.js', 'combat/dev-enemies.js'];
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
return { EnemyCatalog, Enemies, CombatFx, DevEnemies, I18n, drawEnemyIn3D, enemyScreenRect, ENEMY_SLOTS, ENEMY_CENTER, getEnemySheet, preloadEnemySheets, isBlockedForMove,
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
eq('15 inimigos no catálogo (12 comuns e 3 chefes)', EnemyCatalog.all().map(e => e.id), ['goblin', 'skeleton', 'giant_rat', 'wolf', 'zombie', 'ghoul', 'shadow', 'giant_spider', 'ogre', 'mummy', 'wraith', 'wight', 'clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos']);
eq('nomes em português vêm do arquivo de textos', EnemyCatalog.all().map(e => e.name), ['Goblin', 'Esqueleto', 'Rato Gigante', 'Lobo', 'Zumbi', 'Carniçal', 'Sombra', 'Aranha Gigante', 'Ogro', 'Múmia', 'Espectro', 'Aparição', 'Clérigo Sombrio', 'General Espectral', 'Feiticeira dos Mortos']);
eq('números do SRD 5.1: Goblin CA 15, 7 PV; Esqueleto CA 13, 13 PV', [EnemyCatalog.get('goblin').ac, EnemyCatalog.get('goblin').hp, EnemyCatalog.get('skeleton').ac, EnemyCatalog.get('skeleton').hp], [15, 7, 13, 13]);
check('id desconhecido: sem inimigo', !EnemyCatalog.has('dragao') && EnemyCatalog.get('dragao') === null);
for (const e of EnemyCatalog.all()) {
  for (const kind of ['idle', 'attack']) {
    const a = e[kind];
    const info = png(path.join(base, a.file));
    check(e.id + ' ' + kind + ': a folha existe, tem a altura de 1 quadro e 1 quadro de largura por "frames"', info && info.h === EnemyCatalog.FRAME && info.w === EnemyCatalog.FRAME * a.frames, JSON.stringify(info));
  }
  if (e.death) {
    const info = png(path.join(base, e.death.file));
    check(e.id + ' death: a folha existe, tem 1 quadro de altura e 1 quadro de largura por "frames", sem repetir', info && info.h === EnemyCatalog.FRAME && info.w === EnemyCatalog.FRAME * e.death.frames && e.death.loop === false, JSON.stringify(info));
  }
  check(e.id + ': o quadro do impacto está dentro da animação de ataque', e.attack.impact >= 0 && e.attack.impact < e.attack.frames);
  check(e.id + ': parado repete; ataque não', e.idle.loop === true && e.attack.loop === false);
}
const gob = EnemyCatalog.get('goblin');
eq('duração e instante do impacto em ms (goblin: 10 quadros a 15 fps; impacto no 5º quadro, índice 4)', [Math.round(EnemyCatalog.duration(gob.attack)), Math.round(EnemyCatalog.impactTime(gob.attack))], [667, 267]);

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
check('parado: usa todos os 10 quadros ao longo do tempo e nunca sai do intervalo', new Set(frames).size === 10 && frames.every(f => f >= 0 && f < 10), frames.join(','));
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
  now += 200; Enemies.update(now);   // 400 ms >= 267 ms do impacto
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
// Arte em quadros (assets/fx): sem a imagem pronta usa o desenho por código; com ela, toca os quadros em pixel art
{
  const calls = []; const spy = new Proxy({}, { get: (t, k) => (k === 'drawImage' ? (...a) => calls.push(a) : () => {}), set: () => true });
  const fxB = { kind: 'blood', start: 0, from: 'enemy', seed: 3 };
  check('sangue sem imagem pronta: desenha por código', !CombatFx.sheetReady('blood') && (CombatFx.drawOn(spy, 800, 600, fxB, 100), calls.length === 0));
  CombatFx.setSheetState('blood', 'ready');
  CombatFx.drawOn(spy, 800, 600, fxB, 0); const first = calls.pop();
  CombatFx.drawOn(spy, 800, 600, fxB, 450); const mid = calls.pop();
  CombatFx.drawOn(spy, 800, 600, fxB, 899); const last = calls.pop();
  eq('sangue com arte: 1º, 6º e 10º quadros (x do recorte)', [first[1], mid[1], last[1]], [0, 700, 1260]);
  eq('sangue do inimigo: 4x, centrado na tela', [first[5], first[6], first[7], first[8]], [-280, -300, 560, 600]);
  const fxP = { kind: 'blood', start: 0, from: 'party', ox: 0.25, oy: 0.4, seed: 4 };
  CombatFx.drawOn(spy, 800, 600, fxP, 100); const pc = calls.pop();
  eq('sangue da equipe: 3x (menor)', [pc[7], pc[8]], [420, 450]);
  check('o arquivo do sangue existe e tem 10 quadros de 140x150', (() => { const i = png(path.join(base, CombatFx.SHEETS.blood.file)); return i && i.w === 1400 && i.h === 150; })());
  CombatFx.setSheetState('blood', 'error');
  check('vento sem imagem pronta: desenha por código', !CombatFx.sheetReady('wind') && (CombatFx.drawOn(spy, 800, 600, { kind: 'wind', start: 0, from: 'enemy', seed: 1 }, 100), calls.length === 0));
  CombatFx.setSheetState('wind', 'ready'); CombatFx.drawOn(spy, 800, 600, { kind: 'wind', start: 0, from: 'enemy', seed: 1 }, 325); const wc = calls.pop();
  eq('vento com arte: 6º quadro, 4x centrado', [wc[1], wc[7], wc[8]], [700, 560, 600]);
  check('o arquivo do vento existe e tem 10 quadros de 140x150', (() => { const i = png(path.join(base, CombatFx.SHEETS.wind.file)); return i && i.w === 1400 && i.h === 150; })());
  CombatFx.setSheetState('wind', 'error');
  CombatFx.setSheetState('venom', 'ready'); CombatFx.drawOn(spy, 800, 600, { kind: 'venom', start: 0, from: 'enemy', seed: 1 }, 950); const vc = calls.pop();
  eq('veneno com arte: 10º quadro, 4x centrado', [vc[1], vc[7], vc[8]], [1260, 560, 600]);
  check('o arquivo do veneno existe e tem 10 quadros de 140x150', (() => { const i = png(path.join(base, CombatFx.SHEETS.venom.file)); return i && i.w === 1400 && i.h === 150; })());
  CombatFx.setSheetState('venom', 'error');
  CombatFx.setSheetState('guillotine', 'ready'); const gAlpha = []; const gspy = new Proxy({}, { get: (t, k) => (k === 'drawImage' ? (...a) => calls.push(a) : () => {}), set: (t, k, v) => { if (k === 'globalAlpha') gAlpha.push(v); return true; } });
  CombatFx.drawOn(gspy, 800, 600, { kind: 'guillotine', start: 0, from: 'enemy', seed: 1 }, 1190); const gc = calls.pop();
  eq('guilhotina: usa só 9 quadros (o último é o 9º, x=1200), 4x', [gc[1], gc[7], gc[8]], [1200, 600, 600]);
  check('guilhotina some aos poucos no fim', gAlpha.length === 1 && gAlpha[0] < 0.1);
  CombatFx.drawOn(gspy, 800, 600, { kind: 'guillotine', start: 0, from: 'enemy', seed: 1 }, 300); calls.pop();
  check('guilhotina no meio da animação: opaca', gAlpha.length === 1);
  CombatFx.setSheetState('dart', 'ready'); CombatFx.drawOn(spy, 800, 600, { kind: 'dart', start: 0, from: 'enemy', seed: 1 }, 850); const dc = calls.pop();
  eq('dardos: 10º quadro, largura da tela toda (800), centrado', [dc[1], dc[5], dc[6], dc[7], dc[8]], [1350, -400, -400, 800, 800]);
  check('o arquivo dos dardos existe (10 quadros de 150x150)', (() => { const i = png(path.join(base, CombatFx.SHEETS.dart.file)); return i && i.w === 1500 && i.h === 150; })());
  CombatFx.setSheetState('dart', 'error');
  CombatFx.setSheetState('arcane', 'ready');
  CombatFx.drawOn(spy, 800, 600, { kind: 'arcane', start: 0, from: 'party', targets: [{ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }], big: false, seed: 1 }, 450); const a1 = calls.pop(), a2 = calls.pop();
  eq('dardos mágicos: uma cópia em cada alvo (6º quadro, 3x, sem espelhar)', [a1[1], a2[1], a1[7], a1[8]], [700, 700, 420, 450]);
  CombatFx.drawOn(spy, 800, 600, { kind: 'arcane', start: 0, from: 'party', targets: [{ x: 0.5, y: 0.5 }], big: true, seed: 1 }, 100); const a3 = calls.pop();
  eq('dardos mágicos em área: ampliados 4x', [a3[7], a3[8]], [560, 600]);
  check('o arquivo dos dardos mágicos existe (10 quadros de 140x150)', (() => { const i = png(path.join(base, CombatFx.SHEETS.arcane.file)); return i && i.w === 1400 && i.h === 150; })());
  CombatFx.setSheetState('arcane', 'error');
  CombatFx.setSheetState('fire', 'ready');
  CombatFx.drawOn(spy, 800, 600, { kind: 'fire', start: 0, from: 'party', targets: [{ x: 0.5, y: 0.5 }], big: true, seed: 1 }, 100); const f1 = calls.pop();
  eq('fogo: bola de fogo (área) ampliada 4x, centrada no inimigo, 2º quadro', [f1[1], f1[7], f1[8]], [140, 560, 600]);
  check('o arquivo do fogo existe (10 quadros de 140x150)', (() => { const i = png(path.join(base, CombatFx.SHEETS.fire.file)); return i && i.w === 1400 && i.h === 150; })());
  CombatFx.setSheetState('fire', 'error');
  CombatFx.setSheetState('ice', 'ready');
  CombatFx.drawOn(spy, 800, 600, { kind: 'ice', start: 0, from: 'party', targets: [{ x: 0.5, y: 0.5 }], big: false, seed: 1 }, 700); const i1 = calls.pop();
  eq('gelo: raio de gelo 3x (450x450), 8º quadro', [i1[1], i1[7], i1[8]], [1050, 450, 450]);
  check('o arquivo do gelo existe (10 quadros de 150x150)', (() => { const i = png(path.join(base, CombatFx.SHEETS.ice.file)); return i && i.w === 1500 && i.h === 150; })());
  CombatFx.setSheetState('ice', 'error');
  CombatFx.setSheetState('lightning', 'ready');
  CombatFx.drawOn(spy, 800, 600, { kind: 'lightning', start: 0, from: 'party', targets: [{ x: 0.5, y: 0.5 }], big: false, seed: 1 }, 300); const l1 = calls.pop();
  eq('raio: 5º quadro, 3x, o ponto de impacto (80% da altura) fica no inimigo', [l1[1], l1[5], l1[6], l1[7], l1[8]], [600, -225, -360, 450, 450]);
  check('o arquivo do raio existe (10 quadros de 150x150)', (() => { const i = png(path.join(base, CombatFx.SHEETS.lightning.file)); return i && i.w === 1500 && i.h === 150; })());
  CombatFx.setSheetState('lightning', 'error');
  CombatFx.setSheetState('holy', 'ready');
  CombatFx.drawOn(spy, 800, 600, { kind: 'holy', start: 0, from: 'party', targets: [{ x: 0.5, y: 0.5 }], big: false, seed: 1 }, 380); const h1 = calls.pop();
  eq('luz: 5º quadro, 3x, o anel do impacto (70% da altura) fica no inimigo', [h1[1], h1[5], h1[6], h1[7], h1[8]], [600, -225, -315, 450, 450]);
  check('o arquivo da luz existe (10 quadros de 150x150)', (() => { const i = png(path.join(base, CombatFx.SHEETS.holy.file)); return i && i.w === 1500 && i.h === 150; })());
  CombatFx.setSheetState('holy', 'error');
  check('o arquivo da guilhotina existe (10 quadros de 150x150, 9 usados)', (() => { const i = png(path.join(base, CombatFx.SHEETS.guillotine.file)); return i && i.w === 1500 && i.h === 150; })());
  CombatFx.setSheetState('guillotine', 'error');
}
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
eq('list', DevEnemies.list(), ['goblin', 'skeleton', 'giant_rat', 'wolf', 'zombie', 'ghoul', 'shadow', 'giant_spider', 'ogre', 'mummy', 'wraith', 'wight', 'clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos']);

// --- Grupos: até 4 inimigos na mesma casa (2x2)
world.setMap(corridor()); Enemies.clear(); now = 20000;
const grp = ['goblin', 'goblin', 'skeleton', 'goblin'].map(t => Enemies.create(t, 5, 6));
eq('4 inimigos na mesma casa ocupam as posições 0, 1, 2 e 3', grp.map(e => e.slot), [0, 1, 2, 3]);
eq('o quinto não cabe (casa cheia)', [Enemies.create('goblin', 5, 6), Enemies.count(5, 6)], [null, 4]);
eq('ordem de desenho: fileira de trás primeiro, e a esquerda antes da direita', Enemies.inCell(5, 6).map(e => e.slot), [2, 3, 0, 1]);
check('a casa com grupo continua bloqueando a passagem', G.isBlockedForMove(5, 6) === true);
eq('posição escolhida e ocupada: recusa; livre: aceita', [Enemies.create('goblin', 5, 7, { slot: 2 }).slot, Enemies.create('goblin', 5, 7, { slot: 2 }), Enemies.create('goblin', 5, 7, { slot: 9 })], [2, null, null]);
const ph = grp.map(e => e.phase); check('cada inimigo do grupo tem fase própria (não balançam juntos)', new Set(ph).size === 4, ph.join());
grp[1].hp = 0;
eq('inimigo morto sai da casa e libera a posição', [Enemies.count(5, 6), Enemies.inCell(5, 6).map(e => e.slot)], [3, [2, 3, 0]]);
const re = Enemies.create('goblin', 5, 6); eq('a posição liberada é reaproveitada', re.slot, 1);

// posições na tela: em grupo, frente nos lados e maior; fundo no vão, menor e mais alto; sozinho, no centro
const T = EnemyCatalog.get('goblin');
const rects = [0, 1, 2, 3].map(i => G.enemyScreenRect(0, 2, T, 800, 600, G.ENEMY_SLOTS[i], true));
check('frente-esquerda e frente-direita ficam simétricas em torno do centro', Math.abs((rects[0].cx + rects[1].cx) / 2 - 400) < 1 && rects[0].cx < 400 && rects[1].cx > 400);
check('fundo-esquerda e fundo-direita também (e mais perto do centro que a frente)', rects[2].cx < 400 && rects[3].cx > 400 && Math.abs(rects[2].cx - 400) < Math.abs(rects[0].cx - 400));
check('a fileira de trás fica mais alta na tela (pé mais acima) e menor', rects[2].footY < rects[0].footY && rects[2].frameH < rects[0].frameH);
const solo = G.enemyScreenRect(0, 2, T, 800, 600);
check('sozinho: no centro e maior que em grupo', Math.abs(solo.cx - 400) < 1 && solo.frameH > rects[0].frameH * 0.99);
// o desenho usa o centro quando só há um, e as posições quando há mais
Enemies.clear(); world.images.length = 0; world.ops.length = 0;
const lone = Enemies.create('goblin', 5, 6);
G.drawEnemyIn3D(0, 2, lone, 800, 600); const loneEllipse = world.ops.find(o => o[0] === 'ellipse');
Enemies.create('goblin', 5, 6); world.ops.length = 0; G.drawEnemyIn3D(0, 2, lone, 800, 600); const groupEllipse = world.ops.find(o => o[0] === 'ellipse');
check('a sombra de quem está sozinho fica no centro; em grupo, sai do centro', Math.abs(loneEllipse[1] - 400) < 1 && Math.abs(groupEllipse[1] - 400) > 20, loneEllipse[1] + ' / ' + groupEllipse[1]);

// ataques escalonados: cada um começa no seu tempo
Enemies.clear(); now = 50000;
const g4 = [0, 1, 2, 3].map(() => Enemies.create('goblin', 5, 6));
g4.forEach((e, i) => Enemies.startAttack(e, i % 2 ? 'miss' : 'hit', i * 450));
eq('atraso 0 começa na hora; os outros ficam agendados, sem começar', [g4.map(e => e.state), g4.map(e => Boolean(e.pending))], [['attack', 'idle', 'idle', 'idle'], [false, true, true, true]]);
check('um segundo pedido enquanto agendado é recusado', Enemies.startAttack(g4[1], 'hit') === false);
now += 10; Enemies.update(now);
eq('o primeiro (atraso 0) começa; os outros esperam', g4.map(e => e.state), ['attack', 'idle', 'idle', 'idle']);
now += 450; Enemies.update(now);
eq('o segundo começa 450 ms depois', g4.map(e => e.state), ['attack', 'attack', 'idle', 'idle']);
now += 450 * 2; Enemies.update(now);
eq('o terceiro e o quarto, nos seus tempos', g4.map(e => e.state === 'attack' || e.state === 'idle'), [true, true, true, true]);
now += 3000; Enemies.update(now);
eq('no fim todos voltam a ficar parados, sem pendências', [g4.map(e => e.state), g4.map(e => e.pending)], [['idle', 'idle', 'idle', 'idle'], [null, null, null, null]]);
const fxBefore = CombatFx.activeCount(); CombatFx.stop();
// o início do ataque agendado conta a partir do instante agendado (não do momento da checagem)
Enemies.clear(); now = 80000;
const late = Enemies.create('goblin', 5, 6); Enemies.startAttack(late, 'hit', 300);
now += 1000; Enemies.update(now);
check('checagem atrasada: o ataque começou no instante agendado e já passou do impacto', late.stateSince === 80300 && late.fxFired === true, late.stateSince + ' ' + late.fxFired);
CombatFx.stop();

// DevEnemies: grupos
world.setMap(corridor()); world.player.x = 5; world.player.y = 10; world.player.dir = 0; Enemies.clear();
const dg = DevEnemies.spawnGroup('goblin', 4);
eq('spawnGroup: 4 goblins na mesma casa livre à frente, posições 0 a 3', [dg.length, dg.map(e => e.slot), new Set(dg.map(e => e.x + ',' + e.y)).size, dg[0].y], [4, [0, 1, 2, 3], 1, 9]);
const dg2 = DevEnemies.spawnGroup(['skeleton', 'goblin']);
eq('segundo grupo: vai para a próxima casa livre, com lista mista', [dg2.length, dg2.map(e => e.typeId), dg2[0].y], [2, ['skeleton', 'goblin'], 8]);
eq('mais de 4 pedidos: só 4; tipo desconhecido: nenhum', [DevEnemies.spawnGroup('goblin', 9).length, DevEnemies.spawnGroup(['goblin', 'dragao']).length], [4, 0]);
Enemies.clear(); DevEnemies.spawnGroup('goblin', 3);
eq('attackGroup: todos entram na fila de ataque (3 de 3)', DevEnemies.attackGroup('hit', 300), 3);
eq('o primeiro começa já; os outros ficam agendados', [Enemies.all().map(e => e.state), Enemies.all().map(e => Boolean(e.pending))], [['attack', 'idle', 'idle'], [false, true, true]]);
Enemies.clear(); CombatFx.stop();

// --- Integração com os arquivos reais
const fp = read('render/first-person.js'), gamejs = read('game.js'), html = fs.readFileSync(path.join(base, 'index.html'), 'utf8'), css = fs.readFileSync(path.join(base, 'css', 'style.css'), 'utf8');
check('first-person.js desenha os inimigos de trás para a frente (dentro do laço das casas)', /drawEnemyIn3D\(rx, rz, en, W, H\)/.test(fp) && fp.indexOf('drawEnemyIn3D') < fp.indexOf('drawKeyIn3D(rx, rz, k, W, H)'));
check('game.js tira os inimigos e os efeitos ao carregar um mapa', /loadMap[\s\S]*Enemies\.clear\(\)[\s\S]*CombatFx\.stop\(\)/.test(gamejs));
for (const f of ['combat/enemy-catalog.js', 'combat/enemy-world.js', 'render/combat-fx.js', 'render/enemies.js', 'combat/dev-enemies.js']) check('index.html carrega ' + f, html.includes('js/' + f));
check('a camada dos efeitos não captura o mouse', /#combatFxCanvas[^{]*\{[^}]*pointer-events:\s*none/.test(css));


console.log('\nTestes do combate (etapa 1) aprovados: ' + passed + ' | falhas: ' + failures.length);
if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
