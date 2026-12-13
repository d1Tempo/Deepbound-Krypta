/**
 * js/combat/enemy-world.js
 * Inimigos presentes no mapa atual (parados, ocupando uma casa e bloqueando a passagem) e o estado da animação de cada um.
 * Estado: 'idle' (parado, balançando em posição de ataque) ou 'attack' (atacando, até acabar; depois volta a 'idle').
 * Quando o quadro de impacto de um ataque chega, dispara o efeito na tela (CombatFx): sangue se acertou, vento se errou.
 * Esta é a Etapa 1 do combate: ainda não há turnos, dano nem IA (veja docs/plano_combate.md).
 * "clock" devolve o instante em milissegundos (pode ser trocado nos testes).
 */
const Enemies = (function () {
  let list = [];
  let counter = 0;
  let clock = () => Date.now();
  let timer = null;
  const TICK_MS = 110;   // ~9 quadros por segundo: o suficiente para a animação, sem pesar

  function create(typeId, x, y, opts) {
    const type = EnemyCatalog.get(typeId);
    if (!type) return null;
    const o = opts || {};
    const e = { id: 'enemy-' + (++counter), typeId, x, y, hp: type.hp, state: 'idle', stateSince: clock(),
      phase: o.phase !== undefined ? o.phase : (counter * 0.37) % 1,   // fase própria: dois inimigos não balançam em uníssono
      outcome: null, fxFired: false };
    list.push(e);
    ensureTimer();
    return e;
  }
  function all() { return list.filter(e => e.hp > 0); }
  function at(x, y) { return list.find(e => e.hp > 0 && e.x === x && e.y === y) || null; }
  function clear() { list = []; stopTimer(); }
  function remove(e) { list = list.filter(x => x !== e); if (list.length === 0) stopTimer(); }

  // Inicia o ataque de um inimigo. outcome: 'hit' (acertou) ou 'miss' (errou).
  function startAttack(e, outcome) {
    if (!e || e.state === 'attack') return false;
    e.state = 'attack'; e.stateSince = clock(); e.outcome = outcome === 'hit' ? 'hit' : 'miss'; e.fxFired = false;
    ensureTimer();
    return true;
  }

  // Quadro atual (índice) da animação do inimigo no instante "now".
  function frameOf(e, now) {
    const type = EnemyCatalog.get(e.typeId);
    const anim = e.state === 'attack' ? type.attack : type.idle;
    const t = (now === undefined ? clock() : now) - e.stateSince;
    if (e.state === 'attack') return Math.min(anim.frames - 1, Math.floor(t / 1000 * anim.fps));
    return Math.floor(t / 1000 * anim.fps + e.phase * anim.frames) % anim.frames;
  }

  // Avança as animações: dispara o efeito no quadro de impacto e volta a "parado" quando o ataque termina.
  // Devolve true se algum inimigo mudou de quadro/estado (para redesenhar a masmorra).
  function update(now) {
    const t = now === undefined ? clock() : now;
    for (const e of list) {
      if (e.state !== 'attack') continue;
      const anim = EnemyCatalog.get(e.typeId).attack;
      const elapsed = t - e.stateSince;
      if (!e.fxFired && elapsed >= EnemyCatalog.impactTime(anim)) {
        e.fxFired = true;
        if (typeof CombatFx !== 'undefined') CombatFx.play(e.outcome === 'hit' ? 'blood' : 'wind', { from: 'enemy' });
      }
      if (elapsed >= EnemyCatalog.duration(anim) + 120) { e.state = 'idle'; e.stateSince = t; e.outcome = null; }
    }
    return list.length > 0;
  }

  function tick() {
    if (!update()) return;
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
  }
  function ensureTimer() {
    if (timer === null && typeof setInterval === 'function' && list.length > 0) timer = setInterval(tick, TICK_MS);
  }
  function stopTimer() {
    if (timer !== null) { clearInterval(timer); timer = null; }
  }

  return { create, all, at, clear, remove, startAttack, frameOf, update, tick, setClock: fn => { clock = fn; }, hasTimer: () => timer !== null, TICK_MS };
})();
