/**
 * js/i18n/pt-BR-historia.js
 * Os textos da HISTÓRIA (português do Brasil): as 4 cenas de abertura, as páginas achadas nas masmorras (pistas), as falas dos chefes na primeira vez
 * que aparecem e a cena de ameaça de retorno quando caem pela primeira vez. Mesma regra do pt-BR.js (junta-se a ele; chaves e {placeholders} iguais em outros idiomas).
 * Chaves: story.intro.<n>.title/.1/.2/.3; story.clue.<id>.title/.1/.2; boss.scene.<id>.first.* (chegada) e boss.scene.<id>.fall.* (ameaça de retorno).
 * O MOTE: o rei Teodorico, de Valdoria, manda a equipe às catacumbas sob a vila de Pedralume, onde o Irmão Aurélio viu vultos subirem. Lá embaixo está o Véu, a passagem
 * dos mortos, rachado por alguém de dentro. Três capitães o servem (Frei Mortimer, Lorde Valdrek e Morwenna), e um quarto, o Senhor do Véu, fala por todos.
 */
I18n.register('pt-BR', {
  // --- Abertura (4 cenas)
  "story.skip": 'Pular',
  "story.next": 'Continuar',
  "story.begin": 'Descer às catacumbas',
  "story.imageAlt": 'Cena da história.',
  "story.intro.1.title": 'Pedralume, à meia-noite',
  "story.intro.1.1": 'Há semanas a vila de Pedralume, aos pés do castelo do rei, não dorme em paz.',
  "story.intro.1.2": 'Vultos pálidos sobem das catacumbas ao anoitecer, e quem os vê não volta o mesmo.',
  "story.intro.1.3": 'O Irmão Aurélio, o velho homem santo da vila, jura que não são lendas: algo desperta lá embaixo.',
  "story.intro.2.title": 'A convocação do rei',
  "story.intro.2.1": 'O rei Teodorico ouve o relato do Irmão Aurélio e manda chamar quem não teme o escuro.',
  "story.intro.2.2": 'Durgan Pedraforte, anão de barba trançada e machado pesado, que nunca recuou diante de uma porta fechada.',
  "story.intro.2.3": 'Helga Forjaluz, clériga anã de fé teimosa como a pedra, que já enterrou mortos demais para aceitar que eles não descansem.',
  "story.intro.3.title": 'Os que vieram dos bosques',
  "story.intro.3.1": 'Pelo mesmo chamado chegam dois elfos, de caminhos diferentes e o mesmo olhar atento.',
  "story.intro.3.2": 'Sylvar Ventofino, ladino de passos sem som, que não deixa escapar um detalhe.',
  "story.intro.3.3": 'Aelindra Lúmen, maga de voz calma e livros demais, que reconhece nas aparições um saber antigo e proibido.',
  "story.intro.4.title": 'A descida',
  "story.intro.4.1": 'Diante da boca das catacumbas, o Irmão Aurélio abençoa os quatro.',
  "story.intro.4.2": '"Descei, e lembrai: cada escada é um selo que se refaz. Descobri quem desperta os mortos, e fazei-os descansar."',
  "story.intro.4.3": 'Os quatro acendem as tochas. Lá embaixo, algo sussurra os seus nomes.',

  // --- Pistas achadas nas masmorras (uma página por vez, na ordem)
  "story.clue.found": 'Uma página antiga, quase apagada, jaz no chão. A equipe a lê.',
  "story.clue.close": 'Guardar na memória',
  "story.clue.guardian.title": 'Diário do Guardião',
  "story.clue.guardian.1": '"Selamos as catacumbas com escadas, uma sobre a outra. Cada descida é um selo, e a quem desce com fé os selos obedecem."',
  "story.clue.guardian.2": '"Se o Véu voltar a rachar, que o povo de Pedralume não ouse descer sem rezar."',
  "story.clue.letter.title": 'Carta rasgada',
  "story.clue.letter.1": '"Aurélio, meu aprendiz: os vultos subiram de novo ao anoitecer. As rachaduras não foram feitas pelo tempo."',
  "story.clue.letter.2": '"Alguém abriu o Véu de dentro para fora. Alguém que conhecia os selos."',
  "story.clue.mortimer.title": 'Pergaminho de Frei Mortimer',
  "story.clue.mortimer.1": '"Rezei quarenta anos pelos mortos desta cripta e nenhum deus respondeu. Se eles não descansam, que descansem como servos."',
  "story.clue.mortimer.2": 'A letra piora a cada linha. As últimas palavras estão escritas de trás para a frente.',
  "story.clue.valdrek.title": 'Registro de guerra',
  "story.clue.valdrek.1": '"O lorde Valdrek e a guarnição de Pedralume mantiveram o Véu fechado por três dias, até o último homem."',
  "story.clue.valdrek.2": '"O juramento dele dizia: nenhum morto passará. Quando caiu, passou a guardar o outro lado."',
  "story.clue.morwenna.title": 'Cartas de Morwenna',
  "story.clue.morwenna.1": '"Meu amor morreu numa noite de inverno. Os livros dizem que o Véu é fino nas catacumbas."',
  "story.clue.morwenna.2": '"Só uma fresta, só por um instante. Ninguém sentirá falta de uma fresta."',
  "story.clue.captains.title": 'Nota do Irmão Aurélio',
  "story.clue.captains.1": '"Os três que guardam as escadas não são carne: são o Véu usando rostos antigos. Derrubados, voltam, até que a rachadura se feche."',
  "story.clue.captains.2": '"A rachadura mais funda é a fonte de tudo. Quem a fechar deverá chegar ao último selo."',
  "story.clue.lord.title": 'A última página',
  "story.clue.lord.1": '"Há um quarto, sem rosto e sem nome, que fala por todos eles. Os antigos o chamavam de Senhor do Véu."',
  "story.clue.lord.2": '"Ele não quer matar os vivos. Quer a porta aberta. E a porta, dizem, abre para o outro lado."',

  // --- Os chefes: chegada (primeira vez, com a fala do chefe) e ameaça de retorno (primeira queda)
  "boss.scene.clerigo_sombrio.first.title": 'Frei Mortimer, o Clérigo Sombrio',
  "boss.scene.clerigo_sombrio.first.1": 'Um sacerdote de túnica negra reza diante de um altar profanado, e as palavras saem ao avesso.',
  "boss.scene.clerigo_sombrio.first.2": '"Guardei este selo por quarenta anos e ninguém rezou por mim. Agora rezo por quem vem de baixo."',
  "boss.scene.clerigo_sombrio.first.3": 'As feridas dele se fecham sozinhas. Nada que o Véu devolve morre de verdade.',
  "boss.scene.clerigo_sombrio.fall.title": 'O sacerdote não descansa',
  "boss.scene.clerigo_sombrio.fall.1": 'Frei Mortimer tomba, e o corpo se desfaz em névoa verde, sem peso e sem sangue.',
  "boss.scene.clerigo_sombrio.fall.2": '"Rezai o quanto quiserdes. O Véu me devolve sempre. Voltarei, e a minha prece será mais forte."',
  "boss.scene.clerigo_sombrio.fall.3": 'Uma porta trancada, lá no fundo, estala e se abre.',
  "boss.scene.general_espectral.first.title": 'Lorde Valdrek, o General Espectral',
  "boss.scene.general_espectral.first.1": 'A armadura se ergue sozinha, e dois olhos azuis se acendem no elmo vazio.',
  "boss.scene.general_espectral.first.2": '"Jurei guardar o Véu até o último homem. Caí, e o juramento não me largou. Agora o guardo para o outro lado."',
  "boss.scene.general_espectral.first.3": 'Ele comandou uma guarnição inteira. Agora comanda esta saída.',
  "boss.scene.general_espectral.fall.title": 'Um juramento não se quebra',
  "boss.scene.general_espectral.fall.1": 'O General Espectral se desfaz em poeira e ferrugem, e a espada tine no chão.',
  "boss.scene.general_espectral.fall.2": '"Aço nenhum quebra um juramento. Voltarei ao meu posto, e voltarei mais forte."',
  "boss.scene.general_espectral.fall.3": 'A passagem para as profundezas está livre.',
  "boss.scene.feiticeira_dos_mortos.first.title": 'Morwenna, a Feiticeira dos Mortos',
  "boss.scene.feiticeira_dos_mortos.first.1": 'Runas roxas giram no ar. Uma mulher de capuz e cabelos pálidos ergue o cajado e sorri.',
  "boss.scene.feiticeira_dos_mortos.first.2": '"Fui eu que abri a primeira rachadura, pequenos. Quem se despede de um amor sem tentar trazê-lo de volta?"',
  "boss.scene.feiticeira_dos_mortos.first.3": 'Ela atravessou o Véu por vontade própria. Sabe muito bem o que faz.',
  "boss.scene.feiticeira_dos_mortos.fall.title": 'O véu não a prende',
  "boss.scene.feiticeira_dos_mortos.fall.1": 'Morwenna se dissolve num lamento, e as runas caem como cinzas.',
  "boss.scene.feiticeira_dos_mortos.fall.2": '"Sou o que o Véu quer que eu seja. Ele me chamará de volta, e eu voltarei."',
  "boss.scene.feiticeira_dos_mortos.fall.3": 'O caminho adiante se abre, e o ar fica menos pesado.',

  // --- Nas outras vezes: só uma linha de texto (sem cena)
  "boss.return.clerigo_sombrio": 'Frei Mortimer volta do Véu, as preces mais fortes do que antes.',
  "boss.return.general_espectral": 'Lorde Valdrek volta ao seu posto, mais forte do que antes.',
  "boss.return.feiticeira_dos_mortos": 'Morwenna volta pela rachadura, mais forte do que antes.',
  "boss.vanish.clerigo_sombrio": 'Frei Mortimer some na névoa, mas o Véu ainda pode devolvê-lo.',
  "boss.vanish.general_espectral": 'Lorde Valdrek some na poeira, mas o Véu ainda pode devolvê-lo.',
  "boss.vanish.feiticeira_dos_mortos": 'Morwenna some entre as runas, mas o Véu ainda pode devolvê-la.'
});
