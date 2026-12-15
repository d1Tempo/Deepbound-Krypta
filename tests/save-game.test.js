/**
 * tests/save-game.test.js
 * Salvar e continuar a partida: foto do estado (equipe, semente, masmorra, mortos, recrutas, tesouros), gravação no começo de cada masmorra, leitura segura
 * (dados quebrados ou de outra versão são ignorados), recolocar a equipe e o que a partida lembra, modo de testes da URL desligado. Rode:   node tests/save-game.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-death.js', 'party/recruits.js', 'items/loot-rules.js', 'core/save-game.js'];
const source = `
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
const Rng = { random: Math.random, _g: 111, gameSeed() { return this._g; }, newGameSeed(n) { this._g = n; return n; }, mapSeed: (a, b) => a * 31 + b };
const document = { hidden: false };
let runHighestMap = 1;
const LootTables = { TIER_WEIGHTS: [{ weights: {} }], TREASURE: { pityAfter: 3 } };
const Sfx = { play() {} };
${files.map(read).join('\n')}
return { Rng, GameSave, PartyState, PartyDeath, Recruits, LootRules, CharacterRules, setHighest: n => { runHighestMap = n; }, getHighest: () => runHighestMap };`;
let G;
try { G = new Function(source)(); } catch (e) { console.log('Falha ao montar o teste: ' + e.message); process.exit(1); }
const { Rng, GameSave, PartyState, PartyDeath, Recruits, LootRules } = G;

let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const mem = () => { const d = {}; return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; }, _d: d }; };

(async function () {
  const st = mem(); GameSave.setStorage(st);
  check('sem a equipe carregada, nada é gravado', GameSave.checkpoint(3) === false && !GameSave.has());
  await PartyState.init();
  check('sem salvamento, não há o que continuar', GameSave.has() === false && GameSave.boot() === false);

  // ---------- estado de uma partida em andamento
  const m0 = PartyState.getMember(0), m1 = PartyState.getMember(1);
  m0.character.progress.level = 4; m0.character.progress.xp = 700; m0.character.progress.hp = 5; m0.character.progress.maxHpLoss = 2; PartyState.touch();
  m1.character.progress.poison = true;
  PartyDeath.kill(3, { silent: true });
  Rng.newGameSeed(987654321); G.setHighest(6);
  Recruits.importState({ resolved: ['elara'], emptyMaps: 2, waitMaps: 3 });
  LootRules.state.mapsSinceTreasure = 2;
  const before = JSON.parse(JSON.stringify(PartyState.getMembers().map(x => (x ? x.character : null))));
  const lvl = CharacterRulesLevel(PartyState.getMember(0));
  function CharacterRulesLevel(mm) { return G.CharacterRules.levelOf(mm.character); }

  check('grava o ponto de salvamento', GameSave.checkpoint(6) === true && GameSave.has());
  const d = GameSave.read();
  check('a foto tem versão, semente, masmorra e a equipe de 4 posições', d.v === 1 && d.seed === 987654321 && d.mapIndex === 6 && d.party.members.length === 4 && d.party.members[3] === null);
  eq('mortos, recrutas e tesouros vão junto', [d.fallen.length, d.recruits, d.loot], [1, { resolved: ['elara'], emptyMaps: 2, waitMaps: 3 }, { mapsSinceTreasure: 2 }]);

  // ---------- estraga tudo e continua
  PartyDeath.reset(); Recruits.reset(); LootRules.resetState(); Rng.newGameSeed(1); G.setHighest(1);
  await PartyState.init();
  check('a equipe inicial voltou ao começo', PartyState.getMember(3) !== null && G.CharacterRules.levelOf(PartyState.getMember(0).character) !== lvl);
  const map = GameSave.apply(GameSave.read());
  check('apply devolve a masmorra onde continuar', map === 6);
  check('a semente, a masmorra mais funda, os mortos, os recrutas e os tesouros voltam', Rng.gameSeed() === 987654321 && G.getHighest() === 6 && PartyDeath.list().length === 1
    && JSON.stringify(Recruits.exportState()) === JSON.stringify({ resolved: ['elara'], emptyMaps: 2, waitMaps: 3 }) && LootRules.state.mapsSinceTreasure === 2);
  const after = PartyState.getMembers().map(x => (x ? x.character : null));
  eq('os personagens voltam idênticos (nível, XP, Vida, veneno, bolsas...)', JSON.parse(JSON.stringify(after)), before);
  check('a vaga do morto continua vazia', PartyState.getMember(3) === null);
  check('o nível ganho e o dreno de Vida máxima valem de novo', G.CharacterRules.levelOf(PartyState.getMember(0).character) === lvl && PartyState.getMember(0).derived.maxHp === G.CharacterRules.derive(PartyState.getMember(0).character).maxHp);

  // ---------- dados ruins são ignorados
  st.setItem(GameSave.KEY, '{não é json');
  check('JSON quebrado: ignorado', GameSave.read() === null && GameSave.has() === false);
  st.setItem(GameSave.KEY, JSON.stringify({ v: 99, seed: 1, mapIndex: 2, party: { members: [] } }));
  check('versão desconhecida: ignorada', GameSave.read() === null);
  st.setItem(GameSave.KEY, JSON.stringify({ v: 1, seed: 1, mapIndex: 0, party: { members: [] } }));
  check('masmorra inválida: ignorada', GameSave.read() === null);
  st.setItem(GameSave.KEY, JSON.stringify({ v: 1, seed: 5, mapIndex: 2, party: { members: [{ lixo: true }, null, null, null] } }));
  const keep = PartyState.getMembers().map(x => (x ? x.character.identity.name : null));
  check('personagem inválido: não aplica e a equipe atual não muda', GameSave.apply(GameSave.read()) === 0 && JSON.stringify(PartyState.getMembers().map(x => (x ? x.character.identity.name : null))) === JSON.stringify(keep));
  st.setItem(GameSave.KEY, JSON.stringify({ v: 1, seed: 5, mapIndex: 2, party: { members: [null, null, null, null] } }));
  check('equipe vazia: não aplica', GameSave.apply(GameSave.read()) === 0);

  // ---------- armazenamento cheio ou ausente
  GameSave.setStorage({ getItem() { return null; }, setItem() { throw new Error('quota'); }, removeItem() {} });
  check('armazenamento cheio: o jogo segue sem salvar', GameSave.checkpoint(2) === false);
  GameSave.setStorage(null);

  // ---------- continuar ao carregar a equipe
  const st2 = mem(); GameSave.setStorage(st2);
  GameSave.checkpoint(3);
  check('boot com salvamento: espera a equipe', GameSave.boot() === true);
  check('enquanto espera, não grava por cima', GameSave.checkpoint(1) === false && GameSave.read().mapIndex === 3);
  let resumed = 0;
  GameSave.resumeWhenReady(mapIndex => { resumed = mapIndex; });
  check('equipe já carregada: continua da masmorra salva', resumed === 3);
  check('depois de continuar, volta a gravar', GameSave.checkpoint(4) === true && GameSave.read().mapIndex === 4);
  GameSave.clear();
  check('clear apaga o salvamento', GameSave.has() === false);
  GameSave.disable();
  check('modo desligado (testes da URL) não grava', GameSave.checkpoint(5) === false);

  // ---------- o jogo chama o salvamento e continua
  const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
  check('loadMap grava o ponto de salvamento antes de montar o mapa', /GameSave\.checkpoint\(mapIndex\)[\s\S]{0,120}currentMapIndex = mapIndex/.test(game));
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  check('main.js decide antes do primeiro mapa e continua quando a equipe carrega', /GameSave\.boot\(\)[\s\S]*loadMap\(Rng\.urlMap\(\) \|\| 1\)[\s\S]*GameSave\.resumeWhenReady/.test(main));

  console.log(`Testes do salvamento aprovados: ${passed} | falhas: ${failures.length}`);
  if (failures.length) { console.log('FALHAS:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})();
