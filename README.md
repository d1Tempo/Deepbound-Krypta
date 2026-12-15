# Deepbound Krypta

Dungeon crawler procedural em primeira pessoa (HTML + CSS + JavaScript puro, sem dependências).
O design do jogo está em [`docs/game_design_document.md`](docs/game_design_document.md).

## Como rodar

Abra o `index.html` no navegador (duplo clique). Não precisa instalar nada.

Quando o jogo passar a carregar arquivos de dados (`items.json`, `monsters.json`), o navegador
bloqueia isso em modo duplo clique. Nessa fase, rode um servidor local dentro da pasta do projeto:

```
python -m http.server 8000
```

e abra <http://localhost:8000>.

## Estrutura

```
index.html          Página (estrutura HTML e a lista de scripts, em ordem de carregamento)
css/style.css       Todo o visual da interface
css/party.css       Visual da equipe (HUD 2 × 2)
assets/             Texturas e imagens PNG (walls, floors, ceilings, doors, buttons, keys, objects, portraits, items, ui)
docs/               Documento de design
tests/              Testes automáticos (party, party-hud, party-inventory, party-bag-hud, party-sheet, party-fatigue, rest-scene, i18n, loot, loot-world, art, scroll, integration e o relatório i18n-audit; veja "Como testar")
js/
  core/             Constantes, temas e variáveis globais do mapa; utilidades
  dungeon/          Geração procedural, portas/botões, variações de textura
  world/            Consultas do mapa (colisão, visão) e Fog of War
  player/           Estado, ficha do personagem, movimento, interações, teclado
  render/           Tudo que desenha no canvas (3D, piso/teto, paredes, portas, minimapa)
  ui/               HUD em HTML, bússola, avisos, modos de interface
  items/            Itens e equipamento (catálogo do SRD e regras de slots e armadura)
  party/            Equipe de personagens (regras do SRD, formato, personagens fixos, provedores)
  game.js           Carregar mapa, reiniciar, atalhos de desenvolvedor
  main.js           Ponto de entrada (sempre o ÚLTIMO script)
```

Os scripts compartilham variáveis globais (não são módulos). Por isso a **ordem** das tags `<script>` no `index.html` importa. Para criar um arquivo novo, coloque-o em `js/` e registre-o
no `index.html` antes de `js/game.js`.

## Qual arquivo enviar ao Claude para cada tarefa

Envie só o necessário: economiza o limite de uso e deixa a resposta mais precisa.
Comece cada conversa colando este README e descrevendo o que quer fazer.

| Tarefa                                    | Arquivos                                                                                                                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gastar/trocar moedas e pontuação          | `player/state.js`, `player/interactions.js`, `ui/hud.js`, `index.html` (veja a seção "Dobrões de ouro")                                                                            |
| Novos objetos coletáveis                  | `core/config.js`, `dungeon/generator.js`, `render/objects.js`, `render/first-person.js`, `render/hitboxes.js`, `render/textures.js`, `player/interactions.js`, `ui/hud.js`         |
| Novos temas (Castelo, Caverna, Fosso)     | `core/config.js`, `dungeon/variants.js`, `render/textures.js`, `render/walls.js`, `render/floor-ceiling.js`                                                                        |
| Equipe de personagens e HUD 2×2           | `js/party/*` (arquivos novos, veja a seção "Equipe de personagens"), `index.html`, `css/style.css`, `ui/hud.js`, `player/state.js`, `player/character.js` (será substituído)                      |
| Itens e monstros (JSON do SRD)            | `player/character.js`, `ui/hud.js` (os JSON novos eu crio do zero)                                                                                                                 |
| Combate e monstros no 3D                  | `player/character.js`, `player/movement.js`, `world/queries.js`, `render/first-person.js`, `render/objects.js`                                                                     |
| Mudar a aparência da interface            | `index.html`, `css/style.css`, `ui/hud.js`                                                                                                                                         |
| Mudar como a masmorra é gerada            | `dungeon/generator.js` (43 KB; peça ajuda indicando a parte que quer mudar)                                                                                                        |

## Dobrões de ouro (moedas)

### Regras

- **Quantidade por mapa** (sorteada ao gerar a masmorra): 0 moedas (50%), 1 moeda (35%), 2 moedas (10%), 3 moedas (5%).
- **Som:** os efeitos vêm do catálogo `js/core/sfx-catalog.js` e tocam pelo Web Audio (`js/core/audio.js`, objeto `Sfx`): variação sorteada sem repetir a anterior, leve variação de tom, volumes separados de música e efeitos, tecla **M** para mudo. Som sem arquivo fica em silêncio e o jogo segue normal. Já ligados aos eventos: golpes, disparos, impactos, erros, gritos e mortes dos inimigos, mordida venenosa, magias, cura, veneno, poções, pergaminhos, moedas e início, vitória, derrota e fuga da batalha. Guia para criar e nomear os arquivos: `docs/sons.md`; depois de colocar arquivos novos, `python3 tools/sons.py` (atualiza `assets/audio/sfx/manifest.json` e mostra o que falta).
- **Transição entre masmorras:** a **porta de saída já fica aberta** (só existe a porta trancada com a Chave de Ouro antes dela: não há mais um segundo mecanismo); a equipe a atravessa andando e chega a um corredor de 3 casas, com a porta da masmorra anterior **trancada atrás**, que termina numa **curva**. Virando na curva, vê-se o início da nova masmorra, com a porta do labirinto à frente (a mesma curva e a porta trancada existem atrás da partida de toda masmorra, inclusive da primeira).
- **Local de cada moeda**: passagem secreta (60%), beco sem saída (30%), sala ou salão (10%).
  - "Passagem secreta" é a casa escondida atrás da parede de um beco com porta secreta.
  - Se o local sorteado não tiver nenhuma casa livre (por exemplo, o mapa não tem passagem secreta), a moeda vai para o próximo da lista de reserva: **passagem secreta → beco sem saída → sala**. A quantidade de moedas do mapa não muda, só a distribuição dos locais.
  - Cada casa recebe no máximo uma moeda. Elas nunca ficam no ponto de partida, no ponto de chegada nem em casas com chave ou Mapa Encantado.
- **Coleta**: o jogador clica na moeda, estando na casa dela ou em uma casa ao lado (distância de 1 casa). De longe, aparece um aviso pedindo para se aproximar.
- **Limite**: no máximo **99 moedas** (`MAX_COINS`). Com 99, a moeda continua no chão e aparece um aviso de que a bolsa está cheia.
- **Persistência**: as moedas passam de um mapa para o seguinte. Elas só zeram ao gerar uma nova masmorra (`resetGame()`, botão "Gerar Nova Masmorra" da GUI do Desenvolvedor).
- **Inventário**: as moedas aparecem como uma **pilha no slot 1**, com o ícone da moeda e a quantidade no canto superior direito do slot. O slot só existe quando o jogador tem pelo menos 1 moeda, conta no "n / 20" do inventário e ganha um brilho dourado ao chegar a 99.

### Onde está cada parte do código

| O quê                                          | Onde                                                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Lista de moedas do mapa (`coinsOnFloor`)       | `js/core/config.js`                                                                          |
| Contador e limite (`player.coins`, `MAX_COINS`) | `js/player/state.js`                                                                         |
| Sorteio de quantidade e de locais              | `js/dungeon/generator.js` (bloco "G. SORTEIO E POSICIONAMENTO DAS MOEDAS", perto do fim)     |
| Imagens (caminhos e carregamento)              | `js/render/textures.js` (`OBJECT_TEXTURE_PATHS`, `OBJECT_TEXTURE_IMAGES`)                    |
| Desenho da moeda no chão em 3D                 | `js/render/objects.js` (`drawCoinIn3D`) e `js/render/first-person.js` (laço de `coinsOnFloor`) |
| Hover e clique do mouse                        | `js/render/hitboxes.js` (tipo de hitbox `'coin'`)                                            |
| Coleta (`collectCoinByClick`)                  | `js/player/interactions.js`                                                                  |
| Pilha de moedas no inventário                  | `js/ui/hud.js` (`updateInventoryHUD`) e `css/style.css` (`.filled-coin`, `.inv-slot-count`)  |
| Zerar moedas ao gerar nova masmorra            | `js/game.js` (`resetGame`)                                                                   |

Os dados de cada moeda em `coinsOnFloor`:

```js
{
  id: 'coin-1',
  type: 'coin',
  name: 'Dobrão de Ouro',
  x: 32, y: 26,            // casa do mapa
  place: 'dead_end',       // onde ficou: 'secret' | 'dead_end' | 'room'
  rolledPlace: 'secret',   // o que foi sorteado (pode diferir de place por causa da reserva)
  spot: 'floor',           // posição física: 'floor' (chão); no futuro, 'niche' (nicho na parede)
  collected: false
}
```

### Arte

PNGs em pixel art na pasta `assets/objects/` (a pasta é para todos os objetos coletáveis encontrados nas masmorras):

- `coin_floor.png` (160×112): moeda no chão, projetada em perspectiva sobre o piso (a elipse 1,5:1 compensa o esticamento da textura).
- `coin_icon.png` (64×64): ícone usado na pilha do inventário.

### Como testar no Console do navegador (F12)

```js
coinsOnFloor                       // moedas sorteadas neste mapa (JSON.stringify(coinsOnFloor) mostra os detalhes)
coinsOnFloor.push({ id: 'coin-teste', type: 'coin', name: 'Dobrão de Ouro', x: player.x + DIRECTIONS[player.dir].dx, y: player.y + DIRECTIONS[player.dir].dy, place: 'room', spot: 'floor', collected: false }); renderFirstPerson();   // cria uma moeda na casa à frente
player.coins = 7; updateInventoryHUD();   // simula 7 moedas no inventário
```

No Safari, o recarregamento forçado é Shift + clique no botão de recarregar (Ctrl+Shift+R é do Chrome e do Firefox).

### Ainda não existe

- Perder moedas e trocá-las por itens ou melhorias de atributos (quando isso for feito, a pilha deve sair do inventário ao chegar a 0 moedas, o que já acontece automaticamente porque ela é calculada a partir de `player.coins`).
- Moedas em nichos nas paredes (o campo `spot` já prevê `'niche'`).
- Dica de hover da moeda no modo desenvolvedor (`drawHoverTooltip` em `js/render/canvas-hud.js`): sem ela, o jogo funciona normalmente, só não mostra a etiqueta.

## Equipe de personagens (diretrizes de design)

> **Estado: em planejamento.** A janela de personagem atual (ficha única com raça, Vida, Fadiga e 6 habilidades) será **substituída por completo**; nada dela deve ser reaproveitado. Esta seção é o contrato de design da nova interface. Código novo só entra depois que as diretrizes e os "pontos em aberto" abaixo estiverem fechados. Todo o código do jogo continua dependendo da ficha antiga (`player.character`, `generateHeroicCharacter`, `updateCharacterHUD`), então a troca deve ser feita em etapas (veja "Ordem de implementação"), e não apagando tudo de uma vez.

### Diretrizes

1. **Equipe de 4 personagens**, em formação 2 × 2: 2 na frente e 2 atrás. A formação inteira ocupa **1 casa** da masmorra (a casa que hoje o jogador ocupa). Posições: frente-esquerda, frente-direita, trás-esquerda, trás-direita.

2. **HUD com 4 slots em 2 × 2**, espelhando a formação. Proposta: a linha de cima é a **frente** e a de baixo é a **trás**.

3. **Cada slot mostra:**
   1. o **rosto** do personagem;
   2. o **nome**;
   3. a barra de **Vida** e a barra de **Fadiga**, cada uma com os pontos atuais e o total (ex.: `9 / 12`);
   4. **dois slots de mão** (direita e esquerda), onde o jogador coloca o que o personagem segura: arma, escudo, scroll, poção, ou nada (mão livre). **Clicar** no item ou na mão executa a ação própria do que está ali:

   | Na mão          | Ação ao clicar                                                        |
   | --------------- | --------------------------------------------------------------------- |
   | Arma            | ataca o inimigo exatamente à frente (veja a diretriz 10)              |
   | Scroll          | conjura a magia do pergaminho                                         |
   | Poção           | o personagem bebe; altera Vida, Fadiga ou atributos (força, destreza…) |
   | Mão livre       | ataque desarmado                                                      |
   | Escudo          | bônus passivo na Classe de Armadura (proposta: sem ação ao clicar)    |

   Fora de batalha, poções e scrolls utilitários podem ser usados a qualquer momento; um ataque só tem efeito com inimigo à frente. Durante a batalha, valem as regras da diretriz 10. Um slot de mão vazio mostra a **silhueta de uma mão** (direita ou esquerda); uma arma de duas mãos ocupa **um slot largo** que cobre as duas mãos. As ações de mão dependem do sistema de combate, que **não faz parte** da primeira entrega da interface (veja "Ordem de implementação").

4. **Seleção.** Clicar no rosto seleciona o personagem. A área de **Inventário** passa a mostrar **somente os itens daquele personagem**, e o título indica de quem é: `Inventário | Nome do personagem`. **Não existe inventário geral da equipe:** cada personagem tem a sua própria bolsa (20 slots), e a janela mostra sempre a do personagem selecionado. O personagem selecionado é indicado por uma **borda branca** em volta do seu slot (o primeiro começa selecionado) e é quem **recebe o Mapa Encantado e as chaves** encontrados. A **primeira moeda** segue a mesma regra; depois disso, **todas as moedas seguintes vão para o mesmo personagem** (o portador das moedas), mesmo que outro esteja selecionado.

5. **Trocar de posição.** Há **dois métodos, nenhum deles usa o botão direito** (que conflita com o menu do navegador e não existe em telas de toque): (1) clicar e **segurar** o rosto de um personagem e **arrastá-lo** até o slot de outro; (2) clicar no botão **⇄** de um slot e depois no **⇄ (ou no rosto)** de outro, sem arrastar. Em ambos os dois personagens trocam de posição (inclusive entre frente e trás). O arrasto nativo de imagem do navegador fica desligado, e o modo ⇄ cancela com Esc ou com um novo clique no mesmo ⇄. A seleção continua no mesmo personagem depois da troca. **Durante uma batalha a troca de posição não é permitida**, com uma única exceção: quando um personagem da frente cai, um de trás pode **avançar para o lugar vago** (veja a diretriz 10).

6. **Ficha do personagem.** Um **duplo clique** em um personagem troca a janela dos 4 slots por uma janela com os **atributos, habilidades e estatísticas** dele, com uma **miniatura do rosto** para deixar claro de quem é. Clicar na miniatura ou em um ícone de fechar (✕) volta para os 4 slots. O primeiro clique do duplo clique apenas seleciona o personagem, sem efeito colateral. Durante uma batalha, o tempo do turno **continua correndo** com a ficha aberta.

