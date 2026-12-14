/**
 * js/combat/pursuit.js
 * Perseguição (Etapa 5): depois que a equipe FOGE de uma batalha, os inimigos que sobraram correm atrás dela, uma casa a cada STEP_MS
 * (mais devagar que a equipe, que consegue se afastar). Quando um deles chega ao lado da equipe, a batalha recomeça (Turns.check).
 * Desistem depois de GIVE_UP_STEPS passos sem alcançá-la. Não age durante uma batalha. Depende de Turns, Enemies e player.
 */
const Pursuit = (function () {
  const STEP_MS = 2200;
  const GIVE_UP_STEPS = 14;
  let chasers = [];       // { enemy, steps }
  let timer = null;

  function begin(enemies) {
    chasers = (enemies || []).filter(e => e && e.hp > 0).map(e => ({ enemy: e, steps: 0 }));
    if (!chasers.length) return false;
    if (timer === null && typeof setInterval === 'function') timer = setInterval(tick, STEP_MS);
    return true;
  }
  // Junta mais perseguidores aos que já correm atrás da equipe (os que já estão na lista não se repetem).
  function add(enemies) {
    const fresh = (enemies || []).filter(e => e && e.hp > 0 && !chasers.some(c => c.enemy === e));
    if (!fresh.length) return false;
    chasers = chasers.concat(fresh.map(e => ({ enemy: e, steps: 0 })));
    if (timer === null && typeof setInterval === 'function') timer = setInterval(tick, STEP_MS);
    return true;
  }
  function stop() {
    chasers = [];
    if (timer !== null && typeof clearInterval === 'function') clearInterval(timer);
    timer = null;
  }
  function active() { return chasers.length > 0; }

  // Um passo de cada perseguidor (se a equipe não está em batalha). Devolve true se a batalha recomeçou.
  function tick() {
    if (typeof Turns !== 'undefined' && Turns.isActive()) return false;
    const alive = Enemies.all();
    for (const c of chasers) if (c.steps >= GIVE_UP_STEPS) c.enemy.chasing = false;     // desistiu: volta a vigiar
    chasers = chasers.filter(c => c.enemy.hp > 0 && alive.includes(c.enemy) && c.steps < GIVE_UP_STEPS);
    if (!chasers.length) { stop(); return false; }
    for (const c of chasers) {
      if (!Turns.adjacent(c.enemy)) { if (Turns.stepToward(c.enemy)) c.steps++; else c.steps += 2; }
      if (Turns.adjacent(c.enemy)) {
        if (typeof renderFirstPerson === 'function') renderFirstPerson();
        const started = Turns.check();     // alcançou a equipe: a batalha recomeça
        if (started) { stop(); return true; }
      }
    }
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    return false;
  }

  return { STEP_MS, GIVE_UP_STEPS, begin, add, stop, active, tick, count: () => chasers.length };
})();
