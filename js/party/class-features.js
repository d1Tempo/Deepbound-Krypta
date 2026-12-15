/**
 * js/party/class-features.js
 * Traços de classe com efeito no combate (os demais ainda são só texto na ficha). Hoje:
 *  - ATAQUE EXTRA (guerreiro, paladino e patrulheiro, nível 5): a ação de atacar vale DUAS vezes. O personagem ataca, continua com a vez, e ataca de novo
 *    (Turns.strikeDone). Depois do primeiro golpe só pode atacar de novo ou passar a vez: magias e outras ações ficam para o turno seguinte.
 *  - ATAQUE FURTIVO (ladino): uma vez por turno, o golpe que ACERTA causa dano extra (a derived.sneakAttackDice: 1d6, +1d6 a cada 2 níveis) se a arma for
 *    de acuidade (finesse) ou de disparo e o alvo estiver DISTRAÍDO: dormindo ou atordoado, ou já ferido neste ciclo por OUTRO personagem da equipe. Crítico dobra os dados.
 *    O resultado é dito em palavras ("acha uma brecha"), sem números.
 *  - TESTES DE RESISTÊNCIA (veneno e paralisia, Constituição), via ClassFeatures.save: Indomável (guerreiro 9: repete o teste que falhou, uma vez por descanso),
 *    Aura de Proteção (paladino 6: todos da equipe somam o Carisma dele) e Saúde Divina (paladino: nunca é envenenado).
 *  - Esquiva Sobrenatural (ladino 5): uma vez por batalha, o primeiro golpe que o atinge causa metade do dano.
 *  - Recuperação Arcana (mago 1): ao fim de um descanso completo o mago recupera um pouco mais de Fadiga (onRest).
 *  - Evocação Potente (mago 10): magias de dano somam a Inteligência ao dano. Esculpir Magias (mago 6): inimigos pegos por magia de área resistem com desvantagem.
 *  - Domínio da Vida (clérigo 1): a cura do clérigo cura mais. Curandeiro Abençoado (clérigo 6): ao curar outro, ele mesmo se cura um pouco.
 *  - Golpe Divino (clérigo 8): o golpe de arma que acerta soma dano radiante. Canalizar Divindade (clérigo 2, poder 'turn', uma ou duas vezes por descanso) expulsa os
 *    mortos-vivos da luta (perdem a vez); com Destruir Mortos-Vivos (clérigo 5) os fracos são destruídos. Chefes não são afetados.
 *  - Inimigo Favorito (patrulheiro 1; um segundo tipo no 6): dano extra contra um tipo de criatura (fera, morto-vivo, humanoide), escolhido pelo nome do personagem.
 *  - Aura de Coragem (paladino 10): a equipe tem vantagem contra paralisia.
 * Depende de PartyState, PartyInventory (rollDice), CombatRules (applyAffinity), Status, Turns, Enemies, EnemyCatalog, I18n.
 */