7. **Regras: D&D 5ª edição, pelo SRD** (System Reference Document, em português costuma-se escrever "SRD", e não "SDR"), mostrando apenas o básico para um dungeon crawler. Habilidades sociais **não** entram.

   | Entram na ficha                          | Atributo | Uso no jogo                                                   |
   | ---------------------------------------- | -------- | ------------------------------------------------------------- |
   | Atletismo                                | FOR      | forçar portas, escalar                                        |
   | Furtividade                              | DES      | não ser notado                                                |
   | Prestidigitação / Ferramentas de ladrão  | DES      | **desarmar armadilhas** e abrir fechaduras                    |
   | Percepção                                | SAB      | **descobrir portas secretas** e armadilhas (passiva e ativa)  |
   | Investigação                             | INT      | procurar e **detectar armadilhas** e mecanismos               |
   | Arcanismo                                | INT      | magia, glifos e itens mágicos                                 |
   | Religião                                 | INT      | preces, mortos-vivos, símbolos sagrados                       |
   | Medicina                                 | SAB      | estabilizar aliados                                           |

   **Ficam de fora (primeira versão):** Adestrar Animais, Atuação, Enganação, Intimidação, Intuição, Persuasão, História, Natureza e Sobrevivência.

   **Na ficha aparecem:** os 6 atributos com modificadores; Classe de Armadura; Vida e Fadiga; nível e bônus de proficiência; testes de resistência; as habilidades da tabela acima; as proficiências com armas e armaduras; a silhueta de equipamento (diretriz 11); magias e preces (quando houver); traços de classe e raça; e **estatísticas de jogo** (inimigos derrotados, dano causado, armadilhas desarmadas, portas secretas descobertas, portas abertas…).

   **Proficiências com armas e armaduras (não são "habilidades" com nível).** O SRD não tem nível de habilidade por arma. Cada personagem apenas **tem ou não tem proficiência**: por categoria (armas simples, armas marciais; armaduras leves, médias, pesadas; escudos) e em armas específicas (a raça e a classe acrescentam algumas). Ter proficiência soma o bônus de proficiência ao ataque; não ter, não soma. Armadura sem proficiência impõe penalidades (as do SRD). A ficha mostra essas listas. "Luta com espada longa", "luta com faca", "defesa com escudo" e "luta com bastão" são, respectivamente, proficiência em espada longa, em adaga, em escudos e em bordão. Como os personagens não sobem de nível, esses valores não evoluem.

   | Personagem          | Armaduras                                           | Armas                                                                                                        |
   | ------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
   | Durgan (Guerreiro)  | todas, e escudos                                    | simples e marciais                                                                                           |
   | Helga (Clériga)     | leves e médias, e escudos (pesadas pelo domínio da Vida) | simples, e machado de batalha, machadinha, martelo leve e martelo de guerra (traço de anão)             |
   | Sylvar (Ladino)     | leves                                               | simples, besta de mão, espada longa, rapieira, espada curta, e arco curto e arco longo (traço de elfo)      |
   | Aelindra (Maga)     | nenhuma                                             | adaga, dardo, funda, bordão, besta leve, e espada longa, espada curta, arco curto e arco longo (traço de elfo) |
   | Cassian (Paladino)  | todas, e escudos                                    | simples e marciais                                                                                           |
   | Elara (Patrulheira) | leves e médias, e escudos                           | simples e marciais                                                                                           |

   **Fadiga** não existe no SRD: é uma regra própria do jogo (proposta: Fadiga máxima = valor de Constituição; gasta em ataques e magias; recupera com o tempo e com poções). Regra a fechar junto com o combate.

   A versão de regras adotada é o **SRD 5.1** (as regras de 2014, que usam "raça"). Veja "Licenças e créditos" para a atribuição obrigatória.

8. **Pronto para NFTs (web3), em etapa futura.** O código novo deve nascer preparado para carregar personagens de uma fonte externa. Princípios:

   - **Dados puros, sem tela.** O personagem é um objeto de dados; a interface só lê. Nada de regra escondida em código de desenho.
   - **Identidade imutável × progresso mutável.** A identidade (nome, raça, gênero, classe, atributos base, retrato) é o que viria do NFT. O **nível inicial** também faz parte da identidade; o nível ganho jogando (`progress.level`) e a experiência (`progress.xp`) pertencem ao **progresso do jogo**, junto com Vida e Fadiga atuais, inventário, equipamento, mãos e estatísticas. O nível de verdade é `CharacterRules.levelOf`.
   - **Tudo o que é derivado é recalculado** pelas regras locais (modificadores, Vida máxima, Classe de Armadura, bônus de habilidades). Valores derivados vindos de metadados externos nunca são aceitos.
   - **Metadados externos são entrada não confiável.** Validar o formato ao carregar (limites dos atributos, listas permitidas de raça e classe, tamanho e endereço do retrato) e **nunca inserir texto externo como HTML** (usar `textContent`, e não `innerHTML`).
   - **Carregamento por "provedor" assíncrono.** Hoje: `PresetProvider` (os 6 personagens fixos). No futuro: `NftProvider` (lê o token, busca os metadados e monta o mesmo objeto). A interface mostra um estado de "carregando" e trata falhas.
   - **Retrato por endereço** (URI), com imagem de reserva, para aceitar `https://` e `ipfs://` no futuro.
   - **Itens também poderão ser NFTs** (espadas, escudos, peças de armadura). Valem os mesmos princípios: o NFT aponta para um **modelo de item** do jogo (por exemplo, `longsword`) e para modificadores dentro de limites definidos; números de estatística vindos de metadados externos **nunca** são aceitos sem validação contra o modelo. A fonte é um `ItemProvider` (itens predefinidos agora, NFT no futuro).

   Formato previsto (versão 1; pontuações base **antes** dos bônus de raça; as proficiências com armas e armaduras são **derivadas** da classe e da raça e por isso não são guardadas):

   ```json
   {
     "schemaVersion": 1,
     "id": "preset-guerreiro-anao-m",
     "source": { "type": "preset", "chainId": null, "contract": null, "tokenId": null, "metadataUri": null },
     "identity": {
       "name": "Durgan Pedraforte",
       "race": "dwarf", "subrace": "hill", "gender": "male", "class": "fighter", "level": 1,
       "portrait": "assets/portraits/durgan.png"
     },
     "base": {
       "abilities": { "str": 15, "dex": 14, "con": 13, "int": 8, "wis": 12, "cha": 10 },
       "skillProficiencies": ["athletics", "perception"]
     },
     "progress": {
       "hp": 13, "fp": 15,
       "hands": { "right": null, "left": null },
       "equipment": { "head": null, "neck": null, "torso": null, "arms": null, "hands": null, "legs": null, "feet": null, "ringLeft": null, "ringRight": null },
       "inventory": [],
       "stats": { "kills": 0, "damageDealt": 0, "trapsDisarmed": 0, "secretDoorsFound": 0, "doorsOpened": 0 }
     }
   }
   ```

9. **Elenco inicial: 6 personagens fixos, o jogador escolhe 4.** Classes: guerreiro, ladino (dois: Sylvar e Elara), mago, clérigo e paladino. Raças: humano, anão e elfo (com as sub-raças do SRD 5.1: anão da colina e elfo alto). Os dois gêneros. A combinação abaixo é a **proposta** inicial (nomes provisórios), com 2 de cada raça e 3 de cada gênero, todos de **nível 1 e sem possibilidade de aprimoramento** (não existem pontos de experiência), com os valores-padrão (15, 14, 13, 12, 10, 8) distribuídos conforme a classe:

   | Personagem          | Classe       | Raça (sub-raça)    | Gênero    | FOR | DES | CON | INT | SAB | CAR | Vida | Fadiga | CA  |
   | ------------------- | ------------ | ------------------ | --------- | --- | --- | --- | --- | --- | --- | ---- | ------ | --- |
   | Durgan Pedraforte   | Guerreiro    | Anão (da colina)   | masculino | 15  | 14  | 15  | 8   | 13  | 10  | 13   | 15     | 16  |
   | Helga Forjaluz      | Clérigo      | Anã (da colina)    | feminino  | 13  | 10  | 16  | 8   | 16  | 12  | 12   | 16     | 16  |
   | Sylvar Ventofino    | Ladino       | Elfo (alto)        | masculino | 8   | 17  | 14  | 14  | 12  | 10  | 10   | 14     | 14  |
   | Aelindra Lúmen      | Mago         | Elfa (alta)        | feminino  | 8   | 16  | 13  | 16  | 12  | 10  | 7    | 13     | 13  |
   | Cassian Valdoro     | Paladino     | Humano             | masculino | 16  | 11  | 14  | 9   | 13  | 15  | 12   | 14     | 18  |
   | Elara Bosquefundo   | Patrulheira  | Humana             | feminino  | 13  | 16  | 14  | 11  | 15  | 9   | 12   | 14     | 15  |

   Os valores já incluem os bônus de raça do SRD 5.1 (humano +1 em tudo; anão +2 CON e, o da colina, +1 SAB; elfo +2 DES e, o alto, +1 INT). A Vida do anão da colina inclui +1 pelo traço "Robustez Anã". A Classe de Armadura considera a armadura inicial típica da classe (guerreiro com cota de malha e arma de duas mãos; paladino com cota de malha e escudo; clériga com brunea e escudo; ladina Elara com couro batido; ladino Sylvar com couro; maga sem armadura).

   Habilidades iniciais propostas: guerreiro (Atletismo, Percepção), clériga (Medicina, Religião), ladino (Furtividade, Investigação, Prestidigitação, Atletismo, mais Percepção do elfo e especialização em Ferramentas de ladrão e Percepção), maga (Arcanismo, Investigação, mais Percepção do elfo), paladino (Atletismo, Religião), ladina Elara (Furtividade, Investigação, Percepção, Acrobacia, com especialização em Ferramentas de Ladrão e Investigação: ela é melhor que o Sylvar para achar passagens secretas).

10. **Combate por turnos, com tempo limite para cada ação.** Durante as batalhas o jogo é **por turnos**, e cada personagem tem **10 segundos** (constante `COMBAT_TURN_SECONDS`, ajustável) para executar a sua ação. Se o jogador não agir com aquele personagem nesse tempo, o personagem **perde o turno** e a vez passa ao próximo.

    **Quando há batalha.** Depende da posição da equipe em relação ao grupo de inimigos:

    | Situação                                                                                   | Contador de tempo | Quem ataca                                                         |
    | ------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------ |
    | Há **uma casa vazia** entre a equipe e os inimigos (ou não há inimigos)                    | não aparece       | ninguém; a equipe **não sofre dano**                               |
    | A equipe está **de frente** para os inimigos, em casa adjacente                            | **aparece**       | batalha por turnos: os dois lados                                  |
    | A equipe está em casa adjacente aos inimigos, mas **não de frente** (por exemplo, girou)   | some              | **só os inimigos atacam**; a equipe sofre dano e não consegue atacar |

    A equipe só deixa de sofrer dano quando consegue colocar **uma casa vazia** entre ela e os inimigos. O contador só aparece na segunda situação; fora dela não há contagem de tempo.

    **Movimento livre.** Andar **para trás ou para os lados** é livre e não consome o turno de ninguém. Se isso coloca uma casa vazia entre a equipe e os inimigos, o contador **encerra**. Se o inimigo avançar, ou se a equipe voltar a avançar até a casa adjacente, o contador e os turnos **voltam**.

    **Ritmo dos inimigos fora do contador (proposta, a calibrar).** Quando os inimigos estão em casa adjacente e a equipe não está de frente, eles atacam **de tempos em tempos**: uma rodada a cada **8 segundos** (`ENEMY_IDLE_ATTACK_SECONDS`), com uma **carência de 3 segundos** antes da primeira rodada (`ENEMY_IDLE_GRACE_SECONDS`), contada a partir do início do contato. Fugir leva uma só tecla (um passo para trás ou para o lado), então a carência dá tempo de reagir antes do primeiro golpe. Os inimigos podem **perseguir** a equipe que foge: proposta de **1 casa a cada 4 segundos** (`ENEMY_STEP_SECONDS`, menos para inimigos rápidos e mais para lentos, conforme o deslocamento do SRD), o que permite escapar, a não ser que a equipe esteja encurralada. Em uma simulação com números do SRD, nesse ritmo um goblin sozinho não derrota o guerreiro nem o paladino em menos de 10 segundos, e a mediana até a morte do guerreiro é de cerca de 43 segundos. Contra inimigos fortes (como um ogro), a Vida de nível 1 é frágil em qualquer ritmo; por isso o equilíbrio de quais monstros aparecem em cada mapa é o que protege a equipe.

    **Segunda fileira e avanço.** Os inimigos da segunda fileira atacam **somente se tiverem arma de longo alcance** (lanças, arco e flecha). Quando um inimigo da frente cai, um de trás pode **avançar para o lugar dele**. O mesmo vale para a equipe: quando um personagem da frente cai, um de trás pode avançar para o lugar vago, e isso **consome o turno do personagem que avança**. É a única troca de posição permitida durante a batalha.

    - **Uma ação por turno:** atacar com uma das mãos, conjurar um scroll, beber uma poção ou "Passar" (botão explícito, para quem quer abrir mão do turno sem esperar o tempo acabar).
    - **A HUD mostra de quem é a vez:** o slot do personagem ativo fica em destaque, com uma **barra de contagem regressiva**. Ao esgotar o tempo, aparece um aviso de "turno perdido".
    - **Só o personagem da vez age.** Clicar nas mãos dos outros não tem efeito durante a batalha. Selecionar um personagem para ver o inventário e abrir a ficha continuam permitidos, e **o tempo continua correndo com a ficha aberta**. **Trocar a posição dos personagens não é permitido durante a batalha**, exceto avançar para o lugar vago de um companheiro caído da frente (veja "Segunda fileira e avanço").
    - **Ordem dos turnos (proposta, a confirmar):** iniciativa do SRD, isto é, um d20 mais o modificador de Destreza de cada combatente, equipe e inimigos juntos, do maior para o menor. Os turnos dos inimigos são automáticos, sem tempo.
    - **Pausa (proposta):** o tempo pausa quando a aba do navegador fica oculta e quando um menu do jogo está aberto, para o jogador não perder o turno por algo fora do jogo. A ficha **não** pausa o tempo.
    - **Acessibilidade (proposta):** nas configurações, uma opção de tempo estendido ou sem limite, para quem não consegue jogar com pressão de tempo.

    **Inimigos à frente da equipe.** Pode haver de **1 a 4** inimigos na casa à frente da equipe, agrupados em **pares** (interpretação a confirmar): 1 inimigo fica sozinho; 2 formam uma fileira de 2; 3 formam uma fileira de 2 e, atrás, 1; 4 formam um bloco 2 × 2.

    **Ataque sem escolha de alvo.** O jogador não escolhe o alvo. Ao clicar na arma que está usando, o personagem ataca o **primeiro inimigo exatamente à frente dele** (o da mesma coluna, na fileira inimiga mais próxima). Se não houver inimigo na sua coluna, o ataque acerta o **inimigo mais próximo**.

    - Armas de **longo alcance** (arcos, bestas, armas de arremesso), que os personagens da **fileira de trás** podem usar, atacam **qualquer inimigo, escolhido ao acaso**.
    - **Lanças empunhadas** (não arremessadas) atacam os inimigos da **primeira fileira** inimiga, mesmo nas mãos de um personagem de trás.

    **Magias e preces.** Contra inimigos, o alvo é **escolhido ao acaso**. Quando o alvo é **amigo** (curas e melhorias), o jogador o escolhe **clicando na foto** do personagem na janela da equipe.

    **Ataques dos inimigos.** Cada inimigo ataca quem está **à sua frente, no início da fileira** (o personagem da frente da sua coluna). Se esse personagem cair, o ataque passa ao **próximo da mesma fileira** (o de trás). Interpretação a confirmar: aqui "fileira" é a linha de personagens à frente de cada inimigo, da frente para trás.

    **Fuga.** A equipe foge andando **para trás ou para os lados**, até colocar uma casa vazia entre ela e os inimigos. **Apenas girar** não é fuga: a equipe deixa de atacar e continua sofrendo dano se estiver em casa adjacente.

11. **Equipamento e silhueta.** O jogador encontrará nas masmorras peças como botas, elmos, braceletes, peitorais, espadas e escudos. Cada personagem tem uma **silhueta de pessoa** com **slots nas partes do corpo** onde as peças se encaixam.

    - **Slots do corpo (proposta inicial):** cabeça (elmo), pescoço (amuleto), tronco (armadura, peitoral), braços (braceletes), mãos (luvas), pernas (grevas), pés (botas) e dois dedos (anéis). Costas (capa) e cintura (cinto) ficam para uma segunda versão. As **duas mãos** que seguram armas, escudos, scrolls e poções são as mesmas do slot do personagem e aparecem também na silhueta.
    - **Onde aparece (implementado):** no bloco "Equipamento" da ficha do personagem (duplo clique), logo abaixo do resumo e acima dos atributos: uma silhueta com **11 slots** ao redor, e linhas pontilhadas apontando para cada parte do corpo. À esquerda: cabeça, braços, mão direita, anel direito e pernas; à direita: pescoço, tronco, luvas, mão esquerda, anel esquerdo e pés.
    - **Como se equipa (implementado):** **clique na peça na bolsa** (janela de inventário): ela vai para o slot dela, e o que estava lá volta para a bolsa. Os anéis vão para o primeiro dedo livre. **Clique numa peça vestida** na silhueta para guardá-la na bolsa. A Classe de Armadura da ficha é recalculada na hora.
    - **Classe de Armadura:** o SRD não tem armadura por peças (só uma armadura de corpo e um escudo). Proposta: o **tronco** define a base pela tabela de armaduras do SRD (leve, média, pesada, com os limites de Destreza), o **escudo** soma +2, e as **peças complementares** (elmo, braceletes, luvas, grevas, botas) somam +1 apenas se forem reforçadas ou mágicas, com um teto de Classe de Armadura para preservar o equilíbrio. Valores a calibrar.
    - **Proficiência:** usar armadura ou escudo sem proficiência impõe as penalidades do SRD.
    - **Itens** são dados puros, com modelo, espaço onde se encaixam e modificadores, e podem vir de um `ItemProvider` (predefinidos agora; NFTs no futuro).

