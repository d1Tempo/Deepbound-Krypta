/**
 * tests/niveis.test.js
 * Níveis 1 a 10: regras por nível (Vida, Fadiga, proficiência, magias, Aumento de Atributo automático), XP (inimigos e masmorra concluída), subida automática,
 * evolução das magias e as magias aprendidas. Usa os arquivos reais. Rode:   node tests/niveis.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/leveling.js', 'party/levelup-scene.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'combat/combat.js'];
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
return { player, PartyState, PartyInventory, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, Status, Leveling, LevelUpScene, CharacterRules, CharacterProviders, CharacterPresets, I18n, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { Status, Leveling, LevelUpScene, CharacterRules, CharacterProviders, CharacterPresets, player, PartyState, PartyInventory: PI, ItemCatalog, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, toasts, fxPlayed, fatigueCalls } = G;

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


function run(ms) { const end = now + ms; while (now < end) { now += 50; Enemies.update(now); Turns.tick(now); } }
const initFoesFirst = n => queue(...Array(4).fill(nat(1)), ...Array(n).fill(nat(20)));
const clone = o => JSON.parse(JSON.stringify(o));
const preset = n => clone(CharacterPresets.all().find(p => p.identity.name.startsWith(n)));
const at = (n, level) => { const c = preset(n); c.progress = Object.assign({}, c.progress, { level, hp: null, fp: null }); const b = CharacterProviders.build(c); if (!b.ok) throw new Error(b.errors.join(';')); return b; };

(async function () {
  // ---------- regras 1 a 10
  eq('nível máximo 10', [CharacterRules.MIN_LEVEL, CharacterRules.MAX_LEVEL], [1, 10]);
  const names = ['Durgan', 'Helga', 'Sylvar', 'Aelindra', 'Cassian', 'Elara'];
  for (const n of names) {
    const hp = [], fp = [], pb = [];
    for (let l = 1; l <= 10; l++) { const d = at(n, l).derived; hp.push(d.maxHp); fp.push(d.maxFp); pb.push(d.proficiencyBonus); }
    check(n + ': Vida e Fadiga crescem a cada nível', hp.every((v, i) => i === 0 || v > hp[i - 1]) && fp.every((v, i) => i === 0 || v > fp[i - 1]), JSON.stringify([hp, fp]));
    eq(n + ': bônus de proficiência 2,2,2,2,3,3,3,3,4,4', pb, [2, 2, 2, 2, 3, 3, 3, 3, 4, 4]);
  }
  const dur1 = at('Durgan', 1).derived, dur4 = at('Durgan', 4).derived, dur6 = at('Durgan', 6).derived, dur8 = at('Durgan', 8).derived;
  eq('guerreiro: Aumento de Atributo automático nos níveis 4, 6 e 8 (+2 em Força cada)', [dur1.abilities.str.score, dur4.abilities.str.score, dur6.abilities.str.score, dur8.abilities.str.score], [dur1.abilities.str.score, dur1.abilities.str.score + 2, dur1.abilities.str.score + 4, 20]);   // 15, 17, 19 e o teto de 20 (o excedente vai para Constituição)
  check('a Força nunca passa de 20 (o resto vai para Constituição)', (() => { const d = at('Durgan', 10).derived; return d.abilities.str.score <= 20 && d.abilities.con.score >= at('Durgan', 1).derived.abilities.con.score; })());
  eq('níveis de Aumento de Atributo por classe', ['fighter', 'rogue', 'wizard', 'cleric', 'paladin', 'ranger'].map(c => CharacterRules.asiLevels(c)), [[4, 6, 8], [4, 8, 10], [4, 8], [4, 8], [4, 8], [4, 8]]);
  eq('Fadiga máxima = Constituição + 1 por nível acima do 1º', [at('Durgan', 1).derived.maxFp, at('Durgan', 5).derived.maxFp - 4 - (at('Durgan', 5).derived.abilities.con.score - at('Durgan', 1).derived.abilities.con.score)], [at('Durgan', 1).derived.abilities.con.score, at('Durgan', 1).derived.abilities.con.score]);
  const mag = l => at('Aelindra', l).derived.spellcasting;
  eq('mago (elfo alto: +1 truque): espaços de magia no nível 10 (4/3/3/3/2) e 5+1 truques', [mag(10).slots, mag(10).cantrips], [[4, 3, 3, 3, 2], 6]);
  eq('mago: truques 3+1 → 4+1 no nível 4', [mag(3).cantrips, mag(4).cantrips], [4, 5]);
  check('traços novos até o nível 10 (guerreiro tem mais traços no 10 que no 5)', at('Durgan', 10).derived.features.length > at('Durgan', 5).derived.features.length);
  check('personagem de identidade nível 2 (Cassian) com progress.level maior usa o maior; menor não rebaixa', (() => { const c = preset('Cassian'); c.identity.level = 3; c.progress = { level: 2 }; return CharacterProviders.build(c).derived.level === 3; })());
  for (const bad of [0, 11, 2.5, '3']) { const c = preset('Durgan'); c.progress = { level: bad }; check('progress.level ' + JSON.stringify(bad) + ' é rejeitado', !CharacterProviders.build(c).ok); }
  { const c = preset('Durgan'); c.progress = { xp: -5 }; check('xp negativo é rejeitado', !CharacterProviders.build(c).ok); }

  // ---------- evolução das magias
  const bolt = lv => SpellCatalog.scaled(SpellCatalog.get('fire_bolt'), lv).dice;
  eq('Raio de Fogo: 1d10, 2d10 no nível 5, 3d10 no 11', [bolt(1), bolt(4), bolt(5), bolt(10), bolt(11)], ['1d10', '1d10', '2d10', '2d10', '3d10']);
  const darts = lv => SpellCatalog.scaled(SpellCatalog.get('magic_missile'), lv).darts;
  eq('Dardo Mágico: 3 dardos, +1 a cada 2 níveis, no máximo 7', [1, 2, 3, 5, 7, 9, 10].map(darts), [3, 3, 4, 5, 6, 7, 7]);
  eq('Raio Guiador 4d6 +1d6 a cada 2 níveis', [1, 2, 3, 5, 9].map(l => SpellCatalog.scaled(SpellCatalog.get('guiding_bolt'), l).dice), ['4d6', '4d6', '5d6', '6d6', '8d6']);
  eq('Curar Ferimentos 1d8 +1d8 a cada 2 níveis', [1, 3, 5].map(l => SpellCatalog.scaled(SpellCatalog.get('cure_wounds'), l).dice), ['1d8', '2d8', '3d8']);
  eq('Mãos Consagradas 2d6 +1d6 a cada 3 níveis', [2, 4, 7, 10].map(l => SpellCatalog.scaled(SpellCatalog.get('lay_on_hands'), l).dice), ['2d6', '3d6', '4d6', '5d6']);
  eq('Sono: o total de Vida cresce (5d8, 7d8 no nível 3)', [1, 3, 5].map(l => SpellCatalog.scaled(SpellCatalog.get('sleep'), l).pool), ['5d8', '7d8', '9d8']);
  check('a magia base não muda (cópia)', SpellCatalog.get('fire_bolt').dice === '1d10' && SpellCatalog.get('magic_missile').darts === 3);
  const known = lv => SpellCatalog.forMember(at('Aelindra', lv)).map(s => s.id);
  check('mago nível 4: sem Bola de Fogo', !known(4).includes('fireball'));
  check('mago nível 5 aprende Bola de Fogo; 7 Relâmpago; 9 Bola de Gelo', known(5).includes('fireball') && !known(5).includes('lightning_bolt') && known(7).includes('lightning_bolt') && !known(7).includes('ice_ball') && known(9).includes('ice_ball'));
  check('clérigo e paladino não aprendem as de mago', ['Helga', 'Cassian'].every(n => !SpellCatalog.forMember(at(n, 10)).some(s => ['fireball', 'lightning_bolt', 'ice_ball'].includes(s.id))));
  check('forMember devolve a magia já na força do nível (Raio de Fogo da maga nível 5: 2d10)', SpellCatalog.forMember(at('Aelindra', 5)).find(s => s.id === 'fire_bolt').dice === '2d10');

  // ---------- XP e subida
  await fresh();
  eq('curva de XP crescente', Leveling.LEVEL_XP.slice(1).every((v, i, a) => i === 0 || v > a[i - 1]), true);
  eq('levelForXp', [0, 99, 100, 299, 300, 6199, 6200, 99999].map(Leveling.levelForXp), [1, 1, 2, 2, 3, 9, 10, 10]);
  eq('o inimigo vale XP (SRD): goblin 50, rato 25, carniçal 200', [EnemyCatalog.get('goblin').xp, EnemyCatalog.get('giant_rat').xp, EnemyCatalog.get('ghoul').xp], [50, 25, 200]);
  check('todo inimigo do catálogo tem XP', EnemyCatalog.all().every(t => t.xp > 0));
  const hpBefore = m(0).derived.maxHp, fpBefore = m(0).derived.maxFp;
  prog(0).hp = 5;                                   // ferido: a subida não cura tudo
  Leveling.addXp(0, 100);
  eq('100 de XP: o XP entra mas o nível NÃO sobe sozinho (só entre masmorras)', [m(0).derived.level, prog(0).xp, Leveling.pending().map(p => [p.index, p.from, p.to])], [1, 100, [[0, 1, 2]]]);
  const done = Leveling.applyPending();
  eq('applyPending sobe: nível 2', [done.length, m(0).derived.level, prog(0).level, Leveling.pending().length], [1, 2, 2, 0]);
  check('Vida e Fadiga máximas aumentaram; a Vida atual subiu só o ganho (não ficou cheia)', m(0).derived.maxHp > hpBefore && m(0).derived.maxFp === fpBefore + 1 && prog(0).hp === 5 + (m(0).derived.maxHp - hpBefore) && prog(0).hp < m(0).derived.maxHp, JSON.stringify([prog(0).hp, m(0).derived.maxHp, hpBefore]));
  Leveling.addXp(1, 1100); Leveling.applyPending();
  eq('vários níveis de uma vez (1100 de XP = nível 5)', m(1).derived.level, 5);
  Leveling.addXp(1, 100000); Leveling.applyPending(); Leveling.addXp(1, 5);
  eq('o nível máximo é 10 e o XP excedente não sobe mais', [m(1).derived.level, Leveling.pending().length], [10, 0]);
  check('progressFraction: meio do caminho e nível máximo', (() => { const c = at('Sylvar', 1); const mem = { character: c.character, derived: c.derived }; mem.character.progress.xp = 50; return Math.abs(Leveling.progressFraction(mem) - 0.5) < 1e-9 && Leveling.progressFraction(m(1)) === 1; })());
  check('no nível 4 o aviso do Aumento de Atributo aparece (e não como "aprendeu")', (() => { toasts.length = 0; Leveling.addXp(2, Leveling.xpToReach(4)); Leveling.applyPending(); return /Sylvar Ventofino ficou mais forte: DES aumentou/.test(allText()) && !/aprendeu:[^|]*Aumento/.test(allText()); })(), allText());
  // a maga nível 5 aprende a Bola de Fogo: o aviso lista as novidades
  toasts.length = 0;
  Leveling.addXp(3, Leveling.xpToReach(5)); Leveling.applyPending();
  check('a maga chega ao nível 5 e o aviso lista Bola de Fogo', m(3).derived.level === 5 && /aprendeu:.*Bola de Fogo/.test(allText()), allText());
  let seen = null; Leveling.onLevelUp((i, lv) => { seen = [i, lv]; });
  Leveling.addXp(0, 200); Leveling.applyPending();
  eq('ouvinte de subida de nível', seen, [0, 3]);

  // ---------- quem recebe XP
  await fresh();
  prog(2).hp = 0;                                    // Sylvar caído
  const share = Leveling.award(400);
  eq('400 de XP divididos entre os 3 vivos (133 cada); o caído não recebe', [share, prog(0).xp, prog(1).xp, prog(2).xp, prog(3).xp], [133, 133, 133, 0, 133]);
  await fresh();
  eq('concluir o mapa 3 dá 70 de XP a cada vivo', [Leveling.awardMapCleared(3), prog(0).xp, prog(3).xp], [70, 70, 70]);
  await fresh();
  Leveling.awardEnemies(['goblin', 'goblin', 'giant_rat']);       // 125 / 4 = 31
  eq('inimigos derrotados dão XP (125 / 4 = 31 cada)', [0, 1, 2, 3].map(i => prog(i).xp), [31, 31, 31, 31]);

  // ---------- na luta de verdade: vencer dá XP
  await fresh();
  const gob = spawn('goblin', 1); gob.hp = 1;
  Turns.setRng(initFoesFirst(1)); Turns.start();
  Turns.setRng(queue(0.1, nat(1), 0.5, 0.5));
  run(Turns.ENEMY_WAIT_MS + 1400);
  const killer = Turns.activeIndex();
  const hit = Combat.attack(killer, gob, { rng: () => nat(19) });
  run(200);
  check('o goblin caiu e a luta acabou', hit.ok && hit.killed && !Turns.isActive(), JSON.stringify(hit));
  eq('vitória: 50 de XP / 4 = 12 para cada vivo', [0, 1, 2, 3].map(i => prog(i).xp), [12, 12, 12, 12]);
  Leveling.award(4 * 100);
  check('mesmo com XP de sobra, o nível só sobe entre as masmorras (pending lista os 4)', [0, 1, 2, 3].every(i => m(i).derived.level === 1) && Leveling.pending().length === 4);
  Turns.stop();

  // ---------- a maga de nível 5 conjura Bola de Fogo (aprendida); a de nível 1 não
  await fresh();
  Leveling.addXp(3, Leveling.xpToReach(5)); Leveling.applyPending();
  spawn('goblin', 2); spawn('goblin', 2, { slot: 1 });
  const fb = Combat.cast(3, 'fireball', null, { rng: () => 0.5 });
  check('Bola de Fogo aprendida no nível 5 funciona', fb.ok, JSON.stringify(fb));
  Turns.stop(); Enemies.clear(); toasts.length = 0;
  await fresh();
  spawn('goblin', 2);
  const nofb = Combat.cast(3, 'fireball', null, { rng: () => 0.5 });
  check('a de nível 1 não conhece a Bola de Fogo', !nofb.ok && nofb.reason === 'unknown_spell', JSON.stringify(nofb));
  Turns.stop(); Enemies.clear();

  // ---------- a tela da subida de nível
  const T = LevelUpScene.textsFor;
  const one = T([{ name: 'Durgan Pedraforte', gender: 'male' }]), oneF = T([{ name: 'Helga Forjaluz', gender: 'female' }]);
  eq('texto de um personagem (masculino e feminino), sem números', [one.sub, oneF.sub, /\d/.test(one.title + one.sub + oneF.sub)], ['Durgan Pedraforte sente-se agora mais forte e poderoso.', 'Helga Forjaluz sente-se agora mais forte e poderosa.', false]);
  eq('texto de vários: lista com "e"; só mulheres: feminino', [T([{ name: 'A', gender: 'male' }, { name: 'B', gender: 'female' }, { name: 'C', gender: 'male' }]).sub, T([{ name: 'A', gender: 'female' }, { name: 'B', gender: 'female' }]).sub],
    ['A, B e C sentem-se agora mais fortes e poderosos.', 'A e B sentem-se agora mais fortes e poderosas.']);
  class El { constructor(t) { this.tagName = t; this.children = []; this.style = {}; this.className = ''; this.attrs = {}; this.textContent = ''; this.offsetWidth = 1; }
    appendChild(c) { this.children.push(c); return c; } setAttribute(k, v) { this.attrs[k] = v; } }
  const docs = { body: new El('body'), createElement: t => new El(t), addEventListener() {}, removeEventListener() {} };
  await fresh();
  Leveling.addXp(0, 100); Leveling.addXp(3, 300);
  const queueJobs = [], order = []; let fullCalled = 0;
  const opened = LevelUpScene.play(Leveling.pending(), { document: docs, schedule: (fn, ms) => queueJobs.push({ fn, ms }), onFull: () => { fullCalled++; order.push('onFull:' + m(0).derived.level + m(3).derived.level); }, onDone: () => order.push('done') });
  check('a tela abre e ainda não subiu ninguém (fade in)', opened === true && LevelUpScene.isPlaying() && m(0).derived.level === 1 && m(3).derived.level === 1 && /Durgan Pedraforte e Aelindra Lúmen sentem-se agora mais fortes e poderosos\./.test(docs.body.children[0].children[0].children[1].children[1].textContent));
  check('segunda tela ao mesmo tempo não abre', LevelUpScene.play(Leveling.pending(), { document: docs, schedule: () => {} }) === false);
  while (queueJobs.length) queueJobs.shift().fn();
  eq('tela cheia: os níveis sobem ANTES de carregar o mapa (onFull vê os níveis novos) e depois a tela fecha', [order, m(0).derived.level, m(3).derived.level, LevelUpScene.isPlaying()], [['onFull:23', 'done'], 2, 3, false]);
  check('sem documento, a tela não abre', LevelUpScene.play([{ name: 'X', gender: 'male' }], { document: {} }) === false);

  console.log('\nTestes dos níveis aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
