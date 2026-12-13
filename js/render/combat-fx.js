/**
 * js/render/combat-fx.js
 * Efeitos de combate desenhados sobre a visão da masmorra, numa camada própria (não captura o mouse):
 *   'blood'  sangue jorrando na diagonal: ataque bem-sucedido
 *   'wind'   vento passando na diagonal: ataque que errou
 * (Etapa seguinte: efeitos mágicos: bola de fogo, dardo mágico, bola de gelo, raio...)
 * CombatFx.play(kind, { from: 'enemy' | 'party', ox, oy }):
 *   from 'enemy' (padrão): o inimigo atacou a equipe; o efeito cruza a tela inteira, do alto à esquerda para baixo à direita.
 *   from 'party': a equipe atacou; o efeito sai do ponto (ox, oy) (0 a 1 da tela; padrão o centro) e segue a diagonal oposta.
 * Tudo é desenhado por código (partículas e riscos), sem imagens: leve e fácil de ajustar nas constantes abaixo.
 * drawOn(contexto, largura, altura, efeito, tempo) não depende do DOM, para poder ser testado.
 */
const CombatFx = (function () {
  const DURATION = { blood: 900, wind: 650 };
  const BLOOD_PARTICLES = 90;
  const WIND_STREAKS = 10;

  let overlay = null;
  let ctx = null;
  let raf = null;
  let active = [];                 // efeitos em andamento: { kind, start, from, ox, oy, seed }
  let clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let seedCounter = 1;

  // Número pseudoaleatório fixo (0 a 1): o mesmo efeito sempre se desenha igual no mesmo instante.
  function rnd(seed, i) {
    let h = (seed * 374761393 + i * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const easeOut = t => 1 - (1 - t) * (1 - t);

  // Direção da diagonal: +1 = do alto-esquerdo para o baixo-direito; -1 = o oposto (ataque da equipe).
  function dirOf(fx) { return fx.from === 'party' ? -1 : 1; }

  function drawWind(c, W, H, fx, t) {
    const dir = dirOf(fx);
    const alphaBase = 1 - Math.pow(t, 2);
    c.save();
    c.lineCap = 'round';
    for (let i = 0; i < WIND_STREAKS; i++) {
      const delay = rnd(fx.seed, i * 5 + 1) * 0.3;
      const local = clamp01((t - delay) / (1 - delay));
      if (local <= 0 || local >= 1) continue;
      // cada risco é uma curva suave que desliza pela diagonal, afinando nas pontas
      const lane = (i + 0.5) / WIND_STREAKS;                       // posição da faixa, de um canto ao outro
      const len = (0.38 + 0.3 * rnd(fx.seed, i * 5 + 2)) * W;     // comprimento do risco
      const move = easeOut(local);
      const perpX = -0.62, perpY = 0.78 * dir;                     // perpendicular à diagonal: espalha as faixas
      const px = (dir > 0 ? -0.15 : 1.15) * W + dir * move * 1.3 * W + perpX * (lane - 0.5) * 0.9 * W;
      const py = -0.15 * H + move * 1.3 * H + perpY * (lane - 0.5) * 0.9 * W;
      const dx = dir * len * 0.82, dy = len * 0.55;
      const a = Math.min(0.95, alphaBase * (0.55 + 0.4 * rnd(fx.seed, i * 5 + 3)) * Math.pow(Math.sin(local * Math.PI), 0.6));
      const wob = (rnd(fx.seed, i * 5 + 4) - 0.5) * 0.08 * H;
      c.strokeStyle = 'rgba(225, 240, 255, ' + a.toFixed(3) + ')';
      c.lineWidth = 2.5 + 5 * rnd(fx.seed, i * 5 + 5);
      c.beginPath();
      c.moveTo(px - dx / 2, py - dy / 2);
      c.quadraticCurveTo(px + wob, py + wob * 0.4, px + dx / 2, py + dy / 2);
      c.stroke();
    }
    c.restore();
  }

  function drawBlood(c, W, H, fx, t) {
    const dir = dirOf(fx);
    // origem do jorro: no canto de onde veio o golpe (inimigo) ou no ponto atingido (equipe)
    const ox = fx.from === 'party' ? (fx.ox === undefined ? 0.5 : fx.ox) * W : 0.14 * W;
    const oy = fx.from === 'party' ? (fx.oy === undefined ? 0.5 : fx.oy) * H : 0.16 * H;
    c.save();
    // clarão do golpe: um corte diagonal branco-avermelhado nos primeiros instantes
    if (t < 0.3) {
      const k = 1 - t / 0.3;
      c.strokeStyle = 'rgba(255, 235, 225, ' + (0.85 * k).toFixed(3) + ')';
      c.lineWidth = 5 + 14 * k;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(ox - dir * 0.05 * W, oy - 0.05 * H);
      c.lineTo(ox + dir * 0.55 * W * easeOut(Math.min(1, t / 0.1)), oy + 0.62 * H * easeOut(Math.min(1, t / 0.1)));
      c.stroke();
      c.fillStyle = 'rgba(160, 0, 0, ' + (0.24 * k).toFixed(3) + ')';   // e um rubor vermelho em toda a tela
      c.fillRect(0, 0, W, H);
    }
    // jorro: gotas lançadas ao longo da diagonal, com gravidade
    const T = t * (DURATION.blood / 1000);                               // segundos desde o início
    for (let i = 0; i < BLOOD_PARTICLES; i++) {
      const born = rnd(fx.seed, i * 7 + 1) * 0.10;
      const life = 0.5 + 0.35 * rnd(fx.seed, i * 7 + 2);
      const age = T - born;
      if (age < 0 || age > life) continue;
      const speed = (0.9 + 1.5 * rnd(fx.seed, i * 7 + 3)) * W;           // px/s
      const spread = (rnd(fx.seed, i * 7 + 4) - 0.5) * 0.9;               // abre o leque em volta da diagonal
      const ang = Math.atan2(0.62, dir * 0.78) + spread * 0.7;
      const x = ox + Math.cos(ang) * speed * age;
      const y = oy + Math.sin(ang) * speed * age + 0.5 * 0.9 * H * age * age;   // cai com a gravidade
      const fade = 1 - age / life;
      const size = (4 + 10 * rnd(fx.seed, i * 7 + 5)) * (0.5 + 0.5 * fade);
      const shade = rnd(fx.seed, i * 7 + 6);
      c.fillStyle = 'rgba(' + Math.round(130 + 90 * shade) + ', ' + Math.round(8 + 12 * shade) + ', ' + Math.round(10 + 10 * shade) + ', ' + (0.9 * fade).toFixed(3) + ')';
      c.beginPath();
      c.ellipse(x, y, size, size * (0.6 + 0.5 * rnd(fx.seed, i * 7 + 7)), ang, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // Desenha um efeito no instante "now" (ms). Devolve true enquanto ele não terminou.
  function drawOn(c, W, H, fx, now) {
    const dur = DURATION[fx.kind];
    if (!dur) return false;
    const t = (now - fx.start) / dur;
    if (t < 0 || t >= 1) return false;
    if (fx.kind === 'wind') drawWind(c, W, H, fx, t);
    else if (fx.kind === 'blood') drawBlood(c, W, H, fx, t);
    return true;
  }

  function ensureOverlay() {
    if (overlay || typeof document === 'undefined' || typeof fpCanvas === 'undefined' || !fpCanvas.parentNode) return;
    overlay = document.createElement('canvas');
    overlay.id = 'combatFxCanvas';
    overlay.width = fpCanvas.width;
    overlay.height = fpCanvas.height;
    overlay.setAttribute('aria-hidden', 'true');
    fpCanvas.parentNode.insertBefore(overlay, fpCanvas.nextSibling);
    ctx = overlay.getContext('2d');
  }
  function frame() {
    raf = null;
    const now = clock();
    ensureOverlay();
    if (ctx) {
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      active = active.filter(fx => drawOn(ctx, overlay.width, overlay.height, fx, now));
    } else {
      active = active.filter(fx => now - fx.start < (DURATION[fx.kind] || 0));
    }
    if (active.length > 0) schedule();
  }
  function schedule() {
    if (raf !== null) return;
    raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(frame) : setTimeout(frame, 33);
  }

  function play(kind, opts) {
    if (!DURATION[kind]) return null;
    const o = opts || {};
    const fx = { kind, start: clock(), from: o.from === 'party' ? 'party' : 'enemy', ox: o.ox, oy: o.oy, seed: seedCounter++ };
    active.push(fx);
    schedule();
    return fx;
  }
  function stop() {
    active = [];
    if (raf !== null) { if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf); raf = null; }
    if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
  }

  return { DURATION, play, stop, drawOn, frame, activeCount: () => active.length, setClock: fn => { clock = fn; } };
})();
