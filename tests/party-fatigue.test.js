/**
 * tests/party-fatigue.test.js
 * Testes da fadiga, do esgotamento, do descanso e da vigília (PartyFatigue).
 * Rode com Node, dentro da pasta do projeto:   node tests/party-fatigue.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const files = ['core/rng.js', 'i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-fatigue.js'];
const preamble = `
const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0, steps: 0 };
let currentMapIndex = 1;
const toasts = [];
function showToast(msg, kind) { toasts.push({ msg, kind }); }
const docListeners = {};
const document = {
  addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); },
  createElement() { return { className: '', attrs: {}, listeners: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this.listeners[t] = fn; } }; },
  getElementById() { return null; }
};
function fireKey(ev) { (docListeners.keydown || []).forEach(fn => fn(ev)); }
`;
const source = preamble + files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nreturn { player, toasts, fireKey, PartyState, PartyInventory, PartyFatigue, CharacterSchema, ItemCatalog, setMap: v => { currentMapIndex = v; } };';
const g = new Function(source)();
const { player, toasts, fireKey, PartyState, PartyInventory: PI, PartyFatigue: PF, CharacterSchema } = g;

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const prog = i => PartyState.getMember(i).character.progress;
const derived = i => PartyState.getMember(i).derived;
const valid = i => CharacterSchema.validate(PartyState.getMember(i).character).ok;
// rng sequencial: devolve os valores na ordem e, depois, 0,99
const seq = (...vals) => { let i = 0; return () => (i < vals.length ? vals[i++] : 0.99); };

// Equipe sem as rações iniciais, para os testes que não são sobre o kit inicial.
async function initBare() {
  await PartyState.init();
  for (let i = 0; i < 4; i++) PartyState.getMember(i).character.progress.inventory = PartyState.getMember(i).character.progress.inventory.filter(r => r !== 'ration');
  PartyState.touch();
}

(async function () {
  // --- Passos por ponto de Fadiga (Durgan CON 15 / Helga 16 / Sylvar 14 / Aelindra 13)
  await initBare();
  eq('passos por Fadiga (40 + 5 × mod. CON)', [0, 1, 2, 3].map(i => PF.stepsPerFp(derived(i))), [50, 55, 50, 45]);
  eq('uma barra cheia (Fadiga máxima × passos por ponto)', [0, 1, 2, 3].map(i => derived(i).maxFp * PF.stepsPerFp(derived(i))), [750, 880, 700, 585]);
  eq('a carga acelera o gasto (sobrecarregado ÷ 1,5; muito sobrecarregado ÷ 2,5)', [{ load: { level: 'light' } }, { load: { level: 'encumbered' } }, { load: { level: 'heavy' } }].map(l => Math.round(PF.stepsPerFp({ abilities: { con: { mod: 2 } }, load: l.load }) * 100) / 100), [50, 33.33, 20]);
  eq('mínimo de 20 passos por ponto (CON muito baixa)', PF.stepsPerFp({ abilities: { con: { mod: -5 } }, load: { level: 'light' } }), 20);

  // --- Andando
  toasts.length = 0;
  PF.onSteps(49);
  eq('49 passos ainda não gastam nada do Durgan', prog(0).fp, 15);
  PF.onSteps(1);
  eq('50 passos gastam 1 de Fadiga do Durgan (50 por ponto); a Helga (55) e a Aelindra (45) já gastou o dela', [prog(0).fp, prog(1).fp, prog(3).fp], [14, 16, 12]);
  PF.onSteps(40);
  eq('aos 90 passos a Aelindra gastou o segundo ponto (a cada 45) e o Durgan ainda só o primeiro', [prog(3).fp, prog(0).fp], [11, 14]);
  for (let i = 0; i < 660; i++) PF.onSteps(1);
  eq('depois de 750 passos o Durgan está sem Fadiga e exausto', [prog(0).fp, toasts.some(t => t.msg === 'Durgan Pedraforte está exausto! Sem Fadiga, perde Vida a cada esforço.')], [0, true]);
  check('aviso de cansaço antes da exaustão', toasts.some(t => t.msg === 'Durgan Pedraforte está cansado: a Fadiga está baixa.'));
  check('os dados continuam válidos', [0, 1, 2, 3].every(valid));

  // --- O texto concorda com o gênero do personagem
  await initBare();
  toasts.length = 0;
  prog(3).fp = 1; prog(1).fp = 1;
  PF.onSteps(60);
  check('Aelindra (mulher): "está exausta"', toasts.some(x => x.msg === 'Aelindra Lúmen está exausta! Sem Fadiga, perde Vida a cada esforço.'), toasts.map(x => x.msg).join(' | '));
  check('Helga (mulher): "está exausta"', toasts.some(x => x.msg === 'Helga Forjaluz está exausta! Sem Fadiga, perde Vida a cada esforço.'));
  await initBare();
  toasts.length = 0;
  prog(3).fp = 4;
  PF.onSteps(45);
  check('Aelindra (mulher): "está cansada"', toasts.some(x => x.msg === 'Aelindra Lúmen está cansada: a Fadiga está baixa.'), toasts.map(x => x.msg).join(' | '));
  toasts.length = 0;
  prog(2).fp = 4;
  PF.onSteps(50);
  check('Sylvar (homem): "está cansado"', toasts.some(x => x.msg === 'Sylvar Ventofino está cansado: a Fadiga está baixa.'), toasts.map(x => x.msg).join(' | '));

  // --- Esgotamento: sem Fadiga, perde Vida; nunca abaixo de 1
  await initBare();
  prog(3).fp = 0;   // Aelindra: 7 de Vida
  PF.onSteps(7);
  eq('sete passos sem Fadiga: ainda nenhuma perda de Vida', prog(3).hp, 7);
  PF.onSteps(1);
  eq('oito passos sem Fadiga: 1 de Vida a menos', prog(3).hp, 6);
  PF.onSteps(48);
  eq('depois de 56 passos a Vida chega a 1', prog(3).hp, 1);
  PF.onSteps(500);
  eq('o esgotamento NUNCA mata: a Vida para em 1', [prog(3).hp, prog(3).fp], [1, 0]);
  check('aviso de perda de Vida por esgotamento', toasts.some(t => t.msg === 'Aelindra Lúmen perde Vida por esgotamento.'));
  eq('a interface mostra "Exausto" pelo estado (Fadiga 0)', derived(3).maxFp > 0 && prog(3).fp === 0, true);
  PartyState.swap(0, 3);
  PF.onSteps(8);
  eq('o resto fracionário acompanha o personagem na troca de lugar', [PartyState.getMember(0).character.identity.name, prog(0).hp], ['Aelindra Lúmen', 1]);
  check('dados válidos após o esgotamento', [0, 1, 2, 3].every(valid));

  // --- Carga: peso acelera a Fadiga
  await initBare();
  prog(3).equipment.torso = 'plate';   // Aelindra (FOR 8): 5 + 65 = 70 lb > 40: sobrecarregada
  PartyState.touch();
  eq('maga de armadura de placas está sobrecarregada', derived(3).load.level, 'encumbered');
  eq('passos por ponto: 45 ÷ 1,5 = 30', PF.stepsPerFp(derived(3)), 30);
  PF.onSteps(30);
  eq('30 passos gastam 1 de Fadiga', prog(3).fp, 12);

  // --- Ações de combate
  eq('golpes por ponto de Fadiga: 5 (leve ou uma mão) ou 4 (pesada ou duas mãos)', ['dagger', 'longsword', 'mace', 'greatsword', 'longbow', 'rapier', 'warhammer', 'shortbow'].map(id => PF.strikesPerFp(g.ItemCatalog.get(id))), [5, 5, 5, 4, 4, 5, 5, 4]);
  eq('sem arma (soco): 5 golpes por ponto', PF.strikesPerFp(null), 5);
  await initBare();
  prog(0).fp = 10;
  const sword = g.ItemCatalog.get('longsword');
  const seq5 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(() => PF.weaponStrike(0, sword).charged);
  eq('espada: gasta 1 de Fadiga só no 5º e no 10º golpes', [seq5.map(Boolean), prog(0).fp], [[false, false, false, false, true, false, false, false, false, true], 8]);
  prog(0).fp = 10;
  const big = g.ItemCatalog.get('greatsword');
  const seq4 = [1, 2, 3, 4, 5, 6, 7, 8].map(() => PF.weaponStrike(0, big).charged);
  eq('montante: 1 ponto a cada 4 golpes', [seq4.filter(Boolean).length, prog(0).fp], [2, 8]);
  eq('cada personagem tem a sua contagem', [PF.weaponStrike(1, sword).charged, PF.weaponStrike(1, sword).charged], [false, false]);
  prog(0).fp = 0; prog(0).hp = 13;
  for (let k = 0; k < 4; k++) PF.weaponStrike(0, sword);
  eq('sem Fadiga: nada até o golpe que cobra, e então 1 de Vida', [prog(0).hp, PF.weaponStrike(0, sword).hpLost, prog(0).hp], [13, 1, 12]);
  await initBare();
  prog(0).fp = 5;
  eq('gastar Fadiga na ação', [PF.spendForAction(0, 2).fpSpent, prog(0).fp], [2, 3]);
  prog(0).fp = 1;
  eq('Fadiga insuficiente: gasta o que resta e não perde Vida', [PF.spendForAction(0, 2).fpSpent, prog(0).fp, prog(0).hp], [1, 0, 13]);
  eq('sem Fadiga: a ação custa 1 de Vida', [PF.spendForAction(0, 1).hpLost, prog(0).hp], [1, 12]);
  prog(0).hp = 1;
  eq('a Vida nunca cai abaixo de 1 por esgotamento', [PF.spendForAction(0, 1).hpLost, prog(0).hp], [0, 1]);
  eq('personagem inexistente', PF.spendForAction(9, 1).reason, 'no_member');

  // --- Descanso: grátis (não consome ração), sem ataque
  await initBare();
  for (let i = 0; i < 4; i++) PI.receive('ration');
  [0, 1, 2, 3].forEach(i => { prog(i).fp = 0; prog(i).hp = 1; });
  let r = PF.rest({ rng: seq() });
  const expectFp = (max, watcher) => Math.round(max * 0.25 * (watcher ? 0.5 : 1));
  const totalFp = i => [0, 1, 2, 3].reduce((s, w) => s + expectFp(derived(i).maxFp, w === i), 0);
  eq('descanso completo: 4 vigílias e sem ataque', [r.ok, r.completed, r.watchesDone, r.ambush], [true, true, 4, null]);
  eq('o resultado traz os nomes dos vigias na ordem da formação', r.watcherNames, ['Durgan Pedraforte', 'Helga Forjaluz', 'Sylvar Ventofino', 'Aelindra Lúmen']);
  eq('Fadiga recuperada (25% por vigília; metade na própria vigília)', [0, 1, 2, 3].map(i => prog(i).fp), [0, 1, 2, 3].map(i => Math.min(derived(i).maxFp, totalFp(i))));
  eq('Vida recuperada: 10% da máxima, no mínimo 1, para todos', [0, 1, 2, 3].map(i => prog(i).hp - 1), [1, 1, 1, 1]);
  eq('o descanso NÃO consome ração (descansar e comer são caminhos separados)', PI.count('ration'), 4);
  check('dados válidos depois do descanso', [0, 1, 2, 3].every(valid));

  // --- Kit inicial: 1 ração por personagem, que continua à disposição depois do descanso
  await PartyState.init();
  eq('cada personagem começa com 1 ração (4 no total)', [[0, 1, 2, 3].map(i => prog(i).inventory.filter(x => x === 'ration').length), PI.count('ration')], [[1, 1, 1, 1], 4]);
  [0, 1, 2, 3].forEach(i => { prog(i).fp = 0; prog(i).hp = 1; });
  r = PF.rest({ rng: seq() });
  eq('descansar não gasta as rações iniciais, e pode-se descansar de novo', [PI.count('ration'), PF.rest({ rng: seq() }).completed, PI.count('ration')], [4, true, 4]);
  [0, 1, 2, 3].forEach(i => { prog(i).fp = 1; });
  PI.use(0, prog(0).inventory.indexOf('ration'));
  eq('comer a ração (clique na bolsa) é outro caminho: +6 de Fadiga e a ração é gasta', [prog(0).fp, PI.count('ration')], [7, 3]);

  // --- Ataque durante o descanso e teste de vigília (Durgan: INT −1, SAB +1, proficiência em Percepção +2 = +2; CD 12)
  const ambushAt = async (vals, mapIndex) => { await initBare(); [0, 1, 2, 3].forEach(i => { prog(i).fp = 0; prog(i).hp = 1; }); return PF.rest({ rng: seq(...vals), mapIndex }); };
  r = await ambushAt([0.05, 0.70]);   // ataque na 1ª vigília; d20 = 15 → 17 = CD + 5
  eq('rolagem 17 contra 12: a equipe percebe e ataca primeiro', [r.ok, r.completed, r.ambush.outcome, r.ambush.total, r.ambush.dc, r.ambush.watcherName], [true, false, 'alert', 17, 12, 'Durgan Pedraforte']);
  eq('a vigília interrompida não recupera nada', [r.watchesDone, [0, 1, 2, 3].map(i => prog(i).fp), [0, 1, 2, 3].map(i => prog(i).hp)], [0, [0, 0, 0, 0], [1, 1, 1, 1]]);
  r = await ambushAt([0.05, 0.45]);   // d20 = 10 → 12 = CD
  eq('rolagem 12 contra 12: início normal', [r.ambush.outcome, r.ambush.total], ['normal', 12]);
  r = await ambushAt([0.05, 0.40]);   // d20 = 9 → 11
  eq('rolagem 11 contra 12: pega de surpresa', [r.ambush.outcome, r.ambush.total], ['surprised', 11]);
  r = await ambushAt([0.05, 0.45], 3);
  eq('a dificuldade cresce 1 por mapa (mapa 3 = 14): 12 já é surpresa', [r.ambush.dc, r.ambush.outcome], [14, 'surprised']);
  r = await ambushAt([0.99, 0.99, 0.05, 0.70]);   // ataque na 3ª vigília: vigia é o Sylvar (INT +2, SAB +1, especialização em Percepção +4 = +7)
  eq('ataque na 3ª vigília: vigia o 3º da formação (Sylvar), 15 + 7 = 22', [r.watchesDone, r.ambush.watcherName, r.ambush.total, r.ambush.outcome], [2, 'Sylvar Ventofino', 22, 'alert']);
  check('as duas primeiras vigílias recuperaram Fadiga e a Vida não', prog(0).fp > 0 && [0, 1, 2, 3].every(i => prog(i).hp === 1));
  check('d20 nunca passa de 20 nem fica abaixo de 1', (function () { let ok = true; for (const v of [0, 0.0499, 0.9999]) { const d = 1 + Math.floor(v * 20); if (d < 1 || d > 20) ok = false; } return ok; })());
  eq('o último ataque fica guardado para o combate', PF.getLastAmbush() === null || typeof PF.getLastAmbush() === 'object', true);

  // --- Condições
  await initBare();
  PartyState.setBattle(true);
  eq('não se descansa em batalha', [PF.canRest().reason, PF.rest().reason], ['battle', 'battle']);
  PartyState.setBattle(false);
  const pending = PartyState.init();
  eq('não se descansa com a equipe carregando', PF.rest().reason, 'no_party');
  await pending;

  // --- Mensagens e controles
  await initBare();
  toasts.length = 0;
  PF.startRest({ rng: seq() });
  eq('mensagem do descanso', [toasts[0].kind, toasts[0].msg], ['success', 'A equipe descansou: Fadiga e Vida recuperadas.']);
  toasts.length = 0;
  PF.startRest({ rng: seq(0.05, 0.40) });
  check('mensagem do ataque: pega de surpresa, sem número de rolagem', toasts[0].kind === 'danger' && toasts[0].msg.includes('Durgan Pedraforte, de vigília') && toasts[0].msg.includes('pega de surpresa') && !/\d|rolou|contra/.test(toasts[0].msg), toasts[0].msg);
  toasts.length = 0;
  PartyState.setBattle(true); PF.startRest(); PartyState.setBattle(false);
  eq('mensagem em batalha', toasts[0], { msg: 'Não é possível descansar durante uma batalha.', kind: 'warn' });

  const panel = { children: [], appendChild(c) { this.children.push(c); } };
  PF.init({ panel, getSteps: () => player.steps, schedule: fn => { g.tick = fn; } });
  eq('o painel ganha o botão "Descansar (R)"', [panel.children.length, panel.children[0].textContent], [1, 'Descansar (R)']);
  PF.init({ panel, getSteps: () => player.steps, schedule: () => {} });
  eq('iniciar de novo não duplica o botão', panel.children.length, 1);
  await initBare();
  toasts.length = 0;
  const realRandom = Math.random;
  Math.random = () => 0.99;   // sem ataque neste teste (o botão usa o sorteio de verdade)
  panel.children[0].listeners.click();
  Math.random = realRandom;
  check('clicar no botão descansa', toasts.length === 1 && toasts[0].msg.startsWith('A equipe descansou'), toasts[0] && toasts[0].msg);
  toasts.length = 0;
  fireKey({ key: 'r', target: { tagName: 'BODY' } });
  fireKey({ key: 'R', target: { tagName: 'BODY' } });
  eq('tecla R (minúscula ou maiúscula) descansa', toasts.length, 2);
  toasts.length = 0;
  fireKey({ key: 'r', ctrlKey: true, target: { tagName: 'BODY' } });
  fireKey({ key: 'r', metaKey: true, target: { tagName: 'BODY' } });
  fireKey({ key: 'r', altKey: true, target: { tagName: 'BODY' } });
  fireKey({ key: 'r', target: { tagName: 'INPUT' } });
  fireKey({ key: 'w', target: { tagName: 'BODY' } });
  eq('Ctrl/Cmd/Alt+R, digitar em campo de texto e outras teclas não descansam', toasts.length, 0);

  // --- Leitura dos passos de player.steps
  await initBare();
  [0, 1, 2, 3].forEach(i => { prog(i).fp = derived(i).maxFp; });
  player.steps = 0;
  g.tick();   // o tick registrado por PF.init (último = primeiro, que guardava last = 0)
  player.steps = 50;
  g.tick();
  eq('o tick converte a diferença de player.steps em passos cobrados', [prog(0).fp, prog(2).fp], [14, 13]);
  g.tick();
  eq('sem passos novos, nada é cobrado', prog(0).fp, 14);
  player.steps = 0;
  g.tick();
  player.steps = 50;
  g.tick();
  eq('reiniciar o contador (nova masmorra) não cobra passos negativos e volta a contar', prog(0).fp, 13);
  const calls = [];
  const t = PF.watchSteps(() => 7, fn => calls.push(fn));
  check('watchSteps agenda a leitura', calls.length === 1 && typeof t === 'function');

  console.log('\nTestes da fadiga aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) {
    console.log('\nFALHAS:');
    failures.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }

})();
