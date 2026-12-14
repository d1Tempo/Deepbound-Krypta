/**
 * js/dungeon/traps.js
 * Armadilhas da masmorra. Três tipos:
 *   dart        dardos envenenados saem da parede e ferem um personagem (que pode ser envenenado);
 *   guillotine  uma lâmina de pêndulo cai do teto e fere a FRENTE da equipe (posições 0 e 1);
 *   alarm       um gongo ressoa (só som, sem efeito de tela): os inimigos do mapa acordam e vêm atrás da equipe (chegam pelo próprio deslocamento, sem espera extra).
 * Onde ficam (Traps.plan, no fim do gerador): numa casa de corredor reto, a 2 ou 3 casas da boca que dá numa sala, longe de portas,
 * inimigos, itens, partida, saída e chegada. Só em salas com pelo menos 2 corredores saindo, e nunca em todos: o AVISO é uma runa vermelha
 * de perigo (textura 'danger') na parede da sala, ao lado da boca do corredor armado; o grupo não sabe qual dos corredores é.
 * Só o ladino descobre a armadilha (Skills: procurar e desarmar). Quem pisa numa armadilha armada a dispara; depois ela fica INERTE
 * (disparada ou desarmada), visível como uma placa apagada no chão. Armadilhas nunca matam: a Vida não cai abaixo de 1.
 * A matemática (porcentagens, testes) fica oculta do jogador. Todo texto vem de I18n.
 * Depende de config.js (constantes, DIRECTIONS, trapPlan), e, em jogo, de PartyState, Poison, Pursuit, Enemies, Sfx e I18n (todos opcionais nos testes).
 */
