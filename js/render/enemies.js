/**
 * js/render/enemies.js
 * Desenho dos inimigos na visão em primeira pessoa: sprites em pé, no centro da casa, do tamanho certo para a distância
 * (perspectiva do jogo), escurecidos com a distância como as paredes, com uma sombra no chão.
 * As folhas de sprites vêm de EnemyCatalog; se uma imagem ainda não carregou (ou falta), desenha um contorno simples.
 * drawEnemyIn3D é chamada por renderFirstPerson, de trás para a frente, junto com os itens do chão.
 */
const ENEMY_SHEETS = {};
const ENEMY_SMOOTHING = false;   // true se a SUA arte de inimigo não for pixel art (suaviza ao ampliar)
let enemyScratch = null;
let enemyScratchCtx = null;

function getEnemySheet(file) {
  let entry = ENEMY_SHEETS[file];
  if (!entry) {
    entry = { state: 'loading', img: new Image() };
    entry.img.onload = () => { entry.state = 'ok'; if (typeof renderFirstPerson === 'function') renderFirstPerson(); };
    entry.img.onerror = () => { entry.state = 'missing'; };
    entry.img.src = file;
    ENEMY_SHEETS[file] = entry;
  }
  return entry;
}

function ensureEnemyScratch() {
  if (enemyScratch || typeof document === 'undefined') return;
  enemyScratch = document.createElement('canvas');
  enemyScratch.width = EnemyCatalog.FRAME;
  enemyScratch.height = EnemyCatalog.FRAME;
  enemyScratchCtx = enemyScratch.getContext('2d');
}

// Posições dentro da casa (dx: lado, em casas; dz: profundidade, 0 = perto de quem olha, 1 = fundo da casa).
// Sozinho, o inimigo fica no centro; em grupo, ocupa uma das 4 posições. A fileira da frente fica nos lados e a de trás aparece
// no vão entre os da frente (a perspectiva aproxima o fundo do centro da tela: assim ninguém fica escondido).
const ENEMY_CENTER = { dx: 0, dz: 0.5 };
const ENEMY_SLOTS = [{ dx: -0.36, dz: 0.18 }, { dx: 0.36, dz: 0.18 }, { dx: -0.17, dz: 0.86 }, { dx: 0.17, dz: 0.86 }];
const ENEMY_GROUP_SCALE = 0.74;   // em grupo os inimigos ficam um pouco menores, para caberem lado a lado
const ENEMY_POSITIONS = { center: ENEMY_CENTER, slots: ENEMY_SLOTS };
function enemyPlace(enemy) {
  return Enemies.count(enemy.x, enemy.y) > 1 ? ENEMY_SLOTS[enemy.slot] || ENEMY_CENTER : ENEMY_CENTER;
}

// Tamanho e posição do quadro do inimigo na tela, para a casa (rx, rz) e a posição "pos": o pé fica no chão.
function enemyScreenRect(rx, rz, type, W, H, pos, grouped) {
  const p = pos || ENEMY_CENTER;
  const k = grouped ? ENEMY_GROUP_SCALE : 1;
  const foot = projectPoint(rx + p.dx, 0.5, rz + p.dz, W, H);
  const top = projectPoint(rx + p.dx, 0.5 - type.scale * k, rz + p.dz, W, H);
  const size = Math.max(4, foot.sy - top.sy);
  return { cx: foot.sx, footY: foot.sy, frameH: size, frameW: size };
}

function drawEnemyIn3D(rx, rz, enemy, W, H) {
  const type = EnemyCatalog.get(enemy.typeId);
  if (!type || rz < 1) return;   // inimigo só aparece à frente (a casa do jogador não)
  const pos = enemyPlace(enemy);
  const r = enemyScreenRect(rx, rz, type, W, H, pos, pos !== ENEMY_CENTER);
  const euclid = Math.sqrt((rz + pos.dz) * (rz + pos.dz) + (rx + pos.dx) * (rx + pos.dx) * 0.45);
  const shade = Math.max(0.2, Math.min(1, 1.08 - euclid * 0.11));

  // sombra no chão
  fpCtx.save();
  fpCtx.fillStyle = 'rgba(0, 0, 0, ' + (0.42 * shade).toFixed(3) + ')';
  fpCtx.beginPath();
  fpCtx.ellipse(r.cx, r.footY, r.frameW * 0.30, r.frameW * 0.075, 0, 0, Math.PI * 2);
  fpCtx.fill();
  fpCtx.restore();

  const anim = enemy.state === 'attack' ? type.attack : type.idle;
  const sheet = getEnemySheet(anim.file);
  const ready = sheet.state === 'ok' && sheet.img.complete && (sheet.img.naturalWidth > 0 || sheet.img.width > 0);
  if (!ready || renderMode === 'wireframe') {
    fpCtx.strokeStyle = 'rgba(240, 120, 120, 0.8)';
    fpCtx.lineWidth = 1.5;
    fpCtx.strokeRect(r.cx - r.frameW * 0.2, r.footY - r.frameH * 0.7, r.frameW * 0.4, r.frameH * 0.7);
    return;
  }
  ensureEnemyScratch();
  const F = EnemyCatalog.FRAME;
  const frame = Enemies.frameOf(enemy);
  const dx = r.cx - r.frameW / 2;
  const dy = r.footY - r.frameH + r.frameH * (1 / F);   // o pé encosta na base do quadro (1 px de folga)
  // escurece com a distância na área do sprite (sem borrar a transparência): "source-atop" numa tela de rascunho
  if (enemyScratchCtx) {
    const g = enemyScratchCtx;
    g.save();
    g.clearRect(0, 0, F, F);
    g.imageSmoothingEnabled = false;
    g.globalCompositeOperation = 'source-over';
    g.drawImage(sheet.img, frame * F, 0, F, F, 0, 0, F, F);
    g.globalCompositeOperation = 'source-atop';
    const dark = Math.max(0, Math.min(0.78, 1 - shade));
    if (dark > 0.01) { g.fillStyle = 'rgba(4, 7, 12, ' + dark.toFixed(3) + ')'; g.fillRect(0, 0, F, F); }
    g.restore();
    fpCtx.save();
    fpCtx.imageSmoothingEnabled = ENEMY_SMOOTHING;
    fpCtx.drawImage(enemyScratch, 0, 0, F, F, dx, dy, r.frameW, r.frameH);
    fpCtx.restore();
  }
}

// Pede ao navegador as folhas de sprites dos inimigos presentes (evita aparecer vazio no primeiro quadro).
function preloadEnemySheets() {
  for (const e of Enemies.all()) {
    const t = EnemyCatalog.get(e.typeId);
    if (t) { getEnemySheet(t.idle.file); getEnemySheet(t.attack.file); }
  }
}