12. **Heróis encontrados na masmorra.** (Decisão antiga, substituída em 15/12/2026: os personagens AGORA sobem de nível; veja a seção "Níveis e experiência".) Os personagens básicos eram de nível 1 e não subiam. O progresso do jogador vem de **encontrar na masmorra heróis melhores** do que os da sua equipe e **trocá-los** por membros atuais, além de encontrar equipamento. Quando o web3 chegar, os heróis de nível mais alto serão **NFTs**. Por isso o **nível** é um dado do personagem (imutável) e as regras precisam calcular heróis acima do nível 1 (bônus de proficiência, Vida, magias e traços de classe por nível).

13. **Trocar e gastar itens.** O que o personagem segura e veste **pode ser trocado**: se ele encontra uma arma ou um escudo melhor, clica no item na bolsa e troca o que está na mão (o item antigo volta para a bolsa, e se não houver espaço a troca é cancelada). Para guardar o que está na mão sem trocar, o botão **↓** no canto da mão (o botão direito sobre a mão é só um atalho opcional). O clique normal na mão fica reservado para a ação do item no combate. Os ícones do HUD vêm dos dados do personagem, então mudam sozinhos quando o item muda. As armas **desgastam e podem quebrar**, obrigando a trocá-las. Isso exige que o item deixe de ser só um "id" e passe a ser uma **instância** (veja abaixo).

    - **Instância de item (já aceita pelo esquema).** Um item guardado em mão, equipamento ou bolsa é o id em texto (`"longsword"`, item novo) ou uma instância `{ "id": "longsword", "durability": 52 }`; as moedas são uma pilha `{ "id": "gold_coin", "count": 7 }`. Itens NFT futuros usarão o mesmo formato, com a origem do token e modificadores validados. A durabilidade é **progresso do jogo** (muda), e não identidade do item. O catálogo já traz a durabilidade máxima proposta de cada arma, mas o desgaste em si ainda não é aplicado.
    - **Durabilidade das armas (proposta, regra própria: o SRD não tem desgaste de armas).** Cada arma tem uma durabilidade máxima conforme o tipo: adaga 40; espadas 60; machados 50; martelos e maça 70; lança 40; bordão 30; arcos e bestas 40; funda 30. Cada **ataque** com a arma gasta **1 ponto** (acertando ou errando). O ícone ganha uma **barrinha de durabilidade** (verde, amarela e vermelha) e, abaixo de 25%, um aviso de que a arma está quase quebrando.
    - **Arma quebrada (proposta).** Ao chegar a 0 a arma fica **quebrada**: não ataca mais (o personagem luta desarmado) e o ícone aparece rachado, até ser trocada ou **consertada** (por exemplo, com um kit de conserto encontrado na masmorra). Uma arma quebrada não desaparece. Isso evita frustração e protege itens NFT, que nunca devem ser destruídos.
    - **Escudos e armaduras:** na primeira versão não desgastam.

14. **Fadiga, peso, comida e descanso.** *Tudo isto está implementado (`party-fatigue.js`), com valores em proposta, a calibrar: itens usáveis, peso e carga, gasto de Fadiga por passos, esgotamento, descanso com vigília e ataque durante o descanso. Falta ligar o gasto de Fadiga às ações de combate quando o combate existir.* Os personagens se cansam ao andar e ao lutar. Quando a Fadiga chega a zero, passam a perder Vida a cada ação. Voltam a se recuperar descansando, comendo ou bebendo uma poção.

    - **Peso e carga (implementado).** Todo item tem um peso em libras (SRD 5.1 para armas, armaduras, escudo e poção; valores próprios para peças, chaves, Mapa e moedas, que pesam 0,02 cada). A ficha mostra a **Carga** (peso carregado / limite) e a destaca em amarelo (sobrecarregado: acima de **5 × FOR**) ou em vermelho (muito sobrecarregado: acima de **10 × FOR**), os limites da regra opcional do SRD. Com o equipamento inicial, todos começam sem sobrecarga (Durgan 63 de 75 lb, Helga 57,5 de 65, Cassian 66 de 80, Elara 19 de 65, Sylvar 15 de 40, Aelindra 7 de 40, já contando a ração inicial de 2 lb).
    - **Itens usáveis (implementado).** Clicar numa poção ou comida na bolsa a usa no dono da bolsa: **Poção de Cura** (2d4 + 2 de Vida), **Poção de Vigor** (+10 de Fadiga) e **Ração** (+6 de Fadiga). O item só é gasto se houver o que recuperar (Vida ou Fadiga já cheias avisam e não gastam). Em batalha, usar um item consumirá o turno do personagem.
    - **Fadiga ao andar (proposta).** Cada personagem gasta **1 de Fadiga a cada `(40 + 5 × modificador de CON)` passos** (mínimo 20), e a carga acelera o gasto: leve ×1, sobrecarregado ×1,5 e muito sobrecarregado ×2,5 (os passos por ponto são divididos por esse fator). Com a Fadiga máxima igual à Constituição, uma barra cheia dura cerca de **750 passos** para o Durgan, **880** para a Helga, **700** para o Sylvar, o Cassian e a Elara, e **585** para a Aelindra. Como referência real, em um jogo anterior o jogador deu 1.318 passos em cerca de 1,7 mapa (69% do mapa 2 explorado), ou seja, uns 780 passos por mapa: a ideia é cada personagem precisar de **mais ou menos uma refeição ou um descanso por mapa**.
    - **Fadiga em combate (proposta).** Golpes com arma gastam pouco: **1 ponto de Fadiga a cada 5 golpes** (arma leve ou de uma mão, e golpe sem arma) ou **a cada 4 golpes** (arma pesada ou de duas mãos, como o montante, os arcos e as bestas). Cada personagem tem a sua contagem (`PartyFatigue.weaponStrike`, constantes em `STRIKES_PER_FP`); sem Fadiga, o golpe que cobra custa 1 de Vida. Conjurar gasta **1 por nível da magia** (truque: 1). Fugir segue o custo por passo.
    - **Fadiga zero (proposta).** O personagem perde **1 de Vida a cada 8 passos** e **1 de Vida a cada ação de combate** (atacar ou conjurar). O esgotamento **não mata sozinho**: a Vida para em 1 (decidido), e só o dano de combate pode matar. A HUD mostra o aviso **"Exausto"** no slot.
    - **Descanso (implementado, valores a calibrar).** Um botão na tela e a tecla **R** iniciam o descanso, que só vale sem inimigos em casa adjacente. O descanso tem **uma vigília por personagem presente** (4 com a equipe completa; a equipe pode ter vagas e personagens novos), **na ordem da formação** (frente-esquerda, frente-direita, trás-esquerda, trás-direita). Cada vigília recupera **25% da Fadiga máxima** de cada um, exceto de quem está de vigília, que recupera metade naquele período. Cada descanso recupera ainda **10% da Vida máxima** (mínimo 1). **O descanso não consome ração**: descansar e comer são dois caminhos separados para recuperar Fadiga. O descanso é **grátis, mas arriscado** (cada vigília pode ter um ataque); a ração é **segura, mas limitada**.
    - **Ataque durante o descanso (proposta).** Cada vigília tem **12% de chance** de um ataque (a calibrar por mapa). Se acontece, o personagem de vigília faz o **teste de vigília: d20 + modificador de INT + modificador de SAB + bônus de proficiência, se for proficiente em Percepção**, contra uma dificuldade que cresce com o mapa (proposta: 12 no mapa 1, mais 1 por mapa). **Resultado igual ou 5 acima da dificuldade:** a equipe está alerta e **ataca primeiro** (os inimigos perdem o primeiro turno). **Entre a dificuldade e 4 acima:** início normal. **Abaixo da dificuldade:** a equipe é **pega de surpresa** e os inimigos agem primeiro. Qualquer um dos resultados inicia o modo de combate.
    - **Tela do descanso (implementada).** Ao descansar, uma tela cobre o jogo por **cerca de 38 segundos** com um descanso completo: uma imagem fixa com três silhuetas dormindo enroladas em cobertas no chão da masmorra e uma, de capuz e casaco comprido, sentada contra a parede fazendo a vigília, à luz de uma tocha e de uma lanterna. A tela **surge em fade in lento (3 s)**, como os personagens adormecendo, e a primeira frase vem 1,5 s depois. Frases no alto da imagem se alternam: **"Fulano vigia enquanto a equipe dorme"** e **"A vigília de Fulano passou em segurança"**, uma dupla por vigília, na ordem da formação, e no fim "A equipe descansou". **Cada frase fica o tempo de ser lida** (1 s + letras ÷ 18, no mínimo 2,5 s; cerca de 3,5 a 4 s por frase, como nas legendas de vídeo). **Sem ataque**, a tela se apaga em **fade out lento (3 s)** e o aviso final aparece. **Com ataque**, a tela mostra o aviso ("Fulano ouviu algo se aproximando no escuro!") e o resultado prático (percebeu a tempo, acordou a tempo ou foi pega de surpresa), **sem número nenhum**, e então um **clarão branco** cobre tudo em 1,4 s e, no auge, **tudo desaparece de repente**, levando o jogador direto à ação do ataque (o combate ainda não existe: hoje só aparece o aviso). Durante a tela, o teclado do jogo fica bloqueado, e o mouse é coberto pela própria tela. O efeito do descanso vale na hora. Os tempos são constantes em `rest-scene.js` (`READING` e `FADE`), fáceis de ajustar.

15. **Textos e idiomas (implementado, em fases).** Nenhum texto que o jogador lê fica escrito direto no código: tudo vem de arquivos de idioma em `js/i18n/` (hoje só `pt-BR.js`, o idioma-base; um `en.js` entra depois, copiando as chaves). No código se usa `I18n.t('chave', { nome: valor })`, e `I18n.tg('chave', gênero, ...)` para textos que dependem do gênero do personagem (**"está cansado" / "está cansada"**, "exausto" / "exausta"; as variantes ficam em chaves terminadas em `.male` e `.female`). Se faltar uma chave no idioma escolhido, aparece o texto em português; se faltar nos dois, aparece a própria chave. O nome de cada item (`ItemCatalog.get(id).name`) é lido do arquivo de idioma na hora, então trocar de idioma troca os nomes. O relatório `node tests/i18n-audit.js` lista, por arquivo, o que ainda está escrito direto no código, e o teste `tests/i18n.test.js` confere que toda chave usada no código existe no dicionário e que não sobra chave sem uso.
    - **Fase 1 (pronta):** o motor, os nomes dos itens, o descanso (tela e avisos), a fadiga e "Vaga livre".
    - **Fase 2 (falta):** HUD da equipe, janela de bolsa e ficha (rótulos, seções, tooltips), e os dados de regras (classes, raças, habilidades, traços e suas descrições, em `character-rules.js`, o maior bloco).
    - **Fase 3 (falta):** o código antigo (`interactions.js`, `hitboxes.js`, `game.js`, `ui/hud.js`, rosa dos ventos em `core/config.js`), os textos fixos do `index.html` (por atributos `data-i18n`) e os temas do gerador de masmorras. Depois, o seletor de idioma na tela (e lembrar a escolha).
    - Não entram na tradução: mensagens para o desenvolvedor (erros de validação e do Console) e os nomes próprios dos personagens predefinidos.
16. **A matemática do jogo fica oculta.** O jogador **nunca vê números de rolagem de dados** (d20, dificuldade, bônus somados) para nenhuma ação ou acontecimento: só recebe o resultado prático ("percebeu os inimigos a tempo", "foi pega de surpresa", e, no combate, acertou ou errou e o efeito). Os números existem nos dados (para testes e para o combate), mas não em nenhum texto: o teste `tests/rest-scene.test.js` confere que nenhuma frase do descanso tem dígito de rolagem, e o `i18n.test.js` que o dicionário não tem texto de rolagem. A **ficha** continua mostrando atributos, bônus e estatísticas, como definido na diretriz 6 (decisão em aberto: esconder também a CD das magias, o ataque de magia e a iniciativa).
17. **A equipe muda durante a jornada.** Personagens podem sair (morrer, ir embora) e outros entrar (heróis encontrados na masmorra). O estado da equipe já tem `removeMember` (a vaga fica livre, a seleção passa ao seguinte, a equipe nunca fica vazia) e `replaceMember` (valida os dados do novo personagem). Tudo o que mostra nomes ou contagens (vigília, avisos, frases) lê a equipe **do momento**: com 3 pessoas há 3 vigílias, com 1 só a frase muda ("A vigília é toda de Fulano"), e um herói novo aparece com o nome dele, na ordem da formação. As vagas livres aparecem na tela como "Vaga livre", mantendo as outras posições no lugar. Os itens de quem sai vão junto com ele (destino deles é ponto em aberto). Trocar de lugar com uma vaga livre ainda não existe. **Morte (decidido):** quem chega a 0 de Vida em combate (golpe ou veneno) **cai** e continua no próprio slot, escurecido, até o fim da batalha (nesse tempo não há vaga vazia e não se troca de lugar). Quando a luta acaba (vitória ou fuga), aparece a **tela da morte** (`DeathScene`, `js/party/death-scene.js`: a cena `assets/ui/dead_scene.png` de 640×400 com o título e o aviso no alto e mais nada por cima do herói caído, em fade in); com a tela cheia o morto sai da equipe (`PartyDeath`, `js/party/party-death.js`), e a tela se dissolve de volta à exploração com a vaga **vazia**. Depois da batalha qualquer sobrevivente pode ir para a vaga (arrastar o rosto ou o ⇄ até ela); no futuro, um personagem que apareça também. Não fica corpo no mapa. A bolsa, as mãos e as peças do morto (chaves, Mapa e moedas incluídos) passam para os vivos; o que não couber nas bolsas se perde. Na **derrota** (todos caídos) vale a tela de derrota, e a nova partida recomeça com a equipe inicial completa. O **descanso** acompanha o tamanho da equipe: cada vigília recupera sempre 1/4 da Fadiga, e a Vida recuperada é proporcional (3 vivos = 75%, 2 = 50%, 1 = 25% do que 4 recuperam); a tela de descanso troca de imagem (`assets/ui/rest_scene_<n>.png`, n = 1 a 3 pessoas; sem o arquivo usa a de 4). **Dormir sozinho** tem outra regra (`PartyFatigue.SOLO`): a emboscada é mais provável (40% no salão, 18% no corredor, 7% no beco), quem dorme é sempre pego de surpresa, mas a noite em paz recupera a Fadiga toda e 30% da Vida, e o fim do descanso diz que ele teve uma ótima noite de sono.

