/**
 * js/combat/combat-rules.js
 * Regras do ataque dos personagens (SRD 5.1), puras e sem interface. A matemática fica OCULTA do jogador: quem chama mostra só o
 * resultado prático (acertou, errou, golpe crítico, derrotou).
 *  - Arma: a da mão direita; se não houver, a da esquerda; sem arma, ataque desarmado (1 + Força).
 *  - Acerto: d20 + modificador de atributo + proficiência (se a classe usa a arma) contra a Classe de Armadura do inimigo.
 *    20 natural sempre acerta (e é crítico: dados do dano em dobro); 1 natural sempre erra.
 *    Atributo: Destreza para armas de longo alcance; Força para as corpo a corpo; a melhor das duas para armas de acuidade.
 *  - Dano: dados da arma (versátil usa o dado maior com a outra mão livre) + modificador, no mínimo 1 com arma.
 *  - Munição: arco, besta e funda gastam 1 flecha, virote ou projétil por disparo (da bolsa de quem atira), acertando ou não.
 *  - Equipe: quem está na fileira de TRÁS da equipe só ataca com arma de longo alcance (ou magia); corpo a corpo e soco só na frente.
 *  - Alcance: corpo a corpo só na casa à frente; arma de longo alcance até 4 casas. A fileira de TRÁS de um grupo só é atingida
 *    por arma de longo alcance (ou magia, nas próximas etapas) ou depois que a fileira da frente caiu.
 * Depende de ItemCatalog e PartyInventory.rollDice (ou passe rng).
 */
