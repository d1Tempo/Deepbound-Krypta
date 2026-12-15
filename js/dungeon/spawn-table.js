/**
 * js/dungeon/spawn-table.js
 * A TABELA ÚNICA de quem aparece, onde e a partir de que mapa. É a única fonte: o gerador (spawns.js: salões e becos sem saída) e a emboscada do descanso
 * (ambush.js) só pedem "um grupo para este lugar e este mapa" e a tabela responde com a lista de tipos. Para criar um inimigo novo (ou mudar quando ele
 * aparece) basta mexer aqui e em enemy-catalog.js: nenhum outro arquivo escolhe tipos de inimigo.
 *
 * Lugares (place): 'room' (grupo parado no salão), 'dead_end' (guardião do beco sem saída) e 'ambush' (emboscada do descanso).
 * Cada entrada de GROUPS é um jeito de o grupo ser formado:
 *   band         bando misto: cada membro sorteado entre BAND (goblin; esqueleto a partir do mapa 2; zumbi a partir do mapa 4);
 *   pack         grupo de um tipo só (rato gigante, lobo, zumbi, carniçal, sombra): o tamanho vem de size[lugar] = [mín, máx];
 *   solo+chance  um bicho sozinho que ocupa a casa (aranha gigante): chance[lugar] de ser ele, a partir de minMap.
 * "weight" é o peso do sorteio entre as formas possíveis no lugar e no mapa. Nunca mais de 4 numa casa.
 * Depende de Rng (só para o sorteio padrão).
 */
