/**
 * js/combat/status.js
 * Estados dos inimigos (os das magias de controle). Ficam no próprio inimigo: enemy.status = { tipo: { dur, ... } }; "dur" conta os TURNOS DO INIMIGO.
 *   asleep    Sono: perde a vez até acordar; acorda ao levar qualquer dano.
 *   stunned   Atordoado (Comando): perde a próxima vez.
 *   slowed    Lento (Raio de Gelo): age só em turnos alternados.
 *   confused  Confuso (Riso Incontrolável): em cada turno, metade das vezes se perde e não age.
 *   weakened  Enfraquecido (Maldição): ataca com desvantagem (rola duas vezes e fica com o pior).
 * Um inimigo pode ser imune a estados (EnemyCatalog "immuneStatus": ["asleep", ...]; os mortos-vivos não dormem). Nada aqui mostra números ao jogador.
 * startTurn(e, rng) é chamado no começo do turno do inimigo (turns.js) e devolve { skip, kind, weakened }: se perde a vez e por quê, e se ataca com desvantagem.
 */
const Status = (function () {
  const KINDS = ['asleep', 'stunned', 'slowed', 'confused', 'weakened'];

  function isImmune(enemy, kind) {
    const type = EnemyCatalog.get(enemy.typeId);
    return Boolean(type && (type.immuneStatus || []).includes(kind));
  }
  function has(enemy, kind) { return Boolean(enemy && enemy.status && enemy.status[kind]); }
  function list(enemy) { return enemy && enemy.status ? KINDS.filter(k => enemy.status[k]) : []; }
  // Aplica o estado por dur turnos do inimigo (reaplicar renova a duração, sem somar). Devolve false se o inimigo é imune ou está morto.
  function apply(enemy, kind, dur) {
    if (!enemy || enemy.hp <= 0 || !KINDS.includes(kind) || isImmune(enemy, kind)) return false;
    if (!enemy.status) enemy.status = {};
    const cur = enemy.status[kind];
    enemy.status[kind] = { dur: Math.max(cur ? cur.dur : 0, dur || 1), flip: cur ? cur.flip : false };
    return true;
  }
  function clear(enemy, kind) { if (!enemy || !enemy.status) return; if (kind) delete enemy.status[kind]; else enemy.status = {}; }
  // Dano acorda quem dorme.
  function onDamage(enemy) { if (has(enemy, 'asleep')) clear(enemy, 'asleep'); }

  function startTurn(enemy, rng) {
    const out = { skip: false, kind: null, weakened: has(enemy, 'weakened') };
    if (!enemy) return out;
    const type = EnemyCatalog.get(enemy.typeId);
    if (type && type.sluggish) { enemy.sluggishFlip = !enemy.sluggishFlip; if (enemy.sluggishFlip) { out.skip = true; out.kind = 'sluggish'; } }   // o zumbi age em turnos alternados
    if (!enemy.status) return out;
    const s = enemy.status;
    if (out.skip) { for (const k of KINDS) if (s[k]) { s[k].dur -= 1; if (s[k].dur <= 0) delete s[k]; } return out; }
    if (s.asleep) { out.skip = true; out.kind = 'asleep'; }
    else if (s.stunned) { out.skip = true; out.kind = 'stunned'; }
    else if (s.slowed) { s.slowed.flip = !s.slowed.flip; if (s.slowed.flip) { out.skip = true; out.kind = 'slowed'; } }
    if (!out.skip && s.confused && (rng || Rng.random)() < 0.5) { out.skip = true; out.kind = 'confused'; }
    for (const k of KINDS) if (s[k]) { s[k].dur -= 1; if (s[k].dur <= 0) delete s[k]; }
    return out;
  }

  return { KINDS, isImmune, has, list, apply, clear, onDamage, startTurn };
})();
