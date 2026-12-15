/**
 * js/combat/turns.js
 * Combate por turnos (Etapa 3). Um turno por combatente, na ordem da INICIATIVA (SRD: d20 + modificador de Destreza, equipe e inimigos juntos).
 *  - Turno da equipe: só o personagem da vez age (atacar, usar poção ou pergaminho, ou "Passar"), dentro de um limite de tempo (TURN_MS;
 *    a contagem para quando a aba do navegador fica oculta). Esgotado o tempo, a vez é perdida.
 *  - Turno do inimigo: automático. O inimigo ao alcance ataca um personagem (a FRENTE da equipe primeiro; a retaguarda só quando a frente
 *    caiu); o que está longe avança uma casa; o da fileira de trás espera (avança quando a da frente cai).
 *  - Quem chega a 0 de Vida fica CAÍDO: não age, e os inimigos o ignoram, mas continua no slot durante a batalha. Ao fim da luta (vitória
 *    ou fuga) quem estava caído MORRE de vez (DeathScene/PartyDeath): sai da equipe e a vaga fica vazia. Todos caídos = derrota. Sem inimigos = vitória (moedas nos corpos).
 *  - A matemática fica oculta: só aparecem "acertou/errou" e a gravidade do ferimento.
 * O combate começa quando um inimigo fica ao lado da equipe (check) ou quando a equipe ataca primeiro (Combat.attack chama start com o atacante).
 * Depende de PartyState, PartyInventory, CombatRules, Enemies, EnemyCatalog, I18n e, se existirem, showToast, player, dungeonMap.
 */