const SpawnTable = (function () {
  const MAX_GROUP = 4;                      // as quatro posições de uma casa

  // Membros do bando misto (peso entre eles): nos primeiros mapas só goblins; do mapa 2 em diante, 4 de cada 10 são esqueletos.
  const BAND = [
    { type: 'goblin',   minMap: 1, weight: 6 },
    { type: 'skeleton', minMap: 2, weight: 4 },
    { type: 'zombie',   minMap: 4, weight: 3 }
  ];

  const clamp4 = n => Math.max(1, Math.min(MAX_GROUP, n));
  const between = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

  const GROUPS = [
    // Aranha Gigante: sozinha (ocupa a casa inteira). Salão a partir do mapa 3 (no máximo maxPerMap por mapa) e emboscada a partir do mapa 3.
    { id: 'giant_spider', kind: 'solo', type: 'giant_spider', minMap: 3, chance: { room: 0.2, ambush: 0.25 }, maxPerMap: map => (map >= 6 ? 2 : (map >= 3 ? 1 : 0)) },
    // Bando misto de goblins e esqueletos (o que já existia).
    { id: 'band', kind: 'band', weight: 10, minMap: 1, places: ['room', 'dead_end', 'ambush'],
      size: (place, map, rng) => {
        if (place === 'dead_end') return map >= 3 && rng() < 0.4 ? 2 : 1;
        if (place === 'ambush') return clamp4(2 + Math.floor(rng() * 2) + (map >= 3 ? 1 : 0));
        return clamp4(1 + Math.floor(rng() * 2) + (map >= 2 ? 1 : 0) + (map >= 4 && rng() < 0.5 ? 1 : 0));
      } },
    // Rato gigante: fraco, em grupos, do mapa 1. Serve de guardião de beco (1 ou 2) e de emboscada.
    { id: 'giant_rat', kind: 'pack', type: 'giant_rat', weight: 3, minMap: 1, places: ['room', 'dead_end', 'ambush'],
      size: { room: [2, 4], dead_end: [1, 2], ambush: [2, 4] } },
    // Lobo: matilha de 2 ou 3, do mapa 2 (salão e emboscada; não guarda beco).
    { id: 'wolf', kind: 'pack', type: 'wolf', weight: 4, minMap: 2, places: ['room', 'ambush'],
      size: { room: [2, 3], ambush: [2, 3] } },
    // Mortos-vivos das masmorras fundas (a Legião que sobe pelas rachaduras do Véu). Zumbi: sozinho ou em grupo, do mapa 4 (e também entra no bando misto).
    { id: 'zombie', kind: 'pack', type: 'zombie', weight: 3, minMap: 4, places: ['room', 'dead_end', 'ambush'],
      size: { room: [1, 3], dead_end: [1, 1], ambush: [1, 3] } },
    // Carniçal: grupo de 2 ou 3, do mapa 5 (paralisa).
    { id: 'ghoul', kind: 'pack', type: 'ghoul', weight: 3, minMap: 5, places: ['room', 'ambush'],
      size: { room: [2, 3], ambush: [2, 3] } },
    // Sombra: 1 ou 2, do mapa 5 (só se luta bem contra ela com magia ou poder radiante).
    { id: 'shadow', kind: 'pack', type: 'shadow', weight: 2, minMap: 5, places: ['room', 'dead_end', 'ambush'],
      size: { room: [1, 2], dead_end: [1, 1], ambush: [1, 2] } },
    // SEGUNDA LEVA (masmorras fundas): Ogro sozinho (ocupa a casa inteira), do mapa 6; Múmia, do mapa 7; Espectro (drena Vida máxima), do mapa 8; Aparição (2 ações), do mapa 9.
    { id: 'ogre', kind: 'pack', type: 'ogre', weight: 2, minMap: 6, places: ['room', 'dead_end', 'ambush'],
      size: { room: [1, 1], dead_end: [1, 1], ambush: [1, 1] } },
    { id: 'mummy', kind: 'pack', type: 'mummy', weight: 2, minMap: 7, places: ['room', 'dead_end', 'ambush'],
      size: { room: [1, 2], dead_end: [1, 1], ambush: [1, 2] } },
    { id: 'wraith', kind: 'pack', type: 'wraith', weight: 2, minMap: 8, places: ['room', 'ambush'],
      size: { room: [1, 2], ambush: [1, 2] } },
    { id: 'wight', kind: 'pack', type: 'wight', weight: 2, minMap: 9, places: ['room', 'dead_end', 'ambush'],
      size: { room: [1, 2], dead_end: [1, 1], ambush: [1, 1] } }
  ];

  function pickWeighted(list, rng) {
    const total = list.reduce((n, x) => n + x.weight, 0);
    let r = rng() * total;
    for (const x of list) { r -= x.weight; if (r < 0) return x; }
    return list[list.length - 1];
  }
  // Um membro do bando misto para o mapa.
  function bandMember(mapIndex, rng) {
    const ok = BAND.filter(b => mapIndex >= b.minMap);
    return (ok.length === 1 ? ok[0] : pickWeighted(ok, rng)).type;
  }
  function maxSpiders(mapIndex) { return GROUPS[0].maxPerMap(mapIndex); }

  // O grupo (lista de ids de tipo) para um lugar e um mapa. opts.spidersLeft: quantas aranhas ainda cabem no mapa (só vale no salão); sem opts, sem limite.
  function compose(place, mapIndex, rng, opts) {
    const random = rng || Rng.random;
    const spidersLeft = opts && opts.spidersLeft !== undefined ? opts.spidersLeft : Infinity;
    for (const g of GROUPS) {
      if (g.kind !== 'solo' || mapIndex < g.minMap || !g.chance || g.chance[place] === undefined) continue;
      if (place === 'room' && spidersLeft <= 0) continue;
      if (random() < g.chance[place]) return [g.type];
    }
    const options = GROUPS.filter(g => g.kind !== 'solo' && mapIndex >= g.minMap && g.places.includes(place));
    const g = options.length === 1 ? options[0] : pickWeighted(options, random);
    if (g.kind === 'pack') { const [lo, hi] = g.size[place]; return Array.from({ length: clamp4(between(random, lo, hi)) }, () => g.type); }
    const n = g.size(place, mapIndex, random);
    return Array.from({ length: n }, () => bandMember(mapIndex, random));
  }

  // Todos os tipos que podem aparecer num lugar e mapa (para testes e documentação).
  function typesFor(place, mapIndex) {
    const out = new Set();
    for (const g of GROUPS) {
      if (mapIndex < g.minMap) continue;
      if (g.kind === 'solo') { if (g.chance && g.chance[place] !== undefined) out.add(g.type); continue; }
      if (!g.places.includes(place)) continue;
      if (g.kind === 'pack') out.add(g.type); else for (const b of BAND) if (mapIndex >= b.minMap) out.add(b.type);
    }
    return Array.from(out);
  }

  return { MAX_GROUP, BAND, GROUPS, SPIDER_MIN_MAP: GROUPS[0].minMap, SPIDER_CHANCE: GROUPS[0].chance.room, SPIDER_CHANCE_AMBUSH: GROUPS[0].chance.ambush, maxSpiders, compose, typesFor };
})();
