/**
 * js/game.js
 * Ciclo de vida do jogo: carregar mapa, reiniciar, e atalhos de desenvolvedor
 * (teleportar perto da saída, revelar mapa).
 */

// A partida atual: a semente e até que mapa a equipe chegou. É o que um salvamento precisa guardar para jogar os mesmos mapas de novo.
let runHighestMap = 1;
function getRunInfo() {
  const seed = Rng.gameSeed();
  const maps = [];
  for (let n = 1; n <= runHighestMap; n++) maps.push({ index: n, seed: Rng.mapSeed(seed, n) });
  return { gameSeed: seed, currentMap: currentMapIndex, mapsReached: runHighestMap, maps };
}
// Começa uma partida nova. Com semente, joga os mesmos mapas de novo; sem, sorteia uma semente nova.
function startRun(seed) {
  Rng.newGameSeed(seed);
  loadMap(1);
}

// opts.fromExit: a equipe veio pela porta de saída da masmorra anterior; chega junto à porta trancada, no corredor que leva à curva.
function loadMap(mapIndex, opts) {
  if (opts && opts.fromExit && !opts.afterLevelUp && typeof Leveling !== 'undefined') {
    Leveling.awardMapCleared(mapIndex - 1);                                   // concluiu o mapa anterior: XP para quem está vivo
    const ups = Leveling.pending();                                           // quem juntou XP para subir de nível: sobe AGORA, entre as masmorras, atrás da tela da subida
    if (ups.length) {
      if (typeof LevelUpScene !== 'undefined' && LevelUpScene.play(ups, { onFull: () => loadMap(mapIndex, Object.assign({}, opts, { afterLevelUp: true })) })) return;
      Leveling.applyPending();                                                // sem tela (testes): sobe direto
    }
  }
  if (typeof GameSave !== 'undefined') GameSave.checkpoint(mapIndex);        // ponto de salvamento: o começo desta masmorra, com a equipe como chega a ela
  currentMapIndex = mapIndex;
  // Na primeira masmorra (ou se ainda não existir personagem), gera aleatoriamente o vigor e as 6 habilidades de combate
  if (mapIndex === 1 || !player.character) {
    const prevName = player.character ? player.character.name : '';
    const prevRace = player.character ? player.character.race : '';
    player.character = generateHeroicCharacter(prevName, prevRace);
  }
  player.hasEnchantedMap = false;
  player.keys.iron = false;
  player.keys.gold = false;
  player.keysUsed.iron = false;
  player.keysUsed.gold = false;
  // Chaves e Mapa Encantado são de cada mapa: somem das bolsas ao trocar de mapa (moedas e armas ficam).
  PartyInventory.clearMapBound();
  if (typeof Turns !== 'undefined') Turns.stop();               // a batalha acaba ao trocar de mapa
  if (typeof Pursuit !== 'undefined') Pursuit.stop();           // nem a perseguição
  if (typeof Guardians !== 'undefined') Guardians.stop();
  if (typeof Enemies !== 'undefined') Enemies.clear();         // os inimigos não passam para o mapa seguinte
  if (typeof CombatFx !== 'undefined') CombatFx.stop();
  if (typeof MagicSight !== 'undefined') MagicSight.stop();   // a visão mágica não passa para o mapa seguinte
  isEnchantedMapOpen = false;
  isMapBurning = false;
  syncEnchantedMapModalDOM();

  // O mapa sai da semente da partida + o número do mapa: mesma semente, mesmo mapa (js/core/rng.js, generateDungeonForGame).
  runHighestMap = mapIndex === 1 ? 1 : Math.max(runHighestMap, mapIndex);
  const generated = generateDungeonForGame(currentMapIndex);
  dungeonMap = generated.grid;
  currentRooms = generated.rooms;
  if (typeof preloadFloorItemArt === 'function') preloadFloorItemArt();

  if (opts && opts.fromExit) {
    player.x = ARRIVAL_POS.x;
    player.y = ARRIVAL_POS.y;
    player.dir = ARRIVAL_POS.dir;
  } else {
    player.x = START_POS.x;
    player.y = START_POS.y;
    player.dir = START_POS.dir;
  }

  buildDoorsAndWallButtons(generated.doorList);
  if (typeof Traps !== 'undefined') Traps.load(trapPlan);           // armadilhas do mapa (armadas, escondidas)
  if (typeof Guardians !== 'undefined') Guardians.spawnAll(enemySpawns);   // os inimigos do mapa ficam esperando nos salões e becos
  if (typeof Recruits !== 'undefined') {                                    // a partir do mapa 3, um aventureiro espera numa sala do meio para o fim
    const taken = new Set();
    for (const k of keysOnFloor) taken.add(`${k.x},${k.y}`);
    for (const c of coinsOnFloor) taken.add(`${c.x},${c.y}`);
    for (const it of itemsOnFloor) taken.add(`${it.x},${it.y}`);
    for (const d of generated.doorList) taken.add(`${d.x},${d.y}`);
    for (const t of trapPlan) taken.add(`${t.x},${t.y}`);
    const enemyCells = new Set(enemySpawns.map(e => `${e.x},${e.y}`));
    for (const e of enemyCells) taken.add(e);
    Recruits.setupForMap({ grid: dungeonMap, rooms: currentRooms, mapIndex, taken, enemyCells, seed: Rng.mapSeed(Rng.gameSeed(), mapIndex) });
  }
  if (typeof Bosses !== 'undefined') {                                      // a cada 5 masmorras, um chefe guarda a sala do fim
    const taken = new Set(enemySpawns.map(e => `${e.x},${e.y}`));
    for (const k of keysOnFloor) taken.add(`${k.x},${k.y}`);
    for (const it of itemsOnFloor) taken.add(`${it.x},${it.y}`);
    for (const t of trapPlan) taken.add(`${t.x},${t.y}`);
    for (const d of generated.doorList) taken.add(`${d.x},${d.y}`);
    Bosses.setupForMap({ grid: dungeonMap, rooms: currentRooms, mapIndex, seed: Rng.gameSeed(), goal: GOAL_POS, taken });
  }
  if (typeof Story !== 'undefined') {                                       // a próxima página da história, num salão (às vezes)
    const taken = new Set(enemySpawns.map(e => `${e.x},${e.y}`));
    for (const k of keysOnFloor) taken.add(`${k.x},${k.y}`);
    for (const it of itemsOnFloor) taken.add(`${it.x},${it.y}`);
    for (const t of trapPlan) taken.add(`${t.x},${t.y}`);
    for (const d of generated.doorList) taken.add(`${d.x},${d.y}`);
    Story.setupForMap({ grid: dungeonMap, rooms: currentRooms, mapIndex, seed: Rng.gameSeed(), taken });
  }
  initFog();
  if (typeof showToast === 'function') {
    showToast(`Você adentrou ${currentTheme.name} (Mapa ${currentMapIndex}).`, 'portal');
  }
  checkKeyPickupAt(player.x, player.y);
  updateInventoryHUD();
  updateCharacterHUD();
  updateFogOfWar();
  updateAll();
}