18. **Itens na masmorra (primeira versão implementada: itens soltos no chão; baús e itens mágicos ainda não; os pergaminhos já existem).** Moedas, chaves e o Mapa continuam como estão. Os demais itens são **encontrados** na masmorra, em dois grupos, e a primeira versão (8 a 9 itens por mapa) foi considerada **demais** e reduzida. Tudo abaixo é proposta a calibrar.

    - **Objetivo de design.** Recuperar Fadiga com **rações e poções** (efeito imediato e seguro) é o caminho preferido, mas poucas, porque os itens são **raros**. O descanso é lento, arriscado e **a tela de descanso é sempre completa, sem botão de pular (decidido)**, para o jogador não abusar dele. O resto da Fadiga vem do descanso.
    - **As contas.** Com os 780 passos por mapa medidos, a equipe gasta cerca de **63 pontos de Fadiga por mapa** (Durgan 15,6; Helga 14,2; Sylvar 15,6; Aelindra 17,3) e cerca de 88 se explorar quase tudo. A Ração dá +6 e a Poção de Vigor +10. **Medido em 30.000 mapas simulados:** os itens devolvem **18,5 pontos por mapa, cerca de 30% do gasto** (as 3 rações dão 18; as poções de vigor, raras, o resto). **O resto, uns 70%, vem do descanso (cerca de 0,8 descanso por mapa).** Se isso ficar duro demais, as alavancas são `SUPPLIES` (rações por mapa) e `TREASURE` (chance e garantia dos tesouros) em `loot-tables.js`. As 3 rações pesam 6 lb por mapa.
    - **Quantidade por mapa.** **Suprimentos: 3 rações e 2 Poções de Cura em todo mapa** (as batalhas tiram bastante Vida; as poções dos tesouros vêm além dessas). **Tesouros (armas, peças de armadura, poções e pergaminhos mágicos): raros, um a cada duas ou três masmorras (decidido).** O sorteio dá **25% de chance por mapa, e depois de 2 mapas seguidos sem tesouro o seguinte tem um garantido** (nunca mais de 2 seguidos sem); quando há tesouro, 15% de chance de vir um segundo. **Medido em 30.000 mapas: tesouro em 43% dos mapas, a cada 2,3 mapas em média, e 3,5 itens por mapa** (3 rações e 0,5 tesouro). A decisão "este mapa tem tesouro?" é tomada **uma vez por mapa** (`LootRules.planMap`, chamada pelo gerador antes das tentativas de gerar o mapa) e a memória entre mapas zera em "Gerar Nova Masmorra" (`resetState`). Moedas, chaves e Mapa não entram na conta.
    - **Raridade por profundidade (Comum / Incomum / Raro / Mágico).** Mapas 1 e 2: 75 / 22 / 3 / 0 %. Mapas 3 e 4: 55 / 35 / 9 / 1 %. Mapa 5 em diante: 40 / 40 / 17 / 3 %.
    - **Tabelas de tesouro (dados puros, em `js/items/loot-tables.js`).** Cada entrada tem o id do item, o peso do sorteio, o mapa mínimo e o máximo de cópias por mapa. **Comum:** Poção de Cura, adaga, espada curta, maça, machadinha, lança, bordão, martelo leve, funda, dardo, armadura de couro, acolchoada, botas e luvas de couro, anel de cobre. **Incomum:** Poção de Vigor, espada longa, rapieira, arco curto, besta leve, machado de batalha, martelo de guerra, couro batido, peles, camisão de malha, escudo, elmo, braceletes e grevas de ferro, amuleto de bronze. **Raro:** montante, arco longo, besta de mão, brunea, peitoral, cota de anéis, meia-armadura (mapa 4 em diante), cota de malha (mapa 4), talas e placas (mapa 5). **Mágico:** vazio por enquanto (cai para o raro). A ração não está nas tabelas: é suprimento.
    - **Onde ficam.** O gerador os coloca depois das chaves e moedas, nas mesmas áreas: **salas**, **becos sem saída** e **passagens secretas**, com reserva de lugar como as moedas (nunca na casa de partida, de portas, de botões ou de chaves). Os comuns ficam sobretudo nas salas (60%); os raros e mágicos preferem os lugares escondidos (50% em beco ou passagem secreta). **Na prática**, as passagens secretas livres são raras (cerca de 0,5 por mapa) e o gerador já as usa para o Mapa Encantado e para as moedas, então o esconderijo dos itens são os **becos sem saída** (medido: 40% dos comuns e 46% dos raros).
    - **Como aparecem.** No chão do mapa 3D, como as chaves e moedas, usando **o próprio ícone de pixel art do item** sobre uma sombra, sem arte nova para cada item. A raridade vira um brilho: comum sem brilho, incomum verde, raro azul, mágico roxo. O nome aparece ao passar o mouse (dica do navegador, sem números). **Implementado:** a imagem do chão é o ícone ampliado 3× sobre uma sombra, e o brilho se apaga antes da borda da imagem.
    - **Arte dos itens (a arte final será criada por você; as provisórias e a mecânica já estão prontas).** Cada item usa **até duas imagens**, com o nome do arquivo igual ao **id do item**: (1) o **ícone**, `assets/items/<id>.png` (obrigatório; hoje 24×24 provisório gerado por código; aparece nos slots da bolsa, das mãos e da silhueta); (2) a **arte de chão**, `assets/items/floor/<id>.png` (opcional; **160×112**, vista de cima, fundo transparente, como a arte das suas chaves). **Se a arte de chão existir, o jogo a usa; se não, volta ao ícone ampliado 3× com uma sombra.** Já existe uma arte de chão **provisória para os 41 itens** (deitados, inclinados, poções de lado, com sombra suave), que você substitui item por item. Para a arte não ser pixel art há dois interruptores de uma linha: `--item-art-rendering` em `css/party.css` (ícones) e `ITEM_FLOOR_ART_SMOOTHING` em `js/render/objects.js` (chão); e `ITEM_FLOOR_ART_GLOW` desliga o brilho de raridade por trás da arte. O guia completo está em `docs/arte_itens.md`, o gabarito em `docs/gabarito_chao.png` e a galeria (mostra o que falta) em `docs/galeria_itens.html`. **Para testar a arte** sem esperar o sorteio, no Console: `DevItems.drop('longsword')` (à frente do jogador), `DevItems.drop('longsword', { tier: 'rare' })`, `DevItems.dropAll()` (um de cada), `DevItems.clear()`. Chaves, Mapa e moedas têm o seu próprio desenho (`assets/keys`, `assets/objects`). **Faltam** arte para pergaminhos, itens mágicos e os extras que vierem. Orientação da arte de chão (topo/baixo): a confirmar no primeiro teste, com o gabarito.
    - **Como se pega.** Clique a até 1 casa de distância, como moedas e chaves. O item vai para a bolsa do personagem **selecionado** (se estiver cheia, para o próximo com espaço; se todas estiverem cheias, fica no chão com um aviso). O peso conta na hora: pegar tudo cansa mais.
    - **Empilhar.** Rações e poções do mesmo tipo **empilham** (até 5 por espaço da bolsa), para não lotar as bolsas (**implementado**: `receive` junta numa pilha que tenha espaço antes de ocupar um slot novo, mesmo com a bolsa cheia; a janela de bolsa mostra o número da pilha).
    - **Qualidade.** Armas encontradas **já vêm com a durabilidade parcialmente gasta (de 50% a 100% do máximo)** (implementado; o desgaste em si ainda não existe), e as mágicas com um bônus nos campos da instância do item (`{ id: 'longsword', bonus: 1 }`), o mesmo formato previsto para os NFTs.
    - **Pergaminhos mágicos (primeira versão pronta, decidida com você).** Item de bolsa de uso único, empilha até 5, **com o nome visível** (sem identificação). **Só lê quem conjura:** classe com magia e nível suficiente (hoje Helga e Aelindra; Cassian e Elara só a partir do nível 2). Quem não conjura recebe o aviso e o pergaminho fica guardado. O pergaminho **não se gasta se não houver efeito** (equipe sem ferimentos, descansada ou sem nada oculto). Três pergaminhos: **Curar Ferimentos** (`scroll_healing`, incomum: cura o personagem mais ferido da equipe, 1d8 + modificador de quem lê, resultado oculto), **Vigor** (`scroll_vigor`, incomum: +5 de Fadiga em cada personagem presente) e **Detectar o Oculto** (`scroll_detect`, raro: **visão mágica** sobre a masmorra, e **nada no minimapa**: uma vinheta púrpura nas bordas da tela e estrelinhas que cintilam devagar na frente das paredes onde há uma passagem secreta ainda não descoberta; dura 120 passos, se apaga aos poucos nos últimos 12 e termina ao trocar de mapa; código em `js/render/magic-sight.js`, camada própria que não captura o mouse; no futuro vale também para magias e armadilhas ocultas). Arte provisória do ícone e do chão já existe; ids em `docs/arte_itens.md`. *Falta (próximas etapas):* pergaminhos de combate (junto do combate), Luz, e escolher o alvo da cura em vez de automático.
    - **Outros itens a imaginar (para você escolher):** kit de curativos (estabiliza e cura pouco), tocha (aumenta a luz), gazua (abre uma fechadura sem chave; só o ladino), chave-mestra, antídoto, água benta, óleo (para queimar), corda, comida especial (mais Fadiga que a ração).
    - **Depois da primeira versão.** Baús (alguns trancados com as chaves de ferro e de ouro, talvez com armadilhas), objetos largados por inimigos (mesmas tabelas, raridade pelo inimigo) e talvez comerciantes. Todo item novo precisa de um id, um peso, um ícone e uma chave `item.<id>` no arquivo de idiomas.
    - **Arquivos que vou precisar para implementar** (anexados, porque o link raw demora a atualizar): `js/dungeon/generator.js`, `js/render/objects.js`, `js/render/first-person.js` (o laço que desenha chaves e moedas), `js/core/config.js` e `js/render/hitboxes.js`.

### Decisões já tomadas

