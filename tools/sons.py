#!/usr/bin/env python3
"""
tools/sons.py
Confere os efeitos sonoros do jogo contra o catálogo (js/core/sfx-catalog.js):
  - escreve assets/audio/sfx/manifest.json (a lista dos arquivos que existem; é ela que o jogo lê, para não pedir arquivos que faltam);
  - mostra o que já existe, o que está parcial e o que ainda falta;
  - com --guia, reescreve o guia docs/sons.md (lista completa, com os pedidos sugeridos para o gerador de efeitos).
Uso:  python3 tools/sons.py            (depois de colocar arquivos novos em assets/audio/sfx/)
      python3 tools/sons.py --guia     (atualiza também o docs/sons.md)
Arquivos: assets/audio/sfx/<stem>_1.mp3, <stem>_2.mp3... (também .ogg ou .wav), stems no catálogo.
"""
import json, os, re, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SFX = os.path.join(ROOT, 'assets', 'audio', 'sfx')

def catalog():
    js = os.path.join(ROOT, 'js', 'core', 'sfx-catalog.js')
    code = "const fs=require('fs');const c=new Function(fs.readFileSync(process.argv[1],'utf8')+';return SFX_CATALOG;')();console.log(JSON.stringify(c));"
    return json.loads(subprocess.check_output(['node', '-e', code, js]))

def existing_files():
    out = []
    for dirpath, _, names in os.walk(SFX):
        for n in names:
            if re.search(r'\.(mp3|ogg|wav)$', n, re.I) and n.lower() != 'manifest.json':
                out.append(os.path.relpath(os.path.join(dirpath, n), SFX).replace(os.sep, '/'))
    return sorted(out)

def matches(files, stem):
    pre = stem.lower() + '_'
    return [f for f in files if f.lower().startswith(pre) and re.fullmatch(r'\d+\.(mp3|ogg|wav)', f.lower()[len(pre):])]

def guide(cat, files):
    L = ['# Efeitos sonoros (guia)', '',
         'Como trabalhamos: **você** cria os sons (por exemplo no ElevenLabs, em "Sound Effects") e **eu** cuido do código. O jogo lê o catálogo',
         '`js/core/sfx-catalog.js`; cada som tem um nome-base ("stem") e variações numeradas. Se um arquivo não existe, aquele som simplesmente fica em silêncio.', '',
         '## Como adicionar um som',
         '1. Gere o efeito (curto e **seco**, sem música nem eco longo; cortar o silêncio do começo ajuda a sincronia). Exporte em **mp3** (ou ogg/wav).',
         '2. Salve em `assets/audio/sfx/` com o nome `<stem>_1.mp3`, `<stem>_2.mp3`... (a tabela abaixo diz o nome exato). Quanto mais variações, menos repetitivo: o jogo sorteia uma por vez e nunca repete a anterior.',
         '3. Rode `python3 tools/sons.py` (atualiza `assets/audio/sfx/manifest.json` e mostra o que falta). Se você não roda comandos, me peça: eu rodo e publico.',
         '4. Teste no jogo. Teclas: **M** liga/desliga o som. No Console: `Sfx.play("swing_melee")` toca um som; `Sfx.setVolume("sfx", 0.5)` e `Sfx.setVolume("music", 0.3)` ajustam os volumes (a escolha fica guardada).', '',
         '## Dicas de sincronia e volume',
         '- O golpe do inimigo acerta uns **0,33 s** depois de começar a animação. Por isso há dois sons por ataque: o do **começo** (grito, swing, disparo) e o do **impacto** (acerto ou erro).',
         '- Efeitos de impacto: 0,3 a 0,8 s. Gritos e magias: até 1 s. Vitória e derrota: até 3 s. Mais comprido que isso atrapalha a sequência dos turnos.',
         '- Volume: deixe os arquivos com volume parecido (normalizados); o volume de cada som no jogo é ajustado no catálogo (campo `volume`), sem regerar o arquivo.', '',
         '## Lista dos sons', '',
         '| Situação | Arquivo (stem) | Variações | Pedido sugerido (inglês) | Status |', '|---|---|---|---|---|']
    for id_, e in cat.items():
        have = matches(files, e['stem'])
        st = '✅ ' + str(len(have)) + '/' + str(e['variants']) if len(have) >= e['variants'] else ('🟡 ' + str(len(have)) + '/' + str(e['variants']) if have else '⬜ falta')
        L.append('| %s | `%s_N` | %d | %s | %s |' % (e['desc'], e['stem'], e['variants'], e['prompt'], st))
    L += ['', 'Música de fundo: `assets/audio/bgm/Crypt_of_Quiet_Ages.mp3`. Vento em laço: `assets/audio/sfx/vento_1.ogg`.', '',
          '## Quando cada som toca (para eu ligar no código)', '',
          '- `swing_*`, `bow_shot`, `crossbow_shot`, `sling_shot`: no começo do ataque de um personagem (conforme a arma).',
          '- `impact_on_enemy`/`impact_on_party`/`miss_by_*`/`venom_splash`: junto da animação (sangue, vento ou gosma verde); `impact_crit` soma-se ao golpe crítico.',
          '- `enemy_attack_<inimigo>`: quando o inimigo começa a animação de ataque; `enemy_die_<inimigo>`: quando cai.',
          '- `spell_*`: junto da animação de cada magia; `spell_heal`: Curar Ferimentos. `poison_tick`: perda de Vida por veneno; `poison_cured`: veneno cessou.',
          '- `battle_start`, `victory`, `defeat`, `flee`, `party_fall`, `weapon_break`, `drink_potion`, `eat`, `scroll_read`, `coin`.', '',
          'Para um **novo inimigo**, basta criar `enemy_attack_<id>` e `enemy_die_<id>` no catálogo (me peça, ou copie uma linha existente).']
    return '\n'.join(L) + '\n'

def main():
    cat = catalog(); files = existing_files()
    json.dump({'files': files}, open(os.path.join(SFX, 'manifest.json'), 'w'), indent=1)
    ok = part = miss = 0
    for id_, e in cat.items():
        n = len(matches(files, e['stem']))
        if n >= e['variants']: ok += 1
        elif n: part += 1; print('  parcial  %-26s %d/%d  (%s_N)' % (id_, n, e['variants'], e['stem']))
        else: miss += 1
    print('Sons: %d completos, %d parciais, %d sem arquivo (de %d). Manifesto atualizado (%d arquivos).' % (ok, part, miss, len(cat), len(files)))
    if miss and '--lista' in sys.argv:
        for id_, e in cat.items():
            if not matches(files, e['stem']): print('  falta    %-26s %s_N' % (id_, e['stem']))
    if '--guia' in sys.argv:
        open(os.path.join(ROOT, 'docs', 'sons.md'), 'w', encoding='utf-8').write(guide(cat, files))
        print('docs/sons.md atualizado.')

if __name__ == '__main__':
    main()
