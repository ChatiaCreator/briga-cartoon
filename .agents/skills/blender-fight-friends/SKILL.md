---
name: blender-fight-friends
description: Crie, ajuste e confira animações de lutadores no Fight Friends com Blender, esqueletos Mixamo, FBX e GLB. Use para o super FAZ O L! do Lula, poses de mãos, encaixe de objetos e diagnóstico de deformações em golpes.
---

# Blender no Fight Friends

Trabalhe a partir da raiz do repositório. Confira `git status --short` e `blender --version`. Use os modelos e scripts do jogo como fonte. Preserve os nomes dos ossos Mixamo, a escala e os pesos da malha ao editar apenas uma animação.

## Ajustar o “FAZ O L!”

1. Leia `tools/blender/faz_o_l.py` e procure `Faz_o_L` em `src/render/poses.js`. O Blender gera o clipe e o jogo sincroniza a pose com o início da onda. A referência atual do clipe é 0,60 s no primeiro quadro ativo.
2. No script de Blender, trabalhe primeiro a pose da mão direita. Deixe o indicador apontado para cima, o polegar para o lado e os outros dedos dobrados. Posicione a mão ao lado do rosto, separada da silhueta da cabeça, e ajuste a palma para a câmera. Confira punho, cotovelo e dedos no modelo final, pois o jogo adapta a animação do esqueleto Mixamo ao Lula.
3. Ajuste a preparação, a subida, a pausa do gesto e o retorno à guarda. Se mudar o instante em que o L se completa, atualize o tempo correspondente do clipe em `poses.js`. Confira o giro de câmera para os dois lados, usando a mesma mão do personagem.
4. Para testar somente a exportação, copie o script para `tools/blender/` e o `Idle.fbx` para `tools/mixamo/in/` dentro de uma pasta temporária com essa mesma estrutura relativa. Execute o script nessa cópia. Na integração, rode a partir da raiz:

   ```sh
   blender -b --factory-startup -P tools/blender/faz_o_l.py
   ```

   O script lê `tools/mixamo/in/Idle.fbx` e sobrescreve `tools/mixamo/in/Faz_o_L.fbx`. A variável `FAZ_DEBUG=1` imprime as posições da pose principal.
5. Converta o FBX pelo fluxo da seção **Animações** do README (`node tools/mixamo/convert.cjs`, com o servidor local na porta 8765 e Playwright). O conversor regrava a biblioteca de clipes Mixamo inteira. Rode com o conjunto completo de entradas. Gere somente o pacote de animações com `node tools/optimize/build.mjs --anims-only`. Preserve o `assets/models/anims.glb` existente como entrada da compilação para reaproveitar clipes licenciados que não tenham fonte local. Compare a lista de nomes dos clipes antes e depois.
6. Rode `npm test` e confira no modo treino do jogo a preparação, o primeiro quadro ativo, a pausa e a volta à guarda. Teste Lula como P1 e P2, com a câmera da luta, inclusive em janela estreita. Verifique se a mão está livre do rosto, se os dedos permanecem legíveis e se a onda sai depois que o L se forma.

## Diagnosticar outras animações

- Compare o quadro problemático no Blender e no jogo. Se a malha já esticar no Blender, inspecione os pesos em Weight Paint. Se só esticar no jogo, confira a adaptação do esqueleto, a cinemática inversa e a mistura de poses em `src/render/character.js`.
- Revise o começo, o contato e a recuperação. Em combos, confira também os quadros antes e depois da transição. Para objetos de mão, confira a trajetória e o encaixe no primeiro e no último quadro em que o objeto está visível.
- Registre quais clipes e modelos foram alterados, quais verificações rodaram e onde houve limitação visual. Trate publicação como etapa separada, conforme o pedido do usuário.
