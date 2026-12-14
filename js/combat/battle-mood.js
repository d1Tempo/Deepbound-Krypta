/**
 * js/combat/battle-mood.js
 * Deixa claro quando o jogo ENTRA e SAI do modo de batalha: no começo, a tela ganha uma borda vermelha pulsante e uma faixa
 * ("Batalha! A equipe não anda: vença ou use Fugir") e o som muda (Sfx.setMode('battle'): música e vento cedem ao clima de batalha);
 * no fim, uma faixa avisa que o perigo passou (ou que a equipe escapou e é perseguida) e o som volta ao normal.
 * Todo texto vem de I18n e entra com textContent. Depende de Turns, I18n, Sfx (opcional) e do elemento .canvas-wrapper.
 */
const BattleMood = (function () {
  const BANNER_MS = 3200;
  let overlay = null, banner = null, hint = null, hideTimer = null, bound = false;

  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function build() {
    const wrap = typeof document !== 'undefined' && document.querySelector ? document.querySelector('.canvas-wrapper') : null;
    if (!wrap) return false;
    overlay = el('div', 'battle-overlay'); overlay.setAttribute('aria-hidden', 'true');
    banner = el('div', 'battle-banner'); banner.setAttribute('role', 'status'); banner.setAttribute('aria-live', 'polite');
    hint = el('div', 'battle-hint');
    banner.appendChild(el('div', 'battle-banner-title')); banner.appendChild(hint);
    wrap.appendChild(overlay); wrap.appendChild(banner);
    return true;
  }
  function say(kind, title, text, sticky) {
    if (!banner) return;
    banner.className = 'battle-banner visible ' + kind;
    banner.firstChild.textContent = title;
    hint.textContent = text || '';
    if (hideTimer !== null) clearTimeout(hideTimer);
    hideTimer = sticky ? null : setTimeout(() => { banner.className = 'battle-banner'; hideTimer = null; }, BANNER_MS);
  }
  function enter() {
    if (typeof Sfx !== 'undefined' && Sfx.setMode) Sfx.setMode('battle');
    if (!overlay) return;
    overlay.className = 'battle-overlay on';
    say('start', I18n.t('battle.banner'), I18n.t('battle.hint'), false);
  }
  function leave(result) {
    if (!overlay) return;
    if (typeof Sfx !== 'undefined' && Sfx.setMode) Sfx.setMode('explore');
    overlay.className = 'battle-overlay';
    if (result === 'defeat') { banner.className = 'battle-banner'; return; }
    say(result === 'fled' ? 'fled' : 'over', I18n.t(result === 'fled' ? 'battle.fled' : 'battle.over'), I18n.t(result === 'fled' ? 'battle.fled.hint' : 'battle.over.hint'), false);
  }
  function quiet() {
    if (typeof Sfx !== 'undefined' && Sfx.setMode) Sfx.setMode('explore');
    if (overlay) { overlay.className = 'battle-overlay'; if (banner) banner.className = 'battle-banner'; }
  }
  function init() {
    if (bound) return true;
    if (!build()) return false;
    bound = true;
    let was = Turns.isActive();
    Turns.onChange(st => {
      if (st.active && !was) enter();
      else if (!st.active && was) quiet();      // a batalha parou (fim, fuga ou troca de mapa): o clima volta ao normal
      was = st.active;
    });
    Turns.onEnd(result => leave(result));       // e o fim (vitória, fuga) ganha a sua faixa
    return true;
  }
  return { BANNER_MS, init, enter, leave, isOn: () => Boolean(overlay && /\bon\b/.test(overlay.className)) };
})();
