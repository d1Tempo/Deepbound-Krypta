/**
 * js/party/party-fatigue.js
 * Fadiga, esgotamento, descanso e vigília (diretriz 14 do README). Valores em proposta, a calibrar (veja FATIGUE e REST).
 *  - Andando: cada personagem gasta 1 de Fadiga a cada (40 + 5 × mod. de CON) passos, e a carga acelera o gasto.
 *  - Fadiga zero: perde 1 de Vida a cada 8 passos ou ação de combate. O esgotamento NUNCA mata: a Vida para em 1.
 *  - Descanso (botão ou tecla R): grátis, mas arriscado (12% de ataque por vigília): uma vigília por personagem presente (4 com a
 *    equipe completa), na ordem da formação. NÃO consome ração: comer é outro jeito de recuperar Fadiga (a ração é segura, mas limitada).
 *  - Tela do descanso: RestScene (rest-scene.js) conta a vigília por frases sobre uma imagem fixa, por cerca de 12 segundos.
 *  - Teste de vigília: d20 + mod. INT + mod. SAB + proficiência em Percepção, contra 12 + 1 por mapa.
 * Todos os textos vêm de I18n (js/i18n). Nenhum número de rolagem de dados é mostrado ao jogador: só o resultado prático.
 * Os passos são lidos de player.steps (sem editar o código de movimento). Depende de PartyState, PartyInventory, ItemCatalog e I18n.
 */
