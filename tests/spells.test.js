/**
 * tests/spells.test.js
 * Etapa 4 do combate: magias de ataque (truques e magias de 1º nível de quem conjura), pergaminhos de ataque (Dardo Mágico, Bola de Fogo,
 * Bola de Gelo, Relâmpago), área (casa e linha), custo de Fadiga, turnos e os cinco efeitos na tela. Usa os arquivos reais. Rode:   node tests/spells.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'combat/spells.js',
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
return { player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const nat = n => (n - 0.5) / 20;
const queue = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const m = i => PartyState.getMember(i);
const prog = i => m(i).character.progress;
const last = () => toasts[toasts.length - 1] && toasts[toasts.length - 1].m;
const allText = () => toasts.map(t => t.m).join(' | ');
let now = 5000000;
Enemies.setClock(() => now); Turns.setClock(() => now); Combat.setClock(() => now);
async function fresh() {
  await PartyState.init();
  Turns.stop(); Enemies.clear();
  player.x = 5; player.y = 10; player.dir = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS);
}
const spawn = (type, d, opts) => Enemies.create(type, 5, 10 - d, opts);

(async function () {
  // ---------- Catálogo
  await fresh();
  const ids = i => SpellCatalog.forMember(m(i)).map(s => s.id);
  eq('Aelindra (maga) conhece: Raio de Fogo, Raio de Gelo, Dardo Mágico, Sono e Riso Incontrolável', ids(3), ['fire_bolt', 'ray_of_frost', 'magic_missile', 'sleep', 'hideous_laughter']);
  eq('Helga (clériga) conhece: Chama Sagrada, Raio Guia, Comando, Maldição e Curar Ferimentos', ids(1), ['sacred_flame', 'guiding_bolt', 'command', 'bane', 'cure_wounds']);
  eq('quem não conjura (guerreiro, ladino) não tem magias', [ids(0), ids(2)], [[], []]);
  eq('as de pergaminho (nível 3) não entram na lista de ninguém', SpellCatalog.all().filter(s => s.scrollOnly).map(s => s.id), ['fireball', 'ice_ball', 'lightning_bolt']);
  check('custo de Fadiga: truque 1, 1º nível 1, nível 3 = 3', SpellCatalog.get('fire_bolt').cost === 1 && SpellCatalog.get('magic_missile').cost === 1 && SpellCatalog.get('fireball').cost === 3);
  check('todo elemento tem animação (arcane, fire, ice, lightning, holy)', SpellCatalog.all().every(s => ['arcane', 'fire', 'ice', 'lightning', 'holy'].includes(s.element)));
  check('nomes e descrições em português', SpellCatalog.get('magic_missile').name === 'Dardo Mágico' && SpellCatalog.get('fireball').name === 'Bola de Fogo' && SpellCatalog.get('ice_ball').name === 'Bola de Gelo' && SpellCatalog.get('lightning_bolt').name === 'Relâmpago' && SpellCatalog.all().every(s => s.description.length > 10));

  // ---------- Regras puras
  const sp = id => SpellCatalog.get(id);
  const caster = { attackBonus: 5, saveDc: 13 };
  const gobE = { typeId: 'goblin', x: 5, y: 9, slot: 0 };
  let r = CombatRules.resolveSpell(sp('fire_bolt'), caster, [gobE], queue(nat(10), 0.5));
  eq('Raio de Fogo: 10 + 5 = 15 contra CA 15 acerta; 1d10 (6)', [r[0].hit, r[0].damage], [true, 6]);
  r = CombatRules.resolveSpell(sp('fire_bolt'), caster, [gobE], queue(nat(9), 0.5));
  eq('Raio de Fogo: 9 + 5 = 14 erra', [r[0].hit, r[0].damage], [false, 0]);
  r = CombatRules.resolveSpell(sp('fire_bolt'), { attackBonus: -20, saveDc: 1 }, [gobE], queue(nat(20), 0, 0));
  eq('20 natural: acerta e é crítico (dados em dobro)', [r[0].hit, r[0].crit, r[0].damage], [true, true, 2]);
  r = CombatRules.resolveSpell(sp('fire_bolt'), { attackBonus: 50, saveDc: 1 }, [gobE], queue(nat(1)));
  eq('1 natural: erra sempre', [r[0].hit, r[0].fumble], [false, true]);
  r = CombatRules.resolveSpell(sp('magic_missile'), caster, [gobE], queue(0, 0, 0));
  eq('Dardo Mágico: 3 dardos de 1d4+1, nunca erra (mínimo 6)', [r[0].hit, r[0].damage], [true, 6]);
  r = CombatRules.resolveSpell(sp('magic_missile'), caster, [gobE], queue(0.99, 0.99, 0.99));
  eq('Dardo Mágico no máximo: 3 × 5 = 15', r[0].damage, 15);
  // resistência: goblin DES 14 (+2) contra CD 13: precisa de 11 ou mais
  const fb = sp('fireball');
  r = CombatRules.resolveSpell(fb, caster, [gobE, { typeId: 'skeleton', x: 5, y: 9, slot: 1 }], queue(...Array(8).fill(0.5), nat(10), nat(11)));
  eq('Bola de Fogo: dano rolado uma vez (8d6 com dado 4 = 32); quem falha na resistência leva tudo, quem passa leva metade', [r[0].saved, r[0].damage, r[1].saved, r[1].damage], [false, 32, true, 16]);
  r = CombatRules.resolveSpell(sp('sacred_flame'), caster, [gobE], queue(0.5, nat(15)));
  eq('Chama Sagrada: quem resiste não leva nada (e não conta como atingido)', [r[0].saved, r[0].damage, r[0].hit], [true, 0, false]);
  const alive = [{ x: 5, y: 9, slot: 0 }, { x: 5, y: 9, slot: 2 }, { x: 5, y: 8, slot: 0 }, { x: 6, y: 9, slot: 0 }];
  const dist = e => (e.x === 5 ? 10 - e.y : null);
  eq('área "casa": todos os da casa do alvo', CombatRules.spellTargets(sp('fireball'), alive[0], alive, dist).length, 2);
  eq('área "linha": todos os da linha reta à frente (3), menos o da casa ao lado', CombatRules.spellTargets(sp('lightning_bolt'), alive[0], alive, dist).length, 3);
  eq('um alvo só', CombatRules.spellTargets(sp('fire_bolt'), alive[0], alive, dist).length, 1);

  // ---------- Conjurar em combate
  await fresh();
  const g1 = spawn('goblin', 1);
  let res = Combat.cast(3, 'fire_bolt', null, { rng: queue(nat(15), 0.99) });     // Aelindra, na retaguarda
  check('a maga na retaguarda conjura (magia alcança de qualquer fileira) e derrota o goblin com o dano máximo', res.ok === true && res.killed === 1 && g1.hp === 0, JSON.stringify(res));
  eq('conjurar truque gasta 1 de Fadiga', fatigueCalls[0], [3, 1]);
  check('animação de fogo, da equipe, no inimigo', fxPlayed.length === 1 && fxPlayed[0].kind === 'fire' && fxPlayed[0].opts.from === 'party' && fxPlayed[0].opts.targets.length === 1);
  check('avisos: conjurou e derrotou, sem números', /Aelindra Lúmen conjurou Raio de Fogo!/.test(allText()) && /foi derrotado/.test(allText()) && toasts.filter(t => !/dobrões/.test(t.m)).every(t => !/\d/.test(t.m)), allText());

  await fresh();
  const s1 = spawn('skeleton', 1);
  res = Combat.cast(3, 'fire_bolt', s1, { rng: queue(nat(1)) });
  check('errou: a magia errou, vento não, e o inimigo está inteiro', res.ok && res.hit === false && s1.hp === 13 && /errou/.test(allText()), allText());
  now += 1000; Turns.stop();
  res = Combat.cast(3, 'ray_of_frost', s1, { rng: queue(nat(18), 0.5) });
  check('Raio de Gelo acerta: ferimento descrito em palavras', res.ok && res.hit && s1.hp < 13 && /atingiu o Esqueleto/.test(allText()) && fxPlayed[fxPlayed.length - 1].kind === 'ice', allText());

  // alcance e fileira de trás
  await fresh();
  const farE = spawn('goblin', 4), back = spawn('goblin', 1, { slot: 2 }); spawn('goblin', 1, { slot: 0 });
  res = Combat.cast(3, 'magic_missile', back, { rng: queue(0.5, 0.5, 0.5) });
  check('magia atinge a fileira de trás mesmo com a da frente de pé', res.ok === true && back.hp < 7, JSON.stringify(res));
  now += 1000; Turns.stop();
  res = Combat.cast(3, 'fire_bolt', farE, { rng: queue(nat(15), 0.5) });
  check('alcança 4 casas', res.ok === true, JSON.stringify(res));
  await fresh();
  Enemies.create('goblin', 5, 4);
  res = Combat.cast(3, 'fire_bolt');
  check('a 6 casas: longe demais', res.ok === false && res.reason === 'too_far' && /longe demais/.test(last()), last());
  await fresh();
  eq('sem inimigo', [Combat.cast(3, 'fire_bolt').reason], ['no_enemy']);
  spawn('goblin', 1);
  res = Combat.cast(0, 'fire_bolt');
  check('quem não conjura (Durgan) não lança', res.ok === false && res.reason === 'cannot_cast' && /não sabe conjurar/.test(last()), last());
  res = Combat.cast(3, 'sacred_flame');
  check('magia de outra classe (Chama Sagrada, da clériga) a maga não conhece', res.ok === false && res.reason === 'unknown_spell', last());
  prog(3).hp = 0; PartyState.touch();
  eq('caído não conjura', Combat.cast(3, 'fire_bolt').reason, 'down');

  // área em pergaminho: casa inteira
  await fresh();
  const grp = [spawn('goblin', 1), spawn('goblin', 1), spawn('skeleton', 1), spawn('goblin', 1)];
  Enemies.setTarget(grp[0]);
  prog(3).inventory.push({ id: 'scroll_fireball', count: 2 });
  const slotF = prog(3).inventory.findIndex(x => (x.id || x) === 'scroll_fireball');
  fatigueCalls.length = 0;
  Turns.setRng(queue(...Array(4).fill(nat(20)), ...Array(4).fill(nat(1))));
  let u = PI.use(3, slotF, queue(0.3, nat(2), nat(2), nat(2), nat(2)));
  check('Bola de Fogo em pergaminho: acerta a casa toda; quem falha na resistência leva o dano cheio', u.ok === true && u.silent === true && grp.filter(e => e.hp <= 0).length >= 3, JSON.stringify(u) + ' ' + grp.map(e => e.hp));
  check('a pilha do pergaminho gastou 1 (2 -> 1)', prog(3).inventory[slotF].count === 1 && fatigueCalls.length === 0);
  check('animação de fogo de área nos pontos atingidos', fxPlayed[0].kind === 'fire' && fxPlayed[0].opts.big === true && fxPlayed[0].opts.targets.length >= 3);
  check('resumo da área sem números de dados (a contagem de inimigos pode aparecer)', /inimigos foram atingidos/.test(allText()) && /derrotados/.test(allText()), allText());
  check('o pergaminho abriu o combate e gastou o turno só uma vez', Turns.isActive() && Turns.activeIndex() !== 3, String(Turns.activeIndex()));
  Turns.stop(); Enemies.clear();

  // pergaminho: nada a atacar -> não gasta
  await fresh();
  prog(3).inventory.push('scroll_ice');
  const slotI = prog(3).inventory.length - 1;
  u = PI.use(3, slotI);
  check('sem inimigo, o pergaminho não se gasta', u.ok === false && u.reason === 'no_enemy' && u.kind === 'attack' && prog(3).inventory.length === slotI + 1);
  prog(0).inventory.push('scroll_ice');
  u = PI.use(0, prog(0).inventory.length - 1);
  eq('quem não conjura não lê pergaminho de ataque', [u.ok, u.reason], [false, 'cannot_cast']);
  spawn('goblin', 1);
  u = PI.use(3, slotI, queue(0.5, nat(2)));
  check('Bola de Gelo: efeito de gelo e o pergaminho some da bolsa', u.ok === true && fxPlayed.some(f => f.kind === 'ice') && !prog(3).inventory.includes('scroll_ice'));
  Turns.stop(); Enemies.clear();

  // relâmpago: linha reta
  await fresh();
  const l1 = spawn('goblin', 1), l2 = spawn('goblin', 2), l3 = spawn('skeleton', 3), off = Enemies.create('goblin', 6, 9);
  prog(1).inventory.push('scroll_lightning');
  u = PI.use(1, prog(1).inventory.length - 1, queue(0.99, nat(2), nat(2), nat(2)));
  check('Relâmpago: atinge os três da linha, e não o da casa ao lado', l1.hp <= 0 && l2.hp <= 0 && l3.hp < 13 && off.hp === 7, [l1.hp, l2.hp, l3.hp, off.hp].join());
  check('animação do raio, um para cada atingido', fxPlayed[0].kind === 'lightning' && fxPlayed[0].opts.targets.length === 3);
  Turns.stop(); Enemies.clear();

  // Dardo Mágico em pergaminho
  await fresh();
  const mm = spawn('skeleton', 2);
  prog(3).inventory.push('scroll_missile');
  u = PI.use(3, prog(3).inventory.length - 1, queue(0.5, 0.5, 0.5));
  check('Dardo Mágico em pergaminho: dardos de energia', u.ok && fxPlayed[0].kind === 'arcane' && mm.hp < 13);
  Turns.stop(); Enemies.clear();

  // turnos: só na vez, e conjurar gasta o turno e a Fadiga
  await fresh();
  const tg = spawn('skeleton', 1);
  Turns.setRng(queue(nat(1), nat(1), nat(1), nat(20), nat(1))); Turns.start();
  eq('Aelindra tem a maior iniciativa', Turns.activeIndex(), 3);
  res = Combat.cast(1, 'sacred_flame');
  check('Helga fora da vez não conjura', res.ok === false && res.reason === 'not_turn' && tg.hp === 13, allText());
  res = Combat.cast(3, 'magic_missile', null, { rng: queue(0.5, 0.5, 0.5) });
  check('Aelindra conjura na vez dela: gasta 1 de Fadiga e o turno', res.ok && fatigueCalls.some(c => c[0] === 3 && c[1] === 1) && Turns.activeIndex() !== 3);
  Turns.stop(); Enemies.clear();
  // Raio Guia da clériga
  await fresh();
  const gb = spawn('skeleton', 1);
  res = Combat.cast(1, 'guiding_bolt', gb, { rng: queue(nat(20), 0.99, 0.99, 0.99, 0.99, 0.99, 0.99, 0.99, 0.99) });
  check('Raio Guia da Helga: luz sagrada derruba o esqueleto com um crítico', res.ok && res.killed === 1 && fxPlayed[0].kind === 'holy', JSON.stringify(res));
  Turns.stop(); Enemies.clear();

  // ---------- Efeitos na tela (o CombatFx real, com um contexto simulado)
  const FX = new Function(read('render/combat-fx.js') + '\nreturn CombatFx;')();
  const calls = [];
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient') ? () => ({ addColorStop() {} }) : (...a) => { calls.push(k); }, set: () => true });
  for (const kind of ['arcane', 'fire', 'ice', 'lightning', 'holy']) {
    check('efeito ' + kind + ' tem duração', FX.DURATION[kind] >= 600 && FX.DURATION[kind] <= 1200);
    let drewAll = true, threw = null;
    try {
      for (let k = 0; k < 20; k++) {
        calls.length = 0;
        const fx = { kind, start: 0, from: 'party', ox: 0.5, oy: 0.5, targets: [{ x: 0.3, y: 0.55 }, { x: 0.7, y: 0.5 }], big: k % 2 === 0, seed: 3 };
        const on = FX.drawOn(ctx, 800, 600, fx, FX.DURATION[kind] * (k + 0.5) / 20);
        if (!on || calls.length === 0) drewAll = false;
      }
    } catch (e) { threw = e.message; }
    check('efeito ' + kind + ' desenha em todo o intervalo (um ou vários alvos) sem erro', drewAll && threw === null, threw || 'sem desenho');
    check('efeito ' + kind + ' termina', FX.drawOn(ctx, 800, 600, { kind, start: 0, from: 'party', seed: 1 }, FX.DURATION[kind] + 1) === false);
  }
  const f = FX.play('fire', { from: 'party', targets: [{ x: 0.4, y: 0.5 }], big: true });
  check('play() guarda alvos e área', f && f.targets.length === 1 && f.big === true);
  FX.stop();

  // ---------- Ligações: itens, loot, interface, textos
  for (const [id, spell] of [['scroll_missile', 'magic_missile'], ['scroll_fireball', 'fireball'], ['scroll_ice', 'ice_ball'], ['scroll_lightning', 'lightning_bolt']]) {
    const it = ItemCatalog.get(id);
    check('item ' + id + ': pergaminho empilhável que conjura ' + spell, it && it.type === 'scroll' && it.stackable && it.effect.spell === spell && SpellCatalog.has(spell) && fs.existsSync(path.join(base, it.icon)) && fs.existsSync(path.join(base, 'assets/items/floor/' + id + '.png')));
  }
  const loot = fs.readFileSync(path.join(root, 'items', 'loot-tables.js'), 'utf8');
  check('os pergaminhos de ataque entram no sorteio (Dardo Mágico incomum; os de nível 3 raros)', /scroll_missile/.test(loot) && /scroll_fireball/.test(loot) && /scroll_ice/.test(loot) && /scroll_lightning/.test(loot));
  const hud = read('party/party-hud.js');
  check('o painel de magias (abaixo do Descansar, sem botão para abrir) chama Combat.cast e Combat.heal', /party-spell-panel/.test(hud) && !/party-spell-btn/.test(hud) && /renderSpellPanel/.test(hud) && /party-spell-desc/.test(hud) && /Combat\.cast\(index, sp\.id\)/.test(hud) && /Combat\.heal\(index, sp\.id, ai\)/.test(hud) && /SpellCatalog\.forMember/.test(hud));
  const css = fs.readFileSync(path.join(base, 'css', 'party.css'), 'utf8');
  check('CSS do painel de magias e dos botões', /\.party-spell-panel\.visible \{ display: block/.test(css) && /\.party-spell-option/.test(css) && !/party-spell-btn/.test(css));
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  check('index.html carrega spells.js antes de combat-rules.js', html.indexOf('js/combat/spells.js') > 0 && html.indexOf('js/combat/spells.js') < html.indexOf('js/combat/combat-rules.js'));
  const keys = new Set();
  for (const file of ['combat/combat.js', 'combat/spells.js', 'party/party-hud.js']) for (const mm of read(file).matchAll(/I18n\.t\('([^']+)'/g)) keys.add(mm[1]);
  for (const s of SpellCatalog.all()) { keys.add('spell.' + s.id); keys.add('spell.' + s.id + '.desc'); }
  const missing = [...keys].filter(k => !k.endsWith('.')).filter(k => G.I18n.t(k, { name: 'X' }) === k);
  eq('todas as chaves de texto das magias existem', missing, []);

  console.log('\nTestes das magias (etapa 4) aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
