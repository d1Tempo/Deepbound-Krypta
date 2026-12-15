/**
 * js/render/enemies.js
 * Desenho dos inimigos na visão em primeira pessoa: sprites em pé, no centro da casa, do tamanho certo para a distância
 * (perspectiva do jogo), escurecidos com a distância como as paredes, com uma sombra no chão.
 * As folhas de sprites vêm de EnemyCatalog; se uma imagem ainda não carregou (ou falta), desenha um contorno simples.
 * drawEnemyIn3D é chamada por renderFirstPerson, de trás para a frente, junto com os itens do chão.
 */
const ENEMY_SHEETS = {};
const STATUS_ICON = { asleep: '💤', stunned: '💫', slowed: '❄️', confused: '❓', weakened: '⬇️' };   // estado de controle sobre o inimigo (js/combat/status.js)
const ENEMY_SMOOTHING = false;   // true se a SUA arte de inimigo não for pixel art (suaviza ao ampliar)
let frameHasEnemy = false;   // verdadeiro se o último quadro desenhado mostrou algum inimigo (renderFirstPerson zera; Enemies.tick só redesenha se há algo a animar)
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
  if (EnemyCatalog.get(enemy.typeId).size >= Enemies.MAX_PER_CELL) return ENEMY_CENTER;
  return Enemies.drawableCount(enemy.x, enemy.y) > 1 ? ENEMY_SLOTS[enemy.slot] || ENEMY_CENTER : ENEMY_CENTER;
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
  frameHasEnemy = true;
  const pos = enemyPlace(enemy);
  const r = enemyScreenRect(rx, rz, type, W, H, pos, pos !== ENEMY_CENTER && type.size < Enemies.MAX_PER_CELL);
  const euclid = Math.sqrt((rz + pos.dz) * (rz + pos.dz) + (rx + pos.dx) * (rx + pos.dx) * 0.45);
  const shade = Math.max(0.2, Math.min(1, 1.08 - euclid * 0.11));

  // sombra no chão (quem está caindo deitado: a sombra se alarga e fica um pouco mais escura, para o corpo não parecer flutuar)
  const dyingNow = Enemies.dyingProgress(enemy);
  const lying = dyingNow !== null && Enemies.deathFrameOf(enemy) !== null;
  const lie = lying ? Math.min(1, Enemies.deathFrameOf(enemy) / 5) : 0;
  fpCtx.save();
  fpCtx.fillStyle = 'rgba(0, 0, 0, ' + ((0.42 + 0.2 * lie) * shade).toFixed(3) + ')';
  fpCtx.beginPath();
  fpCtx.ellipse(r.cx, r.footY - r.frameH * 0.05 * lie, r.frameW * 0.22 * (1 + (type.figure.w > 0.6 ? 0.08 : 0.5) * lie) * (type.figure.w / 0.46), r.frameW * 0.058 * (1 + (type.figure.w > 0.6 ? 0.3 : 0.9) * lie) * (type.figure.w / 0.46), 0, 0, Math.PI * 2);
  fpCtx.fill();
  fpCtx.restore();

  const dying = Enemies.dyingProgress(enemy);            // 0 a 1 enquanto cai; null se está vivo
  const deathFrame = dying === null ? null : Enemies.deathFrameOf(enemy);   // quadro da animação de morte (null: o tipo não tem, usa o efeito de queda)
  const anim = deathFrame !== null ? type.death : (enemy.state === 'attack' ? type.attack : type.idle);
  const sheet = getEnemySheet(anim.file);
  const ready = sheet.state === 'ok' && sheet.img.complete && (sheet.img.naturalWidth > 0 || sheet.img.width > 0);
  const hurt = dying === null && Enemies.isHurt(enemy);
  const shake = hurt ? Math.sin(Date.now() / 22) * r.frameW * 0.025 : 0;   // treme ao ser atingido
  enemy.screen = { x: (r.cx + shake) / W, y: (r.footY - r.frameH * (type.size > 1 ? 0.2 : 0.34)) / H };   // de onde saem o sangue e o vento do golpe da equipe
  const figW = r.frameW * type.figure.w, figH = r.frameH * type.figure.h * (dying === null || deathFrame !== null ? 1 : 1 - 0.55 * dying);

  // marca do alvo escolhido, no chão
  if (dying === null && Enemies.getTarget() === enemy) {
    fpCtx.save();
    fpCtx.strokeStyle = 'rgba(255, 214, 90, 0.9)';
    fpCtx.lineWidth = Math.max(1.5, r.frameW * 0.012);
    fpCtx.beginPath();
    fpCtx.ellipse(r.cx, r.footY, r.frameW * 0.25 * (type.figure.w / 0.46), r.frameW * 0.068 * (type.figure.w / 0.46), 0, 0, Math.PI * 2);
    fpCtx.stroke();
    fpCtx.restore();
  }

  if (!ready || renderMode === 'wireframe') {
    fpCtx.strokeStyle = 'rgba(240, 120, 120, 0.8)';
    fpCtx.lineWidth = 1.5;
    fpCtx.strokeRect(r.cx - figW / 2, r.footY - figH, figW, figH);
  } else {
    ensureEnemyScratch();
    const F = EnemyCatalog.FRAME;
    const frame = deathFrame !== null ? deathFrame : Enemies.frameOf(enemy);
    // escurece com a distância (e fica vermelho ao ser ferido) na área do sprite, sem borrar a transparência: "source-atop" numa tela de rascunho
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
      if (hurt) { g.fillStyle = 'rgba(255, 40, 40, 0.55)'; g.fillRect(0, 0, F, F); }
      g.restore();
      fpCtx.save();
      fpCtx.imageSmoothingEnabled = ENEMY_SMOOTHING;
      if (dying !== null) {                                                      // some aos poucos (com animação de morte: só no fim, depois de ficar no chão)
        const total = EnemyCatalog.dyingTime(type), fade = deathFrame !== null ? EnemyCatalog.DEATH_FADE_MS : total;
        fpCtx.globalAlpha = Math.max(0, Math.min(1, (total - dying * total) / fade));
      }
      const squash = dying === null || deathFrame !== null ? 1 : 1 - 0.55 * dying;   // sem animação de morte, o inimigo derrotado desaba
      const dh = r.frameH * squash;
      if (dying === null && typeof BattleHints !== 'undefined' && BattleHints.recommendedTargetId() === enemy.id) {   // dica de batalha: contorno dourado que pulsa no inimigo recomendado
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 260);
        fpCtx.shadowColor = 'rgba(255, 214, 90, ' + (0.65 + 0.35 * pulse).toFixed(2) + ')';
        fpCtx.shadowBlur = Math.max(4, r.frameW * (0.025 + 0.03 * pulse));
      }
      fpCtx.drawImage(enemyScratch, 0, 0, F, F, r.cx - r.frameW / 2 + shake, r.footY - dh * type.ground, r.frameW, dh);       // os pés (type.ground) ficam em cima do ponto do chão
      fpCtx.restore();
    }
  }

  if (dying !== null) return;

  // barra de vida: só quando está ferido ou é o alvo (sem números)
  if (enemy.hp < type.hp || Enemies.getTarget() === enemy) {
    const bw = r.frameW * 0.34, bh = Math.max(3, r.frameH * 0.026), bx = r.cx - bw / 2, by = r.footY - figH - r.frameH * 0.09;
    fpCtx.save();
    fpCtx.fillStyle = 'rgba(8, 10, 14, 0.85)';
    fpCtx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    fpCtx.fillStyle = enemy.hp / type.hp > 0.5 ? '#3fb950' : (enemy.hp / type.hp > 0.25 ? '#d29922' : '#f85149');
    fpCtx.fillRect(bx, by, bw * Math.max(0, enemy.hp / type.hp), bh);
    fpCtx.restore();
  }

  // estados das magias de controle: um ícone sobre o inimigo (sono, atordoado, lento, confuso, enfraquecido)
  if (typeof Status !== 'undefined' && enemy.status) {
    const icons = Status.list(enemy).map(k => STATUS_ICON[k]);
    if (icons.length) {
      const size = Math.max(20, r.frameH * 0.17), bob = Math.sin(Date.now() / 300) * size * 0.1;
      const cy = r.footY - figH - r.frameH * 0.2 + bob, bw = size * 1.35 * icons.length + size * 0.3, bh = size * 1.3;
      fpCtx.save();
      // plaquinha escura com borda clara atrás do ícone, para contrastar com qualquer fundo
      fpCtx.beginPath();
      if (fpCtx.roundRect) fpCtx.roundRect(r.cx - bw / 2, cy - bh / 2, bw, bh, bh / 2); else fpCtx.rect(r.cx - bw / 2, cy - bh / 2, bw, bh);
      fpCtx.fillStyle = 'rgba(10, 8, 24, 0.82)'; fpCtx.fill();
      fpCtx.lineWidth = Math.max(2, size * 0.09); fpCtx.strokeStyle = '#ffd866'; fpCtx.stroke();
      fpCtx.font = size + 'px sans-serif'; fpCtx.textAlign = 'center'; fpCtx.textBaseline = 'middle';
      fpCtx.fillText(icons.join(' '), r.cx, cy + size * 0.04);
      fpCtx.restore();
    }
  }

  // área de clique (para atacar com o personagem selecionado); os mais próximos são desenhados depois e têm prioridade
  if (typeof interactiveHitboxes !== 'undefined') {
    const x0 = r.cx - figW / 2, x1 = r.cx + figW / 2, y0 = r.footY - figH, y1 = r.footY;
    interactiveHitboxes.push({ type: 'enemy', id: enemy.id, enemyObj: enemy,
      pts: [{ sx: x0, sy: y0 }, { sx: x1, sy: y0 }, { sx: x1, sy: y1 }, { sx: x0, sy: y1 }] });
  }
}

// Pede ao navegador as folhas de sprites dos inimigos presentes (evita aparecer vazio no primeiro quadro).
function preloadEnemySheets() {
  for (const e of Enemies.all()) {
    const t = EnemyCatalog.get(e.typeId);
    if (t) { getEnemySheet(t.idle.file); getEnemySheet(t.attack.file); }
  }
}
