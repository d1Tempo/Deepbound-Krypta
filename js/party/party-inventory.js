/**
 * js/party/party-inventory.js
 * Bolsas dos personagens (não existe inventário geral): cada personagem tem a sua bolsa de 20 slots
 * (progress.inventory), e a janela de inventário mostra a do personagem selecionado.
 * Regras de destino:
 *  - Mapa e chaves vão para a bolsa do personagem SELECIONADO (se estiver cheia, para o próximo da formação com espaço).
 *  - Rações e poções empilham (até 5 por slot); o resto ocupa um slot cada.
 *  - A primeira moeda segue a mesma regra; as moedas seguintes vão SEMPRE para quem já tem uma pilha de moedas.
 *  - Chaves e Mapa valem para a equipe inteira enquanto qualquer personagem os carregar; somem ao trocar de mapa.
 * Também troca o que o personagem segura e veste: arma ou escudo da bolsa para a mão; armadura e peças para os slots do corpo
 * (o item antigo volta para a bolsa).
 * Mantém atualizados os campos antigos do jogo (player.keys, player.hasEnchantedMap, player.coins) em syncLegacy().
 * Depende de PartyState, ItemCatalog, EquipmentRules e CharacterSchema.
 */
const PartyInventory = (function () {
  const COIN_ID = 'gold_coin';
  const BAG_SIZE = CharacterSchema.INVENTORY_MAX;

  function refId(ref) {
    return typeof ref === 'string' ? ref : (ref && typeof ref === 'object' ? ref.id : null);
  }
  function stackCount(ref) {
    return (ref && typeof ref === 'object' && Number.isInteger(ref.count)) ? ref.count : 1;
  }
  function bag(index) {
    const m = PartyState.getMember(index);
    return m ? m.character.progress.inventory : null;
  }
  function hasSpace(index, extra) {
    const b = bag(index);
    return b !== null && b.length + (extra === undefined ? 1 : extra) <= BAG_SIZE;
  }

  // Ordem de entrega: o selecionado primeiro; depois os outros, na ordem da formação, a partir do seguinte.
  function deliveryOrder() {
    const sel = PartyState.getSelectedIndex();
    if (sel === null) return [];
    const order = [];
    for (let i = 0; i < PartyState.SLOT_COUNT; i++) {
      const idx = (sel + i) % PartyState.SLOT_COUNT;
      if (PartyState.getMember(idx)) order.push(idx);
    }
    return order;
  }

  function syncLegacy() {
    if (typeof player === 'undefined' || !player) return;
    if (player.keys) {
      player.keys.iron = has('key_iron');
      player.keys.gold = has('key_gold');
    }
    player.hasEnchantedMap = has('enchanted_map');
    player.coins = totalCoins();
  }
  function finish() {
    syncLegacy();
    PartyState.touch();
  }

  function count(itemId) {
    let n = 0;
    for (let i = 0; i < PartyState.SLOT_COUNT; i++) {
      const b = bag(i);
      if (!b) continue;
      for (const ref of b) {
        if (refId(ref) !== itemId) continue;
        n += (ref && typeof ref === 'object' && Number.isInteger(ref.count)) ? ref.count : 1;
      }
    }
    return n;
  }
  function has(itemId) {
    return count(itemId) > 0;
  }
  function totalCoins() {
    return count(COIN_ID);
  }

  // Quem carrega a pilha de moedas (o "portador"), ou null se ninguém tem moedas.
  function coinHolder() {
    for (let i = 0; i < PartyState.SLOT_COUNT; i++) {
      const b = bag(i);
      if (b && b.some(ref => refId(ref) === COIN_ID)) return i;
    }
    return null;
  }

  // Entrega um item comum (chave, Mapa, arma...) seguindo a ordem de entrega.
  function receive(ref) {
    const id = refId(ref);
    if (!ItemCatalog.has(id)) return { ok: false, reason: 'unknown_item' };
    const item = ItemCatalog.get(id);
    if (id === COIN_ID) return { ok: false, reason: 'use_receiveCoin' };
    if (deliveryOrder().length === 0) return { ok: false, reason: 'no_party' };
    const amount = (ref && typeof ref === 'object' && Number.isInteger(ref.count)) ? ref.count : 1;
    for (const i of deliveryOrder()) {
      // Itens empilháveis (rações, poções) entram numa pilha que ainda tenha espaço, antes de ocupar um slot novo.
      if (item.stackable) {
        const b = bag(i);
        const at = b.findIndex(x => refId(x) === id && stackCount(x) + amount <= item.maxStack);
        if (at !== -1) {
          b[at] = { id, count: stackCount(b[at]) + amount };
          finish();
          return { ok: true, memberIndex: i };
        }
      }
      if (hasSpace(i)) {
        bag(i).push(ref);
        finish();
        if (typeof Sfx !== 'undefined') Sfx.play('coin');
        return { ok: true, memberIndex: i };
      }
    }
    return { ok: false, reason: 'bags_full' };
  }

  // Entrega moedas: a pilha existente recebe todas; a primeira vai para o selecionado (ou o próximo com espaço).
  function receiveCoin(amount) {
    const n = amount === undefined ? 1 : amount;
    const coin = ItemCatalog.get(COIN_ID);
    if (!Number.isInteger(n) || n < 1) return { ok: false, reason: 'bad_amount' };
    const holder = coinHolder();
    if (holder !== null) {
      const b = bag(holder);
      const at = b.findIndex(ref => refId(ref) === COIN_ID);
      const current = (b[at] && typeof b[at] === 'object' && Number.isInteger(b[at].count)) ? b[at].count : 1;
      if (current + n > coin.maxStack) return { ok: false, reason: 'coin_limit' };
      b[at] = { id: COIN_ID, count: current + n };
      finish();
      if (typeof Sfx !== 'undefined') Sfx.play('coin');
      return { ok: true, memberIndex: holder };
    }
    if (n > coin.maxStack) return { ok: false, reason: 'coin_limit' };
    if (deliveryOrder().length === 0) return { ok: false, reason: 'no_party' };
    for (const i of deliveryOrder()) {
      if (hasSpace(i)) {
        bag(i).push({ id: COIN_ID, count: n });
        finish();
        return { ok: true, memberIndex: i };
      }
    }
    return { ok: false, reason: 'bags_full' };
  }

  // Remove uma unidade de um item (por exemplo, a chave usada numa fechadura), de qualquer bolsa.
  function consume(itemId) {
    for (let i = 0; i < PartyState.SLOT_COUNT; i++) {
      const b = bag(i);
      if (!b) continue;
      const at = b.findIndex(ref => refId(ref) === itemId);
      if (at === -1) continue;
      const ref = b[at];
      if (ref && typeof ref === 'object' && Number.isInteger(ref.count) && ref.count > 1) b[at] = { id: itemId, count: ref.count - 1 };
      else b.splice(at, 1);
      finish();
      return true;
    }
    return false;
  }

  // Munição do personagem: quantas unidades de ammoId ele leva na própria bolsa (a aljava é pessoal; passe para outro pela troca de itens).
  function ammoCount(memberIndex, ammoId) {
    const b = bag(memberIndex);
    if (!b) return 0;
    let n = 0;
    for (const ref of b) if (refId(ref) === ammoId) n += stackCount(ref);
    return n;
  }
  // Gasta 1 unidade de munição da bolsa do personagem (a pilha menor primeiro). Devolve { ok, left } (left: quantas sobraram).
  function spendAmmo(memberIndex, ammoId) {
    const b = bag(memberIndex);
    if (!b) return { ok: false, reason: 'no_member' };
    let at = -1;
    for (let i = 0; i < b.length; i++) if (refId(b[i]) === ammoId && (at === -1 || stackCount(b[i]) < stackCount(b[at]))) at = i;
    if (at === -1) return { ok: false, reason: 'no_ammo' };
    if (stackCount(b[at]) > 1) b[at] = { id: ammoId, count: stackCount(b[at]) - 1 };
    else b.splice(at, 1);
    finish();
    return { ok: true, left: ammoCount(memberIndex, ammoId) };
  }

  // Ao trocar de mapa: chaves e Mapa Encantado somem de todas as bolsas; o resto fica.
  function clearMapBound() {
    for (let i = 0; i < PartyState.SLOT_COUNT; i++) {
      const m = PartyState.getMember(i);
      if (!m) continue;
      m.character.progress.inventory = m.character.progress.inventory.filter(ref => {
        const item = ItemCatalog.resolve(ref);
        return !(item && item.mapBound);
      });
    }
    finish();
  }

  // Zera as moedas de todas as bolsas (ao gerar uma nova masmorra).
  function clearCoins() {
    for (let i = 0; i < PartyState.SLOT_COUNT; i++) {
      const m = PartyState.getMember(i);
      if (!m) continue;
      m.character.progress.inventory = m.character.progress.inventory.filter(ref => refId(ref) !== COIN_ID);
    }
    finish();
  }

  // Vestir uma armadura ou peça da bolsa no slot do corpo dela. O que estava no slot ocupa o lugar do item na bolsa.
  // Anéis: vai para o slot informado, ou para o primeiro anel livre (senão, troca o da esquerda).
  function equipBody(memberIndex, bagSlot, slotId) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    const inv = m.character.progress.inventory;
    if (!Number.isInteger(bagSlot) || bagSlot < 0 || bagSlot >= inv.length) return { ok: false, reason: 'bad_slot' };
    const ref = inv[bagSlot];
    const item = ItemCatalog.resolve(ref);
    if (!item || (item.type !== 'armor' && item.type !== 'piece')) return { ok: false, reason: 'not_equippable' };
    const eq = m.character.progress.equipment;
    let target = item.type === 'armor' ? 'torso' : item.slot;
    if (target === 'ring') {
      if (slotId === 'ringLeft' || slotId === 'ringRight') target = slotId;
      else target = eq.ringRight === null ? 'ringRight' : (eq.ringLeft === null ? 'ringLeft' : 'ringLeft');
    }
    if (!EquipmentRules.slotAccepts(item, target)) return { ok: false, reason: 'bad_slot_for_item' };
    const previous = eq[target];
    if (previous === null) inv.splice(bagSlot, 1);
    else inv[bagSlot] = previous;
    eq[target] = ref;
    finish();
    return { ok: true, slot: target, replaced: previous === null ? null : refId(previous) };
  }

  // Tira o que está num slot do corpo e guarda na bolsa.
  function unequipBody(memberIndex, slotId) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    if (!EquipmentRules.BODY_SLOTS.includes(slotId)) return { ok: false, reason: 'bad_slot' };
    const eq = m.character.progress.equipment;
    if (eq[slotId] === null) return { ok: false, reason: 'empty_slot' };
    if (!hasSpace(memberIndex)) return { ok: false, reason: 'bag_full' };
    m.character.progress.inventory.push(eq[slotId]);
    eq[slotId] = null;
    finish();
    return { ok: true };
  }

  // Rola dados do tipo "2d4". rng devolve um número de 0 (inclusive) a 1 (exclusive); o padrão é Rng.random (js/core/rng.js).
  function rollDice(spec, rng) {
    const m = /^(\d+)d(\d+)$/.exec(spec);
    if (!m) return 0;
    const random = rng || Rng.random;
    let total = 0;
    for (let i = 0; i < Number(m[1]); i++) total += 1 + Math.floor(random() * Number(m[2]));
    return total;
  }

  // Efeitos dos pergaminhos. Devolve { ok:false, reason, kind } se não há o que fazer (o pergaminho não se gasta)
  // ou { ok:true, result } com o efeito já aplicado. O leitor é o dono da bolsa.
  // TESTE DE CONJURAÇÃO das magias fora de combate (Curar Ferimentos, Pergaminhos de Cura, Vigor e Detectar o Oculto): d20 + bônus de ataque de
  // magia do conjurador (proficiência + atributo de conjuração) contra a CD da magia. Valores em proposta. Falhar com pergaminho gasta o pergaminho.
  const CAST_DC = { lay_on_hands: 2, cure_wounds: 8, restore_vigor: 9, detect_hidden: 12 };
  const FUMBLE_FP = 3;            // 1 natural no teste de conjuração: a magia sai pela culatra e drena a Fadiga do conjurador
  let forcedCastD20 = null;       // só para testes: fixa o d20 do teste
  function castCheck(member, spellId, rng) {
    const caster = member.derived && member.derived.spellcasting;
    const d20 = forcedCastD20 !== null ? forcedCastD20 : Math.floor((rng || (typeof Rng !== 'undefined' ? Rng.random : () => 0.99))() * 20) + 1;
    const bonus = caster ? caster.attackBonus : 0;
    const dc = CAST_DC[spellId] || 10;
    return { d20, bonus, total: d20 + bonus, dc, success: d20 + bonus >= dc, fumble: d20 === 1 };
  }

  function castScroll(readerIndex, e, rng) {
    const reader = PartyState.getMember(readerIndex);
    const members = PartyState.getMembers();
    // Pergaminhos de ataque (Dardo Mágico, Bola de Fogo, Bola de Gelo, Relâmpago): só com inimigo à frente e ao alcance; senão não se gasta.
    if (typeof SpellCatalog !== 'undefined' && SpellCatalog.isAttack(e.spell)) {
      if (typeof Combat === 'undefined') return { ok: false, reason: 'unknown_effect', kind: 'attack' };
      const r = Combat.cast(readerIndex, e.spell, null, { scroll: true, rng });
      if (!r.ok) return { ok: false, reason: r.reason, kind: 'attack' };
      return { ok: true, result: { kind: 'attack_spell', spell: e.spell, silent: true } };
    }
    if (e.spell === 'cure_wounds') {
      // Cura quem está mais ferido (menor fração de Vida); empate: o de menor posição. Lido por um CLÉRIGO, o pergaminho também cura
      // o veneno, e então quem está envenenado vem primeiro (mesmo com a Vida cheia).
      const cleric = reader.character.identity.class === 'cleric';
      let target = -1, worst = Infinity;
      members.forEach((mem, i) => {
        if (!mem) return;
        const frac = mem.character.progress.hp / mem.derived.maxHp;
        const venom = cleric && mem.character.progress.poison;
        if (frac >= 1 && !venom) return;
        const score = venom ? frac - 1 : frac;
        if (score < worst) { worst = score; target = i; }
      });
      if (target < 0) return { ok: false, reason: 'already_full', kind: 'hp' };
      const roll = castCheck(reader, e.spell);
      if (!roll.success) return { ok: false, reason: 'fizzled', kind: 'hp', consume: true, roll };
      const t = members[target];
      const mod = reader.derived.abilities[reader.derived.spellcasting.ability].mod;
      const amount = Math.min(Math.max(1, rollDice(e.dice, rng) + mod), t.derived.maxHp - t.character.progress.hp);
      t.character.progress.hp += amount;
      let cured = false;
      if (cleric && t.character.progress.poison) cured = typeof Poison !== 'undefined' ? Poison.cure(target, 'cleric') : (t.character.progress.poison = false, true);
      if (typeof PartyHud !== 'undefined' && PartyHud.sparkle) PartyHud.sparkle(target);          // estrelinhas no cartão de quem foi curado
      return { ok: true, result: { kind: 'hp', spell: e.spell, amount, targetIndex: target, curedPoison: cured } };
    }
    if (e.spell === 'restore_vigor') {
      let healed = 0, total = 0;
      const needs = members.some(mem => mem && mem.derived.maxFp - mem.character.progress.fp > 0);
      if (needs) { const roll = castCheck(reader, e.spell); if (!roll.success) return { ok: false, reason: 'fizzled', kind: 'fp', consume: true, roll }; }
      for (const mem of members) {
        if (!mem) continue;
        const room = mem.derived.maxFp - mem.character.progress.fp;
        if (room <= 0) continue;
        const gain = Math.min(e.amount, room);
        mem.character.progress.fp += gain;
        healed++; total += gain;
      }
      if (healed === 0) return { ok: false, reason: 'already_full', kind: 'fp' };
      return { ok: true, result: { kind: 'fp', spell: e.spell, amount: total, members: healed } };
    }
    if (e.spell === 'detect_hidden') {
      // Visão mágica sobre a masmorra (MagicSight). Não marca nada no minimapa. Sem nada oculto no mapa, o pergaminho não se gasta.
      if (typeof MagicSight !== 'undefined' && MagicSight.hasHidden && MagicSight.hasHidden()) {
        const roll = castCheck(reader, e.spell);
        if (!roll.success) return { ok: false, reason: 'fizzled', kind: 'detect', consume: true, roll };
      }
      const found = typeof MagicSight !== 'undefined' ? MagicSight.cast() : { passages: 0 };
      if (found.passages === 0) return { ok: false, reason: 'nothing_hidden', kind: 'detect' };
      return { ok: true, result: { kind: 'detect', spell: e.spell, passages: found.passages } };
    }
    return { ok: false, reason: 'unknown_effect' };
  }

  // Desgaste da arma de uma mão: cada golpe que acerta gasta 1 de durabilidade (regra própria do jogo). Uma arma ainda "nova" (só o id)
  // vira instância { id, durability }. Ao chegar a 0, a arma QUEBRA e some da mão. Escudos, peças etc. não têm durabilidade.
  // Devolve { ok, broken, durability, max, low } (low: acabou de cruzar 20% do máximo).
  function wearWeapon(memberIndex, handId, amount) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    const hands = m.character.progress.hands;
    const ref = hands[handId];
    const item = ItemCatalog.resolve(ref);
    if (!item || !item.maxDurability) return { ok: false, reason: 'no_durability' };
    const max = item.maxDurability;
    const wear = amount === undefined ? 1 : amount;
    const before = (ref && typeof ref === 'object' && Number.isInteger(ref.durability)) ? ref.durability : max;
    const after = Math.max(0, before - wear);
    const low = after > 0 && before > max * 0.2 && after <= max * 0.2;
    if (after === 0) hands[handId] = null;
    else hands[handId] = { id: item.id, durability: after };
    finish();
    return { ok: true, broken: after === 0, durability: after, max, low, itemId: item.id };
  }

  // Desgaste de uma ferramenta na bolsa de um personagem (o Saco de Gazuas): gasta "amount" usos (padrão 1). Um item "novo" (só o id) vira
  // instância { id, durability }. Ao chegar a 0, o item some da bolsa. Devolve { ok, broken, durability, max, low } (low: cruzou 20% do máximo).
  function wearTool(memberIndex, itemId, amount) {
    const b = bag(memberIndex);
    if (!b) return { ok: false, reason: 'no_member' };
    const at = b.findIndex(ref => refId(ref) === itemId);
    if (at === -1) return { ok: false, reason: 'no_item' };
    const item = ItemCatalog.resolve(b[at]);
    if (!item || !item.maxDurability) return { ok: false, reason: 'no_durability' };
    const max = item.maxDurability, ref = b[at];
    const before = (ref && typeof ref === 'object' && Number.isInteger(ref.durability)) ? ref.durability : max;
    const after = Math.max(0, before - (amount === undefined ? 1 : amount));
    const low = after > 0 && before > max * 0.2 && after <= max * 0.2;
    if (after === 0) b.splice(at, 1); else b[at] = { id: itemId, durability: after };
    finish();
    return { ok: true, broken: after === 0, durability: after, max, low };
  }
  function hasTool(memberIndex, itemId) {
    const b = bag(memberIndex);
    return Boolean(b && b.some(ref => refId(ref) === itemId));
  }

  // Passa um item (ou a pilha inteira) da bolsa de um personagem para a de outro, por exemplo quando o personagem errado pegou
  // um pergaminho. Pilhas se juntam às do destino (até o máximo); o que não couber fica com quem passou (transferência parcial).
  // A pilha de moedas passa inteira (nunca se divide: as moedas ficam sempre juntas, e quem recebe passa a ser o portador; as próximas moedas vão para ele). Armas mantêm a durabilidade.
  function transfer(fromIndex, bagSlot, toIndex) {
    const from = PartyState.getMember(fromIndex);
    const to = PartyState.getMember(toIndex);
    if (!from || !to) return { ok: false, reason: 'no_member' };
    if (fromIndex === toIndex) return { ok: false, reason: 'same_member' };
    const src = from.character.progress.inventory;
    const dst = to.character.progress.inventory;
    if (!Number.isInteger(bagSlot) || bagSlot < 0 || bagSlot >= src.length) return { ok: false, reason: 'bad_slot' };
    const ref = src[bagSlot];
    const item = ItemCatalog.resolve(ref);
    if (!item) return { ok: false, reason: 'unknown_item' };
    const count = stackCount(ref);
    let moved = 0;
    if (item.stackable) {
      const at = dst.findIndex(x => refId(x) === item.id && stackCount(x) < item.maxStack);
      if (at !== -1) {
        moved = Math.min(item.maxStack - stackCount(dst[at]), count);
        dst[at] = { id: item.id, count: stackCount(dst[at]) + moved };
      }
    }
    let left = count - moved;
    if (left > 0 && hasSpace(toIndex)) {
      dst.push(left === count ? ref : { id: item.id, count: left });
      moved += left;
      left = 0;
    }
    if (moved === 0) return { ok: false, reason: 'bag_full' };
    if (left === 0) src.splice(bagSlot, 1);
    else src[bagSlot] = { id: item.id, count: left };
    finish();
    return { ok: true, itemId: item.id, moved, left, partial: left > 0, fromIndex, toIndex };
  }

  // Beber ou comer um item da bolsa: o efeito vale para o dono da bolsa e o item é consumido.
  // Não gasta o item se não houver nada a recuperar (Vida ou Fadiga já cheias).
  function useNow(memberIndex, bagSlot, rng) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    const inv = m.character.progress.inventory;
    if (!Number.isInteger(bagSlot) || bagSlot < 0 || bagSlot >= inv.length) return { ok: false, reason: 'bad_slot' };
    const ref = inv[bagSlot];
    const item = ItemCatalog.resolve(ref);
    if (!item || !item.effect) return { ok: false, reason: 'not_usable' };
    const prog = m.character.progress;
    const e = item.effect;
    let amount;
    let cast = null;
    if (e.kind === 'cast') {
      // Pergaminho: só quem conjura (classe com magia e nível suficiente) consegue ler. Sem efeito possível, não se gasta.
      if (!m.derived || !m.derived.spellcasting) return { ok: false, reason: 'cannot_cast', itemId: item.id };
      cast = castScroll(memberIndex, e, rng);
      if (!cast.ok && cast.consume) {         // o teste falhou: o pergaminho se desfaz, mas a tentativa conta como ação
        if (ref && typeof ref === 'object' && Number.isInteger(ref.count) && ref.count > 1) inv[bagSlot] = { id: item.id, count: ref.count - 1 };
        else inv.splice(bagSlot, 1);
        if (cast.roll && cast.roll.fumble && typeof PartyFatigue !== 'undefined') PartyFatigue.spendForAction(memberIndex, FUMBLE_FP);
        finish();
        if (typeof Sfx !== 'undefined') Sfx.play('scroll_read');
        return Object.assign({ itemId: item.id, spent: true }, cast);
      }
      if (!cast.ok) return Object.assign({ itemId: item.id }, cast);
    } else if (e.kind === 'heal') {
      const room = m.derived.maxHp - prog.hp;
      if (room <= 0) return { ok: false, reason: 'already_full', kind: 'hp' };
      amount = Math.min(rollDice(e.dice, rng) + (e.bonus || 0), room);
      prog.hp += amount;
    } else if (e.kind === 'cure_poison') {
      if (!prog.poison) return { ok: false, reason: 'not_poisoned', kind: 'poison', itemId: item.id };
      if (typeof Poison !== 'undefined') Poison.cure(memberIndex, 'antidote'); else prog.poison = false;
    } else if (e.kind === 'restore_fp') {
      const room = m.derived.maxFp - prog.fp;
      if (room <= 0) return { ok: false, reason: 'already_full', kind: 'fp' };
      amount = Math.min(e.amount, room);
      prog.fp += amount;
    } else {
      return { ok: false, reason: 'unknown_effect' };
    }
    if (ref && typeof ref === 'object' && Number.isInteger(ref.count) && ref.count > 1) inv[bagSlot] = { id: item.id, count: ref.count - 1 };
    else inv.splice(bagSlot, 1);
    finish();
    if (typeof Sfx !== 'undefined') {                 // som de beber, comer ou ler (a magia de ataque do pergaminho já tem o dela)
      if (item.type === 'potion') Sfx.play('drink_potion');
      else if (item.type === 'food') Sfx.play('eat');
      else if (cast && !cast.result.silent) Sfx.play('scroll_read');
    }
    if (cast) return Object.assign({ ok: true, itemId: item.id }, cast.result);
    return { ok: true, kind: e.kind === 'heal' ? 'hp' : (e.kind === 'cure_poison' ? 'poison' : 'fp'), amount, itemId: item.id };
  }

  // Usar um item é a AÇÃO do turno: em combate só o personagem da vez usa, e usar com sucesso gasta o turno.
  function use(memberIndex, bagSlot, rng) {
    const turns = typeof Turns !== 'undefined' && Turns.isActive();
    if (turns) { const g = Turns.canAct(memberIndex); if (!g.ok) return { ok: false, reason: g.reason, silent: true }; }
    const res = useNow(memberIndex, bagSlot, rng);
    if (turns && (res.ok || res.spent)) Turns.actionDone(memberIndex);
    return res;
  }

  // Troca de equipamento: arma ou escudo da bolsa para a mão. O item que estava na mão volta para a bolsa.
  // Arma de duas mãos ocupa as duas mãos (proposta). Falta de espaço cancela tudo, sem alterar nada.
  function equip(memberIndex, bagSlot, handId) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    const inv = m.character.progress.inventory;
    if (!Number.isInteger(bagSlot) || bagSlot < 0 || bagSlot >= inv.length) return { ok: false, reason: 'bad_slot' };
    const ref = inv[bagSlot];
    const item = ItemCatalog.resolve(ref);
    if (item && (item.type === 'armor' || item.type === 'piece')) return equipBody(memberIndex, bagSlot, handId);
    if (!item || (item.type !== 'weapon' && item.type !== 'shield')) return { ok: false, reason: 'not_equippable' };
    const target = handId || (item.type === 'shield' ? 'left' : 'right');
    if (!EquipmentRules.HAND_SLOTS.includes(target)) return { ok: false, reason: 'bad_hand' };

    const hands = m.character.progress.hands;
    const next = { right: hands.right, left: hands.left };
    const returned = [];
    const rightItem = ItemCatalog.resolve(hands.right);
    if (item.twoHanded) {
      for (const h of EquipmentRules.HAND_SLOTS) if (next[h] !== null) returned.push(next[h]);
      next.right = ref;
      next.left = null;
    } else {
      if (rightItem && rightItem.twoHanded) {
        returned.push(next.right);
        next.right = null;
        next.left = null;
      }
      if (next[target] !== null) returned.push(next[target]);
      next[target] = ref;
    }
    if (inv.length - 1 + returned.length > BAG_SIZE) return { ok: false, reason: 'bag_full' };

    if (returned.length > 0) {
      inv[bagSlot] = returned[0];
      for (let i = 1; i < returned.length; i++) inv.push(returned[i]);
    } else {
      inv.splice(bagSlot, 1);
    }
    hands.right = next.right;
    hands.left = next.left;
    finish();
    return { ok: true, replaced: returned.map(refId) };
  }

  // Guarda na bolsa o que está numa mão.
  function unequip(memberIndex, handId) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    if (!EquipmentRules.HAND_SLOTS.includes(handId)) return { ok: false, reason: 'bad_hand' };
    const hands = m.character.progress.hands;
    if (hands[handId] === null) return { ok: false, reason: 'empty_hand' };
    if (!hasSpace(memberIndex)) return { ok: false, reason: 'bag_full' };
    m.character.progress.inventory.push(hands[handId]);
    hands[handId] = null;
    finish();
    return { ok: true };
  }

  return { BAG_SIZE, COIN_ID, receive, receiveCoin, consume, clearMapBound, clearCoins, equip, unequip, equipBody, unequipBody, use, rollDice, transfer, wearWeapon, wearTool, hasTool, castCheck, CAST_DC, FUMBLE_FP, forceCastD20: n => { forcedCastD20 = n; }, ammoCount, spendAmmo,
    has, count, totalCoins, coinHolder, syncLegacy };
})();
