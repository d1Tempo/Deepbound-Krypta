# Arte dos itens: o que criar, onde colocar e como testar

Cada item do jogo usa **até duas imagens**. O nome do arquivo é sempre o **id do item** (a tabela está no fim). PNG com fundo transparente.

## 1. Ícone do item (obrigatório)

- **Arquivo:** `assets/items/<id>.png`. **Hoje:** pixel art de 24×24 provisória (gerada por código). **Para trocar:** substitua o arquivo mantendo o nome; qualquer tamanho quadrado serve.
- **Onde aparece:** slots da bolsa e das mãos (exibido a 48 px), slots da silhueta de equipamento (36 px) e, se não houver arte de chão, no chão da masmorra (ampliado 3×).
- **Se a sua arte NÃO for pixel art:** em `css/party.css`, no início do arquivo, troque `--item-art-rendering: pixelated;` por `--item-art-rendering: auto;` (suaviza ao ampliar). Uma linha só.

## 2. Arte do chão (opcional)

- **Arquivo:** `assets/items/floor/<id>.png`, **160 × 112 pixels**, fundo transparente. **Hoje:** já existe uma arte **provisória** para todos os itens (objeto deitado, visto de cima, com sombra suave).
- **Se o arquivo existir, o jogo o usa no lugar do ícone ampliado. Se não existir (ou você apagar), o jogo volta ao ícone.** Pode trocar item por item, sem pressa.
- **Estilo, como a arte das suas chaves:** objeto deitado no chão, **visto de cima**, levemente inclinado, **centralizado**, sem fundo. Sombra: opcional, e se quiser, pinte na própria imagem (o jogo só desenha sombra quando usa o ícone).
- **Margem:** deixe pelo menos 10 px livres em cada borda (veja `docs/gabarito_chao.png`, com a área segura em amarelo).
- **Como a imagem é usada:** ela é **esticada sobre um retalho do piso** de cerca de um terço de casa, em perspectiva. Quanto maior o objeto dentro dos 160 × 112, maior ele aparece. Itens grandes (montante, arco longo, armadura de placas) podem ocupar mais da imagem; anéis e adagas, menos.
- **Brilho de raridade:** o jogo desenha, por trás da sua arte, um brilho verde (incomum), azul (raro) ou roxo (mágico). Para desligar: em `js/render/objects.js`, `ITEM_FLOOR_ART_GLOW = false`.
- **Se a sua arte do chão não for pixel art:** em `js/render/objects.js`, `ITEM_FLOOR_ART_SMOOTHING = true`.
- **Orientação (confirme no primeiro teste):** em princípio, o lado de baixo da imagem fica mais perto de você e o de cima, mais longe. Para conferir: copie `docs/gabarito_chao.png` para `assets/items/floor/dagger.png`, recarregue, e no Console rode `DevItems.drop('dagger')`. Se a palavra TOPO aparecer do lado mais **perto** de você, a imagem está invertida: me avise (é uma linha para corrigir). Depois, restaure a adaga provisória.

## 3. Como testar a sua arte rapidamente

1. Salve o arquivo em `assets/items/` ou `assets/items/floor/` (no repositório; no Safari, recarregue com Shift + clique).
2. Abra o jogo, aperte F12 e, no Console:
   - `DevItems.drop('longsword')`: coloca uma espada longa na casa à sua frente.
   - `DevItems.drop('longsword', { tier: 'rare' })`: o mesmo, com o brilho de item raro (`common`, `uncommon`, `rare` ou `magical`).
   - `DevItems.dropAll()`: coloca **um de cada item** nas casas livres mais próximas. Boa para ver toda a arte de uma vez.
   - `DevItems.clear()`: tira todos os itens do chão. `DevItems.list()`: lista os ids.
3. **Galeria:** abra o arquivo `docs/galeria_itens.html` no navegador (direto da pasta do projeto, sem servidor). Ela mostra o ícone e a arte de chão de cada item lado a lado e marca em vermelho o que estiver faltando.

## 4. Ids dos itens (nome do arquivo = id)

**Armas (18):** `dagger` (Adaga), `dart` (Dardo), `sling` (Funda), `quarterstaff` (Bordão), `mace` (Maça), `spear` (Lança), `handaxe` (Machadinha), `light_hammer` (Martelo leve), `light_crossbow` (Besta leve), `shortbow` (Arco curto), `longsword` (Espada longa), `greatsword` (Montante), `rapier` (Rapieira), `shortsword` (Espada curta), `battleaxe` (Machado de batalha), `warhammer` (Martelo de guerra), `longbow` (Arco longo), `hand_crossbow` (Besta de mão)

**Armaduras de tronco (12):** `padded` (Acolchoada), `leather` (Couro), `studded_leather` (Couro batido), `hide` (Peles), `chain_shirt` (Camisão de malha), `scale_mail` (Brunea), `breastplate` (Peitoral), `half_plate` (Meia-armadura), `ring_mail` (Cota de anéis), `chain_mail` (Cota de malha), `splint` (Cota de talas), `plate` (Armadura de placas)

**Escudo e peças do corpo (8):** `shield` (Escudo), `iron_helm` (Elmo de Ferro), `bronze_amulet` (Amuleto de Bronze), `iron_bracers` (Braceletes de Ferro), `leather_gloves` (Luvas de Couro), `iron_greaves` (Grevas de Ferro), `leather_boots` (Botas de Couro), `copper_ring` (Anel de Cobre)

**Poções e comida (4):** `potion_healing` (Poção de Cura), `potion_vigor` (Poção de Vigor), `potion_antidote` (Poção contra Veneno), `ration` (Ração)

**Ferramenta (1):** `lockpicks` (Saco de Gazuas), pré-requisito da habilidade "Abrir portas" do ladino. Arte provisória em `assets/items/lockpicks.png` (24×24): troque pela sua.

**Munição (3):** `arrow` (Flecha), `bolt` (Virote), `sling_bullet` (Projétil de Funda). Arte provisória gerada por `tools/gerar_municao.py`; no inventário cada tipo empilha até 20 num só slot, e no chão aparece **uma unidade por vez**.

**Pergaminhos mágicos (7):** os de ataque `scroll_missile` (Dardo Mágico), `scroll_fireball` (Bola de Fogo), `scroll_ice` (Bola de Gelo) e `scroll_lightning` (Relâmpago) têm arte provisória gerada por `tools/gerar_pergaminhos.py` (muda só a cor do selo); os outros: `scroll_healing` (Pergaminho de Curar Ferimentos), `scroll_vigor` (Pergaminho de Vigor), `scroll_detect` (Pergaminho de Detectar o Oculto)

## 5. O que NÃO está aqui

- **Chaves, Mapa Encantado e moedas** têm desenho próprio no chão (`assets/keys/` e `assets/objects/`) e não passam por este sistema.
- **Itens mágicos** (com bônus) ainda não existem. Quando existirem, cada um terá um id novo, e valem as mesmas duas imagens.
- **Retratos dos personagens** (`assets/portraits/`) são arte sua e não mudam.
