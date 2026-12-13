/**
 * tests/scroll.test.js
 * Pergaminhos mágicos: quem pode ler (só quem conjura), os três efeitos (curar, vigor, detectar o oculto), o gasto do pergaminho,
 * as mensagens da janela de bolsa e o sorteio. Usa os arquivos reais. Rode:   node tests/scroll.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// detectHiddenOnMap vive em fog.js (que tem muita coisa do mapa): pega só essa função, com o mundo simulado.
const fogSrc = read('world/fog.js');
const detectSrc = fogSrc.slice(fogSrc.indexOf('function detectHiddenOnMap'));
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'items/loot-tables.js', 'items/loot-rules.js',
  'party/character-rules.js', 'party/character-schema.js', 'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js'];
const source = 'const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };\n' +
  'const FOG_UNSEEN = 0; let doors = {}; let itemsOnFloor = []; let fogGrid = []; let minimapDraws = 0; function renderMinimap() { minimapDraws++; }\n' +
  files.map(read).join('\n') + '\n' + detectSrc +
  '\nreturn { PartyState, PartyInventory, ItemCatalog, LootTables, LootRules, I18n, detectHiddenOnMap, world: { setDoors: d => { doors = d; }, setItems: i => { itemsOnFloor = i; }, setFog: f => { fogGrid = f; }, draws: () => minimapDraws } };';
const G = new Function(source)();
const { PartyState, PartyInventory: PI, ItemCatalog, LootTables, LootRules, I18n, world } = G;

let passed = 0;
const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const prog = i => PartyState.getMember(i).character.progress;
const bag = i => prog(i).inventory;
const ids = i => bag(i).map(r => (typeof r === 'string' ? r : r.id));
const maxHp = i => PartyState.getMember(i).derived.maxHp;
const maxFp = i => PartyState.getMember(i).derived.maxFp;
const give = (i, id, n) => { bag(i).push(n > 1 ? { id, count: n } : id); PartyState.touch(); };
const slotOf = (i, id) => bag(i).findIndex(r => (typeof r === 'string' ? r : r.id) === id);
async function fresh() {
  await PartyState.init();
  for (let i = 0; i < 4; i++) prog(i).inventory = [];
  world.setDoors({}); world.setItems([]);
  PartyState.touch();
}
const rng = v => () => v;   // sempre o mesmo resultado: 0 = mínimo dos dados; 0.99 = máximo

(async function () {
  // --- Catálogo
  const defs = ['scroll_healing', 'scroll_vigor', 'scroll_detect'].map(id => ItemCatalog.get(id));
  check('os 3 pergaminhos existem, são de bolsa, empilham até 5 e têm ícone', defs.every(d => d && d.type === 'scroll' && d.slot === 'bag' && d.stackable && d.maxStack === 5 && d.icon === 'assets/items/' + d.id + '.png' && d.effect.kind === 'cast'));
  eq('nomes em português vêm do arquivo de textos', defs.map(d => d.name), ['Pergaminho de Curar Ferimentos', 'Pergaminho de Vigor', 'Pergaminho de Detectar o Oculto']);
  check('nenhum pergaminho é vestível nem de mão', defs.every(d => d.type !== 'weapon' && d.slot === 'bag'));

  // --- Quem conjura: Helga (clériga) e Aelindra (maga) leem; Durgan, Sylvar não
  await fresh();
  PartyState.select(0);
  for (const i of [0, 2]) {
    prog(1).hp = 3; give(i, 'scroll_healing');
    const r = PI.use(i, slotOf(i, 'scroll_healing'), rng(0.99));
    eq('não conjurador (' + i + ') não lê: nada muda e o pergaminho fica', [r.ok, r.reason, ids(i), prog(1).hp], [false, 'cannot_cast', ['scroll_healing'], 3]);
  }
  for (let i = 0; i < 4; i++) {
    const sc = PartyState.getMember(i).derived.spellcasting;
    check('derived.spellcasting coerente com a classe (' + i + ')', (i === 1 || i === 3) ? Boolean(sc) : sc === null);
  }

  // --- Curar Ferimentos: cura o mais ferido da equipe, qualquer um que leia
  await fresh();
  give(1, 'scroll_healing', 2);
  prog(0).hp = maxHp(0) - 4; prog(2).hp = Math.floor(maxHp(2) / 2); prog(3).hp = maxHp(3) - 1;
  const before = prog(2).hp;
  let r = PI.use(1, 0, rng(0.99));
  const modWis = PartyState.getMember(1).derived.abilities.wis.mod;
  eq('cura o mais ferido (Sylvar, posição 2): 1d8 no máximo + modificador do leitor', [r.ok, r.kind, r.targetIndex, r.amount, prog(2).hp], [true, 'hp', 2, Math.min(8 + modWis, maxHp(2) - before), before + r.amount]);
  eq('gasta 1 de 2 pergaminhos', bag(1)[0], { id: 'scroll_healing', count: 1 });
  prog(2).hp = 1;
  r = PI.use(1, 0, rng(0));
  check('dado mínimo: cura pelo menos 1 de Vida, mesmo com modificador negativo', r.ok && r.amount >= 1, JSON.stringify(r));
  eq('o último pergaminho some da bolsa', ids(1), []);
  give(1, 'scroll_healing');
  for (let i = 0; i < 4; i++) prog(i).hp = maxHp(i);
  r = PI.use(1, 0, rng(0.5));
  eq('equipe com Vida cheia: não gasta', [r.ok, r.reason, r.kind, ids(1)], [false, 'already_full', 'hp', ['scroll_healing']]);
  prog(1).hp = maxHp(1) - 1;
  r = PI.use(1, 0, rng(0.99));
  eq('a cura nunca passa da Vida máxima', [r.amount, prog(1).hp === maxHp(1)], [1, true]);

  // --- Vigor: devolve Fadiga a todos os presentes
  await fresh();
  give(3, 'scroll_vigor');
  prog(0).fp = 0; prog(1).fp = maxFp(1) - 2; prog(2).fp = maxFp(2); prog(3).fp = 1;
  const f1 = prog(1).fp, f3 = prog(3).fp;
  r = PI.use(3, 0);
  eq('+5 de Fadiga em quem precisa (no máximo até o limite); quem está cheio não conta', [r.ok, r.kind, r.members, prog(0).fp, prog(1).fp - f1, prog(2).fp, prog(3).fp - f3], [true, 'fp', 3, 5, 2, maxFp(2), 5]);
  eq('o pergaminho se gastou', ids(3), []);
  give(3, 'scroll_vigor');
  for (let i = 0; i < 4; i++) prog(i).fp = maxFp(i);
  r = PI.use(3, 0);
  eq('equipe descansada: não gasta', [r.ok, r.reason, r.kind, ids(3)], [false, 'already_full', 'fp', ['scroll_vigor']]);
  // equipe com vaga vazia (personagem saiu)
  await fresh();
  give(3, 'scroll_vigor');
  PartyState.removeMember(0);
  prog(1).fp = 0;
  r = PI.use(3 - 0, slotOf(3, 'scroll_vigor'));
  check('com uma vaga vazia na equipe, ainda funciona', r.ok === true && r.members >= 1, JSON.stringify(r));

  // --- Detectar o Oculto
  await fresh();
  give(3, 'scroll_detect', 2);
  r = PI.use(3, 0);
  eq('sem nada oculto no mundo simulado (sem fog.js): não gasta', [r.ok, r.reason, r.kind], [false, 'nothing_hidden', 'detect']);
  const N = 6;
  world.setFog(Array.from({ length: N }, () => Array(N).fill(0)));
  const doors = { '1,1': { isSecret: true, discoveredSecret: false }, '2,1': { isSecret: true, discoveredSecret: true }, '3,1': { isSecret: false } };
  world.setDoors(doors);
  const floorItems = [{ x: 4, y: 4, collected: false }, { x: 5, y: 5, collected: true }, { x: 0, y: 0, collected: false }];
  G.world.setItems(floorItems);
  G.world.setFog((() => { const f = Array.from({ length: N }, () => Array(N).fill(0)); f[0][0] = 1; return f; })());
  const found = G.detectHiddenOnMap();
  eq('revela 1 passagem nova e 1 item em casa nunca vista; ignora coletado e casa já vista', [found, doors['1,1'].discoveredSecret, floorItems.map(i => Boolean(i.detected))], [{ passages: 1, items: 1 }, true, [true, false, false]]);
  eq('minimapa redesenhado ao revelar', world.draws(), 1);
  eq('segunda leitura não acha nada novo', G.detectHiddenOnMap(), { passages: 0, items: 0 });
  doors['9,9'] = { isSecret: true, discoveredSecret: false };
  r = PI.use(3, 0);
  eq('lido por quem conjura: revela e gasta 1 de 2', [r.ok, r.kind, r.passages, r.items, bag(3)[0]], [true, 'detect', 1, 0, { id: 'scroll_detect', count: 1 }]);

  // --- Mensagens da janela de bolsa (arquivo real, DOM simulado mínimo)
  const hudSrc = read('party/party-bag-hud.js');
  check('a janela de bolsa lê pergaminhos pelos textos do idioma (nada escrito direto)', ['scroll.heal', 'scroll.vigor', 'scroll.detect', 'scroll.cannot', 'scroll.read.title'].every(k => hudSrc.includes("'" + k + "'")));
  const keys = ['scroll.read.title', 'scroll.cannot', 'scroll.heal', 'scroll.heal.none', 'scroll.vigor', 'scroll.vigor.none', 'scroll.detect', 'scroll.detect.none', 'scroll.failed'];
  check('todos os textos dos pergaminhos existem em pt-BR', keys.every(k => I18n.has(k)));
  const msg = I18n.t('scroll.heal', { name: 'Helga', item: 'X', target: 'Durgan', amount: 3 });
  check('textos preenchem os parâmetros, sem números de dados', msg.includes('Helga') && msg.includes('Durgan') && !msg.includes('{') && !/\dd\d/.test(msg));
  check('nenhum texto de pergaminho cita dados (d4, d8...)', keys.every(k => !/\bd\d+\b|\dd\d/.test(I18n.t(k, { name: 'a', item: 'b', target: 'c', amount: 1 }))));

  // --- Sorteio: pergaminhos entram nos tesouros, e a raridade vem da lista
  eq('raridade: curar e vigor incomuns; detectar raro', ['scroll_healing', 'scroll_vigor', 'scroll_detect'].map(id => LootRules.tierOf(id)), ['uncommon', 'uncommon', 'rare']);
  const all = Object.values(LootTables.TIERS).flat().map(e => e.id);
  check('cada pergaminho aparece uma vez nas tabelas', ['scroll_healing', 'scroll_vigor', 'scroll_detect'].every(id => all.filter(x => x === id).length === 1));
  let seed = 7; const lcg = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  let scrolls = 0, treasures = 0;
  for (let m = 1; m <= 3000; m++) {
    const plan = LootRules.planMap(1 + (m % 6), lcg);
    for (const it of LootRules.rollMapLoot(1 + (m % 6), lcg, plan)) { if (it.kind === 'treasure') { treasures++; if (ItemCatalog.get(it.id).type === 'scroll') scrolls++; } }
  }
  const share = scrolls / treasures;
  check('pergaminhos são uma fatia razoável dos tesouros (5% a 25%)', share > 0.05 && share < 0.25, (share * 100).toFixed(1) + '%');
  console.log('Pergaminhos em ' + (share * 100).toFixed(1) + '% dos tesouros sorteados (' + scrolls + ' de ' + treasures + ').');

  console.log('\nTestes dos pergaminhos aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
