/**
 * tests/combat-attack.test.js
 * Etapa 2 do combate: ataque dos personagens. Regras (alcance, fileira de trás, acerto e dano do SRD), efeito na tela, desgaste e quebra
 * da arma, morte do inimigo, mensagens sem números e os dois jeitos de atacar (clique no inimigo e botão do cartão). Usa os arquivos
 * reais. Rode:   node tests/combat-attack.test.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'js');
const base = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const files = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js',
  'combat/enemy-catalog.js', 'combat/enemy-world.js', 'combat/combat-rules.js', 'combat/combat.js'];
const source = `
const player = { x: 5, y: 10, dir: 0, keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
const DIRECTIONS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
const toasts = []; function showToast(m, k) { toasts.push({ m, k }); }
let renders = 0; function renderFirstPerson() { renders++; }
const fxPlayed = [];
const CombatFx = { play(kind, opts) { fxPlayed.push({ kind, opts }); }, stop() {} };
function setInterval() { return 1; } function clearInterval() {}
${files.map(read).join('\n')}
return { player, PartyState, PartyInventory, ItemCatalog, CharacterSchema, Enemies, EnemyCatalog, CombatRules, Combat, I18n, toasts, fxPlayed, renders: () => renders };`;
const G = new Function(source)();
const { player, PartyState, PartyInventory: PI, ItemCatalog, CharacterSchema, Enemies, EnemyCatalog, CombatRules, Combat, toasts, fxPlayed } = G;

let passed = 0;
const failures = [];
function check(name, cond, detail) { if (cond) passed++; else failures.push(name + (detail !== undefined ? ' -> ' + detail : '')); }
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const m = i => PartyState.getMember(i);
const hands = i => m(i).character.progress.hands;
const valid = i => CharacterSchema.validate(m(i).character).ok;
// As bolsas iniciais agora trazem arco/besta e munição; estes testes, que miram em outras coisas, começam sem elas.
function stripShooting() { for (let i = 0; i < 4; i++) { const m = PartyState.getMember(i); if (!m) continue; const b = m.character.progress.inventory; for (let k = b.length - 1; k >= 0; k--) if (['longbow', 'shortbow', 'light_crossbow', 'arrow', 'bolt'].includes(typeof b[k] === 'string' ? b[k] : b[k].id)) b.splice(k, 1); } }
const seq = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const nat = n => (n - 0.5) / 20;     // rng que dá o d20 "n"
let now = 100000;
Enemies.setClock(() => now); Combat.setClock(() => now);

async function fresh() {
  await PartyState.init(); stripShooting();
  player.x = 5; player.y = 10; player.dir = 0;
  Enemies.clear(); toasts.length = 0; fxPlayed.length = 0; now += 10000;
}
// inimigos em linha reta à frente (dir 0 = norte, y diminui): a casa a distância d fica em y = 10 - d
const spawn = (type, d, opts) => Enemies.create(type, 5, 10 - d, opts);

(async function () {
  await fresh();
  // --- Perfil de ataque
  const durgan = CombatRules.profile(m(0));
  eq('Durgan (guerreiro): montante, 2d6, corpo a corpo, usa a mão direita', [durgan.weapon.id, durgan.dice, durgan.ranged, durgan.handId], ['greatsword', '2d6', false, 'right']);
  const strMod = m(0).derived.abilities.str.mod, pb = m(0).derived.proficiencyBonus;
  eq('acerto = Força + proficiência (a classe usa armas marciais); dano = Força', [durgan.attackBonus, durgan.damageBonus], [strMod + pb, strMod]);
  const helga = CombatRules.profile(m(1));
  eq('Helga (clériga): maça 1d6 (mão direita)', [helga.weapon.id, helga.dice], ['mace', '1d6']);
  const meleeBack = i => { const mm = m(i).character.progress; const h = hands(i); if (h.right && !['rapier', 'quarterstaff'].includes(h.right)) mm.inventory.push(h.right); h.right = i === 3 ? 'quarterstaff' : 'rapier'; h.left = i === 2 ? 'dagger' : null; PartyState.touch(); };
  const rangedStart = [2, 3].map(i => CombatRules.profile(m(i)).ranged);
  eq('a retaguarda já começa com arma de longo alcance (arco curto e besta leve)', [hands(2).right, hands(3).right, rangedStart], ['shortbow', 'light_crossbow', [true, true]]);
  meleeBack(2); meleeBack(3);
  const aelindra = CombatRules.profile(m(3));
  check('Aelindra (maga): bordão; com a outra mão livre usa o dado versátil (1d8)', aelindra.weapon.id === 'quarterstaff' && aelindra.dice === '1d8', aelindra.dice);
  const sylvar = CombatRules.profile(m(2));
  eq('Sylvar (ladino): arma de acuidade usa a melhor entre Força e Destreza', sylvar.attackBonus - (CombatRules.profile(m(2)).attackBonus - sylvar.damageBonus), sylvar.damageBonus);
  check('acuidade: modificador de dano = max(Força, Destreza)', sylvar.damageBonus === Math.max(m(2).derived.abilities.str.mod, m(2).derived.abilities.dex.mod));
  hands(0).right = null; PartyState.touch();
  const unarmed = CombatRules.profile(m(0));
  check('sem arma: desarmado (1 + Força, no mínimo 1)', unarmed.unarmed && unarmed.damageBonus === Math.max(0, strMod) + 1 && unarmed.weapon === null);
  await fresh();
  hands(0).right = 'shortbow'; hands(0).left = null; PartyState.touch();
  const bow = CombatRules.profile(m(0));
  check('arco: longo alcance e usa a Destreza', bow.ranged === true && bow.damageBonus === m(0).derived.abilities.dex.mod);
  await fresh(); meleeBack(3);
  hands(3).left = 'shield'; PartyState.touch();
  eq('versátil com a outra mão ocupada (escudo): usa o dado normal 1d6', CombatRules.profile(m(3)).dice, '1d6');

  // --- Resolver o acerto
  await fresh();
  const gob = EnemyCatalog.get('goblin');   // CA 15
  const P = { attackBonus: 5, damageBonus: 2, dice: '1d6', unarmed: false, ranged: false, magic: false };
  let r = CombatRules.resolve(P, gob, seq(nat(10), 0.5));
  eq('d20 = 10 + 5 = 15 contra CA 15: acerta (empate acerta); dano 1d6 (4) + 2 = 6', [r.natural, r.hit, r.crit, r.damage], [10, true, false, 6]);
  r = CombatRules.resolve(P, gob, seq(nat(9), 0.5));
  eq('d20 = 9 + 5 = 14 contra CA 15: erra', [r.hit, r.damage], [false, 0]);
  r = CombatRules.resolve(Object.assign({}, P, { attackBonus: -10 }), gob, seq(nat(20), 0, 0));
  eq('20 natural acerta sempre e é crítico: dados em dobro (1 + 1) + 2', [r.hit, r.crit, r.damage], [true, true, 4]);
  r = CombatRules.resolve(Object.assign({}, P, { attackBonus: 50 }), gob, seq(nat(1)));
  eq('1 natural erra sempre, mesmo com bônus enorme', [r.hit, r.fumble], [false, true]);
  r = CombatRules.resolve(Object.assign({}, P, { damageBonus: -5 }), gob, seq(nat(15), 0));
  eq('acerto com arma sempre causa pelo menos 1 de dano', r.damage, 1);
  eq('golpe desarmado: dano fixo', CombatRules.resolve({ attackBonus: 9, unarmed: true, damageBonus: 3 }, gob, seq(nat(15))).damage, 3);
  eq('severidade (sem números ao jogador): <25% leve, 25-49% média, >=50% pesada', [CombatRules.severity(1, 7), CombatRules.severity(2, 7), CombatRules.severity(4, 7)], ['light', 'medium', 'heavy']);

  // --- Alcance e fileira de trás
  await fresh();
  const front = spawn('goblin', 1, { slot: 0 }), backE = spawn('goblin', 1, { slot: 2 }), far = spawn('skeleton', 3);
  const alive = () => Enemies.all();
  const melee = { ranged: false, magic: false }, ranged = { ranged: true, magic: false };
  eq('corpo a corpo atinge a casa à frente (fileira da frente)', CombatRules.canReach(melee, front, 1, alive()).ok, true);
  eq('corpo a corpo não atinge a casa a 3 casas', CombatRules.canReach(melee, far, 3, alive()).reason, 'too_far');
  eq('arma de alcance atinge a 3 casas', CombatRules.canReach(ranged, far, 3, alive()).ok, true);
  eq('alcance máximo é 4 casas', [CombatRules.canReach(ranged, far, 4, alive()).ok, CombatRules.canReach(ranged, far, 5, alive()).reason], [true, 'too_far']);
  eq('fileira de trás: corpo a corpo NÃO atinge enquanto a da frente vive', CombatRules.canReach(melee, backE, 1, alive()).reason, 'back_row');
  eq('fileira de trás: arma de alcance atinge', CombatRules.canReach(ranged, backE, 1, alive()).ok, true);
  eq('magia também atinge a fileira de trás (próximas etapas)', CombatRules.canReach({ ranged: false, magic: true }, backE, 1, alive()).ok, true);
  eq('inimigo fora da linha à frente: não está ao alcance', CombatRules.canReach(melee, front, null, alive()).reason, 'not_in_line');
  front.hp = 0;
  eq('depois que a fileira da frente cai, a de trás pode ser atingida de perto', CombatRules.canReach(melee, backE, 1, alive()).ok, true);
  const loneBack = spawn('goblin', 2, { slot: 3 });
  eq('sem ninguém na frente da mesma casa, a de trás é atingida de perto', CombatRules.canReach(melee, loneBack, 2 - 1, alive()).ok, true);
  eq('distância na linha: à frente 1..n; atrás ou de lado: null', [CombatRules.distanceAhead(player, [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }], { x: 5, y: 9 }), CombatRules.distanceAhead(player, [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }], { x: 6, y: 9 }), CombatRules.distanceAhead(player, [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }], { x: 5, y: 11 })], [1, null, null]);

  // --- Combat.attack: acertou
  await fresh();
  const g1 = spawn('goblin', 1, { slot: 0 });
  let res = Combat.attack(0, null, { rng: seq(nat(20), 0.99, 0.99) });
  check('Durgan ataca o inimigo à frente e acerta (crítico com 20 natural)', res.ok && res.hit && res.crit, JSON.stringify(res));
  check('o goblin (7 PV) caiu com o crítico do montante; o ataque diz que foi derrotado', res.killed === true && g1.hp === 0 && toasts.some(t => t.m.includes('foi derrotado')), toasts.map(t => t.m).join(' | '));
  check('o efeito do golpe é sangue, vindo da equipe, saindo do inimigo', fxPlayed.length === 1 && fxPlayed[0].kind === 'blood' && fxPlayed[0].opts.from === 'party');
  check('o inimigo derrotado começa a cair (animação) e some depois', Enemies.dyingProgress(g1, now) === 0 && Enemies.all().length === 0 && Enemies.drawable(5, 9).length === 1);
  const gobT = EnemyCatalog.get('goblin');
  check('o goblin tem animação de morte: o quadro avança até o último e fica', Enemies.deathFrameOf(g1, now) === 0 && Enemies.deathFrameOf(g1, now + 5000) === gobT.death.frames - 1);
  check('o corpo dura a animação + a pausa no chão + o sumiço', Math.abs(EnemyCatalog.dyingTime(gobT) - (EnemyCatalog.duration(gobT.death) + 1400)) < 1);
  now += EnemyCatalog.dyingTime(EnemyCatalog.get('goblin')) - 100; Enemies.update(now);
  check('ainda no chão pouco antes de sumir', Enemies.drawable(5, 9).length === 1);
  now += 200; Enemies.update(now);
  eq('depois da queda, o corpo some', [Enemies.drawable(5, 9).length, Enemies.all().length], [0, 0]);
  check('a mensagem não traz números', toasts.every(t => !/\d/.test(t.m)), toasts.map(t => t.m).join(' | '));

  // --- errou
  await fresh();
  const g2 = spawn('skeleton', 1);
  res = Combat.attack(0, g2, { rng: seq(nat(1)) });
  check('1 natural: errou; o inimigo não perde vida; o efeito é vento', res.ok && !res.hit && g2.hp === 13 && fxPlayed[0].kind === 'wind' && fxPlayed[0].opts.from === 'party');
  check('mensagem do erro, sem números', toasts[0].m.includes('errou') && !/\d/.test(toasts[0].m), toasts[0].m);
  eq('errar não gasta a arma', hands(0).right, 'greatsword');

  // --- recuperação entre golpes
  res = Combat.attack(0, g2, { rng: seq(nat(15), 0.5, 0.5) });
  check('logo depois do golpe, o mesmo personagem ainda está se recuperando', res.ok === false && res.reason === 'busy' && toasts[toasts.length - 1].m.includes('recuperando'));
  res = Combat.attack(1, g2, { rng: seq(nat(1)) });
  check('outro personagem pode atacar na hora', res.ok === true);
  now += Combat.ATTACK_LOCK_MS + 1;
  check('passado o intervalo, Durgan ataca de novo', Combat.attack(0, g2, { rng: seq(nat(1)) }).ok === true);

  // --- ferimento sem matar
  await fresh();
  const sk = spawn('skeleton', 1);
  res = Combat.attack(1, sk, { rng: seq(nat(18), 0.5) });   // maça 1d6 (4) + mod
  check('acerto que não mata: o inimigo fica ferido (sem barra de números) e a mensagem diz a gravidade', res.hit && !res.killed && sk.hp < 13 && toasts[0].m.includes('acertou') && /arranhão|feriu|devastador/.test(toasts[0].m), toasts[0].m);
  check('marcou o alvo (o último golpeado)', Enemies.getTarget() === sk);
  check('ficou "ferido" por um instante (para piscar e tremer)', Enemies.isHurt(sk, now) === true && Enemies.isHurt(sk, now + Enemies.HURT_MS + 1) === false);

  // --- desgaste e quebra da arma
  check('a arma acertou: a maça virou instância com 1 ponto a menos', typeof hands(1).right === 'object' && hands(1).right.id === 'mace' && hands(1).right.durability === ItemCatalog.get('mace').maxDurability - 1, JSON.stringify(hands(1).right));
  check('o personagem continua válido no esquema (instância na mão)', valid(1));
  hands(1).right = { id: 'mace', durability: 2 }; PartyState.touch(); now += 2000; sk.hp = 13;
  Combat.attack(1, sk, { rng: seq(nat(18), 0.5) });
  eq('durabilidade 2 -> 1', hands(1).right, { id: 'mace', durability: 1 });
  now += 2000; toasts.length = 0; sk.hp = 13;
  Combat.attack(1, sk, { rng: seq(nat(18), 0.5) });
  check('durabilidade 1 -> 0: a arma QUEBRA e some da mão, com aviso', hands(1).right === null && toasts.some(t => t.m.includes('quebrou')), toasts.map(t => t.m).join(' | '));
  check('depois de quebrar, o personagem continua válido', valid(1));
  now += 2000; toasts.length = 0;
  sk.hp = 13; sk.diedAt = null;
  res = Combat.attack(1, sk, { rng: seq(nat(18), 0.5) });
  check('desarmado, ele ainda ataca (soco)', res.ok === true && CombatRules.profile(m(1)).unarmed === true, JSON.stringify(res));
  const w = PI.wearWeapon(0, 'left', 1);
  eq('a mão vazia ou o escudo não têm durabilidade', w.ok, false);
  hands(0).right = { id: 'greatsword', durability: 13 }; PartyState.touch();
  const lowRes = PI.wearWeapon(0, 'right', 1);   // 13 -> 12 = 20% de 60: cruzou
  eq('aviso de arma muito gasta ao cruzar 20% do máximo', [lowRes.low, lowRes.broken, lowRes.durability], [true, false, 12]);
  eq('depois disso não avisa de novo', PI.wearWeapon(0, 'right', 1).low, false);

  // --- Fileira de trás, por clique e por botão
  await fresh();
  const f0 = spawn('goblin', 1, { slot: 0 }), b2 = spawn('goblin', 1, { slot: 2 });
  res = Combat.attack(0, b2, { rng: seq(nat(15)) });
  check('clicar num inimigo da fileira de trás com arma corpo a corpo: recusa, avisa o motivo, não gasta o golpe', res.ok === false && res.reason === 'back_row' && toasts[0].m.includes('atrás dos outros') && Combat.isReady(m(0)));
  eq('o botão (sem alvo) escolhe o da FRENTE', Combat.defaultTarget(m(0)).id, f0.id);
  Enemies.setTarget(b2);
  eq('alvo escolhido fora de alcance é ignorado pelo botão', Combat.defaultTarget(m(0)).id, f0.id);
  hands(0).right = 'shortbow'; m(0).character.progress.inventory.push({ id: 'arrow', count: 5 }); PartyState.touch();
  check('com arco, o mesmo inimigo de trás é atingido', Combat.attack(0, b2, { rng: seq(nat(20), 0.99, 0.99) }).ok === true);
  Enemies.setTarget(null);
  // alvo escolhido ao alcance é respeitado
  await fresh();
  const a1 = spawn('goblin', 1, { slot: 0 }), a2 = spawn('goblin', 1, { slot: 1 });
  Enemies.setTarget(a2);
  eq('com alvo ao alcance, o botão ataca o alvo', Combat.defaultTarget(m(0)).id, a2.id);
  res = Combat.attack(0, null, { rng: seq(nat(1)) });
  check('Combat.attack sem alvo usa o padrão (o escolhido)', res.ok && res.enemyId === a2.id);

  // --- Sem inimigos, longe, fora da linha
  await fresh();
  eq('sem inimigos: aviso', [Combat.attack(0).reason, toasts[0].m], ['no_enemy', 'Não há inimigo à vista para atacar.']);
  spawn('goblin', 3);
  res = Combat.attack(0); 
  check('inimigo a 3 casas e arma corpo a corpo: longe demais, com o motivo', res.ok === false && /longe demais/.test(toasts[toasts.length - 1].m));
  hands(0).right = 'longbow'; hands(0).left = null; m(0).character.progress.inventory.push({ id: 'arrow', count: 5 }); PartyState.touch();
  check('com arco longo, o de 3 casas é atingido', Combat.attack(0, null, { rng: seq(nat(20), 0.99) }).ok === true);
  await fresh();
  Enemies.create('goblin', 7, 10);
  res = Combat.attack(0);
  check('inimigo fora da linha à frente: pede para se virar', res.reason === 'not_in_line' && /vire-se/.test(toasts[0].m), toasts[0] && toasts[0].m);


  // --- Retaguarda da equipe: só ataca com arma de alcance
  await fresh(); meleeBack(2); meleeBack(3);
  const gb = spawn('goblin', 1, { slot: 0 });
  eq('posições 0 e 1 são a frente; 2 e 3, a retaguarda', [0, 1, 2, 3].map(i => CombatRules.canStrike({ ranged: false, magic: false }, i)), [true, true, false, false]);
  res = Combat.attack(2, gb, { rng: seq(nat(15), 0.5) });
  check('Sylvar (retaguarda) com espada curta: recusa, avisa, não ataca nem gasta o golpe', res.ok === false && res.reason === 'party_back' && gb.hp === 7 && toasts[0].m.includes('fileira de trás') && Combat.isReady(m(2)) && fxPlayed.length === 0, toasts[0] && toasts[0].m);
  res = Combat.attack(3, gb, { rng: seq(nat(15), 0.5) });
  eq('Aelindra (retaguarda) com bordão também não alcança', res.reason, 'party_back');
  hands(3).right = null; PartyState.touch();
  eq('desarmada (soco) na retaguarda: também recusa', Combat.attack(3, gb).reason, 'party_back');
  check('o botão da retaguarda recusa do mesmo jeito (sem alvo)', Combat.attack(2).reason === 'party_back');
  eq('a frente continua atacando', Combat.attack(0, gb, { rng: seq(nat(1)) }).ok, true);
  // com arma de alcance a retaguarda ataca (e gasta munição)
  await fresh();
  const gc = spawn('goblin', 2, { slot: 0 });
  hands(2).right = 'shortbow'; hands(2).left = null; m(2).character.progress.inventory.push({ id: 'arrow', count: 3 }); PartyState.touch();
  res = Combat.attack(2, gc, { rng: seq(nat(10), 0.5) });
  check('Sylvar com arco curto, na retaguarda, atira a 2 casas', res.ok === true && res.ammoLeft === 2, JSON.stringify(res));

  // --- Munição
  await fresh();
  const ar = ItemCatalog.get('arrow'), bo = ItemCatalog.get('bolt'), sb = ItemCatalog.get('sling_bullet');
  check('flecha, virote e projétil: empilham até 20 num só slot, como as moedas', [ar, bo, sb].every(i => i.type === 'ammo' && i.stackable && i.maxStack === 20 && i.slot === 'bag'));
  eq('cada arma de disparo aponta a sua munição', ['shortbow', 'longbow', 'light_crossbow', 'hand_crossbow', 'sling', 'dagger', 'dart'].map(i => ItemCatalog.get(i).ammoType), ['arrow', 'arrow', 'bolt', 'bolt', 'sling_bullet', null, null]);
  const gd = spawn('skeleton', 1);
  hands(0).right = 'shortbow'; hands(0).left = null; PartyState.touch();
  eq('sem munição: não atira, avisa, não gasta o golpe', [Combat.attack(0, gd).reason, Combat.isReady(m(0)), toasts[toasts.length - 1].m.includes('sem munição') && toasts[toasts.length - 1].m.includes('Arco curto')], ['no_ammo', true, true]);
  eq('contagem da aljava vazia', PI.ammoCount(0, 'arrow'), 0);
  m(0).character.progress.inventory.push({ id: 'bolt', count: 9 }); PartyState.touch();
  eq('virotes não servem para arco', Combat.attack(0, gd).reason, 'no_ammo');
  m(0).character.progress.inventory.push({ id: 'arrow', count: 2 }); PartyState.touch();
  res = Combat.attack(0, gd, { rng: seq(nat(1)) });
  check('errar também gasta a flecha (2 -> 1)', res.ok && !res.hit && res.ammoLeft === 1 && PI.ammoCount(0, 'arrow') === 1);
  now += 2000; toasts.length = 0;
  res = Combat.attack(0, gd, { rng: seq(nat(1)) });
  check('última flecha: some da bolsa (nada de pilha vazia) e avisa', res.ammoLeft === 0 && !m(0).character.progress.inventory.some(r => (r.id || r) === 'arrow') && toasts.some(t => t.m.includes('última munição')) && toasts.every(t => !/\d/.test(t.m)), toasts.map(t => t.m).join(' | '));
  now += 2000;
  check('a pilha de virotes não foi tocada', PI.ammoCount(0, 'bolt') === 9);
  hands(0).right = 'light_crossbow'; PartyState.touch();
  res = Combat.attack(0, gd, { rng: seq(nat(1)) });
  check('besta leve gasta virote', res.ok && res.ammoLeft === 8 && PI.ammoCount(0, 'bolt') === 8);
  now += 2000;
  hands(0).right = 'sling'; PartyState.touch();
  eq('funda sem projétil: recusa', Combat.attack(0, gd).reason, 'no_ammo');
  hands(0).right = 'dart'; PartyState.touch();
  check('dardo e armas de arremesso não gastam munição', Combat.attack(0, gd, { rng: seq(nat(1)) }).ok === true);
  hands(0).right = 'mace'; PartyState.touch(); now += 2000;
  const bagBefore = JSON.stringify(m(0).character.progress.inventory);
  Combat.attack(0, gd, { rng: seq(nat(1)) });
  check('arma corpo a corpo não mexe na bolsa', JSON.stringify(m(0).character.progress.inventory) === bagBefore);
  // pilhas e contagem
  await fresh();
  const bg = m(1).character.progress.inventory; bg.length = 0;
  bg.push({ id: 'arrow', count: 5 }, { id: 'arrow', count: 2 }); PartyState.touch();
  eq('ammoCount soma as pilhas', PI.ammoCount(1, 'arrow'), 7);
  PI.spendAmmo(1, 'arrow');
  eq('gasta primeiro a pilha MENOR (para liberar slot)', bg.map(r => r.count), [5, 1]);
  PI.spendAmmo(1, 'arrow');
  eq('pilha de 1 some ao gastar', bg, [{ id: 'arrow', count: 5 }]);
  eq('sem munição do tipo: spendAmmo recusa', [PI.spendAmmo(1, 'bolt').ok, PI.spendAmmo(1, 'bolt').reason], [false, 'no_ammo']);
  // achar flechas soltas no chão: cada uma empilha na pilha existente (um slot só)
  await fresh();
  m(0).character.progress.inventory.length = 0; PartyState.touch();
  PartyState.select && PartyState.select(0);
  for (let i = 0; i < 7; i++) PI.receive('arrow');
  eq('7 flechas soltas viram UMA pilha de 7 num slot', m(0).character.progress.inventory, [{ id: 'arrow', count: 7 }]);
  for (let i = 0; i < 14; i++) PI.receive('arrow');
  eq('a pilha enche em 20 e a 21ª abre outra', m(0).character.progress.inventory.map(r => (typeof r === 'string' ? 1 : r.count)), [20, 1]);
  check('pegar munição não ocupa slot a mais (7 flechas + 5 virotes = 2 slots)', (() => { m(1).character.progress.inventory.length = 0; PartyState.touch(); PartyState.select(1); for (let i = 0; i < 7; i++) PI.receive('arrow'); for (let i = 0; i < 5; i++) PI.receive('bolt'); return m(1).character.progress.inventory.length === 2; })());
  eq('transferência leva a pilha de flechas inteira', (() => { PI.transfer(1, 0, 0); return [PI.ammoCount(1, 'arrow'), PI.ammoCount(0, 'arrow')]; })(), [0, 28]);
  check('personagem continua válido no esquema com munição', valid(0) && valid(1));

  // --- Os arquivos reais: os dois jeitos de atacar estão ligados
  const hit = fs.readFileSync(path.join(root, 'render', 'hitboxes.js'), 'utf8');
  check('clicar no inimigo na tela: o personagem SELECIONADO ataca (em combate, o da vez)', /hit\.type === 'enemy'[\s\S]*Combat\.attack\(\(typeof Turns !== 'undefined' && Turns\.activeIndex\(\) !== null\) \? Turns\.activeIndex\(\) : PartyState\.getSelectedIndex\(\), hit\.enemyObj\)/.test(hit));
  check('o inimigo tem prioridade de clique (como chaves e itens)', /item\.type === 'enemy'/.test(hit));
  const hud = read('party/party-hud.js');
  check('o cartão tem o botão ⚔, que ataca com aquele personagem', /party-attack-btn/.test(hud) && /Combat\.attack\(index\)/.test(hud));
  const css = fs.readFileSync(path.join(base, 'css', 'party.css'), 'utf8');
  check('o botão ⚔ só aparece em combate', /\.party-attack-btn\s*\{[^}]*display:\s*none/.test(css) && /\.in-combat \.party-attack-btn\s*\{\s*display:\s*block/.test(css));
  const fp = read('render/enemies.js');
  check('o desenho tem barra de vida, marca do alvo, piscar ao ferir e a queda', ['Enemies.getTarget() === enemy', 'isHurt', 'dyingProgress', "type: 'enemy'"].every(k => fp.includes(k)));
  check('a barra de vida não escreve números (o único texto desenhado é o ícone de estado)', (fp.match(/fillText/g) || []).length === 1 && /fillText\(icons\.join/.test(fp));
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  check('index.html carrega combat-rules.js e combat.js', html.includes('js/combat/combat-rules.js') && html.includes('js/combat/combat.js'));

  console.log('\nTestes do ataque (etapa 2) aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) { console.log('\nFALHAS:'); failures.forEach(f => console.log(' - ' + f)); process.exit(1); }
})();
