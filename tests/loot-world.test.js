/**
 * tests/loot-world.test.js
 * Itens no chão do mapa 3D: desenho (drawItemIn3D, com um canvas simulado que registra as chamadas), caixas de clique e dica de nome
 * (hitboxes.js REAL) e coleta (collectItemByClick, interactions.js REAL). Rode:   node tests/loot-world.test.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const partyFiles = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/equipment-rules.js', 'party/character-rules.js', 'party/character-schema.js',
  'party/character-presets.js', 'party/character-provider.js', 'party/party-state.js', 'party/party-inventory.js'];

const stubs = `
const calls = { floorTiles: [], quads: [], render: 0, minimap: 0, inventoryHud: 0 };
const toasts = [];
function showToast(msg, kind) { toasts.push({ msg, kind }); }
function updateInventoryHUD() { calls.inventoryHud++; }
function renderFirstPerson() { calls.render++; }
function renderMinimap() { calls.minimap++; }
function revealHalfDungeonFromEnchantedMap() {}
function updateFogOfWar() {}
function updateAll() {}
function isPlayerAdjacentToButton() { return false; }
const doors = {};
function requestAnimationFrame() { return 1; }
function cancelAnimationFrame() {}
const TILE_ENTRANCE_DOOR = 3, TILE_SPECIAL_DOOR = 4;
const document = { getElementById: () => null };

// canvas simulado: registra cada chamada e cada valor atribuído
function makeCtx() {
  const log = { ops: [], sets: [], gradients: [] };
  const ctx = new Proxy({ log }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createRadialGradient') return (...a) => { const gr = { args: a, stops: [], addColorStop(p, c) { this.stops.push([p, c]); } }; log.gradients.push(gr); return gr; };
      return (...a) => { log.ops.push([k, ...a]); };
    },
    set(t, k, v) { log.sets.push([k, v]); t[k] = v; return true; }
  });
  return ctx;
}
const fpCtx = makeCtx();
const keyScratchCtx = makeCtx();
const keyScratchCanvas = { id: 'scratch' };
let renderMode = 'textured';
let guiMode = 'player';
let hoveredHitbox = null;
let interactiveHitboxes = [];
let itemsOnFloor = [];
let mousePos = { x: 0, y: 0 };
function projectPoint(x, y, z, W, H) { return { sx: W / 2 + x * 200 / (z + 0.5), sy: H / 2 + y * 200 / (z + 0.5), scale: 1 }; }
function drawPerspectiveFloorTile(ctx, canvas, pts, z0, z1, H) { calls.floorTiles.push({ canvas, pts, z0, z1 }); }
function drawQuad(ctx, pts, fill, stroke, w) { calls.quads.push({ pts, fill, stroke, w }); }
const images = [];
class Image {
  constructor() { this.complete = false; this.naturalWidth = 0; this.onload = null; }
  set src(v) { this._src = v; images.push(this); }
  get src() { return this._src; }
}
const fpCanvas = { width: 640, height: 400, style: {}, title: '', listeners: {},
  addEventListener(t, fn) { this.listeners[t] = fn; },
  getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 400 }; } };
`;
const source = stubs + partyFiles.map(read).join('\n') + '\n' + read('player/state.js') + '\n' + read('player/interactions.js') + '\n' + read('render/objects.js') + '\n' + read('render/hitboxes.js') + `
return { calls, toasts, fpCtx, keyScratchCtx, keyScratchCanvas, images, fpCanvas, player, PartyState, PartyInventory, ItemCatalog, CharacterSchema,
  drawItemIn3D, getItemIconImage, getItemFloorArt, preloadFloorItemArt, findHitboxAt, collectItemByClick, lootItemName,
  setMode: m => { renderMode = m; }, setGui: m => { guiMode = m; }, setHover: h => { hoveredHitbox = h; }, getHover: () => hoveredHitbox,
  setHitboxes: l => { interactiveHitboxes = l; }, setFloorItems: l => { itemsOnFloor = l; }, getHitboxes: () => interactiveHitboxes };`;
const g = new Function(source)();
const { calls, toasts, fpCtx, keyScratchCtx, keyScratchCanvas, images, fpCanvas, player, PartyState, PartyInventory: PI, ItemCatalog, CharacterSchema } = g;

// As bolsas iniciais agora trazem arco/besta e munição; estes testes, que miram em outras coisas, começam sem elas.
function stripShooting() { for (let i = 0; i < 4; i++) { const m = PartyState.getMember(i); if (!m) continue; const b = m.character.progress.inventory; for (let k = b.length - 1; k >= 0; k--) if (['longbow', 'shortbow', 'light_crossbow', 'arrow', 'bolt'].includes(typeof b[k] === 'string' ? b[k] : b[k].id)) b.splice(k, 1); } }

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));
const loaded = img => { img.complete = true; img.naturalWidth = 24; if (img.onload) img.onload(); };
const failed = img => { if (img.onerror) img.onerror(); };
const reset = () => { calls.floorTiles.length = 0; calls.quads.length = 0; keyScratchCtx.log.ops.length = 0; keyScratchCtx.log.sets.length = 0; keyScratchCtx.log.gradients.length = 0; g.setHitboxes([]); g.setHover(null); g.setMode('textured'); g.setGui('player'); };
const item = (ref, tier, extra) => Object.assign({ id: 'item-1', type: 'item', itemId: ref && typeof ref === 'object' ? ref.id : ref, ref, tier: tier || 'common', x: 5, y: 6, place: 'room', spot: 'floor', collected: false }, extra || {});
const ops = name => keyScratchCtx.log.ops.filter(o => o[0] === name);

(async function () {
  // --- Desenho: sem a imagem carregada, usa o contorno; com ela, projeta o ícone no chão
  reset();
  const it = item('ration');
  g.drawItemIn3D(0, 2, it, 640, 400);
  check('imagem ainda não carregada: contorno no chão, sem textura, e a caixa de clique já existe', calls.quads.length === 1 && calls.floorTiles.length === 0 && g.getHitboxes().length === 1, JSON.stringify(calls.quads.map(q => q.stroke)));
  eq('a arte de chão e o ícone são pedidos ao navegador uma única vez cada (arte primeiro)', [images.length, images.map(i => i.src)], [2, ['assets/items/floor/ration.png', 'assets/items/ration.png']]);
  eq('o cache devolve as mesmas imagens', [g.getItemIconImage('assets/items/ration.png') === images[1], g.getItemFloorArt('ration').img === images[0], images.length], [true, true, 2]);
  const renderBefore = calls.render;
  loaded(images[1]);
  eq('ao terminar de carregar, o mapa é redesenhado', calls.render - renderBefore, 1);

  reset();
  g.drawItemIn3D(0, 2, it, 640, 400);
  eq('com a imagem: o ícone vira textura projetada no piso (1 vez, com a tela de rascunho)', [calls.floorTiles.length, calls.floorTiles[0].canvas === keyScratchCanvas, calls.quads.length], [1, true, 0]);
  eq('sombra elíptica no chão', ops('ellipse').length, 1);
  eq('o ícone de 24×24 é ampliado 3× (72×72) sem suavização', [ops('drawImage').length, ops('drawImage')[0].slice(2), keyScratchCtx.log.sets.some(s => s[0] === 'imageSmoothingEnabled' && s[1] === false)], [1, [44, 18, 72, 72], true]);
  eq('comum: sem brilho de raridade', keyScratchCtx.log.gradients.length, 0);
  const box = g.getHitboxes()[0];
  check('caixa de clique do item', box.type === 'item' && box.id === 'item-1' && box.itemObj === it && box.pts.length === 4 && box.hitRadius >= 18 && typeof box.center.sx === 'number', JSON.stringify(Object.keys(box)));

  // brilho por raridade
  for (const [tier, color] of [['uncommon', '90, 224, 130'], ['rare', '96, 168, 255'], ['magical', '196, 128, 255']]) {
    reset();
    g.drawItemIn3D(0, 2, item('ration', tier), 640, 400);
    check('raridade ' + tier + ': brilho ' + color, keyScratchCtx.log.gradients.length === 1 && keyScratchCtx.log.gradients[0].stops[0][1] === 'rgba(' + color + ', 0.55)' && keyScratchCtx.log.gradients[0].stops[1][1] === 'rgba(' + color + ', 0)', JSON.stringify(keyScratchCtx.log.gradients[0] && keyScratchCtx.log.gradients[0].stops));
  }

  // passar o mouse realça; a distância escurece
  reset();
  g.setHover({ id: 'item-1' });
  g.drawItemIn3D(0, 2, it, 640, 400);
  check('com o mouse em cima o item recebe um tom claro', keyScratchCtx.log.sets.some(s => s[0] === 'fillStyle' && s[1] === 'rgba(255, 235, 150, 0.28)'));
  reset();
  g.drawItemIn3D(0, 2, it, 640, 400);
  check('sem o mouse, sem o tom claro', !keyScratchCtx.log.sets.some(s => s[0] === 'fillStyle' && s[1] === 'rgba(255, 235, 150, 0.28)'));
  reset();
  g.drawItemIn3D(0, 7, it, 640, 400);
  check('de longe o item é escurecido pela distância', keyScratchCtx.log.sets.some(s => s[0] === 'fillStyle' && /^rgba\(4, 7, 12, 0\.[0-9]+\)$/.test(s[1])));

  // geometria perto e longe
  reset(); g.drawItemIn3D(0, 0, it, 640, 400);
  eq('aos pés do jogador (rz = 0) o item fica entre 0,5 e 0,86', [calls.floorTiles[0].z0, calls.floorTiles[0].z1], [0.5, 0.86]);
  reset(); g.drawItemIn3D(1, 3, it, 640, 400);
  eq('3 casas à frente o item fica no meio da casa (3,34 a 3,66)', [calls.floorTiles[0].z0, calls.floorTiles[0].z1], [3.34, 3.66]);
  reset(); g.drawItemIn3D(0, 1, it, 640, 400); const near = g.getHitboxes()[0].hitRadius;
  reset(); g.drawItemIn3D(0, 8, it, 640, 400); const far = g.getHitboxes()[0].hitRadius;
  check('a área de clique é maior de perto que de longe, nunca menor que 18', near > far && far >= 18, near + ' x ' + far);

  // modo de linhas, hover no modo híbrido, item inválido
  reset(); g.setMode('wireframe'); g.drawItemIn3D(0, 2, it, 640, 400);
  check('modo de linhas: só o contorno, e o clique continua funcionando', calls.floorTiles.length === 0 && calls.quads.length === 1 && g.getHitboxes().length === 1);
  reset(); g.setMode('hybrid'); g.drawItemIn3D(0, 2, it, 640, 400);
  check('modo híbrido: textura e uma linha de contorno', calls.floorTiles.length === 1 && calls.quads.length === 1 && calls.quads[0].fill === null);
  reset(); g.drawItemIn3D(0, 2, item('lightsaber'), 640, 400); g.drawItemIn3D(0, 2, item(null), 640, 400);
  eq('item desconhecido ou vazio: nada é desenhado nem clicável', [calls.floorTiles.length, calls.quads.length, g.getHitboxes().length], [0, 0, 0]);
  reset(); g.drawItemIn3D(0, 2, item({ id: 'longsword', durability: 20 }, 'rare'), 640, 400);
  eq('item em formato de instância (arma com durabilidade) também aparece', [images.some(i => i.src === 'assets/items/longsword.png'), g.getHitboxes().length], [true, 1]);

  // --- Arte própria do chão: assets/items/floor/<id>.png (160x112), com volta ao ícone quando não existe
  reset();
  const potion = item('potion_healing', 'rare');
  g.drawItemIn3D(0, 2, potion, 640, 400);
  const potionArt = images.find(i => i.src === 'assets/items/floor/potion_healing.png');
  const potionIcon = images.find(i => i.src === 'assets/items/potion_healing.png');
  check('a arte de chão é pedida em assets/items/floor/<id>.png, junto do ícone', Boolean(potionArt && potionIcon));
  check('nada carregado ainda: só o contorno, e a caixa de clique já existe', calls.floorTiles.length === 0 && calls.quads.length === 1 && g.getHitboxes().length === 1);
  loaded(potionIcon);
  reset(); g.drawItemIn3D(0, 2, potion, 640, 400);
  eq('arte ainda carregando e ícone pronto: usa o ícone (não fica invisível)', [ops('drawImage')[0][1] === potionIcon, ops('ellipse').length], [true, 1]);
  loaded(potionArt);
  eq('arte carregada: o estado vira "ok"', g.getItemFloorArt('potion_healing').state, 'ok');
  reset(); g.drawItemIn3D(0, 2, potion, 640, 400);
  eq('com a arte pronta: ela é esticada sobre a casa inteira (0, 0, 160, 112) e o ícone não é usado', [ops('drawImage').length, ops('drawImage')[0][1] === potionArt, ops('drawImage')[0].slice(2)], [1, true, [0, 0, 160, 112]]);
  eq('com arte própria o código não desenha sombra (a sombra vai na arte)', ops('ellipse').length, 0);
  eq('o brilho de raridade continua por trás da arte (raro = azul)', [keyScratchCtx.log.gradients.length, keyScratchCtx.log.gradients[0].stops[0][1]], [1, 'rgba(96, 168, 255, 0.55)']);
  check('a arte própria é ampliada sem suavização por padrão', keyScratchCtx.log.sets.some(s => s[0] === 'imageSmoothingEnabled' && s[1] === false));
  check('a arte é projetada no piso como as moedas e chaves (1 vez, com a tela de rascunho)', calls.floorTiles.length === 1 && calls.floorTiles[0].canvas === keyScratchCanvas);
  reset();
  const dagger = item('dagger');
  g.drawItemIn3D(0, 2, dagger, 640, 400);
  const daggerArt = images.find(i => i.src === 'assets/items/floor/dagger.png');
  const daggerIcon = images.find(i => i.src === 'assets/items/dagger.png');
  loaded(daggerIcon);
  const renderPre = calls.render;
  failed(daggerArt);
  eq('arte de chão inexistente (erro 404): marca "missing" e o mapa é redesenhado', [g.getItemFloorArt('dagger').state, calls.render - renderPre], ['missing', 1]);
  reset(); g.drawItemIn3D(0, 2, dagger, 640, 400);
  eq('sem a arte, o jogo volta ao ícone ampliado 3× com a sombra do código', [ops('drawImage')[0][1] === daggerIcon, ops('drawImage')[0].slice(2), ops('ellipse').length], [true, [44, 18, 72, 72], 1]);
  check('o cache da arte devolve sempre a mesma entrada', g.getItemFloorArt('dagger') === g.getItemFloorArt('dagger'));
  const before = images.length;
  g.setFloorItems([item('spear'), item('shield', 'uncommon'), item({ id: 'longbow', durability: 10 }, 'rare'), item('lightsaber'), item(null)]);
  g.preloadFloorItemArt();
  eq('a pré-carga pede a arte e o ícone dos itens do chão (3 itens x 2 imagens), ignorando os inválidos', [images.length - before, images.slice(before).map(i => i.src).sort()],
    [6, ['assets/items/floor/longbow.png', 'assets/items/floor/shield.png', 'assets/items/floor/spear.png', 'assets/items/longbow.png', 'assets/items/shield.png', 'assets/items/spear.png']]);
  g.preloadFloorItemArt();
  eq('pré-carga repetida não pede nada de novo', images.length - before, 6);
  g.setFloorItems([]);

  // --- Clique, dica do nome e prioridade
  await PartyState.init(); stripShooting();
  PartyState.select(0);
  player.x = 5; player.y = 5;
  const bag = i => PartyState.getMember(i).character.progress.inventory;
  const near1 = item('ration', 'common', { id: 'item-7', x: 5, y: 6 });
  const hitbox = { id: 'item-7', type: 'item', itemObj: near1, pts: [{ sx: 80, sy: 80 }, { sx: 120, sy: 80 }, { sx: 120, sy: 120 }, { sx: 80, sy: 120 }], center: { sx: 100, sy: 100 }, hitRadius: 25 };
  const wall = { id: 'w', type: 'wall', pts: [{ sx: 0, sy: 0 }, { sx: 300, sy: 0 }, { sx: 300, sy: 300 }, { sx: 0, sy: 300 }] };
  g.setHitboxes([hitbox, wall]);
  check('o item na frente de uma parede ainda é encontrado (tem prioridade, como chaves e moedas)', g.findHitboxAt(100, 100) === hitbox);
  check('um ponto fora do item e sobre a parede não acha nada', g.findHitboxAt(250, 250) === null);
  check('o raio de clique também vale (fora do polígono, perto do centro)', g.findHitboxAt(121, 100) === hitbox);
  fpCanvas.listeners.mousemove({ clientX: 100, clientY: 100 });
  eq('passar o mouse: cursor de mão e dica com o NOME do item (sem número nenhum)', [fpCanvas.style.cursor, fpCanvas.title, /\d/.test(fpCanvas.title)], ['pointer', 'Ração', false]);
  fpCanvas.listeners.mousemove({ clientX: 250, clientY: 250 });
  eq('tirar o mouse do item limpa a dica', [fpCanvas.style.cursor, fpCanvas.title], ['default', '']);
  fpCanvas.listeners.mousemove({ clientX: 100, clientY: 100 });
  fpCanvas.listeners.mouseleave();
  eq('sair do mapa limpa a dica e o realce', [fpCanvas.title, g.getHover()], ['', null]);

  // clique longe
  g.setHitboxes([hitbox]);
  player.x = 5; player.y = 2;
  toasts.length = 0; const r0 = calls.render;
  fpCanvas.listeners.click({ clientX: 100, clientY: 100 });
  eq('clique longe (3 casas): avisa, e o item continua no chão', [toasts[0] && toasts[0].msg, toasts[0] && toasts[0].kind, near1.collected, bag(0)], ['Você está longe demais para pegar Ração. Aproxime-se.', 'info', false, ['ration']]);
  // clique perto
  player.x = 5; player.y = 5;
  toasts.length = 0;
  fpCanvas.listeners.click({ clientX: 100, clientY: 100 });
  eq('clique perto: o item vai para a bolsa do selecionado (empilha com a ração inicial) e o mapa se redesenha', [near1.collected, bag(0), calls.render > r0, toasts[0].msg], [true, [{ id: 'ration', count: 2 }], true, 'Durgan Pedraforte pegou Ração do chão e o guardou na bolsa.']);
  // em cima do item (distância 0) vale; na diagonal (distância 2 em casas) não
  const under = item('dagger', 'common', { id: 'item-8', x: 5, y: 6 });
  g.setHitboxes([{ id: 'item-8', type: 'item', itemObj: under, pts: hitbox.pts, center: hitbox.center, hitRadius: 25 }]);
  player.x = 5; player.y = 6;
  fpCanvas.listeners.click({ clientX: 100, clientY: 100 });
  const diag = item('spear', 'common', { id: 'item-9', x: 5, y: 6 });
  g.setHitboxes([{ id: 'item-9', type: 'item', itemObj: diag, pts: hitbox.pts, center: hitbox.center, hitRadius: 25 }]);
  player.x = 4; player.y = 5; toasts.length = 0;
  fpCanvas.listeners.click({ clientX: 100, clientY: 100 });
  eq('em cima do item vale; na diagonal (distância 2) não', [under.collected, diag.collected, toasts[0] && toasts[0].msg], [true, false, 'Você está longe demais para pegar Lança. Aproxime-se.']);

  // --- Coleta
  await PartyState.init(); stripShooting(); PartyState.select(0);
  toasts.length = 0;
  g.collectItemByClick(item('ration', 'common'));
  eq('comum: aviso informativo e pilha de rações', [toasts[0].kind, bag(0)], ['info', [{ id: 'ration', count: 2 }]]);
  toasts.length = 0;
  g.collectItemByClick(item('potion_vigor', 'uncommon'));
  eq('incomum: aviso de sucesso; poção de vigor num slot novo', [toasts[0].kind, bag(0)[1]], ['success', 'potion_vigor']);
  g.collectItemByClick(item('potion_vigor', 'uncommon'));
  eq('outra poção de vigor empilha com a primeira', bag(0)[1], { id: 'potion_vigor', count: 2 });
  toasts.length = 0;
  const wBefore = PartyState.getMember(0).derived.load.weight;
  g.collectItemByClick(item({ id: 'greatsword', durability: 31 }, 'rare'));
  eq('raro: aviso especial; a arma entra com a durabilidade que veio; o nome vem do idioma', [toasts[0].kind, toasts[0].msg, bag(0).some(x => x.id === 'greatsword' && x.durability === 31)], ['portal', 'Durgan Pedraforte pegou Montante do chão e o guardou na bolsa.', true]);
  eq('a carga da ficha sobe com o peso do item (montante 6 lb)', Math.round((PartyState.getMember(0).derived.load.weight - wBefore) * 10) / 10, 6);
  const fullStack = item('ration'); bag(0).length = 0; bag(0).push({ id: 'ration', count: 5 });
  g.collectItemByClick(fullStack);
  eq('pilha cheia (5): a sexta ração ocupa um slot novo', bag(0), [{ id: 'ration', count: 5 }, 'ration']);
  const twice = item('dagger'); g.collectItemByClick(twice); const lenAfter = bag(0).length; g.collectItemByClick(twice);
  eq('item já pego não é pego duas vezes', [twice.collected, bag(0).length === lenAfter], [true, true]);
  toasts.length = 0;
  g.collectItemByClick(item('lightsaber')); g.collectItemByClick(null); g.collectItemByClick(undefined);
  eq('item desconhecido ou nulo é ignorado em silêncio', toasts.length, 0);
  eq('nome do item no idioma, e vazio se não existir', [g.lootItemName(item('longsword')), g.lootItemName(item('x')), g.lootItemName(null)], ['Espada longa', '', '']);

  // bolsas cheias
  await PartyState.init(); stripShooting(); PartyState.select(1);
  for (let i = 0; i < 4; i++) while (bag(i).length < 20) bag(i).push('dagger');
  const full = item('mace'); toasts.length = 0;
  g.collectItemByClick(full);
  eq('todas as bolsas cheias: avisa e o item fica no chão', [full.collected, toasts[0].kind, toasts[0].msg], [false, 'warn', 'As bolsas de toda a equipe estão cheias: não há espaço para pegar Maça.']);
  const stackable = item('ration'); toasts.length = 0;
  g.collectItemByClick(stackable);
  eq('com as bolsas cheias, a ração ainda entra na pilha que tem espaço', [stackable.collected, bag(1).some(x => x.id === 'ration' && x.count === 2) || bag(0).some(x => x.id === 'ration' && x.count === 2)], [true, true]);
  await PartyState.init(); stripShooting(); PartyState.select(3);
  g.collectItemByClick(item('shield', 'uncommon'));
  eq('o selecionado recebe: Aelindra (posição 3)', bag(3).includes('shield'), true);
  check('os dados das bolsas continuam válidos para o esquema depois de tudo (pilhas, durabilidade e peso)', [0, 1, 2, 3].every(i => CharacterSchema.validate(PartyState.getMember(i).character).ok));

  console.log('\nTestes dos itens no mapa aprovados: ' + passed + ' | falhas: ' + failures.length);
  if (failures.length) {
    console.log('\nFALHAS:');
    failures.forEach(f => console.log(' - ' + f));
    process.exit(1);
  }
})();
