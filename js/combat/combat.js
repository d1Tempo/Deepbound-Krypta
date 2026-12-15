/**
 * js/combat/combat.js
 * Ataque dos personagens contra os inimigos (Etapa 2). Dois jeitos de atacar:
 *   1. clicar no inimigo na tela: o personagem SELECIONADO ataca aquele inimigo;
 *   2. botão ⚔ no cartão de um personagem: aquele personagem ataca o alvo atual (o último escolhido) ou, sem alvo, o primeiro inimigo ao alcance.
 * Aplica as regras de CombatRules (alcance, fileira de trás, acerto, dano), fere o inimigo, toca o efeito na tela (sangue se acertou,
 * vento se errou, saindo do inimigo), gasta a arma e conta o resultado em palavras, SEM números. Depois de atacar, o personagem leva um
 * instante para se recuperar (ATTACK_LOCK_MS); o combate por turnos (Etapa 3) vai trocar esse intervalo pela ordem dos turnos.
 * Em combate por turnos (Turns), só o personagem da vez ataca e o ataque gasta o turno; atacar primeiro abre o combate. Atacar custa Fadiga.
 * Retaguarda da equipe (posições 2 e 3) só ataca com arma de longo alcance; arco, besta e funda gastam munição da bolsa de quem atira.
 * Depende de PartyState, PartyInventory, Enemies, EnemyCatalog, CombatRules, CombatFx, I18n e showToast.
 */
