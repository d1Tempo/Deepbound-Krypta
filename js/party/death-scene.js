/**
 * js/party/death-scene.js
 * Tela da morte, no fim da batalha. A imagem é a cena do herói caído no chão (assets/ui/dead_scene.png, 640 x 400), com o título no alto, e
 * embaixo o retrato em preto e branco de cada morto e o aviso. Durante a luta, quem chega a 0 de Vida fica CAÍDO no próprio slot (escurecido). Quando a batalha acaba
 * (vitória ou fuga), quem está caído MORRE: aparece esta tela (o retrato em preto e branco de cada morto, o nome e o aviso) em fade in; com a
 * tela cheia, PartyDeath.kill tira os mortos da equipe (as vagas ficam vazias e os itens passam aos vivos); a tela some em fade out, e a
 * equipe volta a explorar a masmorra com as vagas livres. Na derrota (todos caídos) não há esta tela: vale a tela de derrota.
 * Enquanto está aberta o teclado do jogo fica parado. Textos em I18n; todo texto usa textContent. Depende de PartyState, PartyDeath, Turns, I18n.
 */
const DeathScene = (function () {
  const FADE = { in: 1.2, hold: 4.5, out: 2.2 };          // segundos (proposta)
  const SCENE_IMAGE = 'assets/ui/dead_scene.png';       // 640 x 400: um herói caído no chão, ao lado da lanterna
  let overlay = null, listEl = null, titleEl = null, subEl = null;
  let playing = false;

  function el(doc, tag, className, text) { const e = doc.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
  function ensure(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'death-overlay');
    overlay.setAttribute('id', 'deathOverlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    const stage = el(doc, 'div', 'death-stage');
    const img = el(doc, 'img', 'death-image');
    img.alt = I18n.t('death.imageAlt');
    img.setAttribute('draggable', 'false');
    img.src = SCENE_IMAGE;
    titleEl = el(doc, 'div', 'death-title');
    const bottom = el(doc, 'div', 'death-bottom');
    listEl = el(doc, 'div', 'death-list');
    subEl = el(doc, 'div', 'death-sub');
    bottom.appendChild(listEl); bottom.appendChild(subEl);
    stage.appendChild(img); stage.appendChild(titleEl); stage.appendChild(bottom);
    overlay.appendChild(stage);
    doc.body.appendChild(overlay);
  }
  function names(list) { return list.map(d => d.name); }
  // Os textos da tela, para uma lista de mortos [{ name, gender, portrait, class }].
  function textsFor(list) {
    const one = list.length === 1;
    return {
      title: one ? I18n.tg('death.title.one', list[0].gender, { name: list[0].name }) : I18n.t('death.title.many'),
      sub: I18n.t(one ? 'death.sub.one' : 'death.sub.many', { names: names(list).join(', ') })
    };
  }

  // Mostra a tela e, com ela cheia, mata os caídos. opts: document, schedule(fn, ms), onDone. Devolve a lista dos que morreram (ou [] sem tela).
  function play(list, opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    const schedule = o.schedule || ((fn, ms) => setTimeout(fn, ms));
    const finish = () => { if (o.onDone) o.onDone(); };
    const killAll = () => { for (const d of list.slice().sort((a, b) => b.index - a.index)) PartyDeath.kill(d.index, { silent: true }); };
    if (playing) return false;
    if (!list.length) { finish(); return false; }
    if (!doc || !doc.body || !doc.createElement) { killAll(); finish(); return false; }   // sem tela (testes): só resolve as mortes
    playing = true;
    ensure(doc);
    const t = textsFor(list);
    titleEl.textContent = t.title;
    subEl.textContent = t.sub;
    listEl.textContent = '';
    for (const d of list) {
      const card = el(doc, 'div', 'death-card');
      const img = el(doc, 'img', 'death-portrait');
      img.alt = d.name; img.src = d.portrait || '';
      img.setAttribute('draggable', 'false');
      card.appendChild(img);
      card.appendChild(el(doc, 'div', 'death-name', d.name));
      listEl.appendChild(card);
    }
    overlay.style.transition = 'none'; overlay.style.opacity = '0';
    overlay.className = 'death-overlay visible';
    void overlay.offsetWidth;
    overlay.style.transition = 'opacity ' + FADE.in + 's ease-in'; overlay.style.opacity = '1';
    const blocker = ev => { if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation(); if (ev && ev.preventDefault) ev.preventDefault(); };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);
    schedule(() => {                         // tela cheia: agora os caídos morrem, por trás dela
      killAll();
      schedule(() => {                       // fica o tempo de ser lida e então se dissolve
        overlay.style.transition = 'opacity ' + FADE.out + 's ease-out'; overlay.style.opacity = '0';
        schedule(() => {
          overlay.className = 'death-overlay';
          doc.removeEventListener('keydown', blocker, true);
          doc.removeEventListener('keypress', blocker, true);
          playing = false;
          finish();
        }, FADE.out * 1000);
      }, FADE.hold * 1000);
    }, FADE.in * 1000);
    return true;
  }

  // No fim da batalha (vitória ou fuga) os caídos morrem; na derrota, não.
  function onBattleEnd(result, opts) {
    if (result === 'defeat') return false;
    const list = PartyDeath.downed();
    if (list.length >= PartyState.getMembers().filter(Boolean).length) return false;     // todos caídos: é a derrota, não há quem fique
    return play(list, opts);
  }
  function init() {
    if (typeof Turns !== 'undefined' && Turns.onEnd) Turns.onEnd(result => onBattleEnd(result));
  }

  return { FADE, SCENE_IMAGE, textsFor, play, onBattleEnd, init, isPlaying: () => playing };
})();

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('partyGrid')) {
  DeathScene.init();
}
