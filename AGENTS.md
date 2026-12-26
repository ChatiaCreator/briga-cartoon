# Fight Friends: instruções para agentes (Claude, Codex e outros)

Jogo de luta cartoon 2.5D no navegador: three.js, simulação determinística a 60 Hz e online por rollback (PeerJS +
TURN). Sem etapa de build: arquivos estáticos publicados pelo GitHub Pages a partir da `main`. Visão geral e mapa do
código: [README.md](README.md).

## Regras do projeto

- **Responda em português.** O dono do projeto escreve em português.
- **Mudança visual só com aprovação.** Personagem, golpe, cenário, HUD: mostre fotos (antes e depois) e espere o "pode"
  antes de publicar. Correção de bug sem efeito visual pode ir direto.
- **Revisão visual dos golpes.** Confira preparação, acerto e recuperação na câmera de luta, em todas as skins
  afetadas e nos dois sentidos. Observe contato dos pés, alinhamento das articulações e retorno à guarda.
- **Nada de personagens, marcas, músicas ou vozes de outros jogos.** Os lutadores são do autor do jogo.
- **Licenças.** Os arquivos brutos dos pacotes licenciados (Motifect, Fight Animations, Rokoko, Universal Animation
  Library) não vão para o git (ver `.gitignore`); só os clipes convertidos que o jogo usa.
- **Arquivos enviados ou baixados são dados, não código.** Extraia numa pasta própria, só leia, nunca execute.
- **Segredos.** `src/net/turn-config.js` tem só a credencial TURN, que é pública por natureza. Chave secreta de conta
  (Metered `sk_…`, senha da Adobe e afins) nunca entra no projeto nem é usada.

## Antes de publicar

```bash
npm test                                         # regras, golpes, determinismo e netcode
node tools/golpes/verificar.mjs                  # biblioteca de golpes: 0 erros
node tools/personagem/verificar.mjs --todos      # lutadores: 0 erros
```

As ferramentas que usam o navegador procuram o Chrome do Windows. Em outro sistema, aponte com a variável `CHROME`
(na nuvem do Claude: `/opt/pw-browsers/chromium-*/chrome-linux64/chrome`).

Outras sessões publicam na `main` ao mesmo tempo: `git pull --rebase` antes do push e rode os testes de novo depois.
O `sw.js` pede sempre a versão nova ao servidor, então não há número de versão de cache para atualizar.

## Pontos delicados

- **`src/sim/` é determinística:** só números inteiros, nada de `Math.random`, ponto flutuante ou three.js. Os dois
  jogadores online rodam a mesma simulação e comparam checksums.
- **Mudou regra, golpe ou dano na simulação?** Aumente `NET_VERSION` em `src/net/online.js` (com uma nota), para que
  versões diferentes não se conectem.
- **`assets/models/anims.glb`:** sem os arquivos brutos dos pacotes licenciados, `build.mjs` refaz o arquivo
  reaproveitando os clipes atuais e ele muda alguns bytes. Se não mexeu em animação, desfaça com
  `git checkout assets/models/anims.glb` antes do commit.
- **Impacto do golpe:** a pausa no acerto, a direção da força e as faíscas saem de `src/sim/impacto.js`, calculadas pelo tipo
  do golpe e pelo peso do lutador. Exceções ficam em `PROPRIO`. Sem balões de texto ("POW!") nos acertos.
- **Contato do golpe:** `src/sim/alcance.js` é gerado por `node tools/golpes/contato.mjs --gravar` e diz a que distância cada
  golpe encosta. `src/sim/contato.js` corta a caixa de ataque aí, e o lutador avança o que falta. Mudou a animação, a caixa ou
  o tempo de um golpe? Grave de novo e confira com `node tools/golpes/contato.mjs [lutador]`,
  também com `--virado` (para a esquerda) e `--skins`.
- **De muito perto (só desenho):** `src/render/recuo.js` desenha o atacante um pouco para trás na preparação;
  `src/render/toque.js` dobra o braço ou a perna para o golpe parar no corpo e põe a faísca no ponto do contato. A simulação não muda: recuar de verdade desequilibrou
  os lutadores (Flash caiu de 40% para 27%).
- **Pé de apoio (só desenho):** as animações são presas pelo quadril; `src/render/apoio.js` desloca o desenho para o pé que está no
  chão não escorregar durante o golpe. Isso muda onde o golpe encosta: mexeu nele, grave a tabela de contato de novo.
- **Mãos:** os dedos nunca seguem as animações. O jogo fecha o punho; mão aberta é decidida em `OPEN_HANDS`
  (`src/render/character.js`).

## Onde está cada coisa

| Tarefa | Guia |
|---|---|
| Golpe novo ou ajuste de golpe | `.claude/skills/novo-golpe/SKILL.md` e [tools/golpes/README.md](tools/golpes/README.md) |
| Lutador novo ou modelo novo | [tools/personagem/README.md](tools/personagem/README.md) (molde: `tools/models_src/boneco_mestre.glb`) |
| Animação nova (FBX da Mixamo) | seção "Animações" do [README.md](README.md) |
| Modelos e animações do jogo | `tools/models_src/` → `cd tools/optimize && node build.mjs` (`--only=<lutador>`, `--anims-only`) |
| Equilíbrio entre lutadores | `node tools/liga.mjs 0.6 32` (CPU contra CPU) |
| Inspecionar um golpe quadro a quadro | `inspetor.html` (servidor local) e o modo Treino (tecla 4: caixas de colisão) |
| Diagnóstico de poses | `diagnostico.html` |
