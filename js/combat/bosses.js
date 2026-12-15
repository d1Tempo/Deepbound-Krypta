/**
 * js/combat/bosses.js
 * Os chefes guardam a sala do fim da masmorra, de frente para a Porta Especial, que fica TRANCADA até o chefe cair.
 * QUANDO aparecem (plan): a contagem de masmorras desde o último chefe (ou desde o começo da partida) decide. Da 4ª masmorra da contagem em diante há uma
 * chance de chefe que sobe a cada masmorra (CHANCE: 25%, 50%, 75%) até ser certa na 7ª. Quando um chefe aparece, a contagem zera. Tudo sai da semente da partida
 * e do número do mapa (o mesmo mapa sempre dá o mesmo resultado).
 * QUEM aparece: do mais fraco ao mais forte (Clérigo Sombrio, General Espectral, Feiticeira dos Mortos) até que todos tenham aparecido; depois, qualquer um, sorteado.
 * A cada vez que o MESMO chefe volta, fica mais forte (mais Vida e dano). O plano é montado em loadMap, não no gerador de masmorras.
 *   Clérigo Sombrio (o mais fraco): se cura quando ferido.
 *   General Espectral: guerreiro muito forte: 2 ações por turno, fúria na metade da Vida.
 *   Feiticeira dos Mortos (a mais forte): feitiços de ataque e de defesa: raio que alcança a fileira de trás, escudo mágico, explosão que fere todos, sombras chamadas.
 * Ao chegar e ao cair, uma cena com arte (BossScene) conta o encontro.
 * Depende de Enemies, EnemyCatalog, Rng, PartyInventory, I18n (tudo opcional na hora de avisar). Os textos estão em js/i18n/pt-BR.js (boss.*).
 */
