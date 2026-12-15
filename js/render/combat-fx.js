/**
 * js/render/combat-fx.js
 * Efeitos de combate desenhados sobre a visão da masmorra, numa camada própria (não captura o mouse):
 *   'blood'  sangue jorrando na diagonal: ataque bem-sucedido
 *   'wind'   vento passando na diagonal: ataque que errou
 *   'venom'  explosão de gosma verde: mordida que envenenou
 *   'arcane' dardos de energia | 'fire' bola de fogo e explosão | 'ice' estilhaços de gelo | 'lightning' raio do alto | 'holy' coluna de luz
 *   (efeitos mágicos: saem de baixo, do centro da equipe, e atingem cada ponto em opts.targets = [{ x, y }] (0 a 1 da tela); opts.big = área)
 * CombatFx.play(kind, { from: 'enemy' | 'party', ox, oy }):
 *   from 'enemy' (padrão): o inimigo atacou a equipe; o efeito cruza a tela inteira, do alto à esquerda para baixo à direita.
 *   from 'party': a equipe atacou; o efeito sai do ponto (ox, oy) (0 a 1 da tela; padrão o centro) e segue a diagonal oposta.
 * Os efeitos que têm arte pronta (SHEETS: uma fileira de quadros em assets/fx/<id>.png, feita por tools/montar_efeito.py) tocam a animação
 * em pixel art; sem a imagem (ainda carregando ou ausente) cai no efeito desenhado por código (partículas e riscos), leve e ajustável nas constantes abaixo.
 * drawOn(contexto, largura, altura, efeito, tempo) não depende do DOM, para poder ser testado.
 */
