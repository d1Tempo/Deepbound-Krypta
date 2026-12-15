/**
 * js/core/save-game.js
 * SALVAR E CONTINUAR a partida (navegador: localStorage, uma partida só). O jogo grava um PONTO DE SALVAMENTO sempre que uma masmorra começa
 * (loadMap chama GameSave.checkpoint antes de montar o mapa): a equipe (personagens, bolsas, níveis, Vida, Fadiga, veneno), a semente da partida, o número
 * da masmorra, os mortos, a espera dos recrutas e a memória dos tesouros. Ao reabrir o jogo ele continua do COMEÇO da masmorra em que parou, com a equipe
 * como entrou nela (o mapa sai da semente; o que se fez DENTRO da masmorra, como portas abertas e inimigos derrotados, não é guardado).
 * Com ?seed= ou ?map= na URL (modo de testes) não se salva nem se continua. "Começar de novo" (Configurações) apaga o salvamento e recarrega a página.
 * Dados inválidos ou de outra versão são ignorados (nunca travam o jogo). Depende de Rng, PartyState, PartyDeath, Recruits, LootRules e, ao continuar, de loadMap.
 */
const GameSave = (function () {
  const KEY = 'deepbound-krypta.save';
  const VERSION = 1;
  let enabled = true;        // desligado no modo de testes da URL
  let waiting = false;       // há um salvamento esperando a equipe carregar (enquanto isso nada é gravado por cima)
  let fake = null;           // armazenamento de mentira (testes)

  function storage() {
    if (fake) return fake;
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }
  function setStorage(s) { fake = s; }
  function urlDebug() {
    try { return typeof location !== 'undefined' && Boolean(location.search) && /[?&](seed|map)=/.test(location.search); } catch (e) { return false; }
  }

  // Foto do estado da partida para o mapa mapIndex.
  function capture(mapIndex) {
    return {
      v: VERSION,
      savedAt: Date.now(),
      seed: Rng.gameSeed(),
      mapIndex,
      highest: typeof runHighestMap !== 'undefined' ? runHighestMap : mapIndex,
      party: { members: PartyState.getMembers().map(m => (m ? JSON.parse(JSON.stringify(m.character)) : null)), selected: PartyState.getSelectedIndex() },
      fallen: typeof PartyDeath !== 'undefined' ? PartyDeath.exportState() : [],
      recruits: typeof Recruits !== 'undefined' ? Recruits.exportState() : null,
      story: typeof Story !== 'undefined' ? Story.exportState() : null,
      loot: typeof LootRules !== 'undefined' ? { mapsSinceTreasure: LootRules.state.mapsSinceTreasure } : null
    };
  }

  // Grava o ponto de salvamento do começo da masmorra mapIndex. Devolve true se gravou.
  function checkpoint(mapIndex) {
    if (!enabled || waiting || PartyState.getStatus() !== 'ready') return false;
    const st = storage();
    if (!st) return false;
    try { st.setItem(KEY, JSON.stringify(capture(mapIndex))); return true; } catch (e) { return false; }     // cheio ou bloqueado: o jogo segue sem salvar
  }

  function read() {
    const st = storage();
    if (!st) return null;
    try {
      const raw = st.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== VERSION || !Number.isInteger(d.mapIndex) || d.mapIndex < 1 || !Number.isInteger(d.seed) || !d.party || !Array.isArray(d.party.members)) return null;
      return d;
    } catch (e) { return null; }
  }
  function has() { return read() !== null; }
  function clear() { const st = storage(); try { if (st) st.removeItem(KEY); } catch (e) { /* nada a fazer */ } }

  // Aplica um salvamento: devolve o número da masmorra onde continuar, ou 0 se os dados não prestam (a equipe atual não muda).
  function apply(d) {
    if (!d) return 0;
    const r = PartyState.restore(d.party.members, d.party.selected);
    if (!r.ok) return 0;
    Rng.newGameSeed(d.seed);
    if (typeof runHighestMap !== 'undefined') runHighestMap = Number.isInteger(d.highest) ? Math.max(d.highest, d.mapIndex) : d.mapIndex;
    if (typeof PartyDeath !== 'undefined') PartyDeath.importState(d.fallen);
    if (typeof Recruits !== 'undefined') Recruits.importState(d.recruits);
    if (typeof LootRules !== 'undefined') { LootRules.resetState(); if (d.loot && Number.isInteger(d.loot.mapsSinceTreasure)) LootRules.state.mapsSinceTreasure = d.loot.mapsSinceTreasure; }
    if (typeof Story !== 'undefined') Story.importState(d.story);
    if (typeof ClassFeatures !== 'undefined') ClassFeatures.reset();
    return d.mapIndex;
  }

  // Chamado no começo (main.js, antes do primeiro loadMap): decide se há o que continuar.
  function boot() {
    if (urlDebug()) { enabled = false; return false; }
    waiting = has();
    return waiting;
  }
  // Chamado quando a equipe inicial termina de carregar: se havia salvamento, continua de onde parou. onResume(mapIndex) recarrega a masmorra.
  function resumeWhenReady(onResume) {
    if (!waiting) return;
    let done = false;
    const tryNow = () => {
      if (done || PartyState.getStatus() !== 'ready') return;
      done = true;
      const map = apply(read());
      waiting = false;
      if (map) onResume(map); else clear();
    };
    PartyState.onChange(tryNow);
    tryNow();
  }
  function disable() { enabled = false; }
  function isDebug() { return urlDebug(); }

  return { KEY, VERSION, capture, checkpoint, has, read, clear, apply, boot, resumeWhenReady, disable, isDebug, setStorage };
})();