const ClassFeatures = (function () {
  function has(member, id) { return Boolean(member && member.derived && member.derived.features.some(f => f.id === id)); }
  // Quantos golpes a ação de atacar dá.
  function attacksPerAction(member) { return has(member, 'extra_attack') ? 2 : 1; }

  function diceOf(member) { return member && member.derived ? member.derived.sneakAttackDice : null; }
  function weaponFits(prof) {
    const w = prof && prof.weapon;
    return Boolean(w && (w.kind === 'ranged' || (w.properties || []).includes('finesse')));
  }
  // O motivo de o alvo estar distraído para o ladino da posição memberIndex ('asleep' | 'stunned' | 'ally'), ou null.
  function distraction(memberIndex, target) {
    if (typeof Status !== 'undefined') {
      if (Status.has(target, 'asleep')) return 'asleep';
      if (Status.has(target, 'stunned')) return 'stunned';
    }
    if (typeof Turns !== 'undefined' && Turns.distractedBy && Turns.distractedBy(target, memberIndex)) return 'ally';
    return null;
  }
  // O ataque furtivo vale para este golpe? (sem gastar nada) Devolve { dice, reason } ou null.
  function sneakPreview(memberIndex, prof, target) {
    const member = PartyState.getMember(memberIndex);
    const dice = diceOf(member);
    if (!dice || !weaponFits(prof) || !target) return null;
    if (typeof Turns === 'undefined' || !Turns.isActive() || !Turns.sneakAvailable()) return null;
    const reason = distraction(memberIndex, target);
    return reason ? { dice, reason } : null;
  }
  // O golpe acertou: se o furtivo vale, gasta-o (uma vez por turno) e devolve { damage, reason }; senão null. res: o resultado de CombatRules.resolve (crit, affinity).
  function sneakAttack(memberIndex, prof, target, res, rng) {
    if (!res || !res.hit) return null;
    const pre = sneakPreview(memberIndex, prof, target);
    if (!pre) return null;
    const roll = PartyInventory.rollDice(pre.dice, rng) + (res.crit ? PartyInventory.rollDice(pre.dice, rng) : 0);
    Turns.useSneak();
    return { damage: CombatRules.applyAffinity(Math.max(1, roll), res.affinity), reason: pre.reason };
  }
  // Média do dano furtivo (para a dica de batalha).
  function sneakAverage(dice) { const m = /^(\d+)d(\d+)$/.exec(dice || ''); return m ? Number(m[1]) * (Number(m[2]) + 1) / 2 : 0; }

  // ---------- Estado de usos ("uma vez por descanso" / "uma vez por batalha"), por nome do personagem.
  const restUsed = {}, battleUsed = {};
  function nameOf(m) { return m.character.identity.name; }
  function firstName(m) { return nameOf(m).split(' ')[0]; }
  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function used(map, m, id) { return map[nameOf(m) + ':' + id] || 0; }
  function spend(map, m, id) { map[nameOf(m) + ':' + id] = used(map, m, id) + 1; }
  function onBattleStart() { for (const k of Object.keys(battleUsed)) delete battleUsed[k]; }
  function reset() { for (const k of Object.keys(restUsed)) delete restUsed[k]; onBattleStart(); }

  // ---------- Testes de resistência (Constituição) contra veneno e paralisia. dc: dificuldade; kind: 'poison' | 'paralysis'. Devolve true se resistiu.
  function members() { return typeof PartyState !== 'undefined' ? PartyState.getMembers().filter(m => m && m.character.progress.hp > 0) : []; }
  function auraBonus(member) {
    let best = 0;
    for (const m of members()) if (has(m, 'aura_of_protection') && m.derived.abilities.cha) best = Math.max(best, m.derived.abilities.cha.mod);
    return best;
  }
  function save(member, dc, rng, kind) {
    const random = rng || Rng.random;
    if (kind === 'poison' && has(member, 'divine_health')) return true;               // Saúde Divina: veneno não pega
    const bonus = member.derived.abilities.con.mod + auraBonus(member);
    const roll = () => 1 + Math.floor(random() * 20);
    let natural = roll();
    if (kind === 'paralysis' && members().some(m => has(m, 'aura_of_courage'))) natural = Math.max(natural, roll());     // Aura de Coragem: vantagem
    if (natural + bonus >= dc) return true;
    if (has(member, 'indomitable') && !used(restUsed, member, 'indomitable')) {        // Indomável: repete o teste que falhou
      spend(restUsed, member, 'indomitable');
      toast(I18n.tg('feature.indomitable', member.character.identity.gender, { name: firstName(member) }), 'info');
      return roll() + bonus >= dc;
    }
    return false;
  }

  // ---------- Esquiva Sobrenatural: devolve o dano (pela metade se a esquiva valeu) e se esquivou.
  function uncannyDodge(member, amount) {
    if (!has(member, 'uncanny_dodge') || amount < 2 || used(battleUsed, member, 'uncanny_dodge')) return { amount, dodged: false };
    spend(battleUsed, member, 'uncanny_dodge');
    return { amount: Math.max(1, Math.floor(amount / 2)), dodged: true };
  }

  // ---------- Descanso: Recuperação Arcana. result: o resultado de PartyFatigue.rest() (completo). Devolve quanto de Fadiga cada mago recuperou a mais.
  function onRest(result) {
    reset();
    if (!result || !result.completed) return;
    PartyState.getMembers().forEach((m, i) => {
      if (!m || !has(m, 'arcane_recovery') || m.character.progress.hp <= 0) return;
      const prog = m.character.progress;
      const extra = Math.min(m.derived.maxFp - prog.fp, Math.ceil(m.derived.level / 2));
      if (extra > 0) { prog.fp += extra; if (result.recovered && result.recovered[i]) result.recovered[i].fp += extra; }
    });
    PartyState.touch();
  }

  // ---------- Magia: Evocação Potente (soma a Inteligência) e Esculpir Magias (desvantagem na resistência dos inimigos).
  function spellBonus(member, spell) {
    if (!has(member, 'empowered_evocation') || !spell || spell.roll === 'control' || spell.heal || spell.power) return 0;
    return Math.max(0, member.derived.abilities.int.mod);
  }
  function sculpts(member, spell) { return has(member, 'sculpt_spells') && spell && spell.area !== 'single' && spell.roll !== 'attack'; }

  // ---------- Cura: Domínio da Vida (+3 no clérigo) e Curandeiro Abençoado (o clérigo também se cura 3).
  function healBonus(member, spell) { return has(member, 'divine_domain') && spell && spell.heal && member.character.identity.class === 'cleric' ? 3 : 0; }
  function blessedHeal(memberIndex, targetIndex) {
    const m = PartyState.getMember(memberIndex);
    if (!m || memberIndex === targetIndex || !has(m, 'blessed_healer')) return 0;
    const prog = m.character.progress;
    const gain = Math.min(3, m.derived.maxHp - prog.hp);
    if (gain > 0) prog.hp += gain;
    return gain;
  }

  // ---------- Golpe Divino (clérigo 8): dano radiante extra no golpe de arma que acerta. Devolve { damage } ou null.
  function divineStrike(member, prof, type, rng) {
    if (!has(member, 'divine_strike') || !prof || prof.magic) return null;
    const dmg = CombatRules.applyAffinity(PartyInventory.rollDice('1d8', rng), CombatRules.affinity(type, 'radiant'));
    return { damage: Math.max(1, dmg) };
  }

  // ---------- Inimigo Favorito: o tipo (fera, morto-vivo, humanoide) do inimigo e os tipos favoritos do patrulheiro (pelo nome).
  function familyOf(type) {
    if (!type) return 'humanoid';
    if (type.undead) return 'undead';
    return ['wolf', 'giant_rat', 'giant_spider'].includes(type.id) ? 'beast' : 'humanoid';
  }
  const FAMILIES = ['beast', 'undead', 'humanoid'];
  function favoredFamilies(member) {
    if (!has(member, 'favored_enemy')) return [];
    const n = nameOf(member);
    let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    const out = [FAMILIES[h % 3]];
    if (has(member, 'favored_enemy_2')) out.push(FAMILIES[(h + 1) % 3]);
    return out;
  }
  function favoredBonus(member, type) { return favoredFamilies(member).includes(familyOf(type)) ? 2 : 0; }

  // ---------- Canalizar Divindade (poder 'turn'): expulsa os mortos-vivos da luta. Devolve { ok, ... }.
  function channelCharges(member) { return member.derived.level >= 6 ? 2 : 1; }
  function channelLeft(member) { return Math.max(0, channelCharges(member) - used(restUsed, member, 'channel_divinity')); }
  function weakUndead(type) { return Boolean(type && type.undead && !type.boss && (type.xp || 0) <= 100); }
  function channel(index, rng) {
    const member = PartyState.getMember(index);
    if (!member || !has(member, 'channel_divinity')) return { ok: false, reason: 'unknown_power' };
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'down' }; }
    const fighting = typeof Turns !== 'undefined' && Turns.isActive();
    if (!fighting) { toast(I18n.t('feature.channel.nofight', { name: firstName(member) }), 'info'); return { ok: false, reason: 'no_fight' }; }
    if (channelLeft(member) <= 0) { toast(I18n.t('feature.channel.empty', { name: firstName(member) }), 'info'); return { ok: false, reason: 'empty' }; }
    const g = Turns.canAct(index); if (!g.ok) return g;
    const undead = Turns.foes().filter(e => { const t = EnemyCatalog.get(e.typeId); return t && t.undead; });
    if (!undead.length) { toast(I18n.t('feature.channel.none', { name: firstName(member) }), 'info'); return { ok: false, reason: 'no_undead' }; }
    spend(restUsed, member, 'channel_divinity');
    const random = rng || Rng.random;
    const dc = member.derived.spellcasting ? member.derived.spellcasting.saveDc : 10;
    const destroys = has(member, 'destroy_undead');
    let turned = 0, destroyed = 0;
    for (const e of undead) {
      const t = EnemyCatalog.get(e.typeId);
      if (t.boss) continue;                                              // os chefes não se abalam
      const mod = Math.floor(((t.wis || 10) - 10) / 2);
      if (1 + Math.floor(random() * 20) + mod >= dc) continue;           // resistiu
      if (destroys && weakUndead(t)) { Enemies.damage(e, e.hp, { noFortitude: true, damageType: 'radiant' }); destroyed++; }
      else if (Status.apply(e, 'stunned', 2)) turned++;
    }
    if (typeof CombatFx !== 'undefined') CombatFx.play('holy', { from: 'party', targets: undead.map(e => e.screen || { x: 0.5, y: 0.5 }), big: true });
    if (typeof Sfx !== 'undefined') Sfx.play('spell_heal');
    const key = destroyed ? 'feature.channel.destroyed' : (turned ? 'feature.channel.turned' : 'feature.channel.resisted');
    toast(I18n.t(key, { name: firstName(member) }), destroyed || turned ? 'success' : 'info');
    Turns.actionDone(index);
    return { ok: true, turned, destroyed };
  }

  return { has, attacksPerAction, sneakPreview, sneakAttack, sneakAverage, weaponFits, save, uncannyDodge, onRest, onBattleStart, reset, spellBonus, sculpts, healBonus, blessedHeal,
    divineStrike, familyOf, favoredFamilies, favoredBonus, channel, channelLeft, channelCharges };
})();
