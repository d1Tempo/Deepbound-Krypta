/**
 * js/party/class-features.js
 * Traços de classe com efeito no combate (os demais ainda são só texto na ficha). Hoje:
 *  - ATAQUE EXTRA (guerreiro, paladino e patrulheiro, nível 5): a ação de atacar vale DUAS vezes. O personagem ataca, continua com a vez, e ataca de novo
 *    (Turns.strikeDone). Depois do primeiro golpe só pode atacar de novo ou passar a vez: magias e outras ações ficam para o turno seguinte.
 *  - ATAQUE FURTIVO (ladino): uma vez por turno, o golpe que ACERTA causa dano extra (a derived.sneakAttackDice: 1d6, +1d6 a cada 2 níveis) se a arma for
 *    de acuidade (finesse) ou de disparo e o alvo estiver DISTRAÍDO: dormindo ou atordoado, ou já ferido neste ciclo por OUTRO personagem da equipe. Crítico dobra os dados.
 *    O resultado é dito em palavras ("acha uma brecha"), sem números.
 * Depende de PartyState, PartyInventory (rollDice), CombatRules (applyAffinity), Status, Turns, I18n.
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

  return { has, attacksPerAction, sneakPreview, sneakAttack, sneakAverage, weaponFits };
})();
