/**
 * js/party/recruit-scene.js
 * Cena do encontro com um recruta. A imagem (assets/ui/recruit_<key>.png, 640 x 400) fica no alto, com o nome e as falas do recruta
 * (poucas linhas, de I18n) sobre ela, e duas escolhas: "Juntar-se à equipe" e "Seguir seu caminho". Sem a imagem, aparece o retrato.
 * Equipe com vaga: ele entra direto. Equipe cheia: a cena pergunta quem deixa o grupo (os quatro retratos; o escolhido é dispensado de vez e os
 * itens dele passam aos outros), com "Voltar" e "Confirmar". Enquanto está aberta o teclado do jogo fica parado. Todo texto usa textContent.
 * Depende de Recruits, PartyState, I18n.
 */
const RecruitScene = (function () {
  let overlay = null, stage = null, img = null, titleEl = null, linesEl = null, actionsEl = null, promptEl = null, cardsEl = null;
  let open = false;
  let current = null;
  let chosen = -1;
  let onClose = null;

  function el(doc, tag, className, text) { const e = doc.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function artOf(rec) { return 'assets/ui/recruit_' + rec.key + '.png'; }

  function ensure(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'recruit-overlay');
    overlay.setAttribute('id', 'recruitOverlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    stage = el(doc, 'div', 'recruit-stage');
    img = el(doc, 'img', 'recruit-image');
    img.setAttribute('draggable', 'false');
    const top = el(doc, 'div', 'recruit-top');
    titleEl = el(doc, 'div', 'recruit-title');
    linesEl = el(doc, 'div', 'recruit-lines');
    top.appendChild(titleEl); top.appendChild(linesEl);
    stage.appendChild(img); stage.appendChild(top);
    const bottom = el(doc, 'div', 'recruit-bottom');
    promptEl = el(doc, 'div', 'recruit-prompt');
    cardsEl = el(doc, 'div', 'recruit-cards');
    actionsEl = el(doc, 'div', 'recruit-actions');
    bottom.appendChild(promptEl); bottom.appendChild(cardsEl); bottom.appendChild(actionsEl);
    overlay.appendChild(stage); overlay.appendChild(bottom);
    doc.body.appendChild(overlay);
  }
  function wipe(node) { node.textContent = ''; }
  function button(doc, label, cls, fn) {
    const b = el(doc, 'button', cls, label);
    b.setAttribute('type', 'button');
    b.addEventListener('click', fn);
    return b;
  }

  // Passo 1: as falas e as duas escolhas.
  function showOffer(doc) {
    wipe(promptEl); wipe(cardsEl); wipe(actionsEl);
    chosen = -1;
    actionsEl.appendChild(button(doc, I18n.t('recruit.join'), 'recruit-btn join', () => onJoin(doc)));
    actionsEl.appendChild(button(doc, I18n.t('recruit.decline'), 'recruit-btn', () => onDecline()));
  }
  // Passo 2 (equipe cheia): quem deixa o grupo.
  function showChoose(doc) {
    wipe(promptEl); wipe(cardsEl); wipe(actionsEl);
    chosen = -1;
    promptEl.textContent = I18n.t('recruit.full', { name: current.name });
    const confirm = button(doc, I18n.t('recruit.confirm'), 'recruit-btn join', () => finishJoin(doc, chosen));
    confirm.setAttribute('disabled', 'disabled');
    PartyState.getMembers().forEach((m, index) => {
      if (!m) return;
      const id = m.character.identity;
      const card = el(doc, 'button', 'recruit-card');
      card.setAttribute('type', 'button');
      card.setAttribute('data-index', String(index));
      const pic = el(doc, 'img', 'recruit-card-pic');
      pic.src = id.portrait; pic.alt = id.name; pic.setAttribute('draggable', 'false');
      card.appendChild(pic);
      card.appendChild(el(doc, 'span', 'recruit-card-name', id.name.split(' ')[0]));
      card.addEventListener('click', () => {
        chosen = index;
        for (const c of cardsEl.children) c.className = 'recruit-card' + (c.attrs && c.attrs['data-index'] === String(index) ? ' chosen' : '');
        confirm.removeAttribute('disabled');
        promptEl.textContent = I18n.t('recruit.leaving', { leaver: id.name, name: current.name });
      });
      cardsEl.appendChild(card);
    });
    actionsEl.appendChild(confirm);
    actionsEl.appendChild(button(doc, I18n.t('recruit.back'), 'recruit-btn', () => showOffer(doc)));
  }

  function onJoin(doc) {
    if (Recruits.freeSlot() >= 0) finishJoin(doc, -1);
    else showChoose(doc);
  }
  function onDecline() {
    const rec = current;
    Recruits.decline();
    toast(I18n.t('recruit.declined', { name: rec.name }), 'info');
    close();
  }
  function finishJoin(doc, leaveIndex) {
    const rec = current;
    const r = Recruits.join({ leaveIndex });
    if (!r.ok) { toast(I18n.t('recruit.failed'), 'warn'); return; }
    if (r.left) toast(I18n.t('recruit.left', { name: r.left }), 'info');
    toast(I18n.t('recruit.joined', { name: rec.name }), 'success');
    close();
  }

  function close() {
    if (!open) return;
    open = false;
    overlay.className = 'recruit-overlay';
    for (const l of listeners) l.doc.removeEventListener(l.t, l.f, true);
    listeners = [];
    const fn = onClose; onClose = null; current = null;
    if (typeof updateInventoryHUD === 'function') updateInventoryHUD();
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    if (typeof renderMinimap === 'function') renderMinimap();
    if (fn) fn();
  }
  let listeners = [];

  // Abre a cena do recruta rec (de Recruits.getCurrent()). opts: document, onClose. Devolve false se já há uma cena ou não há tela.
  function show(rec, opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    if (open || !rec) return false;
    if (!doc || !doc.body || !doc.createElement) return false;
    ensure(doc);
    open = true; current = rec; onClose = o.onClose || null;
    img.alt = I18n.t('recruit.imageAlt', { name: rec.name });
    stage.className = 'recruit-stage';
    img.onerror = () => { img.onerror = null; stage.className = 'recruit-stage no-art'; img.src = rec.portrait; };   // sem a cena: o retrato
    img.src = artOf(rec);
    titleEl.textContent = I18n.t('recruit.title', { name: rec.name });
    wipe(linesEl);
    for (const key of ['recruit.' + rec.key + '.1', 'recruit.' + rec.key + '.2']) linesEl.appendChild(el(doc, 'p', 'recruit-line', I18n.t(key)));
    showOffer(doc);
    overlay.className = 'recruit-overlay visible';
    const blocker = ev => {
      if (ev && ev.target && ev.target.tagName === 'BUTTON' && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Tab')) return;   // o teclado ainda aciona os botões
      if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      if (ev && ev.preventDefault) ev.preventDefault();
    };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);
    listeners = [{ doc, t: 'keydown', f: blocker }, { doc, t: 'keypress', f: blocker }];
    return true;
  }

  return { show, close, isOpen: () => open, artOf };
})();
