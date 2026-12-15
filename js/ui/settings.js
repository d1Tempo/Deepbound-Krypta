/**
 * js/ui/settings.js
 * Configurações do jogador: um botão ⚙ no canto do painel da Equipe abre uma janelinha com as opções.
 * Por enquanto: "Dicas de batalha" (o brilho no botão da melhor jogada e o contorno no inimigo recomendado), ligada por padrão.
 * A escolha fica guardada no navegador (localStorage). Enquanto a janela está aberta o teclado do jogo fica parado; Esc fecha.
 * Todo texto vem do I18n e usa textContent. Depende de I18n e BattleHints.
 */
const GameSettings = (function () {
  const STORE_KEY = 'deepbound.settings.v1';
  const DEFAULTS = { hints: true };
  const values = Object.assign({}, DEFAULTS);
  let overlay = null, toggleBtn = null, gearBtn = null;
  let open = false;

  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(STORE_KEY);
    if (raw) { const saved = JSON.parse(raw); if (saved && typeof saved === 'object') for (const k of Object.keys(DEFAULTS)) if (typeof saved[k] === typeof DEFAULTS[k]) values[k] = saved[k]; }
  } catch (e) { /* sem armazenamento: valem os padrões */ }

  function save() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(values)); } catch (e) { /* sem armazenamento */ } }
  function apply() { if (typeof BattleHints !== 'undefined') BattleHints.setEnabled(values.hints); }
  function get(key) { return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined; }
  function set(key, v) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key) || typeof v !== typeof DEFAULTS[key]) return false;
    values[key] = v; save(); apply(); refresh();
    if (typeof PartyHud !== 'undefined' && PartyHud.render) PartyHud.render();
    return true;
  }

  function el(doc, tag, className, text) { const e = doc.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
  function refresh() {
    if (!toggleBtn) return;
    toggleBtn.textContent = I18n.t(values.hints ? 'settings.hints.on' : 'settings.hints.off');
    toggleBtn.className = 'settings-toggle' + (values.hints ? ' on' : '');
    toggleBtn.setAttribute('aria-pressed', values.hints ? 'true' : 'false');
  }
  function ensure(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'settings-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    const box = el(doc, 'div', 'settings-box');
    box.appendChild(el(doc, 'div', 'settings-title', I18n.t('settings.title')));
    const row = el(doc, 'div', 'settings-row');
    const label = el(doc, 'div', 'settings-label');
    label.appendChild(el(doc, 'div', 'settings-name', I18n.t('settings.hints')));
    label.appendChild(el(doc, 'div', 'settings-help', I18n.t('settings.hints.help')));
    toggleBtn = el(doc, 'button', 'settings-toggle');
    toggleBtn.setAttribute('type', 'button');
    toggleBtn.addEventListener('click', () => set('hints', !values.hints));
    row.appendChild(label); row.appendChild(toggleBtn);
    box.appendChild(row);
    const close = el(doc, 'button', 'settings-close', I18n.t('settings.close'));
    close.setAttribute('type', 'button');
    close.addEventListener('click', () => hide());
    box.appendChild(close);
    overlay.appendChild(box);
    overlay.addEventListener('click', ev => { if (ev.target === overlay) hide(); });
    doc.body.appendChild(overlay);
    refresh();
  }
  function show() { if (typeof document === 'undefined') return; ensure(document); refresh(); overlay.classList.add('visible'); open = true; }
  function hide() { if (overlay) overlay.classList.remove('visible'); open = false; }

  function mountButton() {
    if (typeof document === 'undefined' || gearBtn) return;
    const panel = document.getElementById('partyPanel');
    if (!panel) return;
    gearBtn = el(document, 'button', 'settings-gear', '⚙');
    gearBtn.setAttribute('type', 'button');
    gearBtn.setAttribute('title', I18n.t('settings.title'));
    gearBtn.setAttribute('aria-label', I18n.t('settings.title'));
    gearBtn.addEventListener('click', () => (open ? hide() : show()));
    panel.appendChild(gearBtn);
  }

  // Com a janela aberta, o teclado do jogo não anda nem gira (Esc fecha). A fase de captura chega antes do input.js.
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', ev => {
      if (!open) return;
      if (ev.key === 'Escape') hide();
      ev.stopImmediatePropagation();
      ev.preventDefault();
    }, true);
    if (typeof document !== 'undefined' && document.addEventListener) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountButton); else mountButton();
    }
  }

  apply();
  return { get, set, show, hide, isOpen: () => open, apply, DEFAULTS };
})();
