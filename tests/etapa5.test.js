/**
 * tests/etapa5.test.js
 * Etapa 5 do combate: veneno (aranha gigante, poção contra veneno, cura do clérigo), aranha gigante (4 vagas), fraquezas de dano,
 * fuga e perseguição, surpresa, emboscada do descanso virando batalha. Usa os arquivos reais. Rode:   node tests/etapa5.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/poison.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/pursuit.js', 'dungeon/spawn-table.js', 'combat/ambush.js', 'combat/combat.js'];
const source = `
const TILE_FREE = 0, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, steps: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
function tryMoveTo(x, y) { player.x = x; player.y = y; player.steps++; }
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const document = { hidden: false };
const fatigueCalls = []; const PartyFatigue = { strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { player, dungeonMap, document, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Pursuit, Ambush, Poison, I18n, CharacterSchema, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { player, dungeonMap, document, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Pursuit, Ambush, Poison, I18n, CharacterSchema, toasts, fxPlayed, fatigueCalls } = G;

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const nat = n => (n - 0.5) / 20;
const queue = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const m = i => PartyState.getMember(i);
const prog = i => m(i).character.progress;
const allText = () => toasts.map(t => t.m).join(' | ');
let now = 9000000;
Enemies.setClock(() => now); Turns.setClock(() => now); Combat.setClock(() => now);
function run(ms) { const end = now + ms; while (now < end) { now += 50; Enemies.update(now); Turns.tick(now); } }
const ended = []; Turns.onEnd((r, c) => ended.push(r));
const initFoesFirst = n => queue(...Array(4).fill(nat(1)), ...Array(n).fill(nat(20)));
const initPartyFirst = n => queue(...Array(4).fill(nat(20)), ...Array(n).fill(nat(1)));

async function fresh() {
  await PartyState.init();
  Turns.stop(); Pursuit.stop(); Enemies.clear();
  for (let i = 0; i < 4; i++) if (m(i)) { prog(i).poison = false; PI.clearMapBound && 0; }
  player.x = 5; player.y = 10; player.dir = 0; player.steps = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; ended.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS); document.hidden = false;
}
const spawn = (type, d, opts) => Enemies.create(type, 5, 10 - d, opts);
const bagOf = i => prog(i).inventory;

(async function () {
  // ---------- Esquema: progress.poison
  await fresh();
  eq('personagem novo: sem veneno', [prog(0).poison, prog(1).poison], [false, false]);
  const sample = JSON.parse(JSON.stringify(m(0).character));
  sample.progress.poison = true;
  let v = CharacterSchema.validate(sample);
  check('esquema aceita progress.poison = true', v.ok && v.value.progress.poison === true, JSON.stringify(v.errors));
  sample.progress.poison = 'sim';
  v = CharacterSchema.validate(sample);
  check('esquema recusa veneno que não é verdadeiro/falso', !v.ok && v.errors.some(e => e.includes('poison')), JSON.stringify(v.errors));
  delete sample.progress.poison;
  v = CharacterSchema.validate(sample);
  check('sem o campo (jogo antigo): vale falso', v.ok && v.value.progress.poison === false);

  // ---------- Veneno: aplicar, curar, passos
  await fresh();
  check('envenenar: devolve verdadeiro, marca e avisa', Poison.apply(0) === true && prog(0).poison === true && /envenenad/.test(allText()), allText());
  check('envenenar de novo não muda nada', Poison.apply(0) === false);
  check('Poison.is / any / names', Poison.is(0) && !Poison.is(1) && Poison.any() && Poison.names().length === 1);
  let hp0 = prog(0).hp;
  const ticked = []; Poison.onTick(i => ticked.push([i, prog(i).hp]));
  Poison.onSteps(Poison.STEPS_PER_HP - 1);
  eq('11 passos: o cartão não pisca', ticked.length, 0);
  eq('11 passos: ainda não perdeu Vida', prog(0).hp, hp0);
  Poison.onSteps(1);
  eq('12 passos: perdeu 1 de Vida', prog(0).hp, hp0 - 1);
  eq('a perda de Vida avisa o HUD (flash verde): quem e a Vida já descontada', ticked, [[0, hp0 - 1]]);
  Poison.onSteps(Poison.STEPS_PER_HP * 3);
  eq('mais 36 passos: perdeu mais 3', prog(0).hp, hp0 - 4);
  prog(0).hp = 1; Poison.onSteps(500);
  eq('fora de combate o veneno nunca passa de 1 de Vida', prog(0).hp, 1);
  check('o veneno cessa com a cura (antídoto): avisa', Poison.cure(0, 'antidote') === true && !prog(0).poison && /deixou o corpo/.test(allText()), allText());
  check('curar quem não está envenenado: falso', Poison.cure(0, 'antidote') === false);
  check('veneno saiu: passos não ferem mais', (hp0 = prog(0).hp, Poison.onSteps(100), prog(0).hp === hp0));
  const fem = m(1).character.identity.gender === 'female' || m(3).character.identity.gender === 'female';
  toasts.length = 0; Poison.apply(3);
  check('mensagem com o gênero certo (Aelindra: envenenada)', m(3).character.identity.gender !== 'female' || /envenenada/.test(allText()), allText());
  Poison.cure(3, 'cleric');

  // ---------- Poção contra Veneno
  await fresh();
  const anti = ItemCatalog.get('potion_antidote');
  check('poção contra veneno existe, empilha até 5 e tem efeito cure_poison', anti && anti.type === 'potion' && anti.maxStack === 5 && anti.effect.kind === 'cure_poison');
  bagOf(0).push('potion_antidote'); PartyState.touch();
  let idx = bagOf(0).findIndex(x => (x.id || x) === 'potion_antidote');
  let r = PI.use(0, idx);
  check('sem veneno: não bebe, não gasta', !r.ok && r.reason === 'not_poisoned' && bagOf(0).some(x => (x.id || x) === 'potion_antidote'), JSON.stringify(r));
  Poison.apply(0);
  r = PI.use(0, idx);
  check('envenenado: bebe, o veneno cessa e a poção se gasta', r.ok && r.kind === 'poison' && !prog(0).poison && !bagOf(0).some(x => (x.id || x) === 'potion_antidote'), JSON.stringify(r));
  check('a arte da poção existe (ícone e chão)', fs.existsSync(path.join(base, 'assets/items/potion_antidote.png')) && fs.existsSync(path.join(base, 'assets/items/floor/potion_antidote.png')));
  const LT = fs.readFileSync(path.join(root, 'items/loot-tables.js'), 'utf8');
  check('aparece no tesouro incomum', /potion_antidote/.test(LT));

  // ---------- Pergaminho de cura: só o clérigo cura o veneno
  await fresh();
  const helga = [0, 1, 2, 3].find(i => m(i).character.identity.class === 'cleric');
  const aelindra = [0, 1, 2, 3].find(i => m(i).character.identity.class === 'wizard');
  check('a equipe tem uma clériga e uma maga', helga !== undefined && aelindra !== undefined);
  const other = [0, 1, 2, 3].find(i => i !== helga && i !== aelindra);
  const giveScroll = i => { bagOf(i).push('scroll_healing'); PartyState.touch(); return bagOf(i).findIndex(x => (x.id || x) === 'scroll_healing'); };
  Poison.apply(other);
  prog(aelindra).hp = prog(aelindra).hp - 0;           // todos com a Vida cheia, só o outro está envenenado
  r = PI.use(aelindra, giveScroll(aelindra), () => 0.5);
  check('a maga lê: ninguém ferido, o veneno NÃO cessa e o pergaminho não se gasta', !r.ok && r.reason === 'already_full' && prog(other).poison, JSON.stringify(r));
  prog(other).hp -= 3;
  r = PI.use(aelindra, idx = bagOf(aelindra).findIndex(x => (x.id || x) === 'scroll_healing'), () => 0.5);
  check('a maga cura a Vida do ferido, mas o veneno continua', r.ok && r.targetIndex === other && prog(other).poison && !r.curedPoison, JSON.stringify(r));
  toasts.length = 0;
  r = PI.use(helga, giveScroll(helga), () => 0.5);
  check('a clériga lê com todos de Vida cheia: o envenenado vem primeiro e o veneno cessa', r.ok && r.targetIndex === other && r.curedPoison === true && !prog(other).poison, JSON.stringify(r));
  check('aviso de cura do veneno', /expulsou o veneno/.test(allText()), allText());
  prog(aelindra).hp -= 4; prog(other).hp -= 6; Poison.apply(aelindra);
  r = PI.use(helga, giveScroll(helga), () => 0.5);
  check('clériga: o envenenado tem prioridade sobre o apenas ferido', r.targetIndex === aelindra && !prog(aelindra).poison, JSON.stringify(r));

  // ---------- Magia Curar Ferimentos
  await fresh();
  const cure = SpellCatalog.get('cure_wounds');
  check('Curar Ferimentos: nível 1, só do clérigo, não é de ataque, custa 1 de Fadiga', cure.level === 1 && cure.heal === true && cure.classes.join() === 'cleric' && cure.cost === 1 && !SpellCatalog.isAttack('cure_wounds') && SpellCatalog.isAttack('fire_bolt'));
  check('só a clériga a conhece', SpellCatalog.forMember(m(helga)).some(s => s.id === 'cure_wounds') && !SpellCatalog.forMember(m(aelindra)).some(s => s.id === 'cure_wounds'));
  prog(other).hp -= 5; const before = prog(other).hp;
  r = Combat.heal(helga, 'cure_wounds', other, { rng: () => 0.99 });
  check('curou: Vida sobe (1d8 + Sabedoria), gasta 1 de Fadiga, avisa', r.ok && r.amount > 0 && prog(other).hp === before + r.amount && fatigueCalls.some(c => c[0] === helga && c[1] === 1) && /conjurou Curar Ferimentos/.test(allText()), JSON.stringify(r) + allText());
  check('não passa da Vida máxima', prog(other).hp <= m(other).derived.maxHp);
  {
    PI.forceCastD20(1); prog(other).hp = 2; const hp0 = prog(other).hp; fatigueCalls.length = 0; toasts.length = 0;
    const f = Combat.heal(helga, 'cure_wounds', other, { rng: () => 0.99 });
    check('Curar Ferimentos: dado 1 falha no teste de conjuração (gasta Fadiga, não cura, avisa sem números)', f.ok === false && f.reason === 'fizzled' && prog(other).hp === hp0 && fatigueCalls.some(c => c[0] === helga) && /(falhou desta vez|culatra)/.test(allText()) && !/\d/.test(allText().replace(/Helga|Aelindra|Sylvar|Durgan/g, '')), JSON.stringify(f) + allText());
    check('1 natural também drena Fadiga extra (a do custo da magia e a da penalidade)', fatigueCalls.filter(c => c[0] === helga).length === 2 && fatigueCalls.some(c => c[1] === PI.FUMBLE_FP) && /culatra/.test(allText()), JSON.stringify(fatigueCalls));
    PI.forceCastD20(null); fatigueCalls.length = 0; toasts.length = 0; prog(other).hp = hp0 + 0;
  }
  fatigueCalls.length = 0; toasts.length = 0;
  prog(other).hp = m(other).derived.maxHp;
  r = Combat.heal(helga, 'cure_wounds', other);
  check('Vida cheia e sem veneno: não conjura, não gasta Fadiga', !r.ok && r.reason === 'nothing_to_heal' && fatigueCalls.length === 0 && /não precisa/.test(allText()), JSON.stringify(r));
  Poison.apply(other); toasts.length = 0;
  r = Combat.heal(helga, 'cure_wounds', other, { rng: () => 0 });
  check('com veneno e Vida cheia: conjura e o veneno cessa', r.ok && r.curedPoison === true && !prog(other).poison && /veneno de .* cessou|expulsou/.test(allText()), JSON.stringify(r) + allText());
  r = Combat.heal(aelindra, 'cure_wounds', other);
  check('quem não é clérigo não conhece a magia', !r.ok && r.reason === 'unknown_spell');
  prog(other).hp = 0; PartyState.touch();
  r = Combat.heal(helga, 'cure_wounds', other, { rng: () => 0.5 });
  check('cura quem estava caído (volta a ter Vida)', r.ok && prog(other).hp > 0);
  // em combate: gasta o turno e só na vez
  Enemies.clear(); spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start({ opener: helga });
  prog(aelindra).hp -= 3;
  r = Combat.heal(helga, 'cure_wounds', aelindra, { rng: () => 0.5 });
  check('em combate a cura gasta o turno de quem conjura', r.ok && Turns.activeIndex() !== helga, 'ativo: ' + Turns.activeIndex());
  Turns.stop(); Enemies.clear();

  // ---------- Aranha gigante: catálogo e as 4 vagas
  await fresh();
  const sp = EnemyCatalog.get('giant_spider');
  check('aranha: ocupa 4 vagas, CA 14, 26 de Vida, ataque +5, 1d8+3, vulnerável a fogo, veneno', sp.size === 4 && sp.ac === 14 && sp.hp === 26 && sp.attackBonus === 5 && sp.damage === '1d8' && sp.damageBonus === 3 && sp.vulnerable.includes('fire') && sp.poison.dc === 11);
  check('o goblin continua ocupando 1 vaga', EnemyCatalog.get('goblin').size === 1 && EnemyCatalog.get('goblin').vulnerable.length === 0);
  check('as folhas de sprites da aranha existem', ['idle', 'attack'].every(k => fs.existsSync(path.join(base, sp[k].file))));
  const s1 = spawn('giant_spider', 2);
  check('a aranha ocupa a casa inteira: nenhum outro cabe', s1 && s1.slot === 0 && Enemies.create('goblin', 5, 8) === null && Enemies.count(5, 8) === 1);
  Enemies.clear();
  spawn('goblin', 2);
  check('casa com goblin não aceita a aranha', Enemies.create('giant_spider', 5, 8) === null);
  Enemies.clear();
  const g = spawn('goblin', 3), s2 = spawn('giant_spider', 2);
  check('o goblin não entra na casa da aranha ao andar', Enemies.move(g, 5, 8) === false && g.y === 7);
  check('a aranha não entra numa casa ocupada, mas entra numa livre', Enemies.move(s2, 5, 7) === false && Enemies.move(s2, 5, 9) === true && s2.y === 9);
  Enemies.clear();
  const s3 = spawn('giant_spider', 1);
  Enemies.damage(s3, 26);
  check('aranha derrotada libera a casa', Enemies.create('goblin', 5, 9) !== null);
  const RS = fs.readFileSync(path.join(root, 'render/enemies.js'), 'utf8');
  check('o desenho trata o gigante: centro da casa, sem encolher como grupo', /size >= Enemies\.MAX_PER_CELL\) return ENEMY_CENTER/.test(RS) && /type\.size < Enemies\.MAX_PER_CELL/.test(RS));

  // ---------- A mordida envenena
  await fresh();
  Enemies.clear();
  const spd = spawn('giant_spider', 1, { phase: 0 });
  // iniciativa: inimigos primeiro; ação: alvo 0, d20=15 (acerta), d8=4, depois o teste de resistência: 1 natural (falha)
  Turns.setRng(queue(...Array(4).fill(nat(1)), nat(20), 0, nat(15), 0.45, nat(1)));
  Turns.start();
  const hp1 = prog(0).hp;
  run(4000);
  check('a mordida acerta (1d8+3 = 7) e fere', prog(0).hp === hp1 - 7, hp1 + ' -> ' + prog(0).hp);
  check('quem não resistiu fica envenenado, com aviso', prog(0).poison === true && /envenenad/.test(allText()), allText());
  check('a mordida que envenena toca a gosma verde (venom), não o sangue', fxPlayed.some(f => f.kind === 'venom') && !fxPlayed.some(f => f.kind === 'blood'), JSON.stringify(fxPlayed.map(f => f.kind)));
  Turns.stop(); Enemies.clear();
  // resistiu
  await fresh();
  const spe = spawn('giant_spider', 1, { phase: 0 });
  Turns.setRng(queue(...Array(4).fill(nat(1)), nat(20), 0, nat(15), 0.45, nat(20)));
  Turns.start();
  run(4000);
  check('quando resiste, o golpe é sangue comum', fxPlayed.some(f => f.kind === 'blood') && !fxPlayed.some(f => f.kind === 'venom'));
  check('com 20 natural na resistência: o veneno não pega, com aviso', !prog(0).poison && /resistiu ao veneno/.test(allText()), allText());
  Turns.stop(); Enemies.clear();
  // errou: não envenena
  await fresh();
  spawn('giant_spider', 1, { phase: 0 });
  Turns.setRng(queue(...Array(4).fill(nat(1)), nat(20), 0, nat(2), 0.45, nat(1)));
  Turns.start();
  run(4000);
  check('se a mordida erra, nada de veneno', !prog(0).poison && prog(0).hp === m(0).derived.maxHp);
  Turns.stop(); Enemies.clear();
  // já envenenado: não rola de novo; o veneno age no começo do turno
  await fresh();
  Poison.apply(1); toasts.length = 0;
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1));
  const hpP = prog(1).hp;
  Turns.start();
  const act0 = Turns.activeIndex();
  Turns.pass(); Turns.pass(); Turns.pass(); Turns.pass();
  check('em combate o envenenado perde 1 de Vida no começo do turno dele', prog(1).hp <= hpP - 1 && /sofre com o veneno/.test(allText()), hpP + ' -> ' + prog(1).hp);
  Turns.stop(); Enemies.clear();
  // pode derrubar
  await fresh();
  Poison.apply(1); prog(1).hp = 1; toasts.length = 0;
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1));
  Turns.start();
  for (let k = 0; k < 6 && Turns.isActive() && prog(1).hp > 0; k++) Turns.pass();
  check('em combate o veneno pode levar a 0 de Vida (caído)', prog(1).hp === 0 && /caiu/.test(allText()), 'hp ' + prog(1).hp);
  Turns.stop(); Enemies.clear();

  // ---------- O descanso não cura quem está envenenado
  await fresh();
  const PF = fs.readFileSync(path.join(root, 'party/party-fatigue.js'), 'utf8');
  check('descanso: envenenado não recupera Vida (código) e avisa', /prog\.poison \? 0/.test(PF) && /rest\.poisoned/.test(PF));

  // ---------- Fraquezas e resistências de dano
  await fresh();
  const skel = EnemyCatalog.get('skeleton');
  eq('esqueleto: vulnerável a contundente, resistente a perfurante', [skel.vulnerable, skel.resistant], [['bludgeoning'], ['piercing']]);
  eq('afinidades', [CombatRules.affinity(skel, 'bludgeoning'), CombatRules.affinity(skel, 'piercing'), CombatRules.affinity(skel, 'slashing'), CombatRules.affinity(sp, 'fire')], ['vulnerable', 'resistant', null, 'vulnerable']);
  eq('dobro e metade (mínimo 1)', [CombatRules.applyAffinity(5, 'vulnerable'), CombatRules.applyAffinity(5, 'resistant'), CombatRules.applyAffinity(1, 'resistant'), CombatRules.applyAffinity(0, 'vulnerable')], [10, 2, 1, 0]);
  eq('tipos de dano das magias', ['fire_bolt', 'ray_of_frost', 'magic_missile', 'sacred_flame', 'fireball', 'lightning_bolt'].map(id => SpellCatalog.get(id).damageType), ['fire', 'cold', 'force', 'radiant', 'fire', 'lightning']);
  // arma contundente (maça) contra o esqueleto: dobro
  const mace = [0, 1].find(i => (prog(i).hands.right && (prog(i).hands.right.id || prog(i).hands.right)) === 'mace');
  check('há um personagem de maça na frente', mace !== undefined);
  const pr = CombatRules.profile(m(mace));
  const fixed = () => 0.5; // d20 = 11, dados no meio
  const base1 = CombatRules.resolve(pr, { ac: 5, vulnerable: [], resistant: [] }, fixed);
  const dbl = CombatRules.resolve(pr, skel.ac > 5 ? Object.assign({}, skel, { ac: 5 }) : skel, fixed);
  check('maça contra esqueleto: o dobro do dano comum', base1.hit && dbl.affinity === 'vulnerable' && dbl.damage === base1.damage * 2, base1.damage + ' x ' + dbl.damage);
  const bow = CombatRules.profile(Object.assign({}, m(0), { character: { progress: { hands: { right: 'shortbow', left: null } } } }));
  check('arco contra esqueleto: metade (resistente a perfurante)', (() => { const o = CombatRules.resolve(Object.assign({}, bow, { attackBonus: 20 }), Object.assign({}, skel, { ac: 5 }), fixed); return o.affinity === 'resistant' && o.damage >= 1; })());
  // Combat.attack: aviso
  Enemies.clear();
  const sk = spawn('skeleton', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start({ opener: mace });
  toasts.length = 0;
  Combat.attack(mace, sk, { rng: queue(nat(18), 0.5, 0.5, 0.5) });
  check('ataque contundente no esqueleto: aviso "sofre muito"', /sofre muito com isso/.test(allText()), allText());
  Turns.stop(); Enemies.clear();
  // magia de fogo na aranha
  await fresh();
  const spi = spawn('giant_spider', 2, { phase: 0 });
  toasts.length = 0;
  Turns.setRng(initPartyFirst(1));
  Combat.cast(aelindra, 'magic_missile', spi, { rng: () => 0.5 });   // força: sem afinidade
  const dmgForce = spi.hp;
  check('Dardo Mágico (força) na aranha: sem fraqueza', dmgForce === 26 - 3 * (Math.floor(0.5 * 4) + 1 + 1), String(dmgForce));
  Turns.stop(); Enemies.clear();
  await fresh();
  const spi2 = spawn('giant_spider', 2, { phase: 0 });
  Turns.setRng(initPartyFirst(1));
  toasts.length = 0;
  Combat.cast(aelindra, 'fire_bolt', spi2, { rng: queue(nat(18), 0.5) });
  check('Raio de Fogo na aranha: o dobro (1d10 médio = 6 → 12) e aviso', spi2.hp === 26 - 12 && /sofre muito/.test(allText()), spi2.hp + ' ' + allText());
  Turns.stop(); Enemies.clear();

  // ---------- Fuga
  await fresh();
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) dungeonMap[y][x] = 0;
  Enemies.clear();
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start();
  eq('fuga: botão existe no HUD e a barra o mostra só na vez da equipe', /turn-bar-flee/.test(fs.readFileSync(path.join(root, 'combat/turns-hud.js'), 'utf8')) && /fleeBtn\.hidden = !mine/.test(fs.readFileSync(path.join(root, 'combat/turns-hud.js'), 'utf8')), true);
  Turns.setRng(queue(nat(1)));
  r = Turns.flee();
  check('1 natural: a fuga falha, a vez passa e a batalha continua', r.ok && !r.fled && Turns.isActive() && /fecharam o caminho/.test(allText()), JSON.stringify(r) + allText());
  Turns.stop(); Enemies.clear();
  await fresh();
  const gob = spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start();
  Turns.setRng(queue(nat(20)));
  r = Turns.flee();
  check('20 natural: escapou; a batalha acaba, a equipe recua uma casa (para trás)', r.ok && r.fled && !Turns.isActive() && player.x === 5 && player.y === 11 && ended.includes('fled'), JSON.stringify(r) + ' pos ' + player.x + ',' + player.y);
  check('o goblin continua vivo e entra na perseguição', gob.hp > 0 && Pursuit.active() && Pursuit.count() === 1);
  check('aviso de fuga', /escapou/.test(allText()), allText());
  // perseguição: o goblin está a 2 casas (5,9) -> (5,11)? ele se aproxima e a batalha recomeça
  Pursuit.tick();
  check('a perseguição move o goblin para perto', Math.abs(gob.y - player.y) <= 1, 'goblin ' + gob.y + ' jogador ' + player.y);
  check('ao alcançar a equipe a batalha recomeça', Turns.isActive() || (Pursuit.tick(), Turns.isActive()));
  Turns.stop(); Pursuit.stop(); Enemies.clear();
  // sem para onde recuar
  await fresh();
  const wall = [[5, 11], [4, 10], [6, 10]]; wall.forEach(([x, y]) => { dungeonMap[y][x] = 1; });
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start();
  Turns.setRng(queue(nat(20)));
  const who = Turns.activeIndex();
  r = Turns.flee();
  check('encurralados: não foge e NÃO gasta a vez', !r.ok && r.reason === 'blocked' && Turns.activeIndex() === who && /encurralada/.test(allText()), JSON.stringify(r));
  wall.forEach(([x, y]) => { dungeonMap[y][x] = 0; });
  Turns.stop(); Enemies.clear();
  // pelo lado, quando atrás está bloqueado
  await fresh();
  dungeonMap[11][5] = 1;
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start();
  Turns.setRng(queue(nat(20)));
  r = Turns.flee();
  check('atrás bloqueado: recua para o lado', r.ok && r.fled && player.y === 10 && player.x === 4, player.x + ',' + player.y);
  dungeonMap[11][5] = 0;
  Turns.stop(); Pursuit.stop(); Enemies.clear();
  // dificuldade: aranha pesa mais que um goblin
  await fresh();
  spawn('giant_spider', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start();
  const dexm = m(Turns.activeIndex()).derived.abilities.dex.mod;
  const need = 12 - dexm;                       // CD 8 + 4 = 12
  Turns.setRng(queue(nat(Math.max(2, need - 1))));
  r = Turns.flee();
  const failedSpider = !r.fled;
  Turns.stop(); Enemies.clear();
  await fresh();
  spawn('giant_spider', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1)); Turns.start();
  Turns.setRng(queue(nat(Math.min(19, Math.max(2, need)))));
  r = Turns.flee();
  check('CD da fuga contra a aranha é 12 (Destreza + d20)', (need - 1 < 2 || failedSpider) && (need > 19 || r.fled), 'need ' + need + ' ' + JSON.stringify(r));
  Turns.stop(); Pursuit.stop(); Enemies.clear();
  // a perseguição desiste
  await fresh();
  const far = spawn('goblin', 6, { phase: 0 });
  Pursuit.begin([far]);
  for (let k = 0; k < Pursuit.GIVE_UP_STEPS + 6 && Pursuit.active(); k++) { Pursuit.tick(); if (Turns.isActive()) break; }
  check('a perseguição termina (alcançou ou desistiu)', Turns.isActive() || !Pursuit.active());
  Turns.stop(); Pursuit.stop(); Enemies.clear();

  // ---------- Surpresa
  await fresh();
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initFoesFirst(1));
  Turns.start({ surprise: 'enemies' });
  check('inimigos surpreendidos: perdem o primeiro turno e a equipe age', Turns.phase() === 'party' && /pego desprevenido/.test(allText()), Turns.phase() + allText());
  Turns.stop(); Enemies.clear();
  await fresh();
  spawn('goblin', 1, { phase: 0 });
  Turns.setRng(initPartyFirst(1));
  Turns.start({ surprise: 'party' });
  check('equipe surpreendida: ninguém age no primeiro turno e o goblin ataca antes', Turns.phase() === 'enemy' && /perde a vez/.test(allText()), Turns.phase() + allText());
  Turns.stop(); Enemies.clear();

  // ---------- Emboscada do descanso
  await fresh();
  check('composição no mapa 1: só goblins (2 ou 3)', (() => { const c = Ambush.compose(1, queue(0.1, 0.9, 0.9, 0.9, 0.9)); return c.length >= 2 && c.every(t => t === 'goblin'); })());
  eq('mapa 3, sorteio baixo: a aranha gigante sozinha', Ambush.compose(3, queue(0.1)), ['giant_spider']);
  check('mapa 2 não tem aranha', Ambush.compose(2, () => 0.0).every(t => t !== 'giant_spider'));
  check('grupo nunca passa de 4', Array.from({ length: 50 }, () => Ambush.compose(5, Math.random)).every(c => c.length <= 4));
  const where = Ambush.spot();
  check('o grupo aparece na casa à frente', where && where.x === 5 && where.y === 9 && where.dir === 0);
  dungeonMap[9][5] = 1;
  const side = Ambush.spot();
  dungeonMap[9][5] = 0;
  check('com a frente fechada, aparece ao lado e a equipe se vira', side && side.dir === 1 && side.x === 6 && side.y === 10, JSON.stringify(side));
  const made = Ambush.trigger({ outcome: 'normal' }, { mapIndex: 1, rng: queue(0.9, 0.9, 0.9, 0.9, 0.9) });
  check('a emboscada cria os inimigos e começa a batalha', made.length >= 2 && Turns.isActive() && Enemies.all().length === made.length);
  Turns.stop(); Enemies.clear();
  await fresh();
  Turns.setRng(initFoesFirst(3));
  const madeA = Ambush.trigger({ outcome: 'alert' }, { mapIndex: 1, rng: queue(0.9, 0.9, 0.9, 0.9, 0.9) });
  check('"alert": os inimigos perdem o primeiro turno', madeA.length > 0 && /pego desprevenido/.test(allText()));
  Turns.stop(); Enemies.clear();
  await fresh();
  Turns.setRng(() => 0.5);   // empate nos dados: a equipe vem primeiro e perde a vez
  Ambush.trigger({ outcome: 'surprised' }, { mapIndex: 1, rng: queue(0.9, 0.9, 0.9, 0.9, 0.9) });
  check('"surprised": a equipe perde o primeiro turno', /perde a vez/.test(allText()));
  Turns.stop(); Enemies.clear();
  await fresh();
  const spiderAmb = Ambush.trigger({ outcome: 'normal' }, { mapIndex: 4, rng: queue(0.1) });
  check('mapa 4: a emboscada pode ser a aranha (uma só, 4 vagas)', spiderAmb.length === 1 && spiderAmb[0].typeId === 'giant_spider');
  Turns.stop(); Enemies.clear();
  const PFs = fs.readFileSync(path.join(root, 'party/party-fatigue.js'), 'utf8');
  check('o descanso chama a emboscada ao terminar (com ou sem tela)', (PFs.match(/startAmbush\(result, o\)/g) || []).length === 3 && !/noCombatYet/.test(PFs));

  // ---------- Carga no navegador e textos
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  const at = f => html.indexOf('js/' + f);
  check('index.html carrega poison antes de party-fatigue, e pursuit/ambush depois de turns', at('party/poison.js') > 0 && at('party/poison.js') < at('party/party-fatigue.js') && at('combat/pursuit.js') > at('combat/turns.js') && at('combat/ambush.js') > at('combat/turns.js'));
  const hud = fs.readFileSync(path.join(root, 'party/party-hud.js'), 'utf8');
  check('HUD: marca de envenenado (☠) e botões de cura por aliado no painel de magias', /party-poison-tag/.test(hud) && /Combat\.heal/.test(hud) && /party-spell-allies/.test(hud));
  const css = fs.readFileSync(path.join(base, 'css', 'party.css'), 'utf8');
  check('HUD: flash verde no cartão a cada Vida perdida por veneno (ligado ao Poison.onTick)', /function flashPoison/.test(hud) && /Poison\.onTick\(flashPoison\)/.test(hud));
  check('CSS: envenenado tem fundo verde-escuro e flash verde a cada perda', /\.party-slot\.poisoned \{ background:/.test(css) && /\.party-slot\.poisoned\.poison-flash \{ animation: poisonFlash/.test(css) && /@keyframes poisonFlash/.test(css));
  check('CSS: envenenado, botão de fuga e painel de magias com os botões de cura', /\.party-slot\.poisoned/.test(css) && /\.turn-bar-flee/.test(css) && /\.party-spell-allies/.test(css));
  const keys = ['poison.applied', 'poison.applied.female', 'poison.resisted', 'poison.hurt', 'poison.cured.antidote', 'poison.cured.cleric', 'poison.none', 'poison.tag.title', 'spell.cure_wounds', 'spell.cure_wounds.desc', 'spell.heal', 'spell.heal.cure', 'spell.heal.none', 'scroll.heal.cure',
    'turn.flee', 'turn.flee.title', 'turn.flee.blocked', 'turn.flee.fail', 'turn.flee.success', 'turn.surprised', 'turn.enemySurprised', 'combat.affinity.vulnerable', 'combat.affinity.resistant', 'enemy.giant_spider', 'item.potion_antidote', 'rest.poisoned'];
  const missing = keys.filter(k => I18n.t(k) === k || I18n.t(k) === '');
  check('todos os textos novos existem em pt-BR', missing.length === 0, missing.join(','));

  console.log('\n  Testes da etapa 5 aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('  FALHAS:'); failures.forEach(f => console.log('   - ' + f)); process.exit(1); }
})();
