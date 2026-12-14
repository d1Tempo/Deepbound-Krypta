/**
 * js/dungeon/spawns.js
 * Onde os inimigos ficam na masmorra. planEnemySpawns() roda no fim do gerador (depois dos cortes de sala) e devolve a lista
 * [{ type, x, y, group, place: 'room' | 'dead_end', awake }]. Regras:
 *   - salões: um grupo parado no meio de alguns salões (nunca no salão inicial nem no da saída);
 *   - becos sem saída: um guardião (às vezes dois) uma casa antes do fim, onde estão chaves, moedas e tesouros;
 *   - nunca perto de portas, do início, da saída ou da curva de chegada; poucos no mapa 1, mais nos seguintes;
 *   - esqueletos a partir do mapa 2; a aranha gigante (casa inteira, sozinha) num salão a partir do mapa 3;
 *   - uma parte dos grupos dos salões é "desperta" (awake): vigia e vem atrás da equipe ao vê-la (js/combat/guardians.js).
 * Depende de config.js (constantes de tile, START_POS, GOAL_POS, ARRIVAL_POS, DIRECTIONS).
 */
const EnemySpawns = (function () {
  const AWAKE_CHANCE = 0.35;
  const MIN_DOOR_DIST = 2;
  const SPIDER_MIN_MAP = 3;     // a aranha gigante ocupa a casa inteira: sozinha, num salão, a partir do mapa 3
  const SPIDER_CHANCE = 0.2;    // chance de cada grupo de salão ser a aranha (no máximo maxSpiders por mapa)
  function maxSpiders(mapIndex) { return mapIndex >= 6 ? 2 : (mapIndex >= SPIDER_MIN_MAP ? 1 : 0); }

  function groupsForMap(mapIndex) { return Math.min(6, 1 + mapIndex); }         // mapa 1: 2 grupos nos salões; mapa 2: 3...
  function maxGuards(mapIndex) { return mapIndex <= 1 ? 2 : Math.min(5, 1 + mapIndex); }   // guardiões de beco por mapa
  function guardChance(mapIndex) { return mapIndex <= 1 ? 0.5 : 0.8; }

  function pickType(mapIndex, rng) { return mapIndex >= 2 && rng() < 0.4 ? 'skeleton' : 'goblin'; }

  // opts: { grid, rooms, mapIndex, deadEnds, taken: Set("x,y") de casas com chave/moeda/item, skipRooms: [sala...], rng }
  function plan(opts) {
    const { grid, rooms, mapIndex, deadEnds } = opts;
    const rng = opts.rng || Math.random;
    const taken = opts.taken || new Set();
    const skipRooms = opts.skipRooms || [];
    const n = grid.length;
    const out = [];
    const used = new Set();
    let groupId = 0;

    const doorCells = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = grid[y][x];
      if (v === TILE_DOOR || v === TILE_ENTRANCE_DOOR || v === TILE_SPECIAL_DOOR) doorCells.push({ x, y });
    }
    const fixed = [START_POS, GOAL_POS, ARRIVAL_POS, ENTRANCE_DOOR_POS].filter(Boolean);
    const free = (x, y) => y >= 0 && y < n && x >= 0 && x < n && grid[y][x] === TILE_FREE;
    const farFromDoors = (x, y) => doorCells.every(d => Math.abs(d.x - x) + Math.abs(d.y - y) >= MIN_DOOR_DIST)
      && fixed.every(f => Math.abs(f.x - x) + Math.abs(f.y - y) >= 3);
    const ok = (x, y) => free(x, y) && !taken.has(`${x},${y}`) && !used.has(`${x},${y}`) && farFromDoors(x, y);
    const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    const inSkip = r => skipRooms.some(s => s && s.x0 === r.x0 && s.y0 === r.y0 && s.x1 === r.x1 && s.y1 === r.y1);

    // Salões: a casa livre mais próxima do centro.
    const candidates = shuffle(rooms.filter(r => !inSkip(r)));
    const wantRooms = groupsForMap(mapIndex);
    let made = 0, spiders = 0;
    for (const r of candidates) {
      if (made >= wantRooms) break;
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      let best = null, bestD = Infinity;
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
        if (!ok(x, y)) continue;
        const d = Math.abs(x - cx) + Math.abs(y - cy);
        if (d < bestD) { bestD = d; best = { x, y }; }
      }
      if (!best) continue;
      used.add(`${best.x},${best.y}`);
      const group = ++groupId;
      if (spiders < maxSpiders(mapIndex) && rng() < SPIDER_CHANCE) {
        spiders++;
        out.push({ type: 'giant_spider', x: best.x, y: best.y, group, place: 'room', awake: rng() < AWAKE_CHANCE });
        made++;
        continue;
      }
      const size = Math.min(4, 1 + Math.floor(rng() * 2) + (mapIndex >= 2 ? 1 : 0) + (mapIndex >= 4 && rng() < 0.5 ? 1 : 0));
      const awake = rng() < AWAKE_CHANCE;
      for (let i = 0; i < size; i++) out.push({ type: pickType(mapIndex, rng), x: best.x, y: best.y, group, place: 'room', awake });
      made++;
    }

    // Becos sem saída: o guardião fica uma casa antes do fim.
    let guards = 0;
    const orderedEnds = shuffle((deadEnds || []).slice());
    orderedEnds.sort((a, b) => (taken.has(`${b.endX},${b.endY}`) ? 1 : 0) - (taken.has(`${a.endX},${a.endY}`) ? 1 : 0));   // os becos com prêmio primeiro
    for (const de of orderedEnds) {
      if (guards >= maxGuards(mapIndex)) break;
      const prize = taken.has(`${de.endX},${de.endY}`);
      if (rng() >= (prize ? guardChance(mapIndex) : guardChance(mapIndex) * 0.4)) continue;
      const d = DIRECTIONS[de.endDir];
      const gx = de.endX - d.dx, gy = de.endY - d.dy;
      if (!ok(gx, gy)) continue;
      if (rooms.some(r => gx >= r.x0 && gx <= r.x1 && gy >= r.y0 && gy <= r.y1)) continue;   // o beco é só o corredor
      used.add(`${gx},${gy}`);
      guards++;
      const group = ++groupId;
      const count = mapIndex >= 3 && rng() < 0.4 ? 2 : 1;
      for (let i = 0; i < count; i++) out.push({ type: pickType(mapIndex, rng), x: gx, y: gy, group, place: 'dead_end', awake: false });
    }
    return out;
  }

  return { SPIDER_MIN_MAP, SPIDER_CHANCE, maxSpiders, AWAKE_CHANCE, MIN_DOOR_DIST, groupsForMap, maxGuards, guardChance, plan };
})();
