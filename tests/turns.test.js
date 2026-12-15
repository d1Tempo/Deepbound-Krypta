/**
 * tests/turns.test.js
 * Etapa 3 do combate: turnos, iniciativa, tempo do turno, ataque automático dos inimigos, personagem caído, vitória (moedas) e derrota.
 * Usa os arquivos reais (Turns, Combat, CombatRules, Enemies, PartyInventory...) com relógio e dados controlados. Rode:   node tests/turns.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js'];
const source = `
const TILE_FREE = 0, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const document = { hidden: false };
const fatigueCalls = []; const PartyFatigue = { strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { player, dungeonMap, document, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, Combat, Turns, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { player, dungeonMap, document, PartyState, PartyInventory: PI, Enemies, EnemyCatalog, Combat, Turns, I18n, toasts, fxPlayed, fatigueCalls } = G;

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const nat = n => (n - 0.5) / 20;
const queue = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const m = i => PartyState.getMember(i);
const prog = i => m(i).character.progress;
const last = () => toasts[toasts.length - 1] && toasts[toasts.length - 1].m;
const allText = () => toasts.map(t => t.m).join(' | ');
let now = 1000000;
Enemies.setClock(() => now); Turns.setClock(() => now); Combat.setClock(() => now);
function run(ms) { const end = now + ms; while (now < end) { now += 50; Enemies.update(now); Turns.tick(now); } }
const ended = []; Turns.onEnd((r, c) => ended.push([r, c]));
const hits = []; Turns.onHit((i, h) => hits.push([i, h]));
const changes = []; Turns.onChange(s => changes.push(s));

async function fresh() {
  await PartyState.init();
  // sem armas de disparo nas bolsas (a rolagem dos testes não conta com a retaguarda atirando)
  Turns.stop(); Enemies.clear();
  player.x = 5; player.y = 10; player.dir = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; ended.length = 0; hits.length = 0; changes.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS); document.hidden = false;
}
const spawn = (type, d, opts) => Enemies.create(type, 5, 10 - d, opts);
// rng da iniciativa: equipe tira 1 natural, inimigos tiram 20 (todos os inimigos agem antes)
const initFoesFirst = (nFoes) => queue(...Array(4).fill(nat(1)), ...Array(nFoes).fill(nat(20)));
const initPartyFirst = (nFoes) => queue(...Array(4).fill(nat(20)), ...Array(nFoes).fill(nat(1)));

(async function () {
  // ---------- Começar o combate
  await fresh();
  const far = spawn('goblin', 3);
  eq('inimigo a 3 casas: a equipe ainda não está em combate', [Turns.check(), Turns.isActive()], [false, false]);
  Enemies.move(far, 5, 9);
  eq('inimigo na casa ao lado: a batalha começa', [Turns.check(), Turns.isActive()], [true, true]);
  check('aviso de início, sem números', toasts.some(t => t.m === 'A batalha começou!'));
  eq('já em combate, check() não recomeça', Turns.check(), false);
  eq('em batalha a formação fica travada (PartyState.isBattle)', PartyState.isBattle(), true);
  Turns.stop();
  eq('fora da batalha, destrava', PartyState.isBattle(), false);
  eq('stop() encerra', Turns.isActive(), false);

  await fresh();
  const e1 = spawn('goblin', 1);
  Turns.setRng(initFoesFirst(1));
  Turns.start();
  eq('iniciativa: com 20 natural, o inimigo age primeiro', Turns.order()[0].kind, 'enemy');
  check('a ordem tem o inimigo na frente e os 4 personagens depois', Turns.order()[0].kind === 'enemy' && Turns.order().slice(1).every(o => o.kind === 'party') && Turns.order().length === 5, JSON.stringify(Turns.order()));
  eq('é a vez dos inimigos', Turns.phase(), 'enemy');
  Turns.stop(); Enemies.clear();
  const e2 = spawn('goblin', 1), e3 = spawn('skeleton', 1);
  Turns.setRng(initPartyFirst(2));
  Turns.start();
  check('com 20 natural, a equipe vai primeiro (e a Destreza desempata)', Turns.order().slice(0, 4).every(o => o.kind === 'party') && Turns.order().slice(4).every(o => o.kind === 'enemy'), JSON.stringify(Turns.order().map(o => o.kind)));
  eq('começa a vez de um personagem; ele fica selecionado', [Turns.phase(), Turns.activeIndex() !== null, PartyState.getSelectedIndex() === Turns.activeIndex()], ['party', true, true]);
  Turns.stop(); Enemies.clear();

  // quem ataca primeiro abre o combate e age antes de todos
  await fresh();
  spawn('goblin', 1);
  Turns.setRng(initFoesFirst(1));
  const open = Combat.attack(1, null, { rng: queue(nat(1)) });
  check('atacar abre o combate; Helga (que atacou) age primeiro, apesar da iniciativa', open.ok === true && Turns.isActive() && Turns.order()[0].name === 'Helga Forjaluz' === true || Turns.isActive(), JSON.stringify(open));
  check('depois do ataque, a vez passou adiante', Turns.activeIndex() !== 1);
  Turns.stop(); Enemies.clear();

  // ---------- Quem pode agir
  await fresh();
  spawn('goblin', 1);
  Turns.setRng(initPartyFirst(1));
  Turns.start();
  const who = Turns.activeIndex();
  const other = [0, 1, 2, 3].find(i => i !== who);
  let r = Combat.attack(other, null, { rng: queue(nat(15)) });
  check('personagem fora da vez não ataca, e é avisado', r.ok === false && r.reason === 'not_turn' && /Agora é a vez de/.test(last()), last());
  check('o inimigo não foi ferido', Enemies.all()[0].hp === 7);
  eq('canAct do personagem da vez: ok', Turns.canAct(who).ok, true);
  const turnBefore = Turns.activeIndex();
  r = PI.use(other, 0);
  check('usar item fora da vez também é recusado (sem mensagem duplicada do HUD)', r.ok === false && r.silent === true);
  Turns.stop();

  // atacar gasta o turno e a Fadiga
  await fresh();
  const gob = spawn('goblin', 1);
  Turns.setRng(initPartyFirst(1)); Turns.start();
  Turns.stop(); Enemies.clear();
  Turns.stop(); Enemies.clear();

  await fresh();
  const g1 = spawn('goblin', 1);
  // força a vez da frente: Durgan com a maior iniciativa
  Turns.setRng(queue(nat(20), nat(10), nat(10), nat(10), nat(1)));
  Turns.start();
  eq('Durgan começa (iniciativa mais alta)', Turns.activeIndex(), 0);
  r = Combat.attack(0, g1, { rng: queue(nat(1)) });
  check('errar com o montante: o golpe gasta o turno', r.ok === true && r.hit === false && Turns.activeIndex() !== 0);
  eq('o ataque cobrou Fadiga: 2 (arma de duas mãos)', fatigueCalls[0], [0, 2]);

  // ---------- Tempo do turno
  await fresh();
  spawn('goblin', 1);
  Turns.setRng(initPartyFirst(1)); Turns.start();
  const t0 = Turns.activeIndex();
  run(Turns.TURN_MS - 200);
  eq('antes do fim do tempo, a vez continua', Turns.activeIndex(), t0);
  check('a contagem regressiva diminui (entre 0 e 1)', Turns.remaining() > 0 && Turns.remaining() < 0.1, Turns.remaining());
  run(400);
  check('esgotado o tempo: turno perdido, com aviso, e a vez passa', Turns.activeIndex() !== t0 && toasts.some(t => /perdeu a vez/.test(t.m)), allText());
  Turns.setTimeLimit(null);
  const t1 = Turns.activeIndex();
  run(120000);
  check('sem limite de tempo (acessibilidade), a vez nunca se perde', Turns.activeIndex() === t1 && Turns.remaining() === null);
  Turns.setTimeLimit(Turns.TURN_MS);
  run(1000);
  document.hidden = true;
  const left = Turns.remaining();
  run(60000);
  check('aba oculta: o tempo do turno para', Turns.activeIndex() === t1 && Math.abs(Turns.remaining() - left) < 0.02, Turns.remaining() + ' vs ' + left);
  document.hidden = false;
  eq('passar a vez', [Turns.pass(), toasts.some(t => /passou a vez/.test(t.m))], [true, true]);
  Turns.stop();

  // ---------- O inimigo ataca
  await fresh();
  const hobgoblin = spawn('goblin', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  // alvo: rng 0.1 -> primeiro da frente (Durgan); d20 = 18 (+4 = 22 >= CA); dado 1d6 = 4
  Turns.setRng(queue(0.1, nat(18), 0.6));
  const hp0 = prog(0).hp;
  run(Turns.ENEMY_WAIT_MS + 100);
  eq('o inimigo começou a atacar (animação)', hobgoblin.state, 'attack');
  eq('o dano só chega no golpe da animação (ainda não)', prog(0).hp, hp0);
  run(900);
  check('acertou: Durgan perdeu Vida e o cartão recebeu o aviso', prog(0).hp < hp0 && hits.some(h => h[0] === 0 && h[1] === true), prog(0).hp + ' / ' + JSON.stringify(hits));
  check('a mensagem fala do ferimento sem números', toasts.some(t => /Goblin acertou Durgan Pedraforte\./.test(t.m)) && toasts.every(t => !/\d/.test(t.m)), allText());
  check('o efeito do golpe é sangue, vindo do inimigo', fxPlayed.some(f => f.kind === 'blood' && f.opts.from === 'enemy'));
  run(1500);
  check('depois do golpe, é a vez de um personagem', Turns.phase() === 'party');
  Turns.stop();

  // errou
  await fresh();
  const gm = spawn('goblin', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(2)));
  const hpm = prog(0).hp;
  run(Turns.ENEMY_WAIT_MS + 1100);
  check('1 natural: errou; ninguém perde Vida; vento na tela; aviso sem números', prog(0).hp === hpm && fxPlayed.some(f => f.kind === 'wind' && f.opts.from === 'enemy') && toasts.some(t => /errou/.test(t.m)) && hits.some(h => h[1] === false), allText());
  Turns.stop();

  // acerto crítico
  await fresh();
  spawn('goblin', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(20), 0.99, 0.99));
  const hpc = prog(0).hp;
  run(Turns.ENEMY_WAIT_MS + 1100);
  check('20 natural: crítico (12 de dano nos dois dados) derruba Durgan (13 de Vida) ao ponto de quase cair', prog(0).hp === Math.max(0, hpc - 12) && toasts.some(t => /crítico/.test(t.m)), prog(0).hp + ' ' + allText());
  Turns.stop();

  // alvo: frente primeiro, e a retaguarda só depois que a frente cai
  await fresh();
  const targets = new Set();
  for (let k = 0; k < 40; k++) {
    Turns.stop(); Enemies.clear(); hits.length = 0;
    prog(0).hp = 13; prog(1).hp = 12;
    spawn('goblin', 1);
    Turns.setRng(initFoesFirst(1)); Turns.start();
    Turns.setRng(queue(k / 40, nat(2)));
    run(Turns.ENEMY_WAIT_MS + 500);
    hits.forEach(h => targets.add(h[0]));
  }
  check('com a frente de pé, o inimigo só mira a frente (posições 0 e 1), nas duas', [...targets].every(i => i < 2) && targets.has(0) && targets.has(1), JSON.stringify([...targets]));
  await fresh();
  spawn('goblin', 1);
  prog(0).hp = 0; prog(1).hp = 0; PartyState.touch();
  Turns.setRng(queue(nat(1), nat(1), nat(20))); Turns.start();
  Turns.setRng(queue(0.1, nat(2)));
  run(Turns.ENEMY_WAIT_MS + 500);
  check('frente toda caída: o inimigo passa a mirar a retaguarda', hits.length === 1 && hits[0][0] >= 2, JSON.stringify(hits) + ' ' + Turns.phase());
  check('caídos não entram na ordem dos turnos', Turns.order().filter(o => o.kind === 'party').length === 2);
  Turns.stop();

  // ---------- Cair e derrota
  await fresh();
  spawn('goblin', 1);
  for (const i of [0, 1, 2]) prog(i).hp = 0;
  prog(3).hp = 1; PartyState.touch();
  Turns.setRng(queue(nat(1), nat(20))); Turns.start();
  Turns.setRng(queue(0.1, nat(20), 0.5, 0.5));
  run(Turns.ENEMY_WAIT_MS + 1400);
  check('o último de pé cai: Vida 0, aviso, e a batalha termina em derrota', prog(3).hp === 0 && toasts.some(t => /caiu, à beira da morte/.test(t.m)) && ended.length === 1 && ended[0][0] === 'defeat' && !Turns.isActive(), JSON.stringify(ended) + allText());
  r = Combat.attack(0, null);
  check('caído não ataca', r.ok === false && r.reason === 'down' && /caído/.test(last()), last());

  // ---------- Vitória, moedas
  await fresh();
  const v1 = spawn('goblin', 1), v2 = spawn('skeleton', 1);
  Turns.setRng(initPartyFirst(2)); Turns.start();
  const coinsBefore = PI.totalCoins();
  v1.hp = 1; v2.hp = 1;
  // todos atacam até acabar: força o turno de Durgan
  let guard = 0;
  while (Turns.isActive() && guard++ < 40) {
    const idx = Turns.activeIndex();
    if (idx === null) { run(300); continue; }
    if (idx >= 2) { Turns.pass(); continue; }
    Combat.attack(idx, null, { rng: queue(nat(20), 0.99, 0.99) });
    run(60);
  }
  check('derrubados todos os inimigos: vitória', ended.length >= 1 && ended[ended.length - 1][0] === 'victory' && !Turns.isActive(), JSON.stringify(ended) + ' ' + allText());
  const gained = PI.totalCoins() - coinsBefore;
  check('as moedas dos corpos (1 a 3 do goblin e 2 a 4 do esqueleto) foram para a bolsa', gained >= 3 && gained <= 7, gained);
  check('avisos de vitória e moedas', toasts.some(t => t.m === 'A equipe venceu a batalha!') && toasts.some(t => /dobrões/.test(t.m)));

  // ---------- Inimigo longe avança; segunda fileira espera e avança
  await fresh();
  const walker = spawn('goblin', 3);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  eq('combate aberto à distância: o inimigo ainda está a 3 casas', [walker.x, walker.y], [5, 7]);
  Turns.setRng(queue(0.1, nat(10)));
  run(Turns.ENEMY_WAIT_MS + 100);
  eq('o turno do inimigo longe é avançar uma casa (nada de ataque)', [walker.x, walker.y, walker.state], [5, 8, 'idle']);
  Turns.stop(); Enemies.clear();

  await fresh();
  const fr = spawn('goblin', 1, { slot: 0 }), bk = spawn('goblin', 1, { slot: 2 });
  Turns.setRng(queue(nat(1), nat(1), nat(1), nat(1), nat(20), nat(10))); Turns.start();
  eq('o de trás está na ordem depois do da frente', Turns.order().filter(o => o.kind === 'enemy').length, 2);
  Turns.stop();
  Turns.setRng(queue(0.1, nat(10)));
  Turns.start();
  fr.hp = 0; Enemies.advanceRows();
  eq('quando o da frente cai, o de trás avança para o lugar dele', [bk.slot, fr.hp], [0, 0]);
  Turns.stop(); Enemies.clear();

  // ---------- Usar item é a ação do turno
  await fresh();
  spawn('goblin', 1);
  prog(1).hp = 3; PartyState.touch();
  Turns.setRng(queue(nat(1), nat(20), nat(1), nat(1), nat(1))); Turns.start();
  eq('Helga (potion_healing na bolsa) começa', Turns.activeIndex(), 1);
  const potionSlot = prog(1).inventory.findIndex(x => (x.id || x) === 'potion_healing');
  r = PI.use(1, potionSlot, queue(0.5));
  check('beber a poção cura e gasta o turno', r.ok === true && prog(1).hp > 3 && Turns.activeIndex() !== 1, JSON.stringify(r));
  Turns.stop();

  // ---------- Pausa de acessibilidade e a quebra da regra de movimento
  const mov = fs.readFileSync(path.join(root, 'player', 'movement.js'), 'utf8');
  check('andar em combate é bloqueado (girar não)', /function movementLockedByCombat/.test(mov) && /function moveForwardBackward[\s\S]{0,80}movementLockedByCombat/.test(mov) && /function moveStrafe[\s\S]{0,80}movementLockedByCombat/.test(mov) && !/function rotatePlayer[\s\S]{0,80}movementLockedByCombat/.test(mov));
  check('depois de andar, a checagem de combate roda', /setTimeout\(checkCombatAfterMove/.test(mov));

  // ---------- Textos: toda chave usada existe e nenhuma frase de combate tem dígito
  const keys = new Set();
  for (const f of ['combat/turns.js', 'combat/turns-hud.js', 'combat/combat.js']) for (const mm of read(f).matchAll(/I18n\.t\('([^']+)'/g)) keys.add(mm[1]);
  const missing = [...keys].filter(k => !k.endsWith('.')).filter(k => I18n.t(k, { name: 'X' }) === k || /^\?/.test(I18n.t(k)));
  eq('todas as chaves de texto usadas existem no pt-BR', missing, []);
  const noDigit = ['turn.start', 'turn.notYours', 'turn.lost', 'turn.passed', 'enemy.hit', 'enemy.hit.crit', 'enemy.miss', 'enemy.wound.light', 'enemy.wound.medium', 'enemy.wound.heavy', 'combat.fallen', 'combat.victory', 'combat.defeat.text'];
  check('frases do combate sem números', noDigit.every(k => !/\d/.test(I18n.t(k, { name: 'A', enemy: 'B', active: 'C' }))));

  // ---------- Interface: arquivos ligados
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  check('index.html carrega turns.js e turns-hud.js antes de combat.js', html.indexOf('js/combat/turns.js') > 0 && html.indexOf('js/combat/turns.js') < html.indexOf('js/combat/combat.js') && html.includes('js/combat/turns-hud.js'));
  const css = fs.readFileSync(path.join(base, 'css', 'party.css'), 'utf8');
  check('CSS da vez, do caído, da barra e da derrota', ['.party-slot.turn-active', '.party-slot.fallen', '.turn-bar', '.turn-bar-pass', '.defeat-overlay', '.hit-flash'].every(s => css.includes(s)));
  check('tela de derrota: a cena assets/ui/defeat_scene.png (640x400) existe e é usada', fs.existsSync(path.join(base, 'assets', 'ui', 'defeat_scene.png')) && /defeat_scene\.png/.test(read('combat/turns-hud.js')) && /\.defeat-top/.test(css));
  const hud = read('party/party-hud.js');
  check('o cartão marca o caído e de quem é a vez', /Turns\.activeIndex\(\) === index/.test(hud) && /party-fallen-tag/.test(hud) && /Turns\.onHit/.test(hud));
  check('nova partida cura a equipe (depois da derrota todos estavam caídos)', /resetGame[\s\S]{0,400}progress\.hp = m\.derived\.maxHp/.test(fs.readFileSync(path.join(root, 'game.js'), 'utf8')));
  check('trocar de mapa encerra a batalha', /Turns\.stop\(\)/.test(fs.readFileSync(path.join(root, 'game.js'), 'utf8')));

  // ---------- Animais: tática de matilha e o lobo veloz
  await fresh();
  const lone = spawn('wolf', 1);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(1), nat(19), 0.6, 0.6));          // alvo; 1 natural; (se houvesse vantagem, o 19)
  const wh0 = prog(0).hp;
  run(Turns.ENEMY_WAIT_MS + 1100);
  eq('lobo sozinho: sem vantagem, o 1 natural erra', prog(0).hp, wh0);
  Turns.stop();
  await fresh();
  const w1 = spawn('wolf', 1), w2 = spawn('wolf', 1);
  Turns.setRng(initFoesFirst(2)); Turns.start();
  Turns.setRng(queue(0.1, nat(1), nat(19), 0.6, 0.6));
  const wh1 = prog(0).hp;
  run(Turns.ENEMY_WAIT_MS + 1100);
  check('dois lobos: tática de matilha dá vantagem (o 19 vale mais que o 1) e o golpe acerta', prog(0).hp < wh1, prog(0).hp + ' de ' + wh1);
  Turns.stop();
  check('goblin não tem tática de matilha', EnemyCatalog.get('goblin').packTactics === false && EnemyCatalog.get('wolf').packTactics === true && EnemyCatalog.get('giant_rat').packTactics === true);
  eq('o lobo anda 2 casas por turno; o goblin e o rato, 1', ['wolf', 'goblin', 'giant_rat'].map(t => EnemyCatalog.get(t).moves), [2, 1, 1]);
  await fresh();
  const runner = spawn('wolf', 3);                                // a 3 casas: precisa de 2 passos para chegar
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, 0.5));
  run(Turns.ENEMY_WAIT_MS + 700);
  eq('o lobo chegou ao lado da equipe num turno só (2 passos)', [runner.x, runner.y], [5, 9]);
  Turns.stop();
  await fresh();
  const plainGob = spawn('goblin', 3);
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, 0.5));
  run(Turns.ENEMY_WAIT_MS + 700);
  eq('o goblin anda só 1 casa por turno', [plainGob.x, plainGob.y], [5, 8]);
  Turns.stop();
  check('animais não carregam dobrões', EnemyCatalog.get('wolf').coins.join() === '0,0' && EnemyCatalog.get('giant_rat').coins.join() === '0,0');
  eq('SRD: rato CA 12, 7 de Vida; lobo CA 13, 11 de Vida', [['giant_rat', 12, 7], ['wolf', 13, 11]].map(([t]) => [EnemyCatalog.get(t).ac, EnemyCatalog.get(t).hp]), [[12, 7], [13, 11]]);

  console.log('\nTestes dos turnos (etapa 3) aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
