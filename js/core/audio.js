/**
 * js/core/audio.js
 * Som do jogo: música de fundo (BGM), vento e efeitos (SFX) pelo Web Audio. Os efeitos vêm do catálogo js/core/sfx-catalog.js.
 *  - Sfx.play('id'): toca um efeito do catálogo (variação sorteada, sem repetir a anterior, com leve variação de tom). Se o som não tem arquivo
 *    ainda, ou o áudio não foi liberado pelo navegador, não faz nada (o jogo segue normal).
 *  - Os arquivos são carregados uma vez, depois do primeiro clique/tecla (regra dos navegadores). A lista do que existe fica em
 *    assets/audio/sfx/manifest.json (gerada por tools/sons.py); sem manifesto, tenta os nomes <stem>_1..N.mp3.
 *  - Volumes: Sfx.setVolume('music' | 'sfx' | 'master', 0..1) e Sfx.toggleMute() (tecla M); a escolha fica guardada no navegador.
 * As funções antigas (playFootstep, playLever, playDoorSound, initAmbientAudio) continuam, para o código que já as chama.
 */
const Sfx = (function () {
  const BASE = 'assets/audio/sfx/';
  const BGM_FILE = 'assets/audio/bgm/Crypt_of_Quiet_Ages.mp3';
  const WIND_FILE = BASE + 'vento_1.ogg';
  const BGM_VOLUME = 0.2, WIND_VOLUME = 0.6;
  const STORE_KEY = 'deepbound.audio';

  let ctx = null, master = null, sfxBus = null, musicBus = null;
  let started = false;
  let manifest = null;
  const buffers = {};              // id -> [AudioBuffer]
  const lastIndex = {}, lastPlayed = {};
  let bgm = null;
  let settings = { master: 1, music: 1, sfx: 1, muted: false };
  let clock = () => Date.now();
  let factory = null;              // para os testes: devolve um AudioContext falso

  try { const raw = typeof localStorage !== 'undefined' && localStorage.getItem(STORE_KEY); if (raw) settings = Object.assign(settings, JSON.parse(raw)); } catch (e) { /* sem armazenamento */ }
  function save() { try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) { /* sem armazenamento */ } }
  function clamp01(v) { return Math.max(0, Math.min(1, Number(v))); }

  function makeContext() {
    if (factory) return factory();
    const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    return C ? new C() : null;
  }
  function applyVolumes() {
    if (master) master.gain.value = settings.muted ? 0 : settings.master;
    if (sfxBus) sfxBus.gain.value = settings.sfx;
    if (musicBus) musicBus.gain.value = settings.music;
    if (bgm) bgm.volume = clamp01(BGM_VOLUME * settings.music * settings.master) * (settings.muted ? 0 : 1);
  }

  // Quais arquivos existem para este som: do manifesto (se houver), senão <stem>_1..variants.mp3
  function filesFor(entry) {
    if (manifest) {
      const prefix = entry.stem.toLowerCase() + '_';
      return manifest.filter(f => { const n = f.toLowerCase(); return n.startsWith(prefix) && /^\d+\.(mp3|ogg|wav)$/.test(n.slice(prefix.length)); });
    }
    return Array.from({ length: entry.variants }, (_, i) => entry.stem + '_' + (i + 1) + '.mp3');
  }
  async function loadBuffer(url) {
    try {
      const res = await fetch(url);
      if (!res || !res.ok) return null;
      return await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { return null; }
  }
  let preloading = null;
  function preload() { return preloading || (preloading = doPreload()); }      // só uma vez
  async function doPreload() {
    try {
      const r = await fetch(BASE + 'manifest.json');
      if (r && r.ok) { const j = await r.json(); if (Array.isArray(j.files)) manifest = j.files; }
    } catch (e) { manifest = null; }
    const jobs = [];
    for (const id of Object.keys(SFX_CATALOG)) {
      buffers[id] = [];
      for (const f of filesFor(SFX_CATALOG[id])) jobs.push(loadBuffer(BASE + f).then(b => { if (b) buffers[id].push(b); }));
    }
    await Promise.all(jobs);
    return Object.keys(buffers).filter(id => buffers[id].length).length;
  }

  async function startWind() {
    const b = await loadBuffer(WIND_FILE);
    if (!b) return;
    const src = ctx.createBufferSource();
    src.buffer = b; src.loop = true;
    const g = ctx.createGain(); g.gain.value = WIND_VOLUME;
    src.connect(g); g.connect(musicBus);
    src.start();
  }

  // Libera o áudio (precisa vir de um clique ou tecla). Seguro chamar várias vezes.
  function init() {
    if (started) return;
    ctx = makeContext();
    if (!ctx) return;
    started = true;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    master = ctx.createGain(); sfxBus = ctx.createGain(); musicBus = ctx.createGain();
    sfxBus.connect(master); musicBus.connect(master); master.connect(ctx.destination);
    if (typeof Audio !== 'undefined') {
      bgm = new Audio(BGM_FILE); bgm.loop = true;
      bgm.play().catch(() => {});
    }
    applyVolumes();
    startWind();
    preload();
  }

  // Toca o efeito. opts.volume multiplica o volume do catálogo. Devolve true se tocou.
  function play(id, opts) {
    const entry = SFX_CATALOG[id];
    const list = buffers[id];
    if (!entry || !ctx || !list || !list.length || settings.muted) return false;
    const now = clock();
    if (entry.cooldown && lastPlayed[id] !== undefined && now - lastPlayed[id] < entry.cooldown) return false;
    lastPlayed[id] = now;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastIndex[id]) i = (i + 1) % list.length;     // nunca a mesma variação duas vezes seguidas
    lastIndex[id] = i;
    const src = ctx.createBufferSource();
    src.buffer = list[i];
    if (entry.pitch) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * entry.pitch;
    const g = ctx.createGain();
    g.gain.value = entry.volume * ((opts && opts.volume) === undefined ? 1 : opts.volume);
    src.connect(g); g.connect(sfxBus);
    src.start();
    return true;
  }

  function setVolume(which, v) {
    if (!['master', 'music', 'sfx'].includes(which)) return false;
    settings[which] = clamp01(v); applyVolumes(); save(); return true;
  }
  function setMuted(m) { settings.muted = Boolean(m); applyVolumes(); save(); return settings.muted; }
  function toggleMute() {
    const m = setMuted(!settings.muted);
    if (typeof showToast === 'function' && typeof I18n !== 'undefined') showToast(I18n.t(m ? 'audio.muted' : 'audio.unmuted'), 'info');
    return m;
  }

  return { init, play, preload, setVolume, setMuted, toggleMute, getSettings: () => Object.assign({}, settings), isStarted: () => started,
    loaded: id => (buffers[id] || []).length, ids: () => Object.keys(SFX_CATALOG),
    setClock: fn => { clock = fn; }, setFactory: fn => { factory = fn; } };
})();

// O navegador só libera o som depois de um clique ou tecla: o primeiro dos dois liga o áudio.
if (typeof document !== 'undefined' && document.addEventListener) {
  const unlock = () => { Sfx.init(); document.removeEventListener('pointerdown', unlock); document.removeEventListener('keydown', unlock); };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
}

// Tecla M: som ligado/desligado (não atrapalha campos de texto)
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('keydown', ev => {
    if (!ev || (ev.key !== 'm' && ev.key !== 'M') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const tag = ev.target && ev.target.tagName ? String(ev.target.tagName).toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    Sfx.toggleMute();
  });
}

// --- Funções antigas, mantidas para o código que já as chama ----------------------------------------------------------------------
function initAmbientAudio() { Sfx.init(); }
function playFootstep() { Sfx.play('footstep'); }
function playLever() { Sfx.play('lever'); }
function playDoorSound(visualStyle) {
  // Portas secretas, portas da entrada e grades usam som de metal/pedra pesada
  Sfx.play(visualStyle === 'iron' || visualStyle === 'grate' || visualStyle === 'secret' ? 'door_iron' : 'door_wood');
}
