/**
 * js/party/party-death.js
 * Morte de personagem. Quem chega a 0 de Vida em combate (golpe de inimigo ou veneno) fica caído até o fim da luta; então MORRE DE VEZ
 * (DeathScene chama kill): sai da equipe e a vaga fica VAZIA no painel. A vaga pode ser ocupada por outro membro (arrastar o rosto, ou o ⇄, até a vaga) ou, no futuro, por um personagem que apareça.
 * O que o morto levava (bolsa, mãos e peças vestidas) passa para os sobreviventes, na ordem de entrega de PartyInventory.receive
 * (chaves, Mapa e moedas incluídos: a masmorra nunca fica sem solução por causa de uma morte). O que não couber em nenhuma bolsa se perde.
 * O ÚLTIMO personagem da equipe não "sai": a vida dele em 0 é a derrota (Turns.allDown), e o jogo recomeça.
 * Guarda a lista dos mortos da partida (para as cenas da história, mais tarde). Depende de PartyState, PartyInventory, I18n.
 */
const PartyDeath = (function () {
  let fallen = [];        // os mortos desta partida: { name, class, level, gender, portrait, mapIndex, lost }

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }

  // Tudo o que o personagem levava, como uma lista de referências de item.
  function belongings(member) {
    const prog = member.character.progress;
    const out = [];
    for (const h of Object.keys(prog.hands || {})) if (prog.hands[h]) out.push(prog.hands[h]);
    for (const s of Object.keys(prog.equipment || {})) if (prog.equipment[s]) out.push(prog.equipment[s]);
    for (const ref of prog.inventory || []) out.push(ref);
    return out;
  }

  // Passa o que o membro levava para quem fica (mesma ordem de entrega da morte). Devolve { passed, lost }.
  function handOver(member) {
    let passed = 0, lost = 0;
    for (const ref of belongings(member)) {
      const refId = typeof ref === 'string' ? ref : ref.id;
      let res;
      if (refId === PartyInventory.COIN_ID) res = PartyInventory.receiveCoin(typeof ref === 'object' && Number.isInteger(ref.count) ? ref.count : 1);
      else res = PartyInventory.receive(ref);
      if (res && res.ok) passed++; else lost++;
    }
    return { passed, lost };
  }

  // O personagem da posição index deixa a equipe de vontade própria (dispensado para dar lugar a um recruta): não é morte, não entra na lista dos
  // mortos e não toca o som de queda. Os itens passam aos que ficam; o que não couber nas bolsas se perde. A equipe nunca fica sem ninguém.
  function dismiss(index) {
    const member = PartyState.getMember(index);
    if (!member) return { ok: false, reason: 'no_member' };
    if (PartyState.getMembers().filter(Boolean).length <= 1) return { ok: false, reason: 'last' };
    const name = member.character.identity.name;
    PartyState.removeMember(index);
    const r = handOver(member);
    if (r.lost > 0) toast(I18n.t('recruit.lost', { name }), 'warn');
    return { ok: true, name, passed: r.passed, lost: r.lost };
  }

  // O personagem da posição index morre. Devolve { ok, name, passed, lost } ou { ok: false, reason: 'last' | 'no_member' }.
  function kill(index, opts) {
    const o = opts || {};
    const member = PartyState.getMember(index);
    if (!member) return { ok: false, reason: 'no_member' };
    if (PartyState.getMembers().filter(Boolean).length <= 1) return { ok: false, reason: 'last' };
    const id = member.character.identity;
    const refs = belongings(member);
    PartyState.removeMember(index);
    let passed = 0, lost = 0;
    for (const ref of refs) {
      const refId = typeof ref === 'string' ? ref : ref.id;
      let res;
      if (refId === PartyInventory.COIN_ID) res = PartyInventory.receiveCoin(typeof ref === 'object' && Number.isInteger(ref.count) ? ref.count : 1);
      else res = PartyInventory.receive(ref);
      if (res && res.ok) passed++; else lost++;
    }
    fallen.push({ name: id.name, class: id.class, level: CharacterRules.levelOf(member.character), gender: id.gender, portrait: id.portrait, mapIndex: typeof currentMapIndex !== 'undefined' ? currentMapIndex : 1, lost });
    if (typeof Sfx !== 'undefined') Sfx.play('party_fall');
    if (!o.silent) toast(I18n.tg('combat.dead', id.gender, { name: id.name }), 'danger');
    {
      if (lost > 0) toast(I18n.t('combat.dead.lost', { name: id.name }), 'warn');
    }
    return { ok: true, name: id.name, passed, lost };
  }

  // Quem está caído (Vida em 0) na equipe agora: { index, name, gender, portrait, class }.
  function downed() {
    const out = [];
    PartyState.getMembers().forEach((m, index) => {
      if (m && m.character.progress.hp <= 0) { const id = m.character.identity; out.push({ index, name: id.name, gender: id.gender, portrait: id.portrait, class: id.class }); }
    });
    return out;
  }
  function list() { return fallen.slice(); }
  function reset() { fallen = []; }
  function exportState() { return fallen.map(f => Object.assign({}, f)); }
  function importState(list) { fallen = Array.isArray(list) ? list.map(f => Object.assign({}, f)) : []; }

  return { kill, dismiss, downed, list, reset, belongings, exportState, importState };
})();
