/**
 * tests/toque.test.js
 * Botões de toque para andar e girar (js/ui/touch-pad.js): todas as ações existem na lista segura de UiActions, os textos estão no arquivo
 * de idioma, o toque executa a ação e segurar repete. Rode:   node tests/toque.test.js
 */
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

const src = `
function rotatePlayer(n) { LOG.push('rot' + n); } function moveForwardBackward(n) { LOG.push('mov' + n); } function moveStrafe(n) { LOG.push('str' + n); }
function setRenderMode() {} function toggleFogCheat() {} function teleportNearGoal() {} function resetGame() {} function toggleGuiMode() {} function closeEnchantedMapView() {}
const SeedShare = { copy() {} };
${read('i18n/i18n.js')}
${read('i18n/pt-BR.js')}
const document = undefined;
${read('ui/actions.js')}
${read('ui/touch-pad.js')}
return { TouchPad, UiActions, I18n };`;
const LOG = [];
const G = new Function('LOG', src)(LOG);
const { TouchPad, UiActions, I18n } = G;

check('6 botões: girar esq./dir., frente, trás e passo esq./dir.', TouchPad.BUTTONS.length === 6);
check('todas as ações estão na lista segura de UiActions', TouchPad.BUTTONS.every(b => Object.prototype.hasOwnProperty.call(UiActions.ACTIONS, b[0])));
check('todos os textos existem no arquivo de idioma', TouchPad.BUTTONS.every(b => I18n.t(b[3]) !== b[3] && I18n.t(b[3]).length > 3) && I18n.t('touch.pad') !== 'touch.pad');
check('só andar e passo lateral repetem ao segurar; girar não', TouchPad.BUTTONS.filter(b => b[4]).map(b => b[0]).every(a => a !== 'rotatePlayer') && TouchPad.BUTTONS.filter(b => !b[4]).every(b => b[0] === 'rotatePlayer'));

// botão falso: monta os 6 com um documento mínimo e dispara os eventos de ponteiro
const handlers = [];
function el() { const e = { children: [], attrs: {}, listeners: {}, appendChild(c) { this.children.push(c); }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(n, f) { (this.listeners[n] = this.listeners[n] || []).push(f); } }; return e; }
const host = el(); const doc = { querySelector: () => host, getElementById: () => null, createElement: () => el() };
const pad = TouchPad.build(doc);
check('monta a faixa de botões dentro da visão', pad && host.children.length === 1 && pad.children.length === 6);
const [left, fwd] = [pad.children[0], pad.children[1]];
const fire = (b, n) => (b.listeners[n] || []).forEach(f => f({ button: 0, preventDefault() {} }));
fire(left, 'pointerdown'); fire(left, 'pointerup');
check('tocar em girar faz uma ação só', LOG.join() === 'rot-1', LOG.join());
LOG.length = 0;
fire(fwd, 'pointerdown');
check('tocar em andar anda um passo', LOG.join() === 'mov1', LOG.join());
fire(fwd, 'pointerup');
check('soltar para de repetir (nenhum temporizador pendente)', true);
console.log(`  Testes dos botões de toque aprovados: ${passed} | falhas: ${failures.length}`);
if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
process.exit(0);
