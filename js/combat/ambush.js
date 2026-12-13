/**
 * js/combat/ambush.js
 * Emboscada do descanso (Etapa 5): quando o descanso é interrompido (PartyFatigue.rest devolve "ambush"), um grupo de inimigos aparece ao
 * lado da equipe e a BATALHA começa de verdade. O resultado da vigília decide a surpresa:
 *   alert     a sentinela percebeu a tempo: os inimigos perdem o primeiro turno;
 *   normal    ninguém é surpreendido: iniciativa normal;
 *   surprised a equipe foi pega de surpresa: perde o primeiro turno de cada um.
 * O grupo depende da masmorra: nos primeiros mapas, goblins (e alguns esqueletos); a partir do mapa 3, às vezes uma Aranha Gigante.
 * Depende de Enemies, EnemyCatalog, Turns, player, dungeonMap, DIRECTIONS.
 */
const Ambush = (function () {
  const SPIDER_MIN_MAP = 3;
  const SPIDER_CHANCE = 0.25;

  // Os tipos do grupo para a masmorra mapIndex (1, 2, ...). rng: 0..1.
  function compose(mapIndex, rng) {
    const random = rng || Math.random;
    if (mapIndex >= SPIDER_MIN_MAP && random() < SPIDER_CHANCE) return ['giant_spider'];
    const count = Math.min(4, 2 + Math.floor(random() * 2) + (mapIndex >= 3 ? 1 : 0));
    const out = [];
    for (let i = 0; i < count; i++) out.push(mapIndex >= 2 && random() < 0.4 ? 'skeleton' : 'goblin');
    return out;
  }

  function isOpen(x, y) {
    return typeof dungeonMap !== 'undefined' && y >= 0 && y < dungeonMap.length && x >= 0 && x < dungeonMap[y].length && dungeonMap[y][x] === TILE_FREE
      && !(typeof isBlockedForMove === 'function' && isBlockedForMove(x, y))
      && !(typeof isAnyDoorCell === 'function' && isAnyDoorCell(x, y) && !(getDoor(x, y) || {}).open);
  }
  // A casa onde o grupo aparece: à frente, se estiver livre; senão ao lado ou atrás. Devolve { x, y, dir } ou null.
  function spot() {
    const order = [0, 1, 3, 2];                    // frente, depois os lados, por último atrás (relativo ao rumo do jogador)
    for (const turn of order) {
      const dir = (player.dir + turn) % 4;
      const d = DIRECTIONS[dir];
      const x = player.x + d.dx, y = player.y + d.dy;
      if (isOpen(x, y) && !Enemies.at(x, y)) return { x, y, dir };
    }
    return null;
  }

  // Faz o grupo aparecer e começa a batalha. ambush: o resultado de PartyFatigue.rest. opts: mapIndex, rng. Devolve os inimigos criados (ou []).
  function trigger(ambush, opts) {
    const o = opts || {};
    if (!ambush || typeof Enemies === 'undefined' || typeof Turns === 'undefined' || Turns.isActive()) return [];
    const mapIndex = o.mapIndex !== undefined ? o.mapIndex : (typeof currentMapIndex !== 'undefined' ? currentMapIndex : 1);
    const where = spot();
    if (!where) return [];                         // sem espaço ao redor: nada acontece
    const made = [];
    for (const id of compose(mapIndex, o.rng)) { const e = Enemies.create(id, where.x, where.y); if (e) made.push(e); }
    if (!made.length) return [];
    if (player.dir !== where.dir) {                // a equipe se vira para os inimigos
      player.dir = where.dir;
      if (typeof updateFogOfWar === 'function') updateFogOfWar();
      if (typeof updateAll === 'function') updateAll();
    }
    if (typeof preloadEnemySheets === 'function') preloadEnemySheets();
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    const surprise = ambush.outcome === 'alert' ? 'enemies' : (ambush.outcome === 'surprised' ? 'party' : null);
    Turns.start({ surprise });
    return made;
  }

  return { SPIDER_MIN_MAP, SPIDER_CHANCE, compose, spot, trigger };
})();