const Combat = (function () {
  const ATTACK_LOCK_MS = 900;
  const lockedUntil = {};           // por nome do personagem (a posição pode mudar com a troca de lugar)
  const listeners = [];
  let clock = () => Date.now();

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind); }
  function nameOf(member) { return member.character.identity.name; }
  function isReady(member) { return (lockedUntil[nameOf(member)] || 0) <= clock(); }
  function onAttack(fn) { listeners.push(fn); }

  function distanceTo(enemy) {
    return CombatRules.distanceAhead(player, DIRECTIONS, enemy);
  }
  function reachability(member, enemy) {
    return CombatRules.canReach(CombatRules.profile(member), enemy, distanceTo(enemy), Enemies.all());
  }
  // Alvo padrão: o escolhido, se vivo e ao alcance; senão o primeiro ao alcance (frente antes de trás, esquerda antes de direita).
  function defaultTarget(member) {
    const t = Enemies.getTarget();
    if (t && reachability(member, t).ok) return t;
    const order = Enemies.all().slice().sort((a, b) => ((a.slot >> 1) - (b.slot >> 1)) || ((a.slot & 1) - (b.slot & 1)));
    const near = order.filter(e => distanceTo(e) !== null).sort((a, b) => distanceTo(a) - distanceTo(b));
    return near.find(e => reachability(member, e).ok) || null;
  }

  function reasonMessage(reason, member, enemy) {
    const p = { name: nameOf(member), enemy: EnemyCatalog.get(enemy.typeId).name };
    const key = { not_in_line: 'combat.notInLine', too_far: 'combat.tooFar', back_row: 'combat.backRow' }[reason] || 'combat.failed';
    return I18n.t(key, p);
  }

  // O personagem da posição memberIndex ataca. enemy (opcional): o alvo; sem ele, o alvo padrão. opts.rng: para os testes.
  function attack(memberIndex, enemy, opts) {
    const member = PartyState.getMember(memberIndex);
    if (!member) return { ok: false, reason: 'no_member' };
    if (!Enemies.all().length) { toast(I18n.t('combat.noEnemy'), 'info'); return { ok: false, reason: 'no_enemy' }; }
    const turns = typeof Turns !== 'undefined';
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'down' }; }
    if (turns && Turns.isActive()) { const g = Turns.canAct(memberIndex, 'attack'); if (!g.ok) return g; }     // em combate: só o personagem da vez
    const inTurns = turns && Turns.isActive();
    if (!inTurns && !isReady(member)) { toast(I18n.t('combat.busy', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'busy' }; }
    const early = CombatRules.profile(member);
    if (!CombatRules.canStrike(early, memberIndex)) { toast(I18n.t('combat.partyBack', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'party_back' }; }
    const target = enemy || defaultTarget(member);
    if (!target) {
      // nenhum ao alcance: explica o motivo com o inimigo mais próximo
      const first = Enemies.all()[0];
      const why = CombatRules.canReach(CombatRules.profile(member), first, distanceTo(first), Enemies.all());
      toast(reasonMessage(why.reason || 'too_far', member, first), 'info');
      return { ok: false, reason: why.reason || 'too_far' };
    }
    const prof = CombatRules.profile(member);
    const reach = CombatRules.canReach(prof, target, distanceTo(target), Enemies.all());
    if (!reach.ok) { toast(reasonMessage(reach.reason, member, target), 'info'); return { ok: false, reason: reach.reason }; }

    if (prof.ammoType && PartyInventory.ammoCount(memberIndex, prof.ammoType) < 1) {
      toast(I18n.t('combat.noAmmo', { name: nameOf(member), weapon: prof.weapon.name }), 'info');
      return { ok: false, reason: 'no_ammo' };
    }

    if (turns && !Turns.isActive()) Turns.start({ opener: memberIndex });     // atacar primeiro abre o combate, com este personagem agindo antes
    const type = EnemyCatalog.get(target.typeId);
    const rng = opts && opts.rng;
    const res = CombatRules.resolve(prof, type, rng);
    const turnBased = turns && Turns.isActive();
    if (!turnBased) lockedUntil[nameOf(member)] = clock() + ATTACK_LOCK_MS;     // sem turnos, só um intervalo entre golpes
    if (typeof PartyFatigue !== 'undefined') PartyFatigue.weaponStrike(memberIndex, prof.weapon);   // 1 de Fadiga a cada 4 ou 5 golpes
    Enemies.setTarget(target);
    const p = { name: nameOf(member), enemy: type.name, weapon: prof.weapon ? prof.weapon.name : '' };

    if (typeof Sfx !== 'undefined') Sfx.play(prof.unarmed ? 'swing_unarmed' : ({ arrow: 'bow_shot', bolt: 'crossbow_shot', sling_bullet: 'sling_shot' }[prof.ammoType] || 'swing_melee'));
    let killed = false, wear = null, ammoLeft = null, fortified = false;
    if (prof.ammoType) ammoLeft = PartyInventory.spendAmmo(memberIndex, prof.ammoType).left;   // o disparo gasta a munição, acertando ou não
    let smite = null;
    if (res.hit && typeof PaladinPowers !== 'undefined') smite = PaladinPowers.consume(memberIndex, prof, type, rng);   // Punição Divina preparada: dano radiante extra
    const sneak = res.hit && typeof ClassFeatures !== 'undefined' ? ClassFeatures.sneakAttack(memberIndex, prof, target, res, rng) : null;   // Ataque Furtivo do ladino
    const holy = res.hit && typeof ClassFeatures !== 'undefined' ? ClassFeatures.divineStrike(member, prof, type, rng) : null;     // Golpe Divino do clérigo
    const favored = res.hit && typeof ClassFeatures !== 'undefined' ? ClassFeatures.favoredBonus(member, type) : 0;                // Inimigo Favorito do patrulheiro
    const damage = res.damage + (smite ? smite.damage : 0) + (sneak ? sneak.damage : 0) + (holy ? holy.damage : 0) + favored;
    if (res.hit) {
      const r = Enemies.damage(target, damage, { rng, damageType: prof.unarmed ? 'bludgeoning' : (prof.weapon && prof.weapon.damageType), noFortitude: Boolean(smite) || res.crit });
      killed = r.killed;
      if (r.fortified) fortified = true;
      if (typeof Turns !== 'undefined' && Turns.noteHit) Turns.noteHit(target, memberIndex);
      if (prof.weapon) wear = PartyInventory.wearWeapon(memberIndex, prof.handId, 1);
    }
    // efeito na tela, saindo do inimigo: sangue se acertou, vento se errou
    if (typeof CombatFx !== 'undefined') {
      const at = target.screen || { x: 0.5, y: 0.5 };
      CombatFx.play(res.hit ? 'blood' : 'wind', { from: 'party', ox: at.x, oy: at.y });
      if (smite) CombatFx.play('holy', { from: 'party', targets: [at], ox: at.x, oy: at.y });
    }

    // o resultado em palavras
    if (res.hit) {
      const sev = CombatRules.severity(damage, type.hp);
      let msg = I18n.t(res.crit ? 'combat.hit.crit' : 'combat.hit', p);
      if (!killed) msg += ' ' + I18n.t('combat.wound.' + sev, p);
      else msg += ' ' + I18n.t('combat.kill', p);
      if (res.affinity) msg += ' ' + I18n.t('combat.affinity.' + res.affinity, p);
      if (smite) msg += ' ' + I18n.t('power.smite.hit', p);
      if (sneak) msg += ' ' + I18n.t('feature.sneak.hit', p);
      if (holy) msg += ' ' + I18n.t('feature.divineStrike.hit', p);
      if (favored) msg += ' ' + I18n.tg('feature.favored.hit', member.character.identity.gender, p);
      if (fortified) msg += ' ' + I18n.t('undead.fortitude', p);
      toast(msg, killed ? 'success' : 'info');
    } else {
      toast(I18n.t(res.fumble ? 'combat.miss.fumble' : 'combat.miss', p), 'info');
    }
    if (ammoLeft === 0) toast(I18n.t('combat.ammo.last', p), 'warn');
    if (res.hit && res.crit && typeof Sfx !== 'undefined') Sfx.play('impact_crit');
    if (wear && wear.broken) { if (typeof Sfx !== 'undefined') Sfx.play('weapon_break'); toast(I18n.t('combat.weapon.broke', p), 'danger'); }
    else if (wear && wear.low) toast(I18n.t('combat.weapon.low', p), 'warn');

    const result = { ok: true, hit: res.hit, crit: res.crit, fumble: res.fumble, killed, damage, smite: Boolean(smite), sneak: Boolean(sneak), enemyId: target.id, weaponBroken: Boolean(wear && wear.broken), ammoLeft };
    for (const fn of listeners) fn(memberIndex, result);
    if (turnBased) Turns.strikeDone(memberIndex);                 // atacar gasta o turno (com Ataque Extra, só o segundo golpe)
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    return result;
  }

  // --- Magias de ataque ----------------------------------------------------------------------------------------------------------
  // O personagem conjura uma magia de ataque (sua, de SpellCatalog.forMember, ou a de um pergaminho: opts.scroll). O alvo é o dado ou o
  // alvo padrão; magia alcança até 4 casas e a fileira de trás; área atinge a casa toda ou a linha. Gasta Fadiga (pergaminho não) e o turno.
  function cast(memberIndex, spellId, enemy, opts) {
    const o = opts || {};
    const member = PartyState.getMember(memberIndex);
    const spell = o.scroll ? SpellCatalog.get(spellId) : SpellCatalog.forCaster(member, spellId);       // magia do personagem: na força do nível dele; pergaminho: a base
    if (!member || !spell) return { ok: false, reason: 'no_spell' };
    if (!Enemies.all().length) { if (!o.scroll) toast(I18n.t('combat.noEnemy'), 'info'); return { ok: false, reason: 'no_enemy' }; }
    const caster = member.derived.spellcasting;
    if (!caster) { toast(I18n.t('spell.cannot', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'cannot_cast' }; }
    if (!o.scroll && !SpellCatalog.forMember(member).some(s => s.id === spellId)) { toast(I18n.t('spell.unknown', { name: nameOf(member), spell: spell.name }), 'info'); return { ok: false, reason: 'unknown_spell' }; }
    const turns = typeof Turns !== 'undefined';
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'down' }; }
    const wasActive = turns && Turns.isActive();
    if (wasActive) { const g = Turns.canAct(memberIndex); if (!g.ok) return g; }
    if (!wasActive && !isReady(member)) { toast(I18n.t('combat.busy', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'busy' }; }

    const prof = { magic: true, ranged: false };
    let target = enemy || null;
    if (!target) {
      const t = Enemies.getTarget();
      if (t && CombatRules.canReach(prof, t, distanceTo(t), Enemies.all()).ok) target = t;
      else target = Enemies.all().filter(e => distanceTo(e) !== null && CombatRules.canReach(prof, e, distanceTo(e), Enemies.all()).ok)
        .sort((a, b) => (distanceTo(a) - distanceTo(b)) || ((a.slot >> 1) - (b.slot >> 1)) || ((a.slot & 1) - (b.slot & 1)))[0] || null;
    }
    if (!target) {
      const first = Enemies.all()[0];
      const why = CombatRules.canReach(prof, first, distanceTo(first), Enemies.all());
      if (!o.scroll) toast(reasonMessage(why.reason || 'too_far', member, first), 'info');
      return { ok: false, reason: why.reason || 'too_far' };
    }
    const reach = CombatRules.canReach(prof, target, distanceTo(target), Enemies.all());
    if (!reach.ok) { if (!o.scroll) toast(reasonMessage(reach.reason, member, target), 'info'); return { ok: false, reason: reach.reason }; }

    if (turns && !Turns.isActive()) Turns.start({ opener: memberIndex });
    const turnBased = turns && Turns.isActive();
    if (!turnBased) lockedUntil[nameOf(member)] = clock() + ATTACK_LOCK_MS;
    if (!o.scroll && typeof PartyFatigue !== 'undefined') PartyFatigue.spendForAction(memberIndex, spell.cost);
    Enemies.setTarget(target);

    const hit = CombatRules.spellTargets(spell, target, Enemies.all(), e => distanceTo(e));
    const rolls = CombatRules.resolveSpell(spell, { attackBonus: caster.attackBonus, saveDc: caster.saveDc, sculpt: typeof ClassFeatures !== 'undefined' && ClassFeatures.sculpts(member, spell) }, spell.roll === 'save' || spell.roll === 'control' ? hit : [target], o.rng);
    const p = { name: nameOf(member), spell: spell.name };
    let hurtCount = 0, killed = 0, affected = 0;
    const isControl = spell.roll === 'control';
    for (const r of rolls) {
      if (isControl) {                                                 // controle: sem dano; o estado vale se o inimigo não resistiu
        if (r.applied && typeof Status !== 'undefined' && Status.apply(r.enemy, spell.control.kind, spell.control.dur)) { affected++; r.controlled = true; }
        continue;
      }
      if (!r.hit) continue;
      hurtCount++;
      if (typeof ClassFeatures !== 'undefined') r.damage += ClassFeatures.spellBonus(member, spell);     // Evocação Potente
      const dr = Enemies.damage(r.enemy, r.damage, { rng: o.rng, damageType: spell.damageType });
      if (turns && Turns.noteHit) Turns.noteHit(r.enemy, memberIndex);
      if (dr.fortified) toast(I18n.t('undead.fortitude', { enemy: EnemyCatalog.get(r.enemy.typeId).name }), 'info');
      if (dr.killed) { killed++; r.killed = true; }
      else if (spell.control && typeof Status !== 'undefined' && Status.apply(r.enemy, spell.control.kind, spell.control.dur)) { affected++; r.controlled = true; }   // o Raio de Gelo também deixa lento
    }
    // a animação: um ponto da tela por inimigo atingido (ou por alvo, se ninguém foi)
    if (typeof CombatFx !== 'undefined') {
      const worked = r => r.hit || r.controlled;
      const spots = (rolls.some(worked) ? rolls.filter(worked) : rolls).map(r => r.enemy.screen || { x: 0.5, y: 0.5 });
      CombatFx.play(spell.element, { from: 'party', targets: spots, big: spell.area !== 'single', ox: spots[0].x, oy: spots[0].y });
    }
    // o resultado em palavras
    toast(I18n.t('spell.cast', p), 'info');
    if (isControl) {
      if (spell.area === 'single') {
        const r = rolls[0];
        const q = Object.assign({ enemy: EnemyCatalog.get(r.enemy.typeId).name }, p);
        toast(I18n.t(r.controlled ? 'spell.control.' + spell.control.kind + '.one' : (r.immune ? 'spell.immune' : 'spell.resisted'), q), r.controlled ? 'success' : 'info');
      } else toast(affected === 0 ? I18n.t('spell.control.none', p) : I18n.t(affected === 1 ? 'spell.control.' + spell.control.kind + '.one.area' : 'spell.control.' + spell.control.kind + '.many', { n: affected }), affected ? 'success' : 'info');
    } else if (spell.area === 'single') {
      const r = rolls[0];
      const en = EnemyCatalog.get(r.enemy.typeId);
      const q = Object.assign({ enemy: en.name }, p);
      if (r.hit) {
        let msg = I18n.t('spell.hit', q) + ' ' + (r.killed ? I18n.t('combat.kill', q) : I18n.t('combat.wound.' + CombatRules.severity(r.damage, en.hp), q));
        if (r.affinity) msg += ' ' + I18n.t('combat.affinity.' + r.affinity, q);
        toast(msg, r.killed ? 'success' : 'info');
        if (r.controlled) toast(I18n.t('spell.control.' + spell.control.kind + '.one', q), 'success');
      } else toast(I18n.t(r.saved ? 'spell.resisted' : 'spell.miss', q), 'info');
    } else if (hurtCount === 0) toast(I18n.t('spell.area.none', p), 'info');
    else {
      toast(I18n.t(hurtCount === 1 ? 'spell.area.one' : 'spell.area.many', { n: hurtCount }), 'info');
      if (killed > 0) toast(I18n.t(killed === 1 ? 'spell.area.kill.one' : 'spell.area.kill.many', { n: killed }), 'success');
    }
    const result = { ok: true, spell: spellId, hit: hurtCount > 0 || affected > 0, hurt: hurtCount, affected, killed, kind: 'attack_spell', silent: true };
    for (const fn of listeners) fn(memberIndex, result);
    if (turnBased && (!o.scroll || !wasActive)) Turns.actionDone(memberIndex);     // o pergaminho já gasta o turno em PartyInventory.use
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    return result;
  }

  // --- Magia de cura (clérigo) ---------------------------------------------------------------------------------------------------
  // O personagem conjura Curar Ferimentos num aliado (targetIndex): recupera Vida (1d8 + Sabedoria) e cessa o veneno. Funciona também fora
  // do combate. Em combate gasta o turno; gasta Fadiga. Sem nada a curar (Vida cheia e sem veneno) a magia não é conjurada.
  function heal(memberIndex, spellId, targetIndex, opts) {
    const o = opts || {};
    const member = PartyState.getMember(memberIndex);
    const target = PartyState.getMember(targetIndex);
    const spell = SpellCatalog.forCaster(member, spellId);
    if (!member || !target || !spell || !spell.heal) return { ok: false, reason: 'no_spell' };
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'down' }; }
    if (!SpellCatalog.forMember(member).some(s => s.id === spellId)) { toast(I18n.t('spell.unknown', { name: nameOf(member), spell: spell.name }), 'info'); return { ok: false, reason: 'unknown_spell' }; }
    const turns = typeof Turns !== 'undefined' && Turns.isActive();
    if (turns) { const g = Turns.canAct(memberIndex); if (!g.ok) return g; }
    const prog = target.character.progress;
    const room = target.derived.maxHp - prog.hp;
    if (room <= 0 && !prog.poison) { toast(I18n.t('spell.heal.none', { name: nameOf(member), target: nameOf(target) }), 'info'); return { ok: false, reason: 'nothing_to_heal' }; }
    if (typeof PartyFatigue !== 'undefined') PartyFatigue.spendForAction(memberIndex, spell.cost);
    const roll = PartyInventory.castCheck(member, spell.id);
    if (!roll.success) {                // o teste de conjuração falhou: a Fadiga já foi gasta, mas ninguém é curado
      if (roll.fumble && typeof PartyFatigue !== 'undefined') PartyFatigue.spendForAction(memberIndex, PartyInventory.FUMBLE_FP);
      toast(I18n.t(roll.fumble ? 'spell.heal.fumble' : 'spell.heal.fizzle', { name: nameOf(member), spell: spell.name, target: nameOf(target) }), 'warn');
      const failed = { ok: false, reason: 'fizzled', spell: spellId, targetIndex, kind: 'heal_spell', roll };
      for (const fn of listeners) fn(memberIndex, failed);
      if (turns) Turns.actionDone(memberIndex);
      return failed;
    }
    const mod = member.derived.abilities[member.derived.spellcasting.ability].mod;
    const bonus = typeof ClassFeatures !== 'undefined' ? ClassFeatures.healBonus(member, spell) : 0;        // Domínio da Vida
    const amount = Math.min(room, Math.max(1, PartyInventory.rollDice(spell.dice, o.rng) + mod + bonus));
    prog.hp += amount;
    if (typeof ClassFeatures !== 'undefined' && ClassFeatures.blessedHeal(memberIndex, targetIndex) > 0) toast(I18n.tg('feature.blessedHealer', member.character.identity.gender, { name: nameOf(member) }), 'success');
    const cured = typeof Poison !== 'undefined' ? Poison.cure(targetIndex, spell.id === 'lay_on_hands' ? 'paladin' : 'cleric') : false;
    if (typeof PartyHud !== 'undefined' && PartyHud.sparkle) PartyHud.sparkle(targetIndex);      // estrelinhas no cartão de quem foi curado
    PartyState.touch();
    if (typeof Sfx !== 'undefined') Sfx.play('spell_heal');
    toast(I18n.t(amount > 0 ? 'spell.heal' : 'spell.heal.cure', { name: nameOf(member), spell: spell.name, target: nameOf(target) }), 'success');
    const result = { ok: true, spell: spellId, amount, curedPoison: cured, targetIndex, kind: 'heal_spell' };
    for (const fn of listeners) fn(memberIndex, result);
    if (turns) Turns.actionDone(memberIndex);
    return result;
  }

  return { ATTACK_LOCK_MS, cast, heal, attack, defaultTarget, reachability, isReady, onAttack, distanceTo, setClock: fn => { clock = fn; } };
})();
