/**
 * js/items/loot-tables.js
 * Dados puros do sorteio dos itens encontrados na masmorra (diretriz 18 do README). Valores em proposta, a calibrar.
 * Dois grupos: SUPRIMENTOS (rações, em todo mapa) e TESOUROS (armas, peças de armadura, poções e pergaminhos mágicos),
 * que são RAROS: aparecem a cada duas ou três masmorras.
 * Moedas, chaves e o Mapa Encantado NÃO entram aqui (têm o seu próprio sorteio no gerador).
 * Cada entrada: { id, weight, minMap?, maxPerMap? }. O id é o do catálogo (ItemCatalog). A raridade é a lista em que o item está.
 * Itens mágicos (com bônus) ainda não existem: a lista "magical" está vazia, e o sorteio cai para "rare".
 */
const LootTables = {
  // Suprimentos: aparecem em TODO mapa (a comida recupera Fadiga; a poção de cura, Vida).
  // Poções de Cura também: as batalhas tiram muita Vida, então todo mapa traz 2 (além das que saem nos tesouros).
  SUPPLIES: [{ id: 'ration', count: 3 }, { id: 'potion_healing', count: 2 }],

  // Saco de Gazuas (ferramenta do ladino): em cada mapa há essa chance (proposta; o ladino quase não deve depender disso, as chaves e alavancas é que abrem a masmorra) de achar um, solto pelo chão como os suprimentos.
  LOCKPICKS: { id: 'lockpicks', chance: 0.2 },

  // Munição: achada SOLTA, uma unidade por vez (que empilha na bolsa, até 20 por slot). Em todo mapa, "count" unidades sorteadas pelo peso.
  AMMO: { count: 3, entries: [{ id: 'arrow', weight: 5 }, { id: 'bolt', weight: 3 }, { id: 'sling_bullet', weight: 2 }] },

  // Tesouros: armas, peças de armadura, poções e pergaminhos. Raros: a chance por mapa é pequena, mas depois de
  // "pityAfter" mapas seguidos sem tesouro, o mapa seguinte TEM um (nunca mais de 2 mapas seguidos sem). Com chance 0,25 dá um
  // tesouro a cada 2,3 mapas em média. Quando há tesouro, "extraChance" é a chance de vir um segundo.
  TREASURE: { chance: 0.25, pityAfter: 2, extraChance: 0.15 },

  // Chance de cada raridade (em %), por profundidade: vale a última linha com fromMap <= mapa atual.
  TIER_WEIGHTS: [
    { fromMap: 1, weights: { common: 75, uncommon: 22, rare: 3, magical: 0 } },
    { fromMap: 3, weights: { common: 55, uncommon: 35, rare: 9, magical: 1 } },
    { fromMap: 5, weights: { common: 40, uncommon: 40, rare: 17, magical: 3 } }
  ],

  // Onde cada raridade fica (em %): sala, beco sem saída ou passagem secreta. Os raros preferem os esconderijos.
  PLACES: {
    common:   { room: 60, dead_end: 30, secret: 10 },
    uncommon: { room: 50, dead_end: 35, secret: 15 },
    rare:     { room: 50, dead_end: 30, secret: 20 },
    magical:  { room: 30, dead_end: 40, secret: 30 }
  },

  // Armas achadas já vêm com a durabilidade parcialmente gasta: de 50% a 100% do máximo.
  DURABILITY_RANGE: [0.5, 1],

  TIERS: {
    common: [
      { id: 'potion_healing', weight: 22 },
      { id: 'dagger', weight: 4 }, { id: 'shortsword', weight: 4 }, { id: 'mace', weight: 4 }, { id: 'handaxe', weight: 4 },
      { id: 'spear', weight: 4 }, { id: 'quarterstaff', weight: 3 }, { id: 'light_hammer', weight: 3 }, { id: 'sling', weight: 3 }, { id: 'dart', weight: 3 },
      { id: 'leather', weight: 5 }, { id: 'padded', weight: 4 }, { id: 'leather_boots', weight: 5 }, { id: 'leather_gloves', weight: 5 }, { id: 'copper_ring', weight: 4 }
    ],
    uncommon: [
      { id: 'potion_vigor', weight: 34 }, { id: 'potion_antidote', weight: 16 }, { id: 'scroll_healing', weight: 14 }, { id: 'scroll_vigor', weight: 10 }, { id: 'scroll_missile', weight: 12 },
      { id: 'longsword', weight: 8 }, { id: 'rapier', weight: 6 }, { id: 'shortbow', weight: 6 }, { id: 'light_crossbow', weight: 5 },
      { id: 'battleaxe', weight: 5 }, { id: 'warhammer', weight: 5 },
      { id: 'studded_leather', weight: 6 }, { id: 'hide', weight: 5 }, { id: 'chain_shirt', weight: 5 }, { id: 'shield', weight: 6, maxPerMap: 1 },
      { id: 'iron_helm', weight: 6, maxPerMap: 1 }, { id: 'iron_bracers', weight: 6, maxPerMap: 1 }, { id: 'iron_greaves', weight: 6, maxPerMap: 1 },
      { id: 'bronze_amulet', weight: 4, maxPerMap: 1 }
    ],
    rare: [
      { id: 'scroll_detect', weight: 8 }, { id: 'scroll_fireball', weight: 6 }, { id: 'scroll_ice', weight: 6 }, { id: 'scroll_lightning', weight: 6 }, { id: 'greatsword', weight: 10 }, { id: 'longbow', weight: 8 }, { id: 'hand_crossbow', weight: 6 },
      { id: 'scale_mail', weight: 6, minMap: 3, maxPerMap: 1 }, { id: 'breastplate', weight: 6, minMap: 3, maxPerMap: 1 },
      { id: 'ring_mail', weight: 6, minMap: 3, maxPerMap: 1 }, { id: 'half_plate', weight: 4, minMap: 4, maxPerMap: 1 },
      { id: 'chain_mail', weight: 4, minMap: 4, maxPerMap: 1 }, { id: 'splint', weight: 3, minMap: 5, maxPerMap: 1 }, { id: 'plate', weight: 2, minMap: 5, maxPerMap: 1 }
    ],
    magical: []
  }
};
