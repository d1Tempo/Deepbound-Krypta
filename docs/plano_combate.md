# Plano do combate (Deepbound Krypta)

Pedidos do jogador (resumo fiel) e como cada um será atendido, em etapas pequenas e jogáveis.

## Decisões já tomadas
- **Arte:** improvisada por código (provisória); o jogador a substituirá depois. Trocar o PNG mantendo o nome e o número de quadros basta.
- **Animação por sprites** (sequência de quadros em uma folha PNG, fila de 64x64): estética de clássicos de pixel art e processamento enxuto (uma imagem por animação, recorte do quadro, ~9 redesenhos por segundo só enquanto há inimigo).
- **Inimigos** ocupam uma casa à frente (como no Eye of the Beholder) e bloqueiam a passagem.
- **Animações dos inimigos:** (a) esperando a vez, balançando no lugar em posição de ataque; (b) atacando.
- **Efeitos na visão dos personagens:** ataque que ERRA = vento passando na diagonal; ataque que ACERTA = sangue jorrando na diagonal.
- **Ataques dos personagens:** mesmos efeitos físicos (sangue/vento) e, para magia: bola de fogo, dardo mágico, bola de gelo, raio etc.
- A matemática (dados, CA, dano) fica **oculta**: o jogador só vê o resultado prático.

## Etapas
1. **Inimigo à frente, animado, e efeitos do ataque dele** — FEITA. Catálogo (`enemy-catalog.js`), estado e animação (`enemy-world.js`), desenho em pé com perspectiva e escurecimento (`render/enemies.js`), efeitos de sangue e vento (`render/combat-fx.js`), arte provisória (`tools/gerar_inimigos.py`), ferramenta de Console `DevEnemies`. Testes: `tests/combat.test.js`.
2. **Ataque dos personagens** — clicar no inimigo / botão de ataque por personagem; rolagem de acerto e dano do SRD (oculta); animação do inimigo ao ser ferido, vida, morte (some caindo); efeitos de sangue/vento saindo do inimigo; desgaste da arma.
3. **Turnos e ataque do inimigo** — ordem dos turnos (iniciativa), o inimigo escolhe um personagem (frente primeiro), dano em Vida, efeito de sangue/vento já pronto, derrota e vitória (XP/loot).
4. **Magias de ataque** — efeitos: dardo mágico, bola de fogo, bola de gelo, raio. Cada um uma animação própria (projétil cruzando a tela e explosão no inimigo), ligada às classes que conjuram e a pergaminhos de combate.
5. **Ligações com o resto do jogo** — emboscada do descanso (já existe no descanso, passa a gerar combate), poções e pergaminhos no meio da luta, vários inimigos na mesma luta, mais tipos de inimigo e suas animações.

## Como ver a Etapa 1 no jogo (Console do navegador)
```
DevEnemies.spawn('goblin')      // ou 'skeleton'; aparece na casa à frente
DevEnemies.attack('hit')        // ataca e ACERTA: sangue na diagonal
DevEnemies.attack('miss')       // ataca e ERRA: vento na diagonal
DevEnemies.spawn('skeleton', { minDist: 3 })   // outro, mais longe
DevEnemies.fx('wind', { from: 'party' })       // só o efeito (sentido oposto: ataque da equipe)
DevEnemies.clear()
```