function resetGame() {
  player.steps = 0;
  player.coins = 0;
  PartyInventory.clearCoins();
  // nova partida: a equipe volta com Vida e Fadiga cheias (depois de uma derrota, todos estavam caídos)
  if (typeof PartyState !== 'undefined') {
    const refill = () => {
      for (const m of PartyState.getMembers()) if (m) { m.character.progress.level = null; m.character.progress.xp = 0; PartyState.touch(); m.character.progress.hp = m.derived.maxHp; m.character.progress.fp = m.derived.maxFp; }   // nova partida: volta ao nível de origem
      PartyState.touch();
    };
    if (typeof PartyDeath !== 'undefined') {
      // quem morreu não volta sozinho: se a equipe perdeu gente, a nova partida recomeça com a equipe inicial completa
      const lostSomeone = PartyDeath.list().length > 0 || PartyState.getMembers().some(m => !m);
      PartyDeath.reset();
      if (lostSomeone) PartyState.init().then(refill); else refill();
    } else refill();
  }
  if (typeof ClassFeatures !== 'undefined') ClassFeatures.reset();
  if (typeof Story !== 'undefined') Story.reset({ keepIntro: true });       // nova partida: as pistas e os chefes recomeçam (a abertura não repete)
  if (typeof Recruits !== 'undefined') Recruits.reset();          // nova partida: os recrutas voltam a esperar
  if (typeof LootRules !== 'undefined') LootRules.resetState();   // nova partida: a memória dos tesouros recomeça
  startRun();                                                     // e a semente da partida é nova
  if (typeof SeedShare !== 'undefined') SeedShare.refresh();
  showToast(`Nova Masmorra gerada: ${currentTheme.name}!`, 'info');
}

function teleportNearGoal() {
  for (const k of keysOnFloor) {
    k.collected = true;
  }
  player.keys.iron = false;
  player.keys.gold = false;
  player.keysUsed.iron = true;
  player.keysUsed.gold = true;
  PartyInventory.clearMapBound();
  updateInventoryHUD();

  const preDoorY = GOAL_POS.y === 2 ? 4 : 31;
  const preDoor = getDoor(GOAL_POS.x, preDoorY);
  if (preDoor) {
    preDoor.unlocked = true;
    preDoor.open = true;
    preDoor.anim = 1;
  }
  player.x = GOAL_POS.x;
  player.y = GOAL_POS.y;
  player.dir = GOAL_POS.dir;
  updateFogOfWar();
  updateAll();
  showToast(`Chaves concedidas e posicionado em (${GOAL_POS.x}, ${GOAL_POS.y})! A saída está logo à frente.`, 'portal');
}

function toggleFogCheat() {
  revealAllCheat = !revealAllCheat;
  const btn = document.getElementById('btnToggleFog');
  btn.textContent = `Revelar Mapa: ${revealAllCheat ? 'On' : 'Off'}`;
  btn.classList.toggle('active', revealAllCheat);
  renderMinimap();
}
