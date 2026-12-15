/**
 * js/party/recruits.js
 * Recrutas: aventureiros que esperam na masmorra e podem entrar na equipe. São personagens fixos (Cassian e Elara, que já existem entre os
 * presets, mas fora do grupo inicial). SÓ APARECEM QUANDO HÁ UMA VAGA VAZIA na equipe (alguém morreu), e não logo: só depois de a equipe passar por
 * WAIT_MIN a WAIT_MAX masmorras inteiras com a vaga vazia (sorteado pela semente), para não parecer que o recruta veio só tapar o buraco. Entram no NÍVEL MÉDIO da
 * equipe (arredondado para cima, no mínimo 2) e aparecem a partir do mapa 3, um por mapa, numa sala do MEIO PARA O FIM da
 * masmorra (longe da partida, nunca na sala da partida nem na da saída, de preferência sem inimigos e longe de portas, itens e armadilhas).
 * Quem não foi encontrado (o mapa acabou) volta a esperar no mapa seguinte; quem foi dispensado ("siga seu caminho") não volta mais.
 * REGRA: todo recruta é uma versão melhorada de um personagem da MESMA CLASSE do grupo inicial (testada em tests/recruits.test.js); o paladino Cassian não tem par.
 * O sorteio da sala sai da semente do mapa (o mesmo mapa, a mesma sala); o que muda é só QUEM está lá (estado da partida: reset() ao recomeçar).
 * A equipe com vaga vazia recebe o recruta na primeira vaga; com a equipe cheia, o jogador escolhe quem sai (dispensado de vez: os itens dele
 * passam aos que ficam, como na morte; não existe elenco de reserva). Quem morreu na partida não volta como recruta.
 * O planejamento roda em game.js (loadMap), depois do gerador: o gerador de masmorras não é alterado.
 * Depende de config.js (constantes), Rng, CharacterPresets, CharacterProviders, PartyState, PartyDeath, I18n.
 */
