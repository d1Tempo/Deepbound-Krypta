/**
 * js/combat/dev-enemies.js
 * Ferramenta de desenvolvimento (Console) para ver os inimigos e as animações sem esperar o combate existir:
 *   DevEnemies.spawn('goblin')        coloca um goblin na casa livre à frente do jogador (1 a 4 casas); também 'skeleton' e 'giant_spider' (ocupa a casa inteira)
 *   DevEnemies.spawnGroup('goblin', 4)   um grupo de até 4 na casa à frente (2x2); também uma lista: ['goblin','goblin','skeleton']
 *   DevEnemies.attackGroup('hit')   todos atacam, um depois do outro; 'miss', ou 'mixed' (sorteia acerto e erro de cada um)
 *   DevEnemies.attack('hit')          o primeiro inimigo ataca e ACERTA (sangue na diagonal); 'miss' = errou (vento na diagonal)
 *   DevEnemies.fx('blood' | 'venom' | 'wind', { from: 'party' })   só o efeito na tela, sem inimigo; mágicos: 'arcane' | 'fire' | 'ice' | 'lightning' | 'holy' com { from: 'party', targets: [{ x: 0.5, y: 0.6 }], big: true }
 *   DevEnemies.clear()                tira os inimigos      DevEnemies.list()   ids disponíveis
 * Não faz parte do jogo normal.
 */
const DevEnemies = (function () {
  function isOpen(x, y) {
    return x >= 0 && x < MAP_SIZE && y >= 0 && y < MAP_SIZE && dungeonMap[y] && dungeonMap[y][x] === TILE_FREE;
  }
  function isFree(x, y) { return isOpen(x, y) && !Enemies.at(x, y); }
  function redraw() {
    if (typeof preloadEnemySheets === 'function') preloadEnemySheets();
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    if (typeof Turns !== 'undefined') Turns.check();   // inimigo ao lado da equipe: a batalha começa
  }
  function list() { return EnemyCatalog.all().map(e => e.id); }
  // Coloca o inimigo na casa livre mais próxima à frente do jogador, sem atravessar paredes. Devolve o inimigo ou null.
  function spawn(typeId, opts) {
    if (!EnemyCatalog.has(typeId)) return null;
    const d = DIRECTIONS[player.dir];
    const o = opts || {};
    let e = null;
    if (o.x !== undefined && o.y !== undefined) { if (isFree(o.x, o.y)) e = Enemies.create(typeId, o.x, o.y); }
    else {
      for (let dist = 1; dist <= CombatRules.MAX_RANGE && !e; dist++) {
        const x = player.x + d.dx * dist, y = player.y + d.dy * dist;
        if (!isOpen(x, y)) break;                       // parede ou porta fechada à frente: para
        if (dist >= (o.minDist || 1) && !Enemies.at(x, y)) e = Enemies.create(typeId, x, y);   // casa ocupada: tenta a seguinte
      }
    }
    if (e) redraw();
    return e;
  }
  // Grupo na casa livre mais próxima à frente (1 a 4 casas). types: um id repetido n vezes, ou uma lista de ids (até 4).
  function spawnGroup(types, n) {
    const ids = Array.isArray(types) ? types.slice(0, Enemies.MAX_PER_CELL) : Array(Math.max(1, Math.min(Enemies.MAX_PER_CELL, n || 4))).fill(types);
    if (!ids.length || !ids.every(id => EnemyCatalog.has(id))) return [];
    const d = DIRECTIONS[player.dir];
    for (let dist = 1; dist <= CombatRules.MAX_RANGE; dist++) {
      const x = player.x + d.dx * dist, y = player.y + d.dy * dist;
      if (!isOpen(x, y)) break;
      if (Enemies.count(x, y) > 0) continue;
      const group = ids.map(id => Enemies.create(id, x, y)).filter(Boolean);
      redraw();
      return group;
    }
    return [];
  }
  // Todos os inimigos da casa mais próxima atacam, um depois do outro (um atraso entre cada um).
  function attackGroup(outcome, gapMs) {
    const gap = gapMs === undefined ? 450 : gapMs;
    const everyone = Enemies.all();
    let started = 0;
    everyone.forEach((e, i) => {
      const result = outcome === 'mixed' ? (Math.random() < 0.5 ? 'hit' : 'miss') : (outcome === 'miss' ? 'miss' : 'hit');
      if (Enemies.startAttack(e, result, i * gap)) started++;
    });
    return started;
  }
  function attack(outcome) {
    const e = Enemies.all()[0];
    if (!e) return false;
    return Enemies.startAttack(e, outcome === 'miss' ? 'miss' : 'hit');
  }
  function fx(kind, opts) { return CombatFx.play(kind, opts); }
  function clear() { if (typeof Pursuit !== 'undefined') Pursuit.stop(); if (typeof Turns !== 'undefined') Turns.stop(); Enemies.clear(); CombatFx.stop(); redraw(); }
  return { spawn, spawnGroup, attackGroup, attack, fx, clear, list };
})();
