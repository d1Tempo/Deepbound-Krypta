/**
 * js/items/dev-items.js
 * Ferramenta de desenvolvimento (Console): coloca itens no chão da masmorra na hora, para testar a arte e a coleta sem esperar o sorteio.
 *   DevItems.drop('longsword')                    coloca uma espada longa na casa à frente do jogador
 *   DevItems.drop('longsword', { tier: 'rare' })  idem, com o brilho de um item raro (common, uncommon, rare ou magical)
 *   DevItems.dropAll()                            um de cada item nas casas livres mais próximas (para ver toda a arte de uma vez)
 *   DevItems.clear()                              tira do chão todos os itens (os sorteados também)
 *   DevItems.list()                               ids dos itens que podem ficar no chão
 * Os itens colocados aqui têm kind 'dev'. Não faz parte do jogo normal. Depende de ItemCatalog e dos globais do mapa
 * (player, dungeonMap, itemsOnFloor, keysOnFloor, coinsOnFloor, DIRECTIONS, MAP_SIZE, TILE_FREE).
 */
const DevItems = (function () {
  let counter = 0;
  const NOT_ON_FLOOR = ['key', 'map', 'coin'];   // chaves, Mapa e moedas têm o seu próprio desenho no chão

  function list() {
    return ItemCatalog.all().filter(i => !NOT_ON_FLOOR.includes(i.type)).map(i => i.id);
  }
  function isFree(x, y) {
    return x >= 0 && x < MAP_SIZE && y >= 0 && y < MAP_SIZE && dungeonMap[y] && dungeonMap[y][x] === TILE_FREE;
  }
  function occupied(x, y) {
    const here = o => !o.collected && o.x === x && o.y === y;
    return itemsOnFloor.some(here) || keysOnFloor.some(here) || coinsOnFloor.some(here);
  }
  function redraw() {
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    if (typeof renderMinimap === 'function') renderMinimap();
  }
  function make(itemId, x, y, opts) {
    const o = opts || {};
    return {
      id: 'dev-' + (++counter), type: 'item', itemId, ref: o.ref || itemId,
      tier: o.tier || (typeof LootRules !== 'undefined' ? LootRules.tierOf(itemId) : 'common'),
      kind: 'dev', x, y, place: 'room', rolledPlace: 'room', spot: 'floor', collected: false
    };
  }

  // Coloca um item no chão: na casa livre mais próxima à frente do jogador (1 a 4 casas); senão, na casa do jogador.
  // opts: { tier, ref, x, y } (x e y escolhem a casa). Devolve o item colocado, ou null se não coube.
  function drop(itemId, opts) {
    const o = opts || {};
    if (!ItemCatalog.has(itemId) || NOT_ON_FLOOR.includes(ItemCatalog.get(itemId).type)) return null;
    let spot = null;
    if (o.x !== undefined && o.y !== undefined) {
      if (isFree(o.x, o.y) && !occupied(o.x, o.y)) spot = { x: o.x, y: o.y };
    } else {
      const d = DIRECTIONS[player.dir];
      for (let steps = 1; steps <= 4 && !spot; steps++) {
        const x = player.x + d.dx * steps;
        const y = player.y + d.dy * steps;
        if (!isFree(x, y)) break;                       // parede ou porta: não passa
        if (!occupied(x, y)) spot = { x, y };
      }
      if (!spot && isFree(player.x, player.y) && !occupied(player.x, player.y)) spot = { x: player.x, y: player.y };
    }
    if (!spot) return null;
    const obj = make(itemId, spot.x, spot.y, o);
    itemsOnFloor.push(obj);
    if (typeof preloadFloorItemArt === 'function') preloadFloorItemArt();
    redraw();
    return obj;
  }

  // Um de cada item, nas casas livres mais próximas do jogador (busca em largura, sem atravessar paredes nem portas).
  function dropAll(opts) {
    const ids = list();
    const seen = new Set([player.x + ',' + player.y]);
    const queue = [[player.x, player.y]];
    const placed = [];
    while (queue.length > 0 && placed.length < ids.length) {
      const [x, y] = queue.shift();
      if (isFree(x, y) && !occupied(x, y)) {
        const obj = make(ids[placed.length], x, y, opts);
        itemsOnFloor.push(obj);
        placed.push(obj);
      }
      for (const d of DIRECTIONS) {
        const nx = x + d.dx, ny = y + d.dy, k = nx + ',' + ny;
        if (!seen.has(k) && isFree(nx, ny)) { seen.add(k); queue.push([nx, ny]); }
      }
    }
    if (typeof preloadFloorItemArt === 'function') preloadFloorItemArt();
    redraw();
    return placed;
  }

  function clear() {
    for (const it of itemsOnFloor) it.collected = true;
    redraw();
  }

  return { list, drop, dropAll, clear };
})();
