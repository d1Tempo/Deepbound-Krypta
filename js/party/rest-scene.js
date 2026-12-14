/**
 * js/party/rest-scene.js
 * Tela do descanso: uma imagem fixa por tamanho da equipe (a de 4: três silhuetas dormindo enroladas em cobertas e uma, de capuz e casaco
 * comprido, sentada contra a parede fazendo a vigília; as de 3, 2 e 1 pessoa estão em assets/ui/rest_scene_<n>.png) com frases sobre ela que se alternam: quem está de vigília e se o turno passou em segurança
 * ou teve ataque. Cada frase fica na tela o tempo de ser lida (como nas legendas de vídeo): um descanso completo dura cerca de 38 segundos.
 * A tela surge em fade in lento (os personagens adormecendo). Sem ataque, some em fade out lento. Com ataque, antes de sair
 * a tela é coberta por um clarão branco que cobre tudo e desaparece de repente, levando o jogador direto para a ação.
 * Os textos vêm de I18n (arquivo de idioma).
 * Enquanto a tela está aberta, o teclado do jogo é bloqueado (o mouse já é coberto pela própria tela).
 * O resultado do descanso vem pronto de PartyFatigue.rest(); aqui só se conta a história. Todo texto usa textContent.
 */
const RestScene = (function () {
  // Cada frase fica o tempo de ser lida: base + letras ÷ letras por segundo (mínimo de 2,5 s), como as legendas de vídeo.
  const READING = { base: 1.0, charsPerSecond: 18, min: 2.5 };
  // Fades, em segundos: entrada lenta (adormecer), saída lenta (sem ataque), clarão branco (com ataque) e a pausa até a 1ª frase.
  const FADE = { in: 3.0, out: 3.0, flash: 1.4, firstDelay: 1.5 };
  const SCENE_IMAGE = 'assets/ui/rest_scene.png';          // equipe completa (4 pessoas: 3 dormindo e 1 de vigília)
  // Com menos gente a cena muda: assets/ui/rest_scene_<n>.png mostra n pessoas (n-1 dormindo e 1 de vigília). Sem o arquivo, usa a imagem de 4.
  function sceneImageFor(n) { return n >= 1 && n <= 3 ? 'assets/ui/rest_scene_' + n + '.png' : SCENE_IMAGE; }
  let overlay = null;
  let flashEl = null;
  let progressEl = null;
  let captionEl = null;
  let playing = false;
  let imageEl = null;

  function readingSeconds(text) {
    return Math.max(READING.min, READING.base + text.length / READING.charsPerSecond);
  }

  // Monta a sequência de frases a partir do resultado de PartyFatigue.rest().
  // A equipe pode ter qualquer tamanho e nomes diferentes (gente que sai, gente que entra): tudo vem de result.watcherNames.
  // Nenhum número de rolagem aparece: só o resultado prático (percebeu a tempo, acordou a tempo, pega de surpresa).
  function buildScript(result) {
    const names = result.watcherNames;
    const total = names.length;
    const script = [];
    const line = (text, tone, step) => ({ text, seconds: readingSeconds(text), tone, step, total });
    const watchLine = w => line(total === 1 ? I18n.t('rest.watchAlone', { name: names[w] }) : I18n.t('rest.watch', { name: names[w] }), 'watch', w + 1);
    for (let w = 0; w < result.watchesDone; w++) {
      script.push(watchLine(w));
      script.push(line(I18n.t('rest.safe', { name: names[w] }), 'safe', w + 1));
    }
    if (result.ambush) {
      const a = result.ambush;
      script.push(watchLine(a.watchIndex));
      script.push(line(I18n.t('rest.heard', { name: a.watcherName }), 'alert', a.watchIndex + 1));
      const tone = a.outcome === 'alert' ? 'good' : (a.outcome === 'normal' ? 'warn' : 'danger');
      script.push(line(I18n.t('rest.outcome.' + a.outcome, { name: a.watcherName }), tone, a.watchIndex + 1));
    } else {
      script.push(line(total === 1 ? I18n.t('rest.done.solo', { name: names[0] }) : I18n.t('rest.done'), 'done', total));
    }
    return script;
  }
  function totalSeconds(script) {
    return Math.round(script.reduce((sum, e) => sum + e.seconds, 0) * 100) / 100;
  }
  // Tempo da tela inteira: pausa inicial + frases + fade out (sem ataque) ou clarão (com ataque).
  function durationSeconds(result) {
    return Math.round((FADE.firstDelay + totalSeconds(buildScript(result)) + (result.ambush ? FADE.flash : FADE.out)) * 100) / 100;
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
    imageEl = img;
    const text = el(doc, 'div', 'rest-text');
    progressEl = el(doc, 'div', 'rest-progress');
    captionEl = el(doc, 'div', 'rest-caption');
    captionEl.setAttribute('aria-live', 'polite');
    text.appendChild(progressEl);
    text.appendChild(captionEl);
    stage.appendChild(img);
    stage.appendChild(text);
    overlay.appendChild(stage);
    flashEl = el(doc, 'div', 'rest-flash');   // clarão branco que cobre tudo (só no ataque)
    overlay.appendChild(flashEl);
    doc.body.appendChild(overlay);
  }

  // Mostra a tela e conta a história. opts: document, schedule(fn, ms) e onDone (chamado quando a tela some).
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
    // a imagem acompanha quantas pessoas estão na equipe (se o arquivo da cena ainda não existir, volta para a imagem de 4)
    if (imageEl) {
      const wanted = sceneImageFor(result.watcherNames.length);
      imageEl.onerror = () => { imageEl.onerror = null; imageEl.src = SCENE_IMAGE; };
      imageEl.src = wanted;
      imageEl.className = 'rest-image' + (wanted === SCENE_IMAGE ? '' : ' rest-image-smooth');     // as cenas de 1 a 3 pessoas são arte grande: escala suave, sem serrilhado
    }
    // Começa invisível (e sem clarão) e vai escurecendo devagar, como quem adormece.
    flashEl.style.transition = 'none';
    flashEl.style.opacity = '0';
    overlay.style.transition = 'none';
    overlay.style.opacity = '0';
    overlay.className = 'rest-overlay visible';
    progressEl.textContent = '';
    captionEl.textContent = '';
    captionEl.className = 'rest-caption';
    void overlay.offsetWidth;   // o navegador registra o estado inicial antes de começar a transição
    overlay.style.transition = 'opacity ' + FADE.in + 's ease-in';
    overlay.style.opacity = '1';
    // O teclado do jogo fica parado enquanto a tela está aberta (só o pressionar de teclas; soltar continua livre).
    const blocker = ev => {
      if (ev && ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      if (ev && ev.preventDefault) ev.preventDefault();
    };
    doc.addEventListener('keydown', blocker, true);
    doc.addEventListener('keypress', blocker, true);

    let i = 0;
    // A tela some de uma vez: sem transição, para o jogador cair direto na ação (ou de volta ao jogo).
    function hide() {
      overlay.className = 'rest-overlay';
      overlay.style.transition = 'none';
      overlay.style.opacity = '0';
      flashEl.style.transition = 'none';
      flashEl.style.opacity = '0';
      doc.removeEventListener('keydown', blocker, true);
      doc.removeEventListener('keypress', blocker, true);
      playing = false;
      if (o.onDone) o.onDone();
    }
    function ending() {
      if (result.ambush) {
        // Ataque: clarão branco por cima de tudo e, no auge, a tela desaparece abruptamente.
        flashEl.style.transition = 'opacity ' + FADE.flash + 's ease-in';
        flashEl.style.opacity = '1';
        schedule(hide, FADE.flash * 1000);
      } else {
        // Sem ataque: a tela se apaga devagar, e o jogo reaparece por baixo.
        overlay.style.transition = 'opacity ' + FADE.out + 's ease-out';
        overlay.style.opacity = '0';
        schedule(hide, FADE.out * 1000);
      }
    }
    function step() {
      if (i >= script.length) { ending(); return; }
      const e = script[i++];
      progressEl.textContent = I18n.t('rest.progress', { step: e.step, total: e.total });
      captionEl.textContent = e.text;
      captionEl.className = 'rest-caption rest-tone-' + e.tone;
      schedule(step, Math.round(e.seconds * 1000));
    }
    schedule(step, FADE.firstDelay * 1000);
    return true;
  }

  return { READING, FADE, SCENE_IMAGE, sceneImageFor, readingSeconds, buildScript, totalSeconds, durationSeconds, play, isPlaying: () => playing };
})();
