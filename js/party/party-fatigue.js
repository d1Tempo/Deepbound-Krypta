/**
 * js/party/party-fatigue.js
 * Fadiga, esgotamento, descanso e vigília (diretriz 14 do README). Valores em proposta, a calibrar (veja FATIGUE e REST).
 *  - Andando: cada personagem gasta 1 de Fadiga a cada (40 + 5 × mod. de CON) passos, e a carga acelera o gasto.
 *  - Fadiga zero: perde 1 de Vida a cada 8 passos ou ação de combate. O esgotamento NUNCA mata: a Vida para em 1.
 *  - Descanso (botão ou tecla R): 4 vigílias, uma por personagem, na ordem da formação; pode haver um ataque.
 *  - Teste de vigília: d20 + mod. INT + mod. SAB + proficiência em Percepção, contra 12 + 1 por mapa.
 * Os passos são lidos de player.steps (sem editar o código de movimento). Depende de PartyState, PartyInventory e ItemCatalog.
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
  const REST = { watches: 4, ambushChance: 0.12, fpPerWatch: 0.25, watcherFactor: 0.5, unfedFactor: 0.5, hpFraction: 0.10, baseDc: 12, alertMargin: 5 };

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
      if (becameExhausted) toast(nameOf(m) + ' está exausto! Sem Fadiga, perde Vida a cada esforço.', 'warn');
      else if (lostHp) toast(nameOf(m) + ' perde Vida por esgotamento.', 'danger');
      else if (!c.tired && prog.fp > 0 && prog.fp <= m.derived.maxFp * FATIGUE.lowFraction) { c.tired = true; toast(nameOf(m) + ' está cansado: a Fadiga está baixa.', 'info'); }
      if (prog.fp > m.derived.maxFp * FATIGUE.lowFraction) c.tired = false;
    });
    if (changed) PartyState.touch();
  }

  // Custo de Fadiga de um ataque: 2 com arma pesada ou de duas mãos; senão 1.
  function attackCost(item) {
    return item && item.type === 'weapon' && (item.properties.includes('heavy') || item.twoHanded) ? 2 : 1;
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

  function canRest() {
    if (PartyState.getStatus() !== 'ready') return { ok: false, reason: 'no_party' };
    if (PartyState.isBattle()) return { ok: false, reason: 'battle' };
    return { ok: true };
  }

  // Descanso em 4 vigílias (uma por personagem, na ordem da formação). rng e mapIndex podem ser informados (testes).
  function rest(opts) {
    const o = opts || {};
    const rng = o.rng || Math.random;
    const mapIndex = o.mapIndex !== undefined ? o.mapIndex : (typeof currentMapIndex !== 'undefined' ? currentMapIndex : 1);
    const check = canRest();
    if (!check.ok) return check;

    const members = PartyState.getMembers();
    const fed = members.map(m => Boolean(m) && PartyInventory.consume('ration'));
    const recovered = members.map(() => ({ fp: 0, hp: 0 }));
    let watchesDone = 0;
    let ambush = null;

    for (let w = 0; w < REST.watches; w++) {
      const watcher = members[w];
      if (rng() < REST.ambushChance) {
        const d = watcher.derived;
        const proficiency = d.skills.perception.bonus - d.abilities.wis.mod;   // só a parte de proficiência (ou especialização)
        const roll = 1 + Math.floor(rng() * 20);
        const total = roll + d.abilities.int.mod + d.abilities.wis.mod + proficiency;
        const dc = REST.baseDc + (mapIndex - 1);
        const outcome = total >= dc + REST.alertMargin ? 'alert' : (total >= dc ? 'normal' : 'surprised');
        ambush = { watchIndex: w, watcherIndex: w, watcherName: nameOf(watcher), roll, total, dc, outcome };
        break;
      }
      members.forEach((m, i) => {
        if (!m) return;
        const prog = m.character.progress;
        const share = REST.fpPerWatch * (i === w ? REST.watcherFactor : 1) * (fed[i] ? 1 : REST.unfedFactor);
        const gain = Math.min(m.derived.maxFp - prog.fp, Math.round(m.derived.maxFp * share));
        prog.fp += gain;
        recovered[i].fp += gain;
      });
      watchesDone++;
    }
    if (!ambush) {
      members.forEach((m, i) => {
        if (!m || !fed[i]) return;
        const prog = m.character.progress;
        const gain = Math.min(m.derived.maxHp - prog.hp, Math.max(1, Math.round(m.derived.maxHp * REST.hpFraction)));
        prog.hp += gain;
        recovered[i].hp += gain;
      });
    }
    PartyState.touch();
    return { ok: true, completed: !ambush, watchesDone, ambush, fed, recovered };
  }

  let lastAmbush = null;   // o futuro combate lê aqui quem começa atacando
  let keyBound = false;    // travas: iniciar mais de uma vez não duplica a tecla nem a leitura dos passos
  let stepsBound = false;
  function describeRest(result) {
    if (!result.ok) return { msg: result.reason === 'battle' ? 'Não é possível descansar durante uma batalha.' : 'A equipe ainda está carregando.', kind: 'warn' };
    const fedCount = result.fed.filter(Boolean).length;
    if (result.ambush) {
      const a = result.ambush;
      const base = a.watcherName + ', de vigília, rolou ' + a.total + ' contra ' + a.dc + ': ';
      const tail = ' (O combate ainda não existe: por enquanto é só um aviso.)';
      if (a.outcome === 'alert') return { msg: '⚔️ ' + base + 'percebeu os inimigos a tempo, e a equipe ataca primeiro!' + tail, kind: 'portal' };
      if (a.outcome === 'normal') return { msg: '⚔️ ' + base + 'a equipe acordou a tempo, e o combate começa normalmente.' + tail, kind: 'warn' };
      return { msg: '⚔️ ' + base + 'a equipe foi pega de surpresa, e os inimigos atacam primeiro!' + tail, kind: 'danger' };
    }
    let msg = 'A equipe descansou. ' + fedCount + ' de ' + result.fed.length + ' comeram uma ração.';
    if (fedCount < result.fed.length) msg += ' Sem ração, só se recupera metade da Fadiga e nenhuma Vida.';
    return { msg, kind: 'success' };
  }
  function startRest(opts) {
    const result = rest(opts);
    lastAmbush = result.ambush || null;
    const d = describeRest(result);
    toast(d.msg, d.kind);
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
      btn.setAttribute('title', 'Descansar: 4 vigílias, uma por personagem (tecla R)');
      btn.textContent = 'Descansar (R)';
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

  return { FATIGUE, REST, stepsPerFp, onSteps, attackCost, spendForAction, canRest, rest, startRest, describeRest, watchSteps, init, getLastAmbush: () => lastAmbush };
})();

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('partyPanel')) {
  PartyFatigue.init();
}
