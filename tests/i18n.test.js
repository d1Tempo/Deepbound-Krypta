/**
 * tests/i18n.test.js
 * Testes do motor de idiomas (I18n) e do dicionário em português: troca de idioma, variantes por gênero e conferência de que
 * toda chave usada no código existe em js/i18n/pt-BR.js (e de que nenhum texto de rolagem de dados está no dicionário).
 * Rode com Node, dentro da pasta do projeto:   node tests/i18n.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const source = read('i18n/i18n.js') + '\n' + read('i18n/pt-BR.js') + '\n' + read('i18n/pt-BR-historia.js') + '\n' + read('items/item-catalog.js') +
  '\nreturn { I18n, ItemCatalog, dictionary: (() => { const d = {}; const probe = { register: I18n.register }; return null; })() };';
const { I18n, ItemCatalog } = new Function(source)();

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));

// --- Motor
eq('idioma-base', [I18n.FALLBACK, I18n.getLanguage(), I18n.languages()], ['pt-BR', 'pt-BR', ['pt-BR']]);
eq('texto com parâmetro', I18n.t('rest.watch', { name: 'Ana' }), 'Ana vigia enquanto a equipe dorme.');
eq('parâmetro ausente fica como {placeholder}', I18n.t('rest.watch', {}), '{name} vigia enquanto a equipe dorme.');
eq('sem parâmetros o texto sai como está', I18n.t('rest.done'), 'A equipe descansou: Fadiga e Vida recuperadas.');
eq('variante por gênero: feminino, masculino e gênero desconhecido', [I18n.tg('fatigue.tired', 'female', { name: 'Helga' }), I18n.tg('fatigue.tired', 'male', { name: 'Durgan' }), I18n.tg('fatigue.tired', undefined, { name: 'X' })],
  ['Helga está cansada: a Fadiga está baixa.', 'Durgan está cansado: a Fadiga está baixa.', 'X está cansado: a Fadiga está baixa.']);
eq('chave que não tem variante de gênero usa a base', I18n.tg('rest.done', 'female'), 'A equipe descansou: Fadiga e Vida recuperadas.');
const warn = console.warn; let warnings = 0; console.warn = () => { warnings++; };
eq('chave ausente devolve a própria chave e avisa uma só vez', [I18n.t('nao.existe'), I18n.t('nao.existe'), warnings, I18n.missingKeys()], ['nao.existe', 'nao.existe', 1, ['nao.existe']]);
console.warn = warn;
eq('has', [I18n.has('rest.done'), I18n.has('nao.existe')], [true, false]);

// --- Troca de idioma
let changes = [];
I18n.onChange(l => changes.push(l));
eq('idioma desconhecido é recusado', [I18n.setLanguage('fr'), I18n.getLanguage(), changes], [false, 'pt-BR', []]);
I18n.register('en', { 'rest.done': 'The team has rested: Fatigue and Health restored.', 'item.longsword': 'Longsword', 'fatigue.tired': '{name} is tired: Fatigue is low.' });
check('registrar inglês acrescenta o idioma', I18n.languages().includes('en'));
eq('trocar para inglês avisa os ouvintes', [I18n.setLanguage('en'), I18n.getLanguage(), changes], [true, 'en', ['en']]);
eq('em inglês: texto traduzido; o que falta cai no português; gênero sem variante usa a base', [I18n.t('rest.done'), I18n.t('rest.watch', { name: 'Ana' }), I18n.tg('fatigue.tired', 'female', { name: 'Ana' })],
  ['The team has rested: Fatigue and Health restored.', 'Ana vigia enquanto a equipe dorme.', 'Ana is tired: Fatigue is low.']);
eq('o nome do item acompanha o idioma na hora (getter do catálogo)', [ItemCatalog.get('longsword').name, ItemCatalog.get('dagger').name], ['Longsword', 'Adaga']);
I18n.setLanguage('pt-BR');
eq('de volta ao português', [ItemCatalog.get('longsword').name, I18n.getLanguage()], ['Espada longa', 'pt-BR']);

// --- Dicionário: toda chave usada no código existe, e não há chave sobrando
function walk(dir, out) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.js')) out.push(p);
  }
  return out;
}
const sources = walk(root, []).filter(p => !p.includes(path.sep + 'i18n' + path.sep));
const used = new Set();
for (const p of sources) {
  const text = fs.readFileSync(p, 'utf8');
  for (const m of text.matchAll(/I18n\.(?:t|tg)\(\s*'([^']+)'/g)) if (!m[1].endsWith('.')) used.add(m[1]);   // prefixos dinâmicos (item., rest.outcome.) têm teste próprio
}
const dictText = fs.readFileSync(path.join(root, 'i18n', 'pt-BR.js'), 'utf8');
const keys = Array.from(dictText.matchAll(/^\s*'([^']+)':/gm)).map(m => m[1]);
const dynamicPrefixes = ['item.', 'rest.outcome.', 'rest.toast.'];
const missing = Array.from(used).filter(k => !I18n.has(k));
eq('toda chave usada no código existe no dicionário em português', missing, []);
const unused = keys.filter(k => !used.has(k) && !k.endsWith('.female') && !k.endsWith('.male') && !dynamicPrefixes.some(p => k.startsWith(p)));
eq('nenhuma chave sobrando no dicionário (nem usada, nem dinâmica)', unused, []);
const variantsWithoutBase = keys.filter(k => /\.(male|female)$/.test(k)).filter(k => !keys.includes(k.replace(/\.(male|female)$/, '')));
eq('toda variante de gênero tem a chave base', variantsWithoutBase, []);
eq('o dicionário tem um nome para cada item do catálogo', ItemCatalog.all().filter(i => !I18n.has('item.' + i.id)).map(i => i.id), []);
eq('as variações dinâmicas existem', ['alert', 'normal', 'surprised'].every(o => I18n.has('rest.outcome.' + o) && I18n.has('rest.toast.' + o)), true);
check('nenhum texto do dicionário mostra rolagem ou dificuldade', keys.every(k => !/rolou|rolagem|contra \{|\bCD\b|\bd20\b/i.test(I18n.t(k))), keys.filter(k => /rolou|rolagem|contra \{|\bCD\b|\bd20\b/i.test(I18n.t(k))).join(','));
check('todo {placeholder} do dicionário é uma palavra simples', keys.every(k => (I18n.t(k).match(/\{[^}]*\}/g) || []).every(ph => /^\{\w+\}$/.test(ph))));

console.log('\nTestes dos idiomas aprovados: ' + passed + ' | falhas: ' + failures.length);
if (failures.length) {
  console.log('\nFALHAS:');
  failures.forEach(f => console.log(' - ' + f));
  process.exit(1);
}
