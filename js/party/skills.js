/**
 * js/party/skills.js
 * Habilidades de classe (não são magias: não gastam Fadiga nem têm custo nenhum). Por enquanto só o LADINO:
 *   search_secrets  Procurar passagens secretas: o ladino examina as paredes que a equipe está vendo, até RANGE casas, e descobre as
 *                   passagens secretas que ainda estão fechadas. A passagem descoberta fica MARCADA (cintila em dourado na parede e
 *                   aparece com um ponto no minimapa), mas continua emperrada: abre pela alavanca de sempre, escondida em outro beco.
 *                   Não funciona durante a batalha. Não há sorteio: achar depende só de estar perto e à vista.
 * (As armadilhas virão depois: "disarm"/"detect_traps".)
 * O nome e a descrição vêm de I18n (skill.<id>, skill.<id>.desc). Depende de PartyState, I18n, Turns (opcional) e do mapa (doors, currentVisibleSet).
 */
const Skills = (function () {
  const RANGE = 5;
  const LIST = [
    { id: 'search_secrets', icon: '🔍', classes: ['rogue'] }
  ];
  const byId = {};
  for (const s of LIST) {
    const copy = Object.assign({}, s);
    Object.defineProperty(copy, 'name', { enumerable: true, get: () => I18n.t('skill.' + s.id) });
    Object.defineProperty(copy, 'description', { enumerable: true, get: () => I18n.t('skill.' + s.id + '.desc') });
    byId[s.id] = Object.freeze(copy);
  }
  function has(id) { return Boolean(byId[id]); }
  function get(id) { return byId[id] || null; }
  function all() { return LIST.map(s => byId[s.id]); }
  function forMember(member) {
    const cls = member && member.character && member.character.identity.class;
    return LIST.filter(s => s.classes.includes(cls)).map(s => byId[s.id]);
  }

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function firstName(member) { return member.character.identity.name.split(' ')[0]; }

  // Passagens secretas fechadas e ainda não achadas, que a equipe vê agora a até RANGE casas.
  function nearbySecrets() {
    const out = [];
    for (const key in doors) {
      const d = doors[key];
      if (!d || !d.isSecret || d.found || d.discoveredSecret || d.anim >= 0.02) continue;
      if (typeof currentVisibleSet !== 'undefined' && !currentVisibleSet.has(key)) continue;
      if (Math.abs(d.x - player.x) + Math.abs(d.y - player.y) > RANGE) continue;
      out.push(d);
    }
    return out;
  }

  function search(memberIndex) {
    const member = PartyState.getMember(memberIndex);
    const name = firstName(member);
    const found = nearbySecrets();
    for (const d of found) d.found = true;
    if (found.length) {
      toast(I18n.t(found.length > 1 ? 'skill.search.found.many' : 'skill.search.found', { name }), 'portal');
      if (typeof MagicSight !== 'undefined' && MagicSight.refresh) MagicSight.refresh();
      if (typeof updateAll === 'function') updateAll();
      if (typeof renderFirstPerson === 'function') renderFirstPerson();
    } else {
      toast(I18n.t('skill.search.none', { name }), 'info');
    }
    return { ok: true, found: found.length };
  }

  // Usa a habilidade de um personagem. Devolve { ok, reason?, found? }.
  function use(memberIndex, id) {
    const member = PartyState.getMember(memberIndex);
    if (!member || !has(id) || !forMember(member).some(s => s.id === id)) return { ok: false, reason: 'unknown' };
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: member.character.identity.name }), 'info'); return { ok: false, reason: 'down' }; }
    if (typeof Turns !== 'undefined' && Turns.isActive()) { toast(I18n.t('skill.notNow'), 'warn'); return { ok: false, reason: 'battle' }; }
    if (id === 'search_secrets') return search(memberIndex);
    return { ok: false, reason: 'unknown' };
  }

  return { RANGE, has, get, all, forMember, nearbySecrets, use };
})();
