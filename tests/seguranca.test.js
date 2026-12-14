/**
 * tests/seguranca.test.js
 * Guarda de segurança do código: o index.html tem a trava (CSP) e nenhum JavaScript dentro do HTML; os botões só chamam as funções da lista
 * (UiActions); textos de avisos e de personagens entram na tela como texto (nunca innerHTML); nada de eval; o que vem do armazenamento
 * do navegador é validado. Rode:   node tests/seguranca.test.js
 */
const fs = require('fs'), path = require('path');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(base, f), 'utf8');
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

const html = read('index.html');
const csp = (html.match(/Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || '';
check('index.html tem a Content-Security-Policy', csp.length > 0);
check('CSP: scripts só do próprio site (sem unsafe-inline nem unsafe-eval)', /script-src 'self'(;|$)/.test(csp) && !/script-src[^;]*unsafe/.test(csp));
check('CSP: nada de plugins, base nem formulários externos', /object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp) && /form-action 'none'/.test(csp) && /default-src 'self'/.test(csp));
check('nenhum JavaScript dentro do HTML (onclick, onchange... nem <script> sem src)', !/\son[a-z]+="/i.test(html) && !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) && !/javascript:/i.test(html));
check('nenhum recurso de outro site no HTML', !/(?:src|href)="https?:\/\//i.test(html));
check('todo script tem a versão (?v=) para atualizar o cache', (html.match(/<script src="[^"]+"/g) || []).every(s => /\?v=\d+[a-z]?"/.test(s)));

const jsFiles = []; (function walk(d) { for (const e of fs.readdirSync(path.join(base, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) jsFiles.push(p); } })('js');
const bad = [];
for (const f of jsFiles) {
  const s = read(f);
  if (/\beval\s*\(|new Function\s*\(|document\.write\s*\(/.test(s)) bad.push(f + ': eval/Function/document.write');
  const inner = s.split('\n').filter(l => /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/.test(l) && !/^\s*(\/\/|\*)/.test(l));
  for (const l of inner) if (!(f === 'js/dungeon/traps.js' && /FX_HTML|innerHTML = ''/.test(l))) bad.push(f + ': ' + l.trim().slice(0, 70));
}
check('o jogo não usa eval, new Function, document.write nem innerHTML com dados (só o HTML fixo do efeito das armadilhas)', bad.length === 0, bad.join(' | '));

// UiActions: só a lista; nada de herdar "constructor" ou "__proto__"
const calls = [];
const stubs = ['rotatePlayer', 'moveForwardBackward', 'moveStrafe', 'setRenderMode', 'toggleFogCheat', 'teleportNearGoal', 'resetGame', 'toggleGuiMode', 'closeEnchantedMapView']
  .map(n => `function ${n}(a) { calls.push(['${n}', a]); }`).join('\n');
const U = new Function('calls', 'const document = undefined;\n' + stubs + '\n' + read('js/ui/actions.js') + '\nreturn UiActions;')(calls);
check('UiActions chama só a lista, com o argumento certo', U.run('rotatePlayer', '-1') && U.run('moveStrafe', '1') && U.run('setRenderMode', 'wireframe') && U.run('resetGame', null)
  && JSON.stringify(calls) === JSON.stringify([['rotatePlayer', -1], ['moveStrafe', 1], ['setRenderMode', 'wireframe'], ['resetGame', null]]), JSON.stringify(calls));
check('UiActions ignora nomes fora da lista (constructor, __proto__, toString, eval...)', ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'eval', 'alert', ''].every(n => U.run(n, 'x') === false));
const fns = [...html.matchAll(/data-act="(\w+)"/g)].map(m => m[1]);
check('todo botão do HTML usa uma ação da lista', fns.length >= 12 && fns.every(n => Object.prototype.hasOwnProperty.call(U.ACTIONS, n)), fns.filter(n => !U.ACTIONS[n]).join());

// avisos: texto como texto
class El { constructor(t) { this.tag = t; this.children = []; this.className = ''; this._text = ''; } appendChild(c) { this.children.push(c); return c; }
  set textContent(v) { this._text = String(v); this.children = []; } get textContent() { return this._text; } get innerHTML() { throw new Error('innerHTML lido'); } set innerHTML(v) { throw new Error('innerHTML usado'); } }
const list = new El('ul');
const N = new Function('document', 'noticeHistory', 'MAX_HISTORY_ITEMS', 'window', read('js/ui/notices.js') + '\nreturn { renderHistoryWindow };')(
  { getElementById: id => (id === 'historyList' ? list : null), createElement: t => new El(t) }, [{ msg: '<img src=x onerror=alert(1)>', type: 'danger"><script>' }], 6, undefined);
N.renderHistoryWindow();
check('aviso com HTML entra como texto e a classe não aceita aspas nem <', list.children.length === 1 && list.children[0].textContent === '<img src=x onerror=alert(1)>' && /^history-item type-dangerscript latest$/.test(list.children[0].className), list.children[0] && list.children[0].className);

// armazenamento: valores inválidos ou estranhos não passam
const audioSrc = read('js/core/audio.js');
check('configurações guardadas são validadas (só as chaves conhecidas, do mesmo tipo, entre 0 e 1)', /hasOwnProperty\.call\(saved, k\)/.test(audioSrc) && /typeof saved\[k\] === typeof settings\[k\]/.test(audioSrc) && /Math\.max\(0, Math\.min\(1, saved\[k\]\)\)/.test(audioSrc));

console.log(`  Testes de segurança aprovados: ${passed} | falhas: ${failures.length}`);
if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
