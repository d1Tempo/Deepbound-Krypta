/**
 * js/items/item-catalog.js
 * Catálogo de itens-base (dados puros), com números do SRD 5.1: armas, armaduras, escudo e poção de cura.
 * Os itens são identificados por um "id" estável (ex.: 'longsword'). Personagens e inventários guardam apenas o id.
 * Um item guardado em mão, equipamento ou bolsa é o id (texto) ou uma instância { id, count?, durability? }.
 * O "name" de cada item vem de I18n (chave item.<id>); a lista abaixo guarda só o nome em português de origem.
 * "weight" é o peso de uma unidade, em libras (uma pilha pesa weight × quantidade).
 * Todo item de mão ou de corpo (arma, escudo, poção, armadura, peça) tem um ícone em pixel art em assets/items/<id>.png.
 * Propriedades das armas: finesse (acuidade), light (leve), heavy (pesada), thrown (arremesso), versatile (versátil),
 * two_handed (duas mãos), ammunition (munição), loading (recarga).
 */
const ItemCatalog = (function () {
  const WEAPON_LIST = [
    { id: 'dagger',        name: 'Adaga',            category: 'simple',  kind: 'melee',  dice: '1d4',  damageType: 'piercing',    properties: ['finesse', 'light', 'thrown'],        range: [20, 60] },
    { id: 'dart',          name: 'Dardo',            category: 'simple',  kind: 'ranged', dice: '1d4',  damageType: 'piercing',    properties: ['finesse', 'thrown'],                 range: [20, 60] },
    { id: 'sling',         name: 'Funda',            category: 'simple',  kind: 'ranged', dice: '1d4',  damageType: 'bludgeoning', properties: ['ammunition'],                        range: [30, 120] },
    { id: 'quarterstaff',  name: 'Bordão',           category: 'simple',  kind: 'melee',  dice: '1d6',  damageType: 'bludgeoning', properties: ['versatile'], versatileDice: '1d8' },
    { id: 'mace',          name: 'Maça',             category: 'simple',  kind: 'melee',  dice: '1d6',  damageType: 'bludgeoning', properties: [] },
    { id: 'spear',         name: 'Lança',            category: 'simple',  kind: 'melee',  dice: '1d6',  damageType: 'piercing',    properties: ['thrown', 'versatile'], versatileDice: '1d8', range: [20, 60] },
    { id: 'handaxe',       name: 'Machadinha',       category: 'simple',  kind: 'melee',  dice: '1d6',  damageType: 'slashing',    properties: ['light', 'thrown'],                   range: [20, 60] },
    { id: 'light_hammer',  name: 'Martelo leve',     category: 'simple',  kind: 'melee',  dice: '1d4',  damageType: 'bludgeoning', properties: ['light', 'thrown'],                   range: [20, 60] },
    { id: 'light_crossbow', name: 'Besta leve',      category: 'simple',  kind: 'ranged', dice: '1d8',  damageType: 'piercing',    properties: ['ammunition', 'loading', 'two_handed'], range: [80, 320] },
    { id: 'shortbow',      name: 'Arco curto',       category: 'simple',  kind: 'ranged', dice: '1d6',  damageType: 'piercing',    properties: ['ammunition', 'two_handed'],          range: [80, 320] },
    { id: 'longsword',     name: 'Espada longa',     category: 'martial', kind: 'melee',  dice: '1d8',  damageType: 'slashing',    properties: ['versatile'], versatileDice: '1d10' },
    { id: 'greatsword',    name: 'Montante',         category: 'martial', kind: 'melee',  dice: '2d6',  damageType: 'slashing',    properties: ['heavy', 'two_handed'] },
    { id: 'rapier',        name: 'Rapieira',         category: 'martial', kind: 'melee',  dice: '1d8',  damageType: 'piercing',    properties: ['finesse'] },
    { id: 'shortsword',    name: 'Espada curta',     category: 'martial', kind: 'melee',  dice: '1d6',  damageType: 'piercing',    properties: ['finesse', 'light'] },
    { id: 'battleaxe',     name: 'Machado de batalha', category: 'martial', kind: 'melee', dice: '1d8', damageType: 'slashing',    properties: ['versatile'], versatileDice: '1d10' },
    { id: 'warhammer',     name: 'Martelo de guerra', category: 'martial', kind: 'melee', dice: '1d8',  damageType: 'bludgeoning', properties: ['versatile'], versatileDice: '1d10' },
    { id: 'longbow',       name: 'Arco longo',       category: 'martial', kind: 'ranged', dice: '1d8',  damageType: 'piercing',    properties: ['ammunition', 'heavy', 'two_handed'], range: [150, 600] },
    { id: 'hand_crossbow', name: 'Besta de mão',     category: 'martial', kind: 'ranged', dice: '1d6',  damageType: 'piercing',    properties: ['ammunition', 'light', 'loading'],    range: [30, 120] }
  ];

  // dexCap: null = soma toda a Destreza; número = limite do bônus de Destreza; 0 = não soma Destreza (armadura pesada).
  const ARMOR_LIST = [
    { id: 'padded',          name: 'Acolchoada',         armorType: 'light',  baseAc: 11, dexCap: null, strReq: 0,  stealthDisadvantage: true },
    { id: 'leather',         name: 'Couro',              armorType: 'light',  baseAc: 11, dexCap: null, strReq: 0,  stealthDisadvantage: false },
    { id: 'studded_leather', name: 'Couro batido',       armorType: 'light',  baseAc: 12, dexCap: null, strReq: 0,  stealthDisadvantage: false },
    { id: 'hide',            name: 'Peles',              armorType: 'medium', baseAc: 12, dexCap: 2,    strReq: 0,  stealthDisadvantage: false },
    { id: 'chain_shirt',     name: 'Camisão de malha',   armorType: 'medium', baseAc: 13, dexCap: 2,    strReq: 0,  stealthDisadvantage: false },
    { id: 'scale_mail',      name: 'Brunea',             armorType: 'medium', baseAc: 14, dexCap: 2,    strReq: 0,  stealthDisadvantage: true },
    { id: 'breastplate',     name: 'Peitoral',           armorType: 'medium', baseAc: 14, dexCap: 2,    strReq: 0,  stealthDisadvantage: false },
    { id: 'half_plate',      name: 'Meia-armadura',      armorType: 'medium', baseAc: 15, dexCap: 2,    strReq: 0,  stealthDisadvantage: true },
    { id: 'ring_mail',       name: 'Cota de anéis',      armorType: 'heavy',  baseAc: 14, dexCap: 0,    strReq: 0,  stealthDisadvantage: true },
    { id: 'chain_mail',      name: 'Cota de malha',      armorType: 'heavy',  baseAc: 16, dexCap: 0,    strReq: 13, stealthDisadvantage: true },
    { id: 'splint',          name: 'Cota de talas',      armorType: 'heavy',  baseAc: 17, dexCap: 0,    strReq: 15, stealthDisadvantage: true },
    { id: 'plate',           name: 'Armadura de placas', armorType: 'heavy',  baseAc: 18, dexCap: 0,    strReq: 15, stealthDisadvantage: true }
  ];

  // Durabilidade máxima das armas (PROPOSTA, regra própria do jogo: o SRD não tem desgaste de armas).
  const MAX_DURABILITY = {
    dagger: 40, dart: 20, sling: 30, quarterstaff: 30, mace: 70, spear: 40, handaxe: 50, light_hammer: 70,
    light_crossbow: 40, shortbow: 40, longsword: 60, greatsword: 60, rapier: 60, shortsword: 60,
    battleaxe: 50, warhammer: 70, longbow: 40, hand_crossbow: 40
  };

  // Pesos em libras (SRD 5.1 para armas, armaduras, escudo e poção; as peças e itens do jogo são valores próprios, a calibrar).
  const WEIGHTS = {
    dagger: 1, dart: 0.25, sling: 0, quarterstaff: 4, mace: 4, spear: 3, handaxe: 2, light_hammer: 2, light_crossbow: 5,
    shortbow: 2, longsword: 3, greatsword: 6, rapier: 2, shortsword: 2, battleaxe: 4, warhammer: 2, longbow: 2, hand_crossbow: 3,
    padded: 8, leather: 10, studded_leather: 13, hide: 12, chain_shirt: 20, scale_mail: 45, breastplate: 20, half_plate: 40,
    ring_mail: 40, chain_mail: 55, splint: 60, plate: 65,
    iron_helm: 4, bronze_amulet: 0.5, iron_bracers: 4, leather_gloves: 1, iron_greaves: 8, leather_boots: 3, copper_ring: 0.1
  };

  // Munição de cada arma com a propriedade "ammunition": cada disparo gasta 1 unidade (regra do jogo; o SRD recupera metade, ignorado por ora).
  const AMMO_FOR = { shortbow: 'arrow', longbow: 'arrow', light_crossbow: 'bolt', hand_crossbow: 'bolt', sling: 'sling_bullet' };

  const items = {};
  for (const w of WEAPON_LIST) {
    items[w.id] = Object.freeze(Object.assign({ type: 'weapon', slot: 'hand', ammoType: AMMO_FOR[w.id] || null, twoHanded: w.properties.includes('two_handed'), icon: 'assets/items/' + w.id + '.png', maxDurability: MAX_DURABILITY[w.id], weight: WEIGHTS[w.id] }, w));
  }
  for (const a of ARMOR_LIST) {
    items[a.id] = Object.freeze(Object.assign({ type: 'armor', slot: 'torso', icon: 'assets/items/' + a.id + '.png', weight: WEIGHTS[a.id] }, a));
  }
  items.shield = Object.freeze({ id: 'shield', name: 'Escudo', type: 'shield', slot: 'hand', acBonus: 2, weight: 6, icon: 'assets/items/shield.png' });
  items.potion_healing = Object.freeze({ id: 'potion_healing', name: 'Poção de Cura', type: 'potion', slot: 'hand', weight: 0.5, stackable: true, maxStack: 5, icon: 'assets/items/potion_healing.png', effect: Object.freeze({ kind: 'heal', dice: '2d4', bonus: 2 }) });
  // Poção de Vigor e Ração: recuperam Fadiga (regra própria do jogo, a calibrar).
  items.potion_vigor = Object.freeze({ id: 'potion_vigor', name: 'Poção de Vigor', type: 'potion', slot: 'hand', weight: 0.5, stackable: true, maxStack: 5, icon: 'assets/items/potion_vigor.png', effect: Object.freeze({ kind: 'restore_fp', amount: 10 }) });
  // Poção contra Veneno: cura o veneno de quem a bebe (Etapa 5). Não faz nada em quem não está envenenado (e então não se gasta).
  items.potion_antidote = Object.freeze({ id: 'potion_antidote', name: 'Poção contra Veneno', type: 'potion', slot: 'hand', weight: 0.5, stackable: true, maxStack: 5, icon: 'assets/items/potion_antidote.png', effect: Object.freeze({ kind: 'cure_poison' }) });
  items.ration = Object.freeze({ id: 'ration', name: 'Ração', type: 'food', slot: 'bag', weight: 2, stackable: true, maxStack: 5, icon: 'assets/items/ration.png', effect: Object.freeze({ kind: 'restore_fp', amount: 6 }) });
  // Pergaminhos mágicos (regra própria do jogo): item de bolsa, lido por quem CONJURA (classe com magia e nível suficiente).
  // O pergaminho se gasta ao ser lido. effect.kind 'cast' + spell: cure_wounds (cura o mais ferido da equipe), restore_vigor
  // (devolve Fadiga a toda a equipe), detect_hidden (revela no mapa as passagens secretas e os itens escondidos).
  items.scroll_healing = Object.freeze({ id: 'scroll_healing', name: 'Pergaminho de Curar Ferimentos', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_healing.png', effect: Object.freeze({ kind: 'cast', spell: 'cure_wounds', dice: '1d8' }) });
  items.scroll_vigor = Object.freeze({ id: 'scroll_vigor', name: 'Pergaminho de Vigor', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_vigor.png', effect: Object.freeze({ kind: 'cast', spell: 'restore_vigor', amount: 5 }) });
  // Pergaminhos de ATAQUE: só em combate (precisam de inimigo ao alcance); qualquer um que conjura os lê, mesmo magias de nível 3.
  items.scroll_missile = Object.freeze({ id: 'scroll_missile', name: 'Pergaminho de Dardo Mágico', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_missile.png', effect: Object.freeze({ kind: 'cast', spell: 'magic_missile' }) });
  items.scroll_fireball = Object.freeze({ id: 'scroll_fireball', name: 'Pergaminho de Bola de Fogo', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_fireball.png', effect: Object.freeze({ kind: 'cast', spell: 'fireball' }) });
  items.scroll_ice = Object.freeze({ id: 'scroll_ice', name: 'Pergaminho de Bola de Gelo', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_ice.png', effect: Object.freeze({ kind: 'cast', spell: 'ice_ball' }) });
  items.scroll_lightning = Object.freeze({ id: 'scroll_lightning', name: 'Pergaminho de Relâmpago', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_lightning.png', effect: Object.freeze({ kind: 'cast', spell: 'lightning_bolt' }) });
  items.scroll_detect = Object.freeze({ id: 'scroll_detect', name: 'Pergaminho de Detectar o Oculto', type: 'scroll', slot: 'bag', weight: 0.1, stackable: true, maxStack: 5, icon: 'assets/items/scroll_detect.png', effect: Object.freeze({ kind: 'cast', spell: 'detect_hidden' }) });
  // Peças complementares da silhueta (elmo, amuleto, braceletes, luvas, grevas, botas, anel). acBonus: só as reforçadas (de ferro)
  // somam +1 de Classe de Armadura (proposta, a calibrar). O teto de CA está em EquipmentRules.AC_CAP.
  const PIECE_LIST = [
    { id: 'iron_helm',      name: 'Elmo de Ferro',       slot: 'head', acBonus: 1 },
    { id: 'bronze_amulet',  name: 'Amuleto de Bronze',   slot: 'neck', acBonus: 0 },
    { id: 'iron_bracers',   name: 'Braceletes de Ferro', slot: 'arms', acBonus: 1 },
    { id: 'leather_gloves', name: 'Luvas de Couro',      slot: 'hands', acBonus: 0 },
    { id: 'iron_greaves',   name: 'Grevas de Ferro',     slot: 'legs', acBonus: 1 },
    { id: 'leather_boots',  name: 'Botas de Couro',      slot: 'feet', acBonus: 0 },
    { id: 'copper_ring',    name: 'Anel de Cobre',       slot: 'ring', acBonus: 0 }
  ];
  for (const piece of PIECE_LIST) {
    items[piece.id] = Object.freeze({ id: piece.id, name: piece.name, type: 'piece', slot: piece.slot, acBonus: piece.acBonus, weight: WEIGHTS[piece.id], icon: 'assets/items/' + piece.id + '.png' });
  }

  // Itens que vão para a bolsa (não são vestidos nem seguram na mão). "mapBound": somem ao trocar de mapa.
  items.key_iron = Object.freeze({ id: 'key_iron', name: 'Chave de Ferro', type: 'key', slot: 'bag', weight: 0.2, icon: 'assets/keys/iron.png', mapBound: true });
  items.key_gold = Object.freeze({ id: 'key_gold', name: 'Chave de Ouro', type: 'key', slot: 'bag', weight: 0.2, icon: 'assets/keys/gold.png', mapBound: true });
  items.enchanted_map = Object.freeze({ id: 'enchanted_map', name: 'Mapa Encantado', type: 'map', slot: 'bag', weight: 0.1, icon: 'assets/keys/map.png', mapBound: true });
  // Moeda: empilhável (até 99 por pilha, ocupando 1 slot da bolsa).
  // Saco de Gazuas: ferramenta do ladino. maxDurability = quantas aberturas aguenta (cada porta aberta pela habilidade gasta 1); ao zerar, some.
  items.lockpicks = Object.freeze({ id: 'lockpicks', name: 'Saco de Gazuas', type: 'tool', slot: 'bag', weight: 0.5, maxDurability: 5, icon: 'assets/items/lockpicks.png' });
  items.gold_coin = Object.freeze({ id: 'gold_coin', name: 'Dobrão de Ouro', type: 'coin', slot: 'bag', weight: 0.02, icon: 'assets/objects/coin_icon.png', stackable: true, maxStack: 99 });
  // Munição: empilha até 20 por slot (a aljava do SRD), como as moedas. Pesos do SRD (20 flechas = 1 lb; 20 virotes = 1,5 lb; 20 projéteis = 1,5 lb).
  items.arrow = Object.freeze({ id: 'arrow', name: 'Flecha', type: 'ammo', slot: 'bag', weight: 0.05, stackable: true, maxStack: 20, icon: 'assets/items/arrow.png' });
  items.bolt = Object.freeze({ id: 'bolt', name: 'Virote', type: 'ammo', slot: 'bag', weight: 0.075, stackable: true, maxStack: 20, icon: 'assets/items/bolt.png' });
  items.sling_bullet = Object.freeze({ id: 'sling_bullet', name: 'Projétil de Funda', type: 'ammo', slot: 'bag', weight: 0.075, stackable: true, maxStack: 20, icon: 'assets/items/sling_bullet.png' });
  // O nome de cada item vem do arquivo de textos do idioma (item.<id>), lido na hora: trocar de idioma troca os nomes.
  for (const id of Object.keys(items)) {
    const copy = {};
    for (const key of Object.keys(items[id])) if (key !== 'name') copy[key] = items[id][key];
    Object.defineProperty(copy, 'name', { enumerable: true, get: () => I18n.t('item.' + id) });
    items[id] = Object.freeze(copy);
  }
  Object.freeze(items);

  function has(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(items, id);
  }
  function get(id) {
    return has(id) ? items[id] : null;
  }
  // Aceita o texto simples ("longsword") ou uma instância ({ id: 'longsword', durability: 52 }) e devolve o item do catálogo.
  function resolve(entry) {
    if (typeof entry === 'string') return get(entry);
    if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) return get(entry.id);
    return null;
  }
  // Tipo do objeto no chão do mapa (keysOnFloor: 'iron', 'gold', 'map') -> id do item do catálogo.
  function idForFloorType(type) {
    return { iron: 'key_iron', gold: 'key_gold', map: 'enchanted_map' }[type] || null;
  }
  function all() {
    return Object.values(items);
  }
  return { has, get, resolve, idForFloorType, all };
})();