const PartyFatigue = (function () {
  const FATIGUE = {
    stepBase: 40,            // passos por ponto de Fadiga, antes do bônus de CON
    conStepBonus: 5,         // passos a mais por ponto de modificador de CON
    minStepBase: 20,
    loadFactor: { light: 1, encumbered: 1.5, heavy: 2.5 },
    exhaustionStepsPerHp: 8, // sem Fadiga: 1 de Vida a cada 8 passos
    lowFraction: 0.25        // aviso de cansaço
  };
  // Chance de a vigília ser interrompida por inimigos, por lugar: no salão (aberto) é mais comum; no corredor, bem mais raro;
  // no fim de um beco sem saída, raríssimo (só há uma entrada e a equipe está escondida). Com 4 vigílias: ~28%, ~13% e ~5% por descanso.
  const AMBUSH_CHANCE = { room: 0.08, corridor: 0.035, dead_end: 0.0125 };
  const DC_BY_PLACE = { room: 0, corridor: -1, dead_end: -3 };
  // Dormir SOZINHO (equipe de 1): a vigília é uma só e é de quem dorme, então a emboscada é mais provável, ele é sempre pego de surpresa,
  // mas, se a noite passar em paz, recupera muito mais (Fadiga toda e uma fatia maior da Vida). Valores em proposta.
  const SOLO = { ambushChance: { room: 0.40, corridor: 0.18, dead_end: 0.07 }, fpFraction: 1, hpFraction: 0.30 };
  const REST = { slots: 4, ambushChance: 0.08, watcherFactor: 0.5, hpFraction: 0.10, baseDc: 12, alertMargin: 5 };

  const counters = new WeakMap();   // por personagem: restos fracionários de passos (sobrevivem à troca de lugar)
  function counterOf(character) {
    if (!counters.has(character)) counters.set(character, { fp: 0, hp: 0, tired: false });
    return counters.get(character);
  }
  function toast(message, kind) {
    if (typeof showToast === 'function') showToast(message, kind);
  }
  function nameOf(member) {
    return member.character.identity.name;
  }

  // Passos por ponto de Fadiga de um personagem (depende da Constituição e da carga).
  function stepsPerFp(derived) {
    const base = Math.max(FATIGUE.minStepBase, FATIGUE.stepBase + FATIGUE.conStepBonus * derived.abilities.con.mod);
    return base / FATIGUE.loadFactor[derived.load.level];
  }

  // Cobra a Fadiga (e, sem Fadiga, a Vida) de n passos novos de toda a equipe.
  function onSteps(n) {
    if (PartyState.getStatus() !== 'ready' || !(n > 0)) return;
    if (typeof Poison !== 'undefined') Poison.onSteps(n);
    let changed = false;
    PartyState.getMembers().forEach(m => {
      if (!m) return;
      const c = counterOf(m.character);
      const prog = m.character.progress;
      const per = stepsPerFp(m.derived);
      let becameExhausted = false, lostHp = false;
      for (let i = 0; i < n; i++) {
        if (prog.fp > 0) {
          c.fp += 1 / per;
          if (c.fp >= 1 - 1e-9) {
            c.fp -= 1;
            prog.fp -= 1;
            changed = true;
            if (prog.fp === 0) becameExhausted = true;
          }
        } else {
          c.hp += 1 / FATIGUE.exhaustionStepsPerHp;
          if (c.hp >= 1 - 1e-9) {
            c.hp -= 1;
            if (prog.hp > 1) { prog.hp -= 1; lostHp = true; changed = true; }
          }
        }
      }
      if (becameExhausted) toast(I18n.tg('fatigue.exhausted', m.character.identity.gender, { name: nameOf(m) }), 'warn');
      else if (lostHp) toast(I18n.t('fatigue.hpLoss', { name: nameOf(m) }), 'danger');
      else if (!c.tired && prog.fp > 0 && prog.fp <= m.derived.maxFp * FATIGUE.lowFraction) { c.tired = true; toast(I18n.tg('fatigue.tired', m.character.identity.gender, { name: nameOf(m) }), 'info'); }
      if (prog.fp > m.derived.maxFp * FATIGUE.lowFraction) c.tired = false;
    });
    if (changed) PartyState.touch();
  }

  // Golpes com arma gastam pouca Fadiga: 1 ponto a cada 5 golpes (arma leve, de uma mão, e golpe sem arma) ou a cada 4 (arma pesada ou de duas mãos,
  // como o montante e os arcos). Cada personagem tem a sua contagem (zera ao gastar). Magias e poderes continuam gastando pela tabela própria.
  const STRIKES_PER_FP = { normal: 5, heavy: 4 };
  const strikeCounts = new WeakMap();
  function strikesPerFp(item) {
    return item && item.type === 'weapon' && ((item.properties || []).includes('heavy') || item.twoHanded) ? STRIKES_PER_FP.heavy : STRIKES_PER_FP.normal;
  }
  // Custo médio por golpe (para a dica de batalha): 1 ponto a cada N golpes.
  function strikeCost(item) { return 1 / strikesPerFp(item); }
  // Registra um golpe do personagem; no N-ésimo gasta 1 de Fadiga (sem Fadiga, 1 de Vida, como as demais ações). Devolve { ok, charged, fpSpent, hpLost }.
  function weaponStrike(memberIndex, item) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    const n = (strikeCounts.get(m.character) || 0) + 1;
    if (n < strikesPerFp(item)) { strikeCounts.set(m.character, n); return { ok: true, charged: false, fpSpent: 0, hpLost: 0 }; }
    strikeCounts.set(m.character, 0);
    return Object.assign({ charged: true }, spendForAction(memberIndex, 1));
  }
  // Dreno (toque da sombra): tira até n pontos de Fadiga do personagem (nunca abaixo de 0). Devolve quantos tirou.
  function drain(memberIndex, n) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return 0;
    const prog = m.character.progress, lost = Math.min(n, prog.fp);
    prog.fp -= lost;
    PartyState.touch();
    return lost;
  }
  // Gasta Fadiga numa ação de combate. Sem Fadiga, a ação custa 1 de Vida (que para em 1).
  function spendForAction(memberIndex, cost) {
    const m = PartyState.getMember(memberIndex);
    if (!m) return { ok: false, reason: 'no_member' };
    const prog = m.character.progress;
    let fpSpent = 0, hpLost = 0;
    if (prog.fp > 0) { fpSpent = Math.min(cost, prog.fp); prog.fp -= fpSpent; }
    else if (prog.hp > 1) { prog.hp -= 1; hpLost = 1; }
    PartyState.touch();
    return { ok: true, fpSpent, hpLost };
  }

  let restPlaying = false;   // a tela de descanso está aberta

  function canRest() {
    if (restPlaying) return { ok: false, reason: 'resting' };
    if (PartyState.getStatus() !== 'ready') return { ok: false, reason: 'no_party' };
    if (PartyState.isBattle()) return { ok: false, reason: 'battle' };
    return { ok: true };
  }

  // Onde a equipe está: 'room' (dentro de um salão), 'dead_end' (casa de corredor com uma única saída) ou 'corridor'.
  function locationKind(x, y) {
    if (typeof dungeonMap === 'undefined' || typeof currentRooms === 'undefined') return 'room';
    if (currentRooms.some(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)) return 'room';
    let open = 0;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const row = dungeonMap[y + dy];
      if (row && row[x + dx] !== undefined && row[x + dx] !== TILE_WALL) open++;
    }
    return open <= 1 ? 'dead_end' : 'corridor';
  }

  // Descanso em 4 vigílias (uma por personagem, na ordem da formação). rng e mapIndex podem ser informados (testes).
  function rest(opts) {
    const o = opts || {};
    const rng = o.rng || Rng.random;
    const mapIndex = o.mapIndex !== undefined ? o.mapIndex : (typeof currentMapIndex !== 'undefined' ? currentMapIndex : 1);
    const check = canRest();
    if (!check.ok) return check;

    const members = PartyState.getMembers();
    // Quem está na equipe agora, na ordem da formação: a equipe pode ter vagas, gente que saiu e gente que entrou.
    const present = [];
    members.forEach((m, i) => { if (m) present.push({ m, i }); });
    const n = present.length;
    if (n === 0) return { ok: false, reason: 'no_party' };
    const recovered = members.map(() => ({ fp: 0, hp: 0 }));
    let watchesDone = 0;
    let ambush = null;
    const place = o.location || (typeof player !== 'undefined' && player ? locationKind(player.x, player.y) : 'room');
    const solo = n === 1;
    const chance = o.ambushChance !== undefined ? o.ambushChance : (solo ? SOLO.ambushChance[place] : AMBUSH_CHANCE[place]);

    // Uma vigília por personagem presente, na ordem da formação. Cada vigília recupera sempre 1/4 da Fadiga máxima de cada um (REST.slots):
    // com menos gente há menos vigílias, e portanto menos descanso para todos (3 vivos = 75%, 2 = 50%, 1 = 25% do que 4 recuperam).
    for (let w = 0; w < n; w++) {
      const watcher = present[w];
      if (rng() < chance) {
        const d = watcher.m.derived;
        const proficiency = d.skills.perception.bonus - d.abilities.wis.mod;   // só a parte de proficiência (ou especialização)
        const roll = 1 + Math.floor(rng() * 20);
        const total = roll + d.abilities.int.mod + d.abilities.wis.mod + proficiency;
        const dc = REST.baseDc + (mapIndex - 1) + (DC_BY_PLACE[place] || 0);     // num beco ou corredor é mais fácil perceber quem se aproxima
        const outcome = solo ? 'surprised' : (total >= dc + REST.alertMargin ? 'alert' : (total >= dc ? 'normal' : 'surprised'));   // sozinho, não há quem acorde a tempo
        // roll, total e dc ficam nos dados (para testes e para o futuro combate), mas NUNCA são mostrados ao jogador
        ambush = { place, watchIndex: w, watcherIndex: watcher.i, watcherName: nameOf(watcher.m), gender: watcher.m.character.identity.gender, roll, total, dc, outcome };
        break;
      }
      present.forEach(({ m, i }) => {
        const prog = m.character.progress;
        if (solo) return;     // sozinho: a noite inteira é uma vigília só; o que se recupera é dado no fim, se ninguém atacar
        const share = (1 / REST.slots) * (i === watcher.i ? REST.watcherFactor : 1);
        const gain = Math.min(m.derived.maxFp - prog.fp, Math.round(m.derived.maxFp * share));
        prog.fp += gain;
        recovered[i].fp += gain;
      });
      watchesDone++;
    }
    if (!ambush) {
      present.forEach(({ m }) => { m.character.progress.maxHpLoss = 0; });     // o descanso devolve a Vida máxima drenada (antes de recuperar a Vida)
      PartyState.touch();
      present.forEach(({ m, i }) => {
        const prog = m.character.progress;
        if (solo) {
          const fpGain = Math.min(m.derived.maxFp - prog.fp, Math.round(m.derived.maxFp * SOLO.fpFraction));
          prog.fp += fpGain; recovered[i].fp += fpGain;
        }
        const hpShare = solo ? SOLO.hpFraction : REST.hpFraction * (n / REST.slots);
        const gain = prog.poison ? 0 : Math.min(m.derived.maxHp - prog.hp, Math.max(1, Math.round(m.derived.maxHp * hpShare)));   // envenenado não recupera Vida
        prog.hp += gain;
        recovered[i].hp += gain;
      });
    }
    if (typeof ClassFeatures !== 'undefined') ClassFeatures.onRest({ completed: !ambush, recovered });    // descansou: usos renovados; a Recuperação Arcana do mago
    PartyState.touch();
    return { ok: true, completed: !ambush, solo, watchesDone, watchCount: n, ambush, recovered, watcherNames: present.map(p => nameOf(p.m)), poisoned: present.filter(p => p.m.character.progress.poison).map(p => nameOf(p.m)) };
  }

  let lastAmbush = null;   // o futuro combate lê aqui quem começa atacando
  let keyBound = false;    // travas: iniciar mais de uma vez não duplica a tecla nem a leitura dos passos
  let stepsBound = false;
  function describeRest(result) {
    if (!result.ok) return { msg: I18n.t(result.reason === 'battle' ? 'rest.cannot.battle' : 'rest.cannot.loading'), kind: 'warn' };
    if (result.ambush) {
      const a = result.ambush;
      const kinds = { alert: 'portal', normal: 'warn', surprised: 'danger' };
      return { msg: I18n.tg('rest.toast.' + a.outcome, a.gender, { name: a.watcherName }), kind: kinds[a.outcome] };
    }
    if (result.poisoned && result.poisoned.length) return { msg: I18n.t('rest.done') + ' ' + I18n.t('rest.poisoned', { names: result.poisoned.join(', ') }), kind: 'warn' };
    if (result.solo) return { msg: I18n.t('rest.done.solo', { name: result.watcherNames[0] }), kind: 'success' };
    return { msg: I18n.t('rest.done'), kind: 'success' };
  }

  // Emboscada: acabado o aviso, os inimigos aparecem e a batalha começa (módulo Ambush, se carregado).
  function startAmbush(result, o) {
    if (result.ok && result.ambush && !o.noCombat && typeof Ambush !== 'undefined') Ambush.trigger(result.ambush, { mapIndex: o.mapIndex, rng: o.rng });
  }

  // Descansa e conta a história na tela de descanso (RestScene). O efeito vale na hora; o aviso final aparece quando a tela fecha.
  // opts: rng, mapIndex, noScene (sem tela) e sceneSchedule (para os testes).
  function startRest(opts) {
    const o = opts || {};
    if (restPlaying) return { ok: false, reason: 'resting' };
    const result = rest(o);
    lastAmbush = result.ambush || null;
    const d = describeRest(result);
    if (result.ok && !o.noScene && typeof RestScene !== 'undefined') {
      restPlaying = true;
      RestScene.play(result, { schedule: o.sceneSchedule, onDone: () => { restPlaying = false; toast(d.msg, d.kind); startAmbush(result, o); } });
    } else {
      toast(d.msg, d.kind);
      startAmbush(result, o);
    }
    return result;
  }

  // Lê player.steps e cobra os passos novos. schedule(tick) agenda a leitura (padrão: a cada 100 ms).
  function watchSteps(getSteps, schedule) {
    let last = getSteps();
    const tick = () => {
      const cur = getSteps();
      if (cur > last) onSteps(cur - last);
      last = cur;
    };
    (schedule || (fn => setInterval(fn, 100)))(tick);
    return tick;
  }

  // Botão "Descansar (R)" no painel da equipe e a tecla R.
  function init(opts) {
    const o = opts || {};
    const panel = o.panel || document.getElementById('partyPanel');
    if (panel && !panel._restButton) {
      const btn = document.createElement('button');
      btn.className = 'party-rest-btn';
      btn.setAttribute('type', 'button');
      btn.setAttribute('title', I18n.t('rest.buttonTitle'));
      btn.textContent = I18n.t('rest.button');
      btn.addEventListener('click', () => startRest());
      panel.appendChild(btn);
      panel._restButton = btn;
    }
    if (!keyBound) document.addEventListener('keydown', ev => {
      if (!ev || (ev.key !== 'r' && ev.key !== 'R') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const tag = ev.target && ev.target.tagName ? String(ev.target.tagName).toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      startRest();
    });
    keyBound = true;
    if (!stepsBound && (o.getSteps || (typeof player !== 'undefined' && player))) {
      stepsBound = true;
      watchSteps(o.getSteps || (() => player.steps), o.schedule);
    }
  }

  return { AMBUSH_CHANCE, SOLO, DC_BY_PLACE, locationKind, FATIGUE, REST, stepsPerFp, onSteps, STRIKES_PER_FP, strikesPerFp, strikeCost, weaponStrike, spendForAction, drain, canRest, rest, startRest, describeRest, watchSteps, init, getLastAmbush: () => lastAmbush };
})();

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('partyPanel')) {
  PartyFatigue.init();
}
