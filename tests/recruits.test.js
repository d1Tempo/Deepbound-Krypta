/**
 * tests/recruits.test.js
 * Recrutas (Cassian e Elara, nível 2): onde esperam (gerador REAL, mapas 3 a 8: sala do meio para o fim, longe de portas, itens e inimigos),
 * quem aparece em cada mapa, entrada na equipe com vaga e com a equipe cheia (troca: o dispensado passa os itens e não conta como morto),
 * a cena do encontro (textos, escolhas, confirmação) e a regra de quem morreu não voltar. Usa os arquivos reais. Rode:   node tests/recruits.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let passed = 0; const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));

// ---------------------------------------------------------------------------------------------------------------------------
// 1) Onde o recruta espera (gerador real)
const utilsStub = `
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function shuffleArray(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
`;
const G = new Function(read('core/rng.js') + '\n' + utilsStub + read('core/config.js') + '\n' + read('dungeon/traps.js') + '\n' + read('dungeon/spawn-table.js') + '\n' + read('dungeon/spawns.js') + '\n' + read('dungeon/generator.js') + '\n' + read('party/recruits.js') +
  `\nreturn { Rng, Recruits, gen: generateProceduralDungeon, TILE_FREE, TILE_DOOR, TILE_ENTRANCE_DOOR, TILE_SPECIAL_DOOR,
    get spawns() { return enemySpawns; }, get traps() { return trapPlan; }, get keys() { return keysOnFloor; }, get coins() { return coinsOnFloor; }, get items() { return itemsOnFloor; },
    get start() { return START_POS; }, get goal() { return GOAL_POS; }, get arrival() { return ARRIVAL_POS; } };`)();

let made = 0, nulls = 0, inEnemyRoom = 0;
const bad = [];
for (let i = 0; i < 240; i++) {
  const mapIndex = 3 + (i % 6);
  const seed = 1000 + i * 7919;
  const res = G.Rng.withSeed(seed, () => G.gen(mapIndex));
  const taken = new Set();
  for (const k of G.keys) taken.add(`${k.x},${k.y}`);
  for (const c of G.coins) taken.add(`${c.x},${c.y}`);
  for (const it of G.items) taken.add(`${it.x},${it.y}`);
  for (const d of res.doorList) taken.add(`${d.x},${d.y}`);
  for (const t of G.traps) taken.add(`${t.x},${t.y}`);
  const enemyCells = new Set(G.spawns.map(e => `${e.x},${e.y}`));
  for (const e of enemyCells) taken.add(e);
  const opts = { grid: res.grid, rooms: res.rooms, mapIndex, taken, enemyCells, seed };
  const spot = G.Recruits.pickSpot(opts);
  const again = G.Recruits.pickSpot(opts);
  if (JSON.stringify(spot) !== JSON.stringify(again)) bad.push('mapa ' + i + ': sorteio não repete');
  if (!spot) { nulls++; continue; }
  made++;
  const problems = [];
  const grid = res.grid;
  if (grid[spot.y][spot.x] !== G.TILE_FREE) problems.push('fora do chão');
  if (taken.has(`${spot.x},${spot.y}`)) problems.push('em cima de algo');
  for (const f of [G.start, G.goal, G.arrival]) if (Math.abs(spot.x - f.x) + Math.abs(spot.y - f.y) < 3) problems.push('perto de ponto fixo');
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid.length; x++) {
    const v = grid[y][x];
    if ((v === G.TILE_DOOR || v === G.TILE_ENTRANCE_DOOR || v === G.TILE_SPECIAL_DOOR) && Math.abs(x - spot.x) + Math.abs(y - spot.y) < 2) problems.push('perto de porta');
  }
  const room = res.rooms.find(r => spot.x >= r.x0 && spot.x <= r.x1 && spot.y >= r.y0 && spot.y <= r.y1);
  if (!room) problems.push('fora de sala');
  else {
    for (const p of [G.start, G.goal, G.arrival]) if (p.x >= room.x0 && p.x <= room.x1 && p.y >= room.y0 && p.y <= room.y1) problems.push('na sala da partida/saída');
    if ([...enemyCells].some(k => { const [ex, ey] = k.split(',').map(Number); return ex >= room.x0 && ex <= room.x1 && ey >= room.y0 && ey <= room.y1; })) inEnemyRoom++;
  }
  if (problems.length) bad.push('mapa ' + i + ': ' + problems.join(', '));
}
check('o recruta tem lugar na grande maioria dos mapas 3 a 8', made >= 228, made + ' de 240');
eq('nenhuma posição ruim (chão, itens, portas, pontos fixos, salas da partida/saída)', bad.slice(0, 5), []);
check('de preferência sem inimigos na sala (raro com eles)', inEnemyRoom <= 12, inEnemyRoom);
check('semente do mapa diferente muda a sala (nem todos iguais)', (() => {
  const set = new Set();
  for (let i = 0; i < 20; i++) {
    const res = G.Rng.withSeed(5 + i, () => G.gen(4));
    const sp = G.Recruits.pickSpot({ grid: res.grid, rooms: res.rooms, mapIndex: 4, taken: new Set(), seed: 5 + i });
    if (sp) set.add(sp.x + ',' + sp.y);
  }
  return set.size > 5;
})());

// ---------------------------------------------------------------------------------------------------------------------------
// 2) Entrada na equipe, cena e regras
class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ''; this._t = ''; this.attrs = {}; this.style = {}; this.handlers = {}; this.src = ''; this.alt = ''; }
  set textContent(v) { this._t = String(v); this.children = []; } get textContent() { return this._t + this.children.map(c => c.textContent).join(''); }
  appendChild(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); } removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.handlers[t] = this.handlers[t] || []).push(f); }
  click() { if (this.attrs.disabled !== undefined) return; for (const f of this.handlers.click || []) f({}); }
  find(pred, out = []) { if (pred(this)) out.push(this); this.children.forEach(c => c.find(pred, out)); return out; }
}
const docL = [];
const doc = { body: new El('body'), createElement: t => new El(t), getElementById: () => null, addEventListener(t, f, c) { docL.push({ t, f }); }, removeEventListener(t, f) { const i = docL.findIndex(l => l.t === t && l.f === f); if (i >= 0) docL.splice(i, 1); } };
const files = ['core/rng.js', 'i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-death.js', 'party/death-scene.js', 'party/poison.js', 'party/leveling.js',
  'party/recruits.js', 'party/recruit-scene.js'];
const source = 'const document = __doc;\nconst player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0, x: 5, y: 5 };\nconst TILE_WALL = 0, TILE_FREE = 1, TILE_DOOR = 2, TILE_ENTRANCE_DOOR = 3, TILE_SPECIAL_DOOR = 4;\nconst START_POS = { x: 1, y: 1 }, GOAL_POS = { x: 30, y: 30 }, ARRIVAL_POS = { x: 2, y: 30 };\nconst toasts = []; function showToast(m, k) { toasts.push({ m, k }); }\n' +
  files.map(read).join('\n') + '\nreturn { player, toasts, Leveling, CharacterRules, PartyState, PartyInventory, PartyDeath, Recruits, RecruitScene, I18n, CharacterPresets, CharacterProviders };';
const { Leveling, CharacterRules, PartyState, PartyInventory: PI, PartyDeath, Recruits, RecruitScene, I18n, toasts, player, CharacterPresets, CharacterProviders } = new Function('__doc', source)(doc);
const prog = i => PartyState.getMember(i).character.progress;
const first = i => PartyState.getMember(i) ? PartyState.getMember(i).character.identity.name.split(' ')[0] : null;
const idsOf = i => prog(i).inventory.map(r => (typeof r === 'string' ? r : r.id));

(async () => {
  await PartyState.init(); PartyDeath.reset(); Recruits.reset();
  eq('equipe inicial', [0, 1, 2, 3].map(first), ['Durgan', 'Helga', 'Sylvar', 'Aelindra']);

  // com a equipe CHEIA ninguém aparece, em mapa nenhum (recruta só vem quando há vaga vazia)
  eq('equipe cheia: nenhum recruta em nenhum mapa', [1, 2, 3, 4, 5, 6, 7, 8].map(m => Recruits.candidateFor(m)), [null, null, null, null, null, null, null, null]);
  eq('os dois são de nível 2 (no mínimo)', Recruits.ROSTER.map(r => r.level), [2, 2]);
  const lvlOf = c => CharacterProviders.build(c).derived.level;
  eq('Cassian é paladino humano e Elara ladina humana (presets), de nível 2 no mínimo', [Recruits.makeCharacter({ presetId: 'preset-paladino-humano-m', level: 2 }), Recruits.makeCharacter({ presetId: 'preset-ladino-humano-f', level: 2 })].map(c => [c.identity.name.split(' ')[0], c.identity.class, c.identity.race, lvlOf(c)]),
    [['Cassian', 'paladin', 'human', 2], ['Elara', 'rogue', 'human', 2]]);

  // Regra de design: um recruta é sempre uma versão MELHOR de um personagem da mesma classe do grupo inicial (atributos, perícias, ferramentas, Vida e armadura).
  const base4 = CharacterPresets.all().filter(p => !Recruits.ROSTER.some(r => r.presetId === p.id));
  for (const entry of Recruits.ROSTER) {
    const rec = CharacterProviders.build(Recruits.makeCharacter({ presetId: entry.presetId, level: entry.level })).derived;
    const cls = CharacterPresets.get(entry.presetId).identity.class;
    const old = base4.find(p => p.identity.class === cls);
    if (!old) continue;   // sem um antigo da mesma classe (Cassian, paladino): nada a comparar
    const o = CharacterProviders.build(old).derived;
    const worse = [];
    for (const k in o.abilities) if (rec.abilities[k].score < o.abilities[k].score) worse.push('atributo ' + k);
    for (const k in o.skills) if (rec.skills[k].bonus < o.skills[k].bonus && ['perception', 'investigation', 'stealth'].includes(k)) worse.push('perícia ' + k);
    for (const k in o.tools) if (rec.tools[k].bonus <= o.tools[k].bonus) worse.push('ferramenta ' + k);
    if (rec.maxHp <= o.maxHp) worse.push('Vida');
    if (rec.ac < o.ac) worse.push('armadura');
    eq('o recruta ' + entry.key + ' é melhor que o ' + old.identity.name + ' (mesma classe)', worse, []);
    check(entry.key + ': a perícia de achar armadilhas e a de achar passagens são ESTRITAMENTE maiores', rec.skills.perception.bonus > o.skills.perception.bonus && rec.skills.investigation.bonus > o.skills.investigation.bonus,
      JSON.stringify([rec.skills.perception.bonus, o.skills.perception.bonus, rec.skills.investigation.bonus, o.skills.investigation.bonus]));
  }

  // prepara os mapas numa grade pequena
  const grid = Array.from({ length: 32 }, () => new Array(32).fill(0));
  const rooms = [{ x0: 8, y0: 8, x1: 12, y1: 12 }, { x0: 20, y0: 20, x1: 25, y1: 25 }, { x0: 1, y0: 1, x1: 4, y1: 4 }];
  for (const r of rooms) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) grid[y][x] = 1;
  for (let x = 3; x <= 22; x++) grid[10][x] = 1;           // corredores que ligam as salas
  for (let y = 4; y <= 10; y++) grid[y][3] = 1;
  for (let y = 10; y <= 20; y++) grid[y][22] = 1;
  // carrega mapas seguidos (como o jogo faz) até um recruta aparecer; devolve { rec, map, wait }
  const goUntilRecruit = (fromMap, seed, maxMap) => {
    let rec = null, m = fromMap;
    for (; m <= (maxMap || fromMap + 6) && !rec; m++) rec = Recruits.setupForMap({ grid, rooms, mapIndex: m, taken: new Set(), seed });
    return { rec, map: m - 1, wait: Recruits.getWait().waitMaps };
  };

  // 1) Aelindra morre: a vaga 3 abre. O recruta NÃO aparece logo: só depois de 2 ou 3 masmorras inteiras com a vaga vazia
  PartyDeath.kill(3);
  eq('Aelindra morreu: vaga 3 vazia', PartyState.getMember(3), null);
  const run1 = goUntilRecruit(3, 77);
  check('o tempo de espera sorteado é de 2 ou 3 masmorras', run1.wait === 2 || run1.wait === 3, run1.wait);
  eq('o recruta aparece depois de "espera" masmorras inteiras com a vaga vazia (no mapa 3 + espera)', run1.map, 3 + run1.wait);
  const rec = run1.rec;
  check('o recruta do mapa tem casa numa sala (não a da partida) e é o Cassian', rec && rec.key === 'cassian' && rooms.slice(0, 2).some(r => rec.x >= r.x0 && rec.x <= r.x1 && rec.y >= r.y0 && rec.y <= r.y1), JSON.stringify(rec));
  eq('o recruta chega no nível médio da equipe, no mínimo 2 (equipe de nível 1: nível 2)', rec.level, 2);
  check('getCurrent e at encontram o recruta', Recruits.getCurrent() === rec && Recruits.at(rec.x, rec.y) === rec && Recruits.at(rec.x + 1, rec.y) === null);
  check('mesmo mapa e semente: mesma casa', (() => { const again = Recruits.pickSpot({ grid, rooms, mapIndex: run1.map, taken: new Set(), seed: 77 }); return again.x === rec.x && again.y === rec.y; })());
  // a espera vem da semente: a mesma semente repete; sementes diferentes variam entre 2 e 3
  Recruits.reset(); PartyDeath.reset();
  const waits = new Set(); const again77 = [];
  for (let sd = 1; sd <= 40; sd++) { Recruits.reset(); Recruits.setupForMap({ grid, rooms, mapIndex: 3, taken: new Set(), seed: sd * 131 }); waits.add(Recruits.getWait().waitMaps); }
  eq('as esperas sorteadas são só 2 e 3 (e aparecem as duas)', [...waits].sort(), [2, 3]);
  Recruits.reset(); Recruits.setupForMap({ grid, rooms, mapIndex: 3, taken: new Set(), seed: 77 }); again77.push(Recruits.getWait().waitMaps);
  Recruits.reset(); Recruits.setupForMap({ grid, rooms, mapIndex: 3, taken: new Set(), seed: 77 }); again77.push(Recruits.getWait().waitMaps);
  eq('mesma semente, mesma espera', again77[0], again77[1]);
  // equipe de volta ao cheio zera a contagem
  Recruits.reset(); PartyDeath.reset();
  await PartyState.init();
  Recruits.setupForMap({ grid, rooms, mapIndex: 3, taken: new Set(), seed: 5 });
  eq('equipe cheia: nada esperando e contador zerado', [Recruits.getCurrent(), Recruits.getWait().emptyMaps, Recruits.getWait().waitMaps], [null, 0, null]);

  // 2) cena com a equipe cheia: se a vaga foi preenchida enquanto o recruta esperava, a cena pergunta quem sai
  Recruits.reset(); PartyDeath.reset();
  PartyDeath.kill(3);
  const run2 = goUntilRecruit(3, 77);
  const rec2 = run2.rec;
  await PartyState.replaceMember(3, CharacterPresets.get(CharacterPresets.all().find(p => p.identity.name.startsWith('Aelindra')).id));   // a vaga é preenchida (equipe cheia de novo)
  eq('equipe cheia de novo', [0, 1, 2, 3].map(first), ['Durgan', 'Helga', 'Sylvar', 'Aelindra']);
  player.x = rec2.x; player.y = rec2.y;
  check('chegar na casa abre a cena', Recruits.onEnter(rec2.x, rec2.y) === true && RecruitScene.isOpen());
  const overlay = doc.body.children[0];
  const texts = overlay.find(() => true).map(e => e.textContent).join('|');
  check('a cena mostra o nome, as falas e as duas escolhas', texts.includes('Cassian Valdoro') && texts.includes('paladino') && texts.includes('Juntar-se à equipe') && texts.includes('Seguir seu caminho'));
  check('segunda cena ao mesmo tempo não abre', RecruitScene.show(rec2) === false);
  const btn = label => overlay.find(e => e.tagName === 'button' && e.textContent === label)[0];
  btn('Juntar-se à equipe').click();
  const full = overlay.find(e => e.className === 'recruit-prompt')[0].textContent;
  check('equipe cheia: pergunta quem deixa o grupo, com os 4 retratos', full.includes('Quem deixa o grupo') && overlay.find(e => e.className.startsWith('recruit-card') && e.tagName === 'button').length === 4);
  const confirm = btn('Confirmar a troca');
  check('sem escolher ninguém, a troca não confirma', confirm.attrs.disabled !== undefined);
  btn('Voltar').click();
  check('Voltar leva de novo às duas escolhas', Boolean(btn('Seguir seu caminho')));
  btn('Juntar-se à equipe').click();
  prog(3).inventory.push('key_iron');
  overlay.find(e => e.tagName === 'button' && e.attrs['data-index'] === '3')[0].click();
  const confirm2 = btn('Confirmar a troca');
  check('escolhida a Aelindra: a troca confirma e o aviso diz quem sai', confirm2.attrs.disabled === undefined && overlay.find(e => e.className === 'recruit-prompt')[0].textContent.includes('Aelindra'));
  const coinsBefore = toasts.length;
  confirm2.click();
  check('a cena fechou', !RecruitScene.isOpen() && overlay.className === 'recruit-overlay');
  eq('equipe depois da troca', [0, 1, 2, 3].map(first), ['Durgan', 'Helga', 'Sylvar', 'Cassian']);
  const cass = PartyState.getMember(3);
  eq('Cassian entra nível 2, paladino, com a Vida cheia', [cass.derived.level, cass.character.identity.class, cass.character.progress.hp === cass.derived.maxHp, cass.derived.maxHp > 10], [2, 'paladin', true, true]);
  eq('o XP do recruta já é o do nível dele (não sobe de novo sem ganhar mais)', cass.character.progress.xp, Leveling.xpToReach(2));
  check('a chave da Aelindra passou para quem ficou', [0, 1, 2].some(i => idsOf(i).includes('key_iron')));
  eq('dispensar não é morrer: ninguém na lista dos mortos', PartyDeath.list().filter(f => !f.name.startsWith('Aelindra')).length, 0);
  check('avisos: a Aelindra saiu e Cassian entrou', toasts.slice(coinsBefore).some(t => t.m.includes('Aelindra Lúmen deixou a equipe')) && toasts.slice(coinsBefore).some(t => t.m.includes('Cassian Valdoro juntou-se')));
  check('o recruta já não espera no mapa e a contagem de espera zerou', Recruits.getCurrent() === null && Recruits.at(rec2.x, rec2.y) === null && Recruits.getWait().emptyMaps === 0);
  eq('com a equipe cheia, nem a Elara aparece', Recruits.candidateFor(9), null);

  // 3) recusar: some para sempre
  PartyDeath.reset();
  PartyDeath.kill(1);                                              // Helga morre
  const run3 = goUntilRecruit(4, 91);
  const rec4 = run3.rec;
  eq('a Elara espera depois da espera', [rec4 && rec4.key, run3.map], ['elara', 4 + run3.wait]);
  Recruits.onEnter(rec4.x, rec4.y);
  const overlay2 = doc.body.children[0];
  overlay2.find(e => e.tagName === 'button' && e.textContent === 'Seguir seu caminho')[0].click();
  check('recusar fecha a cena e ela some', !RecruitScene.isOpen() && Recruits.getCurrent() === null);
  check('aviso de quem foi embora', toasts.some(t => t.m.includes('Elara Bosquefundo acena')));
  const after = goUntilRecruit(10, 33, 20);
  eq('recusada, Elara não volta (mesmo com a vaga ainda vazia)', after.rec, null);

  // 4) vaga vazia: entra direto na primeira vaga, sem perguntar
  Recruits.reset();
  eq('vaga 1 vazia (Helga morreu)', PartyState.getMember(1), null);
  const run5 = goUntilRecruit(3, 5);
  const rec5 = run5.rec;
  eq('quem já está na equipe não é oferecido (Cassian): vem a Elara', rec5.key, 'elara');
  eq('o recruta chega no nível médio da equipe (Durgan 1, Sylvar 1, Cassian 2 -> 2)', rec5.level, 2);
  Recruits.onEnter(rec5.x, rec5.y);
  doc.body.children[0].find(e => e.tagName === 'button' && e.textContent === 'Juntar-se à equipe')[0].click();
  eq('Elara ocupou a vaga 1 direto', [first(1), PartyState.getMember(1).derived.level, PartyState.getMember(1).character.identity.class], ['Elara', 2, 'rogue']);
  check('com vaga livre não houve pergunta de quem sai', !toasts.some(t => t.m.includes('deixou a equipe') && t.m.includes('Elara')));

  // 5) o nível do recruta acompanha a equipe, com Aumento de Atributo automático
  PartyDeath.reset(); Recruits.reset();
  await PartyState.init();
  for (const i of [0, 1, 2]) Leveling.addXp(i, Leveling.xpToReach(6));
  Leveling.applyPending();                                                 // três personagens no nível 6
  PartyDeath.kill(3);
  check('equipe de nível 6, 6, 6 (e um nível 1 morto): média 6', Leveling.averageLevel() === 6, Leveling.averageLevel());
  const run6 = goUntilRecruit(3, 9);
  eq('o recruta chega no nível 6', run6.rec.level, 6);
  const cass6 = CharacterProviders.build(Recruits.makeCharacter(run6.rec));
  const cass2 = CharacterProviders.build(Recruits.makeCharacter({ presetId: run6.rec.presetId, level: 2 }));
  check('nível 6: mais Vida, bônus maior e Força maior que no nível 2 (aumento de atributo no 4º)', cass6.derived.level === 6 && cass6.derived.maxHp > cass2.derived.maxHp && cass6.derived.proficiencyBonus > cass2.derived.proficiencyBonus && cass6.derived.abilities.str.score === cass2.derived.abilities.str.score + 2);

  // 6) quem morreu na partida não volta como recruta
  PartyDeath.reset(); Recruits.reset();
  await PartyState.init();
  const presetOf = n => CharacterPresets.get(CharacterPresets.all().find(p => p.identity.name.startsWith(n)).id);
  await PartyState.replaceMember(2, presetOf('Elara')); PartyDeath.kill(2);        // Elara entra e morre
  await PartyState.replaceMember(2, presetOf('Cassian')); PartyDeath.kill(2);      // Cassian entra e morre
  eq('Elara e Cassian estão na lista dos mortos', PartyDeath.list().map(f => f.name.split(' ')[0]), ['Elara', 'Cassian']);
  eq('com a vaga vazia, mas só mortos no elenco: ninguém aparece, por mais que a equipe espere', goUntilRecruit(3, 12, 14).rec, null);
  check('o último não sai; sem recruta esperando, entrar falha', Recruits.join({}).ok === false);

  // sem tela (testes), nada acontece
  check('sem documento, a cena não abre', RecruitScene.show(rec, { document: {} }) === false);

  console.log(`recruits.test: ${passed} ok, ${failures.length} falhas`);
  for (const f of failures) console.log(' - ' + f);
  process.exit(failures.length ? 1 : 0);
})();