const Bosses = (function () {
  const FIRST = 4, SURE = 7;                           // da 4ª masmorra da contagem há chance; na 7ª é certo
  const CHANCE = { 4: 0.25, 5: 0.5, 6: 0.75 };         // a 7ª é 100%
  const HP_PER_RETURN = 15, DAMAGE_PER_RETURN = 1;     // a cada volta do mesmo chefe: +Vida, +dano
  const CYCLE = ['clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos'];     // do mais fraco ao mais forte
  let current = null;                                   // { enemy, id, mapIndex } do chefe do mapa atual (ou null)
  let sealedAnnounced = false;
  const cache = new Map();

  // Um número de 0 a 1 que só depende da semente da partida, do mapa e de um "sal" (sem gastar o sorteio do jogo).
  function unit(seed, n, salt) {
    let h = (Number(seed) >>> 0) ^ Math.imul(n + 1, 0x9E3779B1) ^ Math.imul(salt, 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  // O mapa mapIndex tem chefe? Devolve { id, returns } ou null. Simula a partida desde o mapa 1.
  function plan(mapIndex, seed) {
    const sd = seed !== undefined ? seed : (typeof Rng !== 'undefined' && Rng.gameSeed ? Rng.gameSeed() : 0);
    const key = sd + ':' + mapIndex;
    if (cache.has(key)) return cache.get(key);
    let since = 0, seen = 0, result = null;
    const times = {};
    for (let m = 1; m <= mapIndex; m++) {
      since++;
      if (since < FIRST) continue;
      const p = since >= SURE ? 1 : CHANCE[since];
      if (unit(sd, m, 1) >= p) continue;
      const id = seen < CYCLE.length ? CYCLE[seen] : CYCLE[Math.floor(unit(sd, m, 2) * CYCLE.length)];
      seen++; since = 0;
      if (m === mapIndex) result = { id, returns: times[id] || 0 };
      times[id] = (times[id] || 0) + 1;
    }
    if (cache.size > 200) cache.clear();
    cache.set(key, result);
    return result;
  }
  function isBossMap(mapIndex, seed) { return plan(mapIndex, seed) !== null; }
  function pick(mapIndex, seed) { return plan(mapIndex, seed); }
  function strength(returns) { return { hpBonus: returns * HP_PER_RETURN, dmgBonus: returns * DAMAGE_PER_RETURN }; }

  // A casa do chefe: a sala mais perto da saída, a casa livre mais perto do centro dela. taken: casas já usadas (chaves, itens, armadilhas...).
  function spot(rooms, goal, grid, taken, rng) {
    const dist = r => Math.abs((r.x0 + r.x1) / 2 - goal.x) + Math.abs((r.y0 + r.y1) / 2 - goal.y);
    const room = rooms.slice().sort((a, b) => dist(a) - dist(b))[0];
    if (!room) return null;
    const cx = (room.x0 + room.x1) / 2, cy = (room.y0 + room.y1) / 2;
    const cells = [];
    for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) {
      if (!grid[y] || grid[y][x] !== TILE_FREE || taken.has(`${x},${y}`)) continue;
      cells.push({ x, y, d: Math.abs(x - cx) + Math.abs(y - cy) + rng() * 0.5 });
    }
    cells.sort((a, b) => a.d - b.d);
    return cells[0] || null;
  }

  // Monta o chefe do mapa (se for mapa de chefe). Devolve o inimigo criado ou null.
  function setupForMap(o) {
    current = null; sealedAnnounced = false;
    const b = pick(o.mapIndex, o.seed);
    if (!b) return null;
    const rng = o.rng || Rng.random;
    const where = spot(o.rooms, o.goal, o.grid, o.taken || new Set(), rng);
    if (!where) return null;
    for (const e of Enemies.all()) if (e.x === where.x && e.y === where.y) Enemies.remove(e);     // a casa do chefe é só dele
    const s = strength(b.returns);
    const e = Enemies.create(b.id, where.x, where.y, s);
    if (!e) return null;
    e.boss = true; e.group = 'boss'; e.place = 'boss'; e.awake = true;
    current = { enemy: e, id: b.id, mapIndex: o.mapIndex };
    if (typeof preloadEnemySheets === 'function') preloadEnemySheets();
    if (typeof Guardians !== 'undefined') Guardians.start();
    return e;
  }

  function alive() { return !!current && current.enemy.hp > 0; }
  function locked() { return alive(); }
  function currentBoss() { return current ? current.enemy : null; }
  function say(key, p, kind) { if (typeof showToast === 'function' && typeof I18n !== 'undefined') showToast(I18n.t(key, p), kind || 'info'); }
  function warnSealed() { say('boss.sealed', { boss: EnemyCatalog.get(current.id).name }, 'warn'); }

  // Chamado por Turns.act no começo da ação do chefe. Devolve true se ele gastou a ação em algo que não é atacar. io: { add(inimigo), hurtAll(dano) }.
  function takeTurn(e, type, io) {
    e.turns = (e.turns || 0) + 1;
    const p = type.phase || {};
    if (!e.phased && e.hp <= (e.maxHp || type.hp) / 2 && (p.rage || p.summon)) {          // metade da Vida: o chefe muda
      e.phased = true;
      say('boss.phase.' + type.id, { boss: type.name }, 'danger');
      if (p.rage) e.dmgBonus = (e.dmgBonus || 0) + p.rage;
      if (p.summon && summon(e, p.summon, io)) return true;
    }
    const h = type.heal;
    if (h && e.hp <= (e.maxHp || type.hp) * h.below && (e.healsLeft === undefined ? (e.healsLeft = h.times) : e.healsLeft) > 0) {   // se cura (gasta a ação)
      e.healsLeft--;
      const amount = PartyInventory.rollDice(h.dice) + h.bonus;
      e.hp = Math.min(e.maxHp || type.hp, e.hp + amount);
      say('boss.heal.' + type.id, { boss: type.name }, 'danger');
      if (typeof Sfx !== 'undefined') Sfx.play('spell_heal');
      return true;
    }
    if (type.ward && !(e.ward > 0) && e.turns % 2 === 1 && e.turns > 1) {                  // escudo mágico: absorve os próximos golpes
      e.ward = type.ward.amount + (e.dmgBonus || 0) * 2;
      say('boss.ward.' + type.id, { boss: type.name }, 'warn');
      return true;
    }
    if (type.blast && e.turns % type.blast.every === 0) {                                  // explosão: fere toda a equipe
      say('boss.blast.' + type.id, { boss: type.name }, 'danger');
      io.hurtAll(Math.max(1, PartyInventory.rollDice(type.blast.dice) + (e.dmgBonus || 0)), type.name);
      return true;
    }
    return false;
  }
  function summon(e, id, io) {
    let made = 0;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = e.x + dx, y = e.y + dy;
      if (made >= 2 || (x === player.x && y === player.y)) continue;
      if (!dungeonMap[y] || dungeonMap[y][x] !== TILE_FREE || Enemies.at(x, y)) continue;
      const s = Enemies.create(id, x, y);
      if (s) { made++; io.add(s); }
    }
    if (made && typeof preloadEnemySheets === 'function') preloadEnemySheets();
    return made > 0;
  }

  // A luta acabou: se o chefe caiu, a saída se abre e a equipe recebe a recompensa.
  function onBattleEnd(result) {
    if (!current || result !== 'victory' || alive()) return false;
    const boss = EnemyCatalog.get(current.id);
    const gold = 100 + 25 * current.mapIndex;
    if (typeof PartyInventory !== 'undefined') PartyInventory.receiveCoin(gold);
    const id = current.id;
    current = null;
    const finish = () => { say('boss.unsealed', {}, 'success'); say('boss.reward', {}, 'success'); };
    const firstFall = typeof Story === 'undefined' || !Story.bossDefeated(id);
    if (typeof Story !== 'undefined') Story.markBossDefeated(id);
    if (firstFall && typeof BossScene !== 'undefined' && BossScene.show(id, 'fall', { onClose: finish })) return id;     // 1ª queda: a cena de ameaça de retorno, e depois os avisos
    say(firstFall ? 'boss.fall.' + id : 'boss.vanish.' + id, { boss: boss.name }, 'success');     // nas outras vezes, só o texto: o chefe sumiu, mas pode voltar
    finish();
    return id;
  }

  function reset() { current = null; sealedAnnounced = false; }
  // A chegada do chefe: na 1ª vez, a cena com a fala dele; nas outras, só uma linha de texto. Devolve true se já avisou (a luta não precisa avisar de novo).
  function intro(e) {
    if (!e || !e.boss || e.introduced) return false;
    e.introduced = true;
    const seen = typeof Story !== 'undefined' && Story.bossSeen(e.typeId);
    if (typeof Story !== 'undefined') Story.markBossSeen(e.typeId);
    if (seen) { say('boss.return.' + e.typeId, {}, 'danger'); return true; }
    return typeof BossScene !== 'undefined' ? BossScene.show(e.typeId, 'intro') : false;
  }

  return { FIRST, SURE, CHANCE, plan, isBossMap, pick, strength, spot, setupForMap, locked, alive, currentBoss, warnSealed, takeTurn, onBattleEnd, intro, reset };
})();
