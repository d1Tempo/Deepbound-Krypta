/**
 * tests/audio.test.js
 * Sistema de som: catálogo, Web Audio simulado (variação sem repetir, recarga, mudo, volume, arquivos que faltam), manifesto e a ligação
 * dos eventos do jogo (todo som chamado no código existe no catálogo; todo inimigo e magia tem o seu). Rode:   node tests/audio.test.js
 */
const fs = require('fs');
const path = require('path');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(base, f), 'utf8');

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));

// --- Ambiente simulado -------------------------------------------------------------------------------------------------------
const existing = new Set(['passo_1.mp3', 'passo_2.mp3', 'passo_3.mp3', 'combat/swing_melee_1.mp3', 'combat/swing_melee_2.mp3', 'item/coin_1.mp3']);
const fetched = [];
const store = {};
const src = `
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
const localStorage = { getItem: k => (k in __store ? __store[k] : null), setItem: (k, v) => { __store[k] = v; } };
const fetched = __fetched;
async function fetch(url) {
  fetched.push(url);
  if (url.endsWith('manifest.json')) return __manifestOk ? { ok: true, json: async () => ({ files: Array.from(__existing) }) } : { ok: false };
  const rel = url.replace('assets/audio/sfx/', '');
  if (__existing.has(rel) || rel === 'vento_1.ogg') return { ok: true, arrayBuffer: async () => rel };
  return { ok: false };
}
${read('js/i18n/i18n.js')}
${read('js/i18n/pt-BR.js')}
${read('js/core/sfx-catalog.js')}
${read('js/core/audio.js')}
return { Sfx, SFX_CATALOG, toasts };`;
let manifestOk = true;
const make = (ok) => { manifestOk = ok; fetched.length = 0; for (const k of Object.keys(store)) delete store[k]; return new Function('__store', '__fetched', '__existing', '__manifestOk', src)(store, fetched, existing, ok); };

// contexto de áudio falso
function fakeContext() {
  const starts = []; const gains = [];
  const ctx = {
    state: 'running', destination: {},
    createGain() { const g = { gain: { value: 1 }, connect() {} }; gains.push(g); return g; },
    createBufferSource() { const s = { buffer: null, loop: false, playbackRate: { value: 1 }, connect() {}, start() { starts.push(s); } }; return s; },
    decodeAudioData: async b => ({ name: b }),
    resume() {}
  };
  return { ctx, starts, gains };
}