- Combate **por turnos**, com **10 segundos** por ação e perda do turno se o tempo acabar.
- O contador de tempo só aparece quando a equipe está **de frente** para os inimigos, em casa adjacente; o tempo **corre com a ficha aberta**.
- Com os inimigos em casa adjacente e a equipe **não de frente**, só os inimigos atacam, **de tempos em tempos** (proposta: rodadas de 8 s, carência de 3 s). A equipe só fica a salvo com **uma casa vazia** entre ela e os inimigos.
- **Andar para trás ou para os lados é livre** e encerra o contador; se o inimigo avançar ou a equipe voltar a avançar, o contador e os turnos voltam.
- **Não se troca a posição** dos personagens durante a batalha, exceto avançar para o lugar vago de um companheiro caído da frente (consome o turno de quem avança).
- **De 1 a 4 inimigos** à frente da equipe, agrupados em pares. Os da segunda fileira só atacam com arma de longo alcance, e um deles pode avançar quando um da frente cai.
- **Sem escolha de alvo:** a arma ataca o primeiro inimigo exatamente à frente (sem inimigo na coluna, o mais próximo); armas de longo alcance de quem está atrás atacam ao acaso; lanças empunhadas atacam a primeira fileira inimiga.
- **Magias contra inimigos:** alvo ao acaso. **Curas e melhorias:** o jogador clica na foto do aliado.
- **Ataques dos inimigos:** quem está à frente do inimigo, no início da fileira; se cair, o próximo da mesma fileira.
- **Fuga** andando para trás ou para os lados; girar não é fuga.
- Os 6 personagens básicos começam no **nível 1 e evoluem até o 10** (veja "Níveis e experiência"); recrutas entram no nível médio da equipe. Heróis de nível alto serão NFTs no futuro.
- **Itens** (espadas, escudos, peças de armadura) também poderão ser NFTs no futuro.
- **Poções e comida são usáveis** pela bolsa (clique): Poção de Cura, Poção de Vigor e Ração. Todo item tem **peso**, e a ficha mostra a **carga** com os limites do SRD (5 × FOR e 10 × FOR).
- **Cada personagem começa com 1 ração** na bolsa (decidido), para comer quando quiser (clique na bolsa: +6 de Fadiga). **O descanso não consome ração** (decidido): descansar é grátis, mas arriscado; a ração é segura, mas limitada.
- **Textos em arquivos de idioma** (`js/i18n/`), com variantes por gênero; **nenhum número de rolagem é mostrado ao jogador**; a equipe pode ter vagas e personagens novos (diretrizes 15 a 17).
- **A tela de descanso é sempre completa, sem opção de pular** (decidido): o descanso deve custar tempo para o jogador preferir rações e poções, de efeito imediato.
- **Arte dos itens:** a final será criada pelo jogador; o jogo já usa `assets/items/floor/<id>.png` quando existe (160×112) e volta ao ícone quando não existe, com arte provisória para os 41 itens e a ferramenta `DevItems` para testar (diretriz 18).
- **Combate (Etapas 1, 1b, 2, 3, 4 e 5 prontas; plano completo em `docs/plano_combate.md`):** o inimigo aparece em pé na casa à frente, com perspectiva e escurecimento pela distância, **animado por sprites** (uma fileira de 10 quadros de 128×128 por animação, com o golpe no 5º quadro): **parado, balançando em posição de ataque** e **atacando** (recua, avança e golpeia); os três inimigos também têm **animação de morte** (cai, fica no chão e some; a aranha ainda usa a queda simples até ganharem a arte: coloque `<id>_death.png` e a entrada `death` no catálogo). Quando o golpe acerta, **sangue jorra na diagonal** pela tela (**arte em pixel art**: `assets/fx/blood.png`, uma fileira de 10 quadros de 140×150 montada por `python3 tools/montar_efeito.py sangue` a partir da grade 2×5 `assets/fx/blood_grade.png`; sem a imagem, cai no efeito desenhado por código; a mordida que envenena solta uma **explosão de gosma verde**, também em pixel art: `assets/fx/venom.png`, `python3 tools/montar_efeito.py veneno`); quando erra, **vento passa na diagonal** (também em pixel art: `assets/fx/wind.png`, por `python3 tools/montar_efeito.py vento`, grade com fundo preto). A casa do inimigo bloqueia a passagem. Goblin, esqueleto e aranha com arte definitiva, montada por `python3 tools/montar_inimigo.py <id> parado=<grade.png> ataque=<grade.png> morte=<grade.png>` a partir de grades 2×5 feitas por IA (para trocar a arte, rode o script com as novas grades ou substitua os PNGs de `assets/enemies/`); `tools/gerar_inimigos.py` guarda o gerador provisório antigo. Código em `js/combat/` e `js/render/{enemies,combat-fx}.js`. Para ver no Console: `DevEnemies.spawn('goblin')`, `DevEnemies.attack('hit')` ou `'miss'`, `DevEnemies.clear()`. **Grupos (Etapa 1b pronta):** até **4 inimigos na mesma casa**, em 2×2 como a sua formação (sozinho fica no centro), cada um com a sua animação em fase própria; o grupo ataca um depois do outro. No Console: `DevEnemies.spawnGroup('goblin', 4)` e `DevEnemies.attackGroup('mixed')`. **Ataque dos personagens (Etapa 2 pronta):** clique no inimigo (o personagem selecionado ataca) ou o botão ⚔ do cartão; acerto e dano do SRD ocultos, só o resultado prático aparece; a fileira de trás só é atingida por arma de alcance ou magia, ou depois que a da frente cai; o inimigo ferido pisca, treme e mostra barra de vida, e ao morrer cai e some; a arma desgasta e pode quebrar; **a retaguarda da equipe só ataca com arma de alcance ou magia**, e **arco, besta e funda gastam munição** (flecha, virote e projétil de funda: pilha de até 20 num slot, achados soltos no chão, 3 por mapa; **quem sabe usar arco ou besta já começa com a arma e 20 de munição**: Durgan e Cassian com arco longo e Helga com arco curto, na bolsa; **a fileira de trás começa com a arma de longo alcance já nas mãos** (Sylvar e Elara com arco curto, Aelindra com besta leve; as armas de corpo a corpo, rapieira, adaga e bordão, ficam na bolsa); `tools/gerar_municao.py` gera a arte provisória). **Turnos e ataque do inimigo (Etapa 3 pronta):** iniciativa, um turno por vez com contagem regressiva (15 s) e botão **Passar**, inimigos que atacam a frente primeiro e avançam quando estão longe, personagem **caído** em Vida 0, **vitória** com dobrões nos corpos e tela de **derrota**; em batalha não se anda (girar vale). Detalhes em `docs/plano_combate.md`. **Magias de ataque (Etapa 4 pronta):** painel de **Magias** abaixo do botão Descansar (aparece sozinho quando o personagem selecionado conhece magias, sem botão para abrir) (Aelindra: Raio de Fogo, Raio de Gelo, Dardo Mágico; Helga: Chama Sagrada, Raio Guia), custo de Fadiga, alcance de 4 casas e a fileira de trás, e quatro pergaminhos de ataque (Dardo Mágico, **Bola de Fogo e Bola de Gelo** na casa toda, **Relâmpago** na linha), cada elemento com a sua animação (dardos, fogo, gelo, raio, luz): os **dardos mágicos** já têm arte em pixel art (`assets/fx/arcane.png`, `python3 tools/montar_efeito.py arcano`; fundo preto, brilho que soma luz, uma cópia em cada inimigo atingido, maior nas magias de área); o **fogo** também (`assets/fx/fire.png`, `python3 tools/montar_efeito.py fogo`; fundo magenta, explosão, chamas e fumaça; vale para Raio de Fogo e Bola de Fogo); o **gelo** também (`assets/fx/ice.png`, `python3 tools/montar_efeito.py gelo`; raio de gelo que cristaliza e se estilhaça; vale para Raio de Gelo e Bola de Gelo); o **raio** também (`assets/fx/lightning.png`, `python3 tools/montar_efeito.py raio`; fundo preto, relâmpago cai do alto sobre cada inimigo atingido, o impacto no inimigo, brilho que soma luz; vale para o Relâmpago); e a **luz** (`assets/fx/holy.png`, `python3 tools/montar_efeito.py luz`; coluna de luz dourada que cai sobre o inimigo, o anel do impacto nele; vale para Chama Sagrada e Raio Guia). **Todos os cinco elementos têm arte em pixel art**, cada um com o desenho por código como reserva. *Ainda faltam* fuga, a emboscada do descanso e mais inimigos (Etapa 5). **Etapa 5 (pronta):** a **Aranha Gigante** ocupa a casa inteira (4 vagas) e sua mordida pode **envenenar** (veneno lento que continua depois da luta; só cessa com a **Poção contra Veneno** ou com a cura de um **clérigo**: a magia **Curar Ferimentos**, no menu ✦, ou o pergaminho lido por ele); botão **Fugir** (os inimigos perseguem); a **emboscada do descanso** agora vira batalha, com surpresa conforme a vigília; esqueleto e aranha têm **fraquezas e resistências** a tipos de dano. **Envenenado, o cartão do personagem fica verde-escuro até ele se curar; a cada Vida perdida por veneno o cartão dá um flash verde rápido e toca um grito curto de dor (`party/poison_tick_N`).** **Cura:** quando o clérigo cura alguém (magia Curar Ferimentos ou pergaminho), 28 estrelinhas brancas cintilantes, grandes, aparecem por 2 s sobre o cartão de quem foi curado. **Derrota:** quando todos caem, a tela de derrota mostra a cena `assets/ui/defeat_scene.png` (640×400) com o título no alto, o texto e o botão para recomeçar. Veja `docs/plano_combate.md`. **Inimigos no mapa:** goblins e esqueletos (esqueletos a partir do mapa 2; a aranha gigante, sozinha num salão, a partir do mapa 3) ficam esperando nos **salões** (grupos parados no meio, nunca no salão inicial nem no da saída) e como **guardiões dos becos sem saída**, uma casa antes de chaves, moedas e tesouros; cerca de um terço dos grupos dos salões é **desperto** e vai atrás da equipe ao vê-la em linha reta, e os demais esperam. **A batalha só inclui os inimigos ao lado ou à vista em linha reta (até 4 casas)**; os do resto do mapa não entram e a vitória não espera por eles. Ao entrar na batalha a tela ganha uma **borda vermelha pulsante e a faixa "BATALHA!"**, o cartão de quem joga mostra **SUA VEZ** (os demais escurecem) e **o som muda** (música e vento cedem; `assets/audio/bgm/battle.mp3` é opcional); ao sair, uma faixa avisa que o caminho está livre (ou que a equipe escapou). Os inimigos ficam no mapa até a troca de masmorra (`js/dungeon/spawns.js`, `js/combat/guardians.js`; a aranha gigante ainda não aparece). `node tests/spawns.test.js`.
- **Passar itens entre personagens (pronto):** qualquer item da bolsa, inclusive as moedas, pode ir para a bolsa de outro personagem, sem usar o botão direito. Dois jeitos: (1) o botão **→** no canto do slot abre uma lista com os outros personagens; (2) **arrastar o item até o rosto** do personagem (o cartão se destaca). Pilhas se juntam às do destino; se não couber tudo, passa o que couber e o resto fica (aviso diz); bolsa cheia recusa e nada muda. Armas mantêm a durabilidade; Mapa e chaves passam e o jogo continua os encontrando. **A pilha de moedas passa inteira, nunca dividida** (as moedas continuam sempre juntas): quem recebe vira o portador, e as próximas moedas vão para ele. Itens vestidos ou nas mãos precisam ser guardados na bolsa (↓) antes. Código: `PartyInventory.transfer` e `party-bag-hud.js`.
- **Itens na masmorra (primeira versão pronta):** 3 rações e 2 Poções de Cura em todo mapa e **tesouros raros (um a cada duas ou três masmorras, nunca mais de 2 seguidas sem)**, soltos no chão, sorteados por `loot-rules.js`, colocados pelo gerador (salas e becos), desenhados com o ícone do item e pegos por clique a até 1 casa (diretriz 18). Baús, pergaminhos e itens mágicos ficam para depois; moedas, chaves e Mapa continuam como estão.
- **O descanso mostra uma tela própria** (imagem fixa com as silhuetas dormindo e o vigia, frases no tempo de leitura, fade in e fade out lentos, e clarão branco quando há ataque).
- O `index.html` carrega todos os arquivos com `?v=número` (hoje `20261212a`); o número muda a cada entrega do `index.html`, para o navegador buscar os arquivos novos em vez de usar cópias antigas.
- A **Fadiga** é consumida ao andar (lida de `player.steps`, sem mexer no código de movimento) e, no futuro combate, em ações. Em zero, o personagem perde Vida, mas **o esgotamento nunca mata: a Vida para em 1** (decidido). Descanso (botão e tecla R), vigília e ataque durante o descanso estão implementados, com valores a calibrar (diretriz 14).
- **Níveis suportados: de 1 a 10** (evolução na partida, recrutas e NFTs). O motor calcula por nível e rejeita o que estiver fora da faixa.
- **Proficiências** com armas e armaduras são "tem ou não tem" (regra do SRD), e não habilidades com nível.
- Cada personagem tem uma **silhueta de equipamento** com slots nas partes do corpo (implementada na ficha).
- **Classe de Armadura:** o tronco define a base pela tabela do SRD, o escudo soma +2 e as peças **de ferro** somam +1 cada (as de couro e o amuleto e o anel, 0), com teto de 22. Valores a calibrar.
- **Não há inventário geral:** cada personagem tem a sua bolsa, e a janela de inventário mostra a do personagem selecionado.
- Um item guardado é o **id** ou uma **instância** `{ id, count?, durability? }` (moedas empilham até 99 por pilha).
- A janela de inventário mostra a **bolsa do personagem selecionado**, com o título "Inventário | Nome" (implementado).
- **Mapa e chaves** vão para a bolsa do personagem **selecionado**, que tem uma **borda branca** no slot (já implementado).
- A **primeira moeda** segue essa mesma regra; **as moedas seguintes vão sempre para o personagem que já tem a primeira**.
- O que o personagem segura **pode ser trocado** por itens encontrados, e as armas **desgastam e quebram** (regras de desgaste em proposta, na diretriz 13).
- Os personagens **trocam de lugar** na formação (diretriz 5), fora de batalha, por arrasto ou pelo botão **⇄**.
- **Nenhuma ação depende do botão direito** (conflito com o menu do navegador; não existe em telas de toque): trocar de lugar usa arrasto ou ⇄, e guardar o item da mão usa o botão ↓. O botão direito na mão fica como atalho opcional.

### Pontos em aberto (decidir antes de programar)

1. **Versão do SRD:** 5.1 (2014, "raças") ou 5.2.1 (2024, "espécies"). Proposta: 5.1.
2. **Heróis encontrados:** como aparecem (sala, herói preso, evento)? Custam moedas? Que nível aparece em cada mapa? O herói substituído é descartado ou fica guardado? O herói encontrado vem com equipamento?
3. **Calibrar as peças:** quantas peças de ferro somam +1 de Classe de Armadura (hoje elmo, braceletes e grevas, até +3), o teto de 22, e quais peças terão propriedades mágicas (resistências, atributos). Os slots (11) já estão definidos e implementados.
4. **Fadiga (valores):** passos por ponto de Fadiga (40 + 5 × mod de CON) e os multiplicadores de carga, custos de combate (1 ou 2 por ataque, 1 por nível de magia), e a Fadiga zero (1 de Vida a cada 8 passos ou ação de combate).
5. **Descanso e vigília (valores):** 4 vigílias na ordem da formação, 12% de chance de ataque por vigília, Vida recuperada por descanso (10%), e o teste de vigília (d20 + INT + SAB + proficiência em Percepção) com dificuldade 12 + 1 por mapa e as três consequências (ataca primeiro, normal, surpresa). Onde se acha comida na masmorra (a equipe começa com 1 ração por personagem, e só comer a gasta; reposição ainda não existe) e quanta.
6. **Itens na masmorra (valores):** rações por mapa (3), chance de tesouro (25%) e garantia (depois de 2 mapas sem), raridade por mapa, tabelas, e se os itens ficam **soltos no chão** na primeira versão (feito) com **baús** (trancados, com armadilhas) só depois.
7. **Itens (detalhes):** pilhas de 5 para rações e poções; durabilidade inicial das armas achadas (50% a 100%); quais **pergaminhos** entram primeiro (Curar Ferimentos, Detectar Magia, Luz, Revelar passagens secretas); e quais **outros itens** imaginar (kit de curativos, tocha, gazua, chave-mestra, antídoto, água benta, óleo, corda, comida especial).
8. **Itens:** categorias, raridade e tabela de itens encontrados em cada mapa; quais armas têm duas mãos, alcance ou arremesso.
9. **Ordem dos turnos:** iniciativa do SRD, com equipe e inimigos misturados (proposta), ou a equipe inteira primeiro, na ordem da formação, e depois os inimigos? Quando o contador volta (o inimigo avançou ou a equipe voltou a avançar), a ordem recomeça do início ou continua de onde parou?
10. **Pausa do tempo:** pausar com a aba oculta e com menu aberto (proposta)?
11. **Detalhes de alcance:** a lança empunhada de quem está atrás escolhe o alvo ao acaso entre os da primeira fileira, ou usa a sua coluna? Armas de longo alcance de quem está na frente atacam o inimigo à frente ou ao acaso? Armas corpo a corpo comuns nas mãos de quem está atrás têm algum efeito (proposta: nenhum)?
12. **Magias em aliados:** como é o clique? (proposta: clicar no scroll ou na magia e, em seguida, na foto do aliado, tudo dentro dos 10 segundos). Um aliado derrotado pode receber cura?
13. **Calibrar o ritmo dos inimigos** com monstros reais: rodadas de 8 s e carência de 3 s fora do contador, perseguição de 1 casa a cada 4 s, e se o avanço de um inimigo consome o turno dele (proposta: sim, no lugar do ataque).
14. **Detalhes da bolsa:** se a bolsa de quem deve receber estiver cheia (proposta: o item vai para o próximo personagem com espaço; se todos estiverem cheios, não é pego). As chaves e o Mapa valem para a equipe enquanto qualquer personagem os carregar. As moedas formam uma pilha (até 99) na bolsa do portador. O que acontece com as moedas e os itens se o portador cair ou for substituído, e quem passa a ser o novo portador (proposta: a próxima primeira moeda vai para o selecionado).
15. **Seleção e Vida zero:** se o personagem selecionado cai, quem fica selecionado? (proposta: o próximo que estiver de pé, na ordem da formação).
16. **Armas de duas mãos** ocupam as duas mãos? (Hoje o HUD já mostra um slot largo para a arma de duas mãos; é só uma proposta.)
17. **Trocar equipamento em batalha:** trocar a arma da mão ou guardá-la custa a ação do turno (proposta: sim)?
18. **Desgaste das armas:** o que gasta durabilidade (1 por ataque, como proposto, ou só ao acertar ou nas falhas críticas)? Os valores por tipo de arma estão bons? Arma quebrada fica inutilizável e pode ser consertada (proposta) ou some? Como se conserta (kit de conserto, ferreiro, magia)? Escudos e armaduras também desgastam no futuro?
19. **Fadiga:** regra de gasto (por ação?) e de recuperação (por turno, por descanso, com poções).
20. **Arte:** rostos dos 6 personagens (proposta: pixel art 64×64, no mesmo estilo das texturas), ícones de itens e de mãos, e a silhueta. Quem produz? Hoje: retratos provisórios e ícones de pixel art (armas, escudo, poção e silhuetas de mão), todos gerados por código; as armaduras ainda não têm ícone.
21. **Persistência:** salvar e carregar a equipe e o progresso (local, e depois com web3).
22. **Vida zero e derrota:** o que acontece com um personagem derrotado (inconsciente, morto, reanimável)? E se a equipe inteira cair?
23. **Revisão jurídica** antes de qualquer venda de NFTs (veja "Licenças e créditos").

### Como testar a camada de dados

Testes automáticos (Node, dentro da pasta do projeto): `node tests/party.test.js`. Eles conferem os 6 personagens com a tabela acima, as regras por nível (1 a 5), a validação (nomes com HTML, retratos perigosos, níveis fora da faixa, itens desconhecidos, NFTs malformados) e milhares de personagens aleatórios.

No Console do navegador (F12), com a página do jogo aberta, depois de registrar os scripts no `index.html`:

```js
CharacterProviders.preset.loadAll().then(cs => console.table(cs.map(c => ({ nome: c.character.identity.name, classe: c.derived.className, Vida: c.derived.maxHp, Fadiga: c.derived.maxFp, CA: c.derived.armorClass }))))
```

### Como testar o HUD da equipe

Teste automático com DOM simulado: `node tests/party-hud.test.js` (confere os 4 slots, os nomes, as barras, as mãos, as atualizações, o retrato de reserva, os estados de erro e que nenhum texto é inserido como HTML).

No navegador, com o jogo aberto na GUI do jogador, o painel "Equipe" aparece na lateral direita. No Console (F12), para ver as barras mudarem ao vivo:

```js
PartyState.setVitals(0, 5, 10)   // posição 0 (frente-esquerda): Vida 5, Fadiga 10
PartyState.setVitals(0, 99, 99)  // volta ao máximo (os valores são limitados ao máximo)
```

### Como testar as bolsas e a integração