const CombatRules = (function () {
  const FRONT_ROW_SIZE = 2;     // posições 0 e 1 da equipe são a frente; 2 e 3, a retaguarda
  const MAX_RANGE = 4;          // casas que uma arma de longo alcance alcança
  const UNARMED = { id: null, name: null, dice: null };

  function mod(member, ability) {
    const a = member.derived.abilities[ability];
    return a ? a.mod : 0;
  }
  // Uma só regra de proficiência com arma (a mesma da borda vermelha das mãos): EquipmentRules.isWeaponProficient.
  function proficient(member, weapon) {
    const p = member.derived.weaponProficiencies;
    return Boolean(p) && EquipmentRules.isWeaponProficient({ categories: p.categories || [], specific: p.specific || [] }, weapon);
  }

  // O que o personagem usa para atacar: { weapon, handId, ranged, dice, attackBonus, damageBonus, unarmed, magic }.
  function profile(member) {
    const hands = member.character.progress.hands;
    let handId = null, weapon = null;
    for (const h of ['right', 'left']) {
      const item = ItemCatalog.resolve(hands[h]);
      if (item && item.type === 'weapon') { handId = h; weapon = item; break; }
    }
    if (!weapon) {
      return { weapon: null, handId: null, ranged: false, unarmed: true, dice: null, attackBonus: mod(member, 'str') + member.derived.proficiencyBonus,
        damageBonus: Math.max(0, mod(member, 'str')) + 1, magic: false };
    }
    const ranged = weapon.kind === 'ranged';
    const props = weapon.properties || [];
    let abilityMod;
    if (ranged) abilityMod = mod(member, 'dex');
    else if (props.includes('finesse')) abilityMod = Math.max(mod(member, 'str'), mod(member, 'dex'));
    else abilityMod = mod(member, 'str');
    const other = hands[handId === 'right' ? 'left' : 'right'];
    const oneHandedGrip = other === null || other === undefined;
    const dice = (props.includes('versatile') && oneHandedGrip && weapon.versatileDice) ? weapon.versatileDice : weapon.dice;
    return { weapon, handId, ranged, unarmed: false, dice, magic: false, ammoType: (props.includes('ammunition') && weapon.ammoType) || null,
      attackBonus: abilityMod + (proficient(member, weapon) ? member.derived.proficiencyBonus : 0), damageBonus: abilityMod };
  }

  // Distância em casas até o inimigo, se ele está na linha reta à frente do jogador; senão null.
  function distanceAhead(player, dirs, enemy) {
    const d = dirs[player.dir];
    const dx = enemy.x - player.x, dy = enemy.y - player.y;
    for (let k = 1; k <= 12; k++) if (dx === d.dx * k && dy === d.dy * k) return k;
    return null;
  }

  // Pode este ataque atingir este inimigo? Devolve { ok: true } ou { ok: false, reason: 'not_in_line' | 'too_far' | 'back_row' }.
  // alive: lista dos inimigos vivos (para saber se a fileira da frente da mesma casa ainda existe).
  function canReach(prof, enemy, distance, alive) {
    if (distance === null) return { ok: false, reason: 'not_in_line' };
    const range = (prof.ranged || prof.magic) ? MAX_RANGE : 1;
    if (distance > range) return { ok: false, reason: 'too_far' };
    const backRow = (enemy.slot >> 1) === 1;
    if (backRow && !(prof.ranged || prof.magic)) {
      const frontAlive = alive.some(o => o !== enemy && o.x === enemy.x && o.y === enemy.y && (o.slot >> 1) === 0);
      if (frontAlive) return { ok: false, reason: 'back_row' };
    }
    return { ok: true };
  }

  // A posição da equipe (0..3) pode atacar com este perfil? Na retaguarda, só longo alcance ou magia.
  function canStrike(prof, memberIndex) {
    return memberIndex < FRONT_ROW_SIZE || Boolean(prof.ranged || prof.magic);
  }

  // Fraqueza ou resistência do inimigo ao tipo de dano: 'vulnerable' (dano em dobro), 'resistant' (metade) ou null.
  function affinity(enemyType, damageType) {
    if (!enemyType || !damageType) return null;
    if ((enemyType.vulnerable || []).includes(damageType)) return 'vulnerable';
    if ((enemyType.resistant || []).includes(damageType)) return 'resistant';
    return null;
  }
  function applyAffinity(damage, aff) {
    if (!(damage > 0) || !aff) return damage;
    return aff === 'vulnerable' ? damage * 2 : Math.max(1, Math.floor(damage / 2));
  }

  // Rola o ataque. rng: 0 (inclusive) a 1 (exclusive). Devolve { natural, hit, crit, fumble, damage }.
  function resolve(prof, enemyType, rng) {
    const random = rng || Rng.random;
    const natural = 1 + Math.floor(random() * 20);
    const crit = natural === 20;
    const fumble = natural === 1;
    const hit = crit || (!fumble && natural + prof.attackBonus >= enemyType.ac);
    let damage = 0;
    if (hit) {
      if (prof.unarmed) damage = prof.damageBonus;
      else {
        const roll = PartyInventory.rollDice(prof.dice, random) + (crit ? PartyInventory.rollDice(prof.dice, random) : 0);
        damage = Math.max(1, roll + prof.damageBonus);
      }
    }
    const aff = hit ? affinity(enemyType, prof.unarmed ? 'bludgeoning' : (prof.weapon && prof.weapon.damageType)) : null;
    return { natural, hit, crit, fumble, damage: applyAffinity(damage, aff), affinity: aff };
  }

  // Quem a magia atinge: o alvo ('single'), todos da casa dele ('cell') ou todos na linha reta à frente ('line'). alive: inimigos vivos.
  function spellTargets(spell, target, alive, distanceOf) {
    if (spell.area === 'cell') return alive.filter(o => o.x === target.x && o.y === target.y);
    if (spell.area === 'line') return alive.filter(o => { const d = distanceOf(o); return d !== null && d <= MAX_RANGE; });
    return [target];
  }

  // Rola uma magia contra uma lista de inimigos. caster: { attackBonus, saveDc }. Devolve [{ enemy, hit, crit, fumble, saved, damage }].
  //  'attack': d20 + bônus contra a CA (20 natural: crítico, dados em dobro; 1 natural erra); só o primeiro inimigo da lista é alvo.
  //  'auto': Dardo Mágico, nunca erra: cada dardo é "dice + bonus".  'save': teste de Destreza do inimigo contra a CD; dano rolado uma vez.
  function resolveSpell(spell, caster, enemies, rng) {
    const random = rng || Rng.random;
    const dice = n => PartyInventory.rollDice(n, random);
    const out = [];
    if (spell.roll === 'attack') {
      const e = enemies[0];
      const type = EnemyCatalog.get(e.typeId);
      const natural = 1 + Math.floor(random() * 20);
      const crit = natural === 20, fumble = natural === 1;
      const hit = crit || (!fumble && natural + caster.attackBonus >= type.ac);
      let damage = 0;
      if (hit) damage = Math.max(1, dice(spell.dice) + (crit ? dice(spell.dice) : 0));
      const aff = hit ? affinity(type, spell.damageType) : null;
      out.push({ enemy: e, hit, crit, fumble, saved: false, damage: applyAffinity(damage, aff), affinity: aff });
    } else if (spell.roll === 'auto') {
      const e = enemies[0];
      let damage = 0;
      for (let i = 0; i < (spell.darts || 1); i++) damage += dice(spell.dice) + (spell.bonus || 0);
      const aff = affinity(EnemyCatalog.get(e.typeId), spell.damageType);
      out.push({ enemy: e, hit: true, crit: false, fumble: false, saved: false, damage: applyAffinity(damage, aff), affinity: aff });
    } else if (spell.roll === 'control') {
      // Magia de controle: sem dano. Com pool (Sono) adormece os de menos Vida da lista enquanto o total de Vida couber; senão o inimigo resiste com um teste.
      let pool = spell.pool ? dice(spell.pool) : null;
      const order = spell.pool ? enemies.slice().sort((a, b) => a.hp - b.hp) : enemies;
      for (const e of order) {
        const type = EnemyCatalog.get(e.typeId);
        const immune = Status.isImmune(e, spell.control.kind);
        let saved = false, applied = false;
        if (!immune) {
          if (pool !== null) { if (e.hp <= pool) { pool -= e.hp; applied = true; } }
          else { const mod = Math.floor(((type[spell.saveAbility] || 10) - 10) / 2); const r1 = 1 + Math.floor(random() * 20); saved = (caster.sculpt ? Math.min(r1, 1 + Math.floor(random() * 20)) : r1) + mod >= caster.saveDc; applied = !saved; }
        }
        out.push({ enemy: e, hit: false, crit: false, fumble: false, saved, immune, applied, damage: 0, affinity: null });
      }
    } else {
      const base = dice(spell.dice);
      for (const e of enemies) {
        const type = EnemyCatalog.get(e.typeId);
        const dexMod = Math.floor(((type.dex || 10) - 10) / 2);
        const roll1 = 1 + Math.floor(random() * 20);
        const natural = caster.sculpt ? Math.min(roll1, 1 + Math.floor(random() * 20)) : roll1;       // Esculpir Magias: o inimigo resiste com desvantagem
        const saved = natural + dexMod >= caster.saveDc;
        const damage = saved ? (spell.onSave === 'half' ? Math.floor(base / 2) : 0) : base;
        const aff = damage > 0 ? affinity(type, spell.damageType) : null;
        out.push({ enemy: e, hit: damage > 0, crit: false, fumble: false, saved, damage: applyAffinity(damage, aff), affinity: aff });
      }
    }
    return out;
  }

  // Quão forte foi o golpe, para dizer ao jogador sem números: 'light' (menos de 25% da vida do inimigo), 'medium' ou 'heavy' (50% ou mais).
  function severity(damage, enemyMaxHp) {
    const f = damage / enemyMaxHp;
    return f >= 0.5 ? 'heavy' : (f >= 0.25 ? 'medium' : 'light');
  }

  return { affinity, applyAffinity, FRONT_ROW_SIZE, canStrike, MAX_RANGE, profile, distanceAhead, canReach, resolve, resolveSpell, spellTargets, severity };
})();
