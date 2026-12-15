/**
 * js/combat/bosses.js
 * Os chefes: um a cada 5 masmorras (5, 10, 15...), na sala do fim, de frente para a Porta Especial. A saída fica TRANCADA até o chefe cair.
 * Três chefes se alternam, do mais fraco ao mais forte, e cada volta deles é mais forte (mais Vida e dano):
 *   masmorras 5, 20, 35...  Clérigo Sombrio (se cura quando ferido);
 *   masmorras 10, 25, 40... General Espectral (guerreiro muito forte: 2 ações por turno, fúria na metade da Vida);
 *   masmorras 15, 30, 45... Feiticeira dos Mortos (feitiços de ataque e de defesa: raio que alcança a fileira de trás, escudo mágico, explosão que fere todos, sombras chamadas).
 * Ao chegar e ao cair, uma cena com arte (BossScene) conta o encontro.
 * O plano sai da semente do mapa (o mesmo mapa sempre tem o chefe no mesmo lugar) e é montado em loadMap, não no gerador de masmorras.
 * Depende de Enemies, EnemyCatalog, Rng, PartyInventory, I18n (tudo opcional na hora de avisar). Os textos estão em js/i18n/pt-BR.js (boss.*).
 */
const Bosses = (function () {
  const EVERY = 5;
  const HP_PER_RETURN = 15, DAMAGE_PER_RETURN = 1;     // a cada volta do mesmo chefe: +Vida, +dano
  let current = null;                                   // { enemy, id, mapIndex } do chefe do mapa atual (ou null)
  let sealedAnnounced = false;

  function isBossMap(mapIndex) { return mapIndex >= EVERY && mapIndex % EVERY === 0; }
  // Qual chefe e quantas vezes ele já voltou. n = mapa / 5: 1, 4, 7... clérigo; 2, 5, 8... general; 3, 6, 9... arquimago.
  const CYCLE = ['clerigo_sombrio', 'general_espectral', 'feiticeira_dos_mortos'];
  function pick(mapIndex) {
    if (!isBossMap(mapIndex)) return null;
    const n = mapIndex / EVERY - 1;
    return { id: CYCLE[n % 3], returns: Math.floor(n / 3) };
  }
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
    const b = pick(o.mapIndex);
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
    if (typeof BossScene !== 'undefined' && BossScene.show(id, 'fall', { onClose: finish })) return id;     // a cena da queda, e depois os avisos
    say('boss.fall.' + id, { boss: boss.name }, 'success');
    finish();
    return id;
  }

  function reset() { current = null; sealedAnnounced = false; }
  function intro(e) { return typeof BossScene !== 'undefined' && e && e.boss && !e.introduced ? (e.introduced = true, BossScene.show(e.typeId, 'intro')) : false; }

  return { EVERY, isBossMap, pick, strength, spot, setupForMap, locked, alive, currentBoss, warnSealed, takeTurn, onBattleEnd, intro, reset };
})();
