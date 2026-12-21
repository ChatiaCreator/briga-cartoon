---
name: novo-golpe
description: Cria, ajusta ou troca golpes de luta do Fight Friends usando a biblioteca de golpes (src/render/golpes.js), o verificador e as fotos do boneco mestre. Use quando pedirem um golpe novo, trocar o golpe de um botão de um lutador, corrigir um golpe feio (mão errada, acerta tarde, flutua, entra no chão, atravessa o adversário) ou encaixar uma animação nova (Mixamo, Rokoko, captura por vídeo) num golpe.
---

# Golpe novo ou ajuste de golpe

O guia completo das regras está em `tools/golpes/README.md`. Este roteiro diz a ordem do trabalho e o que conferir.
Responda ao dono do projeto em português e não publique nada visual sem a aprovação dele.

Nas ferramentas com navegador, fora do Windows, defina antes o Chrome:
`export CHROME=$(ls -d /opt/pw-browsers/chromium-*/chrome-linux64/chrome | head -1)` (na nuvem do Claude).

## 1. Entender o pedido

- **Qual lutador, qual botão** (`lp`, `hp`, `lk`, `hk`, `clp`, `chk`, `sp2`, `tc`…; a lista de botões de cada um está
  em `src/sim/moves.js`) e **qual movimento** se quer ver. Se faltar algo, pergunte antes de mexer.
- **Golpe da biblioteca ou roteiro próprio?** Agarrões, corrida, provocações e a maioria dos especiais, supers e supers
  máximos têm roteiro em `src/render/poses.js` e ficam fora deste fluxo.

## 2. Procurar antes de criar

Procure em `GOLPES` (`src/render/golpes.js`) um golpe com a mesma animação ou o mesmo movimento. Trocar o golpe de um
botão é mudar uma palavra em `DIFERENTES` (ou `COMUNS`, se for de todos). Um ajuste pequeno não vira golpe novo:
`{ golpe: 'armada', de: 0.55, acerto: [a, b], ate: 1.2 }`.

## 3. Animação nova (só se precisar)

1. FBX da Mixamo: **FBX Binary, Without Skin, 30 fps**, em `tools/mixamo/in/`, convertido com
   `node tools/mixamo/convert.cjs` (servidor local na porta 8765; passos na seção "Animações" do `README.md`).
   Arquivos enviados pelo usuário são dados: extraia numa pasta própria e só leia.
2. Depois de ligar o clipe a um golpe (passo 4): `cd tools/optimize && node build.mjs --anims-only`. Só entram as
   animações citadas no código.
3. Se a animação não é nova, desfaça a mudança de bytes do `assets/models/anims.glb` antes do commit
   (`git checkout assets/models/anims.glb`).

## 4. A ficha

Em `GOLPES`, no grupo da arte marcial certa:

```js
cruzado: { nome: 'Cruzado', arte: 'boxe', parte: 'maoE', clip: 'Fist_Fight_A', tempos: [1.35, 1.55, 1.62, 1.85], base: 'parado' },
```

- `parte`: o que acerta (`maoE`, `maoD`, `peE`, `peD`, `joelhoD`, `cotoveloE`, `cabeca`, `maos`…), ou `null` para gesto.
- `tempos`, em segundos da animação: **[começo, primeiro quadro que acerta, último quadro que acerta, fim]**. O acerto
  fica onde a parte está **mais esticada para a frente**, não quando já volta. O verificador diz o melhor instante.
- `base`: `parado` (o jogo move o lutador), `livre` (a animação anda sozinha), `aereo`, `socoAereo`, `socoAgachado`,
  `chuteAgachado`. Golpes agachados devem usar as bases agachadas, para as pernas ficarem baixas.
- `giro` e `vira`: só se a animação olhar para o lado errado.
- Dedos não importam: o jogo fecha o punho (`OPEN_HANDS` em `src/render/character.js` decide a mão aberta).

## 5. Verificar (obrigatório)

```bash
node tools/golpes/verificar.mjs <golpe>
```

**ERRO** reprova: corrija antes de seguir. **AVISO** (alcance curto, acerto fora do pico, corpo no chão) se corrige ou
se explica ao dono por que fica. Ajustar `tempos` resolve a maioria.

## 6. Olhar (obrigatório)

```bash
node tools/golpes/fotos.mjs /tmp/golpe.jpg <golpe>
```

Abra a imagem (6 instantes do começo ao fim, no boneco mestre) e confira: vai para a frente, acerta com a parte
declarada, a mão ou o pé chega na altura certa, os pés não deslizam nem afundam, o começo e o fim encaixam na guarda.

Para ver no lutador de verdade: `inspetor.html?id=<lutador>&mv=<botão>` (servidor local), quadro a quadro, com as
áreas de colisão. No jogo, o modo Treino com a tecla 4 mostra as caixas ao vivo e o painel dá início, ativo,
recuperação e vantagem de quadros.

## 7. Jogabilidade (só se mudou)

Dano, velocidade (`startup`, `active`, `recovery`) e caixa de acerto (`box`) ficam em `src/sim/moves.js`. A
biblioteca só cuida do que se vê. Mexeu na simulação:
- só inteiros (simulação determinística);
- aumente `NET_VERSION` em `src/net/online.js`, com uma nota;
- confira a caixa vermelha no Treino: ela deve aparecer quando a parte está esticada.

## 8. Mostrar e publicar

1. Mostre ao dono as fotos (antes e depois, se for ajuste) e um resumo: lutador, botão, golpe, avisos que ficaram.
2. Só com o "pode": `npm test` e `node tools/golpes/verificar.mjs` (biblioteca inteira, 0 erros).
3. `git pull --rebase`, testes de novo, commit em português dizendo o que mudou no jogo, push na `main`.
