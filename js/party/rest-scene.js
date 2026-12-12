/**
 * js/party/rest-scene.js
 * Tela do descanso: uma imagem fixa (três silhuetas dormindo enroladas em cobertas e uma, de capuz e casaco comprido, sentada
 * contra a parede fazendo a vigília) com frases sobre ela que se alternam: quem está de vigília e se o turno passou em segurança
 * ou teve ataque. Um descanso completo dura cerca de 12 segundos (no mínimo 10). Os textos vêm de I18n (arquivo de idioma).
 * Enquanto a tela está aberta, o teclado do jogo é bloqueado (o mouse já é coberto pela própria tela).
 * O resultado do descanso vem pronto de PartyFatigue.rest(); aqui só se conta a história. Todo texto usa textContent.
 */
const RestScene = (function () {
  const TIMING = { watch: 1.3, safe: 1.3, alert: 1.4, outcome: 2.2, done: 2.0 };   // segundos de cada frase
  const SCENE_IMAGE = 'assets/ui/rest_scene.png';
  let overlay = null;
  let progressEl = null;
  let captionEl = null;
  let playing = false;

  // Monta a sequência de frases a partir do resultado de PartyFatigue.rest().
  // A equipe pode ter qualquer tamanho e nomes diferentes (gente que sai, gente que entra): tudo vem de result.watcherNames.
  // Nenhum número de rolagem aparece: só o resultado prático (percebeu a tempo, acordou a tempo, pega de surpresa).
  function buildScript(result) {
    const names = result.watcherNames;
    const total = names.length;
    const script = [];
    const watchLine = w => ({ text: total === 1 ? I18n.t('rest.watchAlone', { name: names[w] }) : I18n.t('rest.watch', { name: names[w] }), seconds: TIMING.watch, tone: 'watch', step: w + 1, total });
    for (let w = 0; w < result.watchesDone; w++) {
      script.push(watchLine(w));
      script.push({ text: I18n.t('rest.safe', { name: names[w] }), seconds: TIMING.safe, tone: 'safe', step: w + 1, total });
    }
    if (result.ambush) {
      const a = result.ambush;
      script.push(watchLine(a.watchIndex));
      script.push({ text: I18n.t('rest.heard', { name: a.watcherName }), seconds: TIMING.alert, tone: 'alert', step: a.watchIndex + 1, total });
      const tone = a.outcome === 'alert' ? 'good' : (a.outcome === 'normal' ? 'warn' : 'danger');
      script.push({ text: I18n.t('rest.outcome.' + a.outcome, { name: a.watcherName }), seconds: TIMING.outcome, tone, step: a.watchIndex + 1, total });
    } else {
      script.push({ text: I18n.t('rest.done'), seconds: TIMING.done, tone: 'done', step: total, total });
    }
    return script;
  }
  function totalSeconds(script) {
    return Math.round(script.reduce((sum, e) => sum + e.seconds, 0) * 100) / 100;
  }

  function el(doc, tag, className, text) {
    const e = doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function ensureOverlay(doc) {
    if (overlay) return;
    overlay = el(doc, 'div', 'rest-overlay');
    overlay.setAttribute('id', 'restOverlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', I18n.t('rest.dialogLabel'));
    const stage = el(doc, 'div', 'rest-stage');
    const img = el(doc, 'img', 'rest-image');
    img.alt = I18n.t('rest.imageAlt');
    img.setAttribute('draggable', 'false');
    img.src = SCENE_IMAGE;
    const text = el(doc, 'div', 'rest-text');
    progressEl = el(doc, 'div', 'rest-progress');
    captionEl = el(doc, 'div', 'rest-caption');
    captionEl.setAttribute('aria-live', 'polite');
    text.appendChild(progressEl);
    text.appendChild(captionEl);
    stage.appendChild(img);
    stage.appendChild(text);
    overlay.appendChild(stage);
    doc.body.appendChild(overlay);
  }

  // Mostra a tela e conta a história. opts: document, schedule(fn, ms) e onDone (chamado ao terminar).
  // Sem documento (por exemplo, nos testes sem tela), não mostra nada e chama onDone na hora.
  function play(result, opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    const schedule = o.schedule || ((fn, ms) => setTimeout(fn, ms));
    if (playing) return false;
    if (!doc || !doc.body || !doc.createElement) {
      if (o.onDone) o.onDone();
      return false;
    }
    const script = buildScript(result);
    playing = true;
    ensureOverlay(doc);
    overlay.className = 'rest-overlay visible';
    // O teclado do jogo fica parado enquanto a tela está aberta (só o pressionar de teclas; soltar continua livre).
    const blocker = ev => {
      if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      if (ev && ev.preventDefault) ev.preventDefault();
    };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);

    let i = 0;
    function finish() {
      overlay.className = 'rest-overlay';
      doc.removeEventListener('keydown', blocker, true);
      doc.removeEventListener('keypress', blocker, true);
      playing = false;
      if (o.onDone) o.onDone();
    }
    function step() {
      if (i >= script.length) { finish(); return; }
      const e = script[i++];
      progressEl.textContent = I18n.t('rest.progress', { step: e.step, total: e.total });
      captionEl.textContent = e.text;
      captionEl.className = 'rest-caption rest-tone-' + e.tone;
      schedule(step, e.seconds * 1000);
    }
    step();
    return true;
  }

  return { TIMING, SCENE_IMAGE, buildScript, totalSeconds, play, isPlaying: () => playing };
})();
