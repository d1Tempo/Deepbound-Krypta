/**
 * tests/visual.test.js
 * Visual de fantasia (etapa 1): fontes próprias (Uncial Antiqua no nome do jogo, IM Fell English na faixa de batalha e no descanso),
 * muro de pedra de fundo e nada carregado de sites externos. Rode:   node tests/visual.test.js
 */
const fs = require('fs');
const path = require('path');
const base = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(base, f), 'utf8');
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }

const style = rd('css/style.css'), party = rd('css/party.css');
const faces = [...style.matchAll(/@font-face[^}]*url\('\.\.\/([^']+)'\)/g)].map(m => m[1]);
check('três @font-face (Uncial normal, IM Fell normal e itálico)', faces.length === 3, faces.join(','));
for (const f of faces) {
  const full = path.join(base, f);
  check('arquivo da fonte existe: ' + f, fs.existsSync(full));
  if (fs.existsSync(full)) { const b = fs.readFileSync(full); check('é woff2 de verdade: ' + f, b.slice(0, 4).toString() === 'wOF2'); check('fonte leve (< 80 KB): ' + f, b.length < 80 * 1024, b.length); }
}
check('licenças OFL junto das fontes', fs.existsSync(path.join(base, 'assets/fonts/LICENSE-uncial-antiqua.txt')) && fs.existsSync(path.join(base, 'assets/fonts/LICENSE-im-fell-english.txt')));
check('nome do jogo em Uncial Antiqua', /\.game-title > span:first-child \{[^}]*Uncial Antiqua/.test(style));
check('faixa de batalha em IM Fell English', /\.battle-banner-title \{[^}]*IM Fell English/.test(style) && /\.battle-hint \{[^}]*IM Fell English/.test(style));
check('tela de descanso em IM Fell English', /\.rest-caption \{[^}]*IM Fell English/.test(party) && /\.rest-progress \{[^}]*IM Fell English/.test(party));
check('etapa 2: nomes dos personagens, ficha, avisos na tela, vez do turno e derrota em IM Fell English', /\.party-name \{[^}]*IM Fell/.test(party) && /\.sheet-name \{[^}]*IM Fell/.test(party) && /\.toast-banner \{[^}]*IM Fell/.test(style) && /\.turn-bar-label \{[^}]*IM Fell/.test(party) && /\.defeat-overlay h2 \{[^}]*IM Fell/.test(party));
check('fora da fonte medieval, por pedido: títulos das janelas e histórico', !/\.card-title \{[^}]*IM Fell/.test(style + party) && !/\.history-(window|list|item)[^{]*\{[^}]*IM Fell/.test(style));
check('números e barras seguem na fonte de interface (nada de IM Fell no corpo)', !/body \{[^}]*IM Fell/.test(style));
const png = path.join(base, 'assets/ui/muro.png');
check('muro de pedra existe e é leve (< 150 KB)', fs.existsSync(png) && fs.statSync(png).size < 150 * 1024, fs.existsSync(png) && fs.statSync(png).size);
if (fs.existsSync(png)) { const b = fs.readFileSync(png); check('muro 256×256', b.readUInt32BE(16) === 256 && b.readUInt32BE(20) === 256); }
check('body usa o muro de fundo', /body \{[^}]*assets\/ui\/muro\.png/.test(style));
check('nenhuma fonte ou imagem vem de site externo', !/url\(['"]?https?:/.test(style + party) && !/fonts\.googleapis/.test(rd('index.html')));
check('gerador do muro existe', fs.existsSync(path.join(base, 'tools/gerar_muro.py')));
console.log(`  Testes do visual aprovados: ${passed} | falhas: ${failures.length}`);
if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