Todos os testes (o do HUD também cobre o ⇄, o botão ↓ e o arrasto nativo desligado): `node tests/party.test.js`, `node tests/semente.test.js` (sorteio com semente), `node tests/recruits.test.js` (recrutas), `node tests/paladino.test.js` (poderes do paladino), `node tests/dicas.test.js` (dica de batalha), `node tests/tabela-spawn.test.js` (tabela única de aparição e regras gerais), `node tests/seguranca.test.js` (segurança), `node tests/armadilhas.test.js` (armadilhas), `node tests/party-hud.test.js` (inclui arrastar para trocar de lugar, duplo clique e fechamento da ficha), `node tests/party-sheet.test.js` (conteúdo da ficha, com valores calculados à mão), `node tests/party-inventory.test.js`, `node tests/party-bag-hud.test.js`, `node tests/party-fatigue.test.js` (fadiga, esgotamento, descanso e vigília), `node tests/rest-scene.test.js` (tela do descanso: roteiro, duração, bloqueio do teclado, sem números, equipe com vagas), `node tests/loot.test.js` (sorteio e equilíbrio da Fadiga, e a colocação pelo gerador de masmorras REAL em 500 mapas), `node tests/loot-world.test.js` (desenho com a arte própria do chão e o ícone de reserva, clique, dica do nome e coleta, com um canvas simulado), `node tests/combat.test.js` (inimigos, animação, efeitos e desenho), `node tests/spells.test.js` (magias, pergaminhos de ataque, área, Fadiga, turnos e os cinco efeitos), `node tests/audio.test.js` (catálogo, Web Audio simulado, manifesto e a ligação dos sons com o jogo), `node tests/habilidades.test.js` (habilidades do ladino: achar passagens secretas sem custo, marca dourada e minimapa), `node tests/descanso-lugar.test.js` (a chance de batalha no descanso por lugar: salão, corredor e beco sem saída), `node tests/visual.test.js` (fontes próprias, muro de fundo e nada vindo de sites externos), `node tests/batalha.test.js` (quem entra na batalha, a faixa, a borda vermelha, a marca SUA VEZ e a troca do som), `node tests/spawns.test.js` (onde ficam os inimigos em 600 masmorras reais e a vigília dos despertos), `node tests/transicao.test.js` (a curva e a porta anterior atrás da partida em 400 masmorras reais, e o fluxo de atravessar a Porta Especial), `node tests/etapa5.test.js` (veneno, aranha gigante de 4 vagas, cura do clérigo, poção contra veneno, fuga e perseguição, surpresa, emboscada do descanso e fraquezas de dano), `node tests/turns.test.js` (iniciativa, tempo do turno, ataque e alvo dos inimigos, caído, vitória com moedas, derrota e textos sem números), `node tests/combat-attack.test.js` (alcance, fileira de trás, retaguarda da equipe, munição, acerto e dano, desgaste e quebra da arma, morte do inimigo e os dois jeitos de atacar), `node tests/scroll.test.js` (quem lê, os três efeitos, a visão mágica, o gasto, os textos e o sorteio dos pergaminhos), `node tests/art.test.js` (todo item tem ícone e arte de chão de 160×112, nada sobrando, guia e galeria completos, e a ferramenta DevItems), `node tests/i18n.test.js` (idiomas, gênero e conferência do dicionário) e, como relatório, `node tests/i18n-audit.js` e `node tests/integration.test.js`. Os de bolsa-janela e integração conferem a janela "Inventário | Nome", o clique no Mapa, a troca de armas, a coleta de chaves, Mapa e moedas, o uso da chave na fechadura, a troca de mapa e o zerar das moedas, usando os arquivos reais `state.js`, `interactions.js` e `game.js`.

Testes das bolsas (lógica):

`node tests/party-inventory.test.js` confere: destino das chaves, do Mapa e das moedas (inclusive com bolsas cheias e o limite de 99), o consumo de uma chave, a limpeza ao trocar de mapa, a troca de armas e escudos (arma de duas mãos, falta de espaço sem alterar nada) e que os dados continuam válidos depois de cada operação. Esses testes verificam também que cada ícone do catálogo existe em `assets/`.

### Arquitetura prevista (arquivos novos)

```
js/party/
  character-schema.js     Formato dos dados e validação (rejeita metadados inválidos)                   [pronto]
  character-rules.js      Regras do SRD (níveis 1 a 5): modificadores, Vida, Classe de Armadura, habilidades [pronto]
  character-presets.js    Os 6 personagens fixos (dados puros)                                          [pronto]
  character-provider.js   PresetProvider (pronto) e NftProvider (futuro), carregamento assíncrono
  loot-tables.js, loot-rules.js   Tabelas e sorteio dos itens do chão: suprimentos, tesouros raros, raridade, lugares [pronto]
  magic-sight.js          Visão mágica do Pergaminho de Detectar o Oculto: vinheta púrpura e estrelinhas nas passagens secretas [pronto]
  dev-items.js            Ferramenta de Console: DevItems.drop/dropAll/clear, coloca itens no chão para testar a arte [pronto]
  (js/i18n/)              i18n.js (motor de idiomas) e pt-BR.js (textos em português; um arquivo por idioma)                [fase 1 pronta]
  rest-scene.js           Tela do descanso: imagem fixa, frases no tempo de leitura, fade in e out lentos, clarão no ataque [pronto]
  party-fatigue.js        Fadiga por passos, esgotamento, descanso com vigília, ataque durante o descanso [pronto]
  party-state.js          A equipe: 4 posições, personagem selecionado, estado de carga e Vida/Fadiga atuais [pronto; ficha na etapa 5]
  party-inventory.js      Bolsas individuais: destino de chaves, Mapa e moedas, troca de armas e escudos           [pronto e ligado ao jogo]
  party-bag-hud.js        Janela "Inventário | Nome": bolsa do personagem selecionado, clique no Mapa e troca de armas [pronto]
  party-hud.js            Desenho dos 4 slots (rosto, nome, barras, mãos) e seleção com borda branca       [pronto; arrastar e duplo clique na etapa 5]
  character-sheet.js      Ficha: atributos, resistências, habilidades, proficiências, magias, traços e estatísticas   [pronto; silhueta na etapa 6]
  (a silhueta de equipamento está dentro de character-sheet.js)                                                  [pronto]
  hero-encounter.js       Heróis encontrados na masmorra e troca de membro da equipe (etapa futura)
js/items/
  item-catalog.js         Itens-base do SRD (armas, armaduras, escudo, poção) e itens de bolsa (chaves, Mapa, moeda) [pronto]
  equipment-rules.js      Slots, Classe de Armadura por peças, proficiência de armas e armaduras         [pronto]
  item-schema.js          Formato dos itens e validação (modelo, espaço, modificadores)                  [futuro, itens NFT]
  item-provider.js        ItemProvider (predefinidos) e NftItemProvider                                  [futuro]
js/combat/
  turn-manager.js         Iniciativa, fila de turnos, temporizador de 10 s por ação, turno perdido, pausas
  enemy-group.js          Formação dos inimigos (1 a 4, em pares) e regra de alvo (à frente, alcance, lanças)
  combat-actions.js       Ações de uma mão: atacar, conjurar, beber, passar (depende dos pontos 5 a 7)
assets/portraits/         Rostos dos personagens (PNG, pixel art 64×64)                                  [provisórios, gerados por código]
```

As regras (`character-rules.js`) e o formato (`character-schema.js`) são funções puras, sem tela, para poderem ser testadas fora do navegador. Isso permite rodar centenas de verificações automáticas, como já fazemos com o gerador de masmorras.

### Ordem de implementação

1. **Diretrizes** (esta seção) e decisão dos pontos em aberto.
2. **Camada de dados:** formato dos personagens e dos itens, regras do SRD (por nível, dentro da faixa suportada), proficiências, os 6 personagens, os itens básicos e os provedores predefinidos, com testes automáticos. **Estado: personagens, regras (níveis 1 a 5), itens-base, equipamento e `PresetProvider` prontos e testados; faltam o formato e o provedor de itens NFT (etapa 11).**
3. **HUD 2 × 2 estático:** os 4 slots (rosto, nome, barras, mãos), sem interação. Aqui a janela de personagem antiga sai de cena. **Estado: pronto. A janela antiga continua no código, escondida por CSS (`css/party.css`), até a etapa 7.**
4. **Seleção e bolsa por personagem.** *Pronto:* seleção com borda branca; bolsas individuais ligadas ao jogo (`party-inventory.js`, `party-bag-hud.js`, `interactions.js`, `game.js`, `ui/hud.js`): Mapa e chaves vão para o selecionado, as moedas para o portador, a janela mostra "Inventário | Nome"; **clique numa arma ou escudo da bolsa** troca o que o personagem segura e **botão direito numa mão** guarda o item na bolsa. *Pronto também:* poções e comida usáveis pela bolsa, pesos e carga na ficha. *Falta:* o desgaste das armas.
5. **Trocar de lugar e ficha.** *Pronto:* trocar dois personagens de lugar por **arrasto** ou pelo botão **⇄** (fora de batalha; a seleção acompanha o personagem); duplo clique (ou Shift+Enter) abre a **ficha**, que ocupa o lugar do painel "Equipe" e fecha pela miniatura do rosto, pelo X ou por Esc. A ficha mostra resumo, atributos, resistências, habilidades, proficiências, magias, traços e estatísticas de jogo. *Falta:* a silhueta de equipamento (etapa 6).
6. **Silhueta de equipamento:** *pronto* (bloco "Equipamento" da ficha, 11 slots, vestir pela bolsa e guardar pela silhueta, ícones de pixel art das 12 armaduras e de 7 peças). Os valores de Classe de Armadura das peças são propostas a calibrar.
7. **Remoção do código antigo** (`player/character.js`, as funções de personagem em `ui/hud.js`, a janela antiga no `index.html` e o CSS correspondente).
8. **Fadiga, descanso e vigília** (diretriz 14): *pronto* (consumo por passos, esgotamento com Vida mínima 1, botão e tecla R, 4 vigílias, tela do descanso com as frases da vigília e ataque durante o descanso, usando `player.steps`). *Falta:* cobrar Fadiga nas ações de combate (gancho `attackCost` e `spendForAction`) quando o combate existir, e itens (comida, poções) no chão da masmorra para repor o que foi gasto.
9. **Textos em arquivos de idioma, fases 2 e 3** (diretriz 15): HUD, bolsa, ficha, dados de regras, código antigo, `index.html` e gerador; depois o seletor de idioma. *Fase 1 pronta.* Acompanhar com `node tests/i18n-audit.js`.
10. **Itens no chão da masmorra** (diretriz 18): *pronto na primeira versão* (3 rações por mapa e tesouros raros com garantia, colocação pelo gerador, desenho 3D com o ícone do item, coleta por clique, pilhas). *Falta:* baús, pergaminhos mágicos, itens mágicos (bônus), os itens extras a imaginar e a arte final (você a criará; as provisórias e a mecânica de uso já existem).
11. **Combate por turnos:** gerenciador de turnos (iniciativa, fila, temporizador, turno perdido e pausas), destaque do personagem ativo e contagem regressiva na HUD. Pode ser testado antes dos inimigos existirem, com combatentes de teste.
12. **Ações das mãos** (atacar, conjurar, beber, passar), sobre o gerenciador de turnos.
13. **Heróis encontrados** na masmorra e troca de membros da equipe.
14. **NFTs:** `NftProvider` e `NftItemProvider`, e carregamento a partir da carteira.

## Git (guardar versões e poder desfazer)

Uma vez, dentro da pasta do projeto:

```
git init
git add .
git commit -m "Estado inicial reorganizado"
```

Depois de cada mudança que funcionar:

```
git add .
git commit -m "Descreva o que mudou"
```

Se uma alteração quebrar o jogo, `git restore nome_do_arquivo` volta o arquivo ao último commit.
Para ter backup online, crie um repositório no GitHub e siga as instruções que ele mostra.

## Estado atual (em relação ao documento de design)

Existe: geração procedural 36x36, portas, alavancas, portas secretas, chaves de ferro/ouro,
Mapa Encantado (mostra só o que a equipe já viu, sem revelar nada; desenhado sobre **papel velho e desbotado**, `assets/ui/map_paper.png`, provisório gerado por `python3 tools/gerar_papel_mapa.py` e que você pode substituir pela sua arte, sem borda e com os textos nas fontes medievais), Fog of War com linha de visão, renderizador 3D com texturas, minimapa,
bússola, inventário (20 slots), dobrões de ouro (sorteio por mapa, coleta por clique, pilha no
inventário, limite de 99), ficha do personagem (raça, Vida, Fadiga, 6 habilidades).

Em planejamento: equipe de 4 personagens com HUD 2 × 2, inventário por personagem, ficha e combate por turnos com tempo limite (veja "Equipe de personagens").

Ainda não existe: pontuação e uso das moedas (perder ou trocar), monstros e combate (d20), itens do SRD,
os três temas do documento (hoje há 6 paletas de cor em `core/config.js`), integração Web3.

## Licenças e créditos

Este jogo usa regras do SRD 5.1 de Dungeons & Dragons. A licença exige a declaração abaixo, **sem acrescentar nenhuma outra atribuição à Wizards of the Coast**:

> This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

A licença CC-BY-4.0 permite **uso comercial**, inclusive a venda de produtos, desde que a atribuição acima seja mantida, e é **irrevogável**: a Wizards declarou que não pode alterá-la nem retirá-la. Ela permite dizer que o jogo é "compatível com a 5ª edição" ("5E compatible"). Ela **não** cobre o nome, o logotipo nem outros elementos de marca de Dungeons & Dragons, nem conteúdo que não esteja no SRD (monstros, magias e itens fora dele, cenários e personagens nomeados).

Sobre NFTs: o texto da licença que consultamos não exclui blockchain, e a Wizards a descreve como livre para qualquer uso. A licença, porém, só trata dos direitos sobre o conteúdo do SRD. Ficam fora dela as marcas, as regras que cada país aplica à venda de ativos digitais e a proteção ao consumidor. Por isso, **antes de qualquer venda de NFTs, consulte um advogado**.

Para reduzir o risco, o jogo mantém **nomes, arte, cenários e personagens originais** (nada de elementos de marca de D&D), e as **regras do SRD ficam isoladas** em `character-rules.js` e `equipment-rules.js`, de modo que o sistema de regras possa ser trocado sem refazer o resto.


## Visual de fantasia (etapa 1)

Fundo de **muro de pedra azulado** (`assets/ui/muro.png`, 256×256 que se repete; provisório, gerado por `tools/gerar_muro.py`: troque o PNG por uma arte sua quando quiser), nome do jogo em **Uncial Antiqua** e faixa de batalha e tela de descanso em **IM Fell English** (arquivos woff2 em `assets/fonts`, licença OFL). Números, barras e inventário seguem na fonte de interface, pela leitura. **Etapa 2 (pronta):** o IM Fell English também está nos nomes dos personagens (cartões e ficha), nos avisos que surgem sobre a tela, na barra "Vez de…" e na tela de derrota. Ficaram de fora, por pedido, os títulos das janelas e o histórico.


## Descanso e batalhas por lugar

A chance de o descanso ser interrompido por inimigos depende de onde a equipe está: **salão** (aberto) cerca de 28% dos descansos, **corredor** cerca de 13% e **fim de beco sem saída** cerca de 5% (`AMBUSH_CHANCE` em `js/party/party-fatigue.js`). Além disso, no corredor e principalmente no beco é mais fácil perceber quem se aproxima, então é mais raro a equipe ser pega de surpresa.

## Habilidades de classe (ladino)

Abaixo do painel de magias há o painel de **Habilidades** do personagem selecionado, com outro visual (pergaminho amarelado e ícone redondo), para deixar claro que **não são magias** e não gastam Fadiga. O ladino tem **Procurar passagens secretas** e **Abrir portas e passagens** (abre a porta fechada logo à frente — de Chave de Ferro, de alavanca local ou remota — ou a passagem secreta já achada, sem chave nem alavanca; nunca a porta da Chave de Ouro, nem porta de via única vista do lado errado, nem a de entrada/saída; não funciona em batalha). **Abrir portas exige um Saco de Gazuas** (`lockpicks`) na bolsa do próprio ladino: cada porta aberta gasta 1 uso (5 por saco; o jogador não vê o número, só os avisos "quase no fim" e "quebrou", e o saco some ao acabar). O ladino começa com um saco, e cada mapa tem 20% de chance de trazer outro solto pelo chão (`LootTables.LOCKPICKS`). Sem saco, a habilidade recusa. Ícone provisório em `assets/items/lockpicks.png` (24×24). **Todas as habilidades do ladino passam por um teste**: d20 + bônus da ficha (`derived.skills` / `derived.tools`: atributo + proficiência, dobrada na especialização) contra uma CD, sem mostrar números ao jogador. Procurar passagens secretas usa Investigação (CD 11 + metade da distância); procurar armadilhas usa Percepção (CD 11 a 13 conforme a armadilha); abrir portas e desarmar usam as Ferramentas de ladrão (abrir: CD 15 porta comum ou de alavanca, 17 fechadura de Chave de Ferro, 19 passagem secreta; desarmar: CD 12 a 15). Falhar na abertura gasta 1 uso das gazuas (2 com 1 natural); falhar ao desarmar por pouco permite tentar de novo, mas errar por 5 ou mais (ou 1 natural) dispara a armadilha. Procurar só testa uma vez por casa e direção: para tentar de novo é preciso mudar de lugar. **Magias fora de combate também passam por teste de conjuração**: d20 + bônus de ataque de magia do conjurador (proficiência + atributo de conjuração) contra a CD da magia (Curar Ferimentos 8, Pergaminho de Vigor 9, Detectar o Oculto 12; `PartyInventory.CAST_DC`). Falhar no pergaminho o desfaz e gasta a ação, sem efeito; falhar na magia Curar Ferimentos gasta a Fadiga sem curar. Tirar 1 natural no dado também drena 3 de Fadiga do conjurador (`PartyInventory.FUMBLE_FP`). Se não há nada a curar ou a revelar, não há teste e nada se gasta. As CDs ficam em `Skills.DC` (proposta, a calibrar); a intenção é que o ladino abra portas só de vez em quando e o grupo precise procurar chaves e alavancas. Código em `js/party/skills.js`.

