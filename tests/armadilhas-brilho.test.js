/**
 * tests/armadilhas-brilho.test.js
 * As estrelinhas vermelhas que sobem do chão da armadilha achada (MagicSight.drawTraps): sobem, somem (fade out), só existem para
 * armadilhas achadas e armadas, e o cintilar liga/desliga com elas. Rode:   node tests/armadilhas-brilho.test.js
 */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const src = `
let traps = []; const Traps = { all: () => traps, armedAt: (x, y) => traps.find(t => t.x === x && t.y === y && t.state === 'armed') || null };
let nowMs = 0; const Date = { now: () => nowMs };
function isSecretDoorCell() { return false; } function getDoor() {} let doors = {}; const player = { steps: 0 };
const document = undefined;
${read('render/magic-sight.js')}
return { MagicSight, setTraps: t => { traps = t; }, setNow: v => { nowMs = v; } };`;
const G = new Function(src)();
const { MagicSight } = G;
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

check('sem armadilha achada: nada a cintilar', !MagicSight.hasTrapSparkles() && !MagicSight.hasFound());
G.setTraps([{ found: false, state: 'armed' }, { found: true, state: 'disarmed' }]);
check('não achada, ou já inerte: nada a cintilar', !MagicSight.hasTrapSparkles());
G.setTraps([{ found: true, state: 'armed', x: 5, y: 7 }]);
check('achada e armada: cintila (e liga o relógio)', MagicSight.hasTrapSparkles() && MagicSight.hasFound());

MagicSight.beginFrame(); MagicSight.addTrapAnchor(400, 300, 1, 5, 7);
const a = { cx: 400, cy: 300, scale: 1, mx: 5, my: 7 };
let anyUp = false, faded = true, inside = true;
for (let now = 0; now < 6000; now += 137) {
  for (const s of MagicSight.trapSparklesOf(a, now)) {
    if (s.y < a.cy - 4) anyUp = true;
    if (s.y > a.cy + 18 || s.alpha < 0 || s.alpha > 1) inside = false;
    if (s.t > 0.9 && s.alpha > 0.25) faded = false;           // perto do topo da subida, quase apagada
  }
}
check('as estrelinhas sobem do chão', anyUp);
check('são muitas e espalhadas', MagicSight.trapSparklesOf(a, 500).length >= 14 && (() => { const xs = MagicSight.trapSparklesOf(a, 500).map(s => s.x); return Math.max(...xs) - Math.min(...xs) > 100; })());
check('nunca muito abaixo do chão, brilho entre 0 e 1', inside);
check('somem no ar (fade out) no fim da subida', faded);
const pos = now => MagicSight.trapSparklesOf(a, now)[0];
check('a mesma estrelinha sobe ao longo do ciclo', pos(300).y > pos(1000).y || pos(1000).y > pos(1700).y);
check('longe, o efeito é menor', MagicSight.trapSparklesOf({ cx: 400, cy: 300, scale: 0.4, mx: 5, my: 7 }, 900).every(s => 300 - s.y <= (150 + 17) * 0.4 + 1));

// desenho: usa o contexto e conta estrelas
let calls = 0; const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => { if (k === 'fill') calls++; }), set: () => true });
const n = MagicSight.drawTraps(ctx, 1234);
check('desenha as estrelinhas da âncora', n > 0 && calls >= n, n + '/' + calls);
MagicSight.beginFrame();
check('sem âncora (a armadilha saiu da vista): nada desenhado', MagicSight.drawTraps(ctx, 1234) === 0);
// desarmada: estrelinhas BRANCAS por um instante, e depois nada (nem estrelinhas paradas na tela)
G.setTraps([{ found: true, state: 'disarmed', x: 5, y: 7 }]);
MagicSight.beginFrame(); MagicSight.addTrapAnchor(400, 300, 1, 5, 7);
check('desarmada e sem explosão: nada é desenhado (as vermelhas sumiram na hora)', MagicSight.drawTraps(ctx, 1234) === 0);
G.setNow(10000); MagicSight.burst(5, 7);
check('depois do desarme: a explosão está ativa e liga o relógio', MagicSight.burstAge(5, 7) === 0 && MagicSight.hasFound());
MagicSight.beginFrame(); MagicSight.addTrapAnchor(400, 300, 1, 5, 7);
G.setNow(10300);
check('as estrelinhas brancas aparecem logo depois', MagicSight.burstSparklesOf(a, 300).length >= 14 && MagicSight.drawTraps(ctx, 1) > 0);
const early = MagicSight.burstSparklesOf(a, 100), late = MagicSight.burstSparklesOf(a, MagicSight.BURST_MS - 50);
check('sobem e somem no fim', Math.min(...late.map(s => s.y)) < Math.min(...early.map(s => s.y)) + 1 && late.every(s => s.alpha < 0.15));
G.setNow(10000 + MagicSight.BURST_MS + 10);
check('passado o tempo, tudo some: sem explosão, sem relógio e nada desenhado', MagicSight.burstAge(5, 7) === null && !MagicSight.hasFound() && MagicSight.drawTraps(ctx, 1) === 0);
MagicSight.stop();
console.log(`  Testes do brilho das armadilhas aprovados: ${passed} | falhas: ${failures.length}`);
if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
process.exit(0);
