/**
 * js/combat/turns-hud.js
 * Interface do combate por turnos: a barra abaixo da equipe ("Vez de Fulano", contagem regressiva e botão Passar)
 * e a tela de derrota (com o botão para recomeçar). Todo texto vem de I18n e entra com textContent.
 * Depende de Turns, I18n e (para recomeçar) resetGame.
 */
const TurnsHud = (function () {
  let bar = null, label = null, fill = null, passBtn = null, fleeBtn = null, overlay = null, bound = false;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function build() {
    const grid = document.getElementById('partyGrid');
    if (!grid || !grid.parentNode) return false;
    bar = el('div', 'turn-bar');
    bar.setAttribute('id', 'turnBar');
    const row = el('div', 'turn-bar-row');
    label = el('div', 'turn-bar-label');
    label.setAttribute('aria-live', 'polite');
    passBtn = el('button', 'turn-bar-pass', I18n.t('turn.pass'));
    passBtn.setAttribute('type', 'button');
    passBtn.setAttribute('title', I18n.t('turn.pass.title'));
    passBtn.addEventListener('click', () => Turns.pass());
    fleeBtn = el('button', 'turn-bar-flee', I18n.t('turn.flee'));
    fleeBtn.setAttribute('type', 'button');
    fleeBtn.setAttribute('title', I18n.t('turn.flee.title'));
    fleeBtn.addEventListener('click', () => Turns.flee());
    row.appendChild(label); row.appendChild(fleeBtn); row.appendChild(passBtn);
    const track = el('div', 'turn-bar-track');
    fill = el('div', 'turn-bar-fill');
    track.appendChild(fill);
    bar.appendChild(row); bar.appendChild(track);
    grid.parentNode.insertBefore(bar, grid.nextSibling);
    return true;
  }

  function update(state) {
    if (!bar) return;
    const show = Boolean(state && state.active);
    bar.className = 'turn-bar' + (show ? ' visible' : '');
    if (!show) return;
    const mine = state.phase === 'party';
    label.className = 'turn-bar-label' + (mine ? '' : ' enemy');
    const m = mine ? PartyState.getMember(state.activeIndex) : null;
    label.textContent = mine && m ? I18n.t('turn.yours', { name: m.character.identity.name }) : I18n.t('turn.enemy');
    passBtn.hidden = !mine;
    fleeBtn.hidden = !mine;
    fill.style.width = '100%';
    fill.className = 'turn-bar-fill';
  }
  function tickBar(fraction) {
    if (!bar || !fill) return;
    if (fraction === null) { fill.style.width = '100%'; return; }
    fill.style.width = Math.round(fraction * 100) + '%';
    fill.className = 'turn-bar-fill' + (fraction < 0.25 ? ' low' : '');
  }

  const DEFEAT_IMAGE = 'assets/ui/defeat_scene.png';

  function showDefeat() {
    if (overlay) return;
    overlay = el('div', 'defeat-overlay');
    overlay.setAttribute('role', 'dialog');
    // a cena (assets/ui/defeat_scene.png, 640 x 400: os heróis caídos à luz da lanterna) com o título no alto; sem a imagem, só o texto
    const stage = el('div', 'defeat-stage');
    const img = el('img', 'defeat-image');
    img.alt = '';
    img.onerror = () => { stage.className = 'defeat-stage no-art'; };
    img.src = DEFEAT_IMAGE;
    stage.appendChild(img);
    const top = el('div', 'defeat-top');
    top.appendChild(el('h2', null, I18n.t('combat.defeat.title')));
    stage.appendChild(top);
    overlay.appendChild(stage);
    overlay.appendChild(el('p', null, I18n.t('combat.defeat.text')));
    const again = el('button', null, I18n.t('combat.defeat.again'));
    again.setAttribute('type', 'button');
    again.addEventListener('click', () => {
      document.body.removeChild(overlay); overlay = null;
      if (typeof resetGame === 'function') resetGame();
    });
    overlay.appendChild(again);
    // o teclado não anda a equipe por baixo da tela de derrota
    overlay.addEventListener('keydown', ev => { if (ev.stopPropagation) ev.stopPropagation(); });
    document.body.appendChild(overlay);
    if (again.focus) again.focus();
  }

  function init() {
    if (bound) return true;
    if (!build()) return false;
    bound = true;
    Turns.onChange(update);
    Turns.onTick(tickBar);
    Turns.onEnd(result => { if (result === 'defeat') showDefeat(); });
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('keydown', ev => { if (overlay && ev.stopImmediatePropagation) { ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);
    return true;
  }
  return { init, showDefeat, isDefeatShown: () => overlay !== null };
})();
