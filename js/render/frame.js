/**
 * js/render/frame.js
 * updateAll(): redesenha tudo (bússola, minimapa e primeira pessoa).
 */

function updateAll() {
  document.getElementById('valMap').textContent = currentMapIndex;
  document.getElementById('floorPill').textContent = `Mapa ${currentMapIndex}: ${currentTheme.name}`;
  const route = document.getElementById('routeSummary');
  route.textContent = '';
  const strong = text => { const n = document.createElement('strong'); n.textContent = text; return n; };
  route.append('Partida: ', strong(`(${START_POS.x}, ${START_POS.y})`), ' | Chegada Oposta: ', strong(`(${GOAL_POS.x}, ${GOAL_POS.y})`));
  document.getElementById('valX').textContent = player.x;
  document.getElementById('valY').textContent = player.y;
  document.getElementById('valDir').textContent = DIRECTIONS[player.dir].name;
  document.getElementById('stepCounter').textContent = `Passos: ${player.steps}`;
  document.getElementById('zoneLabel').textContent = getZoneName(player.x, player.y);

  if (typeof SeedShare !== 'undefined') SeedShare.refresh();
  updateCompassHUD();
  renderMinimap();
  renderFirstPerson();
}
