/**
 * tests/party-inventory.test.js
 * Testes das bolsas individuais (PartyInventory): destino de chaves, Mapa e moedas, troca de armas e escudos.
 * Rode com Node, dentro da pasta do projeto:   node tests/party-inventory.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const files = ['core/rng.js', 'i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js'];
const source = 'const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };\n' +
  files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nreturn { player, PartyState, PartyInventory, CharacterSchema, CharacterRules, ItemCatalog };';
const { player, PartyState, PartyInventory: PI, CharacterSchema, CharacterRules, ItemCatalog } = new Function(source)();

// As bolsas iniciais agora trazem arco/besta e munição; estes testes, que miram em outras coisas, começam sem elas.
function stripShooting() { for (let i = 0; i < 4; i++) { const m = PartyState.getMember(i); if (!m) continue; const b = m.character.progress.inventory; for (let k = b.length - 1; k >= 0; k--) if (['longbow', 'shortbow', 'light_crossbow', 'arrow', 'bolt', 'lockpicks'].includes(typeof b[k] === 'string' ? b[k] : b[k].id)) b.splice(k, 1); }
  // a retaguarda começa com arco/besta nas mãos: para os testes de bolsa, volta ao corpo a corpo (as armas antigas saem da bolsa)
  const drop = (list, id) => { const at = list.indexOf(id); if (at >= 0) list.splice(at, 1); };
  const mem = i => PartyState.getMember(i) && PartyState.getMember(i).character.progress;
  if (mem(2)) { drop(mem(2).inventory, 'rapier'); drop(mem(2).inventory, 'dagger'); mem(2).hands.right = 'rapier'; mem(2).hands.left = 'dagger'; }
  if (mem(3)) { drop(mem(3).inventory, 'quarterstaff'); mem(3).hands.right = 'quarterstaff'; mem(3).hands.left = null; } }

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const bag = i => PartyState.getMember(i).character.progress.inventory;
const hands = i => PartyState.getMember(i).character.progress.hands;
const ids = i => bag(i).map(r => (typeof r === 'string' ? r : r.id));
const fill = (i, n) => { while (bag(i).length < n) bag(i).push('dagger'); };
// Equipe sem as rações iniciais, para os testes de bolsa que não são sobre ração.
function stripRations() {
  for (let i = 0; i < 4; i++) PartyState.getMember(i).character.progress.inventory = PartyState.getMember(i).character.progress.inventory.filter(r => r !== 'ration');
  PartyState.touch();
}
async function fresh(selected) {
  await PartyState.init(); stripShooting();
  stripRations();
  PartyState.select(selected === undefined ? 0 : selected);
  player.keys.iron = false; player.keys.gold = false; player.hasEnchantedMap = false; player.coins = 0;
}
const valid = i => CharacterSchema.validate(PartyState.getMember(i).character).ok;

(async function () {
  // Equipe ainda carregando: nada é entregue e o motivo é claro
  eq('sem equipe: chave não é entregue', PI.receive('key_iron').reason, 'no_party');
  eq('sem equipe: moeda não é entregue', PI.receiveCoin().reason, 'no_party');

  // Equipe padrão: 0 Durgan, 1 Helga, 2 Sylvar, 3 Aelindra
  await PartyState.init();
  eq('bolsas iniciais: 1 ração, e arco (ou besta) com 20 de munição para quem tem proficiência', [0, 1, 2, 3].map(i => ids(i)), [['ration', 'longbow', 'arrow'], ['potion_healing', 'ration', 'shortbow', 'arrow'], ['rapier', 'dagger', 'ration', 'arrow', 'lockpicks'], ['quarterstaff', 'dagger', 'ration', 'bolt']]);
  eq('a retaguarda (Sylvar e Aelindra) já começa com a arma de longo alcance nas mãos', [2, 3].map(i => PartyState.getMember(i).character.progress.hands.right), ['shortbow', 'light_crossbow']);
  const shooter = i => { const h = PartyState.getMember(i).character.progress.hands.right; const id = h && ItemCatalog.get(h) && ItemCatalog.get(h).kind === 'ranged' ? h : ids(i).find(x => ItemCatalog.get(x).kind === 'ranged'); return ItemCatalog.get(id); };
  eq('a munição inicial é uma pilha de 20 num só slot', [0, 1, 2, 3].map(i => bag(i).filter(r => r !== 'lockpicks').slice(-1)[0]), [{ id: 'arrow', count: 20 }, { id: 'arrow', count: 20 }, { id: 'arrow', count: 20 }, { id: 'bolt', count: 20 }]);
  eq('cada um sabe usar a arma de disparo que leva (proficiência da classe)', [0, 1, 2, 3].map(i => { const w = shooter(i); const p = PartyState.getMember(i).derived.weaponProficiencies; return p.categories.includes(w.category) || p.specific.includes(w.id); }), [true, true, true, true]);
  eq('a munição combina com a arma (flecha para arco, virote para besta)', [0, 1, 2, 3].map(i => { const b = bag(i).filter(r => r !== 'lockpicks'); return shooter(i).ammoType === b[b.length - 1].id; }), [true, true, true, true]);
  stripShooting();
  eq('a equipe tem 4 rações no total', PI.count('ration'), 4);
  await fresh(0);
  eq('sem as rações iniciais (base dos testes seguintes)', [0, 1, 2, 3].map(i => ids(i)), [[], ['potion_healing'], [], ['dagger']]);

  // --- Chaves e Mapa vão para o selecionado, com a borda branca
  let r = PI.receive('key_iron');
  eq('chave vai para o selecionado (Durgan)', [r.ok, r.memberIndex, ids(0)], [true, 0, ['key_iron']]);
  eq('campo antigo player.keys.iron acompanha', player.keys.iron, true);
  PartyState.select(2);
  r = PI.receive('enchanted_map');
  eq('Mapa vai para o novo selecionado (Sylvar)', [r.memberIndex, ids(2)], [2, ['enchanted_map']]);
  eq('campo antigo player.hasEnchantedMap acompanha', player.hasEnchantedMap, true);
  r = PI.receive('key_gold');
  eq('outra chave também vai para o selecionado', [r.memberIndex, ids(2)], [2, ['enchanted_map', 'key_gold']]);
  check('chaves valem para a equipe: has() olha todas as bolsas', PI.has('key_iron') && PI.has('key_gold') && PI.has('enchanted_map'));
  check('os dados continuam válidos para o esquema', [0, 1, 2, 3].every(valid));

  // --- Bolsa cheia: vai para o próximo da formação com espaço; todas cheias: não entra
  await fresh(3);
  fill(3, PI.BAG_SIZE);
  r = PI.receive('key_iron');
  eq('selecionado cheio: vai para o próximo da formação (posição 0)', [r.ok, r.memberIndex], [true, 0]);
  fill(0, PI.BAG_SIZE); fill(1, PI.BAG_SIZE);
  r = PI.receive('key_gold');
  eq('só a posição 2 tem espaço', [r.ok, r.memberIndex], [true, 2]);
  fill(2, PI.BAG_SIZE);
  r = PI.receive('enchanted_map');
  eq('todas as bolsas cheias: não entra', [r.ok, r.reason], [false, 'bags_full']);
  eq('item desconhecido', PI.receive('lightsaber').reason, 'unknown_item');
  eq('moeda deve usar receiveCoin', PI.receive('gold_coin').reason, 'use_receiveCoin');

  // --- Moedas: a primeira segue a regra; as outras sempre vão para quem já tem a pilha
  await fresh(1);
  r = PI.receiveCoin();
  eq('primeira moeda vai para o selecionado (Helga)', [r.ok, r.memberIndex, PI.coinHolder()], [true, 1, 1]);
  eq('pilha em formato de instância', bag(1).find(x => typeof x === 'object'), { id: 'gold_coin', count: 1 });
  PartyState.select(3);
  r = PI.receiveCoin();
  eq('moeda seguinte vai para o portador, mesmo com outro selecionado', [r.memberIndex, PI.totalCoins(), player.coins], [1, 2, 2]);
  check('a bolsa do selecionado (Aelindra) não ganhou moedas', !ids(3).includes('gold_coin'));
  fill(1, PI.BAG_SIZE);
  r = PI.receiveCoin();
  eq('com a bolsa do portador cheia, a pilha ainda recebe', [r.ok, PI.totalCoins()], [true, 3]);
  eq('passar de 99 é recusado e não altera a pilha', [PI.receiveCoin(97).reason, PI.totalCoins()], ['coin_limit', 3]);
  eq('limite de 99 por pilha', [PI.receiveCoin(96).ok, PI.totalCoins(), PI.receiveCoin().reason, PI.totalCoins()], [true, 99, 'coin_limit', 99]);
  eq('quantidade inválida', [PI.receiveCoin(0).reason, PI.receiveCoin(-1).reason, PI.receiveCoin(1.5).reason], ['bad_amount', 'bad_amount', 'bad_amount']);
  check('os dados continuam válidos (pilha com 99)', [0, 1, 2, 3].every(valid));
  PI.clearCoins();
  eq('zerar as moedas', [PI.totalCoins(), PI.coinHolder(), player.coins], [0, null, 0]);
  r = PI.receiveCoin();
  eq('depois de zerar, a primeira moeda volta a seguir o selecionado', [r.memberIndex], [3]);
  await fresh(0);
  fill(0, PI.BAG_SIZE);
  PartyState.select(0);
  r = PI.receiveCoin();
  eq('primeira moeda com o selecionado cheio vai para o próximo com espaço', [r.ok, r.memberIndex], [true, 1]);
  await fresh(0);
  fill(0, PI.BAG_SIZE); fill(1, PI.BAG_SIZE); fill(2, PI.BAG_SIZE); fill(3, PI.BAG_SIZE);
  eq('primeira moeda com todas as bolsas cheias', PI.receiveCoin().reason, 'bags_full');

  // --- Consumir (chave usada na fechadura) e limpar o que é do mapa
  await fresh(0);
  PI.receive('key_iron'); PI.receiveCoin(); PI.receive('enchanted_map');
  check('consumir remove só uma unidade', PI.consume('key_iron') === true && !PI.has('key_iron'));
  eq('campo antigo player.keys.iron volta a falso', player.keys.iron, false);
  eq('consumir o que não existe', PI.consume('key_iron'), false);
  PI.receive('key_gold');
  PI.clearMapBound();
  eq('trocar de mapa: chaves e Mapa somem; moedas e armas ficam', [PI.has('key_gold'), PI.has('enchanted_map'), PI.totalCoins(), ids(1), player.hasEnchantedMap], [false, false, 1, ['potion_healing'], false]);
  PI.receiveCoin(); PI.consume('gold_coin');
  eq('consumir uma moeda reduz a pilha', PI.totalCoins(), 1);
  PI.consume('gold_coin');
  eq('a última moeda some e a pilha deixa de existir', [PI.totalCoins(), PI.coinHolder()], [0, null]);

  // --- Trocar de arma e escudo (bolsa -> mão)
  await fresh(2); // Sylvar: rapieira na direita, adaga na esquerda, couro
  PI.receive('longsword'); PI.receive('shield');
  eq('bolsa da Sylvar antes', ids(2), ['longsword', 'shield']);
  r = PI.equip(2, 0, 'right');
  eq('espada longa vai para a mão direita; a rapieira ocupa o lugar dela na bolsa', [r.ok, r.replaced, hands(2).right, ids(2)], [true, ['rapier'], 'longsword', ['rapier', 'shield']]);
  r = PI.equip(2, 1);
  eq('escudo vai para a mão esquerda por padrão; a adaga volta à bolsa', [r.ok, hands(2).left, ids(2)], [true, 'shield', ['rapier', 'dagger']]);
  const ac = CharacterRules.derive(PartyState.getMember(2).character).armorClass;
  eq('Classe de Armadura com escudo (couro 11 + DES 3 + escudo 2)', ac, 16);
  check('dados continuam válidos após as trocas', valid(2));
  PI.receive('greatsword');
  const gsAt = bag(2).length - 1;
  r = PI.equip(2, gsAt);
  eq('arma de duas mãos: esvazia a esquerda e devolve as duas armas antigas', [r.ok, hands(2).right, hands(2).left, ids(2).sort()], [true, 'greatsword', null, ['dagger', 'longsword', 'rapier', 'shield'].sort()]);
  PI.receive('mace');
  const maceAt = bag(2).length - 1;
  r = PI.equip(2, maceAt, 'left');
  eq('arma de uma mão com a de duas mãos equipada: a grande volta à bolsa', [r.ok, hands(2).right, hands(2).left, ids(2).includes('greatsword')], [true, null, 'mace', true]);
  check('dados continuam válidos após a arma de duas mãos', valid(2));

  // --- Falta de espaço cancela tudo (sem alterar nada)
  await fresh(2);
  PI.receive('greatsword');
  const snapshot = JSON.stringify(PartyState.getMember(2).character.progress);
  fill(2, PI.BAG_SIZE);
  const full = JSON.stringify(PartyState.getMember(2).character.progress);
  r = PI.equip(2, ids(2).indexOf('greatsword'));
  eq('duas mãos ocupadas e bolsa cheia: cancela', [r.ok, r.reason], [false, 'bag_full']);
  eq('nada foi alterado no cancelamento', JSON.stringify(PartyState.getMember(2).character.progress), full);
  check('o teste de cancelamento partiu de um estado real', snapshot !== full);

  // --- Entradas inválidas e guardar na bolsa
  await fresh(0);
  PI.receive('key_iron'); PI.receive('potion_healing');
  eq('chave não se equipa', PI.equip(0, 0).reason, 'not_equippable');
  eq('poção não se equipa (será bebida)', PI.equip(0, 1).reason, 'not_equippable');
  eq('posição inválida da bolsa', [PI.equip(0, 9).reason, PI.equip(0, -1).reason, PI.equip(0, 1.5).reason], ['bad_slot', 'bad_slot', 'bad_slot']);
  PI.receive('shield');
  eq('mão inválida', PI.equip(0, 2, 'middle').reason, 'bad_hand');
  eq('personagem inexistente', [PI.equip(7, 0).reason, PI.unequip(7, 'right').reason], ['no_member', 'no_member']);
  r = PI.unequip(0, 'right');
  eq('guardar o montante na bolsa', [r.ok, hands(0).right, ids(0).includes('greatsword')], [true, null, true]);
  eq('mão vazia', PI.unequip(0, 'left').reason, 'empty_hand');
  eq('mão inválida ao guardar', PI.unequip(0, 'both').reason, 'bad_hand');
  fill(0, PI.BAG_SIZE);
  PI.equip(0, ids(0).indexOf('shield'), 'left');
  fill(0, PI.BAG_SIZE);
  eq('bolsa cheia: não guarda', PI.unequip(0, 'left').reason, 'bag_full');

  // --- Instâncias com durabilidade passam pela troca e continuam válidas
  await fresh(0);
  bag(0).push({ id: 'longsword', durability: 12 });
  r = PI.equip(0, bag(0).length - 1, 'right');
  eq('a instância com durabilidade vai para a mão e o montante volta', [r.ok, hands(0).right, ids(0).includes('greatsword')], [true, { id: 'longsword', durability: 12 }, true]);
  check('dados válidos com a instância na mão', valid(0));
  eq('o ícone do HUD reconhece a instância', ItemCatalog.resolve(hands(0).right).id, 'longsword');

  // --- Vestir armaduras e peças (silhueta)
  await fresh(2);   // Sylvar: DES +3, couro (CA 14), sem proficiência em armadura pesada, FOR 8
  const armorOf = i => PartyState.getMember(i).derived.armorClass;
  const eqp = i => PartyState.getMember(i).character.progress.equipment;
  PI.receive('chain_mail'); PI.receive('iron_helm'); PI.receive('copper_ring'); PI.receive('copper_ring');
  eq('Classe de Armadura inicial da Sylvar', armorOf(2), 14);
  r = PI.equip(2, ids(2).indexOf('chain_mail'));
  eq('cota de malha: vai para o tronco; o couro ocupa o lugar dela na bolsa', [r.ok, r.slot, r.replaced, eqp(2).torso, ids(2)], [true, 'torso', 'leather', 'chain_mail', ['leather', 'iron_helm', 'copper_ring', 'copper_ring']]);
  eq('a Classe de Armadura é recalculada ao vestir (armadura pesada ignora a DES)', armorOf(2), 16);
  const d2 = PartyState.getMember(2).derived;
  eq('sem proficiência em armadura pesada: penalidades, deslocamento menor (FOR 8 < 13) e Furtividade com desvantagem', [d2.armorPenalty.penalized, d2.speed, d2.armorPenalty.stealthDisadvantage], [true, 20, true]);
  r = PI.equipBody(2, ids(2).indexOf('iron_helm'));
  eq('elmo vai para a cabeça e sai da bolsa; +1 de CA (reforçado)', [r.slot, eqp(2).head, ids(2), armorOf(2)], ['head', 'iron_helm', ['leather', 'copper_ring', 'copper_ring'], 17]);
  r = PI.equip(2, ids(2).indexOf('copper_ring'));
  eq('o primeiro anel vai para o anel direito', [r.slot, eqp(2).ringRight, eqp(2).ringLeft], ['ringRight', 'copper_ring', null]);
  r = PI.equip(2, ids(2).indexOf('copper_ring'));
  eq('o segundo anel vai para o esquerdo', [r.slot, eqp(2).ringLeft], ['ringLeft', 'copper_ring']);
  PI.receive('copper_ring');
  r = PI.equipBody(2, ids(2).indexOf('copper_ring'), 'ringRight');
  eq('com os dois anéis ocupados, o slot informado é trocado e o anel antigo volta para a bolsa', [r.slot, r.replaced, ids(2).includes('copper_ring')], ['ringRight', 'copper_ring', true]);
  check('os dados continuam válidos com as peças vestidas', valid(2));
  eq('peça fora de lugar ou item que não é de corpo', [PI.equipBody(2, ids(2).indexOf('leather'), 'x').ok, (PI.receive('dagger'), PI.equipBody(2, ids(2).indexOf('dagger')).reason), PI.equipBody(2, 99).reason, PI.equipBody(7, 0).reason], [true, 'not_equippable', 'bad_slot', 'no_member']);
  r = PI.unequipBody(2, 'head');
  eq('tirar o elmo: volta para a bolsa e a CA cai', [r.ok, eqp(2).head, ids(2).includes('iron_helm'), armorOf(2) < 17], [true, null, true, true]);
  eq('tirar de slot vazio, slot inválido e personagem inexistente', [PI.unequipBody(2, 'head').reason, PI.unequipBody(2, 'wrist').reason, PI.unequipBody(7, 'head').reason], ['empty_slot', 'bad_slot', 'no_member']);
  while (bag(2).length < 20) bag(2).push('dagger');
  const snap = JSON.stringify(PartyState.getMember(2).character.progress);
  eq('bolsa cheia: não tira nada e não altera nada', [PI.unequipBody(2, 'torso').reason, JSON.stringify(PartyState.getMember(2).character.progress) === snap], ['bag_full', true]);

  // --- Poções e comida
  await fresh(1);   // Helga: poção de cura na bolsa; Vida 12 e Fadiga 16
  const prog = i => PartyState.getMember(i).character.progress;
  eq('dados: no mínimo, no máximo e entrada inválida', [PI.rollDice('2d4', () => 0), PI.rollDice('2d4', () => 0.999), PI.rollDice('1d20', () => 0.5), PI.rollDice('xx', () => 0)], [2, 8, 11, 0]);
  r = PI.use(1, 0);
  eq('Vida cheia: a poção não é gasta', [r.ok, r.reason, r.kind, ids(1)], [false, 'already_full', 'hp', ['potion_healing']]);
  prog(1).hp = 3;
  r = PI.use(1, 0, () => 0);
  eq('poção de cura com os dados no mínimo (2 + 2 = 4): Vida sobe e a poção some', [r.ok, r.kind, r.amount, prog(1).hp, ids(1)], [true, 'hp', 4, 7, []]);
  bag(1).push('potion_healing'); prog(1).hp = 3;
  r = PI.use(1, 0, () => 0.999);
  eq('cura limitada ao que falta (10 rolados, só cabem 9)', [r.amount, prog(1).hp], [9, 12]);
  bag(1).push('potion_healing'); prog(1).hp = 1;
  const heals = []; for (let i = 0; i < 300; i++) { bag(1).splice(0, 1, 'potion_healing'); prog(1).hp = 1; heals.push(PI.use(1, 0).amount); }
  eq('com dados de verdade: sempre de 4 a 10 (2d4 + 2)', [Math.min(...heals) >= 4, Math.max(...heals) <= 10, new Set(heals).size > 3], [true, true, true]);
  bag(1).length = 0; prog(1).fp = 2;
  PI.receive('ration'); PI.receive('potion_vigor');
  r = PI.use(1, 0);
  eq('ração: +6 de Fadiga', [r.ok, r.kind, r.amount, prog(1).fp, ids(1)], [true, 'fp', 6, 8, ['potion_vigor']]);
  r = PI.use(1, 0);
  eq('poção de vigor: +10, limitada ao que falta (16 − 8 = 8)', [r.amount, prog(1).fp, ids(1)], [8, 16, []]);
  PI.receive('ration');
  eq('Fadiga cheia: a ração não é gasta', [PI.use(1, 0).reason, PI.use(1, 0).kind, ids(1)], ['already_full', 'fp', ['ration']]);
  const wBefore = PartyState.getMember(1).derived.load.weight;
  prog(1).fp = 1; PI.use(1, 0);
  eq('comer a ração diminui a carga em 2 lb (a ficha é recalculada)', [wBefore - PartyState.getMember(1).derived.load.weight], [2]);
  PI.receive('dagger');
  eq('item sem efeito, posição inválida e personagem inexistente', [PI.use(1, 0).reason, PI.use(1, 5).reason, PI.use(1, -1).reason, PI.use(1, 0.5).reason, PI.use(9, 0).reason], ['not_usable', 'bad_slot', 'bad_slot', 'bad_slot', 'no_member']);
  check('os dados continuam válidos depois de usar itens', valid(1));

  // --- Avisos à interface
  await fresh(0);
  // --- Passar item de um personagem para outro (transfer)
  await fresh(0);
  PI.receive('scroll_healing');
  let t = PI.transfer(0, 0, 3);
  eq('passa o pergaminho do Durgan para a Aelindra', [t.ok, t.moved, t.partial, ids(0), ids(3).includes('scroll_healing')], [true, 1, false, [], true]);
  check('as bolsas continuam válidas', valid(0) && valid(3));
  eq('mesmo personagem: recusa', PI.transfer(3, 0, 3).reason, 'same_member');
  eq('personagem inexistente: recusa', [PI.transfer(0, 0, 3).reason, PI.transfer(9, 0, 3).reason, PI.transfer(0, 0, 9).reason], ['bad_slot', 'no_member', 'no_member']);
  eq('slot inválido: recusa', PI.transfer(3, 50, 0).reason, 'bad_slot');
  // pilhas se juntam
  await fresh(0);
  bag(0).push({ id: 'potion_healing', count: 3 }); bag(1).push({ id: 'potion_healing', count: 1 });
  const hb = bag(1).length;
  t = PI.transfer(0, 0, 1);
  eq('pilha se junta à do destino', [t.ok, t.moved, bag(0).length, bag(1).filter(r => r.id === 'potion_healing' || r === 'potion_healing').length], [true, 3, 0, 2]);
  const stack = bag(1).filter(r => (typeof r === 'string' ? r : r.id) === 'potion_healing').map(r => (typeof r === 'string' ? 1 : r.count));
  eq('o total de poções se conserva (1 da Helga + 1 + 3 = 5)', stack.reduce((a, b) => a + b, 0), 5);
  // pilha parcial: destino com 4 de 5
  await fresh(0);
  bag(0).push({ id: 'ration', count: 3 });
  bag(1).splice(0, bag(1).length); bag(1).push({ id: 'ration', count: 4 });
  fill(1, PI.BAG_SIZE - 0);   // bolsa cheia de adagas depois da pilha
  while (bag(1).length > PI.BAG_SIZE) bag(1).pop();
  t = PI.transfer(0, 0, 1);
  eq('destino cheio e pilha quase cheia: passa só 1 (parcial) e fica com 2', [t.ok, t.moved, t.left, t.partial, bag(0)[0], bag(1)[0]], [true, 1, 2, true, { id: 'ration', count: 2 }, { id: 'ration', count: 5 }]);
  t = PI.transfer(0, 0, 1);
  eq('pilha do destino cheia e sem slot: recusa e nada muda', [t.ok, t.reason, bag(0)[0], bag(1)[0]], [false, 'bag_full', { id: 'ration', count: 2 }, { id: 'ration', count: 5 }]);
  // bolsa cheia sem pilha
  await fresh(0);
  PI.receive('key_iron'); fill(2, PI.BAG_SIZE);
  t = PI.transfer(0, 0, 2);
  eq('destino sem espaço: recusa e a chave fica', [t.reason, ids(0)], ['bag_full', ['key_iron']]);
  // arma mantém a durabilidade; moeda não passa; mapa e chaves passam e a lista antiga acompanha
  await fresh(0);
  bag(0).push({ id: 'longsword', durability: 33 });
  t = PI.transfer(0, 0, 2);
  eq('arma passa com a durabilidade', [t.ok, bag(2)[bag(2).length - 1]], [true, { id: 'longsword', durability: 33 }]);
  PI.receiveCoin(); PI.receiveCoin();
  const holder = PI.coinHolder();
  const dest = holder === 1 ? 2 : 1;
  t = PI.transfer(holder, bag(holder).findIndex(r => r && r.id === 'gold_coin'), dest);
  eq('a pilha de moedas passa inteira e o destino vira o portador', [t.ok, t.moved, PI.coinHolder(), PI.totalCoins(), ids(holder).includes('gold_coin'), player.coins], [true, 2, dest, 2, false, 2]);
  PartyState.select(holder);
  r = PI.receiveCoin();
  eq('as próximas moedas vão para o novo portador, mesmo com outro selecionado', [r.memberIndex, PI.totalCoins(), bag(dest).find(x => x && x.id === 'gold_coin').count], [dest, 3, 3]);
  fill(holder, PI.BAG_SIZE);
  t = PI.transfer(dest, bag(dest).findIndex(x => x && x.id === 'gold_coin'), holder);
  eq('destino com a bolsa cheia: a pilha de moedas não passa e fica onde estava', [t.ok, t.reason, PI.coinHolder(), PI.totalCoins()], [false, 'bag_full', dest, 3]);
  await fresh(0);
  PI.receive('enchanted_map'); PI.receive('key_gold');
  t = PI.transfer(0, 0, 1); PI.transfer(0, 0, 1);
  eq('Mapa e chave passam; o jogo continua achando os dois (player.* sincronizado)', [ids(1).includes('enchanted_map'), ids(1).includes('key_gold'), player.hasEnchantedMap, player.keys.gold, PI.has('key_gold')], [true, true, true, true, true]);
  // avisa a interface
  await fresh(0); PI.receive('dagger');
  let ping = 0; PartyState.onChange(() => { ping++; });
  PI.transfer(0, 0, 1);
  eq('a interface é avisada uma vez', ping, 1);

  let notified = 0;
  PartyState.onChange(() => { notified++; });
  PI.receive('key_iron'); PI.receiveCoin(); PI.consume('key_iron'); PI.clearMapBound(); PI.clearCoins();
  eq('cada alteração avisa a interface', notified, 5);

  console.log('\nTestes das bolsas aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) {
    console.log('\nFALHAS:');
    failures.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }
})();
