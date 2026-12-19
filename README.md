# Fight Friends

Jogo de luta cartoon 2.5D que roda no navegador, com **Hotmonster**, **Flash**, **Genildo**, **Anderson Silva**, **HGL** e **Davidson**, e os BOSS **Trump** e **Lula**. Dá para jogar online com um amigo, em 2 jogadores no mesmo PC ou contra o computador, em seis cenários: a **rua** ao pôr do sol, a **praia**, o **Pet Shop Canaã**, o **Marco Zero**, **Brasília** e a **Casa Branca**. No "Sorteio", cada BOSS luta no cenário dele: o Trump na Casa Branca (que só sai com ele) e o Lula em Brasília.

**Jogar:** https://chatiacreator.github.io/briga-cartoon/

Feito com [three.js](https://threejs.org/) (personagens 3D) e [PeerJS](https://peerjs.com/) (online direto entre os dois navegadores). Não tem etapa de build: são só arquivos estáticos.

## Como testar o Arcade

Esta versão roda localmente com os mesmos arquivos do jogo. Na pasta que contém o `index.html`, use `python3 -m http.server 4177 --bind 127.0.0.1` ou, no Windows, `py -m http.server 4177 --bind 127.0.0.1`. Abra **http://127.0.0.1:4177/** em um navegador com WebGL 2.

1. Em **Modo Arcade**, escolha o lutador, o visual e a dificuldade. Clique em **Iniciar**.
2. Veja a sequência de oito lutas. Clique em **Lutar** para entrar na arena. Na última fase, o chefão fica mais agressivo quando chega à metade da vida.
3. Uma derrota abre uma contagem de dez segundos. **Continuar** gasta um dos três créditos e repete a mesma luta. Empates dão revanche grátis.
4. Volte ao menu e use **Retomar** para recomeçar a fase. A campanha e o recorde ficam neste navegador e endereço, se o armazenamento local estiver disponível. Iniciar outra campanha substitui a anterior.
5. Para comparar os estilos de CPU, use **Contra o computador**. A dificuldade **Insano** também funciona nesse modo.

Cada luta vencida vale 1.000 pontos. Cada round vencido nessa luta rende 20 pontos por segundo restante, 3.000 por vitória perfeita e até 1.500 pelo maior combo. Derrotar o chefão vale 10.000 extras e concluir sem gastar créditos dá mais 15.000.

### Testes da IA

Rode `npm test` para testar as regras. Para repetir a liga, use `node tools/liga.mjs 0.6 33`. O primeiro valor seleciona Fácil (0.25), Médio (0.6), Difícil (0.95) ou Insano (1.1). O segundo dá o número de pares de partidas por confronto, com os lados invertidos e as mesmas sementes.

## Como jogar

| Ação | Teclado (jogador 1 / online / CPU) | Jogador 2 (mesmo PC) | Controle |
|---|---|---|---|
| Mover / pular / agachar | `W A S D` (online e CPU: setas também) | Setas | Analógico ou direcional |
| Soco fraco / forte | `J` / `K` | `,` / `.` | X / Y |
| Chute fraco / forte | `U` / `I` | `M` / `N` | A / B |
| SUPER (barra cheia) | `O` | `/` | RB |
| Atalho do especial | `L` | Num 6 | LB |
| VOADORA / ESTRELA | `H` / `Y` | `Ç` / `~` (Num 7 / 8) | LT / RT |
| Pausa / menu | `Esc` | | |

- **Especial:** `↓ ↘ →` + soco, ou o atalho.
  - **Hotmonster:** arremessa um saco de ração em arco.
  - **Flash:** dá uma investida relâmpago.
  - **Genildo** (policial militar): saca a pistola e atira.
  - **Anderson Silva:** **ARMADA**, chute giratório de capoeira que avança e derruba.
  - **HGL** (mecânico): **CARRINHO**, desliza por baixo dos golpes altos e dos tiros e derruba. Só é defendido agachado.
  - **Trump** (BOSS, mais vida, mais lento e pesado): **TARIFAÇO**, um direto longo que avança e derruba.
  - **Lula** (BOSS, mais vida, pesado): **PICANHA**, um direto pesado com um passo à frente que derruba.
- **Super:** precisa da barra cheia, que enche quando você bate e quando apanha.
  - **Hotmonster:** chuva de sacos de ração do céu.
  - **Flash:** bebe **GARRA Energy** e ganha +50% de dano e +20% de velocidade por 8 segundos.
  - **Genildo:** **TOLERÂNCIA ZERO**, uma rajada de 5 tiros.
  - **Anderson Silva:** **LIGANDO PRA CASADA**, faz uma ligação e recupera vida. No começo ninguém acerta ele; depois, se apanhar, a ligação cai.
  - **HGL:** **CHAVE DE FENDA**, arremessa a chave de fenda girando no inimigo e derruba.
  - **Trump:** **VOCÊ ESTÁ DEMITIDO!**, aponta o dedo rindo e arremessa o adversário para o outro lado, mesmo de média distância.
  - **Lula:** **FAZ O L!**, faz o L com a mão e solta uma onda verde e amarela em volta dele, que arremessa quem estiver perto, até atrás dele.
- **Golpes com direção** (em pé, para todos):
  - **→ + soco forte = CRUZADO:** avança, empurra longe e emenda no especial.
  - **← + soco forte = UPPER:** contra quem pula; no começo ninguém acerta você, e quem estiver no ar cai.
  - **→ + chute = CHUTE POR CIMA:** mais lento, só é defendido **em pé** (pega quem fica agachado).
  - O soco forte do Hotmonster, do Davidson e do Trump alterna entre direto, gancho e gancho com a outra mão.
- **VOADORA:** corre e chuta voando. Acerta no alto, então só é defendida em pé.
- **ESTRELA:** estrela com chute que derruba.
- **AGARRÃO:** colado no adversário, para frente (ou para trás) + soco forte. Joga o adversário por cima do ombro e ele cai do outro lado. Não dá para defender: para escapar, aperte soco forte logo que for agarrado.
- **ESQUIVA:** toque duas vezes para trás (no celular, puxe o direcional duas vezes). O lutador abaixa e escapa para trás, sem poder ser acertado no começo.
- **CORRIDINHA:** toque duas vezes para frente. O lutador avança rápido (uns 70 cm). No meio dela, qualquer golpe (ou `↑`) sai na hora; correndo ele não defende.
  - **RASTEIRA DESLIZANTE:** corridinha + chute (ou chute forte). Desliza no chão e derruba. É baixa (defenda agachado) e, defendida, deixa quem deslizou aberto.
- **LEVANTAR ROLANDO:** caído no chão, segure para trás (ou para frente). O lutador rola uns 90 cm sem poder ser acertado e levanta bem antes de quem fica deitado.
- **Sequência de socos:** apertando soco fraco seguido saem até 4 socos.
- **Defesa:** segure para trás. Agachado, você também defende os golpes baixos (rasteira e chute baixo). Golpes no ar só são defendidos em pé.
- **Combos:** um golpe que acerta pode ser cancelado num mais forte. Exemplo: soco fraco → soco forte → especial → super.
  - Golpes fracos emendam entre si (até 4 seguidos).
  - No meio de um combo, o lutador dá um passinho à frente sozinho para o próximo golpe alcançar, então um combo que começou acertando continua acertando.
  - O especial (`↓ ↘ →` + soco ou o atalho) tem prioridade sobre a sequência do lutador: soco forte → atalho do especial sai especial mesmo no Flash.
- **Lançar:** `↓` + soco forte joga o adversário para cima. Segure `↑` para pular atrás dele e bater no ar (até 3 golpes antes de ele cair).
  - **Combo aéreo:** no ar, um golpe fraco que acerta pode ser cancelado em outro golpe. Exemplo: `↓` + soco forte, segure `↑`, depois soco → chute → chute forte (4 acertos).
- **Segunda sequência (chute que derruba):** Hotmonster soco forte → chute forte (giratório); Flash chute → chute forte (de costas); Genildo soco forte → chute forte; Anderson soco, soco → chute forte; HGL soco forte → chute forte (machado, quica no chão); Davidson soco forte → chute forte (giratório voador).
- **Sequência de cada lutador:**
  - **Hotmonster, FÚRIA DO MONSTRO:** soco, soco, soco forte. O adversário quica no chão e dá para emendar o especial.
  - **Flash, UPPER RELÂMPAGO:** soco forte, soco forte (cotovelada e uppercut que lança). Depois, pule e chute no ar, ou use o especial.
  - **Genildo, ENQUADRO:** chute, chute, soco forte (joelhada, joelhada, uppercut que lança). Depois, o tiro do especial acerta no ar.
  - **Anderson Silva, ARMADA DO ANDERSON:** soco forte, chute forte (cotovelada e armada de capoeira que lança). Depois, pule e chute no ar.
  - **HGL, CABEÇADA ILEGAL:** chute, soco forte (cabeçada que lança). Depois, pule e acerte a bicicleta no ar.
- **Quarta sequência (chute forte, chute forte, chute forte):** três golpes; o último derruba.
  - **Hotmonster, TERREMOTO:** martelada de cima (só se defende em pé), depois pula em cima e o adversário quica no chão.
  - **Flash, PIRUETA ELÉTRICA:** coice e chute giratório no ar.
  - **Genildo, BACULEJO:** joelhada no clinch e coronhada com a pistola.
  - **Anderson Silva, RODA DE CAPOEIRA:** meia-lua de frente e meia-lua de compasso.
  - **HGL, REVISÃO COMPLETA:** duas estocadas com a chave de fenda.
  - **Davidson, MALANDRAGEM:** queixada e armada.
  - **Trump, NEGOCIAÇÃO:** ombrada e um tapa de costas da mão.
  - **Hallsmonster, PIRULITADA:** duas pancadas com um pirulito gigante.
  - **Gustavo, TIRO DE META:** uma chapa e um chute de goleiro de voleio.
  - **Arthur, TABELA:** um chute de lado e um CHUTE DE PRIMEIRA girando.
- **LATERAL (Arthur, ↓↙← + soco):** cobrança de lateral, a bola sai de trás da cabeça em arco e cai na média ou longa distância (pega também quem pula).
- **CHUTE TORNADO (Anderson, ↓↙← + soco):** gira, pula e solta o chute no ar; no pulo, rasteiras e projéteis baixos passam por baixo dele e ele não pode ser agarrado.
- **SUPERMAN (Flash, ↓↙← + soco):** salta meia arena e soca de cima; só se defende em pé.
- **PATADA DO MONSTRO (Hotmonster, ↓↙← + soco):** gancho pesado com ARMADURA: um golpe no preparo não para o soco (supers e o golpe que nocauteia passam).
- **GIRO DA VIATURA (Genildo, ↓↙← + soco):** chute giratório na cabeça que lança para combo no ar.
- **PARAFUSO (Davidson, ↓↙← + soco):** o parafuso da capoeira, deitado no ar: atravessa o adversário e cai do outro lado; rasteiras passam por baixo.
- **DECRETO (Trump, ↓↙← + soco):** soco girando com as costas da mão que QUEBRA A GUARDA: defendido, os braços do adversário abrem e o Trump volta a agir primeiro.
- **FAZ O PIX (Lula, ↓↙← + soco):** gancho no corpo que rouba meio nível da barra de super do adversário.
- **FURACÃO MENTOLADO (Hallsmonster, ↓↙← + soco):** chute tornado 720 que acerta três vezes; o último derruba.
- **VOLEIO (Gustavo, ↓↙← + soco):** voadora de frente que passa por cima de golpes baixos; em quem está no ar faz 50% a mais e derruba.
- **P2P (KaZaA, ↓↙← + soco):** dá um "glitch", some e reaparece nas costas do adversário, virado para ele, com um soco de costas da mão (fica invulnerável enquanto some).
- **GARANTIA (HGL, ↓↙← + soco):** postura de defesa: se um golpe (que não seja super nem projétil) chegar nela, HGL anula o dano e responde com um uppercut que lança — "NA GARANTIA!".
- **MARTELO PUNK (Jorge, ↓↙← + soco):** chute machado de cima que tem que ser defendido EM PÉ e faz o adversário quicar no chão (dá para continuar o combo).
  - **Lula, PALANQUE:** um soco na barriga (COMÍCIO) e um gancho de baixo pra cima.
  - **KaZaA, DOWNLOAD:** as duas mãos empurram um glitch e o braço desce de cima (TRAVAMENTO).
- **Contador de combo:** mostra os golpes e o dano total; combos grandes ganham "BOM!", "BRUTAL!" e "INSANO!".
- **Partida:** melhor de 3 rounds, com 99 segundos por round.

## Online

1. Quem cria clica em **Jogar online → Criar sala** e manda o código de 6 letras (ou o link pelo botão "Copiar link").
2. O amigo abre o jogo, clica em **Jogar online**, digita o código e clica em **Entrar**.

A conexão é direta entre os dois navegadores. O servidor público gratuito do PeerJS só serve para os dois se encontrarem.

- **Atraso de entrada:** é calculado automaticamente pelo ping, entre 2 e 8 quadros.
- **Redes corporativas e alguns 4G:** podem bloquear conexões diretas. Se isso acontecer, tentem outra rede.
- **Versão do jogo:** os dois precisam estar com a mesma versão. Se aparecer aviso de versão, recarreguem a página.

## Rodar no seu computador

O navegador não abre módulos JavaScript direto do disco (`file://`), então é preciso um servidor local. Na pasta do projeto, rode:

```bash
python3 -m http.server 8000
```

Depois abra `http://localhost:8000`.

Os testes da simulação (regras, golpes, determinismo e netcode) precisam de Node 18 ou mais novo:

```bash
npm test
```

## Publicar no GitHub Pages

1. Envie esta pasta para um repositório no GitHub (sem `tools/mixamo/in/`, se quiser economizar espaço).
2. No repositório, vá em **Settings → Pages → Build and deployment**.
3. Em Source, escolha **Deploy from a branch**, depois a branch `main` e a pasta `/ (root)`.
4. O jogo fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

## Organização do código

```
index.html, style.css     menus e HUD
src/main.js               telas, partida e loop principal (simulação fixa a 60 Hz)
src/sim/                  simulação determinística (só números inteiros, sem three.js)
  moves.js                atributos dos personagens e frame data dos golpes  ← balanceamento aqui
  fighter.js              máquina de estados do lutador
  game.js                 rounds, timer, acertos, defesa, empurrões
src/render/
  character.js            carrega o GLB, contorno cartoon, IK de braços e pernas
  golpes.js               biblioteca de golpes: a animação e os tempos de cada um, e quem usa
  poses.js                qual pose cada estado do lutador mostra
  scene.js, effects.js    arena, câmera, explosões "POW!", ração, lata, aura
src/net/                  rollback (online, igual jogos de luta profissionais) e salas PeerJS
src/cpu.js                inteligência do computador
assets/models/            os lutadores e anims.glb (todas as animações), comprimidos para o jogo abrir rápido
tools/models_src/         os modelos originais e as animações convertidas, sem compressão
tools/optimize/           gera assets/models/ a partir de tools/models_src/
tools/mixamo/             conversor de animações do Mixamo (.fbx) para os lutadores
assets/can/garra.svg      rótulo da lata GARRA Energy
vendor/                   three.js 0.170.0 e PeerJS 1.5.4 (cópias locais)
```

## Animações

Os golpes, o andar, o pulo, a defesa, o agachar e o levantar vêm de animações do [Mixamo](https://www.mixamo.com/). As reações a golpes, as quedas, as entradas e as comemorações vêm dos próprios modelos.

Os ossos do Mixamo têm os mesmos nomes dos ossos dos modelos, mas ficam virados de outro jeito. Por isso as animações passam por um conversor. Para adicionar uma animação nova:

1. Baixe no Mixamo como **FBX Binary**, **Without Skin**, 30 fps.
2. Coloque o arquivo em `tools/mixamo/in/`.
3. Com o servidor local rodando (`python3 -m http.server 8765`), rode `node tools/mixamo/convert.cjs`. Ele precisa do Playwright.
4. Ligue a animação (o nome do arquivo, sem `.fbx`) a um golpe da [biblioteca](tools/golpes/README.md), em `src/render/golpes.js`, ou a um estado em `src/render/poses.js`.
5. Gere os arquivos leves do jogo: `cd tools/optimize && npm install && node build.mjs`. Só entram as animações que o código usa.

Um lutador novo segue o [padrão de personagens](tools/personagem/README.md) e precisa passar no verificador. O `.glb` vai para `tools/models_src/`, entra na lista `FIGHTERS` de `tools/optimize/build.mjs` e em `src/sim/moves.js`.

## Blender

Os scripts em `tools/blender/` rodam no Blender sem abrir a janela (testado no Blender 5.3):

```bash
blender -b --factory-startup -P tools/blender/props.py              # objetos de mão -> assets/models/props.glb
blender -b --factory-startup -P tools/blender/whitehouse_props.py   # pilastras da Casa Branca -> assets/models/whitehouse_props.glb
blender -b --factory-startup -P tools/blender/mirror_anim.py -- tools/mixamo/in/X.fbx tools/mixamo/in/X_Mirror.fbx  # golpe espelhado
```

- **props.py:** a lata GARRA, o saco de ração, o baseado, a chave de fenda e a pistola. O jogo aplica o material cartoon e o contorno preto; sem o arquivo, volta para as formas simples.
- **whitehouse_props.py:** as pilastras com lanterna em 3D na praça da Casa Branca, que se mexem com a câmera na frente da pintura.
- **mirror_anim.py:** espelha um golpe do Mixamo (a outra perna ou o outro braço). O resultado passa pelo conversor normal.

O conversor (`tools/mixamo/convert.html`) também aceita o esqueleto padrão da Unreal: as animações da *Universal Animation Library* da Quaternius ficam em `tools/mixamo/in_ual/` (fora do git) e as escolhidas em `UAL_CLIPS` (`convert.cjs`) vão para `tools/models_src/ual_anims.glb`. As da *Universal Animation Library 2* (versão Standard, grátis) ficam em `tools/mixamo/in_ual2/` e as escolhidas em `UAL2_CLIPS` entram no mesmo arquivo como `UAL2_<clipe>`. Os clipes de mocap da Rokoko (esqueleto "Rokoko_Default", dos Mocap Packs grátis) ficam em `tools/mixamo/in_rokoko/` (fora do git) e vão para `tools/models_src/rokoko_anims.glb` como `RK_<nome>`; os do pacote Combat da Rokoko, já no esqueleto do Mixamo, ficam em `tools/mixamo/in_rokoko_mx/`. Os do pacote *Fight Animations* (loja da Unreal, esqueleto padrão da Unreal) ficam em `tools/mixamo/in_fa/` (fora do git) e vão para `tools/models_src/fa_anims.glb` como `FA_<nome>`.

## Créditos

- **Personagens:** Hotmonster, Flash, Genildo, Anderson Silva, HGL e Davidson, do autor do jogo.
- **Animações:** Mixamo (Adobe), o pacote *Martial Arts* da Motifect (usado no jogo conforme a licença; os arquivos originais não estão no repositório) e as *Universal Animation Library* 1 e 2 da Quaternius (CC0, domínio público) os Mocap Packs grátis da Rokoko e o pacote *Fight Animations* da loja da Unreal (usado conforme a licença; os arquivos originais não estão no repositório).
- **GARRA Energy:** marca fictícia criada para o jogo.
- **Bibliotecas:** three.js (MIT), PeerJS (MIT) e o decodificador do meshoptimizer (MIT). As licenças estão em `vendor/`.