const CombatFx = (function () {
  const DURATION = { blood: 900, venom: 1000, wind: 650, guillotine: 1200, dart: 900, arcane: 850, fire: 1000, ice: 900, lightning: 750, holy: 950 };
  // Efeitos com arte: fileira de "frames" quadros de w x h; "scale" é o aumento na tela (inteiro, pixel art sem suavizar):
  // atacado pelo inimigo (cruza a tela) e atacando (menor, centrado no ponto do inimigo, espelhado na diagonal oposta).
  const SHEETS = {
    blood: { file: 'assets/fx/blood.png', w: 140, h: 150, frames: 10, scale: { enemy: 4, party: 3 } },
    venom: { file: 'assets/fx/venom.png', w: 140, h: 150, frames: 10, scale: { enemy: 4, party: 3 } },
    // guilhotina (armadilha): a grade tem 10 quadros, mas o 10º (lâmina parada) não é usado; a lâmina some aos poucos no fim (fade)
    guillotine: { file: 'assets/fx/guillotine.png', w: 150, h: 150, frames: 9, fade: 0.3, scale: { enemy: 4, party: 4 } },
    // dardos (armadilha): ocupa a tela toda ("cover": a largura da visão; o que passa em cima e embaixo é cortado), dardos vindos do fundo até a câmera
    dart: { file: 'assets/fx/dart.png', w: 150, h: 150, frames: 10, cover: true, scale: { enemy: 4, party: 4 } },
    // magias: a arte cai sobre cada inimigo atingido (spell), sem espelhar; a de brilho (fundo preto) soma luz (additive)
    arcane: { file: 'assets/fx/arcane.png', w: 140, h: 150, frames: 10, spell: true, additive: true, scale: { enemy: 3, party: 3, big: 4 } },
    fire: { file: 'assets/fx/fire.png', w: 140, h: 150, frames: 10, spell: true, scale: { enemy: 3, party: 3, big: 4 } },
    ice: { file: 'assets/fx/ice.png', w: 150, h: 150, frames: 10, spell: true, scale: { enemy: 3, party: 3, big: 4 } },
    // raio: o relâmpago cai do alto e o ponto de impacto está em ~80% da altura do quadro (anchor): é ali que fica o inimigo; o brilho soma luz
    lightning: { file: 'assets/fx/lightning.png', w: 150, h: 150, frames: 10, spell: true, additive: true, anchor: { x: 0.5, y: 0.8 }, scale: { enemy: 3, party: 3, big: 3 } },
    // luz: coluna de luz que desce do alto; o anel do impacto está em ~70% da altura do quadro (anchor)
    holy: { file: 'assets/fx/holy.png', w: 150, h: 150, frames: 10, spell: true, additive: true, anchor: { x: 0.5, y: 0.7 }, scale: { enemy: 3, party: 3, big: 3 } },
    wind:  { file: 'assets/fx/wind.png',  w: 140, h: 150, frames: 10, scale: { enemy: 4, party: 3 } },
  };
  const sheets = {};               // kind -> { state: 'loading' | 'ready' | 'error', img }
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


  // Gosma verde: a mordida que envenena. Um clarão verde, um estouro de grumos que se espalha em todas as direções e escorre.
  function drawVenom(c, W, H, fx, t) {
    const ox = fx.from === 'party' ? (fx.ox === undefined ? 0.5 : fx.ox) * W : 0.5 * W;
    const oy = fx.from === 'party' ? (fx.oy === undefined ? 0.5 : fx.oy) * H : 0.5 * H;
    const T = t * (DURATION.venom / 1000);
    c.save();
    if (t < 0.35) { const k = 1 - t / 0.35; tint(c, W, H, '40, 200, 50', 0.28 * k); glow(c, ox, oy, 0.38 * W * (0.4 + 0.6 * easeOut(t / 0.2 > 1 ? 1 : t / 0.2)), '120, 255, 90', 0.8 * k); }
    for (let i = 0; i < 46; i++) {
      const life = 0.55 + 0.4 * rnd(fx.seed, i * 5 + 1);
      const age = T - rnd(fx.seed, i * 5 + 2) * 0.06;
      if (age < 0 || age > life) continue;
      const ang = rnd(fx.seed, i * 5 + 3) * Math.PI * 2;
      const speed = (0.35 + 0.9 * rnd(fx.seed, i * 5 + 4)) * W;
      const x = ox + Math.cos(ang) * speed * Math.min(age, 0.45);
      const y = oy + Math.sin(ang) * speed * Math.min(age, 0.45) + 0.5 * 0.7 * H * age * age;     // depois do estouro, a gosma escorre
      const fade = 1 - age / life;
      const size = (6 + 16 * rnd(fx.seed, i * 5 + 5)) * (0.5 + 0.5 * fade);
      const shade = rnd(fx.seed, i * 5 + 4);
      c.fillStyle = 'rgba(' + Math.round(50 + 60 * shade) + ', ' + Math.round(170 + 70 * shade) + ', ' + Math.round(30 + 30 * shade) + ', ' + (0.88 * fade).toFixed(3) + ')';
      c.beginPath(); c.ellipse(x, y, size, size * (0.7 + 0.4 * shade), ang, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(210, 255, 180, ' + (0.5 * fade).toFixed(3) + ')';                         // brilho úmido
      c.beginPath(); c.arc(x - size * 0.3, y - size * 0.3, size * 0.25, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // --- Arte em quadros ------------------------------------------------------------------------------------------------------------
  function loadSheets() {
    if (typeof Image === 'undefined') return;
    Object.keys(SHEETS).forEach(kind => {
      if (sheets[kind]) return;
      const entry = sheets[kind] = { state: 'loading', img: new Image() };
      entry.img.onload = () => { entry.state = 'ready'; };
      entry.img.onerror = () => { entry.state = 'error'; };
      entry.img.src = SHEETS[kind].file;
    });
  }
  function sheetReady(kind) { return Boolean(SHEETS[kind] && sheets[kind] && sheets[kind].state === 'ready'); }
  function drawSheet(c, W, H, fx, t) {
    const sh = SHEETS[fx.kind];
    const i = Math.min(sh.frames - 1, Math.floor(t * sh.frames));
    const party = fx.from === 'party';
    // magias ("spell"): uma cópia em CADA inimigo atingido, sem espelhar; "big" (área) usa scale.big; "additive": brilho que soma luz
    const k = sh.cover ? W / sh.w : (sh.spell && fx.big && sh.scale.big ? sh.scale.big : (party ? sh.scale.party : sh.scale.enemy));
    const pts = sh.spell ? pointsOf(fx, W, H) : [party && !sh.cover ? pointsOf(fx, W, H)[0] : { x: W / 2, y: H / 2 }];
    const dw = Math.round(sh.w * k), dh = Math.round(sh.h * k);
    c.save();
    c.imageSmoothingEnabled = false;
    if (sh.fade && t > 1 - sh.fade) c.globalAlpha = Math.max(0, (1 - t) / sh.fade);
    if (sh.additive) c.globalCompositeOperation = 'lighter';
    pts.forEach(p => {
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      if (party && !sh.cover && !sh.spell) c.scale(-1, 1);
      c.drawImage(sheets[fx.kind].img, i * sh.w, 0, sh.w, sh.h, -Math.round(dw * (sh.anchor ? sh.anchor.x : 0.5)), -Math.round(dh * (sh.anchor ? sh.anchor.y : 0.5)), dw, dh);
      c.restore();
    });
    c.restore();
  }

  // --- Efeitos mágicos -------------------------------------------------------------------------------------------------------------
  function pointsOf(fx, W, H) {
    const list = (fx.targets && fx.targets.length ? fx.targets : [{ x: fx.ox === undefined ? 0.5 : fx.ox, y: fx.oy === undefined ? 0.5 : fx.oy }]);
    return list.map(p => ({ x: p.x * W, y: p.y * H }));
  }
  function glow(c, x, y, r, rgb, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ', ' + a.toFixed(3) + ')');
    g.addColorStop(0.4, 'rgba(' + rgb + ', ' + (a * 0.55).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ', 0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  function tint(c, W, H, rgb, a) { if (a > 0.01) { c.fillStyle = 'rgba(' + rgb + ', ' + a.toFixed(3) + ')'; c.fillRect(0, 0, W, H); } }
  // Posição do projétil (origem embaixo, no centro) até o alvo, com uma curva suave.
  function flight(W, H, p, k, bend) {
    const sx = 0.5 * W, sy = 0.98 * H;
    const e = easeOut(k);
    return { x: sx + (p.x - sx) * e + Math.sin(k * Math.PI) * bend * W, y: sy + (p.y - sy) * e };
  }

  function drawArcane(c, W, H, fx, t) {
    const pts = pointsOf(fx, W, H);
    c.save();
    const darts = pts.length === 1 ? 3 : 1;
    pts.forEach((p, pi) => {
      for (let d = 0; d < darts; d++) {
        const delay = d * 0.09 + pi * 0.04;
        const k = (t - delay) / 0.4;
        const bend = (d - (darts - 1) / 2) * 0.12;
        if (k > 0 && k < 1) {
          for (let tr = 0; tr < 7; tr++) {            // rastro
            const q = flight(W, H, p, Math.max(0, k - tr * 0.045), bend);
            glow(c, q.x, q.y, 14 - tr * 1.5, '170, 130, 255', 0.5 - tr * 0.06);
          }
          const q = flight(W, H, p, k, bend);
          glow(c, q.x, q.y, 20, '235, 220, 255', 0.95);
        } else if (k >= 1) {
          const age = (t - delay - 0.4) / 0.45;      // faíscas da chegada
          if (age < 1) {
            glow(c, p.x, p.y, 40 * (1 - age) + 10, '190, 150, 255', 0.7 * (1 - age));
            for (let i = 0; i < 10; i++) {
              const a = rnd(fx.seed, d * 31 + pi * 7 + i) * Math.PI * 2, r = (14 + 46 * rnd(fx.seed, d * 31 + pi * 7 + i + 99)) * easeOut(age);
              glow(c, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 5, '230, 210, 255', 0.9 * (1 - age));
            }
          }
        }
      }
    });
    c.restore();
  }

  function drawFire(c, W, H, fx, t) {
    const pts = pointsOf(fx, W, H);
    const R = (fx.big ? 0.16 : 0.09) * W;
    c.save();
    pts.forEach((p, pi) => {
      const k = t / 0.32;
      if (k < 1) {
        for (let tr = 0; tr < 8; tr++) {
          const q = flight(W, H, p, Math.max(0, k - tr * 0.05), 0);
          glow(c, q.x, q.y, 22 - tr * 2, '255, 140, 30', 0.55 - tr * 0.05);
        }
        const q = flight(W, H, p, k, 0);
        glow(c, q.x, q.y, 30, '255, 235, 150', 1);
      } else {
        const age = (t - 0.32) / 0.68;
        const grow = easeOut(Math.min(1, age / 0.5));
        glow(c, p.x, p.y, R * (0.4 + grow), '255, 110, 20', 0.95 * (1 - age));
        glow(c, p.x, p.y, R * 0.6 * (0.5 + grow), '255, 240, 170', 0.9 * (1 - age));
        for (let i = 0; i < (fx.big ? 34 : 18); i++) {       // brasas subindo
          const a = rnd(fx.seed, i + pi * 50) * Math.PI * 2, sp = (0.4 + rnd(fx.seed, i + pi * 50 + 77)) * R;
          const x = p.x + Math.cos(a) * sp * easeOut(age), y = p.y + Math.sin(a) * sp * easeOut(age) - age * 0.18 * H;
          glow(c, x, y, 6 + 6 * rnd(fx.seed, i + 5), '255, 170, 50', 0.85 * (1 - age));
        }
      }
    });
    tint(c, W, H, '255, 120, 20', t > 0.3 ? 0.28 * Math.max(0, 1 - (t - 0.3) / 0.35) : 0);
    c.restore();
  }

  function drawIce(c, W, H, fx, t) {
    const pts = pointsOf(fx, W, H);
    const R = (fx.big ? 0.15 : 0.085) * W;
    c.save();
    pts.forEach((p, pi) => {
      const k = t / 0.3;
      if (k < 1) {
        const q = flight(W, H, p, k, 0), q0 = flight(W, H, p, Math.max(0, k - 0.12), 0);
        c.strokeStyle = 'rgba(200, 245, 255, 0.9)'; c.lineWidth = 8; c.lineCap = 'round';
        c.beginPath(); c.moveTo(q0.x, q0.y); c.lineTo(q.x, q.y); c.stroke();
        glow(c, q.x, q.y, 22, '170, 235, 255', 0.9);
      } else {
        const age = (t - 0.3) / 0.7;
        glow(c, p.x, p.y, R * (0.5 + easeOut(Math.min(1, age / 0.4))), '150, 225, 255', 0.8 * (1 - age));
        const n = fx.big ? 16 : 10;
        for (let i = 0; i < n; i++) {                           // estilhaços em estrela
          const a = (i / n) * Math.PI * 2 + rnd(fx.seed, i + pi * 40) * 0.3;
          const len = R * (0.7 + 0.8 * rnd(fx.seed, i + pi * 40 + 9)) * easeOut(Math.min(1, age / 0.5));
          c.fillStyle = 'rgba(225, 250, 255, ' + (0.9 * (1 - age)).toFixed(3) + ')';
          c.beginPath();
          c.moveTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
          c.lineTo(p.x + Math.cos(a + 0.12) * len * 0.35, p.y + Math.sin(a + 0.12) * len * 0.35);
          c.lineTo(p.x + Math.cos(a - 0.12) * len * 0.35, p.y + Math.sin(a - 0.12) * len * 0.35);
          c.closePath(); c.fill();
        }
        for (let i = 0; i < 14; i++) {                          // flocos caindo
          const x = p.x + (rnd(fx.seed, i + 200 + pi) - 0.5) * 2.2 * R, y = p.y - R + age * 1.6 * R + rnd(fx.seed, i + 300) * R * 0.6;
          glow(c, x, y, 4, '235, 250, 255', 0.8 * (1 - age));
        }
      }
    });
    tint(c, W, H, '120, 210, 255', t > 0.28 ? 0.22 * Math.max(0, 1 - (t - 0.28) / 0.4) : 0);
    c.restore();
  }

  function zigzag(fx, i, x0, y0, x1, y1, W) {
    const pts = [{ x: x0, y: y0 }]; const n = 9;
    for (let k = 1; k < n; k++) {
      const f = k / n;
      pts.push({ x: x0 + (x1 - x0) * f + (rnd(fx.seed, i * 40 + k) - 0.5) * 0.09 * W, y: y0 + (y1 - y0) * f });
    }
    pts.push({ x: x1, y: y1 });
    return pts;
  }
  function drawLightning(c, W, H, fx, t) {
    const pts = pointsOf(fx, W, H);
    c.save();
    tint(c, W, H, '235, 240, 255', t < 0.2 ? 0.55 * (1 - t / 0.2) : 0);
    if (t < 0.65) {
      const flick = Math.floor(t * 18) % 2 === 0 ? 1 : 0.55;           // pisca
      pts.forEach((p, pi) => {
        const bolt = zigzag(fx, pi + Math.floor(t * 9), p.x + (rnd(fx.seed, pi) - 0.5) * 0.08 * W, 0, p.x, p.y, W);
        for (const [w, col] of [[16, 'rgba(120, 160, 255, ' + (0.35 * flick) + ')'], [7, 'rgba(180, 210, 255, ' + (0.7 * flick) + ')'], [3, 'rgba(255, 255, 255, ' + flick + ')']]) {
          c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round';
          c.beginPath(); bolt.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke();
        }
        glow(c, p.x, p.y, 0.07 * W, '190, 215, 255', 0.8 * flick);
      });
    }
    if (t > 0.3) pts.forEach(p => { const age = (t - 0.3) / 0.7; for (let i = 0; i < 8; i++) { const a = rnd(fx.seed, i + 400) * Math.PI * 2, r = 50 * easeOut(age); glow(c, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 5, '200, 225, 255', 0.8 * (1 - age)); } });
    c.restore();
  }

  function drawHoly(c, W, H, fx, t) {
    const pts = pointsOf(fx, W, H);
    c.save();
    pts.forEach((p, pi) => {
      const open = Math.min(1, t / 0.2), close = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const w = (0.05 + 0.04 * Math.sin(t * 20)) * W * open * close + 6;
      const g = c.createLinearGradient(p.x - w, 0, p.x + w, 0);
      g.addColorStop(0, 'rgba(255, 230, 140, 0)'); g.addColorStop(0.5, 'rgba(255, 250, 220, ' + (0.9 * close).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255, 230, 140, 0)');
      c.fillStyle = g; c.fillRect(p.x - w, 0, w * 2, p.y + 14);
      glow(c, p.x, p.y, 0.09 * W * close + 8, '255, 225, 120', 0.9 * close);
      for (let i = 0; i < 16; i++) {                           // centelhas subindo
        const x = p.x + (rnd(fx.seed, i + pi * 30) - 0.5) * 0.14 * W, y = p.y - ((t * 0.5 + rnd(fx.seed, i + 50)) % 1) * 0.35 * H;
        glow(c, x, y, 4, '255, 245, 190', 0.85 * close);
      }
    });
    tint(c, W, H, '255, 235, 150', t < 0.3 ? 0.22 * (1 - t / 0.3) : 0);
    c.restore();
  }

  // Desenha um efeito no instante "now" (ms). Devolve true enquanto ele não terminou.
  function drawOn(c, W, H, fx, now) {
    const dur = DURATION[fx.kind];
    if (!dur) return false;
    const t = (now - fx.start) / dur;
    if (t < 0 || t >= 1) return false;
    if (sheetReady(fx.kind)) drawSheet(c, W, H, fx, t);
    else if (fx.kind === 'wind') drawWind(c, W, H, fx, t);
    else if (fx.kind === 'blood') drawBlood(c, W, H, fx, t);
    else if (fx.kind === 'venom') drawVenom(c, W, H, fx, t);
    else if (fx.kind === 'arcane') drawArcane(c, W, H, fx, t);
    else if (fx.kind === 'fire') drawFire(c, W, H, fx, t);
    else if (fx.kind === 'ice') drawIce(c, W, H, fx, t);
    else if (fx.kind === 'lightning') drawLightning(c, W, H, fx, t);
    else if (fx.kind === 'holy') drawHoly(c, W, H, fx, t);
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

  // Som de cada efeito (ids do catálogo js/core/sfx-catalog.js): o sangue e o vento dependem de quem atacou.
  const SOUND = { blood: { party: 'impact_on_enemy', enemy: 'impact_on_party' }, wind: { party: 'miss_by_party', enemy: 'miss_by_enemy' }, venom: 'venom_splash',
    arcane: 'spell_arcane', fire: 'spell_fire', ice: 'spell_ice', lightning: 'spell_lightning', holy: 'spell_holy' };
  function play(kind, opts) {
    if (!DURATION[kind]) return null;
    const snd = SOUND[kind];
    if (snd && typeof Sfx !== 'undefined') Sfx.play(typeof snd === 'string' ? snd : snd[opts && opts.from === 'party' ? 'party' : 'enemy']);
    const o = opts || {};
    const fx = { kind, start: clock(), from: o.from === 'party' ? 'party' : 'enemy', ox: o.ox, oy: o.oy, targets: o.targets || null, big: Boolean(o.big), seed: seedCounter++ };
    active.push(fx);
    schedule();
    return fx;
  }
  function stop() {
    active = [];
    if (raf !== null) { if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf); raf = null; }
    if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
  }

  loadSheets();

  return { DURATION, SHEETS, play, stop, drawOn, frame, activeCount: () => active.length, setClock: fn => { clock = fn; },
    sheetReady, setSheetState: (kind, state) => { if (!sheets[kind]) sheets[kind] = { state, img: {} }; else sheets[kind].state = state; } };
})();
