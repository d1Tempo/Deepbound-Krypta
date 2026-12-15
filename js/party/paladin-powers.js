/**
 * js/party/paladin-powers.js
 * Poderes do PALADINO que não são magia de ataque nem de cura. TODOS gastam Fadiga (como as magias), sem reserva nova de pontos:
 *   divine_smite  Punição Divina: o paladino PREPARA o golpe (de graça, em batalha). O próximo golpe corpo a corpo que ACERTAR causa dano radiante
 *                 extra (2d8, mais 1d8 contra mortos-vivos) e só então gasta a Fadiga (SpellCatalog cost); a preparação some depois de usada, se o
 *                 paladino passar a empunhar arma de longo alcance o golpe sai normal e a preparação continua, e acaba quando a batalha termina
 *                 (sem gasto). A afinidade do inimigo ao dano radiante (vulnerável/resistente) vale. O efeito na tela é a luz sagrada.
 *   divine_sense  Sentido Divino: fora de batalha, o paladino sente a presença profana (mortos-vivos, os inimigos com undead: true) a até RADIUS casas, em
 *                 qualquer direção (sem precisar ver). Diz em palavras a direção (à frente, atrás, à esquerda, à direita) e a distância (bem perto, não muito
 *                 longe, ao longe) da mais próxima; sem nenhuma, diz que a calma reina. Não depende do Mapa Encantado.
 * A Mãos Consagradas (cura) é uma magia de cura comum do SpellCatalog (lay_on_hands), tratada por Combat.heal.
 * Depende de PartyState, PartyFatigue, PartyInventory, SpellCatalog, CombatRules, Enemies, EnemyCatalog, Turns, I18n, DIRECTIONS e player.
 */
const PaladinPowers = (function () {
  const RADIUS = 8;                 // alcance do Sentido Divino, em casas (a calibrar)
  const SMITE_DICE = '2d8';
  const SMITE_UNDEAD_DICE = '1d8';
  const NEAR = 3, MID = 6;          // até 3: bem perto; até 6: não muito longe; mais: ao longe
  const armed = {};                 // por nome do personagem

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function nameOf(member) { return member.character.identity.name; }
  function firstName(member) { return nameOf(member).split(' ')[0]; }
  function knows(member, id) { return SpellCatalog.forMember(member).some(s => s.id === id); }
  function inFight() { return typeof Turns !== 'undefined' && Turns.inFight ? Turns.inFight() : false; }
  function notify(index) { if (typeof PartyState !== 'undefined' && PartyState.touch) PartyState.touch(); }

  // --- Punição Divina ---------------------------------------------------------------------------------------------------------------
  function isArmed(member) {
    if (!member) return false;
    if (armed[nameOf(member)] && !inFight()) delete armed[nameOf(member)];      // a batalha acabou: sem gasto
    return Boolean(armed[nameOf(member)]);
  }
  // Prepara ou desprepara (de novo o mesmo botão) o golpe. Devolve { ok, armed } ou { ok: false, reason }.
  function arm(index) {
    const member = PartyState.getMember(index);
    if (!member || !knows(member, 'divine_smite')) return { ok: false, reason: 'unknown_power' };
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'down' }; }
    if (!inFight()) { toast(I18n.t('power.smite.nofight', { name: firstName(member) }), 'info'); return { ok: false, reason: 'no_fight' }; }
    if (isArmed(member)) {
      delete armed[nameOf(member)];
      notify(index);
      return { ok: true, armed: false };
    }
    armed[nameOf(member)] = true;
    toast(I18n.t('power.smite.armed', { name: firstName(member) }), 'info');
    notify(index);
    return { ok: true, armed: true };
  }
  // Chamado por Combat.attack quando o golpe ACERTOU. Devolve { damage } se a Punição estava preparada e vale (golpe corpo a corpo), gastando a Fadiga;
  // senão null. prof: CombatRules.profile; type: o tipo do inimigo.
  function consume(memberIndex, prof, type, rng) {
    const member = PartyState.getMember(memberIndex);
    if (!member || !isArmed(member) || (prof && prof.ammoType)) return null;
    const spell = SpellCatalog.get('divine_smite');
    delete armed[nameOf(member)];
    if (typeof PartyFatigue !== 'undefined') PartyFatigue.spendForAction(memberIndex, spell.cost);
    let dmg = PartyInventory.rollDice(SMITE_DICE, rng);
    if (type && type.undead) dmg += PartyInventory.rollDice(SMITE_UNDEAD_DICE, rng);
    dmg = CombatRules.applyAffinity(dmg, CombatRules.affinity(type, 'radiant'));
    notify(memberIndex);
    return { damage: Math.max(1, dmg), undead: Boolean(type && type.undead) };
  }
  function reset() { for (const k of Object.keys(armed)) delete armed[k]; }

  // --- Sentido Divino ---------------------------------------------------------------------------------------------------------------
  // Direção (em relação ao rosto da equipe) e faixa de distância do ponto (x, y).
  function whereIs(x, y) {
    const d = DIRECTIONS[player.dir];
    const dx = x - player.x, dy = y - player.y;
    const forward = dx * d.dx + dy * d.dy;
    const side = d.dx * dy - d.dy * dx;           // positivo: à direita (o eixo y cresce para baixo)
    const dist = Math.abs(dx) + Math.abs(dy);
    let dir;
    if (Math.abs(forward) >= Math.abs(side)) dir = forward >= 0 ? 'front' : 'back';
    else dir = side > 0 ? 'right' : 'left';
    return { dir, range: dist <= NEAR ? 'near' : (dist <= MID ? 'mid' : 'far'), dist };
  }
  // Os mortos-vivos vivos do mapa a até RADIUS casas, do mais perto ao mais longe.
  function undeadNear() {
    const out = [];
    for (const e of Enemies.all()) {
      if (e.hp <= 0) continue;
      const type = EnemyCatalog.get(e.typeId);
      if (!type || !type.undead) continue;
      const w = whereIs(e.x, e.y);
      if (w.dist <= RADIUS) out.push(Object.assign({ enemy: e }, w));
    }
    return out.sort((a, b) => a.dist - b.dist);
  }
  function sense(index) {
    const member = PartyState.getMember(index);
    if (!member || !knows(member, 'divine_sense')) return { ok: false, reason: 'unknown_power' };
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: nameOf(member) }), 'info'); return { ok: false, reason: 'down' }; }
    if (typeof Turns !== 'undefined' && Turns.isActive && Turns.isActive()) { toast(I18n.t('power.sense.battle', { name: firstName(member) }), 'info'); return { ok: false, reason: 'battle' }; }
    const spell = SpellCatalog.get('divine_sense');
    if (typeof PartyFatigue !== 'undefined') PartyFatigue.spendForAction(index, spell.cost);
    const found = undeadNear();
    if (typeof Sfx !== 'undefined' && Sfx.play) Sfx.play('spell_heal');
    if (!found.length) {
      toast(I18n.t('power.sense.none', { name: firstName(member) }), 'info');
      return { ok: true, found: 0 };
    }
    const f = found[0];
    toast(I18n.t('power.sense.found', { name: firstName(member), where: I18n.t('power.sense.dir.' + f.dir), range: I18n.t('power.sense.range.' + f.range) }), 'warn');
    return { ok: true, found: found.length, dir: f.dir, range: f.range };
  }

  return { RADIUS, SMITE_DICE, SMITE_UNDEAD_DICE, isArmed, arm, consume, reset, whereIs, undeadNear, sense };
})();
