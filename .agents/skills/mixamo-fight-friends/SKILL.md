---
name: mixamo-fight-friends
description: Importe e diagnostique clipes FBX do Mixamo no Fight Friends. Use para escolher animações base, adaptar esqueletos, corrigir escala, nomes de ossos ou deslocamento e sincronizar golpes com o combate.
---

# Mixamo no Fight Friends

Trabalhe a partir da raiz do repositório. Antes de editar, confira `git status --short`, os clipes existentes em `tools/mixamo/in/` e o golpe em `src/render/poses.js`. Use a skill `blender-fight-friends` para editar dedos, poses específicas ou encaixes de objetos.

## Importar um clipe

1. Escolha uma animação com preparação, contato e recuperação legíveis. No Mixamo, exporte em **FBX Binary**, **Without Skin** e **30 fps**. Use **In Place** quando disponível e quando o jogo controlar o avanço por inteiro.
2. Ponha o FBX em `tools/mixamo/in/` com um nome único. O conversor usa o nome do **arquivo** sem extensão, com a capitalização preservada. O nome interno do clipe no FBX é independente. Antes de substituir um arquivo ou nome, procure seus consumidores com `rg`.
3. Com Playwright disponível e um servidor local na raiz na porta 8765, execute `node tools/mixamo/convert.cjs`. Confira se o conversor reportou o FBX, a duração e os ossos esperados. Ele regrava o pacote inteiro `tools/models_src/mixamo_anims.glb`; use o conjunto completo de FBXs.
4. Aponte o golpe para o clipe em `src/render/poses.js`. Registre em segundos o início, a primeira pose ativa, o fim do contato e o fim da recuperação. Confirme os quadros do golpe em `src/sim/moves.js` antes de ajustar o mapeamento. A defesa, o dano e a colisão são decididos pela simulação.
5. Com as dependências de `tools/optimize` disponíveis, rode `node tools/optimize/build.mjs --anims-only`. Preserve o GLB publicado como entrada para recuperar os clipes licenciados sem fonte local. Compare a lista de clipes antes e depois e verifique o nome final `mixamo:<nome>` em `assets/models/anims.glb`.

## Diagnosticar problemas

- **O clipe não toca.** Confira nome e capitalização no FBX, no GLB e em `poses.js`. Confira se as trilhas estão ligadas aos ossos do modelo. O conversor normaliza nomes Mixamo como `mixamorig:Hips` e `mixamorigHips`.
- **Os ossos estão ligados, mas o movimento torce.** Compare as orientações de repouso dos ossos de origem e destino. Inspecione o retargeting em `tools/mixamo/convert.html` e `src/render/character.js`. Se a malha também estica ao posar o modelo no Blender, inspecione os pesos.
- **O personagem muda de tamanho ou altura.** Confira as unidades do FBX e a altura do quadril de origem e destino. O conversor calcula a escala entre os esqueletos; evite aplicar um fator fixo sem medir.
- **O personagem desliza.** Quando a simulação já desloca o lutador, use o controle de movimento horizontal do clipe em `poses.js`. Preserve a altura do quadril quando ela fizer parte da pose. Confira o pé de apoio e a trajetória na câmera do jogo.
- **O golpe acerta fora de tempo.** Confira em modo treino os quadros de início, contato e recuperação, com o lutador dos dois lados da tela e no encadeamento com outros golpes. Rode `npm test`.

O jogo converte o FBX na preparação dos arquivos e carrega GLB no navegador. A reprodução usa amostragem por quadro da simulação, mistura de poses e ajustes de esqueleto próprios.

Referência externa para diagnóstico de nomes, escala e retargeting: [threejs-fbx-mixamo](https://github.com/komogortev/threejs-skills/blob/master/skills/threejs-fbx-mixamo/SKILL.md).
