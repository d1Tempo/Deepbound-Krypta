/**
 * js/combat/enemy-world.js
 * Inimigos presentes no mapa atual (parados, ocupando uma casa e bloqueando a passagem) e o estado da animação de cada um.
 * Estado: 'idle' (parado, balançando em posição de ataque) ou 'attack' (atacando, até acabar; depois volta a 'idle').
 * Quando o quadro de impacto de um ataque chega, dispara o efeito na tela (CombatFx): sangue se acertou, vento se errou.
 * GRUPOS: até 4 inimigos dividem a casa à frente, em 4 posições (2x2, como a formação da equipe): 0 frente-esquerda, 1 frente-direita,
 * 2 trás-esquerda, 3 trás-direita. Sozinho, o inimigo fica no centro da casa. A casa inteira bloqueia a passagem.
 * Esta é a Etapa 1/1b do combate: ainda não há turnos, dano nem IA (veja docs/plano_combate.md).
 * "clock" devolve o instante em milissegundos (pode ser trocado nos testes).
 */
const Enemies = (function () {
  let list = [];
  let counter = 0;
  let clock = () => Date.now();
  let timer = null;
  const MAX_PER_CELL = 4;
  const DYING_MS = EnemyCatalog.DYING_FALLBACK_MS;   // queda curta, para o inimigo sem animação de morte (com ela, veja EnemyCatalog.dyingTime)
  const HURT_MS = 260;       // quanto tempo o inimigo ferido pisca e treme
  const listeners = [];
  let target = null;
  const TICK_MS = 110;   // ~9 quadros por segundo: o suficiente para a animação, sem pesar

  // Posições da casa já ocupadas por inimigos vivos (um gigante ocupa as quatro). "ignore" não conta.
  function occupied(x, y, ignore) {
    const used = new Set();
    for (const q of list) {
      if (q === ignore || q.hp <= 0 || q.x !== x || q.y !== y) continue;
      if (EnemyCatalog.get(q.typeId).size >= MAX_PER_CELL) for (let i = 0; i < MAX_PER_CELL; i++) used.add(i); else used.add(q.slot);
    }
    return used;
  }
  function create(typeId, x, y, opts) {
    const type = EnemyCatalog.get(typeId);
    if (!type) return null;
    const o = opts || {};
    const used = occupied(x, y, null);
    let slot = o.slot;
    if (type.size >= MAX_PER_CELL) { if (used.size > 0) return null; slot = 0; }       // o gigante precisa da casa inteira
    if (slot === undefined) { slot = 0; while (used.has(slot) && slot < MAX_PER_CELL) slot++; }
    if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_PER_CELL || used.has(slot)) return null;   // casa cheia ou posição ocupada
    const e = { id: 'enemy-' + (++counter), typeId, x, y, slot, hp: type.hp + (o.hpBonus || 0), maxHp: type.hp + (o.hpBonus || 0), dmgBonus: o.dmgBonus || 0, state: 'idle', stateSince: clock(),
      phase: o.phase !== undefined ? o.phase : (counter * 0.37) % 1,   // fase própria: dois inimigos não balançam em uníssono
      outcome: null, fxFired: false, hurtSince: null, diedAt: null };
    list.push(e);
    ensureTimer();
    changed();
    return e;
  }
  // Os chefes usam, por enquanto, os sons do zumbi (clérigo), do esqueleto (general) e da sombra (arquimago): type.sound.
  function soundOf(e) { const t = EnemyCatalog.get(e.typeId); return t && t.sound ? t.sound : e.typeId; }
  function changed() { dirty = true; for (const fn of listeners) fn(); }
  function all() { return list.filter(e => e.hp > 0); }
  // Para desenhar: os vivos e os que ainda estão caindo (somem depois de DYING_MS).
  function drawable(x, y) {
    return list.filter(e => e.x === x && e.y === y && (e.hp > 0 || e.diedAt !== null))
      .sort((a, b) => ((b.slot >> 1) - (a.slot >> 1)) || ((a.slot & 1) - (b.slot & 1)));
  }
  // Inimigos vivos de uma casa, na ordem de desenho: a fileira de trás primeiro, e em cada fileira a esquerda antes da direita.
  function inCell(x, y) {
    return list.filter(e => e.hp > 0 && e.x === x && e.y === y).sort((a, b) => ((b.slot >> 1) - (a.slot >> 1)) || ((a.slot & 1) - (b.slot & 1)));
  }
  function at(x, y) { return list.find(e => e.hp > 0 && e.x === x && e.y === y) || null; }
  function clear() { list = []; target = null; stopTimer(); changed(); }
  function remove(e) { list = list.filter(x => x !== e); if (target === e) target = null; if (list.length === 0) stopTimer(); changed(); }

  // Alvo escolhido (mostrado com uma marca no chão). Só vale enquanto o inimigo está vivo.
  function setTarget(e) { target = e && e.hp > 0 ? e : null; }
  function getTarget() { if (target && target.hp <= 0) target = null; return target; }

  // Ferir o inimigo. Devolve { killed, hp }. Ao chegar a 0, ele cai (animação) e some depois.
  // opts (opcional): { damageType, rng, noFortitude }. Fortitude dos Mortos (zumbi): ao cair a 0 de Vida, teste de Constituição (CD 5 + dano); passando, fica com 1.
  // Não vale contra dano radiante, golpe crítico ou Punição Divina (noFortitude). Devolve { killed, hp, fortified }.
  function damage(e, amount, opts) {
    if (!e || e.hp <= 0 || !(amount > 0)) return { killed: false, hp: e ? e.hp : 0 };
    const type = typeof EnemyCatalog !== 'undefined' ? EnemyCatalog.get(e.typeId) : null;
    let fortified = false;
    if (type && type.undeadFortitude && e.hp - amount <= 0 && !(opts && (opts.noFortitude || opts.damageType === 'radiant'))) {
      const natural = 1 + Math.floor(((opts && opts.rng) || Rng.random)() * 20);
      if (natural + Math.floor(((type.con || 10) - 10) / 2) >= 5 + amount) { amount = e.hp - 1; fortified = true; }
    }
    if (e.ward > 0) {                                                     // escudo mágico do chefe: absorve o dano antes da Vida
      const soaked = Math.min(e.ward, amount); e.ward -= soaked; amount -= soaked;
      if (amount <= 0) { e.hurtSince = clock(); return { killed: false, hp: e.hp, warded: true }; }
    }
    e.hp = Math.max(0, e.hp - amount);
    e.hurtSince = clock();
    if (typeof Status !== 'undefined') Status.onDamage(e);                 // dano acorda quem dorme
    if (e.hp === 0) { if (typeof Sfx !== 'undefined') Sfx.play('enemy_die_' + soundOf(e)); e.diedAt = clock(); e.state = 'idle'; e.pending = null; if (target === e) target = null; ensureTimer(); changed(); return { killed: true, hp: 0 }; }
    ensureTimer();
    return { killed: false, hp: e.hp, fortified };
  }
  function isHurt(e, now) { return e.hurtSince !== null && (now === undefined ? clock() : now) - e.hurtSince < HURT_MS; }
  // Progresso da queda (0 a 1), ou null se não está caindo.
  function dyingProgress(e, now) {
    if (e.diedAt === null) return null;
    return Math.min(1, ((now === undefined ? clock() : now) - e.diedAt) / EnemyCatalog.dyingTime(EnemyCatalog.get(e.typeId)));
  }
  // Quadro da animação de morte (0 a frames-1; o último fica) ou null se o tipo não tem animação de morte / não está caindo.
  function deathFrameOf(e, now) {
    const type = EnemyCatalog.get(e.typeId);
    if (e.diedAt === null || !type || !type.death) return null;
    return Math.min(type.death.frames - 1, Math.floor(((now === undefined ? clock() : now) - e.diedAt) / 1000 * type.death.fps));
  }

  // Inicia o ataque de um inimigo. outcome: 'hit' (acertou) ou 'miss' (errou).
  // delayMs (opcional) adia o começo: usado para o grupo atacar um depois do outro, e não todos no mesmo instante.
  function startAttack(e, outcome, delayMs) {
    if (!e || e.state === 'attack' || e.pending) return false;
    const result = outcome === 'hit' ? 'hit' : 'miss';
    if (delayMs > 0) { e.pending = { outcome: result, at: clock() + delayMs }; ensureTimer(); return true; }
    begin(e, result, clock());
    ensureTimer();
    return true;
  }
  function begin(e, outcome, t) {
    if (typeof Sfx !== 'undefined') Sfx.play('enemy_attack_' + soundOf(e));
    e.state = 'attack'; e.stateSince = t; e.outcome = outcome; e.fxFired = false; e.pending = null;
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
    for (const e of list.slice()) {
      if (e.diedAt !== null) { if (t - e.diedAt >= EnemyCatalog.dyingTime(EnemyCatalog.get(e.typeId))) remove(e); continue; }
      if (e.pending && t >= e.pending.at) begin(e, e.pending.outcome, e.pending.at);
      if (e.state !== 'attack') continue;
      const anim = EnemyCatalog.get(e.typeId).attack;
      const elapsed = t - e.stateSince;
      if (!e.fxFired && elapsed >= EnemyCatalog.impactTime(anim)) {
        e.fxFired = true;
        if (typeof e.onImpact === 'function') { const cb = e.onImpact; e.onImpact = null; cb(e); }   // o golpe chegou: quem pediu aplica o dano
        if (typeof CombatFx !== 'undefined') CombatFx.play(e.outcome === 'hit' ? (e.fxKind || 'blood') : 'wind', { from: 'enemy' });
      }
      if (elapsed >= EnemyCatalog.duration(anim) + 120) { e.state = 'idle'; e.stateSince = t; e.outcome = null; }
    }
    return list.length > 0;
  }
  // Muda o inimigo de casa (e de posição na casa, se a posição estiver ocupada). Devolve true se mudou.
  function move(e, x, y) {
    const used = occupied(x, y, e);
    if (EnemyCatalog.get(e.typeId).size >= MAX_PER_CELL && used.size > 0) return false;     // o gigante só entra numa casa vazia
    let slot = used.has(e.slot) ? 0 : e.slot;
    while (used.has(slot) && slot < MAX_PER_CELL) slot++;
    if (slot >= MAX_PER_CELL) return false;
    e.x = x; e.y = y; e.slot = slot;
    changed();
    return true;
  }
  // A fileira de trás avança para o lugar vago da frente (mesma casa).
  function advanceRows() {
    let moved = false;
    for (const e of list) {
      if (e.hp <= 0 || (e.slot >> 1) !== 1) continue;
      const front = e.slot - 2;
      if (!list.some(q => q !== e && q.hp > 0 && q.x === e.x && q.y === e.y && q.slot === front)) { e.slot = front; moved = true; }
    }
    if (moved) changed();
    return moved;
  }
  function onChange(fn) { listeners.push(fn); }

  // A cada tique avança as animações e redesenha a masmorra SÓ se há o que mostrar: um inimigo no quadro atual (frameHasEnemy, marcado por
  // render/enemies.js) ou uma mudança (inimigo criado, movido, ferido, atacando...). Inimigos longe, fora da vista, não custam redesenho
  // (antes redesenhava a cada tique, cerca de 9 vezes por segundo, com qualquer inimigo vivo no mapa; isso esquentava os celulares).
  let dirty = true;
  function tick() {
    if (!update()) return;
    const seen = typeof frameHasEnemy === 'undefined' ? true : frameHasEnemy;
    if (!seen && !dirty) return;
    dirty = false;
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
  }
  function ensureTimer() {
    if (timer === null && typeof setInterval === 'function' && list.length > 0) timer = setInterval(tick, TICK_MS);
  }
  function stopTimer() {
    if (timer !== null) { clearInterval(timer); timer = null; }
  }

  return { MAX_PER_CELL, DYING_MS, HURT_MS, create, all, drawable, setTarget, getTarget, damage, isHurt, dyingProgress, onChange, move, advanceRows, at, inCell, count: (x, y) => list.filter(e => e.hp > 0 && e.x === x && e.y === y).length, drawableCount: (x, y) => list.filter(e => e.x === x && e.y === y && (e.hp > 0 || e.diedAt !== null)).length, clear, remove, startAttack, frameOf, deathFrameOf, update, tick, setClock: fn => { clock = fn; }, hasTimer: () => timer !== null, TICK_MS };
})();
