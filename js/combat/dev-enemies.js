/**
 * js/combat/dev-enemies.js
 * Ferramenta de desenvolvimento (Console) para ver os inimigos e as animações sem esperar o combate existir:
 *   DevEnemies.spawn('goblin')        coloca um goblin na casa livre à frente do jogador (1 a 4 casas); também 'skeleton'
 *   DevEnemies.attack('hit')          o primeiro inimigo ataca e ACERTA (sangue na diagonal); 'miss' = errou (vento na diagonal)
 *   DevEnemies.fx('blood' | 'wind', { from: 'party' })   só o efeito na tela, sem inimigo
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
      for (let dist = 1; dist <= 4 && !e; dist++) {
        const x = player.x + d.dx * dist, y = player.y + d.dy * dist;
        if (!isOpen(x, y)) break;                       // parede ou porta fechada à frente: para
        if (dist >= (o.minDist || 1) && !Enemies.at(x, y)) e = Enemies.create(typeId, x, y);   // casa ocupada: tenta a seguinte
      }
    }
    if (e) redraw();
    return e;
  }
  function attack(outcome) {
    const e = Enemies.all()[0];
    if (!e) return false;
    return Enemies.startAttack(e, outcome === 'miss' ? 'miss' : 'hit');
  }
  function fx(kind, opts) { return CombatFx.play(kind, opts); }
  function clear() { Enemies.clear(); CombatFx.stop(); redraw(); }
  return { spawn, attack, fx, clear, list };
})();
