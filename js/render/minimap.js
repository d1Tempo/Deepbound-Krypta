/**
 * js/render/minimap.js
 * Minimapa 2D (36x36) do modo desenvolvedor e do mapa do jogador.
 */

// Cores do minimapa: o do modo desenvolvedor é escuro; o Mapa Encantado do jogador é "tinta sobre papel velho" (opts.paper).
const MINIMAP_DARK = {
  wallV: '#384252', wallD: '#1e2530', entV: '#8b2635', entD: '#581922', entStroke: '#ff7b72', specV: '#a371f7', specD: '#5a32a3', specStroke: '#f2cc60',
  secretMark: '#f2cc60', doorBaseV: '#111924', doorBaseD: '#0a0f16', doorSecretOpen: '#3fb950', doorSecretShut: '#a371f7', doorOpen: '#2ea043', doorIron: '#58a6ff',
  doorGold: '#f2cc60', doorRemote: '#39c5cf', doorOneWay: '#ff9b50', doorWood: '#d29922', remoteText: '#ffffff',
  goalV: '#4c2c85', goalD: '#2f1d4d', startV: '#422329', startD: '#2b191d', roomV: '#162c22', roomD: '#0c1814', floorV: '#101722', floorD: '#090d13',
  lineV: '#1c2738', lineD: '#111822', keyIron: '#79c0ff', keyGold: '#f2cc60', keyOther: '#d2a8ff', keyStroke: '#0d1117', trapArmed: '#e5484d', trapInert: '#6b7280',
  btnSpecial: '#d2a8ff', btnRemoteOpen: '#3fb950', btnRemoteShut: '#39c5cf', btnOpen: '#3fb950', btnShut: '#f85149', cone: 'rgba(88, 166, 255, 0.2)', arrow: '#3fb950', arrowStroke: '#ffffff',
};
const MINIMAP_PAPER = {
  wallV: '#2f2111', wallD: '#5c4a2c', entV: '#7a2a22', entD: '#a2665a', entStroke: '#3b2b17', specV: '#5d3a8c', specD: '#8f78b0', specStroke: '#3b2b17',
  secretMark: '#b07a12', doorBaseV: 'rgba(250, 240, 208, 0.55)', doorBaseD: 'rgba(250, 240, 208, 0.28)', doorSecretOpen: '#2f7a35', doorSecretShut: '#5d3a8c', doorOpen: '#2f7a35', doorIron: '#2a5a93',
  doorGold: '#a87410', doorRemote: '#1c7c84', doorOneWay: '#b0561a', doorWood: '#7a4f16', remoteText: '#2a1c0a',
  goalV: 'rgba(110, 70, 160, 0.55)', goalD: 'rgba(110, 70, 160, 0.3)', startV: 'rgba(150, 50, 40, 0.5)', startD: 'rgba(150, 50, 40, 0.28)',
  roomV: 'rgba(120, 150, 80, 0.42)', roomD: 'rgba(120, 150, 80, 0.22)', floorV: 'rgba(252, 244, 214, 0.62)', floorD: 'rgba(252, 244, 214, 0.3)',
  lineV: 'rgba(90, 66, 30, 0.22)', lineD: 'rgba(90, 66, 30, 0.12)', keyIron: '#3d78b8', keyGold: '#d9a21a', keyOther: '#8a5cc0', keyStroke: '#2a1c0a', trapArmed: '#b3262c', trapInert: '#7d7664',
  btnSpecial: '#7a4cb8', btnRemoteOpen: '#2f7a35', btnRemoteShut: '#1c7c84', btnOpen: '#2f7a35', btnShut: '#b3262c', cone: 'rgba(40, 80, 130, 0.22)', arrow: '#2b7a32', arrowStroke: '#1d1408',
};

