/**
 * js/party/boss-scene.js
 * As cenas dos chefes, só na PRIMEIRA vez de cada um (Story): a CHEGADA, com a fala do chefe (botão "Enfrentar"), e a AMEAÇA DE RETORNO quando cai pela primeira vez
 * ("Seguir em frente"). Nas outras vezes só aparece uma linha de texto (Bosses). A imagem
 * (assets/ui/boss_<id>.png e boss_<id>_fall.png, 640 x 400) fica no alto, com o título e duas falas (I18n boss.scene.<id>.first.* ou .fall.*, título e três falas) sobre ela.
 * Usa o mesmo visual da cena do recruta. Sem a imagem, só os textos. Enquanto está aberta o teclado do jogo fica parado e a luta espera
 * (Turns pergunta BossScene.isOpen()). Todo texto usa textContent. Depende de I18n.
 */
const BossScene = (function () {
  let overlay = null, stage = null, img = null, titleEl = null, linesEl = null, actionsEl = null;
  let open = false, listeners = [], onClose = null;

  function el(doc, tag, className, text) { const e = doc.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
  function artOf(id, kind) { return 'assets/ui/boss_' + id + (kind === 'fall' ? '_fall' : '') + '.png'; }

  function ensure(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'recruit-overlay boss-overlay');
    overlay.setAttribute('id', 'bossOverlay');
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
    actionsEl = el(doc, 'div', 'recruit-actions');
    bottom.appendChild(actionsEl);
    overlay.appendChild(stage); overlay.appendChild(bottom);
    doc.body.appendChild(overlay);
  }

  function close() {
    if (!open) return;
    open = false;
    overlay.className = 'recruit-overlay boss-overlay';
    for (const l of listeners) l.doc.removeEventListener(l.t, l.f, true);
    listeners = [];
    const fn = onClose; onClose = null;
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    if (fn) fn();
  }

  // Abre a cena do chefe "id" ('intro' ou 'fall'). opts: document, onClose. Devolve false se já há uma cena ou não há tela.
  function show(id, kind, opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    if (open || !doc || !doc.body || !doc.createElement) return false;
    ensure(doc);
    open = true; onClose = o.onClose || null;
    const fall = kind === 'fall';
    const base = 'boss.scene.' + id + (fall ? '.fall' : '.first');
    img.alt = I18n.t('boss.scene.imageAlt', { boss: EnemyCatalog.get(id).name });
    stage.className = 'recruit-stage';
    img.onerror = () => { img.onerror = null; stage.className = 'recruit-stage no-art'; img.removeAttribute('src'); };
    img.src = artOf(id, kind);
    titleEl.textContent = I18n.t(base + '.title');
    linesEl.textContent = '';
    for (const k of [base + '.1', base + '.2', base + '.3']) linesEl.appendChild(el(doc, 'p', 'recruit-line', I18n.t(k)));
    actionsEl.textContent = '';
    const b = el(doc, 'button', 'recruit-btn join', I18n.t(fall ? 'boss.scene.continue' : 'boss.scene.fight'));
    b.setAttribute('type', 'button');
    b.addEventListener('click', close);
    actionsEl.appendChild(b);
    overlay.className = 'recruit-overlay boss-overlay visible';
    const blocker = ev => {
      if (ev && ev.target && ev.target.tagName === 'BUTTON' && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Tab')) return;
      if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      if (ev && ev.preventDefault) ev.preventDefault();
    };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);
    listeners = [{ doc, t: 'keydown', f: blocker }, { doc, t: 'keypress', f: blocker }];
    if (b.focus) b.focus();
    return true;
  }

  return { show, close, isOpen: () => open, artOf };
})();
