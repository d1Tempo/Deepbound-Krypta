/**
 * js/story/story-scene.js
 * Cenas de história em páginas (abertura e pistas). Cada página: { art, base, lines } com a imagem opcional (640 x 400; sem ela o texto aparece sobre fundo escuro, como
 * uma folha), o título (I18n <base>.title) e as falas (<base>.1 ... <base>.<lines>; padrão 3). Botões: "Continuar" (e o da última página, finalLabel) e "Pular"
 * (só quando há mais de uma página). Mesmo visual das cenas do recruta e dos chefes. Enquanto está aberta o teclado do jogo fica parado e a luta espera (StoryScene.isOpen).
 * Todo texto usa textContent. Depende de I18n.
 */
const StoryScene = (function () {
  let overlay = null, stage = null, img = null, titleEl = null, linesEl = null, actionsEl = null;
  let open = false, listeners = [];
  let run = null;     // { pages, index, opts }

  function el(doc, tag, className, text) { const e = doc.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
  function ensure(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'recruit-overlay story-overlay');
    overlay.setAttribute('id', 'storyOverlay');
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
    overlay.className = 'recruit-overlay story-overlay';
    for (const l of listeners) l.doc.removeEventListener(l.t, l.f, true);
    listeners = [];
    const r = run; run = null;
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    if (r && r.opts.onDone) r.opts.onDone();
  }

  function render(doc) {
    const { pages, index, opts } = run;
    const page = pages[index];
    const last = index === pages.length - 1;
    stage.className = 'recruit-stage' + (page.art ? '' : ' no-art story-page');
    if (page.art) {
      img.style.display = '';
      img.onerror = () => { img.onerror = null; stage.className = 'recruit-stage no-art story-page'; img.style.display = 'none'; };
      img.src = page.art;
      img.alt = I18n.t('story.imageAlt');
    } else { img.style.display = 'none'; img.removeAttribute('src'); }
    titleEl.textContent = I18n.has(page.base + '.title') ? I18n.t(page.base + '.title') : '';
    linesEl.textContent = '';
    const n = page.lines || 3;
    for (let k = 1; k <= n; k++) if (I18n.has(page.base + '.' + k)) linesEl.appendChild(el(doc, 'p', 'recruit-line', I18n.t(page.base + '.' + k)));
    actionsEl.textContent = '';
    const next = el(doc, 'button', 'recruit-btn join', I18n.t(last ? (opts.finalLabel || 'story.next') : 'story.next'));
    next.setAttribute('type', 'button');
    next.addEventListener('click', () => { if (last) close(); else { run.index++; render(doc); } });
    actionsEl.appendChild(next);
    if (pages.length > 1 && !last) {
      const skip = el(doc, 'button', 'recruit-btn', I18n.t('story.skip'));
      skip.setAttribute('type', 'button');
      skip.addEventListener('click', close);
      actionsEl.appendChild(skip);
    }
    if (next.focus) next.focus();
  }

  // Abre a cena com as páginas. opts: { document, finalLabel (chave), onDone }. Devolve false se já há uma cena ou não há tela.
  function play(pages, opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    if (open || !doc || !doc.body || !doc.createElement || !pages || !pages.length) return false;
    ensure(doc);
    open = true; run = { pages, index: 0, opts: o };
    overlay.className = 'recruit-overlay story-overlay visible';
    render(doc);
    const blocker = ev => {
      if (ev && ev.target && ev.target.tagName === 'BUTTON' && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Tab')) return;
      if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      if (ev && ev.preventDefault) ev.preventDefault();
    };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);
    listeners = [{ doc, t: 'keydown', f: blocker }, { doc, t: 'keypress', f: blocker }];
    return true;
  }

  return { play, close, isOpen: () => open };
})();
