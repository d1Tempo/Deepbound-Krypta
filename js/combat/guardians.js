/**
 * js/combat/guardians.js
 * Os inimigos do mapa (planejados por EnemySpawns): spawnAll() os coloca na masmorra ao carregar o mapa; a maioria fica parada esperando.
 * Os grupos "despertos" (e.awake) vigiam: se a equipe aparece em linha reta, sem parede nem porta fechada no meio, e a poucas casas,
 * o grupo inteiro vai atrás dela (Pursuit.add). Não vigia durante uma batalha. Depende de Enemies, Pursuit, Turns, player, isOpaqueForVision.
 */
const Guardians = (function () {
  const SIGHT = 6;
  const CHECK_MS = 500;
  let timer = null;

  function spawnAll(plan, opts) {
    const made = [];
    for (const s of (plan || [])) {
      const e = Enemies.create(s.type, s.x, s.y);
      if (!e) continue;
      e.group = s.group; e.place = s.place; e.awake = !!s.awake;
      made.push(e);
    }
    if (made.length && typeof preloadEnemySheets === 'function') preloadEnemySheets();
    if (made.length && !(opts && opts.noTimer)) start();
    return made;
  }

  // A equipe está à vista de (x, y)? Mesma linha ou coluna, até SIGHT casas, nada opaco no meio.
  function sees(x, y) {
    if (x !== player.x && y !== player.y) return false;
    const dist = Math.abs(player.x - x) + Math.abs(player.y - y);
    if (dist === 0 || dist > SIGHT) return false;
    const sx = Math.sign(player.x - x), sy = Math.sign(player.y - y);
    for (let i = 1; i < dist; i++) if (isOpaqueForVision(x + sx * i, y + sy * i)) return false;
    return true;
  }

  // Um olhar de vigia. Devolve os inimigos que acordaram agora.
  function check() {
    if (typeof Turns !== 'undefined' && Turns.isActive()) return [];
    const chasing = new Set();
    const woke = [];
    for (const e of Enemies.all()) {
      if (!e.awake || e.chasing || chasing.has(e.group)) continue;
      if (!sees(e.x, e.y)) continue;
      chasing.add(e.group);
    }
    if (!chasing.size) return [];
    for (const e of Enemies.all()) if (e.awake && chasing.has(e.group)) { e.chasing = true; woke.push(e); }
    Pursuit.add(woke);
    return woke;
  }

  function start() { if (timer === null && typeof setInterval === 'function') timer = setInterval(check, CHECK_MS); }
  function stop() { if (timer !== null && typeof clearInterval === 'function') clearInterval(timer); timer = null; }

  return { SIGHT, CHECK_MS, spawnAll, sees, check, start, stop };
})();
