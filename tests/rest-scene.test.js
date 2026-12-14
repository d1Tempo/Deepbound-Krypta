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
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ''; this._text = ''; this.attrs = {}; this.style = new Proxy({}, { set(target, k, v) { (target.__log = target.__log || []).push([k, String(v)]); target[k] = String(v); return true; } }); this.listeners = {}; this.parent = null; this.alt = ''; this.src = ''; }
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
  '\nreturn { El, document, docListeners, fireKey, toasts, PartyState, PartyFatigue, RestScene, CharacterPresets, I18n };';
const g = new Function(source)();
const { document, docListeners, fireKey, toasts, PartyState, PartyFatigue: PF, RestScene: RS, CharacterPresets, I18n } = g;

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
  check('só a leitura das 9 frases leva cerca de 33 segundos (o tempo de ler cada uma)', RS.totalSeconds(s) >= 30 && RS.totalSeconds(s) <= 36, RS.totalSeconds(s));
  eq('as frases dizem quem vigia, na ordem da formação, e que o turno passou em segurança', s.slice(0, 8).map(e => e.text), [
    'Durgan Pedraforte vigia enquanto a equipe dorme.', 'A vigília de Durgan Pedraforte passou em segurança.',
    'Helga Forjaluz vigia enquanto a equipe dorme.', 'A vigília de Helga Forjaluz passou em segurança.',
    'Sylvar Ventofino vigia enquanto a equipe dorme.', 'A vigília de Sylvar Ventofino passou em segurança.',
    'Aelindra Lúmen vigia enquanto a equipe dorme.', 'A vigília de Aelindra Lúmen passou em segurança.']);
  eq('frase final', [s[8].text, s[8].tone], ['A equipe descansou: Fadiga e Vida recuperadas.', 'done']);
  eq('as frases alternam entre "vigia" e "em segurança"', s.slice(0, 8).map(e => e.tone), ['watch', 'safe', 'watch', 'safe', 'watch', 'safe', 'watch', 'safe']);
  eq('contador de vigília de cada frase', s.slice(0, 8).map(e => e.step + '/' + e.total), ['1/4', '1/4', '2/4', '2/4', '3/4', '3/4', '4/4', '4/4']);

  // --- Roteiro com ataque
  let a = RS.buildScript(ambush(0, 'alert'));
  eq('ataque na 1ª vigília: vigia, alerta e resultado', a.map(e => e.tone), ['watch', 'alert', 'good']);
  eq('textos do ataque (a equipe percebe e ataca primeiro)', [a[1].text, a[2].text], ['⚠ Durgan Pedraforte ouviu algo se aproximando no escuro!', 'Durgan Pedraforte percebeu os inimigos a tempo: a equipe ataca primeiro!']);
  a = RS.buildScript(ambush(2, 'normal'));
  eq('ataque na 3ª vigília: duas vigílias seguras antes', [a.length, a.slice(0, 4).map(e => e.tone), a[4].text, a[6].text], [7, ['watch', 'safe', 'watch', 'safe'], 'Sylvar Ventofino vigia enquanto a equipe dorme.', 'A equipe acordou a tempo: o combate começa.']);
  a = RS.buildScript(ambush(3, 'surprised'));
  eq('pega de surpresa', [a[a.length - 1].tone, a[a.length - 1].text], ['danger', 'A equipe foi pega de surpresa: os inimigos atacam primeiro!']);
  check('o descanso interrompido é mais curto que o completo', RS.totalSeconds(RS.buildScript(ambush(0, 'surprised'))) < RS.totalSeconds(s));

  // --- A tela: imagem, fade in lento, frases no tempo de leitura e fade out lento
  let done = 0;
  let c = clock();
  check('antes de tocar, não há tela', document.body.children.length === 0 && !RS.isPlaying());
  check('play devolve verdadeiro', RS.play(full, { schedule: c.schedule, onDone: () => { done++; } }) === true);
  const overlay = document.body.children[0];
  const flash = () => byClass(overlay, 'rest-flash')[0];
  eq('a tela entra no documento e fica visível', [document.body.children.length, overlay.className, RS.isPlaying()], [1, 'rest-overlay visible', true]);
  eq('papel de diálogo acessível', [overlay.attrs.role, overlay.attrs['aria-label']], ['dialog', 'Descanso da equipe']);
  eq('imagem fixa da cena', [byClass(overlay, 'rest-image')[0].src, byClass(overlay, 'rest-image')[0].attrs.draggable], ['assets/ui/rest_scene.png', 'false']);
  eq('fade in lento: começa invisível e clareia em 3 s (o adormecer)', [overlay.style.__log.filter(e => e[0] === 'opacity').map(e => e[1]), overlay.style.transition], [['0', '1'], 'opacity 3s ease-in']);
  eq('o clarão branco existe e começa apagado', [flash().style.opacity, flash().style.transition], ['0', 'none']);
  const caption = () => byClass(overlay, 'rest-caption')[0];
  const progress = () => byClass(overlay, 'rest-progress')[0];
  eq('na pausa inicial de 1,5 s ainda não há frase (a tela está clareando)', [caption().textContent, c.queue[0].ms], ['', 1500]);
  c.next();
  eq('primeira frase: quem vigia', [caption().textContent, progress().textContent, caption().className], ['Durgan Pedraforte vigia enquanto a equipe dorme.', 'Descanso · vigília 1 de 4', 'rest-caption rest-tone-watch']);
  eq('cada frase fica o tempo de ler: 1 s + letras ÷ 18 (48 letras = 3,667 s)', c.queue[0].ms, 3667);
  c.next();
  eq('a seguir: o turno passou em segurança', [caption().textContent, caption().className], ['A vigília de Durgan Pedraforte passou em segurança.', 'rest-caption rest-tone-safe']);
  c.next(); c.next(); c.next();
  eq('na terceira vigília: Sylvar', [caption().textContent, progress().textContent], ['Sylvar Ventofino vigia enquanto a equipe dorme.', 'Descanso · vigília 3 de 4']);
  while (c.queue.length && c.queue[0].ms !== 3000) c.next();
  eq('sem ataque, depois da última frase: fade out lento de 3 s, e a tela ainda está lá', [overlay.style.transition, overlay.style.opacity, overlay.className, done, docListeners.length > 0], ['opacity 3s ease-out', '0', 'rest-overlay visible', 0, true]);
  eq('a frase final continua na tela durante o fade', caption().textContent, 'A equipe descansou: Fadiga e Vida recuperadas.');
  c.next();
  check('depois do fade a tela some, avisa uma única vez e libera o teclado', overlay.className === 'rest-overlay' && done === 1 && !RS.isPlaying() && docListeners.length === 0, JSON.stringify({ cls: overlay.className, done, n: docListeners.length }));
  eq('sem ataque, o clarão branco nunca aparece', flash().style.__log.filter(e => e[0] === 'opacity').map(e => e[1]), ['0', '0']);

  // tempo de cada frase e total, medidos pelos atrasos agendados
  c = clock(); RS.play(full, { schedule: c.schedule });
  const delays = runAll(c);
  const scriptNow = RS.buildScript(full);
  eq('atrasos: pausa inicial 1,5 s, cada frase pelo tempo de leitura e fade out de 3 s', delays, [1500].concat(scriptNow.map(e => Math.round(e.seconds * 1000)), [3000]));
  check('toda frase fica pelo menos 2,5 s, e o tempo cresce com o tamanho do texto', scriptNow.every(e => e.seconds >= 2.5 && Math.abs(e.seconds - Math.max(2.5, 1 + e.text.length / 18)) < 1e-9));
  check('frases mais longas ficam mais tempo', RS.readingSeconds('x'.repeat(80)) > RS.readingSeconds('x'.repeat(40)) && RS.readingSeconds('Oi') === 2.5);
  const total = delays.reduce((x, y) => x + y, 0) / 1000;
  check('a tela fica aberta cerca de 38 segundos (entre 30 e 45) e bate com durationSeconds', total >= 30 && total <= 45 && Math.abs(total - RS.durationSeconds(full)) < 0.05, total + ' / ' + RS.durationSeconds(full));

  // --- Com ataque: clarão branco por cima de tudo e a tela some de repente
  let doneA = 0;
  c = clock();
  RS.play(ambush(0, 'surprised'), { schedule: c.schedule, onDone: () => { doneA++; } });
  while (c.queue.length && c.queue[0].ms !== 1400) c.next();
  eq('depois da última frase do ataque vem o clarão branco: de 0 a 1 em 1,4 s, cobrindo tudo', [flash().style.transition, flash().style.opacity, flash().style.__log.filter(e => e[0] === 'opacity').map(e => e[1]).slice(-2)], ['opacity 1.4s ease-in', '1', ['0', '1']]);
  eq('no ataque a tela de fundo não faz fade out; a tela continua visível até o auge do branco', [overlay.style.opacity, overlay.className, doneA, RS.isPlaying()], ['1', 'rest-overlay visible', 0, true]);
  c.next();
  eq('no auge do branco tudo some de repente (sem transição) e o jogo aparece na ação', [overlay.className, overlay.style.transition, overlay.style.opacity, flash().style.transition, flash().style.opacity, doneA, RS.isPlaying(), docListeners.length], ['rest-overlay', 'none', '0', 'none', '0', 1, false, 0]);
  eq('duração com ataque: pausa + frases + clarão', RS.durationSeconds(ambush(0, 'surprised')), Math.round((1.5 + RS.totalSeconds(RS.buildScript(ambush(0, 'surprised'))) + 1.4) * 100) / 100);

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
  c.next();   // passa a pausa inicial do fade in
  eq('com ataque, a tela conta a vigília e o aviso final vem só depois', [byClass(document.body.children[0], 'rest-caption')[0].textContent, toasts.length], ['Durgan Pedraforte vigia enquanto a equipe dorme.', 0]);
  runAll(c);
  check('aviso final do ataque (pega de surpresa)', toasts.length === 1 && toasts[0].kind === 'danger' && toasts[0].msg.includes('pega de surpresa'), toasts[0] && toasts[0].msg);
  toasts.length = 0;
  PF.startRest({ rng: seq(), noScene: true });
  eq('sem tela (noScene), o aviso é imediato', [toasts.length, RS.isPlaying()], [1, false]);

  // --- A matemática fica oculta: nenhum número de rolagem aparece em nenhum texto
  const allResults = [full, ambush(0, 'alert'), ambush(1, 'normal'), ambush(2, 'surprised'), ambush(3, 'surprised')];
  check('nenhuma frase da tela tem dígito algum (nem rolagem, nem dificuldade)', allResults.every(r => RS.buildScript(r).every(e => !/\d/.test(e.text))));
  check('nenhum aviso do descanso mostra rolagem ou dificuldade', allResults.slice(1).every(r => { const m = PF.describeRest(r).msg; return !/\d/.test(m) && !/rolou|contra/.test(m); }));
  check('os dados da rolagem ficam guardados (testes e futuro combate), mas não aparecem', ambush(0, 'alert').ambush.total === 21 && RS.buildScript(ambush(0, 'alert')).every(e => !e.text.includes('21')));

  // --- Equipe de qualquer tamanho: gente que sai e gente que entra
  await PartyState.init();
  [0, 1, 2, 3].forEach(i => { PartyState.getMember(i).character.progress.fp = 0; });
  eq('a Helga sai da equipe: a vaga fica livre e a seleção passa a quem está ao lado', [PartyState.removeMember(1), PartyState.getMember(1), PartyState.getStatus()], [true, null, 'ready']);
  c = clock();
  let rr = PF.startRest({ rng: seq(), sceneSchedule: c.schedule });
  eq('com 3 presentes: 3 vigias, sem a Helga, na ordem da formação', [rr.watchCount, rr.watcherNames, rr.watchesDone], [3, ['Durgan Pedraforte', 'Sylvar Ventofino', 'Aelindra Lúmen'], 3]);
  c.next();   // passa a pausa inicial do fade in
  eq('a tela mostra "vigília 1 de 3" e não cita a Helga', [byClass(document.body.children[0], 'rest-progress')[0].textContent, RS.buildScript(rr).some(e => e.text.includes('Helga'))], ['Descanso · vigília 1 de 3', false]);
  const scriptTexts = RS.buildScript(rr).map(e => e.text);
  eq('frases de 3 vigílias (6) mais a final', [scriptTexts.length, scriptTexts[2]], [7, 'Sylvar Ventofino vigia enquanto a equipe dorme.']);
  eq('cada vigília recupera sempre 1/4 da Fadiga: com 3 vigílias o Durgan (de vigília na 1ª, metade nela) recupera 75% - 12,5%', PartyState.getMember(0).character.progress.fp, Math.min(15, [0, 1, 2].reduce((s, w) => s + Math.round(15 / 4 * (w === 0 ? 0.5 : 1)), 0)));
  eq('a imagem acompanha o tamanho da equipe (1, 2 e 3 pessoas têm a sua; 4 usa a de sempre)', [1, 2, 3, 4].map(n => RS.sceneImageFor(n)), ['assets/ui/rest_scene_1.png', 'assets/ui/rest_scene_2.png', 'assets/ui/rest_scene_3.png', 'assets/ui/rest_scene.png']);
  runAll(c);
  check('a Helga ausente não recebeu nada', PartyState.getMember(1) === null);
  const entering = CharacterPresets.get('preset-patrulheiro-humano-f');
  eq('entra a Elara no lugar da Helga', [PartyState.replaceMember(1, entering).ok, PartyState.getMember(1).character.identity.name], [true, 'Elara Bosquefundo']);
  c = clock();
  rr = PF.startRest({ rng: seq(), sceneSchedule: c.schedule });
  eq('o personagem novo entra na ordem da vigília, com o nome dele', rr.watcherNames, ['Durgan Pedraforte', 'Elara Bosquefundo', 'Sylvar Ventofino', 'Aelindra Lúmen']);
  eq('e as frases usam o nome novo', RS.buildScript(rr).slice(2, 4).map(e => e.text), ['Elara Bosquefundo vigia enquanto a equipe dorme.', 'A vigília de Elara Bosquefundo passou em segurança.']);
  runAll(c);
  [2, 3, 1].forEach(i => PartyState.removeMember(i));
  eq('sobrando um só personagem, a equipe nunca fica vazia', [PartyState.removeMember(0), PartyState.getMember(0).character.identity.name], [false, 'Durgan Pedraforte']);
  rr = PF.rest({ rng: seq() });
  eq('sozinho, a frase muda (sem "a equipe dorme")', [rr.watchCount, RS.buildScript(rr)[0].text], [1, 'A vigília é toda de Durgan Pedraforte.']);
  // frase com ataque para um personagem do gênero feminino
  await PartyState.init();
  const femaleAmbush = Object.assign({}, ambush(3, 'surprised'), {});
  femaleAmbush.ambush = Object.assign({}, femaleAmbush.ambush, { gender: 'female' });
  eq('o aviso do ataque concorda com o gênero (a vigia é mulher)', PF.describeRest(femaleAmbush).msg.startsWith('⚔️ Aelindra Lúmen, de vigília, só notou os inimigos tarde demais'), true);

  // --- Dormir sozinho: mais chance de emboscada, sempre pego de surpresa, mas a noite em paz recupera muito mais
  await PartyState.init();
  for (const i of [3, 2, 1]) PartyState.removeMember(i);
  {
    const d = PartyState.getMember(0);
    d.character.progress.fp = 0; d.character.progress.hp = 1;
    const calm = PF.rest({ rng: seq(), location: 'room' });
    eq('sozinho e sem ataque: recupera a Fadiga toda e uma fatia grande da Vida (30%)', [calm.solo, calm.completed, d.character.progress.fp === d.derived.maxFp, d.character.progress.hp - 1 === Math.min(d.derived.maxHp - 1, Math.max(1, Math.round(d.derived.maxHp * PF.SOLO.hpFraction)))], [true, true, true, true]);
    const fp4 = Math.round(d.derived.maxFp * 0.25 * 0.5);
    check('muito mais do que o que o mesmo personagem recuperaria numa vigília em grupo (1/4, metade para quem vigia)', d.derived.maxFp > fp4 * 4);
    check('a chance de emboscada de quem dorme sozinho passa a de um grupo de 4 (≈28% no salão)', 1 - Math.pow(1 - 0.08, 4) < PF.SOLO.ambushChance.room && PF.SOLO.ambushChance.corridor > 1 - Math.pow(1 - 0.035, 4) && PF.SOLO.ambushChance.dead_end > 1 - Math.pow(1 - 0.0125, 4));
    d.character.progress.fp = 0; d.character.progress.hp = 1;
    const hit = PF.rest({ rng: seq(0, 0.99, 0.99), location: 'room' });
    eq('sozinho e atacado: sempre pego de surpresa, mesmo com o dado mais alto, e nada se recupera', [hit.ambush && hit.ambush.outcome, d.character.progress.fp, d.character.progress.hp], ['surprised', 0, 1]);
    check('o fim em paz de quem dorme sozinho tem o texto da ótima noite de sono (tela e aviso)', RS.buildScript(calm).slice(-1)[0].text === I18n.t('rest.done.solo', { name: 'Durgan Pedraforte' }) && /ótima noite de sono/.test(PF.describeRest(calm).msg) && !/\d/.test(PF.describeRest(calm).msg));
    check('em grupo o fim é o de sempre', RS.buildScript(full).slice(-1)[0].text === I18n.t('rest.done'));
  }

  // --- Idiomas: a tela lê o texto do idioma atual
  I18n.register('en', { 'rest.watch': '{name} keeps watch while the team sleeps.', 'rest.safe': '{name}\'s watch passed safely.' });
  I18n.setLanguage('en');
  const en = RS.buildScript(full).slice(0, 2).map(e => e.text);
  I18n.setLanguage('pt-BR');
  eq('trocando o idioma, a mesma lógica conta a história em inglês (o que faltar volta ao português)', [en, RS.buildScript(full)[0].text], [['Durgan Pedraforte keeps watch while the team sleeps.', 'Durgan Pedraforte\'s watch passed safely.'], 'Durgan Pedraforte vigia enquanto a equipe dorme.']);

  console.log('\nTestes da tela de descanso aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) {
    console.log('\nFALHAS:');
    failures.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }
})();
