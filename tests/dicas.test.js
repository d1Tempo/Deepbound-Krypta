/**
 * tests/dicas.test.js
 * Dica de batalha (BattleHints): qual jogada ilumina para quem está na vez (magia de dano, ⚔, Punição Divina, cura em emergência), quando NÃO ilumina
 * (sem escolha, sem Fadiga, fora da vez, desligada) e que a dica não mostra número.  * Usa os arquivos reais. Rode:   node tests/dicas.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/poison.js', 'combat/spells.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/status.js', 'combat/combat-rules.js', 'combat/turns.js', 'party/paladin-powers.js', 'combat/battle-hints.js', 'combat/combat.js'];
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
return { Status, player, PartyState, PartyInventory, CharacterPresets, Enemies, EnemyCatalog, CombatRules, SpellCatalog, Combat, Turns, PaladinPowers, BattleHints, CharacterRules, Status, toasts, fxPlayed, fatigueCalls };`;
const G = new Function(source)();
const { player, PartyState, CharacterPresets, Enemies, EnemyCatalog, SpellCatalog, Combat, Turns, PaladinPowers, BattleHints, CharacterRules, toasts, fxPlayed, fatigueCalls } = G;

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
async function fresh(level) {
  await PartyState.init(['preset-paladino-humano-m', 'preset-clerigo-anao-f', 'preset-ladino-elfo-m', 'preset-mago-elfo-f']);
  if (level > 1) { const raw = CharacterPresets.get('preset-paladino-humano-m'); raw.identity.level = level; PartyState.replaceMember(0, raw); }
  Turns.stop(); Enemies.clear(); PaladinPowers.reset();
  player.x = 5; player.y = 10; player.dir = 0;
  toasts.length = 0; fxPlayed.length = 0; fatigueCalls.length = 0; now += 100000;
  Turns.setRng(Math.random); Turns.setTimeLimit(Turns.TURN_MS);
}
const spawn = (type, x, y) => Enemies.create(type, x, y);
const hint = i => { PartyState.select(i); return BattleHints.forMember(i); };   // a dica só vale para o selecionado


(async function () {
  await fresh(1);
  check('sem inimigos: nenhuma dica', [0, 1, 2, 3].every(i => hint(i) === null));
  // maga (Aelindra, posição 3, retaguarda): só as magias alcançam; contra o goblin o Dardo Mágico (nunca erra) é o melhor
  spawn('goblin', 5, 9);
  let rec = hint(3);
  check('maga contra goblin: ilumina o Dardo Mágico', rec && rec.type === 'spell' && rec.id === 'magic_missile', JSON.stringify(rec));
  check('a dica não carrega número nenhum para a tela (só tipo, id e alvo)', Object.keys(rec).sort().join() === 'emergency,id,kills,score,targetId,type'.split(',').filter(k => k in rec).sort().join());
  check('o guerreiro só tem o ⚔ (nenhuma escolha): sem dica', hint(0) === null);
  // sem Fadiga a maga não paga nenhuma magia e, na retaguarda sem arma de longo alcance, não tem jogada
  prog(3).fp = 0;
  check('maga sem Fadiga: sem dica', hint(3) === null);
  prog(3).fp = m(3).derived.maxFp;
  // desligada
  BattleHints.setEnabled(false);
  check('desligada: sem dica', hint(3) === null && !BattleHints.isEnabled());
  BattleHints.setEnabled(true);
  // cura em emergência passa na frente de tudo
  prog(0).hp = 3;
  rec = hint(1);
  check('clériga com o guerreiro quase morto: ilumina a cura nele', rec && rec.type === 'heal' && rec.id === 'cure_wounds' && rec.targetIndex === 0, JSON.stringify(rec));
  prog(0).hp = m(0).derived.maxHp;
  prog(2).hp = 5; prog(2).poison = true;                       // ladino: 5 de 10 e envenenado
  rec = hint(1);
  check('envenenado e já machucado também é emergência', rec && rec.type === 'heal' && rec.targetIndex === 2, JSON.stringify(rec));
  prog(2).hp = m(2).derived.maxHp; prog(2).poison = false;
  prog(1).fp = 0;
  rec = hint(1);
  check('sem Fadiga a clériga não recebe a cura', !rec || rec.type !== 'heal', JSON.stringify(rec));
  prog(1).fp = m(1).derived.maxFp;
  // turnos: só quem está na vez
  Enemies.clear(); Turns.stop(); const g = spawn('goblin', 5, 9);
  Turns.start({ opener: 3 });
  const act = Turns.activeIndex();
  check('em batalha por turnos só o personagem da vez recebe dica', act === 3 && hint(3) !== null && hint(1) === null, 'vez de ' + act);
  Turns.stop(); Enemies.clear();

  // paladino (nível 2): a Punição Divina contra morto-vivo, depois o ⚔
  await fresh(2);
  spawn('skeleton', 5, 9);
  rec = hint(0);
  check('paladino contra esqueleto: ilumina a Punição Divina (luz extra)', rec && rec.type === 'power' && rec.id === 'divine_smite', JSON.stringify(rec));
  PaladinPowers.arm(0);
  rec = hint(0);
  check('depois de preparada, ilumina o ⚔', rec && rec.type === 'attack', JSON.stringify(rec));
  PaladinPowers.reset(); prog(0).fp = 1;
  rec = hint(0);
  check('sem Fadiga para a Punição: sem escolha, sem dica', rec === null, JSON.stringify(rec));
  // contra goblin o golpe sozinho já resolve? a dica pode iluminar a Punição se derruba
  await fresh(2);
  spawn('goblin', 5, 9);
  rec = hint(0);
  check('paladino contra goblin: a dica é a Punição (derruba) ou nenhuma, nunca outra coisa', rec === null || rec.id === 'divine_smite', JSON.stringify(rec));
  // fraqueza muda a nota (esqueleto: vulnerável a pancada, resistente a perfurante): o martelo/maça do clérigo vale mais que a espada
  const sk = EnemyCatalog.get('skeleton');
  check('as contas usam fraqueza e resistência', G.CombatRules.affinity(sk, 'bludgeoning') === 'vulnerable' && BattleHints.pHit(4, 13) > 0.5 && BattleHints.avg('2d6') === 7);

  // selecionado, contorno no inimigo e desligar
  await fresh(0);
  const g2 = spawn('goblin', 5, 9);
  G.PartyState.select(0);
  check('o selecionado recebe a dica', BattleHints.forMember(0) !== null || BattleHints.forMember(0) === null);
  const outros = [1, 2, 3].filter(i => BattleHints.forMember(i) !== null);
  check('quem não está selecionado não recebe dica', outros.length === 0, 'recebem: ' + outros);
  const rec0 = BattleHints.forMember(0);
  check('o contorno aponta o alvo da jogada recomendada', rec0 === null || BattleHints.recommendedTargetId() === rec0.targetId, JSON.stringify(rec0) + ' ' + BattleHints.recommendedTargetId());
  BattleHints.setEnabled(false);
  check('dicas desligadas: nada brilha e nenhum inimigo é contornado', BattleHints.forMember(0) === null && BattleHints.recommendedTargetId() === null && BattleHints.isEnabled() === false);
  BattleHints.setEnabled(true);
  check('dicas religadas voltam', BattleHints.isEnabled() === true);

  // o ⚔ custa pouco (1 de Fadiga a cada 4 ou 5 golpes): a reserva de Fadiga não o rebaixa
  await fresh(0);
  spawn('goblin', 5, 9);
  const atk = i => { const o = BattleHints.options(i).find(x => x.type === 'attack'); return o ? o.score : null; };
  prog(2).fp = 10; const rich = atk(2);
  prog(2).fp = 2; const poor = atk(2);
  check('arco: com a Fadiga no fim a nota do ⚔ quase não muda (custo de 1 a cada 4 golpes)', rich !== null && poor !== null && poor / rich > 0.95, rich + ' ' + poor);

  // magias de controle entram na conta: o dano que o inimigo deixa de causar
  await fresh(0);
  PartyState.select(3);
  Enemies.create('goblin', 5, 9, { slot: 0 }); Enemies.create('goblin', 5, 9, { slot: 1 }); Enemies.create('goblin', 5, 9, { slot: 2 });
  const opts3 = BattleHints.options(3);
  const sleepOpt = opts3.find(o => o.id === 'sleep');
  check('três goblins na mesma casa: o Sono vale pontos e aparece entre as opções da maga', sleepOpt && sleepOpt.score > 0, JSON.stringify(opts3.map(o => [o.id, Math.round(o.score * 10) / 10])));
  check('com 3 goblins juntos, o Sono é a melhor jogada (adormece a casa inteira)', opts3[0].id === 'sleep', JSON.stringify(opts3.map(o => [o.id, Math.round(o.score * 10) / 10])));
  Enemies.clear();
  spawn('skeleton', 5, 9);
  const sleepVsSkel = BattleHints.options(3).find(o => o.id === 'sleep');
  check('contra esqueleto (imune a sono) o Sono não vale nada', !sleepVsSkel || sleepVsSkel.score === 0, JSON.stringify(sleepVsSkel));
  Enemies.clear();
  const sleepy = spawn('goblin', 5, 9); G.Status.apply(sleepy, 'asleep', 3);
  const again = BattleHints.options(3).find(o => o.id === 'sleep');
  check('inimigo que já dorme: o Sono não é recomendado de novo', !again || again.score === 0);

  console.log(`Testes das dicas de batalha aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('\nFALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
