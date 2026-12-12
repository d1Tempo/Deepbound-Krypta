/**
 * tests/rest-scene.test.js
 * Testes da tela de descanso (RestScene): roteiro, duração, troca de frases, bloqueio do teclado e integração com PartyFatigue.
 * Rode com Node, dentro da pasta do projeto:   node tests/rest-scene.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/rest-scene.js', 'party/party-fatigue.js'];
const preamble = `
class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ''; this._text = ''; this.attrs = {}; this.listeners = {}; this.parent = null; this.alt = ''; this.src = ''; }
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  appendChild(c) { this.children.push(c); c.parent = this; return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  find(pred, out = []) { if (pred(this)) out.push(this); this.children.forEach(c => c.find(pred, out)); return out; }
}
const docListeners = [];   // { type, fn, capture }
const document = {
  body: new El('body'),
  createElement: tag => new El(tag),
  getElementById: () => null,
  addEventListener(type, fn, capture) { docListeners.push({ type, fn, capture: Boolean(capture) }); },
  removeEventListener(type, fn, capture) { const i = docListeners.findIndex(l => l.type === type && l.fn === fn && l.capture === Boolean(capture)); if (i >= 0) docListeners.splice(i, 1); }
};
// dispara um evento de teclado como o navegador: primeiro os ouvintes de captura; se algum parar a propagação, os outros não recebem
function fireKey(type, ev) {
  const e = Object.assign({ prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } }, ev);
  for (const l of docListeners.filter(l => l.type === type && l.capture).concat(docListeners.filter(l => l.type === type && !l.capture))) {
    if (e.stopped) break;
    l.fn(e);
  }
  return e;
}
const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0 };
let currentMapIndex = 1;
const toasts = [];
function showToast(msg, kind) { toasts.push({ msg, kind }); }
`;
const source = preamble + files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nreturn { El, document, docListeners, fireKey, toasts, PartyState, PartyFatigue, RestScene };';
const g = new Function(source)();
const { document, docListeners, fireKey, toasts, PartyState, PartyFatigue: PF, RestScene: RS } = g;

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const byClass = (node, cls) => node.find(n => (' ' + n.className + ' ').includes(' ' + cls + ' '));
const NAMES = ['Durgan Pedraforte', 'Helga Forjaluz', 'Sylvar Ventofino', 'Aelindra Lúmen'];
const seq = (...vals) => { let i = 0; return () => (i < vals.length ? vals[i++] : 0.99); };

// relógio simulado: guarda as agendas e as dispara em ordem
function clock() {
  const queue = [];
  return { queue, schedule: (fn, ms) => queue.push({ fn, ms }), next() { const t = queue.shift(); if (t) t.fn(); return t; } };
}
function runAll(c) { const delays = []; let t; while ((t = c.next())) delays.push(t.ms); return delays; }

const full = { ok: true, completed: true, watchesDone: 4, ambush: null, watcherNames: NAMES };
const ambush = (watchIndex, outcome) => ({ ok: true, completed: false, watchesDone: watchIndex, watcherNames: NAMES,
  ambush: { watchIndex, watcherIndex: watchIndex, watcherName: NAMES[watchIndex], roll: 10, total: outcome === 'alert' ? 21 : (outcome === 'normal' ? 12 : 9), dc: 12, outcome } });

(async function () {
  // --- Roteiro de um descanso sem ataque
  const s = RS.buildScript(full);
  eq('descanso completo: 4 × (vigia + passou em segurança) + a frase final = 9 frases', s.length, 9);
  check('dura no mínimo 10 segundos (cerca de 12)', RS.totalSeconds(s) >= 10 && RS.totalSeconds(s) <= 14, RS.totalSeconds(s));
  eq('as frases dizem quem vigia, na ordem da formação, e que o turno passou em segurança', s.slice(0, 8).map(e => e.text), [
    'Durgan Pedraforte vigia enquanto os outros dormem.', 'A vigília de Durgan Pedraforte passou em segurança.',
    'Helga Forjaluz vigia enquanto os outros dormem.', 'A vigília de Helga Forjaluz passou em segurança.',
    'Sylvar Ventofino vigia enquanto os outros dormem.', 'A vigília de Sylvar Ventofino passou em segurança.',
    'Aelindra Lúmen vigia enquanto os outros dormem.', 'A vigília de Aelindra Lúmen passou em segurança.']);
  eq('frase final', [s[8].text, s[8].tone], ['A equipe descansou: Fadiga e Vida recuperadas.', 'done']);
  eq('as frases alternam entre "vigia" e "em segurança"', s.slice(0, 8).map(e => e.tone), ['watch', 'safe', 'watch', 'safe', 'watch', 'safe', 'watch', 'safe']);
  eq('contador de vigília de cada frase', s.slice(0, 8).map(e => e.step + '/' + e.total), ['1/4', '1/4', '2/4', '2/4', '3/4', '3/4', '4/4', '4/4']);

  // --- Roteiro com ataque
  let a = RS.buildScript(ambush(0, 'alert'));
  eq('ataque na 1ª vigília: vigia, alerta e resultado', a.map(e => e.tone), ['watch', 'alert', 'good']);
  eq('textos do ataque (a equipe percebe e ataca primeiro)', [a[1].text, a[2].text], ['⚠ Durgan Pedraforte ouviu algo se aproximando no escuro!', 'Durgan Pedraforte percebeu os inimigos a tempo (rolou 21 contra 12): a equipe ataca primeiro!']);
  a = RS.buildScript(ambush(2, 'normal'));
  eq('ataque na 3ª vigília: duas vigílias seguras antes', [a.length, a.slice(0, 4).map(e => e.tone), a[4].text, a[6].text], [7, ['watch', 'safe', 'watch', 'safe'], 'Sylvar Ventofino vigia enquanto os outros dormem.', 'A equipe acordou a tempo (rolou 12 contra 12): o combate começa.']);
  a = RS.buildScript(ambush(3, 'surprised'));
  eq('pega de surpresa', [a[a.length - 1].tone, a[a.length - 1].text], ['danger', 'A equipe foi pega de surpresa (rolou 9 contra 12): os inimigos atacam primeiro!']);
  check('o descanso interrompido é mais curto que o completo', RS.totalSeconds(RS.buildScript(ambush(0, 'surprised'))) < RS.totalSeconds(s));

  // --- A tela: imagem, frases alternando e tempo
  let done = 0;
  let c = clock();
  check('antes de tocar, não há tela', document.body.children.length === 0 && !RS.isPlaying());
  check('play devolve verdadeiro', RS.play(full, { schedule: c.schedule, onDone: () => { done++; } }) === true);
  const overlay = document.body.children[0];
  eq('a tela entra no documento e fica visível', [document.body.children.length, overlay.className, RS.isPlaying()], [1, 'rest-overlay visible', true]);
  eq('papel de diálogo acessível', [overlay.attrs.role, overlay.attrs['aria-label']], ['dialog', 'Descanso da equipe']);
  eq('imagem fixa da cena', [byClass(overlay, 'rest-image')[0].src, byClass(overlay, 'rest-image')[0].attrs.draggable], ['assets/ui/rest_scene.png', 'false']);
  const caption = () => byClass(overlay, 'rest-caption')[0];
  const progress = () => byClass(overlay, 'rest-progress')[0];
  eq('primeira frase na hora', [caption().textContent, progress().textContent, caption().className], ['Durgan Pedraforte vigia enquanto os outros dormem.', 'Descanso · vigília 1 de 4', 'rest-caption rest-tone-watch']);
  c.next();
  eq('depois de 1,3 s: o turno passou em segurança', [caption().textContent, caption().className], ['A vigília de Durgan Pedraforte passou em segurança.', 'rest-caption rest-tone-safe']);
  c.next(); c.next(); c.next();
  eq('na terceira vigília: Sylvar', [caption().textContent, progress().textContent], ['Sylvar Ventofino vigia enquanto os outros dormem.', 'Descanso · vigília 3 de 4']);
  runAll(c);
  check('ao fim a tela fecha, avisa uma única vez e libera o teclado', overlay.className === 'rest-overlay' && done === 1 && !RS.isPlaying() && docListeners.length === 0, JSON.stringify({ cls: overlay.className, done, n: docListeners.length }));
  eq('a frase final ficou na tela até fechar', caption().textContent, 'A equipe descansou: Fadiga e Vida recuperadas.');

  // tempo de cada frase e total, medidos pelos atrasos agendados
  c = clock(); RS.play(full, { schedule: c.schedule });
  const delays = runAll(c);
  eq('cada frase fica 1,3 s na tela (vigia e em segurança), e a final 2 s', delays, [1300, 1300, 1300, 1300, 1300, 1300, 1300, 1300, 2000]);
  const total = delays.reduce((x, y) => x + y, 0);
  check('a tela fica aberta de 10 a 14 segundos (12,4 s)', total === 12400 && total >= 10000, total);

  // --- Teclado bloqueado só enquanto a tela está aberta
  c = clock(); RS.play(full, { schedule: c.schedule });
  const gameKeys = [];
  document.addEventListener('keydown', ev => gameKeys.push(ev.key));   // o "teclado do jogo", em bolha
  const k = fireKey('keydown', { key: 'w' });
  eq('com a tela aberta, o pressionar de teclas não chega ao jogo (e o navegador não age)', [gameKeys.length, k.prevented, k.stopped], [0, true, true]);
  eq('o pressionar de teclas com texto também é bloqueado', fireKey('keypress', { key: 'w' }).stopped, true);
  const up = fireKey('keyup', { key: 'w' });
  check('soltar a tecla continua livre (não deixa tecla "presa" no jogo)', !up.stopped && !up.prevented);
  runAll(c);
  gameKeys.length = 0;
  fireKey('keydown', { key: 'w' });
  eq('depois da tela, o teclado volta ao normal', gameKeys, ['w']);
  docListeners.length = 0;

  // --- Reaproveita a tela e recusa tocar duas ao mesmo tempo
  c = clock();
  RS.play(ambush(1, 'surprised'), { schedule: c.schedule });
  check('não toca duas telas ao mesmo tempo', RS.play(full, { schedule: c.schedule }) === false && RS.isPlaying());
  runAll(c);
  check('a mesma tela é reaproveitada (só uma no documento)', document.body.children.length === 1 && !RS.isPlaying());

  // --- Sem documento: segue direto
  let direct = 0;
  const savedBody = document.body;
  document.body = null;
  check('sem tela disponível: não toca e chama onDone na hora', RS.play(full, { onDone: () => { direct++; } }) === false && direct === 1);
  document.body = savedBody;

  // --- Integração com o descanso (PartyFatigue.startRest)
  await PartyState.init();
  [0, 1, 2, 3].forEach(i => { PartyState.getMember(i).character.progress.fp = 0; });
  c = clock();
  toasts.length = 0;
  const r = PF.startRest({ rng: seq(), sceneSchedule: c.schedule });
  eq('o resultado traz os nomes dos vigias na ordem da formação', r.watcherNames, NAMES);
  check('o efeito vale na hora (Fadiga já recuperada)', PartyState.getMember(0).character.progress.fp > 0);
  eq('durante a tela não há aviso final e o descanso fica trancado', [toasts.length, PF.canRest().reason, RS.isPlaying()], [0, 'resting', true]);
  eq('pedir outro descanso durante a tela é ignorado', [PF.startRest({ rng: seq(), sceneSchedule: c.schedule }).reason, toasts.length, c.queue.length > 0], ['resting', 0, true]);
  const k2 = fireKey('keydown', { key: 'r', target: { tagName: 'BODY' } });
  check('a tecla R também é bloqueada durante a tela', k2.stopped);
  runAll(c);
  eq('ao terminar: aviso final e descanso liberado', [toasts.length, toasts[0].msg, PF.canRest().ok], [1, 'A equipe descansou: Fadiga e Vida recuperadas.', true]);
  c = clock(); toasts.length = 0;
  PF.startRest({ rng: seq(0.05, 0.40), sceneSchedule: c.schedule });
  eq('com ataque, a tela conta o ataque e o aviso final vem depois', [byClass(document.body.children[0], 'rest-caption')[0].textContent, toasts.length], ['Durgan Pedraforte vigia enquanto os outros dormem.', 0]);
  runAll(c);
  check('aviso final do ataque (pega de surpresa)', toasts.length === 1 && toasts[0].kind === 'danger' && toasts[0].msg.includes('pega de surpresa'), toasts[0] && toasts[0].msg);
  toasts.length = 0;
  PF.startRest({ rng: seq(), noScene: true });
  eq('sem tela (noScene), o aviso é imediato', [toasts.length, RS.isPlaying()], [1, false]);

  console.log('\nTestes da tela de descanso aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) {
    console.log('\nFALHAS:');
    failures.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }
})();
