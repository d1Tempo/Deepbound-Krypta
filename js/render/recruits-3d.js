/**
 * js/render/recruits-3d.js
 * Desenho do recruta que espera no corredor: uma figura em pé no centro da casa, do tamanho certo para a distância, escurecida como as paredes,
 * com sombra no chão. A arte é UMA imagem 128 x 128 com fundo transparente (assets/recruits/<key>.png, os pés perto do fundo, como os
 * inimigos); enquanto ela não existe, desenha uma figura provisória de capa escura com o retrato no lugar do rosto. Um brilho dourado
 * suave pulsa em volta dele para chamar a atenção. Clicar nele (a uma casa ou menos) começa a conversa.
 * drawRecruitIn3D é chamada por renderFirstPerson. Depende de projectPoint, fpCtx, interactiveHitboxes, Recruits.
 */
const RECRUIT_SHEETS = {};
const RECRUIT_SCALE = 1.0;     // altura do quadro em alturas de parede (como o goblin)
const RECRUIT_GROUND = 0.92;   // onde os pés tocam o chão dentro do quadro
const RECRUIT_FIGURE = { w: 0.46, h: 0.7 };

function getRecruitImage(src) {
  let e = RECRUIT_SHEETS[src];
  if (!e) {
    e = { state: 'loading', img: new Image() };
    e.img.onload = () => { e.state = 'ok'; if (typeof renderFirstPerson === 'function') renderFirstPerson(); };
    e.img.onerror = () => { e.state = 'missing'; };
    e.img.src = src;
    RECRUIT_SHEETS[src] = e;
  }
  return e;
}
function imgReady(e) { return e.state === 'ok' && e.img.complete && (e.img.naturalWidth > 0 || e.img.width > 0); }

function drawRecruitIn3D(rx, rz, rec, W, H) {
  if (rz < 1) return;
  const foot = projectPoint(rx, 0.5, rz + 0.5, W, H);
  const top = projectPoint(rx, 0.5 - RECRUIT_SCALE, rz + 0.5, W, H);
  const size = Math.max(4, foot.sy - top.sy);
  const cx = foot.sx, footY = foot.sy;
  const euclid = Math.sqrt((rz + 0.5) * (rz + 0.5) + rx * rx * 0.45);
  const shade = Math.max(0.2, Math.min(1, 1.08 - euclid * 0.11));
  const figW = size * RECRUIT_FIGURE.w, figH = size * RECRUIT_FIGURE.h;
  const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 420);

  fpCtx.save();
  // brilho dourado suave no chão, em volta dos pés
  const glow = fpCtx.createRadialGradient(cx, footY, 1, cx, footY, figW * 0.9);
  glow.addColorStop(0, 'rgba(255, 214, 90, ' + (0.22 + 0.18 * pulse).toFixed(3) + ')');
  glow.addColorStop(1, 'rgba(255, 214, 90, 0)');
  fpCtx.fillStyle = glow;
  fpCtx.beginPath(); fpCtx.ellipse(cx, footY, figW * 0.9, figW * 0.26, 0, 0, Math.PI * 2); fpCtx.fill();
  // sombra
  fpCtx.fillStyle = 'rgba(0, 0, 0, ' + (0.42 * shade).toFixed(3) + ')';
  fpCtx.beginPath(); fpCtx.ellipse(cx, footY, size * 0.22, size * 0.058, 0, 0, Math.PI * 2); fpCtx.fill();
  fpCtx.restore();

  const art = getRecruitImage('assets/recruits/' + rec.key + '.png');
  if (imgReady(art) && renderMode !== 'wireframe') {
    const F = 128;
    const g = recruitScratch(F);
    if (g) {
      g.clearRect(0, 0, F, F);
      g.imageSmoothingEnabled = false;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(art.img, 0, 0, F, F);
      g.globalCompositeOperation = 'source-atop';
      const dark = Math.max(0, Math.min(0.78, 1 - shade));
      if (dark > 0.01) { g.fillStyle = 'rgba(4, 7, 12, ' + dark.toFixed(3) + ')'; g.fillRect(0, 0, F, F); }
      fpCtx.save();
      fpCtx.imageSmoothingEnabled = false;
      fpCtx.drawImage(recruitScratchCanvas, 0, 0, F, F, cx - size / 2, footY - size * RECRUIT_GROUND, size, size);
      fpCtx.restore();
    }
  } else {
    drawRecruitPlaceholder(rec, cx, footY, figW, figH, shade);
  }

  // área de clique
  if (typeof interactiveHitboxes !== 'undefined') {
    const x0 = cx - figW / 2, x1 = cx + figW / 2, y0 = footY - figH, y1 = footY;
    interactiveHitboxes.push({ type: 'recruit', id: 'recruit-' + rec.key, recruitObj: rec,
      pts: [{ sx: x0, sy: y0 }, { sx: x1, sy: y0 }, { sx: x1, sy: y1 }, { sx: x0, sy: y1 }] });
  }
}

let recruitScratchCanvas = null, recruitScratchCtx = null;
function recruitScratch(F) {
  if (recruitScratchCtx || typeof document === 'undefined') return recruitScratchCtx;
  recruitScratchCanvas = document.createElement('canvas');
  recruitScratchCanvas.width = F; recruitScratchCanvas.height = F;
  recruitScratchCtx = recruitScratchCanvas.getContext('2d');
  return recruitScratchCtx;
}

// Figura provisória: capa escura em trapézio e o retrato do personagem como rosto.
function drawRecruitPlaceholder(rec, cx, footY, figW, figH, shade) {
  const headR = figH * 0.17;
  const headY = footY - figH + headR;
  fpCtx.save();
  const cloak = Math.round(40 * shade);
  fpCtx.fillStyle = 'rgb(' + cloak + ',' + Math.round(cloak * 0.9) + ',' + Math.round(cloak * 1.3) + ')';
  fpCtx.strokeStyle = 'rgba(255, 214, 90, ' + (0.55 * shade).toFixed(3) + ')';
  fpCtx.lineWidth = Math.max(1, figW * 0.03);
  fpCtx.beginPath();
  fpCtx.moveTo(cx - figW * 0.22, headY + headR * 1.1);
  fpCtx.lineTo(cx + figW * 0.22, headY + headR * 1.1);
  fpCtx.lineTo(cx + figW * 0.5, footY);
  fpCtx.lineTo(cx - figW * 0.5, footY);
  fpCtx.closePath();
  fpCtx.fill(); fpCtx.stroke();
  const face = getRecruitImage(rec.portrait);
  fpCtx.beginPath(); fpCtx.arc(cx, headY, headR, 0, Math.PI * 2); fpCtx.closePath();
  if (imgReady(face)) {
    fpCtx.save();
    fpCtx.clip();
    fpCtx.drawImage(face.img, cx - headR, headY - headR, headR * 2, headR * 2);
    fpCtx.fillStyle = 'rgba(4, 7, 12, ' + Math.max(0, Math.min(0.78, 1 - shade)).toFixed(3) + ')';
    fpCtx.fillRect(cx - headR, headY - headR, headR * 2, headR * 2);
    fpCtx.restore();
  } else {
    fpCtx.fillStyle = '#9a8a70'; fpCtx.fill();
  }
  fpCtx.beginPath(); fpCtx.arc(cx, headY, headR, 0, Math.PI * 2); fpCtx.stroke();
  fpCtx.restore();
}