// opts.paper: mapa do jogador sobre papel velho: o que ainda não foi visto fica transparente (o papel aparece), sem grade.
function renderMinimapOnTarget(targetCanvas, miniCtx, opts) {
  if (!targetCanvas || !miniCtx) return;
  const W = targetCanvas.width;
  const H = targetCanvas.height;
  const cellSize = W / MAP_SIZE;
  const C = opts && opts.paper ? MINIMAP_PAPER : MINIMAP_DARK;

  miniCtx.clearRect(0, 0, W, H);

  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const px = x * cellSize;
      const py = y * cellSize;
      const fogState = revealAllCheat ? FOG_VISIBLE : fogGrid[y][x];

      if (fogState === FOG_UNSEEN) {
        if (opts && opts.paper) continue;
        miniCtx.fillStyle = '#06090e';
        miniCtx.fillRect(px, py, cellSize, cellSize);
        miniCtx.strokeStyle = '#0b1018';
        miniCtx.lineWidth = 0.5;
        miniCtx.strokeRect(px, py, cellSize, cellSize);
        continue;
      }

      const isDimmed = (fogState === FOG_EXPLORED);
      const cellVal = dungeonMap[y][x];

      if (cellVal === TILE_WALL) {
        miniCtx.fillStyle = isDimmed ? C.wallD : C.wallV;
        miniCtx.fillRect(px, py, cellSize, cellSize);
      } else if (cellVal === TILE_ENTRANCE_DOOR) {
        miniCtx.fillStyle = isDimmed ? C.entD : C.entV;
        miniCtx.fillRect(px, py, cellSize, cellSize);
        miniCtx.strokeStyle = C.entStroke;
        miniCtx.lineWidth = 1;
        miniCtx.strokeRect(px + 0.5, py + 0.5, cellSize - 1, cellSize - 1);
      } else if (cellVal === TILE_SPECIAL_DOOR) {
        miniCtx.fillStyle = isDimmed ? C.specD : C.specV;
        miniCtx.fillRect(px, py, cellSize, cellSize);
        miniCtx.strokeStyle = C.specStroke;
        miniCtx.lineWidth = 1;
        miniCtx.strokeRect(px + 0.5, py + 0.5, cellSize - 1, cellSize - 1);
      } else if (cellVal === TILE_DOOR) {
        const door = getDoor(x, y);
        if (door && door.isSecret && !door.discoveredSecret && !revealAllCheat) {
          miniCtx.fillStyle = isDimmed ? C.wallD : C.wallV;
          miniCtx.fillRect(px, py, cellSize, cellSize);
          if (door.found) {      // achada pelo ladino: um ponto dourado marca a passagem (ainda emperrada)
            miniCtx.fillStyle = C.secretMark;
            miniCtx.fillRect(px + cellSize * 0.3, py + cellSize * 0.3, cellSize * 0.4, cellSize * 0.4);
          }
          continue;
        }
        miniCtx.fillStyle = isDimmed ? C.doorBaseD : C.doorBaseV;
        miniCtx.fillRect(px, py, cellSize, cellSize);

        if (door.isSecret) {
          miniCtx.fillStyle = door.open ? C.doorSecretOpen : C.doorSecretShut;
        } else if (door.open) {
          miniCtx.fillStyle = C.doorOpen;
        } else if (door.lockType === 'iron') {
          miniCtx.fillStyle = C.doorIron;
        } else if (door.lockType === 'gold') {
          miniCtx.fillStyle = C.doorGold;
        } else if (door.isRemote) {
          miniCtx.fillStyle = C.doorRemote;
        } else if (door.isOneWay) {
          miniCtx.fillStyle = C.doorOneWay;
        } else {
          miniCtx.fillStyle = C.doorWood;
        }

        const horizontalPass = isSolidWall(x, y - 1) && isSolidWall(x, y + 1);
        if (horizontalPass) {
          miniCtx.fillRect(px + cellSize * 0.2, py + 1, cellSize * 0.6, cellSize - 2);
        } else {
          miniCtx.fillRect(px + 1, py + cellSize * 0.2, cellSize - 2, cellSize * 0.6);
        }

        if (door.isRemote && door.remoteId) {
          miniCtx.fillStyle = C.remoteText;
          miniCtx.font = '700 7px Consolas, monospace';
          miniCtx.textAlign = 'center';
          miniCtx.textBaseline = 'middle';
          miniCtx.fillText(`R${door.remoteId}`, px + cellSize * 0.5, py + cellSize * 0.5);
        }
      } else {
        const inRoom = Boolean(getRoomAt(x, y));
        if (x === GOAL_POS.x && y === GOAL_POS.y) {
          miniCtx.fillStyle = isDimmed ? C.goalD : C.goalV;
        } else if (x === START_POS.x && y === START_POS.y) {
          miniCtx.fillStyle = isDimmed ? C.startD : C.startV;
        } else if (inRoom) {
          miniCtx.fillStyle = isDimmed ? C.roomD : C.roomV;
        } else {
          miniCtx.fillStyle = isDimmed ? C.floorD : C.floorV;
        }
        miniCtx.fillRect(px, py, cellSize, cellSize);
        miniCtx.strokeStyle = isDimmed ? C.lineD : C.lineV;
        miniCtx.lineWidth = 0.5;
        miniCtx.strokeRect(px, py, cellSize, cellSize);
      }
    }
  }

  for (const k of keysOnFloor) {
    if (k.collected) continue;
    const kFog = revealAllCheat ? FOG_VISIBLE : fogGrid[k.y][k.x];
    if (kFog === FOG_UNSEEN) continue;

    const kx = (k.x + 0.5) * cellSize;
    const ky = (k.y + 0.5) * cellSize;

    miniCtx.save();
    miniCtx.beginPath();
    miniCtx.arc(kx, ky, cellSize * 0.38, 0, Math.PI * 2);
    miniCtx.fillStyle = k.type === 'iron' ? C.keyIron : (k.type === 'gold' ? C.keyGold : C.keyOther);
    miniCtx.fill();
    miniCtx.strokeStyle = C.keyStroke;
    miniCtx.lineWidth = 1.2;
    miniCtx.stroke();
    miniCtx.restore();
  }

  // Armadilhas que o ladino achou (ou que já dispararam): um losango vermelho; inertes, cinza.
  if (typeof Traps !== 'undefined') {
    for (const t of Traps.all()) {
      if (!t.found && t.state === 'armed') continue;
      const tFog = revealAllCheat ? FOG_VISIBLE : fogGrid[t.y][t.x];
      if (tFog === FOG_UNSEEN) continue;
      const tx = (t.x + 0.5) * cellSize, ty = (t.y + 0.5) * cellSize, r = cellSize * 0.34;
      miniCtx.save();
      miniCtx.beginPath();
      miniCtx.moveTo(tx, ty - r); miniCtx.lineTo(tx + r, ty); miniCtx.lineTo(tx, ty + r); miniCtx.lineTo(tx - r, ty); miniCtx.closePath();
      miniCtx.fillStyle = t.state === 'armed' ? C.trapArmed : C.trapInert;
      miniCtx.fill();
      miniCtx.restore();
    }
  }

  for (const btn of wallButtons) {
    const adjFog = revealAllCheat ? FOG_VISIBLE : fogGrid[btn.adjY][btn.adjX];
    if (adjFog === FOG_UNSEEN) continue;

    const door = doors[btn.doorKey];
    const bx = ((btn.p0.wx + btn.p1.wx) * 0.5 + 0.5) * cellSize;
    const by = ((btn.p0.wy + btn.p1.wy) * 0.5 + 0.5) * cellSize;

    miniCtx.save();
    miniCtx.beginPath();
    miniCtx.arc(bx, by, (btn.isSpecial || btn.isRemote) ? 3.2 : 2.1, 0, Math.PI * 2);
    miniCtx.fillStyle = btn.isSpecial
      ? C.btnSpecial
      : (btn.isRemote
          ? (door.open ? C.btnRemoteOpen : C.btnRemoteShut)
          : (door.open ? C.btnOpen : C.btnShut));
    miniCtx.fill();

    if (btn.isRemote && btn.remoteId) {
      miniCtx.fillStyle = C.remoteText;
      miniCtx.font = '700 7.5px Consolas, monospace';
      miniCtx.textAlign = 'center';
      miniCtx.textBaseline = 'middle';
      const tx = (btn.adjX + 0.5) * cellSize;
      const ty = (btn.adjY + 0.5) * cellSize;
      miniCtx.fillText(`R${btn.remoteId}`, tx, ty);
    }
    miniCtx.restore();
  }

  const d = DIRECTIONS[player.dir];
  const cx = (player.x + 0.5) * cellSize;
  const cy = (player.y + 0.5) * cellSize;
  const rightX = -d.dy;
  const rightY = d.dx;

  miniCtx.save();
  miniCtx.beginPath();
  miniCtx.moveTo(cx, cy);
  miniCtx.lineTo(
    cx + (d.dx * 3.2 - rightX * 1.8) * cellSize,
    cy + (d.dy * 3.2 - rightY * 1.8) * cellSize
  );
  miniCtx.lineTo(
    cx + (d.dx * 3.2 + rightX * 1.8) * cellSize,
    cy + (d.dy * 3.2 + rightY * 1.8) * cellSize
  );
  miniCtx.closePath();
  miniCtx.fillStyle = C.cone;
  miniCtx.fill();
  miniCtx.restore();

  miniCtx.save();
  miniCtx.translate(cx, cy);
  const angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  miniCtx.rotate(angles[player.dir]);

  const r = cellSize * 0.45;
  miniCtx.beginPath();
  miniCtx.moveTo(0, -r * 1.2);
  miniCtx.lineTo(r * 0.9, r * 0.95);
  miniCtx.lineTo(0, r * 0.45);
  miniCtx.lineTo(-r * 0.9, r * 0.95);
  miniCtx.closePath();

  miniCtx.fillStyle = C.arrow;
  miniCtx.fill();
  miniCtx.strokeStyle = C.arrowStroke;
  miniCtx.lineWidth = 1.2;
  miniCtx.stroke();
  miniCtx.restore();
}

function renderMinimap() {
  renderMinimapOnTarget(miniCanvas, miniCtx);
  if (typeof isEnchantedMapOpen !== 'undefined' && isEnchantedMapOpen && typeof document !== 'undefined') {
    const pCanvas = document.getElementById('playerMapCanvas');
    if (pCanvas && pCanvas.getContext) {
      renderMinimapOnTarget(pCanvas, pCanvas.getContext('2d'), { paper: true });
    }
  }
}
