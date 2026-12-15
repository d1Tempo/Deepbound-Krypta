/**
 * js/party/party-hud.js
 * HUD da equipe: 4 slots em 2 × 2 (linha de cima = frente, linha de baixo = trás).
 * Cada slot mostra rosto, nome, barras de Vida e Fadiga (atual / máximo) e as duas mãos.
 * Todo texto é inserido com textContent (nunca innerHTML), pois nomes poderão vir de fontes externas (NFTs).
 * Mão livre mostra a silhueta de uma mão; arma de duas mãos ocupa um slot largo (as duas mãos).
 * Clicar no rosto seleciona o personagem (borda branca); duplo clique (ou Shift+Enter) abre a ficha, que ocupa o lugar
 * dos 4 slots até ser fechada (miniatura do rosto, X ou Esc); segurar e arrastar o rosto até outro slot troca os dois de lugar
 * (não vale em batalha). Sem arrastar: o botão ⇄ de um slot e depois o ⇄ (ou o rosto) de outro troca os dois de lugar.
 * Botão ↓ na mão (ou botão direito) guarda o item na bolsa. O arrasto nativo de imagem do navegador fica desligado. Botão direito numa mão com item guarda o item na bolsa
 * (o clique normal da mão fica reservado para a ação do item no combate, ainda não implementada). Depende de PartyState e ItemCatalog.
 */
