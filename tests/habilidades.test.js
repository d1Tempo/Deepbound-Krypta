/**
 * tests/habilidades.test.js
 * Habilidades de classe (ladino): Procurar passagens secretas. Sem custo, não funciona em batalha, marca a passagem (cintilar dourado e minimapa)
 * e não a abre. Usa os arquivos reais (Skills, MagicSight, PartyState). Rode:   node tests/habilidades.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/skills.js', 'render/magic-sight.js'];
const source = `
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
const DIRECTIONS = [{dx:0,dy:-1},{dx:1,dy:0},{dx:0,dy:1},{dx:-1,dy:0}]; const TILE_ENTRANCE_DOOR = 3, TILE_SPECIAL_DOOR = 4;
function isAnyDoorCell(x, y) { return Boolean(doors[x + ',' + y]); } let anims = 0; function startDoorAnimation() { anims++; } function playDoorSound() {} function updateFogOfWar() {}
const player = { x: 5, y: 5, dir: 0, steps: 0 };
let doors = {}; let currentVisibleSet = new Set();
function getDoor(x, y) { return doors[x + ',' + y]; }
function isSecretDoorCell(x, y) { const d = getDoor(x, y); return Boolean(d && d.isSecret); }
let battle = false; const Turns = { isActive: () => battle };
let updates = 0; function updateAll() { updates++; } function renderFirstPerson() {}
const document = undefined;
${files.map(read).join('\n')}
return { getAnims: () => anims, Skills, MagicSight, PartyState, I18n, toasts, player, doors: () => doors, setDoors: d => { doors = d; }, setVisible: s => { currentVisibleSet = s; }, setBattle: b => { battle = b; }, getUpdates: () => updates };`;
const G = new Function(source)();
const { Skills, MagicSight, PartyState, I18n, toasts, player } = G;
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const door = (x, y, extra) => Object.assign({ x, y, isSecret: true, found: false, discoveredSecret: false, open: false, anim: 0 }, extra || {});

(async () => {
  await PartyState.init();
  const classes = [0, 1, 2, 3].map(i => PartyState.getMember(i).character.identity.class);
  eq('a equipe de teste: guerreiro, clérigo, ladino, mago', classes, ['fighter', 'cleric', 'rogue', 'wizard']);
  eq('só o ladino tem habilidades de classe', [0, 1, 2, 3].map(i => Skills.forMember(PartyState.getMember(i)).map(s => s.id)), [[], [], ['search_secrets', 'pick_lock', 'search_traps', 'disarm_trap'], []]);
  check('a habilidade tem nome e descrição de I18n', Skills.get('search_secrets').name === 'Procurar passagens secretas' && /passagens/.test(Skills.get('search_secrets').description));

  // passagem à vista e perto: achada, marcada, NÃO aberta
  G.setDoors({ '5,3': door(5, 3) }); G.setVisible(new Set(['5,3']));
  const fpBefore = PartyState.getMember(2).character.progress.fp, hpBefore = PartyState.getMember(2).character.progress.hp;
  let r = Skills.use(2, 'search_secrets');
  eq('acha a passagem à vista a 2 casas', [r.ok, r.found, G.doors()['5,3'].found, G.doors()['5,3'].open], [true, 1, true, false]);
  check('a mensagem fala da passagem emperrada e da alavanca', toasts.some(t => /passagem secreta aqui, mas está emperrada/.test(t.m) && /Sylvar/.test(t.m)));
  eq('SEM CUSTO: Fadiga e Vida intactas', [PartyState.getMember(2).character.progress.fp, PartyState.getMember(2).character.progress.hp], [fpBefore, hpBefore]);
  check('o mapa é redesenhado', G.getUpdates() > 0);
  r = Skills.use(2, 'search_secrets');
  eq('usar de novo não acha de novo (já achada)', r.found, 0);
  check('e a mensagem é a de "nada de estranho"', /não achou nada de estranho/.test(toasts[toasts.length - 1].m));

  // longe demais, fora da vista, já aberta, já descoberta: nada
  G.setDoors({ a: door(5, 20), '5,3': door(5, 3), '9,5': door(9, 5, { open: true, anim: 1 }), '1,1': door(1, 1, { discoveredSecret: true }) });
  G.doors()['5,20'] = G.doors().a; delete G.doors().a;
  G.setVisible(new Set(['5,20', '9,5', '1,1']));
  eq('não acha: longe demais, fora da vista, aberta ou já descoberta', Skills.nearbySecrets().length, 0);
  G.setVisible(new Set(['5,3']));
  eq('a mesma passagem de antes fica achada se estiver à vista a até 5 casas', Skills.nearbySecrets().length, 1);
  player.y = 9;   // a 6 casas
  eq('a 6 casas já é longe demais (alcance 5)', Skills.nearbySecrets().length, 0);
  player.y = 5;

  // batalha e caído
  G.setBattle(true);
  r = Skills.use(2, 'search_secrets');
  eq('na batalha não dá', [r.ok, r.reason], [false, 'battle']);
  check('e avisa', /batalha/.test(toasts[toasts.length - 1].m));
  G.setBattle(false);
  PartyState.getMember(2).character.progress.hp = 0;
  eq('caído não procura', Skills.use(2, 'search_secrets').reason, 'down');
  PartyState.getMember(2).character.progress.hp = hpBefore;
  eq('quem não é ladino não tem a habilidade', Skills.use(0, 'search_secrets').reason, 'unknown');
  eq('habilidade desconhecida', Skills.use(2, 'x').reason, 'unknown');

  // marcas: cintilar dourado só nas passagens achadas, sem precisar da visão mágica
  G.setDoors({ '5,3': door(5, 3, { found: true }), '6,3': door(6, 3) });
  check('passagem achada conta como marcada; a não achada não', MagicSight.isFoundCell(5, 3) && !MagicSight.isFoundCell(6, 3) && MagicSight.hasFound());
  MagicSight.beginFrame();
  const face = [{ sx: 100, sy: 100 }, { sx: 300, sy: 100 }, { sx: 300, sy: 300 }, { sx: 100, sy: 300 }];
  MagicSight.addAnchor(face, 5, 3, 0, 1); MagicSight.addAnchor(face, 6, 3, 0, 1);
  eq('só a achada vira âncora (sem a visão mágica ligada)', MagicSight.anchorCount(), 1);
  const calls = [];
  const c = { clearRect() {}, createRadialGradient() { return { addColorStop(s, col) { calls.push(col); } }; }, beginPath() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {}, fillRect() {}, set fillStyle(v) { calls.push(v); } };
  const drawn = MagicSight.drawOn(c, 800, 600, 1000);
  check('desenha estrelinhas, em dourado e sem a vinheta púrpura', drawn > 0 && calls.some(x => /255, 232, 160/.test(x)) && !calls.some(x => /110, 40, 190/.test(x)), drawn);
  G.setDoors({ '5,3': door(5, 3, { found: true, discoveredSecret: true }) });
  check('depois de aberta e descoberta, a marca some', !MagicSight.hasFound());

  // pick_lock
  const fp0 = PartyState.getMember(2).character.progress.fp;
  const pick = () => Skills.use(2, 'pick_lock');
  player.x = 5; player.y = 5; player.dir = 0; battleOff();
  function battleOff() { G.setBattle(false); }
  const d = (extra) => Object.assign({ x: 5, y: 4, type: 2, isSecret: false, open: false, unlocked: false, lockType: null, visualStyle: 'wood' }, extra || {});
  G.setDoors({}); check('sem porta à frente: recusa', pick().ok === false);
  G.setDoors({ '5,4': d({ lockType: 'iron', visualStyle: 'iron' }) });
  check('abre a porta de Chave de Ferro sem chave', pick().ok === true && G.doors()['5,4'].open && G.doors()['5,4'].unlocked && G.getAnims() > 0);
  check('porta já aberta: recusa', pick().ok === false);
  G.setDoors({ '5,4': d({ isRemote: true }) }); check('abre porta de alavanca', pick().ok === true && G.doors()['5,4'].open);
  G.setDoors({ '5,4': d({ lockType: 'gold' }) }); check('porta da Chave de Ouro: recusa', pick().reason === 'gold' && !G.doors()['5,4'].open);
  G.setDoors({ '5,4': d({ isSecret: true, found: false }) }); check('passagem secreta não achada: recusa', pick().ok === false && !G.doors()['5,4'].open);
  G.setDoors({ '5,4': d({ isSecret: true, found: true }) }); check('passagem secreta achada abre sem alavanca', pick().ok === true && G.doors()['5,4'].open && G.doors()['5,4'].discoveredSecret);
  G.setDoors({ '5,4': d({ isOneWay: true, forwardDir: 2 }) }); check('via única do lado errado: recusa', pick().reason === 'oneway');
  G.setDoors({ '5,4': d({ isOneWay: true, forwardDir: 0 }) }); check('via única do lado certo: abre', pick().ok === true);
  G.setDoors({ '5,4': d({ type: 3 }) }); check('porta de entrada: recusa', pick().ok === false);
  G.setDoors({ '5,4': d({ type: 4 }) }); check('porta de saída: recusa', pick().ok === false);
  G.setDoors({ '5,4': d() }); G.setBattle(true); check('em batalha: recusa', pick().ok === false && !G.doors()['5,4'].open); G.setBattle(false);
  check('abrir porta não gasta Fadiga', PartyState.getMember(2).character.progress.fp === fp0);

  // arquivos: minimapa, HUD, CSS, textos, ordem de carga
  check('minimapa marca a passagem achada com um ponto dourado', /door\.found/.test(read('render/minimap.js')));
  const hud = read('party/party-hud.js'), css = fs.readFileSync(path.join(base, 'css/party.css'), 'utf8');
  check('HUD: painel de habilidades (outro layout, sem relação com as magias)', /renderSkillPanel/.test(hud) && /party-skill-card/.test(hud) && !/Fadiga.*skill/.test(hud));
  check('CSS do painel de habilidades (pergaminho) existe e é diferente do das magias', /\.party-skill-panel\.visible/.test(css) && /\.party-skill-card/.test(css) && /\.party-skill-icon/.test(css));
  for (const k of ['skill.panel.title', 'skill.pick_lock', 'skill.pick_lock.desc', 'skill.open.none', 'skill.open.already', 'skill.open.gold', 'skill.open.oneway', 'skill.open.lock', 'skill.open.door', 'skill.open.secret', 'skill.search_secrets', 'skill.search_secrets.desc', 'skill.search.found', 'skill.search.found.many', 'skill.search.none', 'skill.notNow']) check('texto ' + k, I18n.t(k) !== k);
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  check('index.html carrega skills.js depois do party-hud e do magic-sight', html.indexOf('party/skills.js') > html.indexOf('party/party-hud.js') && html.indexOf('party/skills.js') > html.indexOf('render/magic-sight.js'));
  console.log(`  Testes das habilidades aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('  FALHAS:'); for (const f of failures) console.log('   - ' + f); process.exit(1); }
  process.exit(0);      // o MagicSight deixa um relógio ligado
})().catch(e => { console.error(e); process.exit(1); });
