/**
 * tests/art.test.js
 * Cobertura da arte dos itens (ícone e arte de chão: existem, tamanho certo, nada sobrando; guia e galeria completos) e a ferramenta
 * de desenvolvimento DevItems (colocar itens no chão pelo Console). Rode:   node tests/art.test.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const base = path.join(__dirname, '..');
const root = path.join(base, 'js');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) passed++;
  else failures.push(name + (detail !== undefined ? ' -> ' + detail : ''));
}
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b));

// --- PNG mínimo: cabeçalho e, para RGBA de 8 bits, a decodificação para conferir transparência e conteúdo
function readPng(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
  const png = { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), depth: buf[24], colorType: buf[25], alpha: null };
  if (png.depth === 8 && png.colorType === 6) {
    const idat = []; let p = 8;
    while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8); if (type === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + len)); p += 12 + len; }
    const raw = zlib.inflateSync(Buffer.concat(idat)); const stride = png.w * 4; const out = Buffer.alloc(png.h * stride);
    for (let y = 0; y < png.h; y++) {
      const f = raw[y * (stride + 1)];
      for (let x = 0; x < stride; x++) {
        const cur = raw[y * (stride + 1) + 1 + x];
        const a = x >= 4 ? out[y * stride + x - 4] : 0, b = y > 0 ? out[(y - 1) * stride + x] : 0, c = (x >= 4 && y > 0) ? out[(y - 1) * stride + x - 4] : 0;
        let v;
        if (f === 0) v = cur; else if (f === 1) v = cur + a; else if (f === 2) v = cur + b; else if (f === 3) v = cur + ((a + b) >> 1);
        else { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = cur + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c)); }
        out[y * stride + x] = v & 255;
      }
    }
    let transparent = 0, opaque = 0; for (let i = 3; i < out.length; i += 4) { if (out[i] === 0) transparent++; else opaque++; }
    png.alpha = { transparent, opaque };
  }
  return png;
}

// --- Itens do catálogo que podem ficar no chão
const catalogSrc = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js'].map(read).join('\n') + '\nreturn ItemCatalog;';
const ItemCatalog = new Function(catalogSrc)();
const OFF_FLOOR = ['key', 'map', 'coin'];
const items = ItemCatalog.all().filter(i => !OFF_FLOOR.includes(i.type));
eq('53 itens podem ficar no chão (tudo menos chaves, Mapa e moeda)', items.length, 53);

let floorFound = 0;
for (const it of items) {
  const icon = readPng(path.join(base, it.icon));
  check('ícone de ' + it.id + ': PNG quadrado', icon && icon.w === icon.h && icon.w >= 16, icon ? icon.w + 'x' + icon.h : 'sem arquivo');
  // A arte de chão é OPCIONAL (sem ela o jogo usa o ícone ampliado): se o arquivo existir, tem que ser um PNG de 160 x 112.
  const floorFile = path.join(base, 'assets', 'items', 'floor', it.id + '.png');
  if (fs.existsSync(floorFile)) {
    floorFound++;
    const art = readPng(floorFile);
    check('arte de chão de ' + it.id + ': PNG de 160 x 112', art && art.w === 160 && art.h === 112, art ? art.w + 'x' + art.h : 'não é PNG');
    if (art && art.alpha) check('arte de chão de ' + it.id + ': tem fundo transparente e conteúdo', art.alpha.transparent > 2000 && art.alpha.opaque > 200, JSON.stringify(art.alpha));
  }
}
console.log('Arte de chão encontrada: ' + floorFound + ' de ' + items.length + ' (opcional; o que faltar usa o ícone ampliado).');
const ids = new Set(items.map(i => i.id));
const orphans = (dir, ext) => fs.readdirSync(dir).filter(f => f.endsWith(ext) && !fs.statSync(path.join(dir, f)).isDirectory()).map(f => f.slice(0, -ext.length)).filter(id => !ItemCatalog.has(id) || OFF_FLOOR.includes(ItemCatalog.get(id).type));
eq('nenhuma arte de chão sobrando (sem item correspondente)', fs.existsSync(path.join(base, 'assets', 'items', 'floor')) ? orphans(path.join(base, 'assets', 'items', 'floor'), '.png') : [], []);
eq('nenhum ícone sobrando em assets/items', orphans(path.join(base, 'assets', 'items'), '.png'), []);

// --- Guia, gabarito e galeria
const guide = fs.readFileSync(path.join(base, 'docs', 'arte_itens.md'), 'utf8');
const gallery = fs.readFileSync(path.join(base, 'docs', 'galeria_itens.html'), 'utf8');
check('o guia de arte cita todos os ids dos itens', items.every(i => guide.includes('`' + i.id + '`')), items.filter(i => !guide.includes('`' + i.id + '`')).map(i => i.id).join(','));
check('a galeria lista todos os ids dos itens', items.every(i => gallery.includes('"id": "' + i.id + '"')), items.filter(i => !gallery.includes('"id": "' + i.id + '"')).map(i => i.id).join(','));
check('o guia explica os dois arquivos, o tamanho e os comandos de teste', ['assets/items/<id>.png', 'assets/items/floor/<id>.png', '160 × 112', 'DevItems.dropAll()', 'DevItems.drop(', '--item-art-rendering', 'ITEM_FLOOR_ART_GLOW', 'ITEM_FLOOR_ART_SMOOTHING', 'galeria_itens.html', 'gabarito_chao.png'].every(s => guide.includes(s)), ['assets/items/<id>.png', 'DevItems.dropAll()'].filter(s => !guide.includes(s)).join(','));
const gab = readPng(path.join(base, 'docs', 'gabarito_chao.png'));
eq('o gabarito do chão tem 160 x 112', gab && [gab.w, gab.h], [160, 112]);
const css = fs.readFileSync(path.join(base, 'css', 'party.css'), 'utf8');
check('o estilo dos ícones tem um único ponto de troca (--item-art-rendering), usado nas 3 regras de ícone', css.includes('--item-art-rendering: pixelated') && (css.match(/var\(--item-art-rendering\)/g) || []).length === 3);

// --- DevItems (Console): colocar itens no chão na hora
const devStubs = `
const MAP_SIZE = 36, TILE_FREE = 0, TILE_WALL = 1, TILE_DOOR = 2;
const DIRECTIONS = [{ name: 'Norte', dx: 0, dy: -1 }, { name: 'Leste', dx: 1, dy: 0 }, { name: 'Sul', dx: 0, dy: 1 }, { name: 'Oeste', dx: -1, dy: 0 }];
let dungeonMap = [], itemsOnFloor = [], keysOnFloor = [], coinsOnFloor = [];
const player = { x: 5, y: 10, dir: 1 };
const counts = { render: 0, minimap: 0, preload: 0 };
function renderFirstPerson() { counts.render++; }
function renderMinimap() { counts.minimap++; }
function preloadFloorItemArt() { counts.preload++; }
function buildMap(rooms) {
  const g = Array.from({ length: MAP_SIZE }, () => Array(MAP_SIZE).fill(TILE_WALL));
  for (let x = 5; x <= 30; x++) g[10][x] = TILE_FREE;           // corredor de 26 casas (y = 10)
  g[11][5] = TILE_FREE;                                          // ligação para a primeira sala
  for (let y = 12; y <= 14; y++) for (let x = 5; x <= 7; x++) g[y][x] = TILE_FREE;   // sala 3x3
  if (rooms > 1) { g[10][31] = TILE_FREE; for (let y = 8; y <= 12; y++) for (let x = 32; x <= 35; x++) g[y][x] = TILE_FREE; g[10][31] = TILE_FREE; }
  return g;
}
`;
const devFiles = ['i18n/i18n.js', 'i18n/pt-BR.js', 'items/item-catalog.js', 'items/loot-tables.js', 'items/loot-rules.js', 'items/dev-items.js'];
const env = new Function(devStubs + devFiles.map(read).join('\n') + `
return { DevItems, counts, player, ItemCatalog,
  reset(rooms) { dungeonMap = buildMap(rooms || 1); itemsOnFloor.length = 0; keysOnFloor.length = 0; coinsOnFloor.length = 0; player.x = 5; player.y = 10; player.dir = 1; counts.render = counts.minimap = counts.preload = 0; },
  get items() { return itemsOnFloor; }, keys: keysOnFloor, coins: coinsOnFloor, setTile(x, y, v) { dungeonMap[y][x] = v; }, tile(x, y) { return dungeonMap[y] ? dungeonMap[y][x] : undefined; } };`)();
const { DevItems, counts, player } = env;
const floor = () => env.items;

eq('list(): os 53 ids que podem ficar no chão, sem chaves, Mapa nem moeda', [DevItems.list().length, DevItems.list().some(id => ['key_iron', 'key_gold', 'enchanted_map', 'gold_coin'].includes(id)), DevItems.list().includes('ration'), DevItems.list().includes('plate')], [53, false, true, true]);

env.reset();
let o = DevItems.drop('longsword');
eq('drop: coloca na casa à frente do jogador (olhando para leste: x + 1)', [o && o.x, o && o.y, floor().length], [6, 10, 1]);
eq('campos do item colocado (como os do sorteio, com kind "dev")', [o.type, o.itemId, o.ref, o.tier, o.kind, o.place, o.spot, o.collected, /^dev-\d+$/.test(o.id)], ['item', 'longsword', 'longsword', 'uncommon', 'dev', 'room', 'floor', false, true]);
eq('redesenha o mapa e pede a arte', [counts.render > 0, counts.minimap > 0, counts.preload], [true, true, 1]);
o = DevItems.drop('shield');
eq('o segundo vai para a próxima casa livre (a primeira está ocupada)', [o.x, o.y], [7, 10]);
DevItems.drop('dagger'); DevItems.drop('mace');
eq('até 4 casas à frente', floor().map(i => i.x), [6, 7, 8, 9]);
o = DevItems.drop('spear');
eq('com as 4 casas da frente ocupadas, usa a casa do jogador', [o.x, o.y], [5, 10]);
eq('com tudo ocupado, não coloca (devolve null)', [DevItems.drop('rapier'), floor().length], [null, 5]);
check('os ids dos itens colocados são únicos', new Set(floor().map(i => i.id)).size === floor().length);

env.reset(); player.dir = 0;   // olhando para o norte: parede logo à frente
o = DevItems.drop('ration');
eq('parede à frente: usa a casa do jogador', [o.x, o.y], [5, 10]);
env.reset(); env.setTile(7, 10, 2);   // uma porta na 2ª casa à frente
o = DevItems.drop('ration'); const o2 = DevItems.drop('dagger');
eq('porta à frente: não atravessa (a 1ª casa à frente, depois a do jogador)', [[o.x, o.y], [o2.x, o2.y]], [[6, 10], [5, 10]]);
env.reset(); env.keys.push({ x: 6, y: 10, collected: false }); env.coins.push({ x: 7, y: 10, collected: false });
o = DevItems.drop('ration');
eq('pula casas com chave ou moeda', [o.x, o.y], [8, 10]);
env.reset(); env.keys.push({ x: 6, y: 10, collected: true });
eq('chave já coletada não conta como ocupada', DevItems.drop('ration').x, 6);

env.reset();
eq('casa escolhida (x, y) livre', (() => { const r = DevItems.drop('ration', { x: 20, y: 10 }); return [r.x, r.y]; })(), [20, 10]);
eq('casa escolhida ocupada, parede ou fora do mapa: não coloca', [DevItems.drop('dagger', { x: 20, y: 10 }), DevItems.drop('dagger', { x: 1, y: 1 }), DevItems.drop('dagger', { x: -3, y: 99 })], [null, null, null]);
o = DevItems.drop('longsword', { tier: 'rare' });
eq('a raridade pode ser escolhida (brilho azul)', o.tier, 'rare');
o = DevItems.drop('shortsword', { ref: { id: 'shortsword', durability: 12 } });
eq('o item pode ser uma instância (arma com durabilidade)', o.ref, { id: 'shortsword', durability: 12 });
const countBefore = floor().length;
eq('id desconhecido, chave, Mapa e moeda: não coloca', [DevItems.drop('lightsaber'), DevItems.drop('key_iron'), DevItems.drop('enchanted_map'), DevItems.drop('gold_coin'), floor().length === countBefore], [null, null, null, null, true]);

// dropAll
env.reset(2);
let all = DevItems.dropAll();
eq('dropAll: um de cada item (53), cada um numa casa diferente', [all.length, new Set(all.map(i => i.x + ',' + i.y)).size, new Set(all.map(i => i.itemId)).size], [53, 53, 53]);
check('dropAll: só em casas livres do mapa (nunca parede nem porta)', all.every(i => env.tile(i.x, i.y) === 0));
eq('dropAll: começa na casa do jogador e se afasta (a primeira é a do jogador)', [all[0].x, all[0].y], [5, 10]);
env.reset(1);
eq('dropAll com poucas casas conectadas (36): coloca só as que cabem', DevItems.dropAll().length, 36);
env.reset(2);
DevItems.drop('ration', { x: 6, y: 10 });
all = DevItems.dropAll();
check('dropAll não usa casas já ocupadas', all.every(i => !(i.x === 6 && i.y === 10)) && all.length === 53);
env.reset(2); env.keys.push({ x: 5, y: 10, collected: false });
check('dropAll respeita chaves e moedas', DevItems.dropAll().every(i => !(i.x === 5 && i.y === 10)));
env.reset(1); DevItems.drop('ration');
DevItems.clear();
eq('clear: tira todos os itens do chão (marca como coletados) e redesenha', [floor().every(i => i.collected), counts.render > 0], [true, true]);
env.reset(1); DevItems.drop('ration'); DevItems.clear();
eq('depois de clear, as casas voltam a ficar livres', DevItems.drop('dagger').x, 6);

console.log('\nTestes da arte e da ferramenta de itens aprovados: ' + passed + ' | falhas: ' + failures.length);
if (failures.length) {
  console.log('\nFALHAS:');
  failures.forEach(f => console.log(' - ' + f));
  process.exit(1);
}
