/**
 * js/party/character-presets.js
 * Os 6 personagens fixos do início do jogo (dados puros, no formato do CharacterSchema). O jogador escolhe 4.
 * Todos são de nível 1 aqui e não evoluem (Cassian e Elara, quando recrutados no meio da jornada, entram em nível 2: veja Recruits) e começam com 1 ração na bolsa (mais o que cada um já carregava) e, quem sabe usar arco ou besta (proficiência da classe), com a arma de disparo e uma aljava de 20 flechas ou virotes (Durgan e Cassian: arco longo; Helga e Sylvar: arco curto; Aelindra: besta leve; Elara já empunha o arco longo). Nomes provisórios. Os retratos (assets/portraits/) ainda serão criados.
 * "hp": null e "fp": null significam "máximo"; as pontuações base são as anteriores aos bônus de raça.
 */
const CharacterPresets = (function () {
  // Os 4 do grupo inicial, em ordem de formação (frente: guerreiro e clériga; trás: ladino e maga). Os outros presets (Cassian, Elara) só entram por recrutamento.
  const STARTING_GROUP = ['preset-guerreiro-anao-m', 'preset-clerigo-anao-f', 'preset-ladino-elfo-m', 'preset-mago-elfo-f'];
  const PRESETS = [
    {
      schemaVersion: 1, id: 'preset-guerreiro-anao-m',
      source: { type: 'preset' },
      identity: { name: 'Durgan Pedraforte', race: 'dwarf', subrace: 'hill', gender: 'male', class: 'fighter', level: 1, portrait: 'assets/portraits/durgan.png' },
      base: { abilities: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 }, skillProficiencies: ['athletics', 'perception'] },
      progress: { hp: null, fp: null, hands: { right: 'greatsword', left: null }, equipment: { torso: 'chain_mail' }, inventory: ['ration', 'longbow', { id: 'arrow', count: 20 }] }
    },
    {
      schemaVersion: 1, id: 'preset-clerigo-anao-f',
      source: { type: 'preset' },
      identity: { name: 'Helga Forjaluz', race: 'dwarf', subrace: 'hill', gender: 'female', class: 'cleric', level: 1, portrait: 'assets/portraits/helga.png' },
      base: { abilities: { str: 13, dex: 10, con: 14, int: 8, wis: 15, cha: 12 }, skillProficiencies: ['medicine', 'religion'] },
      progress: { hp: null, fp: null, hands: { right: 'mace', left: 'shield' }, equipment: { torso: 'scale_mail' }, inventory: ['potion_healing', 'ration', 'shortbow', { id: 'arrow', count: 20 }] }
    },
    {
      schemaVersion: 1, id: 'preset-ladino-elfo-m',
      source: { type: 'preset' },
      identity: { name: 'Sylvar Ventofino', race: 'elf', subrace: 'high', gender: 'male', class: 'rogue', level: 1, portrait: 'assets/portraits/sylvar.png' },
      base: { abilities: { str: 8, dex: 15, con: 14, int: 13, wis: 12, cha: 10 }, skillProficiencies: ['stealth', 'investigation', 'sleight_of_hand', 'athletics'], expertise: ['thieves_tools', 'perception'] },
      progress: { hp: null, fp: null, hands: { right: 'shortbow', left: null }, equipment: { torso: 'leather' }, inventory: ['rapier', 'dagger', 'ration', { id: 'arrow', count: 20 }, 'lockpicks'] }
    },
    {
      schemaVersion: 1, id: 'preset-mago-elfo-f',
      source: { type: 'preset' },
      identity: { name: 'Aelindra Lúmen', race: 'elf', subrace: 'high', gender: 'female', class: 'wizard', level: 1, portrait: 'assets/portraits/aelindra.png' },
      base: { abilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 }, skillProficiencies: ['arcana', 'investigation'] },
      progress: { hp: null, fp: null, hands: { right: 'light_crossbow', left: null }, equipment: {}, inventory: ['quarterstaff', 'dagger', 'ration', { id: 'bolt', count: 20 }] }
    },
    {
      schemaVersion: 1, id: 'preset-paladino-humano-m',
      source: { type: 'preset' },
      identity: { name: 'Cassian Valdoro', race: 'human', subrace: 'standard', gender: 'male', class: 'paladin', level: 1, portrait: 'assets/portraits/cassian.png' },
      base: { abilities: { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 14 }, skillProficiencies: ['athletics', 'religion'] },
      progress: { hp: null, fp: null, hands: { right: 'longsword', left: 'shield' }, equipment: { torso: 'chain_mail' }, inventory: ['ration', 'longbow', { id: 'arrow', count: 20 }] }
    },
    {
      schemaVersion: 1, id: 'preset-ladino-humano-f',
      source: { type: 'preset' },
      identity: { name: 'Elara Bosquefundo', race: 'human', subrace: 'standard', gender: 'female', class: 'rogue', level: 1, portrait: 'assets/portraits/elara.png' },
      base: { abilities: { str: 10, dex: 17, con: 14, int: 15, wis: 13, cha: 9 }, skillProficiencies: ['stealth', 'investigation', 'perception', 'sleight_of_hand'], expertise: ['thieves_tools', 'perception'] },
      progress: { hp: null, fp: null, hands: { right: 'shortbow', left: null }, equipment: { torso: 'studded_leather' }, inventory: ['rapier', 'dagger', 'ration', { id: 'arrow', count: 20 }, 'lockpicks'] }
    }
  ];

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }
  // Devolve cópias, para ninguém alterar os modelos sem querer.
  function all() {
    return PRESETS.map(clone);
  }
  function get(id) {
    const p = PRESETS.find(x => x.id === id);
    return p ? clone(p) : null;
  }
  return { all, get, STARTING_GROUP: STARTING_GROUP.slice() };
})();
