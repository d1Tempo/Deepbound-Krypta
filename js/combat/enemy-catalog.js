/**
 * js/combat/enemy-catalog.js
 * Catálogo dos inimigos (dados puros). Números do SRD 5.1: CA, pontos de vida, bônus de ataque e dano.
 * O nome vem de I18n (enemy.<id>). Cada inimigo tem DUAS folhas de sprites (fila de quadros de 64x64, fundo transparente):
 *   assets/enemies/<id>_idle.png    parado, em posição de ataque (balança no lugar)
 *   assets/enemies/<id>_attack.png  atacando (recua, avança e golpeia); "impact" é o quadro em que o golpe acerta
 * "dex" (Destreza) entra na iniciativa; "coins" [mín, máx] são os dobrões achados nos corpos quando a equipe vence.
 * "fps" é a velocidade de cada animação; "loop" repete. "scale" é a altura do quadro de 64x64 em alturas de parede (1 = o quadro tem a altura de uma parede); o boneco ocupa cerca de 70% do quadro.
 * A arte atual é provisória (gerada por tools/gerar_inimigos.py): troque os PNGs e, se mudar o número de quadros, ajuste "frames".
 */
const EnemyCatalog = (function () {
  const FRAME = 64;
  const LIST = [
    { id: 'goblin',   name: 'Goblin',   ac: 15, hp: 7,  attackBonus: 4, damage: '1d6', dex: 14, coins: [1, 3], scale: 1.0,
      idle:   { file: 'assets/enemies/goblin_idle.png',     frames: 6, fps: 5, loop: true },
      attack: { file: 'assets/enemies/goblin_attack.png',   frames: 6, fps: 9, loop: false, impact: 3 } },
    { id: 'skeleton', name: 'Esqueleto', ac: 13, hp: 13, attackBonus: 4, damage: '1d6', dex: 14, coins: [2, 4], scale: 1.15,
      idle:   { file: 'assets/enemies/skeleton_idle.png',   frames: 6, fps: 4, loop: true },
      attack: { file: 'assets/enemies/skeleton_attack.png', frames: 6, fps: 8, loop: false, impact: 3 } }
  ];
  const byId = {};
  for (const e of LIST) {
    const copy = Object.assign({}, e);
    Object.defineProperty(copy, 'name', { enumerable: true, get: () => I18n.t('enemy.' + e.id) });
    byId[e.id] = Object.freeze(copy);
  }
  function has(id) { return Object.prototype.hasOwnProperty.call(byId, id); }
  function get(id) { return has(id) ? byId[id] : null; }
  function all() { return Object.values(byId); }
  // Duração em milissegundos de uma animação (um ciclo inteiro) e o instante do impacto do golpe.
  function duration(anim) { return anim.frames / anim.fps * 1000; }
  function impactTime(anim) { return anim.impact === undefined ? duration(anim) : anim.impact / anim.fps * 1000; }
  return { FRAME, has, get, all, duration, impactTime };
})();
