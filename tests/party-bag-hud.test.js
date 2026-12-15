/**
 * tests/party-bag-hud.test.js
 * Testes da janela de inventário (PartyBagHud) com um DOM simulado: bolsa do personagem selecionado, título, itens, cliques.
 * Rode com Node, dentro da pasta do projeto:   node tests/party-bag-hud.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const files = ['core/rng.js', 'i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js', 'party/party-bag-hud.js'];

const preamble = `
class El {
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ''; this._text = ''; this.attrs = {}; this.listeners = {}; this.parent = null; this.alt = ''; this.src = ''; }
  set innerHTML(v) { throw new Error('innerHTML é proibido na janela de bolsa'); }
  get innerHTML() { throw new Error('innerHTML é proibido na janela de bolsa'); }
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { this.children.push(c); c.parent = this; return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parent = null; return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  fire(t, ev) { (this.listeners[t] || []).forEach(fn => fn(ev)); }
  find(pred, out = []) { if (pred(this)) out.push(this); this.children.forEach(c => c.find(pred, out)); return out; }
}
const document = { createElement: tag => new El(tag), getElementById: () => null };
let isEnchantedMapOpen = false;
let isMapBurning = false;
let mapToggles = 0;
function toggleEnchantedMapView() { mapToggles++; }
const toasts = [];
function showToast(msg, kind) { toasts.push({ msg, kind }); }
const player = { keys: { iron: false, gold: false }, hasEnchantedMap: false, coins: 0 };
`;
const source = preamble + files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  `\nreturn { El, PartyState, PartyInventory, PartyBagHud, toasts,
    setMapOpen: v => { isEnchantedMapOpen = v; }, setBurning: v => { isMapBurning = v; }, mapToggles: () => mapToggles };`;
const env = new Function(source)();
const { El, PartyState, PartyInventory: PI, PartyBagHud, toasts } = env;

// As bolsas iniciais agora trazem arco/besta e munição; estes testes, que miram em outras coisas, começam sem elas.
function stripShooting() { for (let i = 0; i < 4; i++) { const m = PartyState.getMember(i); if (!m) continue; const b = m.character.progress.inventory; for (let k = b.length - 1; k >= 0; k--) if (['longbow', 'shortbow', 'light_crossbow', 'arrow', 'bolt'].includes(typeof b[k] === 'string' ? b[k] : b[k].id)) b.splice(k, 1); } }

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const byClass = (node, cls) => node.find(n => (' ' + n.className + ' ').includes(' ' + cls + ' '));
const bagIds = i => PartyState.getMember(i).character.progress.inventory.map(r => (typeof r === 'string' ? r : r.id));

// Equipe sem as rações iniciais, para os testes da janela que não são sobre ração.
async function initBare() {
  await PartyState.init(); stripShooting();
  for (let i = 0; i < 4; i++) PartyState.getMember(i).character.progress.inventory = PartyState.getMember(i).character.progress.inventory.filter(r => r !== 'ration');
  PartyState.touch();
}

(async function () {
  const grid = new El('div'), count = new El('span'), title = new El('span');
  title.textContent = 'Inventário';
  check('init encontra a grade', PartyBagHud.init({ grid, count, title }) === true);
  eq('antes de a equipe carregar: título simples e 20 slots vazios', [title.textContent, count.textContent, grid.children.length], ['Inventário', '0 / 20', 20]);
  await initBare();

  const slots = () => grid.children;
  eq('selecionado (Durgan): título com o nome', title.textContent, 'Inventário | Durgan Pedraforte');
  eq('Durgan: bolsa vazia, 20 slots', [count.textContent, slots().length, byClass(grid, 'filled').length], ['0 / 20', 20, 0]);
  eq('slots numerados de 1 a 20', slots().map(s => byClass(s, 'inv-slot-index')[0].textContent), Array.from({ length: 20 }, (_, i) => String(i + 1)));

  PartyState.select(1);
  eq('trocar a seleção mostra a bolsa de outro personagem (Helga)', [title.textContent, count.textContent], ['Inventário | Helga Forjaluz', '1 / 20']);
  let first = slots()[0];
  eq('Helga: a poção aparece no slot 1', [first.attrs.title, byClass(first, 'pixel-icon')[0].src], ['Poção de Cura — clique para beber', 'assets/items/potion_healing.png']);
  PartyState.select(3);
  eq('Aelindra: o bordão (a besta leve já está na mão)', [title.textContent, slots()[0].attrs.title], ['Inventário | Aelindra Lúmen', 'Bordão — clique para segurar']);
  PartyState.select(0);

  // Chaves, Mapa e moedas entram na bolsa do selecionado e a janela se atualiza sozinha
  PI.receive('key_iron');
  PI.receive('enchanted_map');
  eq('chave e Mapa no Durgan', [count.textContent, slots()[0].attrs.title, slots()[1].attrs.title.startsWith('Mapa Encantado')], ['2 / 20', 'Chave de Ferro', true]);
  const keyIcon = byClass(slots()[0], 'inv-slot').length ? null : byClass(slots()[0], 'filled-key');
  check('chave é um slot de bolsa com a arte da chave (sem suavização desligada)', slots()[0].className.includes('filled-key') && byClass(slots()[0], 'pixel-icon').length === 0);
  eq('arte da chave', slots()[0].children[0].src, 'assets/keys/iron.png');
  slots()[1].fire('click');
  eq('clicar no Mapa abre/fecha o mapa', env.mapToggles(), 1);
  env.setMapOpen(true); PartyBagHud.render();
  check('Mapa aberto fica destacado', slots()[1].className.includes('active-map-slot'));
  eq('título do Mapa aberto', slots()[1].attrs.title.endsWith('fechar o mapa'), true);
  env.setMapOpen(false); env.setBurning(true); PartyBagHud.render();
  check('Mapa queimando mostra o fogo', slots()[1].className.includes('burning-map-slot') && byClass(slots()[1], 'map-fire-fx').length === 1);
  env.setBurning(false); PartyBagHud.render();

  PI.receiveCoin(); PI.receiveCoin(4);
  const coinSlot = slots()[2];
  eq('moedas em uma pilha no slot 3, com a quantidade', [coinSlot.attrs.title, byClass(coinSlot, 'inv-slot-count')[0].textContent, byClass(coinSlot, 'pixel-icon')[0].src], ['Dobrão de Ouro: 5 (máximo 99)', '5', 'assets/objects/coin_icon.png']);
  PI.receiveCoin(94);
  check('pilha cheia ganha destaque', slots()[2].className.includes('at-max'));
  PartyState.select(2);
  eq('outra bolsa não mostra as moedas do portador', [byClass(grid, 'filled-coin').length, count.textContent], [0, '3 / 20']);
  PartyState.select(0);
  eq('voltando ao Durgan, as moedas continuam lá', byClass(grid, 'filled-coin').length, 1);

  // Trocar de arma clicando na bolsa
  PartyState.select(2);
  PI.receive('longsword');
  const at = bagIds(2).indexOf('longsword');
  toasts.length = 0;
  slots()[at].fire('click');
  const sylvar = PartyState.getMember(2).character.progress;
  eq('clicar na espada longa: vai para a mão direita; o arco curto ocupa o lugar na bolsa', [sylvar.hands.right, bagIds(2)[at]], ['longsword', 'shortbow']);
  eq('aviso da troca', toasts[0], { msg: 'Sylvar Ventofino agora segura: Espada longa.', kind: 'info' });
  check('a janela mostra o arco curto no mesmo slot', slots()[at].attrs.title.startsWith('Arco curto'));
  const potionTest = PartyState.getMember(1);
  PartyState.select(1);
  toasts.length = 0;
  slots()[0].fire('click');
  eq('poção com Vida cheia: avisa e não gasta', [toasts[0] && toasts[0].msg, PartyState.getMember(1).character.progress.inventory.length], ['Helga Forjaluz está com a Vida cheia: guarde Poção de Cura para depois.', 1]);
  check('a dica da poção diz para beber', slots()[0].attrs.title === 'Poção de Cura — clique para beber' && slots()[0].className.includes('usable'), slots()[0].attrs.title);
  PartyState.getMember(1).character.progress.hp = 1;
  toasts.length = 0;
  slots()[0].fire('click');
  const healed = PartyState.getMember(1).character.progress.hp - 1;
  check('clicar na poção cura de 4 a 10, avisa e a poção some da bolsa', healed >= 4 && healed <= 10 && toasts[0].msg === 'Helga Forjaluz bebeu Poção de Cura e recuperou ' + healed + ' de Vida.' && PartyState.getMember(1).character.progress.inventory.length === 0 && count.textContent === '0 / 20', toasts[0] && toasts[0].msg);
  PI.receive('ration'); PartyState.getMember(1).character.progress.fp = 4;
  toasts.length = 0;
  slots()[0].fire('click');
  eq('comer a ração: +6 de Fadiga', [toasts[0].msg, PartyState.getMember(1).character.progress.fp], ['Helga Forjaluz comeu Ração e recuperou 6 de Fadiga.', 10]);
  void potionTest;

  // Vestir peças e armaduras clicando na bolsa
  await initBare();
  PartyState.select(2);
  PI.receive('iron_helm'); PI.receive('chain_mail');
  const helmAt = bagIds(2).indexOf('iron_helm');
  eq('peça na bolsa: ícone pixel e dica "vestir"', [byClass(slots()[helmAt], 'pixel-icon')[0].src, slots()[helmAt].attrs.title], ['assets/items/iron_helm.png', 'Elmo de Ferro — clique para vestir']);
  toasts.length = 0;
  slots()[helmAt].fire('click');
  eq('clicar na peça a veste (cabeça), aviso com "veste" e a CA sobe', [PartyState.getMember(2).character.progress.equipment.head, toasts[0].msg, PartyState.getMember(2).derived.armorClass], ['iron_helm', 'Sylvar Ventofino agora veste: Elmo de Ferro.', 15]);
  slots()[bagIds(2).indexOf('chain_mail')].fire('click');
  eq('clicar na armadura a veste e devolve o couro à bolsa', [PartyState.getMember(2).character.progress.equipment.torso, bagIds(2).includes('leather')], ['chain_mail', true]);

  // Troca sem espaço avisa e não altera nada
  PartyState.select(0);
  PartyState.getMember(0).character.progress.inventory.push('greatsword');
  while (PartyState.getMember(0).character.progress.inventory.length < 20) PartyState.getMember(0).character.progress.inventory.push('dagger');
  PartyState.getMember(0).character.progress.hands.left = 'shield';
  PartyState.touch();
  const before = JSON.stringify(PartyState.getMember(0).character.progress);
  toasts.length = 0;
  slots()[bagIds(0).indexOf('greatsword')].fire('click');
  eq('sem espaço: aviso e nada muda', [toasts[0] && toasts[0].kind, JSON.stringify(PartyState.getMember(0).character.progress) === before], ['warn', true]);

  // Segurança e fallback do ícone
  await initBare();
  PartyState.getMember(0).character.identity.name = '<img src=x onerror=alert(1)>';
  let threw = null;
  try { PartyBagHud.render(); } catch (e) { threw = e.message; }
  check('nome malicioso não usa innerHTML', threw === null, threw);
  eq('o nome malicioso aparece como texto puro no título', title.textContent, 'Inventário | <img src=x onerror=alert(1)>');
  PartyState.select(1);
  const icon = byClass(slots()[0], 'pixel-icon')[0];
  icon.fire('error');
  eq('ícone que falha mostra as 3 primeiras letras', byClass(slots()[0], 'inv-slot-fallback').map(n => n.textContent), ['POÇ']);
  eq('sempre 20 slots', slots().length, 20);

  // --- Passar item para outro personagem (botão →, lista de nomes)
  await initBare();
  PartyState.select(0);
  PI.receive('scroll_healing'); PI.receive('dagger'); PI.receiveCoin(3);
  const sendBtn = i => byClass(slots()[i], 'inv-slot-send')[0];
  check('cada item, inclusive a pilha de moedas, tem o botão →', Boolean(sendBtn(0)) && Boolean(sendBtn(1)) && Boolean(sendBtn(2)), slots().map((s, i) => i + ':' + Boolean(sendBtn(i))).slice(0, 4).join(' '));
  check('o botão é um <button> com texto e dica (não depende do botão direito)', sendBtn(0).tagName === 'button' && sendBtn(0).textContent === '→' && sendBtn(0).attrs.title === 'Passar para outro personagem' && sendBtn(0).attrs.type === 'button');
  check('sem clicar, não há lista aberta', byClass(grid, 'inv-send-menu').length === 0);
  sendBtn(0).fire('click', { stopPropagation() {} });
  const opts = () => byClass(grid, 'inv-send-option');
  eq('clicar no → abre a lista com os 3 outros personagens (primeiros nomes)', opts().map(o => o.textContent), ['Helga', 'Sylvar', 'Aelindra']);
  eq('a lista fica dentro do slot do item', byClass(slots()[0], 'inv-send-menu').length, 1);
  sendBtn(0).fire('click', { stopPropagation() {} });
  eq('clicar de novo no → fecha a lista', opts().length, 0);
  sendBtn(0).fire('click', { stopPropagation() {} });
  const tBefore = toasts.length;
  opts()[2].fire('click', { stopPropagation() {} });   // Aelindra
  eq('escolher Aelindra: o pergaminho sai do Durgan e vai para ela', [bagIds(0).includes('scroll_healing'), bagIds(3).includes('scroll_healing')], [false, true]);
  eq('aviso diz quem passou o quê, e para quem', toasts[tBefore].msg, 'Durgan Pedraforte passou Pergaminho de Curar Ferimentos para Aelindra Lúmen.');
  eq('a lista se fecha e a janela continua mostrando a bolsa do Durgan', [opts().length, title.textContent], [0, 'Inventário | Durgan Pedraforte']);
  // destino cheio
  for (let n = 0; n < 40 && PartyState.getMember(1).character.progress.inventory.length < 20; n++) PartyState.getMember(1).character.progress.inventory.push('dart');
  PartyState.touch();
  const dagIdx = bagIds(0).indexOf('dagger');
  sendBtn(dagIdx).fire('click', { stopPropagation() {} });
  const b2 = toasts.length;
  opts()[0].fire('click', { stopPropagation() {} });   // Helga, cheia
  eq('bolsa cheia do destino: aviso e nada muda', [toasts[b2].kind, toasts[b2].msg, bagIds(0).includes('dagger')], ['warn', 'A bolsa de Helga Forjaluz está cheia: não há lugar para Adaga.', true]);
  // mudar a seleção fecha a lista
  sendBtn(dagIdx).fire('click', { stopPropagation() {} });
  PartyState.select(2);
  eq('trocar de personagem selecionado fecha a lista', byClass(grid, 'inv-send-menu').length, 0);
  PartyState.select(0);
  // sem outros personagens: sem botão
  PartyState.removeMember(1); PartyState.removeMember(2); PartyState.removeMember(3);
  PartyState.select(0);
  check('sem mais ninguém na equipe, o botão → não aparece', byClass(grid, 'inv-slot-send').length === 0);
  const hudSrc = fs.readFileSync(path.join(root, 'party', 'party-bag-hud.js'), 'utf8');
  check('o arrasto do item até o rosto existe e a imagem do item não usa o arrasto nativo', hudSrc.includes("addEventListener('pointerdown'") && hudSrc.includes("setAttribute('draggable', 'false')"));

  console.log('\nTestes da janela de bolsa aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) {
    console.log('\nFALHAS:');
    failures.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }
})();
