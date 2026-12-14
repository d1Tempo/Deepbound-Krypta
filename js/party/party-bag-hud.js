/**
 * js/party/party-bag-hud.js
 * Janela de inventário: mostra a BOLSA do personagem selecionado (não existe inventário geral).
 * O título indica de quem é: "Inventário | Nome". Chaves, Mapa Encantado, moedas e armas aparecem como itens da bolsa.
 *  - Clicar no Mapa Encantado abre ou fecha o mapa.
 *  - Clicar numa poção ou comida a usa no dono da bolsa (recupera Vida ou Fadiga e consome o item).
 *  - Clicar numa arma ou escudo troca o que o personagem segura; numa armadura ou peça, troca o que veste (o item antigo volta para a bolsa).
 *  - Passar um item para outro personagem (sem botão direito): botão → no slot (abre a lista dos outros personagens) ou arrastar o item até o rosto dele.
 * Todo texto é inserido com textContent (nunca innerHTML). Depende de PartyState, PartyInventory, ItemCatalog e CharacterSchema.
 */
const PartyBagHud = (function () {
  const SLOT_COUNT = CharacterSchema.INVENTORY_MAX;
  let grid = null;
  let countEl = null;
  let titleEl = null;
  let sendMenuSlot = null;      // slot da bolsa cujo menu "passar para..." está aberto
  let drag = null;              // arrasto de item em andamento: { memberIndex, bagSlot, startX, startY, active, ghost, src }
  let justDragged = false;
  const DRAG_THRESHOLD = 6;

  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  function toast(message, kind) {
    if (typeof showToast === 'function') showToast(message, kind);
  }
  function mapOpen() {
    return typeof isEnchantedMapOpen !== 'undefined' && Boolean(isEnchantedMapOpen);
  }
  function mapBurning() {
    return typeof isMapBurning !== 'undefined' && Boolean(isMapBurning);
  }

  function failureMessage(reason) {
    if (reason === 'bag_full') return 'Não há espaço na bolsa para guardar o que o personagem segura agora.';
    if (reason === 'no_member') return 'Nenhum personagem selecionado.';
    return 'Não foi possível trocar o item.';
  }

  function equipFromBag(memberIndex, bagSlot, item) {
    const member = PartyState.getMember(memberIndex);
    if (!member) return;
    const result = PartyInventory.equip(memberIndex, bagSlot);
    const verb = (item.type === 'armor' || item.type === 'piece') ? ' agora veste: ' : ' agora segura: ';
    if (result.ok) toast(member.character.identity.name + verb + item.name + '.', 'info');
    else toast(failureMessage(result.reason), 'warn');
  }

  function scrollToast(member, item, result) {
    const name = member.character.identity.name;
    const p = { name, item: item.name };
    if (result.ok) {
      if (result.kind === 'hp') {
        const t = PartyState.getMember(result.targetIndex);
        toast(I18n.t(result.amount > 0 ? 'scroll.heal' : 'scroll.heal.cure', Object.assign(p, { target: t ? t.character.identity.name : name, amount: result.amount })), 'success');
      } else if (result.kind === 'fp') toast(I18n.t('scroll.vigor', p), 'success');
      else toast(I18n.t('scroll.detect', p), 'success');
    } else if (result.reason === 'cannot_cast') toast(I18n.t('scroll.cannot', p), 'warn');
    else if (result.reason === 'already_full') toast(I18n.t(result.kind === 'hp' ? 'scroll.heal.none' : 'scroll.vigor.none', p), 'info');
    else if (result.reason === 'fizzled') toast(I18n.t(result.roll && result.roll.fumble ? 'scroll.fumbled' : 'scroll.fizzled', p), 'warn');
    else if (result.reason === 'nothing_hidden') toast(I18n.t('scroll.detect.none', p), 'info');
    else if (result.kind === 'attack') toast(I18n.t(result.reason === 'no_enemy' ? 'scroll.attack.none' : 'scroll.attack.cant', p), 'info');
    else toast(I18n.t('scroll.failed', p), 'warn');
  }

  function useFromBag(memberIndex, bagSlot, item) {
    const member = PartyState.getMember(memberIndex);
    if (!member) return;
    const name = member.character.identity.name;
    const result = PartyInventory.use(memberIndex, bagSlot);
    if (result.silent) return;                      // em combate, quem não é da vez já foi avisado
    if (item.type === 'scroll') {
      scrollToast(member, item, result);
      return;
    }
    if (result.ok && result.kind === 'poison') {
      // a mensagem do veneno cessar já foi dada por Poison.cure
    } else if (result.reason === 'not_poisoned') {
      toast(I18n.t('poison.none', { name, item: item.name }), 'info');
    } else if (result.ok) {
      const verb = item.type === 'food' ? ' comeu ' : ' bebeu ';
      toast(name + verb + item.name + ' e recuperou ' + result.amount + (result.kind === 'hp' ? ' de Vida.' : ' de Fadiga.'), 'success');
    } else if (result.reason === 'already_full') {
      toast(result.kind === 'hp' ? name + ' está com a Vida cheia: guarde ' + item.name + ' para depois.' : name + ' está com a Fadiga cheia: guarde ' + item.name + ' para depois.', 'info');
    } else {
      toast('Não foi possível usar ' + item.name + '.', 'warn');
    }
  }

  // --- Passar o item para outro personagem
  function firstName(member) {
    return member.character.identity.name.split(' ')[0];
  }
  function transferTo(memberIndex, bagSlot, targetIndex) {
    const from = PartyState.getMember(memberIndex);
    const to = PartyState.getMember(targetIndex);
    sendMenuSlot = null;
    if (!from || !to) { render(); return; }
    const ref = from.character.progress.inventory[bagSlot];
    const item = ItemCatalog.resolve(ref);
    const result = PartyInventory.transfer(memberIndex, bagSlot, targetIndex);
    const p = { from: from.character.identity.name, to: to.character.identity.name, item: item ? item.name : '' };
    if (result.ok && !result.partial) toast(I18n.t(result.moved > 1 ? 'transfer.ok.many' : 'transfer.ok', Object.assign(p, { count: result.moved })), 'success');
    else if (result.ok) toast(I18n.t('transfer.partial', Object.assign(p, { count: result.moved })), 'info');
    else if (result.reason === 'bag_full') toast(I18n.t('transfer.full', p), 'warn');
    else toast(I18n.t('transfer.failed', p), 'warn');
    render();
  }
  function toggleSendMenu(bagSlot) {
    sendMenuSlot = sendMenuSlot === bagSlot ? null : bagSlot;
    render();
  }
  function buildSendMenu(memberIndex, bagSlot) {
    const menu = el('div', 'inv-send-menu');
    menu.setAttribute('role', 'menu');
    menu.appendChild(el('div', 'inv-send-title', I18n.t('transfer.menu.title')));
    PartyState.getMembers().forEach((m, i) => {
      if (!m || i === memberIndex) return;
      const b = el('button', 'inv-send-option', firstName(m));
      b.setAttribute('type', 'button');
      b.setAttribute('title', I18n.t('transfer.menu.option', { to: m.character.identity.name }));
      b.addEventListener('click', ev => { if (ev && ev.stopPropagation) ev.stopPropagation(); transferTo(memberIndex, bagSlot, i); });
      menu.appendChild(b);
    });
    return menu;
  }

  // Arrastar o item até o rosto de outro personagem (retângulos dos cartões da equipe).
  function partyIndexAt(x, y) {
    if (typeof document.querySelectorAll !== 'function') return null;
    for (const node of Array.from(document.querySelectorAll('.party-slot'))) {
      const r = node.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        const i = Number(node.getAttribute('data-index'));
        return Number.isInteger(i) ? i : null;
      }
    }
    return null;
  }
  function markDropTarget(index) {
    if (typeof document.querySelectorAll !== 'function') return;
    for (const node of Array.from(document.querySelectorAll('.party-slot'))) {
      const on = index !== null && Number(node.getAttribute('data-index')) === index && index !== drag.memberIndex;
      if (node.classList) node.classList.toggle('drop-target', on);
    }
  }
  function endDrag() {
    if (!drag) return;
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', endDrag);
    if (drag.ghost && drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
    if (drag.active) markDropTarget(null);
    drag = null;
  }
  function onPointerDown(ev, memberIndex, bagSlot, src) {
    if (drag || typeof document.addEventListener !== 'function' || (ev.button !== undefined && ev.button !== 0)) return;
    if (ev.target && typeof ev.target.className === 'string' && ev.target.className.indexOf('inv-send') !== -1) return;
    drag = { memberIndex, bagSlot, startX: ev.clientX, startY: ev.clientY, active: false, ghost: null, src };
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', endDrag);
  }
  function onPointerMove(ev) {
    if (!drag) return;
    if (!drag.active) {
      if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < DRAG_THRESHOLD) return;
      drag.active = true;
      const ghost = el('img', 'party-drag-ghost');
      ghost.alt = '';
      ghost.src = drag.src;
      document.body.appendChild(ghost);
      drag.ghost = ghost;
    }
    drag.ghost.style.left = (ev.clientX - 28) + 'px';
    drag.ghost.style.top = (ev.clientY - 28) + 'px';
    markDropTarget(partyIndexAt(ev.clientX, ev.clientY));
  }
  function onPointerUp(ev) {
    if (!drag) return;
    const d = drag;
    const target = d.active ? partyIndexAt(ev.clientX, ev.clientY) : null;
    endDrag();
    if (!d.active) return;
    justDragged = true;                       // o clique que o navegador dispara ao soltar não deve usar o item
    setTimeout(() => { justDragged = false; }, 0);
    if (target === null || target === d.memberIndex) return;
    transferTo(d.memberIndex, d.bagSlot, target);
  }

  function hasOtherMembers(memberIndex) {
    return PartyState.getMembers().some((m, i) => m && i !== memberIndex);
  }

  function buildItemSlot(index, ref, memberIndex) {
    const item = ItemCatalog.resolve(ref);
    const isCoin = item.type === 'coin';
    const isMap = item.type === 'map';
    const wearable = item.type === 'armor' || item.type === 'piece';
    const equippable = item.type === 'weapon' || item.type === 'shield' || wearable;
    const count = (ref && typeof ref === 'object' && Number.isInteger(ref.count)) ? ref.count : 1;

    let cls = 'inv-slot filled filled-' + item.type;
    if (isMap && mapOpen()) cls += ' active-map-slot';
    if (isMap && mapBurning()) cls += ' burning-map-slot';
    if (isCoin && count >= item.maxStack) cls += ' at-max';
    const usable = Boolean(item.effect);
    if (equippable) cls += ' equippable';
    if (usable) cls += ' usable';
    const slot = el('div', cls);

    let title = item.name;
    if (isMap) title += ' — clique para ' + (mapOpen() ? 'fechar o mapa' : 'abrir o mapa da masmorra');
    else if (isCoin) title += ': ' + count + ' (máximo ' + item.maxStack + ')';
    else if (equippable) title += wearable ? ' — clique para vestir' : ' — clique para segurar';
    else if (usable) title += (count > 1 ? ' ×' + count : '') + (item.type === 'food' ? ' — clique para comer' : (item.type === 'scroll' ? I18n.t('scroll.read.title') : ' — clique para beber'));
    slot.setAttribute('title', title);

    if (item.icon) {
      const pixel = item.icon.indexOf('/items/') !== -1 || item.icon.indexOf('/objects/') !== -1;
      const img = el('img', pixel ? 'pixel-icon' : '');
      img.alt = item.name;
      img.setAttribute('draggable', 'false');   // o arrasto é nosso (para passar o item), não o nativo do navegador
      img.addEventListener('dragstart', ev => { if (ev && ev.preventDefault) ev.preventDefault(); });
      img.addEventListener('error', () => {
        if (!img.parent) return;
        const fallback = el('span', 'inv-slot-fallback', item.name.slice(0, 3).toUpperCase());
        img.parent.appendChild(fallback);
        img.parent.removeChild(img);
      });
      img.src = item.icon;
      slot.appendChild(img);
    }
    if (isMap && mapBurning()) slot.appendChild(el('div', 'map-fire-fx', '🔥'));
    if (isCoin || count > 1) slot.appendChild(el('span', 'inv-slot-count', String(count)));
    slot.appendChild(el('span', 'inv-slot-index', String(index + 1)));

    if (isMap) slot.addEventListener('click', () => { if (!justDragged && typeof toggleEnchantedMapView === 'function') toggleEnchantedMapView(); });
    else if (equippable) slot.addEventListener('click', () => { if (!justDragged) equipFromBag(memberIndex, index, item); });
    else if (usable) slot.addEventListener('click', () => { if (!justDragged) useFromBag(memberIndex, index, item); });

    // Passar para outro personagem (a pilha de moedas também passa inteira, e o destino vira o portador).
    if (hasOtherMembers(memberIndex)) {
      const send = el('button', 'inv-slot-send', '→');
      send.setAttribute('type', 'button');
      send.setAttribute('title', I18n.t('transfer.button.title'));
      send.setAttribute('aria-label', I18n.t('transfer.button.title'));
      send.addEventListener('click', ev => { if (ev && ev.stopPropagation) ev.stopPropagation(); toggleSendMenu(index); });
      slot.appendChild(send);
      if (sendMenuSlot === index) slot.appendChild(buildSendMenu(memberIndex, index));
      if (item.icon) slot.addEventListener('pointerdown', ev => onPointerDown(ev, memberIndex, index, item.icon));
    }
    return slot;
  }

  function buildEmptySlot(index) {
    const slot = el('div', 'inv-slot');
    slot.setAttribute('title', 'Slot vazio ' + (index + 1));
    slot.appendChild(el('span', 'inv-slot-index', String(index + 1)));
    return slot;
  }

  function render() {
    if (!grid) return;
    clear(grid);
    const memberIndex = PartyState.getSelectedIndex();
    const member = memberIndex === null ? null : PartyState.getMember(memberIndex);
    const bag = member ? member.character.progress.inventory : [];
    if (titleEl) titleEl.textContent = member ? 'Inventário | ' + member.character.identity.name : 'Inventário';
    if (countEl) countEl.textContent = bag.length + ' / ' + SLOT_COUNT;
    for (let i = 0; i < SLOT_COUNT; i++) {
      grid.appendChild(i < bag.length ? buildItemSlot(i, bag[i], memberIndex) : buildEmptySlot(i));
    }
  }

  function init(elements) {
    const e = elements || {};
    grid = e.grid || document.getElementById('playerInventoryGrid');
    countEl = e.count || document.getElementById('playerInvCount');
    titleEl = e.title || document.getElementById('playerInvTitle');
    if (!grid) return false;
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', ev => { if (ev && ev.key === 'Escape' && sendMenuSlot !== null) { sendMenuSlot = null; render(); } });
      document.addEventListener('click', ev => { if (sendMenuSlot !== null && !(ev.target && typeof ev.target.className === 'string' && ev.target.className.indexOf('inv-') !== -1)) { sendMenuSlot = null; render(); } });
    }
    PartyState.onChange(render);
    PartyState.onSelect(() => { sendMenuSlot = null; render(); });
    render();
    return true;
  }

  return { init, render };
})();

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('playerInventoryGrid')) {
  PartyBagHud.init();
}