const PartyHud = (function () {
  const ROW_LABELS = ['Frente', 'Trás'];
  const HAND_LABELS = { right: 'D', left: 'E' };
  const HAND_NAMES = { right: 'Mão direita', left: 'Mão esquerda' };

  let root = null;
  let titleEl = null;
  let escBound = false;
  let swapFrom = null;              // posição escolhida no botão ⇄ (modo de troca por cliques)
  let skillPanel = null;            // painel das habilidades de classe (ladino), depois do painel das magias
  let spellPanel = null;            // painel das magias do personagem selecionado (fica abaixo do botão Descansar)
  let drag = null;            // arrasto em andamento: { index, startX, startY, active, ghost, src }
  let justDragged = false;    // o fim de um arrasto não conta como clique de seleção
  const DRAG_THRESHOLD = 6;   // pixels de movimento para começar a arrastar

  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  function buildPortrait(name, src) {
    const wrap = el('div', 'party-portrait');
    const img = el('img', 'party-portrait-img');
    img.alt = name;
    img.setAttribute('draggable', 'false');
    img.addEventListener('dragstart', ev => { if (ev && ev.preventDefault) ev.preventDefault(); });
    img.addEventListener('error', () => {
      clear(wrap);
      wrap.appendChild(el('div', 'party-portrait-fallback', initials(name)));
    });
    img.src = src;
    wrap.appendChild(img);
    return wrap;
  }

  function buildBar(kind, label, current, max) {
    const group = el('div', 'party-bar');
    const head = el('div', 'party-bar-head');
    head.appendChild(el('span', 'party-bar-label party-bar-label-' + kind, label));
    head.appendChild(el('span', 'party-bar-numbers', current + ' / ' + max));
    const track = el('div', 'party-bar-track');
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', label);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(max));
    track.setAttribute('aria-valuenow', String(current));
    const fill = el('div', 'party-bar-fill party-bar-fill-' + kind);
    const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
    fill.style.width = pct.toFixed(1) + '%';
    track.appendChild(fill);
    group.appendChild(head);
    group.appendChild(track);
    return group;
  }

  // Ícone de um item (pixel art em assets/items). Se a imagem falhar, mostra as 3 primeiras letras do nome.
  function buildItemIcon(item) {
    const img = el('img', 'party-hand-icon');
    img.alt = item.name;
    img.addEventListener('error', () => {
      const fallback = el('span', 'party-hand-fallback', item.name.slice(0, 3).toUpperCase());
      if (img.parent) {
        img.parent.appendChild(fallback);
        img.parent.removeChild(img);
      }
    });
    img.src = item.icon;
    return img;
  }

  function toast(message, kind) {
    if (typeof showToast === 'function') showToast(message, kind);
  }

  // Clicar num slot da silhueta na ficha: guarda na bolsa o que está na mão ou no corpo.
  function stowFromSheet(memberIndex, kind, slotId, item) {
    if (kind === 'hand') {
      stowFromHand(memberIndex, slotId, item);
      return;
    }
    const member = PartyState.getMember(memberIndex);
    if (!member || typeof PartyInventory === 'undefined') return;
    const name = member.character.identity.name;
    const result = PartyInventory.unequipBody(memberIndex, slotId);
    if (result.ok) toast(name + ' guardou ' + item.name + ' na bolsa.', 'info');
    else if (result.reason === 'bag_full') toast('A bolsa de ' + name + ' está cheia: não há espaço para guardar ' + item.name + '.', 'warn');
  }

  // Botão direito numa mão com item: guarda o item na bolsa do personagem.
  function stowFromHand(memberIndex, handId, item) {
    const member = PartyState.getMember(memberIndex);
    if (!member || typeof PartyInventory === 'undefined') return;
    const name = member.character.identity.name;
    const result = PartyInventory.unequip(memberIndex, handId);
    if (result.ok) toast(name + ' guardou ' + item.name + ' na bolsa.', 'info');
    else if (result.reason === 'bag_full') toast('A bolsa de ' + name + ' está cheia: não há espaço para guardar ' + item.name + '.', 'warn');
  }
  // Botão visível ↓ no canto da mão: guarda o item na bolsa (não depende do botão direito nem de arrastar).
  function addStowButton(hand, memberIndex, handId, item) {
    const btn = el('button', 'party-stow-btn', '↓');
    btn.setAttribute('type', 'button');
    btn.setAttribute('title', 'Guardar ' + item.name + ' na bolsa');
    btn.setAttribute('aria-label', 'Guardar ' + item.name + ' na bolsa');
    btn.addEventListener('click', ev => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      stowFromHand(memberIndex, handId, item);
    });
    hand.appendChild(btn);
  }
  function onRightClick(node, memberIndex, handId, item) {
    node.addEventListener('contextmenu', ev => {
      if (ev && ev.preventDefault) ev.preventDefault();
      stowFromHand(memberIndex, handId, item);
    });
  }

  // Arma ou escudo sem proficiência: o slot da mão ganha borda vermelha.
  function unproficient(memberIndex, item) {
    const member = item && PartyState.getMember(memberIndex);
    return Boolean(member && EquipmentRules.lacksProficiency(member.derived, item));
  }

  // Mão: o item segurado ou, se estiver livre, a silhueta da mão correspondente (direita ou esquerda).
  function buildHand(memberIndex, handId, itemId) {
    const item = ItemCatalog.resolve(itemId);
    const bad = unproficient(memberIndex, item);
    const hand = el('div', 'party-hand' + (item ? ' filled' : '') + (bad ? ' unproficient' : ''));
    hand.setAttribute('data-hand', handId);
    hand.appendChild(el('span', 'party-hand-label', HAND_LABELS[handId]));
    if (item) {
      hand.appendChild(buildItemIcon(item));
      hand.setAttribute('title', HAND_NAMES[handId] + ': ' + item.name + (bad ? ' — sem proficiência' : '') + ' (↓ ou botão direito: guardar na bolsa)');
      onRightClick(hand, memberIndex, handId, item);
      addStowButton(hand, memberIndex, handId, item);
    } else {
      const sil = el('img', 'party-hand-empty');
      sil.alt = '';
      sil.src = 'assets/ui/hand_' + handId + '.png';
      hand.appendChild(sil);
      hand.setAttribute('title', HAND_NAMES[handId] + ': livre');
    }
    return hand;
  }

  // Arma de duas mãos: um único slot largo que ocupa as duas mãos.
  function buildTwoHandedSlot(memberIndex, item) {
    const bad = unproficient(memberIndex, item);
    const hand = el('div', 'party-hand filled two-handed' + (bad ? ' unproficient' : ''));
    hand.setAttribute('data-hand', 'both');
    hand.appendChild(el('span', 'party-hand-label', 'D + E'));
    hand.appendChild(el('span', 'party-hand-badge', '2 mãos'));
    hand.appendChild(buildItemIcon(item));
    hand.setAttribute('title', 'Duas mãos: ' + item.name + (bad ? ' — sem proficiência' : '') + ' (↓ ou botão direito: guardar na bolsa)');
    onRightClick(hand, memberIndex, 'right', item);
    addStowButton(hand, memberIndex, 'right', item);
    return hand;
  }

  function setClass(node, cls, on) {
    const parts = node.className.split(' ').filter(c => c && c !== cls);
    node.className = parts.concat(on ? [cls] : []).join(' ');
  }
  function slotNodes() {
    return Array.from(root.children).filter(n => n.className.split(' ').includes('party-slot'));
  }
  function slotIndexAt(x, y) {
    for (const node of slotNodes()) {
      const r = node.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return Number(node.getAttribute('data-index'));
    }
    return null;
  }
  function highlightDrop(index) {
    for (const node of slotNodes()) {
      const i = Number(node.getAttribute('data-index'));
      setClass(node, 'drop-target', index !== null && i === index && i !== drag.index);
    }
  }

  // Arrastar o rosto até outro slot troca os dois personagens de lugar (fora de batalha).
  function endDrag() {
    if (!drag) return;
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', endDrag);
    if (drag.ghost && document.body) document.body.removeChild(drag.ghost);
    if (root) {
      for (const node of slotNodes()) {
        setClass(node, 'dragging', false);
        setClass(node, 'drop-target', false);
      }
    }
    drag = null;
  }
  function onPointerDown(ev, index, src) {
    if (drag || (ev.button !== undefined && ev.button !== 0)) return;
    drag = { index, startX: ev.clientX, startY: ev.clientY, active: false, ghost: null, src };
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', endDrag);
  }
  function onPointerMove(ev) {
    if (!drag) return;
    if (!drag.active) {
      if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < DRAG_THRESHOLD) return;
      if (!PartyState.canSwap()) {
        toast(refuseSwapMessage(), 'warn');
        endDrag();
        return;
      }
      drag.active = true;
      const ghost = el('img', 'party-drag-ghost');
      ghost.alt = '';
      ghost.src = drag.src;
      document.body.appendChild(ghost);
      drag.ghost = ghost;
      const source = slotNodes().find(n => Number(n.getAttribute('data-index')) === drag.index);
      if (source) setClass(source, 'dragging', true);
    }
    drag.ghost.style.left = (ev.clientX - 28) + 'px';
    drag.ghost.style.top = (ev.clientY - 28) + 'px';
    highlightDrop(slotIndexAt(ev.clientX, ev.clientY));
  }
  // Troca duas posições e avisa quem trocou (usado pelo arrasto e pelo botão ⇄).
  function doSwap(a, b) {
    const ma = PartyState.getMember(a);
    const mb = PartyState.getMember(b);
    if (!ma && !mb) return false;
    const names = ma && mb ? ma.character.identity.name + ' e ' + mb.character.identity.name + ' trocaram de lugar.' : (ma || mb).character.identity.name + ' mudou de lugar.';
    if (!PartyState.swap(a, b)) return false;
    toast(names, 'info');
    return true;
  }
  function refuseSwapMessage() {
    return PartyState.isBattle() ? 'Não é possível trocar de posição durante a batalha.' : 'Não é possível trocar de posição agora.';
  }
  function updateSwapMarks() {
    if (!root) return;
    for (const node of slotNodes()) setClass(node, 'swap-source', swapFrom !== null && Number(node.getAttribute('data-index')) === swapFrom);
  }
  // Escolhe o segundo personagem da troca (pelo ⇄ ou pelo rosto); escolher o mesmo cancela.
  function chooseSwapTarget(index) {
    const from = swapFrom;
    swapFrom = null;
    if (from !== null && from !== index) doSwap(from, index);
    updateSwapMarks();
  }
  function onSwapButton(index) {
    if (swapFrom !== null) {
      chooseSwapTarget(index);
      return;
    }
    if (!PartyState.canSwap()) {
      toast(refuseSwapMessage(), 'warn');
      return;
    }
    swapFrom = index;
    updateSwapMarks();
    toast('Troca de lugar: clique no ⇄ ou no rosto de outro personagem, ou numa vaga vazia. Esc ou o mesmo ⇄ cancela.', 'info');
  }

  function onPointerUp(ev) {
    if (!drag) return;
    const d = drag;
    const target = d.active ? slotIndexAt(ev.clientX, ev.clientY) : null;
    endDrag();
    if (!d.active) return;
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0);
    if (target === null || target === d.index) return;
    doSwap(d.index, target);
  }

  // Vaga sem personagem (alguém saiu da equipe): um espaço pontilhado que mantém as outras posições no lugar.
  function buildEmptySlot(index) {
    const slot = el('div', 'party-slot party-slot-empty', I18n.t('party.emptySlot'));
    slot.setAttribute('data-index', String(index));
    // Com uma troca em andamento (⇄), clicar na vaga vazia leva o personagem escolhido para lá.
    slot.addEventListener('click', () => { if (swapFrom !== null) chooseSwapTarget(index); });
    return slot;
  }

  // Cura: estrelinhas brancas cintilantes sobre o cartão por 2 s. A marca fica guardada (sparkleUntil) e é aplicada na hora de montar o
  // cartão, porque a equipe é redesenhada logo depois da cura; a camada some sozinha no fim.
  const SPARKLE_MS = 2000;
  // 28 estrelas espalhadas pelo cartão (posição pela razão áurea, sem sorteio: sempre igual), de 18 a 42 px, com atrasos escalonados
  const SPARKLE_SPOTS = Array.from({ length: 28 }, (_, i) => [Math.round(((i * 0.618034) % 1) * 92) + 2, Math.round(((i * 0.381966 + 0.17 * (i % 3)) % 1) * 88) + 2,
    18 + (i * 7) % 25, Math.round(((i * 0.37) % 0.7) * 100) / 100]);     // [esquerda %, topo %, tamanho px, atraso s]
  const sparkleUntil = {};
  function nowMs() { return typeof Date !== 'undefined' ? Date.now() : 0; }
  function sparkle(index) { sparkleUntil[index] = nowMs() + SPARKLE_MS; }
  function sparkleLayer(index) {
    const left = (sparkleUntil[index] || 0) - nowMs();
    if (left <= 0) { delete sparkleUntil[index]; return null; }
    const layer = el('div', 'party-sparkles');
    SPARKLE_SPOTS.forEach(sp => {
      const star = el('i');
      star.style.left = sp[0] + '%'; star.style.top = sp[1] + '%'; star.style.width = sp[2] + 'px'; star.style.height = sp[2] + 'px';
      star.style.animationDelay = sp[3] + 's';
      layer.appendChild(star);
    });
    if (typeof setTimeout === 'function') setTimeout(() => { if (layer.parent && layer.parent.removeChild) layer.parent.removeChild(layer); else if (layer.parentNode) layer.parentNode.removeChild(layer); }, left);
    return layer;
  }

  function buildSlot(index, member) {
    const ch = member.character;
    const d = member.derived;
    const selected = PartyState.getSelectedIndex() === index;
    const slot = el('div', 'party-slot' + (selected ? ' selected' : '') + (swapFrom === index ? ' swap-source' : ''));
    slot.setAttribute('data-index', String(index));
    // Caído (Vida em 0): escurece e mostra a marca. De quem é a vez: borda dourada (só em combate por turnos).
    if (ch.progress.poison) { slot.className += ' poisoned'; slot.appendChild(el('div', 'party-poison-tag', '☠')); slot.setAttribute('title', I18n.t('poison.tag.title')); }
    if (typeof Paralysis !== 'undefined' && Paralysis.is(index)) { slot.className += ' paralyzed'; slot.appendChild(el('div', 'party-paralysis-tag', '⏸')); slot.setAttribute('title', I18n.t('paralysis.tag.title')); }
    if (ch.progress.hp <= 0) { slot.className += ' fallen'; slot.appendChild(el('div', 'party-fallen-tag', I18n.t('combat.fallen.tag'))); }
    if (typeof Turns !== 'undefined' && Turns.activeIndex() === index) { slot.className += ' turn-active'; slot.appendChild(el('div', 'party-turn-tag', I18n.t('turn.tag'))); }

    const sparkles = sparkleLayer(index);
    if (sparkles) slot.appendChild(sparkles);

    // Rosto e nome: clicar (ou Enter/Espaço) seleciona o personagem.
    const top = el('div', 'party-slot-top');
    top.setAttribute('role', 'button');
    top.setAttribute('tabindex', '0');
    top.setAttribute('aria-label', 'Selecionar ' + ch.identity.name);
    top.setAttribute('aria-pressed', selected ? 'true' : 'false');
    top.setAttribute('title', 'Clique: selecionar · duplo clique: abrir a ficha · segurar e arrastar o rosto: trocar de lugar');
    top.addEventListener('click', () => {
      if (justDragged) return;
      if (swapFrom !== null) chooseSwapTarget(index);
      else PartyState.select(index);
    });
    top.addEventListener('dblclick', () => PartyState.openSheet(index));
    top.addEventListener('keydown', ev => {
      if (ev && (ev.key === 'Enter' || ev.key === ' ')) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.shiftKey) PartyState.openSheet(index);
        else PartyState.select(index);
      }
    });
    const portrait = buildPortrait(ch.identity.name, ch.identity.portrait);
    portrait.addEventListener('pointerdown', ev => onPointerDown(ev, index, ch.identity.portrait));
    const badge = el('div', 'party-level-badge', String(d.level));          // o nível do personagem, no canto do retrato
    badge.setAttribute('title', 'Nível ' + d.level);
    portrait.appendChild(badge);
    top.appendChild(portrait);
    const info = el('div', 'party-info');
    info.appendChild(el('div', 'party-name', ch.identity.name));
    const cls = el('div', 'party-class', d.className + ' · Nv ' + d.level);
    cls.setAttribute('title', d.raceName + ' · ' + d.className + ' · nível ' + d.level);
    info.appendChild(cls);
    if (ch.progress.fp === 0) info.appendChild(el('div', 'party-exhausted', 'Exausto'));
    top.appendChild(info);
    slot.appendChild(top);

    // Botão ⇄: trocar de lugar por cliques (sem arrastar), também em telas de toque.
    const swapBtn = el('button', 'party-swap-btn', '⇄');
    swapBtn.setAttribute('type', 'button');
    swapBtn.setAttribute('title', 'Trocar de lugar: clique aqui e depois no ⇄ ou no rosto de outro personagem');
    swapBtn.setAttribute('aria-label', 'Trocar ' + ch.identity.name + ' de lugar com outro personagem');
    swapBtn.addEventListener('click', ev => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      onSwapButton(index);
    });
    slot.appendChild(swapBtn);

    // Botão ⚔: este personagem ataca o alvo atual (ou o primeiro inimigo ao alcance). Só aparece quando há inimigos (classe in-combat).
    const attackBtn = el('button', 'party-attack-btn', '⚔');
    attackBtn.setAttribute('type', 'button');
    attackBtn.setAttribute('title', I18n.t('combat.attack.title'));
    attackBtn.setAttribute('aria-label', I18n.t('combat.attack.title') + ': ' + ch.identity.name);
    attackBtn.addEventListener('click', ev => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (typeof Combat !== 'undefined') Combat.attack(index);
    });
    slot.appendChild(attackBtn);

    const bars = el('div', 'party-bars');
    bars.appendChild(buildBar('hp', 'Vida', ch.progress.hp, d.maxHp));
    bars.appendChild(buildBar('fp', 'Fadiga', ch.progress.fp, d.maxFp));
    slot.appendChild(bars);

    const hands = el('div', 'party-hands');
    const layout = EquipmentRules.handLayout(ch.progress.hands);       // a mesma regra da ficha
    if (layout.mode === 'two') {
      hands.appendChild(buildTwoHandedSlot(index, layout.right));
    } else {
      hands.appendChild(buildHand(index, 'right', ch.progress.hands.right));
      hands.appendChild(buildHand(index, 'left', ch.progress.hands.left));
    }
    slot.appendChild(hands);
    return slot;
  }

  // Só alterna a borda branca do selecionado; não recria os slots (importante para o duplo clique futuro).
  // Painel das magias: aparece sozinho, abaixo do botão Descansar, quando o personagem selecionado conhece magias (sem botão para abrir).
  // Magias de ataque só valem diante de inimigos; a cura (um botão por aliado) vale sempre.
  function renderSpellPanel() {
    renderSpellPanelOnly();
    renderSkillPanel();
    markAttackHints();
  }
  // Dica de batalha (BattleHints): o brilho vai para o ⚔ de quem está na vez quando a melhor jogada é o ataque com arma.
  function markAttackHints() {
    if (!root || typeof BattleHints === 'undefined') return;
    for (const node of slotNodes()) {
      const btn = node.querySelector ? node.querySelector('.party-attack-btn') : null;
      if (!btn) continue;
      const rec = BattleHints.forMember(Number(node.getAttribute('data-index')));
      setClass(btn, 'recommended', Boolean(rec && rec.type === 'attack'));
    }
  }
  function renderSpellPanelOnly() {
    const panel = root && root.parentNode;
    if (!panel || typeof document === 'undefined') return;
    if (!spellPanel) { spellPanel = el('div', 'party-spell-panel'); spellPanel.setAttribute('aria-live', 'polite'); }
    if (spellPanel.parentNode !== panel || panel.lastChild !== spellPanel) panel.appendChild(spellPanel);     // sempre depois do botão Descansar
    clear(spellPanel);
    const index = PartyState.getSelectedIndex();
    const member = index !== null && index !== undefined ? PartyState.getMember(index) : null;
    const spells = member && typeof SpellCatalog !== 'undefined' ? SpellCatalog.forMember(member) : [];
    const sheetOpen = PartyState.getSheetIndex() !== null;
    spellPanel.className = 'party-spell-panel' + (spells.length && !sheetOpen ? ' visible' : '');
    if (!spells.length || sheetOpen) return;
    const first = member.character.identity.name.split(' ')[0];
    const hint = typeof BattleHints !== 'undefined' ? BattleHints.forMember(index) : null;       // a melhor jogada agora (ou null)
    spellPanel.appendChild(el('div', 'party-spell-title', I18n.t('spell.panel.title', { name: first })));
    const inFight = typeof Turns !== 'undefined' ? Turns.inFight() : (typeof Enemies !== 'undefined' && Enemies.all().length > 0);
    const fallen = member.character.progress.hp <= 0;
    for (const sp of spells) {
      const row = el('div', 'party-spell-row');
      if (sp.heal) {
        row.appendChild(el('div', 'party-spell-name', sp.name + ' · ' + I18n.t('spell.menu.cost') + ' ' + sp.cost));
        row.appendChild(el('div', 'party-spell-desc', sp.description));
        const allies = el('div', 'party-spell-allies');
        PartyState.getMembers().forEach((ally, ai) => {
          if (!ally) return;
          const hurt = ally.character.progress.hp < ally.derived.maxHp || ally.character.progress.poison;
          const btn = el('button', 'party-spell-option' + (hurt ? ' needs' : '') + (hint && hint.type === 'heal' && hint.id === sp.id && hint.targetIndex === ai ? ' recommended' : ''), ally.character.identity.name.split(' ')[0] + (ally.character.progress.poison ? ' ☠' : (hurt ? ' ♥' : '')));
          btn.setAttribute('type', 'button');
          btn.setAttribute('title', sp.description);
          btn.disabled = fallen;
          btn.addEventListener('click', ev => { if (ev && ev.stopPropagation) ev.stopPropagation(); if (typeof Combat !== 'undefined') Combat.heal(index, sp.id, ai); });
          allies.appendChild(btn);
        });
        row.appendChild(allies);
      } else if (sp.power) {
        // poderes do paladino: Punição Divina (prepara o golpe, só em luta) e Sentido Divino (só fora da batalha)
        const smite = sp.power === 'smite', turn = sp.power === 'turn';
        const armedNow = smite && typeof PaladinPowers !== 'undefined' && PaladinPowers.isArmed(member);
        const btn = el('button', 'party-spell-option party-spell-attack' + (armedNow ? ' armed' : '') + (hint && hint.type === 'power' && hint.id === sp.id ? ' recommended' : ''), sp.name + (turn ? ' · ' + (typeof ClassFeatures !== 'undefined' ? ClassFeatures.channelLeft(member) : 0) + '×' : ' · ' + I18n.t('spell.menu.cost') + ' ' + sp.cost) + (armedNow ? ' · ' + I18n.t('power.smite.ready') : ''));
        btn.setAttribute('type', 'button');
        btn.setAttribute('title', sp.description);
        btn.disabled = fallen || (turn ? !inFight || (typeof ClassFeatures !== 'undefined' && ClassFeatures.channelLeft(member) <= 0) : smite ? !inFight : (typeof Turns !== 'undefined' && Turns.isActive && Turns.isActive()));
        btn.addEventListener('click', ev => {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          if (turn) { if (typeof ClassFeatures !== 'undefined') ClassFeatures.channel(index); renderSpellPanel(); return; }
          if (typeof PaladinPowers === 'undefined') return;
          if (smite) PaladinPowers.arm(index); else PaladinPowers.sense(index);
          renderSpellPanel();
        });
        row.appendChild(btn);
        row.appendChild(el('div', 'party-spell-desc', sp.description));
      } else {
        const btn = el('button', 'party-spell-option party-spell-attack' + (hint && hint.type === 'spell' && hint.id === sp.id ? ' recommended' : ''), sp.name + ' · ' + I18n.t('spell.menu.cost') + ' ' + sp.cost);
        btn.setAttribute('type', 'button');
        btn.setAttribute('title', sp.description);
        btn.disabled = fallen || !inFight;
        btn.addEventListener('click', ev => { if (ev && ev.stopPropagation) ev.stopPropagation(); if (typeof Combat !== 'undefined') Combat.cast(index, sp.id); });
        row.appendChild(btn);
        row.appendChild(el('div', 'party-spell-desc', sp.description));
      }
      spellPanel.appendChild(row);
    }
  }

  // Painel das habilidades de classe (não são magias, não custam nada): cartões em tom de pergaminho, com um ícone redondo à esquerda.
  function renderSkillPanel() {
    const panel = root && root.parentNode;
    if (!panel || typeof document === 'undefined') return;
    if (!skillPanel) { skillPanel = el('div', 'party-skill-panel'); skillPanel.setAttribute('aria-live', 'polite'); }
    if (skillPanel.parentNode !== panel || panel.lastChild !== skillPanel) panel.appendChild(skillPanel);
    clear(skillPanel);
    const index = PartyState.getSelectedIndex();
    const member = index !== null && index !== undefined ? PartyState.getMember(index) : null;
    const skills = member && typeof Skills !== 'undefined' ? Skills.forMember(member) : [];
    const sheetOpen = PartyState.getSheetIndex() !== null;
    skillPanel.className = 'party-skill-panel' + (skills.length && !sheetOpen ? ' visible' : '');
    if (!skills.length || sheetOpen) return;
    const first = member.character.identity.name.split(' ')[0];
    skillPanel.appendChild(el('div', 'party-skill-title', I18n.t('skill.panel.title', { name: first })));
    const fallen = member.character.progress.hp <= 0;
    const fighting = typeof Turns !== 'undefined' && Turns.isActive();
    for (const sk of skills) {
      const card = el('button', 'party-skill-card');
      card.setAttribute('type', 'button');
      card.setAttribute('title', sk.description);
      card.disabled = fallen || fighting;
      card.appendChild(el('span', 'party-skill-icon', sk.icon));
      const body = el('span', 'party-skill-body');
      body.appendChild(el('span', 'party-skill-name', sk.name));
      body.appendChild(el('span', 'party-skill-desc', sk.description));
      card.appendChild(body);
      card.addEventListener('click', ev => { if (ev && ev.stopPropagation) ev.stopPropagation(); Skills.use(index, sk.id); });
      skillPanel.appendChild(card);
    }
  }

  function updateSelection() {
    if (!root) return;
    const selectedIndex = PartyState.getSelectedIndex();
    for (const slot of root.children) {
      if (!slot.className.split(' ').includes('party-slot')) continue;
      const isSelected = slot.getAttribute('data-index') === String(selectedIndex);
      const base = slot.className.split(' ').filter(c => c && c !== 'selected');
      slot.className = base.concat(isSelected ? ['selected'] : []).join(' ');
      const top = slot.firstChild;
      if (top) top.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }
    renderSpellPanel();
  }

  // Marca de quem é a vez (sem recriar os cartões).
  function updateTurnMarks() {
    if (!root || typeof Turns === 'undefined') return;
    const turn = Turns.activeIndex();
    for (const node of slotNodes()) {
      const mine = node.getAttribute('data-index') === String(turn);
      setClass(node, 'turn-active', mine);
      const tag = node.querySelector ? node.querySelector('.party-turn-tag') : null;
      if (mine && !tag) node.appendChild(el('div', 'party-turn-tag', I18n.t('turn.tag')));
      else if (!mine && tag && tag.parentNode) tag.parentNode.removeChild(tag);
    }
    setClass(root, 'turn-mode', Turns.isActive());
    renderSpellPanel();
    setClass(root, 'in-combat', Turns.inFight());
  }
  // O personagem foi atacado: o cartão pisca em vermelho (acertou) ou cinza (errou) por um instante.
  function flashSlot(memberIndex, wasHit) {
    const node = slotNodes().find(n => n.getAttribute('data-index') === String(memberIndex));
    if (!node) return;
    const cls = wasHit ? 'hit-flash' : 'miss-flash';
    setClass(node, cls, true);
    if (typeof setTimeout === 'function') setTimeout(() => setClass(node, cls, false), 450);
  }

  // O personagem perdeu 1 de Vida por veneno: o cartão dele dá um flash verde rápido (junto do grito de dor).
  function flashPoison(memberIndex) {
    const node = slotNodes().find(n => n.getAttribute('data-index') === String(memberIndex));
    if (!node) return;
    setClass(node, 'poison-flash', false);
    void node.offsetWidth;                           // reinicia a animação se o veneno doer duas vezes seguidas
    setClass(node, 'poison-flash', true);
    if (typeof setTimeout === 'function') setTimeout(() => setClass(node, 'poison-flash', false), 600);
  }

  // O HUD carrega antes de Turns: por isso a ligação com os turnos é refeita depois (main.js), uma só vez.
  let turnsBound = false;
  function bindTurns() {
    if (turnsBound || !root || typeof Turns === 'undefined') return false;
    turnsBound = true;
    if (typeof Poison !== 'undefined' && Poison.onTick) Poison.onTick(flashPoison);
    Turns.onChange(updateTurnMarks); Turns.onHit(flashSlot);
    updateTurnMarks();
    return true;
  }

  function updateCombatMarks() {
    if (!root) return;
    setClass(root, 'in-combat', typeof Turns !== 'undefined' ? Turns.inFight() : (typeof Enemies !== 'undefined' && Enemies.all().length > 0));
    renderSpellPanel();      // as magias de ataque liberam ou travam conforme haja inimigos à vista
  }

  function render() {
    if (!root) return;
    try { renderBody(); } finally { renderSpellPanel(); }
  }
  function renderBody() {
    clear(root);
    updateCombatMarks();
    const sheetIndex = PartyState.getSheetIndex();
    if (titleEl) titleEl.textContent = sheetIndex === null ? 'Equipe' : 'Ficha do personagem';
    setClass(root, 'sheet-open', sheetIndex !== null);
    const status = PartyState.getStatus();
    if (status !== 'ready' || sheetIndex !== null) swapFrom = null;
    if (status === 'loading' || status === 'idle') {
      root.appendChild(el('div', 'party-message', 'Carregando a equipe…'));
      return;
    }
    if (status === 'error') {
      root.appendChild(el('div', 'party-message party-message-error', 'Não foi possível carregar a equipe. ' + PartyState.getError()));
      return;
    }
    const members = PartyState.getMembers();
    if (sheetIndex !== null && members[sheetIndex]) {
      root.appendChild(CharacterSheet.build(members[sheetIndex], () => PartyState.closeSheet(), (kind, slotId, item) => stowFromSheet(sheetIndex, kind, slotId, item)));
      return;
    }
    const rowSize = CombatRules.FRONT_ROW_SIZE;       // colunas por fileira (a frente tem rowSize personagens)
    for (let row = 0; row < PartyState.SLOT_COUNT / rowSize; row++) {
      root.appendChild(el('div', 'party-row-label', ROW_LABELS[row]));
      for (let col = 0; col < rowSize; col++) {
        const index = row * rowSize + col;
        if (members[index]) root.appendChild(buildSlot(index, members[index]));
        else root.appendChild(buildEmptySlot(index));
      }
    }
  }

  function init(rootElement, titleElement) {
    root = rootElement || document.getElementById('partyGrid');
    titleEl = titleElement || document.getElementById('partyTitle');
    if (!escBound && document.addEventListener) {
      escBound = true;
      document.addEventListener('keydown', ev => {
        if (!ev || ev.key !== 'Escape') return;
        if (swapFrom !== null) { swapFrom = null; updateSwapMarks(); }
        PartyState.closeSheet();
      });
    }
    if (!root) return false;
    PartyState.onChange(render);
    PartyState.onSelect(updateSelection);
    // Com inimigos na masmorra, o botão ⚔ de cada cartão aparece; logo depois de atacar, o cartão fica "recuperando" por um instante.
    if (typeof Enemies !== 'undefined') Enemies.onChange(updateCombatMarks);
    bindTurns();
    if (typeof Combat !== 'undefined') Combat.onAttack(memberIndex => {
      const node = slotNodes().find(n => n.getAttribute('data-index') === String(memberIndex));
      if (!node) return;
      setClass(node, 'recovering', true);
      setTimeout(() => { const again = slotNodes().find(n => n.getAttribute('data-index') === String(memberIndex)); if (again) setClass(again, 'recovering', false); }, Combat.ATTACK_LOCK_MS);
    });
    render();
    PartyState.init();
    return true;
  }

  return { init, render, bindTurns, sparkle, SPARKLE_MS };
})();

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('partyGrid')) {
  PartyHud.init();
}
