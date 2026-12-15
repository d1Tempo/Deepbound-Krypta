/**
 * js/combat/battle-hints.js
 * Dica de batalha: indica (só com um brilho, sem número nenhum) a melhor jogada de quem está na vez. É um incentivo para o jogador usar as magias.
 * A conta fica oculta; o jogador só vê o botão iluminado: a magia, o poder, o ⚔ ou o botão do aliado a curar.
 *
 * Quem recebe a dica: em batalha por turnos, só o personagem da vez; antes do primeiro golpe (inimigo à vista), o selecionado. Só com inimigos.
 * Como escolhe (valores esperados, sem sorteio):
 *   - ataque com arma: chance de acerto contra a CA x dano médio x fraqueza/resistência, só se o alcance e a fileira permitem e há munição;
 *   - magia de ataque: o mesmo (acerto, teste de resistência do inimigo, dardos, fraqueza), SOMADO sobre todos os inimigos que a magia atinge
 *     (casa, linha), então a de área ganha quando atinge muitos; vale o melhor alvo;
 *   - cada inimigo conta o dano útil (nunca mais que a Vida dele) e ganha um BÔNUS se a jogada provavelmente o derruba neste turno;
 *   - Punição Divina (paladino): vale o golpe mais a luz extra; depois de preparada, o ⚔ já embute o extra;
 *   - quem está sem Fadiga para pagar a magia não a recebe; pouca Fadiga sobrando reduz a nota das caras; cada ponto de custo desconta um pouco;
 *   - CURA em emergência (aliado com Vida baixa, ou envenenado e já machucado) passa na frente de tudo.
 * Só ilumina quando há MAIS DE UMA opção e a melhor é claramente melhor (CLEAR_MARGIN) ou derruba alguém; a cura de emergência sempre ilumina.
 * Magias de controle (Sono, Riso Incontrolável, Comando, Maldição e o efeito lento do Raio de Gelo, declaradas no SpellCatalog com `control`): o valor é o dano
 * que o inimigo deixa de causar enquanto neutralizado, vezes a chance de funcionar (controlValue()). Pode ser desligada por setEnabled(false) (opção de Configurações, js/ui/settings.js).
 * Depende de PartyState, SpellCatalog, CombatRules, EnemyCatalog, Enemies, Turns, PartyFatigue (opcional), DIRECTIONS e player.
 */
