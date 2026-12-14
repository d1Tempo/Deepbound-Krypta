/**
 * js/ui/seed-share.js
 * A etiqueta "Semente N · Mapa M" no cabeçalho: um clique copia a semente, o mapa e um link que abre exatamente esse mapa
 * (?seed=N&map=M). Serve para o jogador mostrar à equipe de desenvolvimento um mapa com problema. Textos vêm de I18n.
 * Depende de Rng, I18n, showToast e do botão #seedChip. O jogo só lê ?seed= e ?map= com no máximo 10 dígitos (veja js/core/rng.js).
 */
const SeedShare = (function () {
  function info() { return { seed: Rng.gameSeed(), map: typeof currentMapIndex !== 'undefined' ? currentMapIndex : 1 }; }

  // O texto copiado: a semente e o mapa em palavras, e o link (só quando o jogo roda numa página web).
  function text() {
    const i = info();
    let t = I18n.t('seed.share', { seed: i.seed, map: i.map });
    if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) t += ' ' + location.origin + location.pathname + '?seed=' + i.seed + '&map=' + i.map;
    return t;
  }

  function refresh() {
    if (typeof document === 'undefined') return;
    const chip = document.getElementById('seedChip');
    if (!chip) return;
    const i = info();
    const label = I18n.t('seed.chip', { seed: i.seed, map: i.map });
    if (chip.textContent !== label) chip.textContent = label;
    chip.title = I18n.t('seed.chip.title');
  }

  // Copia para a área de transferência. Se o navegador não deixar, o aviso mostra os números para anotar.
  function copy() {
    const i = info();
    const done = () => showToast(I18n.t('seed.copied', { seed: i.seed, map: i.map }), 'success');
    const failed = () => showToast(I18n.t('seed.copyFailed', { seed: i.seed, map: i.map }), 'warn');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text()).then(done, failed);
      else failed();
    } catch (e) { failed(); }
  }

  return { info, text, refresh, copy };
})();
