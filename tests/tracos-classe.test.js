/**
 * tests/tracos-classe.test.js
 * Traços de classe com efeito (segunda leva): Indomável, Esquiva Sobrenatural, Recuperação Arcana, Evocação Potente, Esculpir Magias, Domínio da Vida, Curandeiro Abençoado, Golpe Divino, Canalizar Divindade, Destruir Mortos-Vivos, Aura de Proteção e de Coragem, Saúde Divina, Inimigo Favorito. Usa os arquivos reais. Rode:   node tests/tracos-classe.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/class-features.js', 'party/poison.js', 'party/paralysis.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/battle-hints.js', 'combat/combat.js'];
const source = `
const TILE_FREE = 0, MAP_SIZE = 40;
const dungeonMap = []; for (let y = 0; y < 40; y++) { dungeonMap.push(new Array(40).fill(0)); }
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
function renderFirstPerson() {}
const fxPlayed = []; const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
const document = { hidden: false };
const Rng = { random: Math.random };
const fatigueCalls = []; const PartyFatigue = { strikeCost: item => (item && item.twoHanded ? 0.25 : 0.2), weaponStrike(i, w) { fatigueCalls.push([i, w && w.twoHanded ? 2 : 1]); return { ok: true }; }, spendForAction(i, c) { fatigueCalls.push([i, c]); return { ok: true }; } };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { Poison, Paralysis, player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, ClassFeatures, BattleHints, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { Poison, Paralysis, Status, ClassFeatures, BattleHints, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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
  Turns.stop(); Enemies.clear(); ClassFeatures.reset();
  player.x = 5; player.y = 10; player.dir = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS);
}
// Um personagem de mentira com os traços dados.
const fake = (name, cls, feats, extra) => Object.assign({
  character: { identity: { name, class: cls, gender: 'male' }, progress: { hp: 20, fp: 5, poison: false } },
  derived: { level: 10, maxHp: 30, maxFp: 20, features: feats.map(id => ({ id })), abilities: { con: { mod: 1 }, cha: { mod: 3 }, int: { mod: 4 }, wis: { mod: 3 } }, spellcasting: { saveDc: 14, attackBonus: 6 } }
}, extra || {});
const withParty = (list, fn) => { const old = PartyState.getMembers; PartyState.getMembers = () => list; try { fn(); } finally { PartyState.getMembers = old; } };

(async function () {
  await fresh();
  // ---------- Indomável
  const fig = fake('Teste Guerreiro', 'fighter', ['indomitable']);
  withParty([fig], () => {
    check('sem o traço, o teste que falha continua falhado', ClassFeatures.save(fake('X', 'rogue', []), 18, queue(nat(5), nat(20)), 'poison') === false);
    check('Indomável: falhou (5+1<18), repete e passa (20+1>=18)', ClassFeatures.save(fig, 18, queue(nat(5), nat(20)), 'poison') === true);
    check('só uma vez por descanso: o segundo teste falhado fica falhado', ClassFeatures.save(fig, 18, queue(nat(5), nat(20)), 'poison') === false);
    ClassFeatures.onRest({ completed: true, recovered: [] });
    check('descansar renova o Indomável', ClassFeatures.save(fig, 18, queue(nat(5), nat(20)), 'poison') === true);
  });
  // ---------- Saúde Divina, Aura de Proteção e de Coragem
  const pal = fake('Teste Paladino', 'paladin', ['divine_health', 'aura_of_protection', 'aura_of_courage']);
  const ally = fake('Teste Aliado', 'rogue', []);
  withParty([pal, ally], () => {
    check('Saúde Divina: nunca é envenenado', ClassFeatures.save(pal, 30, queue(nat(1)), 'poison') === true);
    check('o aliado não tem Saúde Divina', ClassFeatures.save(ally, 30, queue(nat(1)), 'poison') === false);
    check('Aura de Proteção: o aliado soma o Carisma (3): 10+1+3 = 14 passa CD 14', ClassFeatures.save(ally, 14, queue(nat(10)), 'poison') === true);
    check('Aura de Proteção: 9+1+3 = 13 não passa CD 14', ClassFeatures.save(ally, 14, queue(nat(9)), 'poison') === false);
    check('Aura de Coragem: vantagem contra paralisia (o melhor de dois dados)', ClassFeatures.save(ally, 17, queue(nat(2), nat(14)), 'paralysis') === true);
    check('mas não contra veneno', ClassFeatures.save(ally, 17, queue(nat(2), nat(14)), 'poison') === false);
  });
  withParty([ally], () => check('sem o paladino, sem aura', ClassFeatures.save(ally, 14, queue(nat(10)), 'poison') === false));
  // ---------- Esquiva Sobrenatural
  const rog = fake('Teste Ladino', 'rogue', ['uncanny_dodge']);
  check('Esquiva Sobrenatural: metade do primeiro golpe', JSON.stringify(ClassFeatures.uncannyDodge(rog, 9)) === JSON.stringify({ amount: 4, dodged: true }));
  check('só uma vez por batalha', ClassFeatures.uncannyDodge(rog, 9).dodged === false);
  ClassFeatures.onBattleStart();
  check('a batalha seguinte renova', ClassFeatures.uncannyDodge(rog, 9).dodged === true);
  check('quem não tem o traço sofre o dano inteiro', ClassFeatures.uncannyDodge(fake('N', 'fighter', []), 9).amount === 9);
  // ---------- Recuperação Arcana
  const mag = fake('Teste Mago', 'wizard', ['arcane_recovery', 'empowered_evocation', 'sculpt_spells']);
  const rec = [{ fp: 0, hp: 0 }];
  withParty([mag], () => ClassFeatures.onRest({ completed: true, recovered: rec }));
  check('Recuperação Arcana: o mago recupera Fadiga a mais (nível 10: 5)', mag.character.progress.fp === 10 && rec[0].fp === 5, mag.character.progress.fp);
  mag.character.progress.fp = 5;
  withParty([mag], () => ClassFeatures.onRest({ completed: false, recovered: rec }));
  check('descanso interrompido não dá a recuperação', mag.character.progress.fp === 5);
  // ---------- Evocação Potente e Esculpir Magias
  check('Evocação Potente soma a Inteligência às magias de dano', ClassFeatures.spellBonus(mag, SpellCatalog.get('fire_bolt')) === 4 && ClassFeatures.spellBonus(mag, SpellCatalog.get('fireball')) === 4);
  check('mas não às de controle nem de cura', ClassFeatures.spellBonus(mag, SpellCatalog.get('sleep')) === 0 && ClassFeatures.spellBonus(mag, SpellCatalog.get('cure_wounds')) === 0);
  check('Esculpir Magias vale para magias de área, não para as de um alvo', ClassFeatures.sculpts(mag, SpellCatalog.get('fireball')) && !ClassFeatures.sculpts(mag, SpellCatalog.get('fire_bolt')));
  const sp = SpellCatalog.get('fireball');
  const skel = { typeId: 'goblin' };
  const norm = CombatRules.resolveSpell(sp, { attackBonus: 5, saveDc: 14, sculpt: false }, [skel], queue(...Array(8).fill(0.5), nat(16)));
  const sculpt = CombatRules.resolveSpell(sp, { attackBonus: 5, saveDc: 14, sculpt: true }, [skel], queue(...Array(8).fill(0.5), nat(16), nat(1)));
  check('sem Esculpir o inimigo passa (16+2 >= 14); com Esculpir, o pior de dois dados (1) falha', norm[0].saved === true && sculpt[0].saved === false, JSON.stringify([norm[0].saved, sculpt[0].saved]));
  // ---------- Domínio da Vida e Curandeiro Abençoado
  const cle = fake('Teste Clerigo', 'cleric', ['divine_domain', 'blessed_healer', 'divine_strike', 'channel_divinity', 'destroy_undead']);
  check('Domínio da Vida: +3 nas curas do clérigo', ClassFeatures.healBonus(cle, SpellCatalog.get('cure_wounds')) === 3 && ClassFeatures.healBonus(cle, SpellCatalog.get('sacred_flame')) === 0);
  withParty([cle, ally], () => {});
  const oldGet = PartyState.getMember; PartyState.getMember = i => [cle, ally][i];
  cle.character.progress.hp = 20;
  check('Curandeiro Abençoado: cura 3 do clérigo quando cura outro', ClassFeatures.blessedHeal(0, 1) === 3 && cle.character.progress.hp === 23);
  check('mas não quando cura a si mesmo', ClassFeatures.blessedHeal(0, 0) === 0);
  PartyState.getMember = oldGet;
  // ---------- Golpe Divino
  check('Golpe Divino: dano radiante extra no golpe de arma, não na magia', ClassFeatures.divineStrike(cle, { weapon: {} }, { id: 'goblin' }, () => 0.5).damage >= 1 && ClassFeatures.divineStrike(cle, { magic: true }, { id: 'goblin' }) === null);
  check('contra mortos-vivos vulneráveis a radiante o golpe vale mais', ClassFeatures.divineStrike(cle, { weapon: {} }, EnemyCatalog.get('shadow'), () => 0.99).damage > ClassFeatures.divineStrike(cle, { weapon: {} }, { id: 'goblin' }, () => 0.99).damage);
  // ---------- Inimigo Favorito
  const ran = fake('Teste Patrulheiro', 'ranger', ['favored_enemy']);
  const fams = ClassFeatures.favoredFamilies(ran);
  check('Inimigo Favorito: um tipo, sempre o mesmo para o mesmo nome', fams.length === 1 && ['beast', 'undead', 'humanoid'].includes(fams[0]) && ClassFeatures.favoredFamilies(ran)[0] === fams[0]);
  const sample = { beast: EnemyCatalog.get('wolf'), undead: EnemyCatalog.get('zombie'), humanoid: EnemyCatalog.get('goblin') };
  eq('os tipos das criaturas', ['wolf', 'giant_spider', 'zombie', 'shadow', 'goblin', 'skeleton'].map(id => ClassFeatures.familyOf(EnemyCatalog.get(id))), ['beast', 'beast', 'undead', 'undead', 'humanoid', 'undead']);
  check('+2 de dano só contra o tipo favorito', ClassFeatures.favoredBonus(ran, sample[fams[0]]) === 2 && Object.keys(sample).filter(k => k !== fams[0]).every(k => ClassFeatures.favoredBonus(ran, sample[k]) === 0));
  const ran2 = fake('Teste Patrulheiro', 'ranger', ['favored_enemy', 'favored_enemy_2']);
  check('o Inimigo Favorito Maior acrescenta outro tipo', ClassFeatures.favoredFamilies(ran2).length === 2 && ClassFeatures.favoredFamilies(ran2)[0] !== ClassFeatures.favoredFamilies(ran2)[1]);

  // ---------- Canalizar Divindade (pelo jogo de verdade: a clériga Helga, no nível 5)
  await fresh();
  const helga = m(1);
  check('o clérigo do grupo é a Helga', helga.character.identity.class === 'cleric');
  helga.character.progress.level = 5; PartyState.touch();
  const h2 = m(1);
  check('no nível 5 ela tem Canalizar Divindade e Destruir Mortos-Vivos', ClassFeatures.has(h2, 'channel_divinity') && ClassFeatures.has(h2, 'destroy_undead'));
  check('Canalizar Divindade aparece entre os poderes dela', SpellCatalog.forMember(h2).some(s => s.id === 'turn_undead'));
  check('o mago não tem esse poder', !SpellCatalog.forMember(m(3)).some(s => s.id === 'turn_undead'));
  check('uma carga por descanso até o nível 5', ClassFeatures.channelLeft(h2) === 1);
  check('fora de batalha o poder não funciona', ClassFeatures.channel(1).reason === 'no_fight');
  const z = Enemies.create('zombie', 5, 9, { slot: 0 }), s = Enemies.create('shadow', 5, 9, { slot: 1 }), gh = Enemies.create('ghoul', 5, 9, { slot: 2 }), gb = Enemies.create('goblin', 5, 9, { slot: 3 });
  Turns.setRng(queue(...Array(4).fill(nat(20)), ...Array(4).fill(nat(1))));
  Turns.start();
  for (let k = 0; k < 4 && !(Turns.phase() === 'party' && Turns.current().index === 1); k++) Turns.pass();
  const r = ClassFeatures.channel(1, queue(0.01));
  check('expulsa: tudo falha no teste de resistência (1 natural)', r.ok === true, JSON.stringify(r));
  check('os mortos-vivos fracos (zumbi, sombra) são destruídos', z.hp === 0 && s.hp === 0, z.hp + ',' + s.hp);
  check('o carniçal (mais forte) fica atordoado em vez de destruído', gh.hp > 0 && Status.has(gh, 'stunned'));
  check('o goblin não é afetado', gb.hp > 0 && !Status.has(gb, 'stunned'));
  check('as cargas acabam até o descanso', ClassFeatures.channelLeft(m(1)) === 0);
  check('a vitória é dita sem números', /cinzas/.test(allText()) && !/\d/.test(toasts.filter(t => /cinzas/.test(t.m)).map(t => t.m).join('')));
  Turns.stop();

  console.log(`Testes dos traços de classe (2) aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('FALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