const Turns = (function () {
  const TURN_MS = 15000;          // tempo de cada personagem para agir (proposta, a calibrar)
  const ENEMY_WAIT_MS = 650;      // pausa antes de o inimigo agir
  const ENEMY_STEP_MS = 550;      // duração de um avanço
  const ENEMY_PAD_MS = 300;       // pausa depois do golpe do inimigo
  const TICK_MS = 100;

  let clock = () => Date.now();
  let rng = () => Rng.random();
  let active = false;
  let order = [], pos = 0, current = null, phase = 'idle';     // phase: 'party' | 'enemy'
  let timeLimit = TURN_MS, turnEndsAt = null, turnStartedAt = 0, actAt = 0, doneAt = 0, acted = false, lastTick = 0;
  let timer = null;
  let strikes = 0, strikesAllowed = 1, sneakUsed = false, turnSeq = 0;     // golpes da vez (Ataque Extra), furtivo gasto na vez, contador de turnos
  const hitMarks = new Map();                                   // id do inimigo -> { seq, by }: quem o feriu por último (distrai para o Ataque Furtivo)
  let fighters = [];                                            // tipos dos inimigos do começo (para as moedas da vitória)
  const listeners = [], tickListeners = [], hitListeners = [], endListeners = [];

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function members() { const out = []; for (let i = 0; i < PartyState.SLOT_COUNT; i++) { const m = PartyState.getMember(i); if (m) out.push({ index: i, member: m }); } return out; }
  function nameOf(m) { return m.character.identity.name; }
  function isDown(m) { return m.character.progress.hp <= 0; }
  function indexByName(name) { for (const x of members()) if (nameOf(x.member) === name) return x.index; return -1; }
  function d20() { return 1 + Math.floor(rng() * 20); }
  function dexMod(score) { return Math.floor((score - 10) / 2); }
  function notify() { for (const fn of listeners) fn(snapshot()); }
  function snapshot() { return { active, phase, activeIndex: activeIndex(), enemyId: current && current.kind === 'enemy' ? current.id : null }; }

  function isActive() { return active; }
  function activeIndex() { return active && phase === 'party' && current ? current.index : null; }
  function allDown() { return members().every(x => isDown(x.member)); }
  function adjacent(e) { return typeof player !== 'undefined' && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= 1; }
  // Quem entra na luta: os inimigos ao lado da equipe e os que estão em linha reta à sua frente, a poucas casas e à vista
  // (os do resto do mapa não entram; senão a batalha só acabaria depois de matar todos).
  const ENGAGE_RANGE = CombatRules.MAX_RANGE;     // a batalha pega os inimigos até onde a arma de longo alcance chega (uma constante só)
  function inLine(e) {
    if (typeof player === 'undefined' || (e.x !== player.x && e.y !== player.y)) return false;
    const dist = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (dist === 0 || dist > ENGAGE_RANGE) return false;
    const sx = Math.sign(player.x - e.x), sy = Math.sign(player.y - e.y);
    for (let i = 1; i < dist; i++) if (typeof isOpaqueForVision === 'function' && isOpaqueForVision(e.x + sx * i, e.y + sy * i)) return false;
    return true;
  }
  function engageable() { return typeof Enemies === 'undefined' ? [] : Enemies.all().filter(e => adjacent(e) || inLine(e)); }
  // Os inimigos da luta em andamento (fora dela, os que entrariam nela).
  function foes() { return active ? Enemies.all().filter(e => e.engaged) : engageable(); }
  // Inimigos à vista: na direção para onde a equipe olha, em linha reta, até SIGHT_RANGE casas, sem parede nem porta fechada no meio.
  const SIGHT_RANGE = 12;
  function visibleAhead() {
    if (typeof Enemies === 'undefined' || typeof player === 'undefined' || typeof DIRECTIONS === 'undefined') return [];
    const d = DIRECTIONS[player.dir];
    const out = [];
    for (let i = 1; i <= SIGHT_RANGE; i++) {
      const x = player.x + d.dx * i, y = player.y + d.dy * i;
      if (typeof dungeonMap === 'undefined' || !dungeonMap[y]) break;      // mapa ainda não montado (troca de masmorra)
      if (typeof isOpaqueForVision === 'function' && isOpaqueForVision(x, y)) break;
      for (const e of Enemies.all()) if (e.x === x && e.y === y) out.push(e);
    }
    return out;
  }
  function inFight() { return active || engageable().length > 0 || visibleAhead().length > 0; }
  let wasEngageable = false;
  // Há inimigo ao lado da equipe? Então a luta começa.
  function check() {
    if (active || typeof Enemies === 'undefined') return false;
    const eng = engageable().length > 0 || visibleAhead().length > 0;
    if (eng !== wasEngageable) { wasEngageable = eng; notify(); }      // o cartão da equipe mostra ou esconde o ⚔
    if (!Enemies.all().some(adjacent)) return false;
    return start();
  }
  function clearEngaged() { if (typeof Enemies !== 'undefined') for (const e of Enemies.all()) e.engaged = false; }

  // Começa o combate. opts.opener: posição de quem atacou primeiro (age no primeiro turno). opts.surprise: 'enemies' (os inimigos foram
  // pegos de surpresa: perdem o primeiro turno) ou 'party' (a equipe foi pega de surpresa e perde o primeiro turno de cada um).
  function enemyOf2(id) { const e = typeof Enemies !== 'undefined' ? Enemies.all().find(x => x.id === id) : null; return e ? e.typeId : null; }
  function start(opts) {
    if (active) return false;
    const foes = engageable();
    const mine = members().filter(x => !isDown(x.member));
    if (!foes.length || !mine.length) return false;
    const rolled = [];
    for (const x of mine) rolled.push({ kind: 'party', name: nameOf(x.member), total: d20() + x.member.derived.abilities.dex.mod, party: 1 });
    for (const e of foes) rolled.push({ kind: 'enemy', id: e.id, total: d20() + dexMod(EnemyCatalog.get(e.typeId).dex || 10), party: 0 });
    rolled.sort((a, b) => (b.total - a.total) || (b.party - a.party));
    const opener = opts && Number.isInteger(opts.opener) ? PartyState.getMember(opts.opener) : null;
    if (opener) {
      const k = rolled.findIndex(r => r.kind === 'party' && r.name === nameOf(opener));
      if (k > 0) rolled.unshift(rolled.splice(k, 1)[0]);
    }
    for (let i = 0; i < rolled.length; i++) {                  // chefe com 2 ações: a segunda vez dele vem logo depois da primeira
      const r = rolled[i], t = r.kind === 'enemy' ? EnemyCatalog.get(enemyOf2(r.id)) : null;
      if (t && t.actions > 1) { for (let k = 1; k < t.actions; k++) rolled.splice(i + k, 0, { kind: 'enemy', id: r.id, total: r.total, party: 0 }); i += t.actions - 1; }
    }
    const surprise = opts && opts.surprise;
    if (surprise === 'enemies' || surprise === 'party') for (const r of rolled) if ((surprise === 'enemies') === (r.kind === 'enemy')) r.skip = true;
    for (const e of foes) e.engaged = true;
    if (typeof ClassFeatures !== 'undefined') ClassFeatures.onBattleStart();
    hitMarks.clear(); turnSeq = 0; strikes = 0; sneakUsed = false;
    order = rolled; pos = 0; active = true; phase = 'idle'; current = null; fighters = foes.map(e => e.typeId);
    lastTick = clock();
    if (typeof PartyState.setBattle === 'function') PartyState.setBattle(true);     // em batalha não se troca a formação
    if (typeof Sfx !== 'undefined') Sfx.play('battle_start');
    toast(I18n.t('turn.start'), 'danger');
    const bossFoe = foes.find(e => EnemyCatalog.get(e.typeId).boss);
    if (bossFoe && !(typeof Bosses !== 'undefined' && Bosses.intro(bossFoe))) toast(I18n.t('boss.intro.' + bossFoe.typeId), 'danger');
    beginTurn();
    if (active && typeof setInterval === 'function' && timer === null) timer = setInterval(() => tick(clock()), TICK_MS);
    return true;
  }

  function stop() {
    clearEngaged();
    if (typeof Paralysis !== 'undefined') Paralysis.clearAll();
    if (typeof PartyState.setBattle === 'function') PartyState.setBattle(false);
    active = false; phase = 'idle'; current = null; order = [];
    if (timer !== null && typeof clearInterval === 'function') clearInterval(timer);
    timer = null;
    notify();
  }

  function enemyOf(id) { return Enemies.all().find(e => e.id === id) || null; }

  // Vai para o próximo combatente capaz de agir; termina o combate se não houver mais um lado.
  function beginTurn() {
    for (let guard = 0; guard <= order.length + 1; guard++) {
      if (!foes().length) return finish('victory');
      if (allDown()) return finish('defeat');
      const c = order[pos];
      if (c.skip) {                                         // pego de surpresa: perde só o primeiro turno
        c.skip = false;
        const surprisedMember = c.kind === 'party' && indexByName(c.name) >= 0 ? PartyState.getMember(indexByName(c.name)) : null;
        if (surprisedMember && !isDown(surprisedMember)) toast(I18n.t('turn.surprised', { name: c.name }), 'warn');
        else if (c.kind === 'enemy' && enemyOf(c.id)) toast(I18n.t('turn.enemySurprised', { enemy: EnemyCatalog.get(enemyOf(c.id).typeId).name }), 'info');
        pos = (pos + 1) % order.length;
        continue;
      }
      if (c.kind === 'party') {
        const idx = indexByName(c.name);
        const m = idx >= 0 ? PartyState.getMember(idx) : null;
        if (m && !isDown(m) && typeof Poison !== 'undefined' && Poison.is(idx)) {
          const t = Poison.combatTick(idx);                 // o veneno age no começo do turno
          if (t.down) { if (allDown()) return finish('defeat'); pos = (pos + 1) % order.length; continue; }
        }
        if (m && !isDown(m) && typeof Paralysis !== 'undefined' && Paralysis.consume(idx)) { pos = (pos + 1) % order.length; continue; }     // paralisado: perde a vez
        if (m && !isDown(m)) {
          current = { kind: 'party', index: idx, name: c.name };
          phase = 'party'; strikes = 0; sneakUsed = false; turnSeq++;
          strikesAllowed = typeof ClassFeatures !== 'undefined' ? ClassFeatures.attacksPerAction(m) : 1;
          turnStartedAt = clock();
          turnEndsAt = timeLimit === null ? null : turnStartedAt + timeLimit;
          if (PartyState.getSelectedIndex() !== idx) PartyState.select(idx);
          notify();
          return;
        }
      } else {
        const e = enemyOf(c.id);
        if (e) {
          current = { kind: 'enemy', id: c.id };
          phase = 'enemy'; acted = false; turnSeq++;
          Enemies.advanceRows();
          actAt = clock() + ENEMY_WAIT_MS; doneAt = 0;
          notify();
          return;
        }
      }
      pos = (pos + 1) % order.length;
    }
    finish('victory');
  }
  function nextTurn() { pos = (pos + 1) % order.length; beginTurn(); }

  // --- Turno da equipe ---------------------------------------------------------------------------------------------------------------
  // Este personagem pode agir agora? Fora do combate, sempre. Dentro: só o da vez, e só se não estiver caído.
  // kind: 'attack' (um golpe) ou outra coisa (magia, item, habilidade). Depois do primeiro golpe da vez (Ataque Extra) só se pode atacar de novo ou passar.
  function canAct(memberIndex, kind) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    if (isDown(m)) { toast(I18n.t('combat.fallen.cant', { name: nameOf(m) }), 'info'); return { ok: false, reason: 'down' }; }
    if (!active) return { ok: true };
    if (phase !== 'party') { toast(I18n.t('turn.enemyTurn'), 'info'); return { ok: false, reason: 'enemy_turn' }; }
    if (memberIndex !== current.index) {
      toast(I18n.t('turn.notYours', { name: nameOf(m), active: current.name }), 'info');
      return { ok: false, reason: 'not_turn' };
    }
    if (strikes > 0 && kind !== 'attack') { toast(I18n.t('turn.mustAttack', { name: nameOf(m) }), 'info'); return { ok: false, reason: 'attacking' }; }
    return { ok: true };
  }
  // Um golpe de arma da vez foi dado: com Ataque Extra a vez continua até esgotar os golpes; depois passa para o próximo. Devolve true se a vez acabou.
  function strikeDone(memberIndex) {
    if (!active || phase !== 'party' || !current || memberIndex !== current.index) return false;
    strikes++;
    if (strikes < strikesAllowed && foes().length) {
      if (timeLimit !== null) turnEndsAt = clock() + timeLimit;
      toast(I18n.t('feature.extraAttack', { name: current.name }), 'info');
      notify();
      return false;
    }
    return actionDone(memberIndex);
  }
  // O inimigo foi ferido por esse personagem agora (marca para o Ataque Furtivo dos outros). by: posição de quem feriu.
  function noteHit(enemy, by) { if (enemy) hitMarks.set(enemy.id, { seq: turnSeq, by }); }
  // Ferido neste ciclo (o último turno de cada combatente) por OUTRO personagem que não memberIndex?
  function distractedBy(enemy, memberIndex) { const k = enemy && hitMarks.get(enemy.id); return Boolean(k && k.by !== memberIndex && turnSeq - k.seq <= Math.max(order.length, 1)); }
  function sneakAvailable() { return active && !sneakUsed; }
  function useSneak() { sneakUsed = true; }
  // O personagem da vez agiu: passa para o próximo (ou encerra se já não há inimigos).
  function actionDone(memberIndex) {
    if (!active || phase !== 'party' || !current || memberIndex !== current.index) return false;
    if (!foes().length) { finish('victory'); return true; }
    nextTurn();
    return true;
  }
  function pass() {
    if (!active || phase !== 'party') return false;
    toast(I18n.t('turn.passed', { name: current.name }), 'info');
    nextTurn();
    return true;
  }
  function setTimeLimit(ms) { timeLimit = ms === null || ms === undefined ? null : ms; if (active && phase === 'party') turnEndsAt = timeLimit === null ? null : clock() + timeLimit; }
  function remaining() {
    if (!active || phase !== 'party' || turnEndsAt === null) return null;
    return Math.max(0, Math.min(1, (turnEndsAt - clock()) / timeLimit));
  }

  // --- Fuga ----------------------------------------------------------------------------------------------------------------------
  // Um passo para longe dos inimigos: para trás; se não der, para o lado. Só vale uma casa livre, sem porta fechada e sem inimigo ao lado.
  function retreatSpot() {
    const d = DIRECTIONS[player.dir];
    const right = { dx: -d.dy, dy: d.dx };
    const cands = [{ x: player.x - d.dx, y: player.y - d.dy }, { x: player.x - right.dx, y: player.y - right.dy }, { x: player.x + right.dx, y: player.y + right.dy }];
    return cands.find(c => open(c.x, c.y) && !(typeof isBlockedForMove === 'function' && isBlockedForMove(c.x, c.y))
      && !(typeof isAnyDoorCell === 'function' && isAnyDoorCell(c.x, c.y) && !(getDoor(c.x, c.y) || {}).open)
      && !Enemies.all().some(e => Math.abs(e.x - c.x) + Math.abs(e.y - c.y) <= 1)) || null;
  }
  // O personagem da vez tenta fugir: Destreza (oculta) contra uma dificuldade que cresce com os inimigos ao lado (o gigante pesa mais).
  // Sucesso: a luta acaba, a equipe recua uma casa e os inimigos PERSEGUEM (Pursuit). Falha: perde a vez. Sem para onde recuar: não gasta a vez.
  function flee() {
    if (!active || phase !== 'party' || !current) return { ok: false, reason: 'not_turn' };
    const spot = retreatSpot();
    if (!spot) { toast(I18n.t('turn.flee.blocked'), 'warn'); return { ok: false, reason: 'blocked' }; }
    const m = PartyState.getMember(current.index);
    const dc = 8 + Enemies.all().filter(adjacent).reduce((n, e) => n + (EnemyCatalog.get(e.typeId).size >= 4 ? 4 : 2), 0);
    const natural = d20();
    const success = natural === 20 || (natural !== 1 && natural + m.derived.abilities.dex.mod >= dc);
    if (!success) { toast(I18n.t('turn.flee.fail', { name: current.name }), 'warn'); nextTurn(); return { ok: true, fled: false }; }
    const chasers = foes();
    clearEngaged();
    if (typeof Paralysis !== 'undefined') Paralysis.clearAll();
    if (typeof PartyState.setBattle === 'function') PartyState.setBattle(false);
    active = false; phase = 'idle'; current = null; order = [];
    if (timer !== null && typeof clearInterval === 'function') clearInterval(timer);
    timer = null;
    if (typeof Sfx !== 'undefined') Sfx.play('flee');
    toast(I18n.t('turn.flee.success'), 'info');
    if (typeof tryMoveTo === 'function') tryMoveTo(spot.x, spot.y);
    notify();
    for (const fn of endListeners) fn('fled', 0);
    if (typeof Pursuit !== 'undefined') Pursuit.begin(chasers);
    return { ok: true, fled: true, spot };
  }

  // --- Turno do inimigo --------------------------------------------------------------------------------------------------------------
  function pickTarget(e) {
    const alive = members().filter(x => !isDown(x.member));
    const front = alive.filter(x => x.index < CombatRules.FRONT_ROW_SIZE);
    const ranged = e && EnemyCatalog.get(e.typeId).ranged;
    const pool = front.length && !ranged ? front : alive;
    return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
  }
  function open(x, y) { return typeof dungeonMap !== 'undefined' && y >= 0 && y < dungeonMap.length && x >= 0 && x < dungeonMap[y].length && dungeonMap[y][x] === TILE_FREE; }
  function stepToward(e) {
    const dx = player.x - e.x, dy = player.y - e.y;
    const tries = Math.abs(dx) >= Math.abs(dy) ? [[Math.sign(dx), 0], [0, Math.sign(dy)]] : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
    for (const [sx, sy] of tries) {
      if (!sx && !sy) continue;
      const nx = e.x + sx, ny = e.y + sy;
      if (nx === player.x && ny === player.y) continue;
      if (open(nx, ny) && Enemies.move(e, nx, ny)) return true;
    }
    return false;
  }
  function hurt(index, amount, crit, enemyName) {
    const m = PartyState.getMember(index);
    if (!m) return;
    const prog = m.character.progress;
    prog.hp = Math.max(0, prog.hp - amount);
    PartyState.touch();
    const sev = CombatRules.severity(amount, m.derived.maxHp);
    const p = { enemy: enemyName, name: nameOf(m) };
    toast(I18n.t(crit ? 'enemy.hit.crit' : 'enemy.hit', p) + ' ' + I18n.t('enemy.wound.' + sev, p), 'danger');
    for (const fn of hitListeners) fn(index, true);
    if (typeof Sfx !== 'undefined') { if (crit) Sfx.play('impact_crit'); if (prog.hp === 0) Sfx.play('party_fall'); }
    if (prog.hp === 0) toast(I18n.t('combat.fallen', p), 'danger');     // cai (fica no slot, escurecido); morre de vez no fim da batalha (DeathScene)
  }
  // Dreno de vida (espectro, aparição): o golpe que acerta tira Vida MÁXIMA (metade do dano, ao menos 1) até o próximo descanso completo.
  function lifeDrain(index, amount) {
    const m = PartyState.getMember(index);
    if (!m) return;
    const prog = m.character.progress;
    prog.maxHpLoss = (prog.maxHpLoss || 0) + Math.max(1, Math.ceil(amount / 2));
    PartyState.touch();
    if (prog.hp > m.derived.maxHp) prog.hp = m.derived.maxHp;
    PartyState.touch();
    toast(I18n.tg('enemy.lifeDrain', m.character.identity.gender, { name: nameOf(m) }), 'warn');
  }
  // Tática de matilha: o inimigo com packTactics tem vantagem quando há outro inimigo vivo na luta.
  function packTacticsApplies(e, type) { return Boolean(type.packTactics) && foes().some(o => o !== e); }
  // Um inimigo que chega no meio da luta (chamado pelo chefe): entra já engajado, logo depois de quem está agindo.
  function addFoe(e) {
    if (!active || !e) return;
    e.engaged = true; fighters.push(e.typeId);
    order.splice(pos + 1, 0, { kind: 'enemy', id: e.id, total: 0, party: 0 });
  }
  // A explosão do chefe: fere todos os vivos da equipe.
  function hurtAll(amount, enemyName) { members().forEach(x => { if (!isDown(x.member)) hurt(x.index, amount, false, enemyName); }); if (typeof CombatFx !== 'undefined') CombatFx.play('arcane', { from: 'enemy' }); }
  function act(now) {
    acted = true;
    const e = enemyOf(current.id);
    if (!e) { doneAt = now; return; }
    const type = EnemyCatalog.get(e.typeId);
    const st = typeof Status !== 'undefined' ? Status.startTurn(e, rng) : { skip: false, weakened: false };
    if (st.skip) { toast(I18n.t('status.skip.' + st.kind, { enemy: type.name }), 'info'); doneAt = now + 700; return; }     // dormindo, atordoado, lento ou confuso: perde a vez
    const backBlocked = (e.slot >> 1) === 1 && Enemies.all().some(o => o !== e && o.x === e.x && o.y === e.y && (o.slot >> 1) === 0);
    if (backBlocked) { doneAt = now + 150; return; }                  // segunda fileira sem arma de alcance: espera a vez dela chegar
    if (!adjacent(e)) {
      let stepped = false;
      for (let k = 0; k < (type.moves || 1) && !adjacent(e); k++) { if (stepToward(e)) stepped = true; else break; }     // o lobo anda 2 casas por turno
      doneAt = now + (stepped ? ENEMY_STEP_MS : 150);
      if (typeof renderFirstPerson === 'function') renderFirstPerson();
      return;
    }
    if (type.boss && typeof Bosses !== 'undefined' && Bosses.takeTurn(e, type, { add: addFoe, hurtAll })) { doneAt = now + 1100; return; }     // o chefe usa a ação em algo especial
    const target = pickTarget(e);
    if (!target) { doneAt = now; return; }
    let natural = d20();
    const advantage = packTacticsApplies(e, type), disadvantage = st.weakened;
    if (advantage && !disadvantage) natural = Math.max(natural, d20());         // tática de matilha: vantagem (o melhor de dois dados)
    else if (disadvantage && !advantage) natural = Math.min(natural, d20());    // enfraquecido (Maldição): desvantagem (o pior de dois)
    const crit = natural === 20, fumble = natural === 1;
    const ac = target.member.derived.armorClass;
    const hit = crit || (!fumble && natural + type.attackBonus >= ac);
    let amount = 0, dodged = false;
    if (hit) { amount = PartyInventory.rollDice(type.damage, rng) + (crit ? PartyInventory.rollDice(type.damage, rng) : 0) + (type.damageBonus || 0) + (e.dmgBonus || 0); amount = Math.max(1, amount);
      if (typeof ClassFeatures !== 'undefined') { const d = ClassFeatures.uncannyDodge(target.member, amount); amount = d.amount; dodged = d.dodged; } }
    const p = { enemy: type.name, name: nameOf(target.member) };
    // a mordida venenosa: o teste de resistência (Constituição, oculto) é rolado agora, para a animação já mostrar a gosma verde
    let venom = false, resisted = false;
    if (hit && type.poison && typeof Poison !== 'undefined' && target.member.character.progress.hp - amount > 0 && !Poison.is(target.index)) {
      if (Poison.resists(target.member, type.poison.dc, rng)) resisted = true; else venom = true;
    }
    // as garras do carniçal: o teste de Constituição também é rolado agora
    let paralyzes = false, paralysisResisted = false;
    if (hit && type.paralyze && typeof Paralysis !== 'undefined' && target.member.character.progress.hp - amount > 0 && !Paralysis.is(target.index)) {
      if (Paralysis.resists(target.member, type.paralyze.dc, rng)) paralysisResisted = true; else paralyzes = true;
    }
    e.fxKind = venom ? 'venom' : null;
    Enemies.startAttack(e, hit ? 'hit' : 'miss');
    e.onImpact = () => {
      if (!active) return;
      if (hit) {
        if (dodged) toast(I18n.tg('feature.uncannyDodge', target.member.character.identity.gender, { name: nameOf(target.member) }), 'info');
        hurt(target.index, amount, crit, type.name);
        if (venom) Poison.apply(target.index);
        else if (resisted) toast(I18n.tg('poison.resisted', target.member.character.identity.gender, { name: nameOf(target.member) }), 'info');
        if (type.lifeDrain) lifeDrain(target.index, amount);                // o toque drena a Vida máxima até o descanso
        if (type.drain && typeof PartyFatigue !== 'undefined' && PartyFatigue.drain(target.index, type.drain.fatigue) > 0) toast(I18n.t('enemy.drain', p), 'warn');   // o toque da sombra suga a Fadiga
        if (paralyzes && typeof Paralysis !== 'undefined') Paralysis.apply(target.index, type.paralyze.turns);
        else if (paralysisResisted) toast(I18n.tg('paralysis.resisted', target.member.character.identity.gender, { name: nameOf(target.member) }), 'info');
      } else { toast(I18n.t('enemy.miss', p), 'info'); for (const fn of hitListeners) fn(target.index, false); }
    };
    doneAt = now + EnemyCatalog.duration(type.attack) + ENEMY_PAD_MS;
  }

  function paused() { return (typeof BossScene !== 'undefined' && BossScene.isOpen()) || (typeof StoryScene !== 'undefined' && StoryScene.isOpen()) || (typeof document !== 'undefined' && document && document.hidden === true) || (typeof GameSettings !== 'undefined' && GameSettings.isOpen()); }   // aba escondida ou janela de Configurações aberta: o relógio do turno para
  function tick(now) {
    if (!active) return;
    const dt = now - lastTick; lastTick = now;
    if (paused()) { if (turnEndsAt !== null) turnEndsAt += dt; actAt += dt; if (doneAt) doneAt += dt; return; }
    if (phase === 'party') {
      if (turnEndsAt !== null && now >= turnEndsAt) { toast(I18n.t('turn.lost', { name: current.name }), 'warn'); nextTurn(); return; }
    } else if (phase === 'enemy') {
      if (!acted && now >= actAt) act(now);
      else if (acted && now >= doneAt) {
        if (allDown()) return finish('defeat');
        if (!foes().length) return finish('victory');
        nextTurn();
        return;
      }
    }
    for (const fn of tickListeners) fn(remaining());
  }

  function finish(result) {
    const wasActive = active;
    if (typeof Paralysis !== 'undefined') Paralysis.clearAll();
    clearEngaged();
    if (typeof PartyState.setBattle === 'function') PartyState.setBattle(false);
    active = false; phase = 'idle'; current = null;
    if (timer !== null && typeof clearInterval === 'function') clearInterval(timer);
    timer = null;
    if (!wasActive) return;
    let coins = 0;
    if (result === 'victory') {
      for (const id of fighters) {
        const c = EnemyCatalog.get(id).coins;
        if (c) coins += c[0] + Math.floor(rng() * (c[1] - c[0] + 1));
      }
      if (coins > 0) PartyInventory.receiveCoin(coins);
      if (typeof Leveling !== 'undefined') Leveling.awardEnemies(fighters);          // o XP dos inimigos, dividido entre os vivos
      if (typeof Sfx !== 'undefined') Sfx.play('victory');
      toast(I18n.t('combat.victory'), 'success');
      if (coins > 0) toast(I18n.t('combat.victory.coins', { n: coins }), 'success');
    } else {
      if (typeof Sfx !== 'undefined') Sfx.play('defeat');
      toast(I18n.t('combat.defeat.toast'), 'danger');
    }
    notify();
    if (typeof Bosses !== 'undefined') Bosses.onBattleEnd(result);          // o chefe caiu? a saída se abre
    for (const fn of endListeners) fn(result, coins);
  }

  return {
    TURN_MS, ENEMY_WAIT_MS, start, check, stop, flee, stepToward, adjacent, isActive, inFight, engageable, visibleAhead, foes, ENGAGE_RANGE, activeIndex, canAct, actionDone, strikeDone, noteHit, distractedBy, sneakAvailable, useSneak, pass, tick, remaining, setTimeLimit,
    phase: () => phase, order: () => order.slice(), current: () => current,
    onChange: fn => listeners.push(fn), onTick: fn => tickListeners.push(fn), onHit: fn => hitListeners.push(fn), onEnd: fn => endListeners.push(fn),
    setClock: fn => { clock = fn; }, setRng: fn => { rng = fn; }
  };
})();
