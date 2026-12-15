/**
 * js/main.js
 * Ponto de entrada: carrega a primeira masmorra e liga o loop leve de ambientação
 * (tochas balançando e faíscas do Mapa Encantado). É o ÚLTIMO script carregado.
 */

if (typeof GameSave !== 'undefined') GameSave.boot();         // há partida salva? então a equipe salva substitui a inicial assim que carregar
loadMap(Rng.urlMap() || 1);
if (typeof GameSave !== 'undefined') GameSave.resumeWhenReady(map => loadMap(map, map > 1 ? { fromExit: true, afterLevelUp: true } : undefined));   // continua do começo da masmorra em que parou
if (typeof Story !== 'undefined' && !(typeof GameSave !== 'undefined' && GameSave.isDebug())) {      // partida nova: a abertura da história, assim que a equipe carregar
  let introTried = false;
  const tryIntro = () => { if (introTried || PartyState.getStatus() !== 'ready') return; introTried = true; setTimeout(() => { if (Story.playIntro() && typeof GameSave !== 'undefined') GameSave.checkpoint(currentMapIndex); }, 0); };
  PartyState.onChange(tryIntro); tryIntro();
}          // ?seed=N&map=M abre direto o mapa M da partida de semente N
if (typeof SeedShare !== 'undefined') SeedShare.refresh();
if (typeof PartyHud !== 'undefined' && PartyHud.bindTurns) PartyHud.bindTurns();   // marca de quem é a vez e flashes de golpe
if (typeof PartyHud !== 'undefined' && PartyHud.render) PartyHud.render();             // agora que Skills e Turns existem
if (typeof BattleMood !== 'undefined') BattleMood.init();      // faixa, borda vermelha e som de batalha
if (typeof TurnsHud !== 'undefined') TurnsHud.init();      // barra do turno e tela de derrota

updateInventoryHUD();

// Loop leve de ambientação: anima suavemente as faíscas em ziguezague do Mapa Encantado
// e atualiza as tochas apenas quando o índice discreto de balanço (0..4, 100% em cache) muda!
let lastRenderedTorchSwayIdx = -1;

if (typeof window !== 'undefined' && typeof window.setInterval === 'function') {
  window.setInterval(() => {
    if (typeof isEnchantedMapOpen !== 'undefined' && isEnchantedMapOpen) return;
    if (typeof document !== 'undefined' && document.hidden) return;          // aba em segundo plano: nada a animar
    if (typeof keysOnFloor === 'undefined' || typeof currentVisibleSet === 'undefined') return;

    const mapItem = keysOnFloor.find(k => k.type === 'map' && !k.collected);
    const mapVisible = Boolean(mapItem && currentVisibleSet.has(`${mapItem.x},${mapItem.y}`));

    const curTorchIdx = getGlobalTorchSwayIndex();
    const torchChanged = (curTorchIdx !== lastRenderedTorchSwayIdx);

    // Só redesenha se há o que animar: o Mapa Encantado à vista ou uma tocha no quadro atual. Sem tocha à vista, o quadro fica parado
    // (antes redesenhava cerca de 11 vezes por segundo à toa, o que esquentava os celulares).
    if (mapVisible || (torchChanged && frameUsesTorch)) {
      renderFirstPerson();
    }
    lastRenderedTorchSwayIdx = curTorchIdx;
  }, 60);
}
