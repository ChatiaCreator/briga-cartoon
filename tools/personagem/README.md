# Padrão de personagens

Todo lutador novo segue este caminho e só entra no jogo depois de passar no verificador. O molde é o **boneco mestre**
(`tools/models_src/boneco_mestre.glb`): corpo de referência para escala, pose, esqueleto e pesos. Ele não é jogável.

## Passo a passo

1. **Imagem de referência.** Corpo inteiro, de frente, em T, braços na horizontal, palmas para o chão, dedos separados,
   pés afastados na largura do quadril, fundo liso. Nada na frente das juntas: sem capa, sem objeto na mão, sem cabelo
   ou corrente caindo sobre os ombros. Acessórios ficam colados ao corpo.
2. **Modelo (Tripo).** Pose T, textura de 2048, de 10 a 40 mil triângulos. Exporte em FBX com textura e **sem rig**.
3. **Conferir as mãos.** Palma girada mais de 10° em relação ao chão se corrige **antes** do rig, com `destorcer.py`.
4. **Rig (Mixamo).** Marcadores no queixo, pulsos, cotovelos, joelhos e virilha, com simetria, **Standard Skeleton (65)**.
   Baixe em **FBX Binary, With Skin, T-pose**.
5. **Preparar.** Um comando corrige pesos, material, altura e chão, alinha os ossos à referência do jogo e verifica:
   ```
   node tools/personagem/preparar.mjs <arquivo.fbx> <nome>
   ```
   O resultado vai para `tools/models_src/<nome>_mixamo.glb`. Um arquivo que já existe só é trocado com `--trocar`.
   - Se a Mixamo não achar os 5 dedos (acontece quando eles estão juntos), o preparador localiza os que faltam na malha e
     cria os ossos e os pesos. O polegar precisa ter vindo da Mixamo.
   - Para refazer o rig de um lutador que já está no jogo, use `--malha=<modelo atual.glb>`: pele, normais e textura ficam
     como estão, e da Mixamo entram só os ossos e os pesos. A malha enviada tem de ser a mesma.
6. **Ver no jogo.** Fotos do modelo fazendo 10 golpes, com o código de render do próprio jogo:
   ```
   node tools/personagem/fotos.mjs tools/models_src/<nome>_mixamo.glb fotos.png
   ```
7. **Aprovar** com o dono do projeto e só então ligar o lutador em `tools/optimize/build.mjs` (`FIGHTERS` e `MODEL_FILE`)
   e em `src/sim/moves.js` (com `mixamo: true`).

## O que o verificador exige

`node tools/personagem/verificar.mjs <modelo.glb>` confere um arquivo, e `--todos` confere os lutadores do jogo.
**ERRO** reprova. **AVISO** pede uma olhada, porque pode ser do estilo do personagem.

| Item | Exigido (senão, ERRO) | Ideal (senão, AVISO) |
|---|---|---|
| Arquivo | 1 malha, 1 material, 1 esqueleto, até 60 mil triângulos | 10 a 40 mil triângulos |
| Material | opaco, sem metal, com textura de cor | textura de 1024 ou mais |
| Esqueleto | os 65 ossos da Mixamo, alinhados à referência (2°) | |
| Corpo | altura 1,0 (o jogo multiplica por 1,8), pés no chão, centralizado, de frente para +Z | juntas simétricas (3% da altura) |
| Braços | inclinação até 20° | até 8° |
| Mãos | giro da palma até 30° | até 10° |
| Proporções | | até 15% de diferença do boneco mestre |
| Pesos | até 4 ossos por vértice, somando 1 | os 10 dedos se mexem |
| Vazamento | até 2% dos vértices puxados pelo outro lado | até 0,2% |
| Costuras | até 1% dos pontos se separam | até 0,1% |
| Esforço | deformação até 1,5 vez o ideal em 7 poses | limites em `verificar.mjs` |

As proporções importam porque as caixas de golpe não mudam com o corpo do modelo: perna ou braço muito curto faz o golpe
acertar sem encostar.

## Lições

- Nos pesos da Mixamo, só o pulso, o ombro e a virilha ganham com correção. Suavizar o quadril ou o cotovelo piora.
- O FBX da Mixamo pode chegar com material metálico e transparente: personagem escuro e com recortes pretos.
- Marcador do pulso na parte mais fina do braço. Dois centímetros para dentro da palma e a mão dobra no lugar errado.
- Soldar os vértices e refazer as normais deixa lascas pretas no contorno do desenho: prefira `--malha`.
- Depois de mudar `verificar.mjs`, rode `node --test tools/personagem/verificar.test.mjs`: ele estraga o boneco mestre de
  11 jeitos e confere se cada defeito é acusado.

## Precisa de

Node, Blender 5 e `npm install` em `tools/optimize`. As fotos usam o Google Chrome.
