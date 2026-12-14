/**
 * tests/morte.test.js
 * Morte de personagem: quem chega a 0 de Vida sai da equipe e deixa a vaga vazia (PartyDeath), a bolsa vai para os vivos, o último não sai
 * (é a derrota), o veneno também mata em combate, e a vaga pode ser ocupada por outro membro. Usa os arquivos reais.
 * Rode:   node tests/morte.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const files = ['core/rng.js', 'i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-death.js', 'party/poison.js'];
const source = 'const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0 };\nconst toasts = []; function showToast(m, k) { toasts.push({ m, k }); }\n' +
  files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nreturn { player, toasts, PartyState, PartyInventory, PartyDeath, Poison, I18n };';
const { PartyState, PartyInventory: PI, PartyDeath, Poison, toasts, I18n } = new Function(source)();
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const prog = i => PartyState.getMember(i).character.progress;
const first = i => PartyState.getMember(i) ? PartyState.getMember(i).character.identity.name.split(' ')[0] : null;
const idsOf = i => prog(i).inventory.map(r => (typeof r === 'string' ? r : r.id));

(async () => {
  await PartyState.init(); PartyDeath.reset();
  eq('equipe inicial', [0, 1, 2, 3].map(first), ['Durgan', 'Helga', 'Sylvar', 'Aelindra']);

  // chaves, Mapa e moedas do morto passam para os vivos
  prog(2).inventory.push('key_iron', 'enchanted_map', { id: 'gold_coin', count: 7 });
  const sylvarItems = PartyDeath.belongings(PartyState.getMember(2)).length;
  PartyState.select(0);
  const r = PartyDeath.kill(2);
  eq('o ladino morre: vaga 2 vazia, a seleção segue na Durgan', [r.ok, r.name.split(' ')[0], PartyState.getMember(2), PartyState.getSelectedIndex()], [true, 'Sylvar', null, 0]);
  check('as chaves, o Mapa e as moedas dele passam para os sobreviventes', PI.has('key_iron') && PI.has('enchanted_map') && PI.totalCoins() === 7 && r.lost === 0 && r.passed === sylvarItems, JSON.stringify(r));
  check('o aviso de morte não tem números', toasts.some(t => /Sylvar Ventofino morreu/.test(t.m)) && !toasts.some(t => /\d/.test(t.m)));
  eq('a lista dos mortos guarda quem foi', PartyDeath.list().map(x => [x.name, x.class]), [['Sylvar Ventofino', 'rogue']]);

  // quem morre não entra mais em contas: descanso e vigília usam só os vivos (3 presentes)
  eq('3 vivos na equipe', PartyState.getMembers().filter(Boolean).length, 3);

  // mover alguém para a vaga vazia
  check('um sobrevivente pode ir para a vaga vazia', PartyState.swap(3, 2) === true && first(2) === 'Aelindra' && PartyState.getMember(3) === null);

  // bolsa cheia dos vivos: o que não cabe se perde (e avisa)
  for (const i of [0, 1, 2]) while (prog(i).inventory.length < 20) prog(i).inventory.push('ration');
  PartyState.touch();
  const full = PartyDeath.kill(1);
  check('com as bolsas cheias o que o morto levava fica para trás, e avisa', full.ok && full.lost > 0 && toasts.some(t => /ficou para trás/.test(t.m)), JSON.stringify(full));

  // o último não sai: fica caído (derrota)
  PartyDeath.reset(); await PartyState.init();
  PartyState.removeMember(3); PartyState.removeMember(2); PartyState.removeMember(1);
  eq('com um só personagem, a morte dele não o tira da equipe', [PartyDeath.kill(0).reason, first(0)], ['last', 'Durgan']);

  // veneno em combate mata (a mensagem e a saída da equipe), e o último segue só caído
  await PartyState.init(); PartyDeath.reset();
  prog(1).hp = 1; Poison.apply(1);
  const t = Poison.combatTick(1);
  eq('o veneno derruba e mata: a Helga sai da equipe', [t.down, PartyState.getMember(1), PartyDeath.list().map(x => x.name.split(' ')[0])], [true, null, ['Helga']]);

  // dois mortos seguidos e as vagas
  PartyDeath.kill(0);
  eq('2 vagas vazias, 2 vivos', [PartyState.getMembers().filter(Boolean).length, PartyState.getMembers().map(m => m ? 1 : 0)], [2, [0, 0, 1, 1]]);

  // arquivos: Turns usa PartyDeath, HUD, index.html e textos
  const turns = fs.readFileSync(path.join(root, 'combat/turns.js'), 'utf8');
  check('Turns mata o personagem que chega a 0 de Vida', /PartyDeath\.kill\(index\)/.test(turns));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  check('index.html carrega party-death.js antes do combate', html.indexOf('party/party-death.js') > 0 && html.indexOf('party/party-death.js') < html.indexOf('combat/turns.js'));
  check('textos da morte existem', ['combat.dead', 'combat.dead.lost'].every(k => I18n.t(k, { name: 'X' }) !== k));
  console.log('  Testes da morte aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
