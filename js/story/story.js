/**
 * js/story/story.js
 * A HISTÓRIA: o que a partida já viu e as pistas achadas. O mote está em js/i18n/pt-BR-historia.js. O que a partida guarda (state, salvo junto com a partida):
 *   introSeen          a abertura (8 cenas de uma frase, 4 imagens) já passou;
 *   clues              as pistas já lidas, na ordem (CLUES);
 *   bosses.seen        os chefes que já apareceram (a cena de chegada, com a fala, só vale na 1ª vez);
 *   bosses.defeated    os que já caíram (a cena de ameaça de retorno só vale na 1ª queda).
 * PISTAS: uma página por vez, na ordem de CLUES, aparece no chão de uma sala (setupForMap, planejado em loadMap com a semente do mapa, a partir do mapa 2, com
 * CLUE_CHANCE de chance por masmorra). Clicar nela a lê na hora (collectItemByClick chama Story.readClue) e a próxima passa a valer.
 * Depende de Rng (opcional), StoryScene, I18n, itemsOnFloor, TILE_FREE.
 */
const Story = (function () {
  const CLUES = ['guardian', 'letter', 'mortimer', 'valdrek', 'morwenna', 'captains', 'lord'];
  const FIRST_CLUE_MAP = 2;
  const CLUE_CHANCE = 0.6;
  const state = { introSeen: false, clues: [], bosses: { seen: [], defeated: [] } };

  function reset(opts) {
    const keepIntro = opts && opts.keepIntro;
    state.introSeen = keepIntro ? state.introSeen : false;
    state.clues = [];
    state.bosses = { seen: [], defeated: [] };
  }
  function exportState() { return JSON.parse(JSON.stringify(state)); }
  function importState(s) {
    const o = s || {};
    state.introSeen = o.introSeen === true;
    state.clues = Array.isArray(o.clues) ? o.clues.filter(c => CLUES.includes(c)) : [];
    const b = o.bosses || {};
    state.bosses = { seen: Array.isArray(b.seen) ? b.seen.slice() : [], defeated: Array.isArray(b.defeated) ? b.defeated.slice() : [] };
  }

  // ---------- Abertura
  function playIntro(opts) {
    if (state.introSeen || typeof StoryScene === 'undefined') return false;
    // 8 cenas de uma frase cada; cada imagem serve a duas cenas seguidas
    const pages = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ art: 'assets/ui/story_intro_' + Math.ceil(n / 2) + '.png', base: 'story.intro.' + n, lines: 1 }));
    const o = opts || {};
    state.introSeen = true;
    return StoryScene.play(pages, { document: o.document, finalLabel: 'story.begin', onDone: o.onDone });
  }

  // ---------- Pistas
  function nextClue() { return CLUES.find(c => !state.clues.includes(c)) || null; }
  function unit(seed, n, salt) {
    let h = (Number(seed) >>> 0) ^ Math.imul(n + 1, 0x9E3779B1) ^ Math.imul(salt, 0xC2B2AE35);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  // Põe a próxima pista no chão de uma sala do mapa (ou nada). o: { grid, rooms, mapIndex, taken, seed }. Devolve o objeto colocado ou null.
  function setupForMap(o) {
    const clue = nextClue();
    if (!clue || o.mapIndex < FIRST_CLUE_MAP || !Array.isArray(o.rooms) || !o.rooms.length) return null;
    const seed = o.seed !== undefined ? o.seed : (typeof Rng !== 'undefined' && Rng.gameSeed ? Rng.gameSeed() : 0);
    if (unit(seed, o.mapIndex, 7) >= CLUE_CHANCE) return null;
    const taken = o.taken || new Set();
    const order = o.rooms.map((r, i) => ({ r, k: unit(seed, o.mapIndex * 31 + i, 11) })).sort((a, b) => a.k - b.k).map(x => x.r);
    for (const room of order) {
      const cells = [];
      for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) if (o.grid[y] && o.grid[y][x] === TILE_FREE && !taken.has(x + ',' + y)) cells.push({ x, y });
      if (!cells.length) continue;
      const c = cells[Math.floor(unit(seed, o.mapIndex, 13) * cells.length)];
      const obj = { id: 'lore-' + clue, type: 'item', itemId: 'scroll_detect', ref: 'scroll_detect', tier: 'common', kind: 'lore', lore: clue, x: c.x, y: c.y, spot: 'floor', collected: false };
      itemsOnFloor.push(obj);
      return obj;
    }
    return null;
  }
  // A equipe lê a página do chão (it.lore): abre a página e a registra. Devolve true se leu.
  function readClue(it) {
    if (!it || it.collected || !it.lore || !CLUES.includes(it.lore)) return false;
    it.collected = true;
    if (!state.clues.includes(it.lore)) state.clues.push(it.lore);
    if (typeof showToast === 'function') showToast(I18n.t('story.clue.found'), 'portal');
    if (typeof StoryScene !== 'undefined') StoryScene.play([{ art: null, base: 'story.clue.' + it.lore, lines: 2 }], { finalLabel: 'story.clue.close' });
    return true;
  }

  // ---------- Chefes: primeira chegada e primeira queda
  function bossSeen(id) { return state.bosses.seen.includes(id); }
  function bossDefeated(id) { return state.bosses.defeated.includes(id); }
  function markBossSeen(id) { if (!bossSeen(id)) state.bosses.seen.push(id); }
  function markBossDefeated(id) { if (!bossDefeated(id)) state.bosses.defeated.push(id); }

  return { CLUES, state, reset, exportState, importState, playIntro, nextClue, setupForMap, readClue, bossSeen, bossDefeated, markBossSeen, markBossDefeated };
})();
