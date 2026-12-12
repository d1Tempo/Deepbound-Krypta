/**
 * js/i18n/i18n.js
 * Textos do jogo em arquivos separados, para o jogador poder trocar de idioma no futuro.
 * Cada idioma é um arquivo (js/i18n/pt-BR.js, js/i18n/en.js...) que chama I18n.register('idioma', { 'chave': 'texto' }).
 * No código, nada de texto escrito direto: use I18n.t('chave', { parametro: valor }) e, para textos que dependem do
 * gênero do personagem (ele está cansado / ela está cansada), I18n.tg('chave', gender, params).
 * Se uma chave faltar no idioma atual, usa o português do Brasil (idioma-base); se faltar nos dois, mostra a própria chave.
 * Placeholders: {nome} é trocado pelo parâmetro de mesmo nome.
 */
const I18n = (function () {
  const FALLBACK = 'pt-BR';
  const dictionaries = {};
  const listeners = [];
  const warned = new Set();
  let language = FALLBACK;

  function register(lang, dict) {
    dictionaries[lang] = Object.assign(dictionaries[lang] || {}, dict);
  }
  function lookup(lang, key) {
    const d = dictionaries[lang];
    return d && Object.prototype.hasOwnProperty.call(d, key) ? d[key] : undefined;
  }
  function has(key) {
    return lookup(language, key) !== undefined || lookup(FALLBACK, key) !== undefined;
  }
  function fill(text, params) {
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (match, name) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match));
  }
  function t(key, params) {
    let text = lookup(language, key);
    if (text === undefined && language !== FALLBACK) text = lookup(FALLBACK, key);
    if (text === undefined) {
      if (!warned.has(key)) {
        warned.add(key);
        if (typeof console !== 'undefined') console.warn('I18n: texto ausente:', key);
      }
      return key;
    }
    return fill(text, params);
  }
  // Variante por gênero ('male' ou 'female'): procura "chave.male" ou "chave.female"; sem ela, usa a chave base.
  function tg(key, gender, params) {
    const variant = key + '.' + gender;
    if (lookup(language, variant) !== undefined) return t(variant, params);   // o idioma atual tem a variante
    if (lookup(language, key) !== undefined) return t(key, params);           // o idioma atual só tem a chave base (ex.: inglês)
    return has(variant) ? t(variant, params) : t(key, params);                // nenhum dos dois: usa o idioma-base
  }
  function setLanguage(lang) {
    if (!dictionaries[lang]) return false;
    language = lang;
    if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = lang;
    for (const fn of listeners.slice()) {
      try { fn(lang); } catch (err) { console.error('I18n: erro em um ouvinte de idioma', err); }
    }
    return true;
  }
  function onChange(fn) {
    listeners.push(fn);
  }

  return { FALLBACK, register, t, tg, has, setLanguage, getLanguage: () => language, languages: () => Object.keys(dictionaries), onChange, missingKeys: () => Array.from(warned) };
})();
