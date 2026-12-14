/**
 * js/ui/touch-pad.js
 * Botões de toque para andar e girar (celulares e tablets, que não têm teclado). Ficam embaixo da visão da masmorra, na GUI do
 * Jogador, e só aparecem em telas de toque ou estreitas (veja css/style.css, ".touch-pad"). Segurar um botão repete o movimento.
 * Usa as mesmas funções do teclado (UiActions: rotatePlayer, moveForwardBackward, moveStrafe), então valem as mesmas regras.
 */
const TouchPad = (function () {
  const HOLD_DELAY_MS = 380;     // quanto tempo segurar antes de começar a repetir
  const REPEAT_MS = 240;         // intervalo entre os passos ao segurar
  // [ação, argumento, símbolo, chave do texto, repete ao segurar]
  const BUTTONS = [
    ['rotatePlayer', -1, '\u21B6', 'touch.turnLeft', false],
    ['moveForwardBackward', 1, '\u25B2', 'touch.forward', true],
    ['rotatePlayer', 1, '\u21B7', 'touch.turnRight', false],
    ['moveStrafe', -1, '\u25C0', 'touch.strafeLeft', true],
    ['moveForwardBackward', -1, '\u25BC', 'touch.back', true],
    ['moveStrafe', 1, '\u25B6', 'touch.strafeRight', true]
  ];
  let holdTimer = null, repeatTimer = null;

  function stopHold() {
    if (holdTimer !== null) { clearTimeout(holdTimer); holdTimer = null; }
    if (repeatTimer !== null) { clearInterval(repeatTimer); repeatTimer = null; }
  }
  function step(action, arg) { if (typeof UiActions !== 'undefined') UiActions.run(action, String(arg)); }

  function build(doc) {
    const host = doc.querySelector('.viewport-card');
    if (!host || doc.getElementById('touchPad')) return null;
    const pad = doc.createElement('div');
    pad.id = 'touchPad';
    pad.className = 'touch-pad player-only';
    pad.setAttribute('role', 'group');
    pad.setAttribute('aria-label', I18n.t('touch.pad'));
    for (const [action, arg, symbol, key, repeats] of BUTTONS) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'touch-btn';
      b.textContent = symbol;
      b.setAttribute('aria-label', I18n.t(key));
      b.title = I18n.t(key);
      b.addEventListener('pointerdown', ev => {
        if (ev.button !== undefined && ev.button !== 0) return;
        ev.preventDefault();                       // sem seleção de texto, sem zoom por toque duplo
        stopHold();
        step(action, arg);
        if (repeats) holdTimer = setTimeout(() => { repeatTimer = setInterval(() => step(action, arg), REPEAT_MS); }, HOLD_DELAY_MS);
      });
      for (const name of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(name, stopHold);
      b.addEventListener('contextmenu', ev => ev.preventDefault());
      pad.appendChild(b);
    }
    host.appendChild(pad);
    return pad;
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => build(document));
    else build(document);
  }
  return { BUTTONS, HOLD_DELAY_MS, REPEAT_MS, build, stopHold };
})();