const BattleHints = (function () {
  const CLEAR_MARGIN = 1.2;       // a melhor precisa superar a segunda em 20%
  const KILL_BONUS = 0.5;         // derrubar vale 50% da Vida do inimigo a mais
  const COST_DISCOUNT = 0.04;     // por ponto de Fadiga
  const RESERVE = 2;              // Fadiga que sobra depois de pagar; abaixo disso as magias caras perdem nota
  const LOW_HP = 0.34;            // Vida baixa de um aliado: emergência de cura
  const POISON_HP = 0.6;
  const EMERGENCY = 10000;
  let enabled = true;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function avg(spec) { const m = /^(\d+)d(\d+)$/.exec(spec || ''); return m ? Number(m[1]) * (Number(m[2]) + 1) / 2 : 0; }
  function pHit(bonus, ac) { return clamp((21 - (ac - bonus)) / 20, 0.05, 0.95); }
  function mult(type, damageType) { const a = CombatRules.affinity(type, damageType); return a === 'vulnerable' ? 2 : (a === 'resistant' ? 0.5 : 1); }
  function distanceOf(e) { return CombatRules.distanceAhead(player, DIRECTIONS, e); }
  function alive() { return Enemies.all().filter(e => e.hp > 0); }
  function fatigueOf(member) { return member.character.progress.fp; }

  // Valor de causar `exp` de dano esperado num inimigo: o dano útil mais o bônus de derrubar. Devolve { value, kills }.
  function worth(exp, enemy) {
    const kills = exp >= enemy.hp * 0.9;
    return { value: Math.min(exp, enemy.hp) + (kills ? enemy.hp * KILL_BONUS : 0), kills };
  }

  // Dano esperado de uma magia de ataque num inimigo.
  function spellDamage(spell, caster, enemy) {
    const type = EnemyCatalog.get(enemy.typeId);
    const m = mult(type, spell.damageType);
    if (spell.roll === 'attack') return pHit(caster.attackBonus, type.ac) * avg(spell.dice) * m;
    if (spell.roll === 'control') return 0;                      // controle não causa dano; o valor vem de controlValue()
    if (spell.roll === 'auto') return (spell.darts || 1) * (avg(spell.dice) + (spell.bonus || 0)) * m;
    const dexMod = Math.floor(((type.dex || 10) - 10) / 2);
    const pSave = clamp((21 - (caster.saveDc - dexMod)) / 20, 0, 1);
    const base = avg(spell.dice);
    return ((1 - pSave) * base + pSave * (spell.onSave === 'half' ? Math.floor(base / 2) : 0)) * m;
  }

  // Valor das magias de controle (enfraquecer, atordoar, confundir, adormecer, deixar lento): o dano que o inimigo deixa de causar enquanto está neutralizado,
  // vezes a chance de funcionar (teste de resistência, ou o total de Vida do Sono). Inimigo imune ou já sob o mesmo estado não vale nada.
  const TURNS_LOST = { asleep: 3, stunned: 1, slowed: 1.5, confused: 1.5, weakened: 1 };   // turnos de ataque que o estado tira do inimigo, em média
  const AVG_PARTY_AC = 14;
  function controlValue(spell, targets, caster) {
    if (!spell.control) return 0;
    const kind = spell.control.kind;
    let pool = spell.pool ? avg(spell.pool) : null;
    let total = 0;
    for (const e of targets.slice().sort((a, b) => a.hp - b.hp)) {
      if (typeof Status !== 'undefined' && (Status.isImmune(e, kind) || Status.has(e, kind))) continue;
      const type = EnemyCatalog.get(e.typeId);
      let p;
      if (spell.roll === 'attack') p = pHit(caster.attackBonus, type.ac);
      else if (spell.pool) { if (e.hp <= pool) { pool -= e.hp; p = 1; } else p = 0; }
      else { const mod = Math.floor(((type[spell.saveAbility] || 10) - 10) / 2); p = clamp((caster.saveDc - mod - 1) / 20, 0, 1); }
      const threat = pHit(type.attackBonus, AVG_PARTY_AC) * (avg(type.damage) + (type.damageBonus || 0));
      total += p * threat * TURNS_LOST[kind] * (type.size >= 4 ? 1.5 : 1);
    }
    return total;
  }

  // Fatores de custo: desconto por ponto e corte se a Fadiga que sobra é pouca.
  function costFactor(member, cost) {
    const left = fatigueOf(member) - cost;
    return (1 - COST_DISCOUNT * cost) * (left < RESERVE && cost >= 2 ? 0.6 : 1);
  }

  // Todas as jogadas de quem está na posição index, com nota. Devolve [{ type: 'attack'|'spell'|'power'|'heal', id, score, kills, emergency, targetId, targetIndex }].
  function options(index) {
    const member = PartyState.getMember(index);
    const out = [];
    if (!member || member.character.progress.hp <= 0) return out;
    const enemies = alive();
    const prof = CombatRules.profile(member);
    const armed = typeof PaladinPowers !== 'undefined' && PaladinPowers.isArmed(member);
    const knowsSmite = SpellCatalog.forMember(member).some(s => s.id === 'divine_smite');
    const smiteDice = typeof PaladinPowers !== 'undefined' ? PaladinPowers.SMITE_DICE : '2d8';

    // ataque com arma
    if (enemies.length && CombatRules.canStrike(prof, index) && !(prof.ammoType && PartyInventory.ammoCount(index, prof.ammoType) < 1)) {
      let best = null;
      for (const e of enemies) {
        if (!CombatRules.canReach(prof, e, distanceOf(e), enemies).ok) continue;
        const type = EnemyCatalog.get(e.typeId);
        const dmg = prof.unarmed ? prof.damageBonus : avg(prof.dice) + prof.damageBonus;
        let exp = pHit(prof.attackBonus, type.ac) * dmg * mult(type, prof.unarmed ? 'bludgeoning' : (prof.weapon && prof.weapon.damageType));
        const sneak = typeof ClassFeatures !== 'undefined' ? ClassFeatures.sneakPreview(index, prof, e) : null;       // Ataque Furtivo do ladino: só se o alvo está distraído
        if (sneak) exp += pHit(prof.attackBonus, type.ac) * ClassFeatures.sneakAverage(sneak.dice) * mult(type, prof.weapon && prof.weapon.damageType);
        if (armed && !prof.ammoType) exp += pHit(prof.attackBonus, type.ac) * (avg(smiteDice) + (type.undead ? 4.5 : 0)) * mult(type, 'radiant');
        const w = worth(exp, e);
        if (!best || w.value > best.value) best = { value: w.value, kills: w.kills, targetId: e.id };
      }
      if (best) out.push({ type: 'attack', id: 'attack', score: best.value * costFactor(member, typeof PartyFatigue !== 'undefined' && PartyFatigue.strikeCost ? PartyFatigue.strikeCost(prof.weapon) : 0.2), kills: best.kills, targetId: best.targetId });   // o custo médio do golpe (1 ponto a cada 4 ou 5 golpes)
      // Punição Divina ainda por preparar: o golpe com a luz extra (arma corpo a corpo, e Fadiga para o custo)
      const smite = SpellCatalog.get('divine_smite');
      if (best && knowsSmite && !armed && !prof.ranged && !prof.unarmed && fatigueOf(member) >= smite.cost) {
        let top = null;
        for (const e of enemies) {
          if (!CombatRules.canReach(prof, e, distanceOf(e), enemies).ok) continue;
          const type = EnemyCatalog.get(e.typeId);
          const hit = pHit(prof.attackBonus, type.ac);
          const exp = hit * (avg(prof.dice) + prof.damageBonus) * mult(type, prof.weapon && prof.weapon.damageType)
            + hit * (avg(smiteDice) + (type.undead ? 4.5 : 0)) * mult(type, 'radiant');
          const w = worth(exp, e);
          if (!top || w.value > top.value) top = { value: w.value, kills: w.kills, targetId: e.id };
        }
        if (top) out.push({ type: 'power', id: 'divine_smite', score: top.value * costFactor(member, smite.cost + 1), kills: top.kills, targetId: top.targetId });
      }
    }

    // magias de ataque
    const caster = member.derived.spellcasting;
    if (enemies.length && caster) {
      const magic = { magic: true };
      for (const spell of SpellCatalog.forMember(member)) {
        if (spell.heal || spell.power) continue;
        if (fatigueOf(member) < spell.cost || !CombatRules.canStrike(magic, index)) continue;
        let best = null;
        for (const target of enemies) {
          if (!CombatRules.canReach(magic, target, distanceOf(target), enemies).ok) continue;
          const hit = CombatRules.spellTargets(spell, target, enemies, distanceOf);
          let total = 0, kills = false;
          for (const e of hit) { const w = worth(spellDamage(spell, caster, e), e); total += w.value; kills = kills || w.kills; }
          total += controlValue(spell, hit, caster);
          if (!best || total > best.value) best = { value: total, kills, targetId: target.id };
        }
        if (best) out.push({ type: 'spell', id: spell.id, score: best.value * costFactor(member, spell.cost), kills: best.kills, targetId: best.targetId });
      }
    }

    // cura em emergência: o aliado mais urgente; as magias de cura que quem está na vez conhece e pode pagar
    if (caster) {
      const members = PartyState.getMembers();
      let worst = null;
      members.forEach((ally, ai) => {
        if (!ally || ally.character.progress.hp <= 0) return;
        const frac = ally.character.progress.hp / ally.derived.maxHp;
        const urgent = frac <= LOW_HP || (ally.character.progress.poison && frac <= POISON_HP);
        if (urgent && (!worst || frac < worst.frac)) worst = { ai, frac, room: ally.derived.maxHp - ally.character.progress.hp };
      });
      if (worst) {
        const mod = member.derived.abilities[caster.ability].mod;
        for (const spell of SpellCatalog.forMember(member)) {
          if (!spell.heal || fatigueOf(member) < spell.cost) continue;
          // cura mais o que falta ao aliado; empate no menor custo
          out.push({ type: 'heal', id: spell.id, score: EMERGENCY + Math.min(avg(spell.dice) + mod, worst.room) * 10 - spell.cost, emergency: true, targetIndex: worst.ai });
        }
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }

  // Quem pode receber a dica agora: em batalha por turnos, só quem está na vez; senão, quem estiver com inimigo à vista (o selecionado, escolhido por quem chama).
  function canAdvise(index) {
    if (!enabled || typeof Enemies === 'undefined' || !alive().length) return false;
    if (typeof PartyState !== 'undefined' && PartyState.getSelectedIndex && PartyState.getSelectedIndex() !== index) return false;   // só o personagem selecionado recebe a dica
    if (typeof Turns !== 'undefined' && Turns.isActive()) return Turns.activeIndex() === index;
    return typeof Turns !== 'undefined' && Turns.inFight ? Turns.inFight() : true;
  }

  // A jogada recomendada para quem está na posição index, ou null (sem dica). { type, id, targetId?, targetIndex? }
  function forMember(index) {
    if (!canAdvise(index)) return null;
    const list = options(index);
    if (!list.length) return null;
    const best = list[0];
    if (best.emergency) return best;
    const prepared = best.type === 'attack' && typeof PaladinPowers !== 'undefined' && PaladinPowers.isArmed(PartyState.getMember(index));
    if (prepared) return best;                                // Punição preparada: o próximo passo é o golpe
    if (list.length < 2) return null;                         // sem escolha, sem dica (o guerreiro só tem o ⚔)
    const second = list[1];
    if (best.score >= second.score * CLEAR_MARGIN || (best.kills && !second.kills)) return best;
    return null;
  }

  // O inimigo que a dica recomenda atacar (id) para o personagem selecionado, ou null. Guarda o resultado por 150 ms: o desenho chama isto a cada quadro.
  let cache = { at: -1e9, id: null };
  function recommendedTargetId() {
    const now = Date.now();
    if (now - cache.at < 150) return cache.id;
    let id = null;
    const sel = typeof PartyState !== 'undefined' && PartyState.getSelectedIndex ? PartyState.getSelectedIndex() : null;
    if (enabled && sel !== null && sel !== undefined) { const rec = forMember(sel); if (rec && rec.targetId) id = rec.targetId; }
    cache = { at: now, id };
    return id;
  }

  return { CLEAR_MARGIN, setEnabled: v => { enabled = Boolean(v); cache = { at: -1e9, id: null }; }, isEnabled: () => enabled, options, forMember, recommendedTargetId, avg, pHit };
})();
