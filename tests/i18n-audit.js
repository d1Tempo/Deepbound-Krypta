/**
 * tests/i18n-audit.js
 * Relatório (não é um teste que falha): conta, por arquivo, os textos de tela ainda escritos direto no código em vez de
 * virem do arquivo de idiomas. Serve para acompanhar a migração para I18n. Rode:   node tests/i18n-audit.js
 * Heurística: texto entre aspas com acento, ou começando em maiúscula e com mais de uma palavra, fora de comentários.
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
function walk(dir, out) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.js')) out.push(p);
  }
  return out;
}
const IGNORE = new Set(['Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift', 'Control']);
const rows = [];
for (const p of walk(root, []).filter(p => !p.includes(path.sep + 'i18n' + path.sep))) {
  const lines = fs.readFileSync(p, 'utf8').split('\n');
  let hits = 0;
  const samples = [];
  lines.forEach(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    const code = line.replace(/\/\/.*$/, '');
    for (const m of code.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
      const s = m[1];
      if (IGNORE.has(s) || /^assets\//.test(s) || /^[a-z0-9_.:-]+( [a-z0-9_.:-]+)*$/.test(s)) continue;
      if (/[À-ÿ]/.test(s) || /^[A-ZÀ-Ý][A-Za-zà-ÿ]+( |$)/.test(s) && s.length > 3) { hits++; if (samples.length < 2) samples.push(s); }
    }
  });
  if (hits) rows.push({ file: path.relative(path.join(__dirname, '..'), p), hits, samples });
}
rows.sort((a, b) => b.hits - a.hits);
const total = rows.reduce((s, r) => s + r.hits, 0);
console.log('Textos ainda escritos direto no código, por arquivo (migrar para js/i18n/pt-BR.js):\n');
for (const r of rows) console.log(String(r.hits).padStart(4) + '  ' + r.file.padEnd(36) + r.samples.map(s => JSON.stringify(s.slice(0, 38))).join(', '));
console.log('\nTotal: ' + total + ' textos em ' + rows.length + ' arquivos.');
