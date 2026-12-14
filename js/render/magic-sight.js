/**
 * js/render/magic-sight.js
 * Visão mágica do Pergaminho de Detectar o Oculto: uma vinheta púrpura sobre a visão da masmorra e estrelinhas que cintilam
 * devagar na frente de tudo o que está oculto (por enquanto, as passagens secretas ainda fechadas e não descobertas;
 * no futuro, magias e armadilhas). NADA é marcado no minimapa.
 * A visão dura MagicSight.DURATION_STEPS passos e termina ao trocar de mapa (stop). Fica numa camada (canvas) própria, por cima
 * da visão em primeira pessoa e sem capturar o mouse; a cintilação é animada sem redesenhar a masmorra.
 * renderFirstPerson chama MagicSight.beginFrame() e MagicSight.addAnchor(pontos, x, y, face, escala) para cada face de parede oculta
 * que está à vista; a camada usa essas âncoras para espalhar as estrelinhas.
 */
const MagicSight = (function () {
  const DURATION_STEPS = 120;      // quantos passos a visão dura (proposta, a calibrar)
  const FADE_STEPS = 12;           // nos últimos passos a visão se apaga aos poucos
  const SPARKLES_PER_FACE = 16;     // estrelinhas por face, antes de diminuir com a distância
  const FRAME_MS = 70;             // atualização da cintilação (cerca de 14 por segundo)

  let startedAt = null;            // valor de player.steps quando a visão começou
  let anchors = [];
  let trapAnchors = [];
  const bursts = {};               // armadilhas recém-desarmadas: "x,y" -> instante em que o ladino a desarmou
  const BURST_MS = 1300;           // quanto tempo duram as estrelinhas brancas da armadilha desarmada
  let overlay = null;
  let ctx = null;
  let timer = null;
  let clock = () => Date.now();

  function stepsUsed() { return startedAt === null ? 0 : Math.max(0, player.steps - startedAt); }
  function isActive() { return startedAt !== null && stepsUsed() < DURATION_STEPS; }
  // Intensidade de 0 a 1: cheia, e se apagando nos últimos passos.
  function strength() {
    if (!isActive()) return 0;
    const left = DURATION_STEPS - stepsUsed();
    return left >= FADE_STEPS ? 1 : Math.max(0, left / FADE_STEPS);
  }

  // O que está oculto no mapa: passagens secretas fechadas e ainda não descobertas.
  function hiddenDoors() {
    const out = [];
    for (const key in doors) {
      const d = doors[key];
      if (d && d.isSecret && !d.discoveredSecret) out.push(d);
    }
    return out;
  }
  function isHiddenCell(x, y) {
    const d = isSecretDoorCell(x, y) ? getDoor(x, y) : null;
    return Boolean(d && !d.discoveredSecret && d.anim < 0.99);
  }

  // Passagem achada pelo ladino (Skills): fechada e marcada. Cintila em dourado, baixinho, sem precisar da visão mágica.
  function isFoundCell(x, y) {
    const d = isSecretDoorCell(x, y) ? getDoor(x, y) : null;
    return Boolean(d && d.found && !d.discoveredSecret && d.anim < 0.99);
  }
  function hasFound() {
    for (const key in doors) { const d = doors[key]; if (d && d.isSecret && d.found && !d.discoveredSecret && d.anim < 0.99) return true; }
    return hasTrapSparkles();
  }
  // Armadilhas achadas pelo ladino e ainda armadas: estrelinhas vermelhas sobem do chão da casa (js/dungeon/traps.js).
  function hasTrapSparkles() {
    return (typeof Traps !== 'undefined' && Traps.all().some(t => t.found && t.state === 'armed')) || anyBurst();
  }
  // Estrelinhas brancas de uma armadilha que acabou de ser desarmada: sobem, brilham e somem (depois disso a camada se limpa sozinha).
  function burstAge(x, y) {
    const at = bursts[x + ',' + y];
    if (at === undefined) return null;
    const age = clock() - at;
    if (age >= BURST_MS) { delete bursts[x + ',' + y]; return null; }
    return Math.max(0, age);
  }
  function anyBurst() { for (const k in bursts) { const [x, y] = k.split(',').map(Number); if (burstAge(x, y) !== null) return true; } return false; }
  function burst(x, y) {
    bursts[x + ',' + y] = clock();
    if (typeof renderFirstPerson === 'function') renderFirstPerson();     // registra a âncora da casa para a camada
    start();
  }
  // Liga ou desliga o cintilar das passagens achadas.
  function refresh() {
    if (hasFound()) start(); else paint();
  }

  // Lança a visão. Devolve { passages } com quantas passagens ocultas existem no mapa; se não há nenhuma, não liga (o pergaminho
  // não se gasta).
  function cast() {
    const passages = hiddenDoors().length;
    if (passages === 0) return { passages: 0 };
    startedAt = player.steps;
    start();
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    return { passages };
  }
  function hasHidden() { return hiddenDoors().length > 0; }
  function stop() {
    startedAt = null;
    anchors = [];
    trapAnchors = [];
    for (const k in bursts) delete bursts[k];
    if (timer !== null) { clearInterval(timer); timer = null; }
    paint();
  }

  // --- Âncoras (preenchidas por renderFirstPerson a cada quadro)
  function beginFrame() { anchors = []; trapAnchors = []; }
  // cx, cy: o centro da casa no chão, na tela; scale: 1 perto, menor longe.
  function addTrapAnchor(cx, cy, scale, mx, my) { trapAnchors.push({ cx, cy, scale: scale === undefined ? 1 : scale, mx, my }); }
  // pts: os 4 cantos da face na tela ({ sx, sy }); scale: 1 perto, menor longe.
  function addAnchor(pts, mx, my, face, scale) {
    const magic = isActive() && isHiddenCell(mx, my);
    if (!magic && !isFoundCell(mx, my)) return;
    anchors.push({ pts, mx, my, face, scale: scale === undefined ? 1 : scale, found: !magic });
  }
  function anchorCount() { return anchors.length; }

  // Número pseudoaleatório fixo (0 a 1) a partir de inteiros: as estrelinhas ficam sempre nos mesmos pontos da face.
  function hash(a, b, c, d) {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647 + d * 1274126177) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // Ponto da face (interpolação entre os cantos 0-1-2-3: u ao longo da base, v de cima para baixo).
  function pointOnFace(pts, u, v) {
    const top = { x: pts[0].sx + (pts[1].sx - pts[0].sx) * u, y: pts[0].sy + (pts[1].sy - pts[0].sy) * u };
    const bot = { x: pts[3].sx + (pts[2].sx - pts[3].sx) * u, y: pts[3].sy + (pts[2].sy - pts[3].sy) * u };
    return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
  }
  // As estrelinhas de uma âncora: posição na tela, tamanho e fase (para cintilar fora de compasso).
  function sparklesOf(a) {
    const list = [];
    const n = Math.max(3, Math.round((a.found ? 6 : SPARKLES_PER_FACE) * Math.min(1, 0.5 + a.scale)));
    for (let i = 0; i < n; i++) {
      const u = 0.1 + 0.8 * hash(a.mx, a.my, a.face, i * 3 + 1);
      const v = 0.12 + 0.76 * hash(a.mx, a.my, a.face, i * 3 + 2);
      const p = pointOnFace(a.pts, u, v);
      list.push({ x: p.x, y: p.y, size: (6 + 8 * hash(a.mx, a.my, a.face, i * 3 + 3)) * Math.max(0.5, a.scale), phase: hash(a.mx, a.my, a.face, i + 99) * Math.PI * 2 });
    }
    return list;
  }

  // As estrelinhas vermelhas de uma armadilha: nascem no chão, sobem balançando e somem no ar (fade out). Cada uma tem seu ciclo.
  function trapSparklesOf(a, now) {
    const list = [];
    const n = Math.max(7, Math.round(16 * Math.min(1, 0.45 + a.scale)));
    for (let i = 0; i < n; i++) {
      const period = 1.7 + 1.1 * hash(a.mx, a.my, 7, i);
      const t = ((now / 1000) / period + hash(a.mx, a.my, 8, i)) % 1;       // 0 no chão, 1 lá em cima
      const sway = Math.sin(now / 1000 * 2.2 + i * 1.7) * 5 * a.scale;
      const x = a.cx + (hash(a.mx, a.my, 9, i) - 0.5) * 150 * a.scale + sway;                       // espalhadas pela largura da casa
      const y = a.cy + (hash(a.mx, a.my, 11, i) - 0.5) * 34 * a.scale - t * 150 * a.scale;         // e pela profundidade do chão; sobem mais alto
      const twinkle = 0.65 + 0.35 * Math.sin(now / 1000 * (6 + 5 * hash(a.mx, a.my, 12, i)) + i * 2.3);       // cintilar
      const alpha = Math.pow(1 - t, 1.4) * Math.min(1, t * 9) * 0.95 * twinkle;
      const size = (6 + 7 * hash(a.mx, a.my, 10, i)) * Math.max(0.6, a.scale) * (1 - 0.45 * t);
      list.push({ x, y, size, alpha, t });
    }
    return list;
  }
  // As estrelinhas brancas do desarme: saem do chão da casa em todas as direções e somem no ar (age: ms desde o desarme).
  function burstSparklesOf(a, age) {
    const list = [];
    const n = Math.max(8, Math.round(22 * Math.min(1, 0.45 + a.scale)));
    const t = Math.min(1, age / BURST_MS);
    for (let i = 0; i < n; i++) {
      const ang = hash(a.mx, a.my, 21, i) * Math.PI * 2, reach = 0.35 + 0.65 * hash(a.mx, a.my, 22, i);
      const x = a.cx + Math.cos(ang) * 80 * reach * a.scale * (0.25 + t);
      const y = a.cy - 10 * a.scale + Math.sin(ang) * 18 * reach * a.scale - t * (60 + 90 * hash(a.mx, a.my, 23, i)) * a.scale;
      const twinkle = 0.6 + 0.4 * Math.sin(age / 1000 * (9 + 6 * hash(a.mx, a.my, 24, i)) + i * 2.1);
      const alpha = Math.pow(1 - t, 1.2) * Math.min(1, t * 12 + 0.25) * twinkle;
      const size = (6 + 8 * hash(a.mx, a.my, 25, i)) * Math.max(0.6, a.scale) * (1 - 0.4 * t);
      list.push({ x, y, size, alpha });
    }
    return list;
  }
  function drawTraps(c, now) {
    let drawn = 0;
    for (const a of trapAnchors) {
      const armed = typeof Traps !== 'undefined' && Traps.armedAt(a.mx, a.my);      // só desenha o que ainda vale: nada de estrelinhas paradas na tela
      if (armed && armed.found) {
        for (const s of trapSparklesOf(a, now)) {
          if (s.alpha < 0.04) continue;
          star(c, s.x, s.y, s.size, s.alpha, 'red');
          drawn++;
        }
        continue;
      }
      const age = burstAge(a.mx, a.my);
      if (age === null) continue;
      for (const s of burstSparklesOf(a, age)) {
        if (s.alpha < 0.04) continue;
        star(c, s.x, s.y, s.size, s.alpha, 'white');
        drawn++;
      }
    }
    return drawn;
  }

  function star(c, x, y, size, alpha, gold) {
    // brilho suave e uma estrela de 4 pontas: lilás com o centro branco (visão mágica) ou dourada (passagem achada pelo ladino)
    const red = gold === 'red', white = gold === 'white';
    const g = c.createRadialGradient(x, y, 0, x, y, size * 2.2);
    if (white) { g.addColorStop(0, 'rgba(255, 255, 255, ' + (0.55 * alpha).toFixed(3) + ')'); g.addColorStop(1, 'rgba(200, 220, 255, 0)'); } else
    if (red) { g.addColorStop(0, 'rgba(255, 70, 60, ' + (0.6 * alpha).toFixed(3) + ')'); g.addColorStop(1, 'rgba(190, 20, 20, 0)'); } else
    g.addColorStop(0, gold ? 'rgba(255, 232, 160, ' + (0.55 * alpha).toFixed(3) + ')' : 'rgba(235, 215, 255, ' + (0.55 * alpha).toFixed(3) + ')');
    if (!red && !white) g.addColorStop(1, gold ? 'rgba(220, 160, 40, 0)' : 'rgba(160, 100, 255, 0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, size * 2.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = white ? 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')' : red ? 'rgba(255, 150, 130, ' + alpha.toFixed(3) + ')' : (gold ? 'rgba(255, 246, 214, ' + alpha.toFixed(3) + ')' : 'rgba(248, 238, 255, ' + alpha.toFixed(3) + ')');
    c.beginPath();
    c.moveTo(x, y - size); c.lineTo(x + size * 0.22, y - size * 0.22); c.lineTo(x + size, y); c.lineTo(x + size * 0.22, y + size * 0.22);
    c.lineTo(x, y + size); c.lineTo(x - size * 0.22, y + size * 0.22); c.lineTo(x - size, y); c.lineTo(x - size * 0.22, y - size * 0.22);
    c.closePath(); c.fill();
  }

  // Desenha a vinheta e as estrelinhas. Separado do DOM para poder ser testado (recebe o contexto, o tamanho e o instante em ms).
  function drawOn(c, W, H, now) {
    c.clearRect(0, 0, W, H);
    const k = strength();
    if (k <= 0) return drawFound(c, now) + drawTraps(c, now);
    // vinheta púrpura: transparente no centro, púrpura nas bordas, pulsando bem devagar (cerca de 6 s por ciclo)
    const pulse = 0.5 + 0.5 * Math.sin(now / 6000 * Math.PI * 2);
    const edge = (0.42 + 0.12 * pulse) * k;
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) * 0.52);
    g.addColorStop(0, 'rgba(110, 40, 190, 0)');
    g.addColorStop(0.65, 'rgba(110, 40, 190, ' + (edge * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(90, 20, 170, ' + edge.toFixed(3) + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // estrelinhas: brilham e apagam devagar (cada uma com ciclo de 3 a 5 s)
    let drawn = 0;
    for (const a of anchors) {
      for (const s of sparklesOf(a)) {
        const wave = 0.5 + 0.5 * Math.sin(now / 1000 * (1.3 + 0.5 * (s.phase % 1)) + s.phase);
        const alpha = Math.pow(wave, 1.3) * (a.found ? 0.8 : k);
        if (alpha < 0.04) continue;
        star(c, s.x, s.y, s.size, alpha, a.found);
        drawn++;
      }
    }
    return drawn + drawTraps(c, now);
  }
  // Sem a visão mágica: só as passagens achadas pelo ladino, em dourado.
  function drawFound(c, now) {
    let drawn = 0;
    for (const a of anchors) {
      if (!a.found) continue;
      for (const s of sparklesOf(a)) {
        const wave = 0.5 + 0.5 * Math.sin(now / 1000 * (1.1 + 0.4 * (s.phase % 1)) + s.phase);
        const alpha = Math.pow(wave, 1.3) * 0.8;
        if (alpha < 0.04) continue;
        star(c, s.x, s.y, s.size, alpha, true);
        drawn++;
      }
    }
    return drawn;
  }

  function ensureOverlay() {
    if (overlay || typeof document === 'undefined' || typeof fpCanvas === 'undefined' || !fpCanvas.parentNode) return;
    overlay = document.createElement('canvas');
    overlay.id = 'magicSightCanvas';
    overlay.width = fpCanvas.width;
    overlay.height = fpCanvas.height;
    overlay.setAttribute('aria-hidden', 'true');
    fpCanvas.parentNode.insertBefore(overlay, fpCanvas.nextSibling);
    ctx = overlay.getContext('2d');
  }
  function paint() {
    ensureOverlay();
    if (!ctx) return 0;
    if (overlay.width !== fpCanvas.width || overlay.height !== fpCanvas.height) { overlay.width = fpCanvas.width; overlay.height = fpCanvas.height; }
    const n = drawOn(ctx, overlay.width, overlay.height, clock());
    if (!isActive() && !hasFound() && timer !== null) { clearInterval(timer); timer = null; }
    return n;
  }
  function start() {
    ensureOverlay();
    if (timer === null) timer = setInterval(paint, FRAME_MS);
    paint();
  }

  return { hasHidden, DURATION_STEPS, FADE_STEPS, cast, stop, isActive, strength, stepsUsed, hiddenDoors, isHiddenCell, isFoundCell, hasFound, hasTrapSparkles, refresh, beginFrame, addAnchor, addTrapAnchor, trapSparklesOf, burst, burstAge, burstSparklesOf, BURST_MS, drawTraps, anchorCount, sparklesOf, drawOn, paint,
    setClock: fn => { clock = fn; } };
})();
