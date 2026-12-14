/**
 * js/party/skills.js
 * Habilidades de classe (não são magias: não gastam Fadiga nem têm custo nenhum). Por enquanto só o LADINO:
 *   search_secrets  Procurar passagens secretas: o ladino examina as paredes que a equipe está vendo, até RANGE casas, e descobre as
 *                   passagens secretas que ainda estão fechadas. A passagem descoberta fica MARCADA (cintila em dourado na parede e
 *                   aparece com um ponto no minimapa), mas continua emperrada: abre pela alavanca de sempre, escondida em outro beco.
 *                   Não funciona durante a batalha. Não há sorteio: achar depende só de estar perto e à vista.
 *   pick_lock       Abrir portas e passagens: abre a porta fechada logo à frente (trancada com a Chave de Ferro, de alavanca local ou remota)
 *                   ou a passagem secreta que o ladino já achou, sem chave e sem alavanca. NÃO abre a porta da Chave de Ouro, as portas de
 *                   via única vistas do lado errado, nem a de entrada ou de saída da masmorra. Não gasta a chave. Não funciona em batalha.
 *                   EXIGE um Saco de Gazuas (item 'lockpicks') na bolsa do próprio ladino; cada abertura gasta 1 uso do saco, que some ao acabar.
 *   search_traps    Procurar armadilhas: marca (no chão) as armadilhas ocultas que a equipe vê a até RANGE casas. Só o ladino as descobre.
 *   disarm_trap     Desarmar armadilha: desarma a armadilha achada na casa logo à frente; ela fica inerte. Não funciona em batalha.
 * TODA habilidade passa por um TESTE: d20 + bônus do personagem (derived.skills / derived.tools: atributo + proficiência, dobrada na especialização)
 * contra uma CD (dificuldade). Os números ficam escondidos do jogador; ele só lê o resultado. Ver DC e check() abaixo.
 * (As armadilhas virão depois: "disarm"/"detect_traps".)
 * O nome e a descrição vêm de I18n (skill.<id>, skill.<id>.desc). Depende de PartyState, I18n, Turns (opcional) e do mapa (doors, currentVisibleSet).
 */
