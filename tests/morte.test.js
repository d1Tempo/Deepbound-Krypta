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
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-death.js', 'party/death-scene.js', 'party/poison.js'];
const preamble = `
class El { constructor(tag) { this.tagName = tag; this.children = []; this.className = ''; this._t = ''; this.attrs = {}; this.style = {}; }
  set textContent(v) { this._t = String(v); this.children = []; } get textContent() { return this._t + this.children.map(c => c.textContent).join(''); }
  appendChild(c) { this.children.push(c); return c; } setAttribute(k, v) { this.attrs[k] = String(v); } get offsetWidth() { return 1; }
  find(pred, out = []) { if (pred(this)) out.push(this); this.children.forEach(c => c.find(pred, out)); return out; } }
const docL = [];
const document = { body: new El('body'), createElement: t => new El(t), getElementById: () => null, addEventListener(t, f, c) { docL.push({ t, f, c: Boolean(c) }); }, removeEventListener(t, f, c) { const i = docL.findIndex(l => l.t === t && l.f === f); if (i >= 0) docL.splice(i, 1); } };
`;
const source = preamble + 'const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0 };\nconst toasts = []; function showToast(m, k) { toasts.push({ m, k }); }\n' +
  files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nreturn { player, toasts, PartyState, PartyInventory, PartyDeath, DeathScene, Poison, I18n, document, docL };';
const { PartyState, PartyInventory: PI, PartyDeath, DeathScene, Poison, toasts, I18n, document, docL } = new Function(source)();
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

  // O veneno em combate só derruba (a morte vem no fim da batalha); o morto continua no slot durante a luta
  await PartyState.init(); PartyDeath.reset();
  prog(1).hp = 1; Poison.apply(1);
  const t = Poison.combatTick(1);
  eq('o veneno derruba a Helga, que continua no slot (caída), sem sair da equipe', [t.down, first(1), PartyDeath.list().length], [true, 'Helga', 0]);
  eq('quem está caído é listado como prestes a morrer', PartyDeath.downed().map(d => [d.index, d.name.split(' ')[0]]), [[1, 'Helga']]);

  // Tela da morte: sem tela (sem document) só resolve as mortes; com tela, a morte acontece com a tela cheia, e depois ela se dissolve
  let done = 0;
  check('sem lista de caídos, nada acontece', DeathScene.play([], { onDone: () => done++ }) === false && done === 1);
  const tick = [];
  const sched = (fn, ms) => tick.push({ fn, ms });
  prog(0).hp = 0;
  const downed = PartyDeath.downed();
  eq('a derrota não tem tela de morte', [DeathScene.onBattleEnd('defeat'), PartyDeath.list().length], [false, 0]);
  DeathScene.play(downed, { document, schedule: sched, onDone: () => done++ });
  const ov = document.body.children[0];
  const cls = (n, c) => n.find(x => (' ' + x.className + ' ').includes(' ' + c + ' '));
  eq('a tela abre só com a cena e o texto no alto (sem retratos), título no plural citando os dois nomes', [ov.className, cls(ov, 'death-image')[0].alt.length > 0, cls(ov, 'death-title')[0].textContent, cls(ov, 'death-sub')[0].textContent.includes('Durgan Pedraforte') && cls(ov, 'death-sub')[0].textContent.includes('Helga Forjaluz'), cls(ov, 'death-portrait').length + cls(ov, 'death-card').length], ['death-overlay visible', true, 'A equipe perdeu companheiros', true, 0]);
  eq('enquanto a tela enche, os dois ainda estão no slot (e o teclado fica bloqueado)', [first(0), first(1), docL.filter(l => l.c).length], ['Durgan', 'Helga', 2]);
  tick.shift().fn();           // tela cheia: os caídos morrem
  eq('com a tela cheia, os dois morrem e as vagas ficam vazias', [PartyState.getMember(0), PartyState.getMember(1), PartyDeath.list().map(x => x.name.split(' ')[0])], [null, null, ['Helga', 'Durgan']]);
  eq('a tela segue aberta por um tempo para ler', [ov.className, tick[0].ms], ['death-overlay visible', DeathScene.FADE.hold * 1000]);
  tick.shift().fn(); tick.shift().fn();
  eq('depois a tela se dissolve, o teclado volta e o jogo segue', [ov.className, docL.filter(l => l.c).length, done, DeathScene.isPlaying()], ['death-overlay', 0, 2, false]);
  eq('as vagas vazias aceitam outro membro depois da batalha', [PartyState.swap(3, 0), first(0), PartyState.getMember(3)], [true, 'Aelindra', null]);

  // um só morto: título com o nome
  await PartyState.init(); PartyDeath.reset(); prog(2).hp = 0;
  eq('um morto: título com o nome', DeathScene.textsFor(PartyDeath.downed()).title, 'Sylvar Ventofino morreu');
  // o último da equipe não morre (derrota)
  PartyState.removeMember(3); PartyState.removeMember(2); PartyState.removeMember(1); prog(0).hp = 0;
  eq('o último da equipe segue no slot', [DeathScene.onBattleEnd('victory'), first(0)], [false, 'Durgan']);

  // arquivos: Turns usa PartyDeath, HUD, index.html e textos
  const turns = fs.readFileSync(path.join(root, 'combat/turns.js'), 'utf8');
  check('Turns só derruba (a morte vem no fim da batalha, em DeathScene)', !/PartyDeath\.kill/.test(turns) && /Turns\.onEnd/.test(fs.readFileSync(path.join(root, 'party/death-scene.js'), 'utf8')));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  check('index.html carrega party-death.js antes do combate', html.indexOf('party/party-death.js') > 0 && html.indexOf('party/party-death.js') < html.indexOf('party/death-scene.js') && html.indexOf('combat/turns.js') < html.indexOf('party/death-scene.js'));
  check('a imagem da cena existe, em 640 x 400', DeathScene.SCENE_IMAGE === 'assets/ui/dead_scene.png' && (() => { const b = fs.readFileSync(path.join(__dirname, '..', DeathScene.SCENE_IMAGE)); return b.readUInt32BE(16) === 640 && b.readUInt32BE(20) === 400; })());
  check('textos da morte existem', ['combat.dead', 'combat.dead.lost', 'death.title.many', 'death.imageAlt', 'death.sub.one', 'death.sub.many'].every(k => I18n.t(k, { name: 'X' }) !== k));
  console.log('  Testes da morte aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
