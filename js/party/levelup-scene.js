/**
 * js/party/levelup-scene.js
 * Tela da subida de nível. Acontece SÓ entre o fim de uma masmorra e o começo da próxima (loadMap com fromExit): quem acumulou XP suficiente sobe de nível
 * atrás desta tela. A imagem (assets/ui/levelup_scene.png, 640 x 400) tem o título e o aviso no alto; o texto não fala de números nem de estatísticas, só
 * "fulano sente-se agora mais forte e poderoso". Fade in; com a tela cheia o jogo sobe os níveis (Leveling.applyPending), toca o som e chama onFull (que
 * carrega a masmorra seguinte, por trás da tela); depois de lida a tela se dissolve. Enquanto está aberta o teclado do jogo fica parado.
 * Todo texto usa textContent. Depende de Leveling, I18n.
 */
const LevelUpScene = (function () {
  const FADE = { in: 1.2, hold: 5, out: 2 };            // segundos
  const SCENE_IMAGE = 'assets/ui/levelup_scene.png';    // 640 x 400
  let overlay = null, titleEl = null, subEl = null;
  let playing = false;

  function el(doc, tag, className, text) { const e = doc.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
  function ensure(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'death-overlay levelup-overlay');
    overlay.setAttribute('id', 'levelUpOverlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    const stage = el(doc, 'div', 'death-stage');
    const img = el(doc, 'img', 'death-image');
    img.alt = I18n.t('levelup.imageAlt');
    img.setAttribute('draggable', 'false');
    img.src = SCENE_IMAGE;
    titleEl = el(doc, 'div', 'death-title levelup-title');
    subEl = el(doc, 'div', 'death-sub');
    const top = el(doc, 'div', 'death-top');
    top.appendChild(titleEl); top.appendChild(subEl);
    stage.appendChild(img); stage.appendChild(top);
    overlay.appendChild(stage);
    doc.body.appendChild(overlay);
  }
  // Os textos da tela para uma lista [{ name, gender }]: "A sente-se agora mais forte e poderoso." / "A, B e C sentem-se agora mais fortes e poderosos."
  function textsFor(list) {
    const one = list.length === 1;
    const names = list.map(p => p.name);
    const joined = names.length > 1 ? names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1] : names[0];
    const allFemale = list.every(p => p.gender === 'female');
    return {
      title: I18n.t(one ? 'levelup.title.one' : 'levelup.title.many'),
      sub: one ? I18n.tg('levelup.sub.one', list[0].gender, { name: list[0].name }) : I18n.t(allFemale ? 'levelup.sub.many.female' : 'levelup.sub.many', { names: joined })
    };
  }

  // Mostra a tela para quem vai subir (list = Leveling.pending()). opts: document, schedule(fn, ms), onFull, onDone. Devolve true se a tela abriu (sem tela, false e nada é feito).
  function play(list, opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    const schedule = o.schedule || ((fn, ms) => setTimeout(fn, ms));
    if (playing || !list.length || !doc || !doc.body || !doc.createElement) return false;
    playing = true;
    ensure(doc);
    const t = textsFor(list);
    titleEl.textContent = t.title;
    subEl.textContent = t.sub;
    overlay.style.transition = 'none'; overlay.style.opacity = '0';
    overlay.className = 'death-overlay levelup-overlay visible';
    void overlay.offsetWidth;
    overlay.style.transition = 'opacity ' + FADE.in + 's ease-in'; overlay.style.opacity = '1';
    const blocker = ev => { if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation(); if (ev && ev.preventDefault) ev.preventDefault(); };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);
    schedule(() => {                         // tela cheia: sobem os níveis e a masmorra seguinte é carregada, por trás dela
      Leveling.applyPending();
      if (typeof Sfx !== 'undefined') Sfx.play('level_up');
      if (o.onFull) o.onFull();
      schedule(() => {
        overlay.style.transition = 'opacity ' + FADE.out + 's ease-out'; overlay.style.opacity = '0';
        schedule(() => {
          overlay.className = 'death-overlay levelup-overlay';
          doc.removeEventListener('keydown', blocker, true);
          doc.removeEventListener('keypress', blocker, true);
          playing = false;
          if (o.onDone) o.onDone();
        }, FADE.out * 1000);
      }, FADE.hold * 1000);
    }, FADE.in * 1000);
    return true;
  }

  return { FADE, SCENE_IMAGE, textsFor, play, isPlaying: () => playing };
})();
