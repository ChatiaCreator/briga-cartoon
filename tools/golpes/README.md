# Biblioteca de golpes

Todo golpe do jogo é descrito uma vez em `src/render/golpes.js`, e cada lutador só diz qual usa em cada botão. Para
trocar o soco de alguém, muda-se uma palavra. Corrigir um golpe na biblioteca corrige para todos que o usam.

Dano, velocidade e alcance da caixa de colisão continuam em `src/sim/moves.js`. A biblioteca cuida só do que se vê.

## Criar um golpe

1. **Animação.** Converta o FBX da Mixamo (passos no [README do jogo](../../README.md)) ou crie no Blender. Os pés ficam
   no chão, o lutador olha para +Z e os dedos não importam: quem fecha a mão é o jogo.
2. **Ficha.** Acrescente o golpe em `GOLPES`. Os quatro `tempos`, em segundos da animação, são o que mais importa:
   ```js
   cruzado: { nome: 'Cruzado', arte: 'boxe', parte: 'maoE', clip: 'Fist_Fight_A', tempos: [1.35, 1.55, 1.62, 1.85], base: 'parado' },
   //                                                                                começo  acerta de/até  fim
   ```
   O acerto fica onde o braço ou a perna está **mais esticado para a frente**, e não quando já está voltando.
3. **Ligar.** Ponha o código do golpe no botão do lutador, em `DIFERENTES` (ou em `COMUNS`, se for de todos). Uma lista é
   uma sequência. Um ajuste pequeno não precisa de outro golpe: `{ golpe: 'armada', de: 0.55 }`.
4. **Gerar.** `cd tools/optimize && node build.mjs --anims-only`: só entram no jogo as animações citadas no código.
5. **Conferir.**
   ```
   node tools/golpes/verificar.mjs [golpe ...]
   node tools/golpes/fotos.mjs fotos.jpg <golpe ...>
   ```
   Com golpes, as fotos mostram cada um em 6 instantes. Sem nenhum, sai o catálogo inteiro.
6. **Aprovar** com o dono do projeto antes de publicar.

## O que o verificador mede

Ele toca cada golpe no boneco mestre, com o código de render do próprio jogo. **ERRO** reprova, **AVISO** pede uma olhada.

| Item | ERRO | AVISO |
|---|---|---|
| Ficha | animação que não existe, tempos fora de ordem, nome repetido, botão sem golpe | golpe que ninguém usa |
| Direção | aponta para trás ou para o lado no acerto | |
| Parte | outra mão ou outro pé está na frente | |
| Momento | perde mais de 25 cm do maior alcance | perde mais de 12 cm |
| Alcance | | mão até 45 cm, pé até 60 cm à frente |
| Subindo ou descendo | quase não anda (12 cm) | ainda sobe 25 cm depois, ou já passou do adversário |
| Chão | | corpo entra mais de 8 cm no chão |

## Fora da biblioteca

Alguns movimentos têm roteiro próprio em `src/render/poses.js`, com várias animações ou objetos em sequência: agarrões,
corrida, provocações e boa parte dos especiais, supers e supers máximos.

## Pacotes licenciados

`fonteDe(clip)` diz de onde veio a animação. Motifect, Fight Animations e Rokoko podem ir dentro do jogo, mas os arquivos
brutos não vão para o git (ver `.gitignore`).
