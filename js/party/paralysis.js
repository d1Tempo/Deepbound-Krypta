/**
 * js/party/paralysis.js
 * Paralisia (garras do carniçal). Vale só DENTRO da luta: o personagem paralisado perde as próximas N vezes dele (Turns.beginTurn chama consume) e
 * o cartão mostra a marca ⏸. Acaba sozinha ao fim da batalha (clearAll). A matemática (teste de Constituição, oculto) não aparece: só "está paralisado" ou "resistiu".
 */
const Paralysis = (function () {
  const turns = new Map();       // nome do personagem -> vezes que ainda perde
  function nameOf(m) { return m.character.identity.name; }
  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function is(index) { const m = PartyState.getMember(index); return Boolean(m && turns.get(nameOf(m)) > 0); }
  // Teste de resistência (Constituição) contra a CD. Devolve true se resistiu. rng: 0..1.
  function resists(member, dc, rng) {
    if (typeof ClassFeatures !== 'undefined') return ClassFeatures.save(member, dc, rng, 'paralysis');   // Indomável, Aura de Proteção e de Coragem
    const natural = 1 + Math.floor((rng || Rng.random)() * 20);
    return natural + member.derived.abilities.con.mod >= dc;
  }
  // Paraliza o personagem pelas próximas "n" vezes (renovar não soma). Devolve false se já caído.
  function apply(index, n) {
    const m = PartyState.getMember(index);
    if (!m || m.character.progress.hp <= 0) return false;
    turns.set(nameOf(m), Math.max(turns.get(nameOf(m)) || 0, n || 1));
    PartyState.touch();
    toast(I18n.tg('paralysis.applied', m.character.identity.gender, { name: nameOf(m) }), 'danger');
    return true;
  }
  // Começo da vez do personagem: se está paralisado, perde a vez (gasta uma). Devolve true se perdeu.
  function consume(index) {
    const m = PartyState.getMember(index);
    if (!m || !is(index)) return false;
    const left = turns.get(nameOf(m)) - 1;
    if (left > 0) turns.set(nameOf(m), left); else turns.delete(nameOf(m));
    PartyState.touch();
    toast(I18n.tg('paralysis.skip', m.character.identity.gender, { name: nameOf(m) }), 'warn');
    return true;
  }
  function clearAll() { if (!turns.size) return; turns.clear(); PartyState.touch(); }
  return { is, resists, apply, consume, clearAll };
})();
