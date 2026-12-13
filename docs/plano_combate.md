# Plano do combate (Deepbound Krypta)

Pedidos do jogador (resumo fiel) e como cada um será atendido, em etapas pequenas e jogáveis.

## Decisões já tomadas
- **Arte:** improvisada por código (provisória); o jogador a substituirá depois. Trocar o PNG mantendo o nome e o número de quadros basta.
- **Animação por sprites** (sequência de quadros em uma folha PNG, fila de 64x64): estética de clássicos de pixel art e processamento enxuto (uma imagem por animação, recorte do quadro, ~9 redesenhos por segundo só enquanto há inimigo).
- **Inimigos** ocupam a casa à frente (como no Eye of the Beholder) e bloqueiam a passagem. **Atacam em grupo: até 4 na mesma casa**, em 2×2 (frente-esquerda, frente-direita, fundo-esquerda, fundo-direita), como a formação da equipe; sozinho, o inimigo fica no centro. Grupos mistos (ex.: 3 goblins e 1 esqueleto) valem. O cerco (inimigos nas casas laterais) fica para depois.
- **Animações dos inimigos:** (a) esperando a vez, balançando no lugar em posição de ataque; (b) atacando.
- **Efeitos na visão dos personagens:** ataque que ERRA = vento passando na diagonal; ataque que ACERTA = sangue jorrando na diagonal.
- **Ataques dos personagens:** mesmos efeitos físicos (sangue/vento) e, para magia: bola de fogo, dardo mágico, bola de gelo, raio etc.
- A matemática (dados, CA, dano) fica **oculta**: o jogador só vê o resultado prático.

## Etapas
1. **Inimigo à frente, animado, e efeitos do ataque dele** — FEITA. Catálogo (`enemy-catalog.js`), estado e animação (`enemy-world.js`), desenho em pé com perspectiva e escurecimento (`render/enemies.js`), efeitos de sangue e vento (`render/combat-fx.js`), arte provisória (`tools/gerar_inimigos.py`), ferramenta de Console `DevEnemies`. Testes: `tests/combat.test.js`.
1b. **Grupos de até 4 inimigos** — FEITA. Posições 2×2 na casa à frente (fileira de trás aparece no vão entre os da frente), fases de animação próprias, ataques do grupo escalonados (um depois do outro), `DevEnemies.spawnGroup` e `attackGroup`. Testes em `tests/combat.test.js`.
2. **Ataque dos personagens** — FEITA. Dois jeitos de atacar: **clicar no inimigo** (o personagem selecionado ataca) e o **botão ⚔ no cartão** de cada personagem (aparece só em combate; ataca o alvo marcado ou o da frente). Regras do SRD em `combat-rules.js` (d20 + Força ou Destreza + proficiência contra a CA; 20 natural é crítico, 1 natural erra; dano mínimo 1; versátil e acuidade), tudo oculto: o jogador só lê "acertou/errou" e a gravidade do ferimento (arranhão, feriu, devastador). Alcance: corpo a corpo atinge a casa à frente; arma de alcance até 4 casas; **a fileira de trás só é atingida por arma de alcance ou magia, ou depois que a da frente cai**. Cada inimigo tem área de clique, marca do alvo e barra de vida (sem números), pisca e treme ao ser ferido e **cai e some** ao morrer. Sangue (acerto) ou vento (erro) saem do inimigo. Cada golpe que acerta gasta 1 de durabilidade da arma (aviso aos 20%; **quebra** em 0 e some da mão); desarmado ainda dá soco. Recuperação de 900 ms entre golpes do mesmo personagem (provisória, até haver turnos). Código: `combat-rules.js`, `combat.js`, `enemy-world.js`, `render/enemies.js`. Testes: `tests/combat-attack.test.js`. **Retaguarda da equipe (decidido):** quem está nas posições de trás só ataca com arma de longo alcance ou magia; corpo a corpo e soco só na frente (o aviso manda trocar de lugar). **Munição (decidido):** arco gasta flecha, besta gasta virote, funda gasta projétil (1 por disparo, acertando ou não), tirados da bolsa de quem atira; sem munição o personagem não atira e o golpe não é gasto; a última munição gera aviso. Cada tipo empilha até 20 num slot. No chão, a munição aparece **solta, uma unidade por vez** (3 por mapa: flecha 50%, virote 30%, projétil 20%), e empilha ao pegar. Arte provisória em `tools/gerar_municao.py`. *Fica para depois:* recuperar parte da munição (o SRD devolve metade), e custo de Fadiga por ataque (virá com os turnos).
3. **Turnos e ataque do inimigo** — ordem dos turnos (iniciativa) entre todos os inimigos do grupo e os personagens, cada inimigo escolhe um personagem (frente primeiro; os de trás só são alcançados quando a frente cai ou por alcance/magia), dano em Vida, efeito de sangue/vento já pronto, derrota e vitória (XP/loot).
4. **Magias de ataque** — efeitos: dardo mágico, bola de fogo, bola de gelo, raio. Cada um uma animação própria (projétil cruzando a tela e explosão no inimigo), ligada às classes que conjuram e a pergaminhos de combate.
5. **Ligações com o resto do jogo** — emboscada do descanso (já existe no descanso, passa a gerar combate), poções e pergaminhos no meio da luta, mais tipos de inimigo e suas animações.

## Como ver a Etapa 1 no jogo (Console do navegador)
```
DevEnemies.spawn('goblin')      // ou 'skeleton'; aparece na casa à frente
DevEnemies.attack('hit')        // ataca e ACERTA: sangue na diagonal
DevEnemies.attack('miss')       // ataca e ERRA: vento na diagonal
DevEnemies.spawn('skeleton', { minDist: 3 })   // outro, mais longe
DevEnemies.spawnGroup('goblin', 4)             // grupo de 4 na casa à frente (2x2)
DevEnemies.spawnGroup(['goblin','goblin','skeleton','goblin'])   // grupo misto
DevEnemies.attackGroup('mixed')                // todos atacam um depois do outro; 'hit', 'miss' ou 'mixed'
DevEnemies.fx('wind', { from: 'party' })       // só o efeito (sentido oposto: ataque da equipe)
DevEnemies.clear()
```
