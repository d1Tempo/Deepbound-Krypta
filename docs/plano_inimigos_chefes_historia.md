# Plano: inimigos tardios, chefões e a história da Legião do Submundo

Rascunho para decidirmos juntos. Nada disto está no jogo ainda. Números de inimigos do SRD 5.1, para calibrar depois.

## 1. A história (o mote)
Sob as catacumbas existe o **Véu**, a passagem entre o mundo dos mortos e o dos vivos. Uma **Legião de espectros** do submundo quer atravessá-lo por inteiro para dominar o mundo dos vivos. O Véu só cede aos poucos, por **rachaduras**, e é por elas que os mortos sobem pelas masmorras. A missão do grupo é **descer as catacumbas e selar as rachaduras**, impedindo a passagem integral.
- Cada masmorra é um trecho de catacumba com uma rachadura. Os inimigos comuns são os que já escaparam; quanto mais fundo, mais perto do Véu e mais mortos-vivos.
- A **saída** de cada masmorra continua sendo o ponto de descida; nos mapas de chefão, a saída é o lugar da rachadura grande, guardada por um **General da Legião**.
- Os recrutas (Cassian, Elara e os próximos) são sobreviventes que também lutam contra a Legião. Textos e cenas seguem o modelo da cena de recrutamento.

## 2. Inimigos para masmorras tardias
Agrupados por faixa de mapa (a tabela única, `spawn-table.js`, só ganha novas linhas). Hoje: goblin, esqueleto, rato gigante, lobo, aranha gigante (mapas 1 a 3).

| Faixa | Inimigo (SRD) | CA / Vida | Ataque | Característica | Mecânica nova que exige |
|---|---|---|---|---|---|
| 3-4 | **Orc** | 13 / 15 | machado 1d12+3 | bruto, em bando com goblins | nenhuma |
| 4-6 | **Zumbi** | 8 / 22 | pancada 1d6+1 | lento (age em turnos alternados), **Fortitude dos Mortos**: ao ir a 0 de Vida, teste de CON para ficar com 1, exceto se o dano for radiante; imune a veneno | "age a cada 2 turnos" e "sobrevive a 0" |
| 4-6 | **Urso-pardo** | 11 / 34 | mordida 1d8+4 e garra 2d6+4 | animal, 2 ataques por turno | múltiplos ataques |
| 5-7 | **Sombra** | 12 / 16 | toque 2d6+2 necrótico, **drena Força** | resiste a armas comuns, vulnerável a radiante | resistência a dano não mágico; drenar atributo |
| 5-8 | **Carniçal** | 12 / 22 | garras 2d4+2, **paralisia** (CON 10) | em grupo | estado **paralisado** (compartilhado com magias de controle) |
| 7-9 | **Bugbear** | 16 / 27 | maça 2d8+2 | emboscador (1º golpe com vantagem) | nenhuma |
| 8-10 | **Espectro** | 12 / 22 | **drenar vida** 3d6 necrótico (reduz a Vida máxima, CON 10) | atravessa paredes, resiste a armas comuns, voa | Vida máxima reduzida; "atravessa" |
| 9-12 | **Carcaça** (*wight*) | 14 / 45 | espada 2 ataques + drenar vida | comanda mortos-vivos menores | nenhuma além das acima |
| 10-13 | **Ogro** | 11 / 59 | clava 2d8+4 | enorme, ocupa 2 posições da casa | tamanho 2 |
| 11-14 | **Múmia** | 11 / 58 | punho podre 2d6+3 + maldição | vulnerável a fogo | maldição (estado) |
| 13+ | **Espectro-lorde** (*wraith*) | 13 / 67 | drenar vida 4d8+3 | resiste a comuns | nenhuma além das acima |

Mortos-vivos importam: a **Punição Divina** do paladino (radiante) e o clérigo ganham função; a dica de batalha já considera resistência e vulnerabilidade.

**Infraestrutura em comum com as magias de controle:** estados de inimigo e de personagem (paralisado, atordoado, confuso, enfraquecido) e **Vida máxima reduzida**. Vale construir uma vez só e usar nos dois lados.

## 3. Chefões
- **Quando:** a cada 5 masmorras (5, 10, 15...). A cena do chefão acontece na **última sala** (a sala da saída), com o chefão numa posição fixa de frente para quem chega.
- **Como se luta:** um inimigo especial com **muita Vida**, com 2 ações por turno e **fases** por faixa de Vida (a 50% muda de comportamento: invoca ajudantes, ganha um ataque novo). O chefão ocupa a casa inteira (como a aranha).
- **Dica de batalha e cenas:** uma cena de apresentação (título, duas linhas, imagem 640x400) no estilo da cena de recrutamento, e uma de despedida quando ele cai.
- **Recompensa:** item único para a equipe e a **saída liberada**.

### Chefões que se repetem
Dois generais da Legião, que **voltam mais fortes** a cada ciclo (o espectro não morre de vez: se desfaz e volta ao submundo, com uma fala):
1. **O General Espectral** (guerreiro): armadura e espada fantasmagóricas, **2 ataques por turno** e **golpe que drena**; resiste a armas comuns. Ciclos 5, 15, 25...
2. **A Feiticeira dos Mortos** (feiticeiro): lança **necrótico à distância (atinge a fileira de trás)**, invoca **sombras** e **paralisa**; mais frágil (CA menor), mas se esconde atrás dos ajudantes. Ciclos 10, 20, 30...
- A cada volta: **+Vida, +dano e uma habilidade nova**, mais um trecho da história (de quem eram em vida, por que lideram a Legião).
- Marco final possível: no ciclo 30 (ou onde decidirmos), o **Senhor do Véu**, que reúne as duas formas.

## 4. Ordem de trabalho proposta
1. **Estados e Vida máxima reduzida** (infraestrutura comum), junto com as magias de controle.
2. **Mortos-vivos e animais** da tabela acima, em levas pequenas (cada um pede arte e sons).
3. **Sistema de chefão** (fases, 2 ações, casa inteira, cena de apresentação), com o General Espectral.
4. **A Feiticeira dos Mortos** e os retornos mais fortes.
5. **História:** cenas curtas entre os mapas de chefão, texto de abertura e o Senhor do Véu.

## 5. Para decidir
Veja as perguntas feitas na conversa (final do jogo, saída travada, retorno dos generais, por onde começar).
