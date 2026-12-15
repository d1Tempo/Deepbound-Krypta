/**
 * js/party/leveling.js
 * Experiência (XP) e subida de nível dos personagens, de 1 a CharacterRules.MAX_LEVEL (10).
 *  - O XP vem dos inimigos derrotados (campo "xp" do catálogo; valores de ND do SRD) e de CONCLUIR uma masmorra (descer ao mapa seguinte).
 *    Cada total é dividido em partes iguais entre os personagens vivos (em pé) da equipe. Quem estava caído ao fim da luta não recebe.
 *  - A subida só acontece ENTRE masmorras: o XP se acumula, e ao fim da masmorra (descer ao mapa seguinte) a tela da subida de nível (LevelUpScene) mostra quem subiu
 *    e só então Leveling.applyPending sobe os níveis. (addXp só soma XP; levelUp/applyPending é que sobem.)
 *  - A subida é AUTOMÁTICA: Vida e Fadiga máximas crescem (a Vida e a Fadiga atuais sobem a mesma diferença, sem cura total), o bônus de proficiência, as magias e os
 *    traços da classe vêm do nível (CharacterRules.derive), e o Aumento de Atributo (+2) é aplicado sozinho nos níveis em que a classe o tem. Um aviso diz o que veio de novo.
 *  - O nível ganho fica em progress.level (nulo = o da identidade) e o XP em progress.xp. A matemática fica oculta: a ficha só mostra uma barra de progresso.
 * Curva (a calibrar): XP total necessário para ALCANÇAR cada nível. Depende de PartyState, CharacterRules, EnemyCatalog, SpellCatalog, I18n.
 */
