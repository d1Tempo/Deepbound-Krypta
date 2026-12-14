/**
 * js/items/loot-rules.js
 * Sorteio dos itens de um mapa (diretriz 18): suprimentos (rações, em todo mapa) e tesouros (armas, peças de armadura, poções...),
 * que são raros: um a cada duas ou três masmorras. A raridade do tesouro sorteado cresce com a profundidade.
 * É lógica pura: não desenha nada nem mexe no mapa. O gerador usa planMap (uma vez por mapa), rollMapLoot e placeTable.
 * A decisão "este mapa tem tesouro?" guarda memória entre os mapas (state) e é tomada UMA vez por mapa em planMap, porque o
 * gerador pode tentar o mesmo mapa várias vezes até ele ter solução. resetState() zera a memória (nova partida).
 * Depende de LootTables e ItemCatalog. rng devolve um número de 0 (inclusive) a 1 (exclusive); o padrão é Rng.random (js/core/rng.js).
 */
const LootRules = (function () {
  const TIER_ORDER = ['magical', 'rare', 'uncommon', 'common'];   // do mais raro ao mais comum
  const state = { mapsSinceTreasure: 0 };
  let currentPlan = null;

  function resetState() {
    state.mapsSinceTreasure = 0;
    currentPlan = null;
  }
  function tierWeightsFor(mapIndex) {
    let weights = LootTables.TIER_WEIGHTS[0].weights;
    for (const step of LootTables.TIER_WEIGHTS) if (mapIndex >= step.fromMap) weights = step.weights;
    return weights;
  }
  function tierOf(id) {
    for (const tier of TIER_ORDER) if (LootTables.TIERS[tier].some(e => e.id === id)) return tier;
    return 'common';
  }
  // Instância do item: armas ganham a durabilidade parcialmente gasta; o resto é só o id.
  function buildRef(id, rng) {
    const item = ItemCatalog.get(id);
    if (item && item.type === 'weapon' && typeof item.maxDurability === 'number') {
      const [lo, hi] = LootTables.DURABILITY_RANGE;
      return { id, durability: Math.max(1, Math.min(item.maxDurability, Math.round(item.maxDurability * (lo + (hi - lo) * rng())))) };
    }
    return id;
  }
  function pickWeighted(entries, rng) {
    const total = entries.reduce((s, e) => s + e.weight, 0);
    let r = rng() * total;
    for (const e of entries) {
      if (r < e.weight) return e;
      r -= e.weight;
    }
    return entries[entries.length - 1];
  }

  // Quantos tesouros: 0, 1 ou 2. "forced" = a garantia depois de mapas demais sem tesouro.
  function treasureCountFor(random, forced) {
    const T = LootTables.TREASURE;
    if (!forced && random() >= T.chance) return 0;
    return 1 + (random() < T.extraChance ? 1 : 0);
  }
  // Decide, UMA vez por mapa, quantos tesouros ele tem, e atualiza a memória entre os mapas.
  function planMap(mapIndex, rng) {
    const random = rng || Rng.random;
    const forced = state.mapsSinceTreasure >= LootTables.TREASURE.pityAfter;
    const treasureCount = treasureCountFor(random, forced);
    state.mapsSinceTreasure = treasureCount > 0 ? 0 : state.mapsSinceTreasure + 1;
    currentPlan = { mapIndex, treasureCount, forced };
    return currentPlan;
  }

  // Sorteia um tesouro do mapa: raridade por profundidade, depois um item da tabela. Se a raridade não tem item válido, desce
  // para a mais comum seguinte. copies conta as cópias já sorteadas neste mapa (para o limite maxPerMap). Devolve o id, ou null.
  function rollTreasureItem(mapIndex, rng, copies) {
    const random = rng || Rng.random;
    const used = copies || {};
    const weights = tierWeightsFor(mapIndex);
    const tierEntries = TIER_ORDER.map(t => ({ t, weight: weights[t] || 0 })).filter(x => x.weight > 0);
    let tier = pickWeighted(tierEntries, random).t;
    let candidates = [];
    for (let i = TIER_ORDER.indexOf(tier); i < TIER_ORDER.length && candidates.length === 0; i++) {
      tier = TIER_ORDER[i];
      candidates = LootTables.TIERS[tier].filter(e => ItemCatalog.has(e.id) && (e.minMap || 1) <= mapIndex && (e.maxPerMap === undefined || (used[e.id] || 0) < e.maxPerMap));
    }
    return candidates.length === 0 ? null : pickWeighted(candidates, random).id;
  }

  // Itens de um mapa: os suprimentos de sempre e os tesouros do plano (planMap). Sem plano, os tesouros são sorteados na hora,
  // sem a garantia e sem mexer na memória. Devolve [{ id, ref, tier, kind: 'supply' | 'tool' | 'ammo' | 'treasure' }].
  function rollMapLoot(mapIndex, rng, plan) {
    const random = rng || Rng.random;
    const out = [];
    const copies = {};
    const add = (id, kind) => {
      copies[id] = (copies[id] || 0) + 1;
      out.push({ id, ref: buildRef(id, random), tier: tierOf(id), kind });
    };
    for (const s of LootTables.SUPPLIES) {
      if (!ItemCatalog.has(s.id)) continue;
      for (let i = 0; i < s.count; i++) add(s.id, 'supply');
    }
    const L = LootTables.LOCKPICKS;
    if (L && ItemCatalog.has(L.id) && random() < L.chance) add(L.id, 'tool');
    if (LootTables.AMMO) {
      for (let i = 0; i < LootTables.AMMO.count; i++) {
        const e = pickWeighted(LootTables.AMMO.entries.filter(x => ItemCatalog.has(x.id)), random);
        if (e) add(e.id, 'ammo');
      }
    }
    const usable = plan && (plan.mapIndex === undefined || plan.mapIndex === mapIndex) ? plan : null;
    const treasureCount = usable ? usable.treasureCount : treasureCountFor(random, false);
    for (let i = 0; i < treasureCount; i++) {
      const id = rollTreasureItem(mapIndex, random, copies);
      if (id) add(id, 'treasure');
    }
    return out;
  }

  // Tabela de lugares (para o gerador): [{ value: 'room' | 'dead_end' | 'secret', pct }]
  function placeTable(tier) {
    const p = LootTables.PLACES[tier] || LootTables.PLACES.common;
    return [{ value: 'room', pct: p.room }, { value: 'dead_end', pct: p.dead_end }, { value: 'secret', pct: p.secret }];
  }

  return { TIER_ORDER, state, resetState, tierWeightsFor, tierOf, buildRef, planMap, getPlan: () => currentPlan, treasureCountFor, rollTreasureItem, rollMapLoot, placeTable };
})();
