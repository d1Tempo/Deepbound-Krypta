/**
 * js/ui/actions.js
 * Os botões do index.html chamam funções do jogo por atributos data-act (e data-arg), sem JavaScript dentro do HTML (onclick="...").
 * Assim o navegador pode bloquear qualquer script que não venha dos nossos arquivos (veja a Content-Security-Policy no index.html).
 * Só as funções desta lista podem ser chamadas pelos botões. Depende de movement.js, modes.js, game.js e interactions.js.
 */
const UiActions = (function () {
  const ACTIONS = {
    rotatePlayer: arg => rotatePlayer(Number(arg)),
    moveForwardBackward: arg => moveForwardBackward(Number(arg)),
    moveStrafe: arg => moveStrafe(Number(arg)),
    setRenderMode: arg => setRenderMode(String(arg)),
    toggleFogCheat: () => toggleFogCheat(),
    teleportNearGoal: () => teleportNearGoal(),
    resetGame: () => resetGame(),
    toggleGuiMode: () => toggleGuiMode(),
    copySeed: () => SeedShare.copy(),
    closeEnchantedMapView: () => closeEnchantedMapView()
  };

  function run(name, arg) {
    const fn = Object.prototype.hasOwnProperty.call(ACTIONS, name) ? ACTIONS[name] : null;
    if (!fn) return false;
    fn(arg);
    return true;
  }

  function onClick(e) {
    const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    run(el.getAttribute('data-act'), el.getAttribute('data-arg'));
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', onClick);
  return { ACTIONS, run };
})();