- **Procurar passagens secretas (Sylvar, ladino; pronta):** examina as paredes que a equipe vê, até 5 casas, e descobre as passagens secretas ainda fechadas. Não há sorteio: achar depende de estar perto e à vista. A passagem achada **cintila em dourado na parede** e ganha **um ponto dourado no minimapa**, mas continua emperrada: abre pela alavanca de sempre, escondida em outro beco. Não funciona durante a batalha.
- **Procurar armadilhas / Desarmar armadilha (Sylvar; prontas):** só o ladino descobre armadilhas. "Procurar" marca no chão (estrelinhas vermelhas que sobem do chão da casa, e um losango no minimapa) as armadilhas escondidas que a equipe vê a até 5 casas; "Desarmar" atua na armadilha achada na casa logo à frente e a deixa inerte. Sem ladino em pé, ninguém as acha: quem pisa sofre o efeito. Não funcionam em batalha. Textos em `skill.*`; código em `js/party/skills.js`.

## Armadilhas

Código em `js/dungeon/traps.js` (módulo `Traps`, planejado no fim do gerador e carregado por `loadMap`). Três tipos nesta primeira versão:
- **Dardos envenenados:** ferem um personagem sorteado (pouca Vida) e podem envenená-lo (teste de resistência oculto; o `Poison` existente cuida do resto).
- **Guilhotina:** uma lâmina de pêndulo cai do teto e fere a **frente** da equipe (posições 0 e 1); a retaguarda não é atingida. Não aparece no mapa 1.
- **Alarme:** só sonoro (sem efeito na tela). Um gongo acorda todos os inimigos do mapa e os que estão a até 24 casas saem atrás da equipe na hora (`Pursuit.add`); a demora para chegar é só o deslocamento deles, uma casa por vez, sem espera extra.

Regras: ficam num corredor reto, na 2ª ou 3ª casa a partir da boca que dá numa sala, longe de portas, inimigos, itens, partida, saída e chegada. Só em salas com **2 ou mais corredores** saindo, no máximo uma armadilha por sala, e nunca em todos os corredores. O **aviso** é uma **runa vermelha de perigo** (textura `danger`) na parede da sala, ao lado da boca do corredor armado, para que o grupo desconfie sem saber qual corredor é; **ao desarmar a armadilha, a mesma runa passa a ser a azul comum (`rune`)**, sinalizando que o perigo passou. Mapa 1: 1 armadilha (dardos ou alarme); depois, uma a mais por mapa, até 4. Pisada ou desarmada, a armadilha fica **inerte** (sem marca no chão; só o minimapa a mostra em cinza) e não dispara de novo. Ao desarmar, as estrelinhas vermelhas viram uma explosão de estrelinhas brancas e somem. Armadilhas **nunca matam**: a Vida de ninguém cai abaixo de 1. As porcentagens e testes ficam ocultos do jogador.

Arte provisória da runa: `python3 tools/gerar_runa_perigo.py` gera `assets/walls/danger.png`, `danger_side_left.png` e `danger_side_right.png` (160×160, sobre `base.png`); troque pelos seus PNG quando quiser. Sons novos no catálogo (`trap_dart`, `trap_guillotine`, `trap_alarm`, `trap_disarm`; arquivos em `assets/audio/sfx/traps/`, ainda por criar). Teste: `node tests/armadilhas.test.js` (600 mapas do gerador real, disparos e habilidades).

## Tabela única de aparição, ratos gigantes e lobos

**Quem aparece, onde e a partir de que mapa está em um arquivo só:** `js/dungeon/spawn-table.js` (`SpawnTable`). O gerador (`spawns.js`: salões e becos sem saída) e a emboscada do descanso (`ambush.js`) só pedem `SpawnTable.compose(lugar, mapa, rng)`; nenhum outro arquivo escolhe tipo de inimigo (`tests/tabela-spawn.test.js` confere). Para criar um inimigo ou mudar quando ele aparece, mexa só na tabela e em `enemy-catalog.js`.
- **Goblins e esqueletos:** bando misto (esqueleto a partir do mapa 2, 4 em cada 10 do bando), como antes.
- **Rato Gigante** (SRD: CA 12, 7 de Vida, mordida 1d4+2): grupos de 2 a 4 nos salões e nas emboscadas, e 1 ou 2 como guardião de beco, **do mapa 1**.
- **Lobo** (SRD: CA 13, 11 de Vida, mordida 2d4+2): matilhas de 2 ou 3, em salões e emboscadas (não guarda beco), **do mapa 2**. É veloz: **anda 2 casas por turno** (`moves: 2`).
- **Tática de matilha** (`packTactics`, os dois animais): o golpe do inimigo tem **vantagem** (rola duas vezes, vale a melhor) quando há outro inimigo na luta. Sozinho, não tem.
- **Aranha Gigante:** continua sozinha (salão a partir do mapa 3, com limite por mapa, e emboscada a partir do mapa 3).
- Animais não carregam dobrões. Textos em `enemy.giant_rat` / `enemy.wolf`; sons previstos em `docs/sons.md`.
- **Arte:** provisória, gerada por `python3 tools/gerar_animais.py`. Prompts e comandos para a sua arte em `docs/arte_animais.md`.

## Estados dos inimigos e magias de controle

`js/combat/status.js` (`Status`) guarda os estados de cada inimigo: **dormindo** 💤 (perde a vez; qualquer dano acorda), **atordoado** 💫 (perde a próxima vez), **lento** ❄️ (age em turnos alternados), **confuso** ❓ (metade das vezes perde a vez) e **enfraquecido** ⬇️ (ataca com desvantagem). O ícone aparece acima do inimigo. Inimigos podem ter `immuneStatus` no catálogo (o esqueleto é imune a Sono).

Magias de controle (rolagem `control`, sem dano): mago — **Sono** (área; o total de Vida afetada vem de 5d8, começando pelos mais fracos), **Riso Incontrolável**, e o **Raio de Gelo** agora também deixa lento; clérigo — **Comando** (atordoa) e **Maldição** (área, enfraquece). As de teste de resistência usam a CD do conjurador contra o atributo do inimigo. A dica de batalha avalia essas magias pelo dano que o inimigo deixa de causar. Teste: `tests/controle.test.js`.

## Mortos-vivos (zumbi, carniçal, sombra)

Primeira leva da Legião do Submundo (`docs/plano_inimigos_chefes_historia.md`), na tabela única de aparição: **zumbi** a partir do mapa 4 (sozinho, em grupo ou no bando misto), **carniçal** (grupo de 2 ou 3) e **sombra** (1 ou 2) a partir do mapa 5. Todos são imunes a Sono. Arte provisória (`tools/gerar_mortos_vivos.py`, troca em `docs/arte_mortos_vivos.md`), sons em `docs/sons.md`.
- **Zumbi** (CA 8, 22 de Vida): lento (age em turnos alternados) e **Fortitude dos Mortos**: ao cair a 0, teste de Constituição (oculto, CD 5 + dano) para ficar com 1 de Vida. Não vale contra dano radiante, golpe crítico nem Punição Divina.
- **Carniçal** (CA 12, 22 de Vida): as garras **paralisam**; quem falha no teste de Constituição perde a próxima vez (`js/party/paralysis.js`; cartão com a marca ⏸; acaba com a luta).
- **Sombra** (CA 12, 16 de Vida): resiste a corte, perfuração e pancada (armas comuns) e é vulnerável a radiante; o toque **suga 2 de Fadiga** (o recurso único do jogo, sem reserva nova).
Teste: `tests/mortos-vivos.test.js`.

### Segunda leva (masmorras fundas)
- **Ogro** (a partir do mapa 6): sozinho, ocupa a casa inteira, bate muito forte.
- **Múmia** (mapa 7): morto-vivo que paraliza com o olhar; queima fácil (vulnerável a fogo).
- **Espectro** (mapa 8): resiste a armas comuns, vulnerável a radiante; cada golpe que acerta **drena a Vida máxima** do alvo (`progress.maxHpLoss`) até o próximo descanso completo (descansar sem emboscada devolve tudo).
- **Aparição** (mapa 9): 2 ações por turno e também drena a Vida máxima.
- Arte provisória (`tools/gerar_mortos_vivos.py`, prompts em `docs/arte_mortos_vivos.md`); sons reaproveitados. Teste: `node tests/segunda-leva.test.js`.

## Configurações (botão ⚙)

O ⚙ no canto do painel da Equipe abre: **Dicas de batalha** (ligadas por padrão), **Som** (liga e desliga, como a tecla M) e os **volumes** geral, da música e dos efeitos. Com a janela aberta o teclado do jogo fica parado e o relógio do turno para. Código em `js/ui/settings.js`.

## Proficiência nas mãos (borda vermelha)

Quando um personagem empunha uma **arma ou escudo sem proficiência**, o slot daquela mão fica com **borda vermelha** (e a dica do slot diz "sem proficiência"), no cartão da equipe e na ficha (arma de duas mãos: o slot largo inteiro). Regra em `EquipmentRules.lacksProficiency(derived, item)`; poção na mão não conta. **Como as mãos aparecem** (um slot largo ou um por mão) é decidido por uma só função, `EquipmentRules.handLayout(hands)`, usada pelo cartão da equipe e pela ficha: vale para qualquer personagem, e o que decide é a propriedade `two_handed` do item. Testes em `tests/party-hud.test.js` e `tests/party-sheet.test.js`.

## Dica de batalha (brilho no botão da melhor jogada)

Código em `js/combat/battle-hints.js` (módulo `BattleHints`); o brilho dourado pulsante está em `css/party.css` (`.recommended`) e o painel de magias e o ⚔ em `js/party/party-hud.js`. Serve para incentivar o uso das magias, **sem mostrar número nenhum**: só um botão ilumina.
- **Quem recebe:** só o personagem **selecionado** e, em batalha por turnos, só se for também o da vez (a seleção acompanha a vez). Só com inimigos. O ⚔ (arma) e a cura em emergência também acendem quando são a melhor jogada, para a dica nunca empurrar uma magia que não é a melhor.
- **Contorno no inimigo:** o inimigo que a jogada recomendada atinge ganha um contorno dourado pulsante (`BattleHints.recommendedTargetId()`, desenhado em `js/render/enemies.js`).
- **Desligar:** botão ⚙ no canto do painel da Equipe → Configurações → Dicas de batalha (ligadas por padrão; fica guardado no navegador). Código em `js/ui/settings.js` (`GameSettings`).
- **Como escolhe:** valor esperado de cada jogada (acerto contra a CA, teste de resistência do inimigo, dano médio, dardos, fraqueza e resistência). As magias de área **somam todos os inimigos que atingem**. Cada inimigo conta no máximo a Vida dele e ganha bônus se a jogada o derruba. Magias que a Fadiga não paga ficam fora e as caras perdem nota quando sobra pouca Fadiga. A **Punição Divina** do paladino ganha o golpe mais a luz extra; depois de preparada, o ⚔ ilumina.
- **Cura primeiro:** aliado com Vida baixa (ou envenenado e machucado) faz brilhar o botão do aliado na magia de cura de quem está na vez.
- **Quando não ilumina:** sem escolha (o guerreiro só tem o ⚔), sem Fadiga, fora da vez, ou quando nenhuma opção é claramente melhor (20% a mais) nem derruba alguém.
- **Controle (a fazer):** o gancho para magias de enfraquecer, atordoar e confundir já está em `controlValue()` (`spell.control = { enemies: n }`); falta criar essas magias e os estados nos inimigos.
- Teste: `node tests/dicas.test.js`.

## Poderes do paladino (Cassian, nível 2 em diante)

Todos **gastam Fadiga**, como as magias, sem reserva nova de pontos. Estão no painel de magias dele (`js/combat/spells.js`, classe `paladin`; só a partir do nível 2, quando ele conjura) e em `js/party/paladin-powers.js`.
- **Mãos Consagradas** (2 de Fadiga): cura bastante um aliado (2d6 + Carisma) e cessa o veneno; também fora da batalha. Usa o mesmo caminho da cura do clérigo (`Combat.heal`) e não falha.
- **Punição Divina** (2 de Fadiga): em luta, o botão **prepara** o golpe (de graça). O próximo golpe **corpo a corpo que acertar** causa 2d8 de dano radiante a mais (mais 1d8 contra mortos-vivos) e só então gasta a Fadiga. Errar não gasta nem desfaz a preparação; ela acaba ao fim da batalha, sem gasto. Arma de longo alcance não a usa.
- **Sentido Divino** (1 de Fadiga): fora de batalha, sente mortos-vivos (os inimigos com `undead: true`, hoje o esqueleto) a até 8 casas em qualquer direção, e diz em palavras a direção (à frente, atrás, à esquerda, à direita) e a distância (bem perto, não muito longe, ao longe) do mais próximo. Não depende do Mapa Encantado.
- Teste: `node tests/paladino.test.js`. A **Acrobacia** saiu do jogo (nenhuma habilidade a usava).

## Salvar e continuar

O jogo **salva sozinho no começo de cada masmorra** (`js/core/save-game.js`, `localStorage` do navegador, uma partida só): a equipe inteira (níveis, XP, Vida, Fadiga, veneno, bolsas, equipamento, Vida máxima drenada), a semente da partida, o número da masmorra, os mortos, a espera dos recrutas e a memória dos tesouros. Ao reabrir, continua do **começo da masmorra em que parou**, com a equipe como entrou nela. O mapa sai da semente; o que se fez *dentro* da masmorra (portas abertas, inimigos derrotados, baús) não é guardado.

- **Começar de novo:** Configurações (⚙) → "Nova partida" (dois cliques) apaga o salvamento e recarrega a página.
- Com `?seed=` ou `?map=` na URL (modo de testes) não se salva nem se continua.
- Dados quebrados, de outra versão ou de personagem inválido são ignorados (o jogo começa do zero em vez de travar). Se o navegador bloquear o armazenamento, o jogo segue sem salvar.
- Se a equipe for derrotada e a página recarregada, volta ao começo da masmorra em que caiu. Teste: `node tests/save-game.test.js`.

## Chefes

Um chefe guarda a sala do fim de algumas masmorras, de frente para a Porta Especial, que **não abre enquanto ele estiver vivo** (aviso: "A Porta Especial não se abre..."). O plano é montado em `loadMap` por `js/combat/bosses.js`, sem mexer no gerador de masmorras.

- **Quando:** conta-se as masmorras desde o último chefe (ou desde o começo da partida). Da 4ª em diante há chance de chefe: 25% na 4ª, 50% na 5ª, 75% na 6ª e 100% (certo) na 7ª. Quando ele aparece, a contagem zera. Tudo sai da semente da partida (o mesmo mapa sempre dá o mesmo resultado).
- **Quem:** do mais fraco ao mais forte (Clérigo Sombrio, General Espectral, Feiticeira dos Mortos) até os três terem aparecido; depois, qualquer um, sorteado.
- **Mais forte a cada volta:** cada vez que o mesmo chefe reaparece, +15 de Vida e +1 de dano.
- **Clérigo Sombrio** (o mais fraco): se cura (2 vezes) ao ficar abaixo da metade da Vida.
- **General Espectral:** guerreiro muito forte, 2 ações por turno, resiste a armas cortantes e perfurantes (vulnerável a radiante), suga Fadiga; na metade da Vida entra em fúria (+dano).
- **Feiticeira dos Mortos** (a mais forte): feitiços de ataque e de defesa: raio que alcança também a fileira de trás, escudo mágico que absorve dano, explosão que fere toda a equipe a cada 3 turnos, paralisia, e na metade da Vida chama duas sombras.
- Ocupam a casa inteira (como a aranha). Ao cair, dão XP (400, 700 e 1000) e moedas (100 + 25 por masmorra).
- Ao chegar e ao cair, uma **cena com arte** (`js/party/boss-scene.js`; arte em `docs/arte_chefes.md`); a luta espera enquanto a cena está aberta.
- Arte em combate e sons provisórios: reaproveitam o zumbi, o esqueleto e a sombra (`sound` no catálogo). Testes: `node tests/chefes.test.js`.

