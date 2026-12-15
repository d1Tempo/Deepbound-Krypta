/**
 * js/party/poison.js
 * Veneno (Etapa 5). Um personagem envenenado (progress.poison) perde Vida DEVAGAR, e o efeito continua depois da batalha:
 *  - em combate: 1 de Vida no começo de cada turno dele (pode chegar a 0 e derrubá-lo);
 *  - fora de combate: 1 de Vida a cada STEPS_PER_HP passos da equipe (nunca abaixo de 1: o veneno enfraquece, não mata fora da luta);
 *  - envenenado, o personagem não recupera Vida ao descansar (a Fadiga recupera).
 * Só cessa com a Poção contra Veneno (potion_antidote) ou com magia de cura de um CLÉRIGO (a magia dele ou um pergaminho que ele lê).
 * A cada perda de Vida por veneno: grito curto de dor (som 'poison_tick') e o cartão do personagem pisca em verde (Poison.onTick, ligado pelo PartyHud);
 * o cartão fica verde-escuro enquanto ele está envenenado.
 * A matemática (teste de resistência, CD) fica oculta: o jogador só vê "foi envenenado" ou "resistiu ao veneno".
 */
const Poison = (function () {
  const STEPS_PER_HP = 12;
  const counters = {};        // passos acumulados por personagem (pelo nome)
  const tickListeners = [];   // quem quer saber a cada perda de Vida por veneno (o cartão do personagem pisca em verde)
  function onTick(fn) { tickListeners.push(fn); }
  function notifyTick(index) { tickListeners.forEach(fn => { try { fn(index); } catch (e) { /* um ouvinte com defeito não derruba o jogo */ } }); }

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function nameOf(m) { return m.character.identity.name; }
  function genderOf(m) { return m.character.identity.gender; }
  function is(index) { const m = PartyState.getMember(index); return Boolean(m && m.character.progress.poison); }
  function any() { return PartyState.getMembers().some(m => m && m.character.progress.poison); }
  function names() { return PartyState.getMembers().filter(m => m && m.character.progress.poison).map(nameOf); }

  // Envenena o personagem (se já está, nada muda). Devolve true se ficou envenenado agora.
  function apply(index) {
    const m = PartyState.getMember(index);
    if (!m || m.character.progress.poison) return false;
    m.character.progress.poison = true;
    counters[nameOf(m)] = 0;
    PartyState.touch();
    toast(I18n.tg('poison.applied', genderOf(m), { name: nameOf(m) }), 'danger');
    return true;
  }
  // Cura o veneno. how: 'antidote' | 'cleric' (só muda a mensagem). Devolve true se havia veneno.
  function cure(index, how) {
    const m = PartyState.getMember(index);
    if (!m || !m.character.progress.poison) return false;
    m.character.progress.poison = false;
    delete counters[nameOf(m)];
    PartyState.touch();
    if (typeof Sfx !== 'undefined') Sfx.play('poison_cured');
    toast(I18n.tg('poison.cured.' + (how === 'cleric' ? 'cleric' : (how === 'paladin' ? 'paladin' : 'antidote')), genderOf(m), { name: nameOf(m) }), 'success');
    return true;
  }

  // Teste de resistência do alvo contra o veneno (Constituição, SRD). Devolve true se resistiu. rng: 0..1.
  function resists(member, dc, rng) {
    if (typeof ClassFeatures !== 'undefined') return ClassFeatures.save(member, dc, rng, 'poison');     // Saúde Divina, Indomável, Aura de Proteção
    const random = rng || Rng.random;
    const natural = 1 + Math.floor(random() * 20);
    return natural + member.derived.abilities.con.mod >= dc;
  }

  // Início do turno do personagem em combate: perde 1 de Vida. Devolve { hurt, down }.
  function combatTick(index) {
    const m = PartyState.getMember(index);
    if (!m || !m.character.progress.poison || m.character.progress.hp <= 0) return { hurt: false, down: false };
    const prog = m.character.progress;
    prog.hp = Math.max(0, prog.hp - 1);
    PartyState.touch();
    if (typeof Sfx !== 'undefined') Sfx.play('poison_tick');
    toast(I18n.t('poison.hurt', { name: nameOf(m) }), 'danger');
    if (prog.hp === 0) toast(I18n.t('combat.fallen', { name: nameOf(m) }), 'danger');
    notifyTick(index);
    return { hurt: true, down: prog.hp === 0 };
  }

  // Passos andados fora de combate: 1 de Vida a cada STEPS_PER_HP, sem passar de 1.
  function onSteps(n) {
    if (!(n > 0) || PartyState.getStatus() !== 'ready') return;
    let changed = false; const pending = [];
    PartyState.getMembers().forEach((m, index) => {
      if (!m || !m.character.progress.poison) return;
      const prog = m.character.progress, key = nameOf(m);
      counters[key] = (counters[key] || 0) + n;
      let lost = false;
      while (counters[key] >= STEPS_PER_HP) {
        counters[key] -= STEPS_PER_HP;
        if (prog.hp > 1) { prog.hp -= 1; lost = true; changed = true; }
      }
      if (lost && typeof Sfx !== 'undefined') Sfx.play('poison_tick');
      if (lost) toast(I18n.t('poison.hurt', { name: nameOf(m) }), 'danger');
      if (lost) pending.push(index);
    });
    if (changed) PartyState.touch();
    pending.forEach(notifyTick);      // depois de redesenhar a equipe, para o flash cair no cartão novo
  }

  return { STEPS_PER_HP, is, any, names, apply, cure, resists, combatTick, onSteps, onTick };
})();