const Traps = (function () {
  const TYPES = ['dart', 'guillotine', 'alarm'];
  const MIN_FROM_FIXED = 4;          // distância mínima da partida, da saída, da chegada e da porta de entrada
  const DEPTHS = [2, 3];             // a armadilha fica na 2ª ou 3ª casa do corredor (a 1ª é a boca)
  const DART_DAMAGE = 0.12;          // fração da Vida máxima
  const BLADE_DAMAGE = 0.34;
  const ALARM_REACH = 24;            // só acorda quem está a até tantas casas (em linha reta de grade)
  const FX_MS = 1500;

  let traps = [];
  let fxTimer = null;

  function toast(msg, kind) { if (typeof showToast === 'function') showToast(msg, kind || 'info'); }
  function nameOf(m) { return m.character.identity.name; }
  function firstName(m) { return nameOf(m).split(' ')[0]; }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Planejamento (roda no gerador)
  // opts: { grid, rooms, mapIndex, taken: Set("x,y"), enemyCells: Set("x,y"), rng }
  function count(mapIndex) { return mapIndex <= 1 ? 1 : Math.min(4, mapIndex); }

  function plan(opts) {
    const { grid, rooms, mapIndex } = opts;
    const rng = opts.rng || Rng.random;
    const taken = opts.taken || new Set();
    const enemyCells = opts.enemyCells || new Set();
    const n = grid.length;
    const out = [];
    const inGrid = (x, y) => y >= 0 && y < n && x >= 0 && x < n;
    const tile = (x, y) => (inGrid(x, y) ? grid[y][x] : TILE_WALL);
    const roomAt = (x, y) => rooms.findIndex(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
    const isDoorTile = v => v === TILE_DOOR || v === TILE_ENTRANCE_DOOR || v === TILE_SPECIAL_DOOR;
    const fixed = [START_POS, GOAL_POS, ARRIVAL_POS, ENTRANCE_DOOR_POS].filter(Boolean);
    const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

    // Corredor reto em (x, y) seguindo dir: casa livre fora de sala, só duas saídas (atrás e à frente), sem porta encostada.
    const straight = (x, y, dir) => {
      if (tile(x, y) !== TILE_FREE || roomAt(x, y) >= 0) return false;
      const d = DIRECTIONS[dir];
      if (tile(x - d.dx, y - d.dy) === TILE_WALL || tile(x + d.dx, y + d.dy) === TILE_WALL) return false;
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        if (dx === d.dx && dy === d.dy) continue;
        if (dx === -d.dx && dy === -d.dy) continue;
        if (tile(x + dx, y + dy) !== TILE_WALL) return false;      // lateral aberta: bifurcação, porta ou sala
      }
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (isDoorTile(tile(x + dx, y + dy))) return false;
      return true;
    };

    // Bocas de corredor de cada sala: casa fora da sala (corredor ou porta) encostada numa casa livre da sala.
    const mouthsOf = rooms.map(() => []);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = tile(x, y);
      if ((v !== TILE_FREE && !isDoorTile(v)) || roomAt(x, y) >= 0) continue;
      for (let dir = 0; dir < 4; dir++) {
        const d = DIRECTIONS[dir];
        const rx = x - d.dx, ry = y - d.dy;                 // a casa da sala, "atrás" da boca olhando para fora (dir = rumo para fora)
        const ri = roomAt(rx, ry);
        if (ri >= 0 && tile(rx, ry) === TILE_FREE) { mouthsOf[ri].push({ x, y, dir, door: isDoorTile(v) }); break; }
      }
    }

    const want = count(mapIndex);
    const order = shuffle(rooms.map((r, i) => i));
    const usedRunes = new Set();
    for (const ri of order) {
      if (out.length >= want) break;
      const mouths = mouthsOf[ri];
      if (mouths.length < 2) continue;                       // com um só corredor, a runa não distinguiria nada
      let armedHere = 0;
      for (const m of shuffle(mouths.slice())) {
        if (out.length >= want || armedHere >= Math.min(1, mouths.length - 1)) break;
        if (m.door) continue;
        const d = DIRECTIONS[m.dir];
        // o corredor a partir da boca: 4 casas retas
        const cells = [0, 1, 2, 3].map(i => ({ x: m.x + d.dx * i, y: m.y + d.dy * i }));
        if (!cells.every(c => straight(c.x, c.y, m.dir))) continue;
        const depth = DEPTHS[Math.floor(rng() * DEPTHS.length)];
        const spot = cells[depth - 1];
        const key = `${spot.x},${spot.y}`;
        if (taken.has(key) || enemyCells.has(key) || out.some(t => t.x === spot.x && t.y === spot.y)) continue;
        if (fixed.some(f => Math.abs(f.x - spot.x) + Math.abs(f.y - spot.y) < MIN_FROM_FIXED)) continue;
        if (cells.some(c => enemyCells.has(`${c.x},${c.y}`))) continue;
        // a parede da sala, ao lado da boca, que vai levar a runa (a face que olha para dentro da sala)
        const towardRoom = (m.dir + 2) % 4;
        const sides = shuffle([(m.dir + 1) % 4, (m.dir + 3) % 4]);
        let rune = null;
        for (const s of sides) {
          const sd = DIRECTIONS[s];
          const wx = m.x + sd.dx, wy = m.y + sd.dy;
          if (tile(wx, wy) !== TILE_WALL) continue;
          const inside = DIRECTIONS[towardRoom];
          const fx = wx + inside.dx, fy = wy + inside.dy;     // a casa da sala diante dessa parede
          if (tile(fx, fy) !== TILE_FREE || roomAt(fx, fy) !== ri) continue;
          if (usedRunes.has(`${wx},${wy},${towardRoom}`)) continue;
          rune = { x: wx, y: wy, face: towardRoom };
          break;
        }
        if (!rune) continue;
        usedRunes.add(`${rune.x},${rune.y},${rune.face}`);
        const types = mapIndex <= 1 ? ['dart', 'alarm'] : TYPES;
        out.push({ id: out.length + 1, type: types[Math.floor(rng() * types.length)], x: spot.x, y: spot.y, dir: m.dir, room: ri, rune,
                   state: 'armed', found: false });
        armedHere++;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Estado do mapa atual
  function load(list) { traps = (list || []).map(t => Object.assign({}, t, { state: t.state || 'armed', found: !!t.found })); }
  function clear() { traps = []; }
  function all() { return traps; }
  function at(x, y) { return traps.find(t => t.x === x && t.y === y) || null; }
  function armedAt(x, y) { const t = at(x, y); return t && t.state === 'armed' ? t : null; }
  // A runa de perigo: a parede (wx, wy) tem, nesta face, o aviso de uma armadilha deste mapa?
  function warningAt(wx, wy, face) { return traps.some(t => t.rune && t.rune.x === wx && t.rune.y === wy && t.rune.face === face); }
  // A parede do aviso: runa vermelha de perigo ('danger') enquanto a armadilha está armada ou disparada; depois de desarmada pelo
  // ladino, a mesma runa passa a ser a azul comum ('rune'), sem perigo. Devolve null se a parede não é de aviso.
  function warningVariant(wx, wy, face) {
    const t = traps.find(t => t.rune && t.rune.x === wx && t.rune.y === wy && t.rune.face === face);
    return t ? (t.state === 'disarmed' ? 'rune' : 'danger') : null;
  }

  // Armadilhas armadas e ainda não achadas, à vista e a até range casas (para o ladino procurar).
  function hiddenNear(range) {
    return traps.filter(t => t.state === 'armed' && !t.found
      && Math.abs(t.x - player.x) + Math.abs(t.y - player.y) <= range
      && !(typeof currentVisibleSet !== 'undefined' && !currentVisibleSet.has(`${t.x},${t.y}`)));
  }
  // A armadilha na casa logo à frente da equipe (qualquer estado), ou null.
  function ahead() { const d = DIRECTIONS[player.dir]; return at(player.x + d.dx, player.y + d.dy); }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Efeitos
  function present() { const out = []; PartyState.getMembers().forEach((m, i) => { if (m && m.character.progress.hp > 0) out.push({ m, i }); }); return out; }
  // Fere sem matar: a Vida nunca cai abaixo de 1. Devolve true se o personagem foi ferido.
  function wound(member, fraction) {
    const prog = member.character.progress;
    const amount = Math.max(1, Math.round(member.derived.maxHp * fraction));
    if (prog.hp <= 1) return false;
    prog.hp = Math.max(1, prog.hp - amount);
    if (typeof PartyState.touch === 'function') PartyState.touch();
    return true;
  }

  function fireDart(rng) {
    const list = present();
    if (!list.length) return { hurt: [] };
    const v = list[Math.floor(rng() * list.length)];
    const hurt = wound(v.m, DART_DAMAGE);
    toast(I18n.t('trap.dart.hit', { name: firstName(v.m) }), 'danger');
    let poisoned = false;
    if (typeof Poison !== 'undefined') {
      const dc = 12 + (typeof currentMapIndex !== 'undefined' ? currentMapIndex : 1);
      if (Poison.resists(v.m, dc, rng)) toast(I18n.t('poison.resisted', { name: nameOf(v.m) }), 'info');
      else poisoned = Poison.apply(v.i);
    }
    return { hurt: hurt ? [v.i] : [], poisoned, victim: v.i };
  }
  function fireBlade(rng) {
    const front = present().filter(p => p.i < 2);
    const list = front.length ? front : present();
    const hurt = [];
    for (const p of list) if (wound(p.m, BLADE_DAMAGE)) hurt.push(p.i);
    toast(I18n.t('trap.guillotine.hit'), 'danger');
    return { hurt };
  }
  // O alarme é só sonoro (sem efeito de tela). Todos os inimigos vivos acordam; os que estão a até ALARM_REACH casas saem atrás da equipe
  // na hora: a demora para chegar é o próprio deslocamento (Pursuit anda uma casa por vez), então não há espera extra.
  function fireAlarm() {
    const chasers = [];
    if (typeof Enemies !== 'undefined') {
      for (const e of Enemies.all()) {
        if (!(e.hp > 0)) continue;
        e.awake = true;
        if (Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= ALARM_REACH) { e.chasing = true; chasers.push(e); }
      }
    }
    if (chasers.length && typeof Pursuit !== 'undefined') Pursuit.add(chasers);
    toast(I18n.t(chasers.length ? 'trap.alarm.woke' : 'trap.alarm.quiet'), chasers.length ? 'danger' : 'warn');
    return { woke: chasers.length };
  }

  // Dispara a armadilha t (a equipe pisou nela). opts.rng para os testes. Devolve o resultado do efeito.
  function trigger(t, opts) {
    if (!t || t.state !== 'armed') return null;
    const rng = (opts && opts.rng) || Rng.random;
    t.state = 'triggered';
    t.found = true;
    if (typeof Sfx !== 'undefined') Sfx.play('trap_' + t.type);
    if (t.type !== 'alarm') playFx(t.type);        // o alarme é só sonoro
    let res;
    if (t.type === 'dart') res = fireDart(rng);
    else if (t.type === 'guillotine') res = fireBlade(rng);
    else res = fireAlarm();
    res.type = t.type;
    return res;
  }

  // Chamado depois de cada passo da equipe.
  function onEnter(x, y, opts) {
    if (typeof Turns !== 'undefined' && Turns.isActive()) return null;
    const t = armedAt(x, y);
    return t ? trigger(t, opts) : null;
  }

  function disarm(t) {
    if (!t || t.state !== 'armed') return false;
    t.state = 'disarmed';
    t.found = true;
    if (typeof Sfx !== 'undefined') Sfx.play('trap_disarm');
    return true;
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Efeito na tela (só no navegador): um quadro por cima da visão em primeira pessoa, com SVG e animação de CSS.
  function svg(inner, cls) {
    return `<svg class="${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${inner}</svg>`;
  }
  const FX_HTML = {
    guillotine: '<div class="trap-blade-arm">' + svg(
      '<rect x="48" y="0" width="4" height="62" fill="#4b4f57"/><path d="M14 62 L86 62 L78 96 Q50 108 22 96 Z" fill="#aeb6c2" stroke="#e9eef5" stroke-width="2"/>' +
      '<path d="M22 96 Q50 108 78 96" fill="none" stroke="#fff" stroke-width="2.5"/>', 'trap-blade-svg') + '</div>',
    dart: [0, 1, 2, 3, 4].map(i => '<div class="trap-dart trap-dart-' + (i % 2 ? 'r' : 'l') + '" style="top:' + (24 + i * 12) + '%;animation-delay:' + (i * 0.07) + 's">' +
      svg('<path d="M2 50 L78 50" stroke="#7a5a3a" stroke-width="6"/><path d="M78 36 L100 50 L78 64 Z" fill="#c9d0da"/><path d="M2 50 L16 30 M2 50 L16 70" stroke="#b33" stroke-width="5"/>', 'trap-dart-svg') + '</div>').join('')
  };
  function playFx(type) {
    if (typeof document === 'undefined' || !document.querySelector) return;
    const wrap = document.querySelector('.canvas-wrapper');
    if (!wrap || !FX_HTML[type]) return;
    let box = wrap.querySelector('.trap-fx');
    if (!box) { box = document.createElement('div'); box.className = 'trap-fx'; box.setAttribute('aria-hidden', 'true'); wrap.appendChild(box); }
    const art = (type === 'guillotine' || type === 'dart') && typeof CombatFx !== 'undefined' && CombatFx.sheetReady && CombatFx.sheetReady(type);
    box.className = 'trap-fx on ' + type + (art ? ' sheet' : '');
    if (art) { box.innerHTML = ''; CombatFx.play(type, { from: 'enemy' }); }   // a lâmina e os dardos em pixel art são tocados pelo CombatFx; aqui só fica o clarão vermelho
    else box.innerHTML = FX_HTML[type];         // HTML fixo, escrito aqui (nenhum texto vindo de fora)
    if (fxTimer !== null) clearTimeout(fxTimer);
    fxTimer = setTimeout(() => { box.className = 'trap-fx'; box.innerHTML = ''; fxTimer = null; }, FX_MS);
  }

  return { TYPES, MIN_FROM_FIXED, DEPTHS, ALARM_REACH, count, plan, load, clear, all, at, armedAt, warningAt, warningVariant, hiddenNear, ahead, trigger, onEnter, disarm };
})();