(async function () {
  let G = make(true);
  const { SFX_CATALOG } = G;
  // ---------- Catálogo
  const ids = Object.keys(SFX_CATALOG);
  check('catálogo: ' + ids.length + ' sons, todos com stem, variações, volume até 1 e descrição', ids.length >= 39 && ids.every(id => { const e = SFX_CATALOG[id]; return e.stem && e.variants >= 1 && e.volume > 0 && e.volume <= 1 && e.desc && e.prompt; }));
  check('stems sem repetição', new Set(ids.map(id => SFX_CATALOG[id].stem)).size === ids.length);
  eq('os sons que já existiam continuam com os mesmos arquivos', ['footstep', 'lever', 'door_iron', 'door_wood'].map(id => [SFX_CATALOG[id].stem, SFX_CATALOG[id].variants]), [['passo', 4], ['mecha', 4], ['iron_door', 3], ['wooden_door', 4]]);
  const realFiles = fs.readdirSync(path.join(base, 'assets/audio/sfx'));
  check('os 4 sons antigos têm arquivos na pasta', ['passo_1.mp3', 'mecha_1.mp3', 'iron_door_1.mp3', 'wooden_door_1.mp3', 'vento_1.ogg', 'manifest.json'].every(f => realFiles.includes(f)));

  // ---------- Sem áudio liberado: nada acontece e nada quebra
  check('antes de liberar o áudio: play devolve falso e não quebra', G.Sfx.play('footstep') === false && !G.Sfx.isStarted());

  // ---------- Com manifesto
  G = make(true);
  const fc = fakeContext();
  G.Sfx.setFactory(() => fc.ctx);
  G.Sfx.init();
  await G.Sfx.preload();
  check('áudio liberado', G.Sfx.isStarted());
  check('lê o manifesto e só pede os arquivos que existem (nada de 404)', fetched.some(u => u.endsWith('manifest.json')) && !fetched.some(u => u.includes('swing_melee_3')) && fetched.some(u => u.includes('swing_melee_2')));
  eq('passos: 3 variações carregadas; golpe: 2; moeda: 1; sem arquivo: 0', [G.Sfx.loaded('footstep'), G.Sfx.loaded('swing_melee'), G.Sfx.loaded('coin'), G.Sfx.loaded('spell_fire')], [3, 2, 1, 0]);
  check('som sem arquivo: silêncio, sem erro', G.Sfx.play('spell_fire') === false && G.Sfx.play('nao_existe') === false);
  fc.starts.length = 0;
  const seq = [];
  for (let i = 0; i < 30; i++) { G.Sfx.play('footstep'); seq.push(fc.starts[fc.starts.length - 1].buffer.name); }
  check('30 passos: nunca a mesma variação duas vezes seguidas', seq.every((n, i) => i === 0 || n !== seq[i - 1]), seq.slice(0, 8).join(','));
  check('as 3 variações aparecem', new Set(seq).size === 3);
  // tom e volume
  fc.starts.length = 0; G.Sfx.play('swing_melee');
  check('golpe: tom varia até ±5%', Math.abs(fc.starts[0].playbackRate.value - 1) <= 0.05 + 1e-9);
  fc.starts.length = 0; G.Sfx.play('footstep');
  check('passo: sem variação de tom', fc.starts[0].playbackRate.value === 1);
  // recarga
  let t = 1000; G.Sfx.setClock(() => t);
  fc.starts.length = 0;
  const a = G.Sfx.play('coin'); t += 20; const b = G.Sfx.play('coin'); t += 100; const c = G.Sfx.play('coin');
  check('recarga (60 ms): o segundo toque seguido é ignorado, o terceiro toca', a === true && b === false && c === true && fc.starts.length === 2);
  // mudo e volume
  G.Sfx.setMuted(true);
  check('mudo: nada toca', G.Sfx.play('footstep') === false);
  G.Sfx.toggleMute();
  check('tecla M alterna e avisa em português', G.Sfx.getSettings().muted === false && G.toasts.some(x => /Som ligado/.test(x.m)), JSON.stringify(G.toasts));
  check('volume: limita entre 0 e 1 e recusa nome inválido', G.Sfx.setVolume('sfx', 5) && G.Sfx.getSettings().sfx === 1 && G.Sfx.setVolume('music', -2) && G.Sfx.getSettings().music === 0 && G.Sfx.setVolume('xyz', 1) === false);
  check('a escolha fica guardada no navegador', JSON.parse(store['deepbound.audio']).music === 0);
  // restaura
  G.Sfx.setVolume('music', 1);

  // ---------- Sem manifesto: tenta <stem>_1..N.mp3
  G = make(false);
  const fc2 = fakeContext(); G.Sfx.setFactory(() => fc2.ctx); G.Sfx.init(); await G.Sfx.preload();
  check('sem manifesto: tenta os nomes esperados e usa os que existem', G.Sfx.loaded('footstep') === 3 && G.Sfx.loaded('swing_melee') === 2 && G.Sfx.loaded('coin') === 1);
  // sem Web Audio no navegador
  G = make(true); G.Sfx.setFactory(() => null); G.Sfx.init();
  check('navegador sem Web Audio: não quebra', G.Sfx.isStarted() === false && G.Sfx.play('footstep') === false);

  // ---------- Funções antigas continuam
  const au = read('js/core/audio.js');
  check('funções antigas mantidas (initAmbientAudio, playFootstep, playLever, playDoorSound)', /function initAmbientAudio/.test(au) && /function playFootstep/.test(au) && /function playLever/.test(au) && /function playDoorSound/.test(au));
  check('portas: ferro, grade e secreta usam o som de ferro', /iron.*grate.*secret[\s\S]*door_iron.*door_wood/.test(au));

  // ---------- Ligação com o jogo
  const jsFiles = []; (function walk(d) { for (const n of fs.readdirSync(path.join(base, d))) { const p = d + '/' + n; if (fs.statSync(path.join(base, p)).isDirectory()) walk(p); else if (p.endsWith('.js')) jsFiles.push(p); } })('js');
  const used = new Set(); const dynamic = [];
  for (const f of jsFiles) {
    if (f === 'js/core/audio.js') continue;
    const s = read(f);
    for (const m of s.matchAll(/Sfx\.play\('([a-z_]+)'\)/g)) used.add(m[1]);
    for (const m of s.matchAll(/Sfx\.play\('([a-z_]+_)' \+/g)) dynamic.push(m[1]);
  }
  const SOUND = read('js/render/combat-fx.js').match(/const SOUND = \{[\s\S]*?\};/)[0];
  for (const m of SOUND.matchAll(/'([a-z_]+)'/g)) if (m[1] !== 'party' && m[1] !== 'enemy') used.add(m[1]);
  const unknown = [...used].filter(id => !SFX_CATALOG[id]);
  check('todo som chamado no código existe no catálogo (' + used.size + ' chamadas)', unknown.length === 0, unknown.join(','));
  const allCode = jsFiles.filter(f => f !== 'js/core/sfx-catalog.js').map(read).join('\n');
  const unusedCat = ids.filter(id => !used.has(id) && !dynamic.some(pre => id.startsWith(pre)) && !allCode.includes("'" + id + "'"));
  check('todo som do catálogo é usado em algum lugar do jogo', unusedCat.length === 0, unusedCat.join(','));
  // inimigos e magias
  const EC = new Function(read('js/i18n/i18n.js') + read('js/i18n/pt-BR.js') + read('js/combat/enemy-catalog.js') + 'return EnemyCatalog;')();
  const missingEnemy = EC.all().flatMap(e => ['enemy_attack_', 'enemy_die_'].map(p => p + (e.sound || e.id))).filter(id => !SFX_CATALOG[id]);
  check('todo inimigo tem som de ataque e de morte', missingEnemy.length === 0, missingEnemy.join(','));
  const SC = new Function(read('js/i18n/i18n.js') + read('js/i18n/pt-BR.js') + read('js/combat/spells.js') + 'return SpellCatalog;')();
  const missingSpell = SC.all().filter(s => !s.heal).map(s => 'spell_' + { arcane: 'arcane', fire: 'fire', ice: 'ice', lightning: 'lightning', holy: 'holy' }[s.element]).filter(id => !SFX_CATALOG[id]);
  check('toda magia de ataque tem o som do seu elemento', missingSpell.length === 0, missingSpell.join(','));
  // arquivos e guia
  const idx = read('index.html');
  check('index.html carrega o catálogo antes do audio.js', idx.indexOf('sfx-catalog.js') > 0 && idx.indexOf('sfx-catalog.js') < idx.indexOf('core/audio.js'));
  const guide = read('docs/sons.md');
  check('o guia sons.md lista todos os sons do catálogo', ids.every(id => guide.includes('`' + SFX_CATALOG[id].stem + '_N`')), ids.filter(id => !guide.includes('`' + SFX_CATALOG[id].stem + '_N`')).join(','));
  const manifest = JSON.parse(read('assets/audio/sfx/manifest.json'));
  check('o manifesto lista exatamente os arquivos de som da pasta', JSON.stringify(manifest.files.slice().sort()) === JSON.stringify(realFiles.filter(f => /\.(mp3|ogg|wav)$/.test(f)).sort()));
  const unguarded = [];
  for (const f of jsFiles) { if (f === 'js/core/audio.js') continue; const lines = read(f).split('\n'); lines.forEach((l, i) => { if (/Sfx\.play\(/.test(l) && !/typeof Sfx/.test(l) && !/typeof Sfx/.test(lines[i - 1] || '') && !/typeof Sfx/.test(lines[i - 2] || '') && !/typeof Sfx/.test(lines[i - 3] || '') && !/typeof Sfx/.test(lines[i - 4] || '')) unguarded.push(f + ':' + (i + 1)); }); }
  check('as chamadas de som nunca quebram sem o módulo (sempre protegidas por typeof)', unguarded.length === 0, unguarded.join(' '));

  console.log('\n  Testes do som aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('  FALHAS:'); failures.forEach(f => console.log('   - ' + f)); process.exit(1); }
})();
