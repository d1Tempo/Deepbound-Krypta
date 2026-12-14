/**
 * js/core/rng.js
 * Sorteio do jogo, com semente opcional. Tudo que decide o jogo (mapa, itens, inimigos, armadilhas, dados) sorteia por aqui: Rng.random()
 * devolve um número de 0 (inclusive) a 1 (exclusive), como Math.random.
 *  - Sem semente (o padrão), é o Math.random de sempre: imprevisível.
 *  - Com semente, a sequência é sempre a mesma. Isso permite reproduzir um mapa (?seed=123 na URL, para testes) e, no futuro, um servidor
 *    gerar o mesmo mapa e conferir os sorteios do cliente.
 * Rng.withSeed(semente, fn) roda fn com a semente e DEVOLVE o sorteio ao estado anterior (o mapa N de uma partida sai igual
 * em qualquer máquina, sem depender do que foi sorteado antes). Rng.mapSeed(semente da partida, N) dá a semente de cada mapa.
 * O que NÃO usa o Rng: som e efeitos de tela (variações só de enfeite) e as ferramentas de desenvolvedor.
 */
const Rng = (function () {
  let state = null;            // null = Math.random; número = semente em andamento (32 bits)
  let game = null;             // semente da partida atual

  function u32(n) { return (Number(n) >>> 0); }
  // Mistura de 32 bits (para espalhar sementes parecidas).
  function mix(n) {
    let h = u32(n) ^ 0x9E3779B9;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  // mulberry32: pequeno, rápido e bom para jogos.
  function random() {
    if (state === null) return Math.random();
    state = (state + 0x6D2B79F5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function int(min, max) { return Math.floor(random() * (max - min + 1)) + min; }

  function seed(n) { state = mix(n) | 0; }
  function unseed() { state = null; }
  function isSeeded() { return state !== null; }
  function withSeed(n, fn) {
    const before = state;
    state = mix(n) | 0;
    try { return fn(); } finally { state = before; }
  }
  // A semente do mapa N de uma partida: a mesma partida + o mesmo N dão sempre o mesmo número.
  function mapSeed(gameSeed, mapIndex) { return mix(u32(gameSeed) + Math.imul(u32(mapIndex) + 1, 0x27D4EB2F)); }

  // Uma semente nova e imprevisível (para uma partida nova).
  function freshSeed() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; }
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }
  // A semente da partida atual. Na primeira vez usa a da URL (?seed=123), se houver; senão, uma nova.
  function gameSeed() {
    if (game === null) {
      let fromUrl = null;
      try {
        if (typeof location !== 'undefined' && location.search) { const v = new URLSearchParams(location.search).get('seed'); if (v !== null && /^\d{1,10}$/.test(v)) fromUrl = Number(v) >>> 0; }
      } catch (e) { /* sem URL */ }
      game = fromUrl !== null ? fromUrl : freshSeed();
    }
    return game;
  }
  // O mapa pedido na URL (?map=3), só 1 a 99; senão 0. Serve para abrir direto o mapa de um problema (junto de ?seed=).
  function urlMap() {
    try {
      if (typeof location !== 'undefined' && location.search) { const v = new URLSearchParams(location.search).get('map'); if (v !== null && /^\d{1,2}$/.test(v) && Number(v) >= 1) return Number(v); }
    } catch (e) { /* sem URL */ }
    return 0;
  }
  function newGameSeed(n) { game = n === undefined ? freshSeed() : u32(n); return game; }

  return { random, int, seed, unseed, isSeeded, withSeed, mapSeed, freshSeed, gameSeed, newGameSeed, urlMap };
})();