const Recruits = (function () {
  const MIN_MAP = 3;               // primeiro mapa com recruta
  const MIN_DOOR_DIST = 2;         // longe de portas
  const MIN_FIXED_DIST = 3;        // e da partida, da saída e da chegada
  const FAR_FRACTION = 0.4;        // "do meio para o final": salas a pelo menos 40% do caminho até a sala mais distante
  const SEED_SALT = 0x5eed7a11;
  const WAIT_SALT = 0x3a17c0de;
  const WAIT_MIN = 2, WAIT_MAX = 3;   // masmorras inteiras com a vaga vazia antes de um recruta poder aparecer
  // Quem pode ser recrutado, na ordem. key: nome dos arquivos de arte (assets/recruits/<key>.png e assets/ui/recruit_<key>.png) e dos textos (recruit.<key>.*).
  const ROSTER = [
    { key: 'cassian', presetId: 'preset-paladino-humano-m', level: 2, minMap: 3 },
    { key: 'elara', presetId: 'preset-ladino-humano-f', level: 2, minMap: 4 }
  ];

  let resolved = new Set();        // quem já entrou na equipe ou foi dispensado nesta partida
  let emptyMaps = 0;               // mapas já carregados com uma vaga vazia na equipe (o 1º é o mapa depois da morte)
  let waitMaps = null;             // quantas masmorras inteiras esperar (sorteado quando a vaga abre)
  let current = null;              // o recruta que espera neste mapa: { key, presetId, level, x, y, name, gender, portrait, state: 'waiting' }

  function reset() { resolved = new Set(); current = null; emptyMaps = 0; waitMaps = null; }
  // Para salvar a partida: o que a partida lembra (quem já entrou ou foi dispensado e a contagem da espera).
  function exportState() { return { resolved: [...resolved], emptyMaps, waitMaps }; }
  function importState(s) { const o = s || {}; resolved = new Set(Array.isArray(o.resolved) ? o.resolved : []); current = null; emptyMaps = Number.isInteger(o.emptyMaps) ? o.emptyMaps : 0; waitMaps = Number.isInteger(o.waitMaps) ? o.waitMaps : null; }
  function resetWait() { emptyMaps = 0; waitMaps = null; }
  // Já passou tempo suficiente com a vaga vazia? Com a equipe cheia, nunca.
  function waitedEnough() { return waitMaps !== null && emptyMaps - 1 >= waitMaps; }
  function entryOf(key) { return ROSTER.find(r => r.key === key) || null; }

  // Já está na equipe, ou morreu na partida? (compara pelo nome do preset)
  function nameOfPreset(presetId) {
    const p = CharacterPresets.get(presetId);
    return p ? p.identity.name : null;
  }
  function unavailable(entry) {
    if (resolved.has(entry.key)) return true;
    const name = nameOfPreset(entry.presetId);
    if (!name) return true;
    if (PartyState.getMembers().some(m => m && m.character.identity.name === name)) return true;
    if (typeof PartyDeath !== 'undefined' && PartyDeath.list().some(f => f.name === name)) return true;
    return false;
  }
  // Quem espera no mapa N: o primeiro da lista que já pode aparecer (minMap) e ainda está disponível. Só um por mapa.
  function candidateFor(mapIndex) {
    if (mapIndex < MIN_MAP || !waitedEnough() || freeSlot() < 0) return null;
    return ROSTER.find(e => e.minMap <= mapIndex && !unavailable(e)) || null;
  }

  // Distância de caminhada (em casas) desde a partida: qualquer casa que não é parede conta (portas também).
  function distancesFrom(grid, start) {
    const n = grid.length;
    const dist = Array.from({ length: n }, () => new Array(n).fill(-1));
    const q = [[start.x, start.y]];
    dist[start.y][start.x] = 0;
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || dist[ny][nx] >= 0 || grid[ny][nx] === TILE_WALL) continue;
        dist[ny][nx] = dist[y][x] + 1;
        q.push([nx, ny]);
      }
    }
    return dist;
  }

  // Escolhe a casa do recruta. opts: { grid, rooms, mapIndex, taken: Set("x,y") (itens, chaves, moedas, inimigos, armadilhas, portas), seed (semente do mapa) }.
  // Devolve { x, y } ou null. Puro: não muda estado.
  function pickSpot(opts) {
    const { grid, rooms } = opts;
    const taken = opts.taken || new Set();
    const enemyCells = opts.enemyCells || new Set();
    // o sorteio sai só da semente do mapa (não consome o sorteio global)
    let rolled = 0;
    Rng.withSeed((opts.seed ^ SEED_SALT) >>> 0, () => { rolled = Rng.random(); });
    const rand = () => rolled;
    const n = grid.length;
    const dist = distancesFrom(grid, START_POS);
    const fixed = [START_POS, GOAL_POS, ARRIVAL_POS, typeof ENTRANCE_DOOR_POS !== 'undefined' ? ENTRANCE_DOOR_POS : null].filter(Boolean);
    const doorCells = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = grid[y][x];
      if (v === TILE_DOOR || v === TILE_ENTRANCE_DOOR || v === TILE_SPECIAL_DOOR) doorCells.push({ x, y });
    }
    const goodCell = (x, y) => y >= 0 && y < n && x >= 0 && x < n && grid[y][x] === TILE_FREE && dist[y][x] >= 0 && !taken.has(x + ',' + y)
      && doorCells.every(d => Math.abs(d.x - x) + Math.abs(d.y - y) >= MIN_DOOR_DIST)
      && fixed.every(f => Math.abs(f.x - x) + Math.abs(f.y - y) >= MIN_FIXED_DIST);
    const contains = (r, p) => p && p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;

    // para cada sala: a casa boa mais perto do centro e a distância de caminhada até ela
    const info = [];
    for (const r of rooms) {
      if (contains(r, START_POS) || contains(r, GOAL_POS) || contains(r, ARRIVAL_POS)) continue;
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      let best = null, bestD = Infinity;
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
        if (!goodCell(x, y)) continue;
        const d = Math.abs(x - cx) + Math.abs(y - cy);
        if (d < bestD) { bestD = d; best = { x, y }; }
      }
      if (best) {
        const hasEnemy = [...enemyCells].some(k => { const [ex, ey] = k.split(',').map(Number); return ex >= r.x0 && ex <= r.x1 && ey >= r.y0 && ey <= r.y1; });
        info.push({ room: r, spot: best, walk: dist[best.y][best.x], hasEnemy });
      }
    }
    if (!info.length) return null;
    const maxWalk = Math.max(...info.map(i => i.walk));
    let pool = info.filter(i => i.walk >= maxWalk * FAR_FRACTION);       // do meio para o final
    const calm = pool.filter(i => !i.hasEnemy);
    if (calm.length) pool = calm;                                          // de preferência numa sala sem inimigos
    pool.sort((a, b) => a.walk - b.walk || a.room.x0 - b.room.x0 || a.room.y0 - b.room.y0);   // ordem estável antes de sortear
    const pick = pool[Math.floor(rand() * pool.length)];
    return { x: pick.spot.x, y: pick.spot.y };
  }

  // Prepara o recruta do mapa que acabou de ser gerado (chamado por loadMap). opts: { grid, rooms, mapIndex, taken, enemyCells, seed }. Devolve o recruta ou null.
  function setupForMap(opts) {
    current = null;
    if (freeSlot() < 0) resetWait();                                        // equipe cheia: nada a esperar
    else {
      emptyMaps++;
      if (waitMaps === null) Rng.withSeed(((opts.seed || 0) ^ WAIT_SALT) >>> 0, () => { waitMaps = WAIT_MIN + Math.floor(Rng.random() * (WAIT_MAX - WAIT_MIN + 1)); });
    }
    const entry = candidateFor(opts.mapIndex);
    if (!entry) return null;
    const spot = pickSpot(opts);
    if (!spot) return null;
    const preset = CharacterPresets.get(entry.presetId);
    const id = preset.identity;
    current = { key: entry.key, presetId: entry.presetId, level: Math.max(entry.level, typeof Leveling !== 'undefined' ? Leveling.averageLevel() : 1), x: spot.x, y: spot.y, name: id.name, gender: id.gender, class: id.class, race: id.race, portrait: id.portrait, state: 'waiting' };
    return current;
  }

  function getCurrent() { return current && current.state === 'waiting' ? current : null; }
  function at(x, y) { const c = getCurrent(); return c && c.x === x && c.y === y ? c : null; }

  // O personagem pronto para entrar: o preset, no nível do recruta.
  function makeCharacter(rec) {
    const raw = CharacterPresets.get(rec.presetId);
    raw.progress.level = rec.level;                      // o nível de chegada vai no progresso (os aumentos de atributo e traços vêm do nível, como se tivesse subido)
    raw.progress.xp = typeof Leveling !== 'undefined' ? Leveling.xpToReach(rec.level) : 0;
    raw.progress.hp = null; raw.progress.fp = null;
    return raw;
  }

  // Primeira vaga vazia da equipe (ou -1 se está cheia).
  function freeSlot() { return PartyState.getMembers().findIndex(m => !m); }

  // O recruta entra. Com vaga: opts.leaveIndex é ignorado. Equipe cheia: precisa de opts.leaveIndex (quem sai). Devolve { ok, slot, left, passed, lost } ou { ok: false, reason }.
  function join(opts) {
    const rec = getCurrent();
    if (!rec) return { ok: false, reason: 'no_recruit' };
    if (PartyState.isBattle && PartyState.isBattle()) return { ok: false, reason: 'battle' };
    let slot = freeSlot();
    let left = null, passed = 0, lost = 0;
    if (slot < 0) {
      const li = opts && Number.isInteger(opts.leaveIndex) ? opts.leaveIndex : -1;
      if (!PartyState.getMember(li)) return { ok: false, reason: 'choose_leaver' };
      const d = PartyDeath.dismiss(li);
      if (!d.ok) return { ok: false, reason: d.reason };
      slot = li; left = d.name; passed = d.passed; lost = d.lost;
    }
    const res = PartyState.replaceMember(slot, makeCharacter(rec));
    if (!res.ok) return { ok: false, reason: 'invalid', errors: res.errors };
    rec.state = 'joined';
    resolved.add(rec.key);
    resetWait();
    PartyState.touch();
    return { ok: true, slot, left, passed, lost, name: rec.name };
  }
  // "Siga seu caminho": o recruta vai embora para sempre.
  function decline() {
    const rec = getCurrent();
    if (!rec) return false;
    rec.state = 'gone';
    resolved.add(rec.key);
    resetWait();
    return true;
  }

  // A equipe chegou à casa (x, y): se o recruta está ali, a cena começa. Fora de batalha e sem outra cena aberta.
  function busy() {
    return (typeof Turns !== 'undefined' && Turns.isActive && Turns.isActive()) || (PartyState.isBattle && PartyState.isBattle())
      || (typeof DeathScene !== 'undefined' && DeathScene.isPlaying()) || (typeof RestScene !== 'undefined' && RestScene.isPlaying && RestScene.isPlaying());
  }
  function onEnter(x, y) {
    const rec = at(x, y);
    if (!rec || busy() || typeof RecruitScene === 'undefined') return false;
    return RecruitScene.show(rec);
  }
  // Clique no recruta: perto (na casa ao lado ou nela), a conversa começa; longe, um aviso.
  function talk() {
    const rec = getCurrent();
    if (!rec || busy() || typeof RecruitScene === 'undefined') return false;
    const dist = Math.abs(player.x - rec.x) + Math.abs(player.y - rec.y);
    if (dist > 1) { if (typeof showToast === 'function') showToast(I18n.t('recruit.far', { name: rec.name }), 'info'); return false; }
    return RecruitScene.show(rec);
  }

  return { onEnter, talk, WAIT_MIN, WAIT_MAX, getWait: () => ({ emptyMaps, waitMaps }), ROSTER, MIN_MAP, FAR_FRACTION, reset, exportState, importState, candidateFor, pickSpot, setupForMap, getCurrent, at, makeCharacter, freeSlot, join, decline, entryOf };
})();