## Níveis e experiência

Decisão de 15/12/2026: os personagens **sobem de nível** (de 1 a **10**). Código em `js/party/leveling.js` (`Leveling`) e nas tabelas de `js/party/character-rules.js`.
- **XP:** vem dos inimigos derrotados (campo `xp` no catálogo, valores de ND do SRD: goblin 50, rato 25, zumbi 50, carniçal 200…) e de **concluir a masmorra** (descer ao mapa seguinte: 40 + 10 × nº do mapa, por personagem). O total de cada luta é dividido igualmente entre os personagens vivos; quem estava caído não recebe. Curva (a calibrar) em `Leveling.LEVEL_XP`: 100, 300, 650, 1100, 1700, 2500, 3500, 4700, 6200 para os níveis 2 a 10.
- **Só entre masmorras:** o XP se acumula durante a masmorra; os níveis só sobem ao descer para a próxima (`loadMap` com `fromExit`). Quem juntou XP suficiente aparece na **tela da subida de nível** (`js/party/levelup-scene.js`, arte `assets/ui/levelup_scene.png` 640×400, provisória: `tools/gerar_cena_nivel.py`; para trocar, `docs/arte_subida_de_nivel.md`), com texto sem números: "Fulano sente-se agora mais forte e poderoso." Com a tela cheia sobem os níveis, toca o som e a masmorra seguinte carrega por trás. Nova partida volta ao nível de origem.
- **Subida automática:** Vida e Fadiga máximas crescem (Fadiga = Constituição + 1 por nível acima do 1º) e a Vida e a Fadiga atuais sobem só a diferença (subir de nível não cura tudo). Bônus de proficiência, espaços de magia, truques e traços de classe vêm do nível (tabelas do SRD até o 10). O **Aumento de Atributo** (+2) é aplicado sozinho nos níveis em que a classe o tem (guerreiro 4, 6 e 8; ladino 4, 8 e 10; demais 4 e 8), no atributo principal da classe e depois em Constituição (teto 20). Um aviso diz o nível novo, o que veio de novo e o atributo que aumentou.
- **Magias evoluem com o nível** (`SpellCatalog.scaled`; o custo de Fadiga não muda): truques +1 dado nos níveis 5 e 11; Dardo Mágico +1 dardo a cada 2 níveis (até 7); Raio Guiador, Curar Ferimentos e Sono +1 dado a cada 2 níveis; Mãos Consagradas +1d6 a cada 3. O **mago aprende** Bola de Fogo (nível 5), Relâmpago (7) e Bola de Gelo (9).
- **Onde o nível aparece:** um **selo dourado com o número do nível** no canto do retrato do cartão, "Classe · Nv N" abaixo do nome e, na ficha, uma barra roxa até o próximo nível (sem números de XP). Som `level_up` em `docs/sons.md`.
- **Traços de classe com efeito** (`js/party/class-features.js`): **Ataque Extra** (guerreiro, paladino e patrulheiro no nível 5): a ação de atacar vale dois golpes; depois do primeiro só se pode atacar de novo ou passar a vez. **Ataque Furtivo** (ladino): uma vez por turno, o golpe que acerta com arma de acuidade ou de disparo causa dano extra (1d6, +1d6 a cada 2 níveis; crítico dobra) se o alvo estiver **distraído**: dormindo, atordoado, ou ferido neste ciclo por OUTRO personagem (golpe ou magia). A dica de batalha considera o furtivo.
- **Ainda só em texto:** subclasses sem escolha (Arquétipos, Tradição Arcana, Juramento Sagrado, Intervenção Divina) e os traços de exploração (Visão no Escuro, Resiliência Anã, Explorador Natural, Camuflagem etc.).
- **Segunda leva, com efeito** (`js/party/class-features.js`, testes em `tests/tracos-classe.test.js`): Indomável (repete um teste de resistência falhado, uma vez por descanso), Esquiva Sobrenatural (metade do primeiro golpe de cada batalha), Recuperação Arcana (mais Fadiga ao descansar), Evocação Potente (+Inteligência nas magias de dano), Esculpir Magias (inimigos resistem às magias de área com desvantagem), Domínio da Vida (+cura), Curandeiro Abençoado (o clérigo se cura um pouco ao curar outro), Golpe Divino (radiante extra no golpe de arma), Canalizar Divindade (poder: expulsa os mortos-vivos, 1 ou 2 vezes por descanso) e Destruir Mortos-Vivos (os fracos são destruídos), Aura de Proteção (a equipe soma o Carisma do paladino aos testes de resistência), Aura de Coragem (vantagem contra paralisia), Saúde Divina (imune a veneno) e Inimigo Favorito (+dano contra um tipo de criatura, escolhido pelo nome do personagem; um segundo tipo no nível 6).
- Testes: `node tests/niveis.test.js` (níveis, XP, tela) e `node tests/tracos.test.js` (Ataque Extra e Furtivo).

## Recrutas (aventureiros que entram na equipe)

Código em `js/party/recruits.js` (regras e sorteio), `js/party/recruit-scene.js` (a cena do encontro) e `js/render/recruits-3d.js` (a figura no corredor). O planejamento roda em `loadMap` (`js/game.js`), **depois** do gerador: o gerador de masmorras não foi alterado.
- **Quem:** Cassian Valdoro (paladino humano) e Elara Bosquefundo (ladina humana), os dois presets que ficam fora do grupo inicial, **no nível médio da equipe (no mínimo 2)** (ficha pronta, Vida cheia, equipamento do preset). Lista em `Recruits.ROSTER` (`key`, `presetId`, `level`, `minMap`): para criar outros, acrescente uma entrada, os textos `recruit.<key>.1` e `.2` em `js/i18n/pt-BR.js` e a arte.
- **Regra de design:** todo recruta é uma **versão melhorada de um personagem da mesma classe do grupo inicial**, para valer a troca. A Elara tem as mesmas habilidades do Sylvar (achar armadilhas, achar passagens ocultas, desarmar e abrir portas) com bônus maiores: atributos mais altos (DES 18, INT 16, SAB 14), especialização em Ferramentas de Ladrão e Percepção, nível 2 (mais Vida), couro batido (CA 16 contra 14) e o mesmo rapier e adaga. `tests/recruits.test.js` confere que cada recruta supera o antigo da mesma classe em atributos, perícias, ferramentas, Vida e armadura. O Cassian (paladino) é a exceção: não há paladino no grupo inicial.
- **Quando:** **só aparece quando há uma vaga vazia** (alguém morreu) e **só depois de a equipe passar por 2 ou 3 masmorras inteiras com a vaga vazia** (sorteado pela semente; `Recruits.WAIT_MIN/WAIT_MAX`), para não parecer que o recruta veio só tapar o buraco. Equipe cheia: nunca aparece e a contagem zera. Entregue o recruta ou o dispensado: a contagem recomeça.
- **Onde:** um por mapa, a partir do **mapa 3** (Cassian) e do mapa 4 (Elara); quem não foi encontrado volta a esperar no mapa seguinte, quem foi dispensado não volta, e quem já está na equipe ou morreu na partida não é oferecido. A sala é sorteada pela semente do mapa (mesma semente, mesma sala): do **meio para o fim** da masmorra (a pelo menos 40% do caminho até a sala mais distante), nunca na sala da partida, da saída ou da chegada, de preferência sem inimigos, longe de portas, itens e armadilhas.
- **Encontro:** a figura espera em pé no centro da casa, com um brilho dourado. Chegar na casa, ou clicar nela a uma casa de distância, abre a cena (imagem 640×400, nome e duas falas no alto): **Juntar-se à equipe** ou **Seguir seu caminho**. Com **vaga livre** ele entra direto na primeira vaga; com a **equipe cheia** a cena pergunta quem sai (retratos, escolha e **Confirmar a troca**, ou **Voltar**). Quem sai é **dispensado de vez** (`PartyDeath.dismiss`: não conta como morto) e os itens dele passam aos que ficam, como na morte; o que não couber se perde, com aviso.
- **Arte (você faz):** a figura no corredor `assets/recruits/<key>.png` (128×128, fundo transparente, pés perto do fundo) e a cena `assets/ui/recruit_<key>.png` (640×400). Sem elas o jogo usa uma figura provisória com o retrato e mostra o retrato na cena. Guia e prompts em `docs/arte_recrutas.md`.
- Teste: `node tests/recruits.test.js` (sorteio em 240 mapas reais, quem aparece em cada mapa, troca com equipe cheia, vaga livre, recusa e quem morreu).

## Segurança e desempenho (auditoria de 14/12/2026)

- **Trava do navegador (CSP)** no `index.html`: só roda script, imagem, som e fonte do próprio site. Não há JavaScript dentro do HTML: os botões usam `data-act`/`data-arg`, e `js/ui/actions.js` só chama as funções de uma lista fixa.
- **Textos como texto:** avisos, nomes e habilidades entram na tela com `textContent` (nada de `innerHTML` com dados). Nada de `eval`/`new Function` no jogo. As configurações guardadas no navegador (`localStorage`) são validadas ao ler.
- **O que isto NÃO impede:** como o jogo roda inteiro no navegador, quem abre o Console (F12) ainda pode mexer na própria partida (trapacear). Isso só se resolve com servidor, o que o projeto não tem.
- **Medidas (Chromium):** um quadro da visão em primeira pessoa leva cerca de 1,6 ms; gerar um mapa, cerca de 4 ms; memória estável em ~9,5 MB (sem vazamento depois de 120 trocas de mapa). O ponto mais pesado é o tamanho dos arquivos (retratos de 1024×1024, música de 5,8 MB).
- Teste: `node tests/seguranca.test.js`.

## Semente do jogo (preparação para servidor e para testes)

Tudo que decide o jogo (mapa, itens, inimigos, armadilhas, dados) sorteia por `Rng.random()` (`js/core/rng.js`). Cada partida tem uma **semente**; o mapa N sai da semente da partida + N (`Rng.mapSeed`), então **a mesma semente gera sempre os mesmos mapas**, na mesma ordem, em qualquer máquina.
- **Reproduzir um mapa:** abra o jogo com `?seed=123` no endereço (a semente aparece na barra de métricas da GUI do Desenvolvedor). "Gerar Nova Masmorra" sorteia uma semente nova.
- **Mudança que você vê:** o canto de partida da primeira masmorra agora vem da semente (antes, a primeira partida de cada sessão sempre começava no mesmo canto).
- **O que ainda não é determinístico (de propósito):** som, efeitos de tela e ferramentas de desenvolvedor. Os dados de combate usam o sorteio geral (sem semente por enquanto); um servidor poderá semeá-lo por batalha.
- **Regra de ouro para o código novo:** nada de `Math.random()` nas regras do jogo; use `Rng.random()` (ou receba `rng` por parâmetro, como já fazem os módulos). O teste `tests/semente.test.js` falha se aparecer um `Math.random` fora do som e das ferramentas de desenvolvedor.
- Teste: `node tests/semente.test.js` (22 verificações, com o gerador real).

### Compartilhar a semente e salvar a sequência de mapas
- **Etiqueta "Semente N · Mapa M"** no cabeçalho (visível ao jogador): um clique copia o texto "Deepbound Krypta — semente N, mapa M." e um link `?seed=N&map=M`, que abre exatamente aquele mapa para a equipe analisar. Se o navegador não deixar copiar, o aviso mostra os números para anotar. Código: `js/ui/seed-share.js`.
- **Abrir um mapa direto:** `?seed=N&map=M`. O mapa M sai idêntico ao de quem jogou 1, 2, ..., M em sequência, porque `generateDungeonForGame` (em `js/dungeon/generator.js`) refaz em silêncio os mapas anteriores (o canto de partida e a memória dos tesouros atravessam os mapas).
- **Para o salvamento (a fazer):** `getRunInfo()` (em `js/game.js`) devolve `{ gameSeed, currentMap, mapsReached, maps: [{ index, seed }] }`: é isso que o arquivo de salvamento deve guardar. Basta a semente da partida e até que mapa a equipe chegou (as sementes de cada mapa derivam dela, e a lista já vem pronta). Para jogar os mesmos mapas de novo, `startRun(semente)` começa uma partida nova com aquela semente. O que muda entre jogadas com a mesma semente: o personagem, os sorteios de combate e as escolhas do jogador; os mapas (paredes, portas, itens, inimigos e armadilhas) são os mesmos.

## Celulares e tablets

Celular deitado (paisagem): a visão fica à esquerda e, à direita, os botões de toque (fixos no topo ao rolar), a equipe, o inventário e o histórico. A visão acompanha a rolagem.

Em telas de toque ou estreitas (até 980 px) o jogo troca de ordem: **a visão da masmorra, os botões de toque, a equipe (com habilidades e magias), o inventário e o histórico**, um embaixo do outro. Os **botões de toque** (`js/ui/touch-pad.js`) ficam embaixo da visão: girar à esquerda/direita, andar para frente e para trás e passo para os lados; segurar um botão de andar repete o passo. Usam as mesmas funções do teclado. Os textos estão em `js/i18n/pt-BR.js` (`touch.*`) e o estilo em `css/style.css` (final do arquivo). `node tests/toque.test.js`. **Ainda não é "mobile first"**: arrastar itens e retratos é pensado para o mouse (no toque, use o botão ↓ do slot para enviar o item).

## Pendências combinadas (para a etapa em que a GUI do Desenvolvedor for escondida)

- **Etiqueta da semente x trapaça.** Hoje a etiqueta "Semente N · Mapa M" fica sempre à vista e o link `?seed=N&map=M` abre qualquer mapa da partida. Sozinhos eles não revelam nada (a névoa continua), mas a semente da partida vale para TODOS os mapas dela, e quem tiver uma ferramenta de revelar o mapa (hoje, o botão "Revelar Mapa" da GUI do Desenvolvedor; sempre possível pelo Console F12) poderia ver mapas futuros de antemão. Decisão (14/12/2026): **por enquanto não mexer**. Quando a GUI do Desenvolvedor for escondida: (1) tirar a etiqueta do cabeçalho e colocá-la atrás de um botão "Reportar problema"; (2) com servidor, a semente fica no servidor e o código de reporte é gerado e conferido por ele (o jogador só recebe o mapa em que está).
- **GUI do Desenvolvedor:** esconder numa etapa mais avançada (teletransporte, revelar mapa, gerar nova masmorra, modos de desenho).
- **Limite sem servidor:** o jogo roda inteiro no navegador; quem abre o Console (F12) pode alterar a própria partida. Só um servidor resolve.
- **Retratos:** reduzidos pelo autor (hoje 1024×1024, ~490 KB cada).

## História

- **Abertura:** 8 cenas de uma frase cada na primeira vez que se joga (Pedralume e o Irmão Aurélio, o rei Teodorico, os quatro heróis, a descida), usando 4 imagens (duas cenas por imagem); dá para pular. Textos em `js/i18n/pt-BR-historia.js`, arte em `assets/ui/story_intro_1..4.png` (`docs/arte_historia.md`).
- **Pistas:** a partir da 2ª masmorra, cerca de 60% delas têm um pergaminho no chão (sorteio pela semente do jogo). Clicar nele abre a página; são 7, sempre na mesma ordem, e revelam quem está por trás das aparições.
- **Chefes:** na 1ª vez que cada um aparece há um diálogo antes da luta e, ao cair, uma cena de ameaça de retorno. Depois disso, só uma linha de texto na chegada e outra quando some.
- O progresso da história entra no salvamento.