const Skills = (function () {
  const RANGE = 5;
  const PICKS_ID = 'lockpicks';   // Saco de Gazuas: pré-requisito de pick_lock
  const LIST = [
    { id: 'search_secrets', icon: '🔍', classes: ['rogue'] },
    { id: 'pick_lock', icon: '🗝️', classes: ['rogue'] },
    { id: 'search_traps', icon: '👁️', classes: ['rogue'] },
    { id: 'disarm_trap', icon: '🔧', classes: ['rogue'] }
  ];

  // Dificuldades (CD) dos testes. Valores em proposta, a calibrar.
  const DC = {
    secretBase: 11,                                   // passagem secreta: 11 + metade da distância (arredondada para cima)
    trapFind: { dart: 12, guillotine: 13, alarm: 11 }, // achar a armadilha oculta
    disarm: { dart: 13, guillotine: 15, alarm: 12 },   // desarmar
    lock: { door: 15, iron: 17, secret: 19 }           // abrir sem chave: porta comum/de alavanca, fechadura de Chave de Ferro, passagem secreta
  };
  const DISARM_BLUNDER = 5;   // errar o teste de desarmar por 5 ou mais dispara a armadilha
  let forcedRng = null;   // só para testes: fixa o dado de todos os testes (Skills.setRng(() => 0.99) = sempre 20)
  // d20 + bônus. src: { skill: 'perception' } ou { tool: 'thieves_tools' }. Devolve { d20, bonus, total, dc, success, fumble, crit }.
  function check(member, src, dc, rng) {
    const random = rng || forcedRng || Rng.random;
    const d20 = Math.floor(random() * 20) + 1;
    const d = member.derived || {};
    const entry = src.tool ? (d.tools && d.tools[src.tool]) : (d.skills && d.skills[src.skill]);
    const bonus = entry ? entry.bonus : 0;
    const total = d20 + bonus;
    return { d20, bonus, total, dc, success: total >= dc, fumble: d20 === 1, crit: d20 === 20 };
  }
  // Cada coisa procurada só é testada UMA vez por casa e direção (senão bastaria repetir o botão até acertar).
  function spotKey() { return player.x + ',' + player.y + ',' + player.dir; }
  function untried(target) { return !(target.triedFrom && target.triedFrom.includes(spotKey())); }
  function markTried(target) { (target.triedFrom = target.triedFrom || []).push(spotKey()); }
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

  function search(memberIndex, opts) {
    const member = PartyState.getMember(memberIndex);
    const name = firstName(member);
    const candidates = nearbySecrets();
    const fresh = candidates.filter(untried);
    if (candidates.length && !fresh.length) { toast(I18n.t('skill.search.tried', { name }), 'info'); return { ok: true, found: 0, tried: true }; }
    const found = [];
    for (const d of fresh) {
      markTried(d);
      const dist = Math.abs(d.x - player.x) + Math.abs(d.y - player.y);
      if (check(member, { skill: 'investigation' }, DC.secretBase + Math.ceil(dist / 2), opts && opts.rng).success) found.push(d);
    }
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

  // A porta (ou passagem) fechada logo à frente da equipe, ou null.
  function doorAhead() {
    const d = DIRECTIONS[player.dir];
    const x = player.x + d.dx, y = player.y + d.dy;
    if (typeof isAnyDoorCell !== 'function' || !isAnyDoorCell(x, y)) return null;
    return getDoor(x, y) || null;
  }

  function pickLock(memberIndex, opts) {
    const member = PartyState.getMember(memberIndex);
    const name = firstName(member);
    const door = doorAhead();
    const say = (key, kind) => { toast(I18n.t(key, { name }), kind || 'info'); };
    const secretUnknown = door && door.isSecret && !door.found && !door.discoveredSecret && !door.open;
    if (!door || secretUnknown) { say('skill.open.none'); return { ok: false, reason: 'none' }; }
    if (door.type === TILE_ENTRANCE_DOOR || door.type === TILE_SPECIAL_DOOR) { say('skill.open.none'); return { ok: false, reason: 'none' }; }
    if (door.open) { say('skill.open.already'); return { ok: false, reason: 'already' }; }
    if (door.lockType === 'gold') { say('skill.open.gold', 'warn'); return { ok: false, reason: 'gold' }; }
    if (door.isOneWay) {
      const f = DIRECTIONS[door.forwardDir];
      if (player.x === door.x + f.dx && player.y === door.y + f.dy) { say('skill.open.oneway', 'warn'); return { ok: false, reason: 'oneway' }; }
    }
    // Sem o Saco de Gazuas na bolsa do ladino, ele não abre nada. Cada abertura gasta 1 uso; ao acabar, o saco some.
    if (typeof PartyInventory !== 'undefined' && !PartyInventory.hasTool(memberIndex, PICKS_ID)) { say('skill.open.nopicks', 'warn'); return { ok: false, reason: 'nopicks' }; }
    const dc = door.isSecret ? DC.lock.secret : (door.lockType === 'iron' ? DC.lock.iron : DC.lock.door);
    const roll = check(member, { tool: 'thieves_tools' }, dc, opts && opts.rng);
    // Cada tentativa gasta 1 uso do saco (2 se o ladino se atrapalha), dê certo ou não; ao acabar, o saco some.
    const wear = typeof PartyInventory !== 'undefined' ? PartyInventory.wearTool(memberIndex, PICKS_ID, roll.fumble ? 2 : 1) : null;
    const wearToasts = () => {
      if (wear && wear.broken) toast(I18n.t('skill.open.picksBroke', { name }), 'warn');
      else if (wear && wear.low) toast(I18n.t('skill.open.picksLow', { name }), 'warn');
    };
    if (!roll.success) {
      say(roll.fumble ? 'skill.open.fumble' : 'skill.open.fail', 'warn');
      wearToasts();
      if (typeof updateAll === 'function') updateAll();
      return { ok: false, reason: 'failed', roll };
    }
    door.unlocked = true;
    door.open = true;
    if (door.isSecret) door.discoveredSecret = true;
    if (typeof playDoorSound === 'function') playDoorSound(door.visualStyle === 'iron' ? 'iron' : 'wood');
    say(door.isSecret ? 'skill.open.secret' : (door.lockType === 'iron' ? 'skill.open.lock' : 'skill.open.door'), 'success');
    wearToasts();
    if (typeof startDoorAnimation === 'function') startDoorAnimation();
    if (typeof updateFogOfWar === 'function') updateFogOfWar();
    if (typeof updateAll === 'function') updateAll();
    return { ok: true, opened: door, roll };
  }

  // Armadilhas (js/dungeon/traps.js): só o ladino as descobre. Procurar marca as que a equipe vê a até RANGE casas; desarmar atua na casa à frente.
  function searchTraps(memberIndex, opts) {
    const member = PartyState.getMember(memberIndex);
    const name = firstName(member);
    const candidates = typeof Traps !== 'undefined' ? Traps.hiddenNear(RANGE) : [];
    const fresh = candidates.filter(untried);
    if (candidates.length && !fresh.length) { toast(I18n.t('skill.traps.tried', { name }), 'info'); return { ok: true, found: 0, tried: true }; }
    const found = [];
    for (const t of fresh) {
      markTried(t);
      if (check(member, { skill: 'perception' }, DC.trapFind[t.type] || 12, opts && opts.rng).success) found.push(t);
    }
    for (const t of found) t.found = true;
    if (found.length) {
      toast(I18n.t(found.length > 1 ? 'skill.traps.found.many' : 'skill.traps.found', { name }), 'warn');
      if (typeof MagicSight !== 'undefined' && MagicSight.refresh) MagicSight.refresh();
      if (typeof updateAll === 'function') updateAll();
      if (typeof renderFirstPerson === 'function') renderFirstPerson();
    } else {
      toast(I18n.t('skill.traps.none', { name }), 'info');
    }
    return { ok: true, found: found.length };
  }

  function disarmTrap(memberIndex, opts) {
    const member = PartyState.getMember(memberIndex);
    const name = firstName(member);
    const t = typeof Traps !== 'undefined' ? Traps.ahead() : null;
    if (!t || (t.state === 'armed' && !t.found)) { toast(I18n.t('skill.disarm.none', { name }), 'info'); return { ok: false, reason: 'none' }; }
    if (t.state !== 'armed') { toast(I18n.t('skill.disarm.inert'), 'info'); return { ok: false, reason: 'inert' }; }
    const roll = check(member, { tool: 'thieves_tools' }, DC.disarm[t.type] || 13, opts && opts.rng);
    if (!roll.success) {
      if (DC.disarm[t.type] - roll.total >= DISARM_BLUNDER || roll.fumble) {   // errou feio: a armadilha dispara
        toast(I18n.t('skill.disarm.blunder', { name }), 'danger');
        const res = Traps.trigger(t, opts);
        if (typeof MagicSight !== 'undefined' && MagicSight.refresh) MagicSight.refresh();
        if (typeof updateAll === 'function') updateAll();
        if (typeof renderFirstPerson === 'function') renderFirstPerson();
        return { ok: false, reason: 'blunder', roll, trap: res };
      }
      toast(I18n.t('skill.disarm.fail', { name }), 'warn');
      return { ok: false, reason: 'failed', roll };
    }
    Traps.disarm(t);
    if (typeof MagicSight !== 'undefined' && MagicSight.burst) MagicSight.burst(t.x, t.y);     // estrelinhas brancas, e depois tudo some
    if (typeof MagicSight !== 'undefined' && MagicSight.refresh) MagicSight.refresh();
    toast(I18n.t('skill.disarm.' + t.type, { name }), 'success');
    if (typeof updateAll === 'function') updateAll();
    if (typeof renderFirstPerson === 'function') renderFirstPerson();
    return { ok: true, disarmed: t, roll };
  }

  // Usa a habilidade de um personagem. Devolve { ok, reason?, found? }.
  function use(memberIndex, id, opts) {
    const member = PartyState.getMember(memberIndex);
    if (!member || !has(id) || !forMember(member).some(s => s.id === id)) return { ok: false, reason: 'unknown' };
    if (member.character.progress.hp <= 0) { toast(I18n.t('combat.fallen.cant', { name: member.character.identity.name }), 'info'); return { ok: false, reason: 'down' }; }
    if (typeof Turns !== 'undefined' && Turns.isActive()) { toast(I18n.t('skill.notNow'), 'warn'); return { ok: false, reason: 'battle' }; }
    if (id === 'search_secrets') return search(memberIndex, opts);
    if (id === 'pick_lock') return pickLock(memberIndex, opts);
    if (id === 'search_traps') return searchTraps(memberIndex, opts);
    if (id === 'disarm_trap') return disarmTrap(memberIndex, opts);
    return { ok: false, reason: 'unknown' };
  }

  return { RANGE, DC, check, setRng: fn => { forcedRng = fn; }, has, get, all, forMember, nearbySecrets, doorAhead, use };
})();
