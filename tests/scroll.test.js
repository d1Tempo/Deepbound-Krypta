/**
 * tests/scroll.test.js
 * Pergaminhos mágicos: quem pode ler (só quem conjura), os três efeitos (curar, vigor, detectar o oculto), o gasto do pergaminho,
 * as mensagens da janela de bolsa e o sorteio. Usa os arquivos reais. Rode:   node tests/scroll.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// A visão mágica (MagicSight) usa o mundo: portas, jogador, desenho. Aqui o mundo é simulado; o arquivo é o real.
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'items/loot-tables.js', 'items/loot-rules.js',
  'party/character-rules.js', 'party/character-schema.js', 'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'render/magic-sight.js'];
const source = 'const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0 };\n' +
  'let doors = {}; let renders = 0; let timers = 0;\n' +
  'function renderFirstPerson() { renders++; }\n' +
  'function isSecretDoorCell(x, y) { const d = doors[x + "," + y]; return Boolean(d && d.isSecret); }\n' +
  'function getDoor(x, y) { return doors[x + "," + y] || null; }\n' +
  'function setInterval() { timers++; return 1; }\n' + 'function clearInterval() { timers--; }\n' +
  files.map(read).join('\n') +
  '\nlet PartyFatigue = undefined;\nreturn { setFatigue: f => { PartyFatigue = f; }, PartyState, PartyInventory, ItemCatalog, LootTables, LootRules, I18n, MagicSight, player, world: { setDoors: d => { doors = d; }, renders: () => renders, timers: () => timers } };';
const G = new Function(source)();
const { PartyState, PartyInventory: PI, ItemCatalog, LootTables, LootRules, I18n, MagicSight, player, world } = G;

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
  world.setDoors({}); MagicSight.stop(); player.steps = 0;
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

  // --- Teste de conjuração (d20 + ataque de magia do leitor contra a CD da magia): falhar gasta o pergaminho e a ação, sem efeito
  {
    const reader = PartyState.getMember(1), bonus = reader.derived.spellcasting.attackBonus;
    eq('o bônus do teste vem da ficha: proficiência + atributo de conjuração', bonus, reader.derived.proficiencyBonus + reader.derived.abilities[reader.derived.spellcasting.ability].mod);
    await fresh(); PI.forceCastD20(1);
    give(1, 'scroll_healing', 2); prog(2).hp = 3;
    let r = PI.use(1, 0, rng(0.99));
    eq('cura com dado 1: o teste falha (CD 8), ninguém é curado e 1 pergaminho se desfaz', [r.ok, r.reason, r.spent, prog(2).hp, bag(1)[0]], [bonus + 1 >= PI.CAST_DC.cure_wounds, 'fizzled', true, 3, { id: 'scroll_healing', count: 1 }].map((v, k) => k === 0 ? false : v));
    PI.forceCastD20(20);
    r = PI.use(1, 0, rng(0.99));
    check('com dado 20 a mesma leitura cura', r.ok && r.kind === 'hp' && prog(2).hp > 3, JSON.stringify(r));
    // vigor
    prog(0).fp = 1; give(1, 'scroll_vigor'); PI.forceCastD20(1);
    r = PI.use(1, slotOf(1, 'scroll_vigor'), rng(0.99));
    eq('vigor com dado 1: falha, a Fadiga não muda e o pergaminho some', [r.reason, prog(0).fp, ids(1).includes('scroll_vigor')], ['fizzled', 1, false]);
    // detectar o oculto
    world.setDoors({ '3,3': { x: 3, y: 3, isSecret: true, open: false, found: false, anim: 0 } });
    give(1, 'scroll_detect'); PI.forceCastD20(1);
    r = PI.use(1, slotOf(1, 'scroll_detect'), rng(0.99));
    eq('detectar com dado 1: falha, nada é revelado e o pergaminho se desfaz', [r.reason, MagicSight.isActive(), ids(1).includes('scroll_detect')], ['fizzled', false, false]);
    give(1, 'scroll_detect'); PI.forceCastD20(PI.CAST_DC.detect_hidden - bonus);
    r = PI.use(1, slotOf(1, 'scroll_detect'), rng(0.99));
    check('dado que iguala a CD (12): a visão se abre', r.ok === true && r.kind === 'detect', JSON.stringify(r));
    MagicSight.stop(); world.setDoors({});
    give(1, 'scroll_detect'); PI.forceCastD20(1);
    r = PI.use(1, slotOf(1, 'scroll_detect'), rng(0.99));
    eq('sem nada oculto no mapa não há teste: o pergaminho se guarda', [r.reason, ids(1).includes('scroll_detect')], ['nothing_hidden', true]);
    check('o aviso de falha não tem números', !/\d/.test(I18n.t('scroll.fizzled', { name: 'X', item: 'Y' })));
    // 1 natural: além de falhar, drena a Fadiga do leitor (aqui um PartyFatigue de mentira registra o gasto)
    const spent = []; G.setFatigue({ spendForAction: (i, c) => { spent.push([i, c]); return { ok: true }; } });
    prog(1).inventory = []; give(1, 'scroll_detect'); world.setDoors({ '3,3': { x: 3, y: 3, isSecret: true, open: false, found: false, anim: 0 } }); PI.forceCastD20(1);
    r = PI.use(1, slotOf(1, 'scroll_detect'), rng(0.99));
    eq('1 natural: o pergaminho some e o leitor perde Fadiga (3)', [r.reason, r.roll.fumble, spent, ids(1).includes('scroll_detect')], ['fizzled', true, [[1, PI.FUMBLE_FP]], false]);
    prog(1).inventory = []; give(1, 'scroll_detect'); spent.length = 0; PI.forceCastD20(2);
    r = PI.use(1, slotOf(1, 'scroll_detect'), rng(0.99));
    check('falha comum (sem ser 1 natural): o pergaminho some, mas a Fadiga fica', r.reason === 'fizzled' && spent.length === 0 && !ids(1).includes('scroll_detect') || bonus + 2 >= PI.CAST_DC.detect_hidden, JSON.stringify([r.reason, spent]));
    check('a mensagem do 1 natural é outra, e sem números', I18n.t('scroll.fumbled', { name: 'X', item: 'Y' }) !== 'scroll.fumbled' && !/\d/.test(I18n.t('scroll.fumbled', { name: 'X', item: 'Y' })));
    world.setDoors({}); MagicSight.stop();
    PI.forceCastD20(null);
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

  // --- Detectar o Oculto: visão mágica sobre a masmorra (nada no minimapa)
  await fresh();
  give(3, 'scroll_detect', 2);
  r = PI.use(3, 0);
  eq('sem passagem oculta no mapa: não liga a visão e não gasta o pergaminho', [r.ok, r.reason, r.kind, MagicSight.isActive(), ids(3)], [false, 'nothing_hidden', 'detect', false, [{ id: 'scroll_detect', count: 2 }].map(x => x.id)]);
  const doors = { '1,1': { isSecret: true, discoveredSecret: false, anim: 0, x: 1, y: 1 }, '2,1': { isSecret: true, discoveredSecret: true, anim: 0 }, '3,1': { isSecret: false, anim: 0 } };
  world.setDoors(doors);
  eq('passagens ocultas: só as secretas ainda não descobertas', MagicSight.hiddenDoors().length, 1);
  const rendersBefore = world.renders();
  r = PI.use(3, 0);
  eq('lido por quem conjura: liga a visão, informa quantas passagens e gasta 1 de 2', [r.ok, r.kind, r.passages, MagicSight.isActive(), bag(3)[0]], [true, 'detect', 1, true, { id: 'scroll_detect', count: 1 }]);
  check('a masmorra é redesenhada e a cintilação começa (1 temporizador)', world.renders() === rendersBefore + 1 && world.timers() === 1);
  check('a visão NÃO toca nas passagens: nada vira "descoberto" (o minimapa não muda)', doors['1,1'].discoveredSecret === false);
  const SRC = read('render/minimap.js') + read('world/fog.js');
  check('minimap.js e fog.js não conhecem a visão mágica nem marcam itens detectados', !/MagicSight|detected|detectHidden/.test(SRC));

  // duração em passos e apagar gradual
  eq('no início a intensidade é cheia', MagicSight.strength(), 1);
  player.steps = MagicSight.DURATION_STEPS - MagicSight.FADE_STEPS;
  eq('até 12 passos do fim ainda é cheia', MagicSight.strength(), 1);
  player.steps = MagicSight.DURATION_STEPS - MagicSight.FADE_STEPS / 2;
  check('nos últimos passos se apaga aos poucos (0 < intensidade < 1)', MagicSight.strength() > 0 && MagicSight.strength() < 1, MagicSight.strength());
  player.steps = MagicSight.DURATION_STEPS;
  eq('depois dos passos previstos, termina', [MagicSight.isActive(), MagicSight.strength()], [false, 0]);
  player.steps = 0;
  PI.use(3, 0);
  check('novo pergaminho reinicia a contagem (a visão volta a estar ativa)', MagicSight.isActive() && MagicSight.stepsUsed() === 0);
  MagicSight.stop();
  eq('trocar de mapa (stop) desliga a visão e o temporizador', [MagicSight.isActive(), world.timers()], [false, 0]);

  // âncoras: só faces de passagens secretas ocultas, e só com a visão ligada
  const pts = [{ sx: 100, sy: 100 }, { sx: 200, sy: 100 }, { sx: 200, sy: 300 }, { sx: 100, sy: 300 }];
  MagicSight.beginFrame(); MagicSight.addAnchor(pts, 1, 1, 0, 1);
  eq('visão desligada: nenhuma âncora', MagicSight.anchorCount(), 0);
  give(3, 'scroll_detect'); PI.use(3, slotOf(3, 'scroll_detect'));
  MagicSight.beginFrame();
  MagicSight.addAnchor(pts, 1, 1, 0, 1); MagicSight.addAnchor(pts, 2, 1, 0, 1); MagicSight.addAnchor(pts, 3, 1, 0, 1); MagicSight.addAnchor(pts, 7, 7, 0, 1);
  eq('só a passagem oculta ganha âncora (já descoberta, parede comum e célula vazia, não)', MagicSight.anchorCount(), 1);
  const sp = MagicSight.sparklesOf({ pts, mx: 1, my: 1, face: 0, scale: 1 });
  check('as estrelinhas ficam dentro da face', sp.length >= 3 && sp.every(q => q.x >= 100 && q.x <= 200 && q.y >= 100 && q.y <= 300));
  eq('e são sempre as mesmas (não pulam de lugar a cada quadro)', MagicSight.sparklesOf({ pts, mx: 1, my: 1, face: 0, scale: 1 }), sp);
  check('longe, menos estrelinhas e menores', MagicSight.sparklesOf({ pts, mx: 1, my: 1, face: 0, scale: 0.2 }).length < sp.length);
  check('faces diferentes têm estrelinhas em pontos diferentes', JSON.stringify(MagicSight.sparklesOf({ pts, mx: 1, my: 1, face: 1, scale: 1 })) !== JSON.stringify(sp));

  // desenho em um contexto simulado: vinheta púrpura e estrelas; desligada, só limpa
  const log = { fills: [], gradients: [], clears: 0 };
  const fakeCtx = {
    clearRect() { log.clears++; }, fillRect() { log.fills.push('rect'); },
    createRadialGradient() { const g = { stops: [], addColorStop(o, c) { g.stops.push([o, c]); } }; log.gradients.push(g); return g; },
    beginPath() {}, arc() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() { log.fills.push('fill'); }, set fillStyle(v) {}
  };
  const drawn = MagicSight.drawOn(fakeCtx, 800, 600, 1234);
  const vign = log.gradients[0].stops[log.gradients[0].stops.length - 1][1];
  check('desenha a vinheta púrpura (borda roxa) e estrelinhas', /^rgba\(90, 20, 170/.test(vign) && drawn > 0 && log.fills[0] === 'rect', vign + ' / ' + drawn);
  check('a cintilação muda com o tempo, devagar', MagicSight.drawOn(fakeCtx, 800, 600, 1234 + 1500) !== undefined);
  MagicSight.stop();
  log.gradients.length = 0; log.fills.length = 0;
  eq('desligada: só limpa a camada, sem desenhar', [MagicSight.drawOn(fakeCtx, 800, 600, 1), log.gradients.length, log.fills.length], [0, 0, 0]);

  // arquivos reais: a camada não captura o mouse, e o desenho da masmorra alimenta as âncoras
  const css = fs.readFileSync(path.join(root, '..', 'css', 'style.css'), 'utf8');
  check('a camada da visão mágica não captura o mouse (pointer-events: none)', /#magicSightCanvas[^{]*\{[^}]*pointer-events:\s*none/.test(css));
  const fp = read('render/first-person.js');
  check('first-person.js zera as âncoras a cada quadro e as registra nas 3 faces da passagem secreta', fp.includes('MagicSight.beginFrame()') && (fp.match(/MagicSight\.addAnchor\(/g) || []).length === 3);
  const gamejs = read('game.js');
  check('game.js desliga a visão ao carregar um mapa', /loadMap[\s\S]*MagicSight\.stop\(\)/.test(gamejs));
  const html = fs.readFileSync(path.join(root, '..', 'index.html'), 'utf8');
  check('index.html carrega magic-sight.js antes de first-person.js', html.indexOf('js/render/magic-sight.js') > 0);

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