const Leveling = (function () {
  const LEVEL_XP = [0, 0, 100, 300, 650, 1100, 1700, 2500, 3500, 4700, 6200];    // índice = nível; o nível 1 começa com 0
  const MAP_BONUS = { base: 40, perMap: 10 };                                      // XP por personagem ao concluir o mapa N: base + perMap x N
  const levelUpListeners = [];

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  const nameOf = m => m.character.identity.name;
  const levelOf = m => CharacterRules.levelOf(m.character);
  function xpToReach(level) { return LEVEL_XP[Math.max(1, Math.min(CharacterRules.MAX_LEVEL, level))]; }
  // O nível que um total de XP dá.
  function levelForXp(xp) { let l = 1; while (l < CharacterRules.MAX_LEVEL && xp >= LEVEL_XP[l + 1]) l++; return l; }
  // Quanto falta, de 0 a 1, no caminho do nível atual para o próximo (1 no nível máximo).
  function progressFraction(member) {
    const lv = levelOf(member);
    if (lv >= CharacterRules.MAX_LEVEL) return 1;
    const lo = xpToReach(lv), hi = xpToReach(lv + 1);
    return Math.max(0, Math.min(1, ((member.character.progress.xp || 0) - lo) / (hi - lo)));
  }
  function onLevelUp(fn) { levelUpListeners.push(fn); }

  // Sobe o personagem UM nível. Devolve { level, features, spells } (o que veio de novo).
  function levelUp(index, opts) {
    const silent = Boolean(opts && opts.silent);
    const m = PartyState.getMember(index);
    if (!m || levelOf(m) >= CharacterRules.MAX_LEVEL) return null;
    const before = { maxHp: m.derived.maxHp, maxFp: m.derived.maxFp, spells: typeof SpellCatalog !== 'undefined' ? SpellCatalog.forMember(m).map(s => s.id) : [], features: m.derived.features.map(f => f.id), asi: JSON.parse(JSON.stringify(m.derived.abilities)) };
    const prog = m.character.progress;
    prog.level = levelOf(m) + 1;
    PartyState.touch();                                                   // recalcula os valores derivados
    const gainHp = m.derived.maxHp - before.maxHp, gainFp = m.derived.maxFp - before.maxFp;
    if (prog.hp > 0) prog.hp = Math.min(m.derived.maxHp, prog.hp + Math.max(0, gainHp));
    prog.fp = Math.min(m.derived.maxFp, prog.fp + Math.max(0, gainFp));
    const features = m.derived.features.filter(f => !before.features.includes(f.id) && f.id !== 'asi');      // o Aumento de Atributo tem aviso próprio (abaixo)
    const raised = CharacterRules.ABILITY_IDS.filter(a => m.derived.abilities[a].score > before.asi[a].score).map(a => CharacterRules.ABILITY_LABELS[a]);
    const spells = typeof SpellCatalog !== 'undefined' ? SpellCatalog.forMember(m).filter(s => !before.spells.includes(s.id)) : [];
    PartyState.touch();
    if (!silent) { if (typeof Sfx !== 'undefined') Sfx.play('level_up'); toast(I18n.tg('level.up', m.character.identity.gender, { name: nameOf(m), level: prog.level }), 'success'); }
    const news = features.map(f => f.name).concat(spells.map(s => s.name));
    if (news.length) toast(I18n.t('level.news', { name: nameOf(m), list: news.join(', ') }), 'info');
    if (raised.length) toast(I18n.t('level.asi', { name: nameOf(m), list: raised.join(' e ') }), 'info');
    for (const fn of levelUpListeners) { try { fn(index, prog.level); } catch (e) { /* ouvinte com defeito não derruba o jogo */ } }
    return { level: prog.level, features: features.map(f => f.name), spells: spells.map(s => s.name) };
  }

  // Quantos níveis o XP do personagem já pagou e ainda não subiram.
  function levelsDue(member) {
    const lv = levelOf(member);
    return Math.max(0, Math.min(CharacterRules.MAX_LEVEL, levelForXp(member.character.progress.xp || 0)) - lv);
  }
  // Dá XP a um personagem (pela posição). NÃO sobe de nível: isso acontece entre as masmorras (applyPending). Devolve o XP dado.
  function addXp(index, amount) {
    const m = PartyState.getMember(index);
    if (!m || !(amount > 0)) return 0;
    const prog = m.character.progress;
    prog.xp = (prog.xp || 0) + Math.floor(amount);
    PartyState.touch();
    return Math.floor(amount);
  }
  // Quem vai subir de nível na próxima passagem: [{ index, name, gender, portrait, class, from, to }].
  function pending() {
    const out = [];
    PartyState.getMembers().forEach((m, index) => {
      if (!m || m.character.progress.hp <= 0) return;
      const n = levelsDue(m);
      if (n > 0) { const id = m.character.identity; out.push({ index, name: id.name, gender: id.gender, portrait: id.portrait, class: id.class, from: levelOf(m), to: levelOf(m) + n }); }
    });
    return out;
  }
  // Sobe os níveis pendentes (um aviso por novidade, sem o som: a tela da subida toca o seu). Devolve a mesma lista de pending().
  function applyPending() {
    const list = pending();
    for (const p of list) for (let k = p.from; k < p.to; k++) levelUp(p.index, { silent: true });
    return list;
  }
  // Divide um total de XP entre os personagens vivos. Devolve a parte de cada um.
  function award(total) {
    const alive = [];
    PartyState.getMembers().forEach((m, i) => { if (m && m.character.progress.hp > 0) alive.push(i); });
    if (!alive.length || !(total > 0)) return 0;
    const share = Math.floor(total / alive.length);
    for (const i of alive) addXp(i, share);
    return share;
  }
  // Fim de uma luta vencida: o XP dos inimigos (lista de ids de tipo).
  function awardEnemies(typeIds) {
    return award(typeIds.reduce((n, id) => { const t = EnemyCatalog.get(id); return n + (t && t.xp ? t.xp : 0); }, 0));
  }
  // A equipe concluiu o mapa N (desceu para o seguinte): cada personagem vivo recebe o bônus.
  function awardMapCleared(mapIndex) {
    const each = MAP_BONUS.base + MAP_BONUS.perMap * Math.max(1, mapIndex);
    PartyState.getMembers().forEach((m, i) => { if (m && m.character.progress.hp > 0) addXp(i, each); });
    return each;
  }
  // Média (arredondada para cima) dos níveis da equipe: o recruta chega com esse nível (no mínimo 2).
  function averageLevel() {
    const ms = PartyState.getMembers().filter(Boolean);
    if (!ms.length) return 1;
    return Math.ceil(ms.reduce((n, m) => n + levelOf(m), 0) / ms.length);
  }

  return { LEVEL_XP, MAP_BONUS, xpToReach, levelForXp, levelsDue, pending, applyPending, progressFraction, onLevelUp, levelUp, addXp, award, awardEnemies, awardMapCleared, averageLevel };
})();
