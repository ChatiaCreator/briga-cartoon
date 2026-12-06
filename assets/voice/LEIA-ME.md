# Voz gravada do locutor

Coloque aqui arquivos **.mp3** com estes nomes e liste os nomes (sem `.mp3`) em `voices.json`,
por exemplo `["luta", "round1", "nocaute"]`. O jogo usa a gravação sempre que ela existe e a voz do
aparelho (escolhida em Opções → LOCUTOR) para o resto.

| Arquivo | Fala |
|---|---|
| `round1.mp3` … `round4.mp3` | "Round 1" … "Round 4" |
| `round-final.mp3` | "Round final" |
| `luta.mp3` | "Luta!" |
| `nocaute.mp3` | "Levou uma pisa!" (o K.O.) |
| `tempo.mp3` | "Tempo!" |
| `empate.mp3` | "Empate!" |
| `venceu-hotmonster.mp3`, `venceu-flash.mp3`, `venceu-genildo.mp3`, `venceu-anderon.mp3`, `venceu-hgl.mp3` | "<nome> venceu!" |
| `super-hotmonster.mp3` | "Chuva de ração!" |
| `super-genildo.mp3` | "Tolerância zero!" |
| `super-anderon.mp3` | "Ligando pra casada!" |
| `super-hgl.mp3` | "Chave de fenda!" |
| `super-trump.mp3` | "Você está demitido!" (voz do Trump) |
| `venceu-trump.mp3` | a vitória do Trump (voz de locutor) |
| `super-lula.mp3` | "Faz o L!" |
| `venceu-lula.mp3` | "O amor venceu!" (voz de locutor) |
| `super-hallsmonster.mp3` | "Cacau Show!" |
| `venceu-hallsmonster.mp3` | a vitória do Hallsmonster |
| `super-gustavo.mp3` | "Bateu de bico!" |
| `venceu-gustavo.mp3` | "Gustavo ganhou!" |
| `super-arthur.mp3` | "Voadora!" |
| `venceu-arthur.mp3` | "Arthur ganhou!" |
| `super-kazaa.mp3` | "Bug no sistema!" |
| `venceu-kazaa.mp3` | a vitória do KaZaA |
| `venceu-jorge.mp3` | a vitória do Jorge |
| `perdeu-<lutador>.mp3` | fala de quem perdeu, depois da vitória do outro (opcional; hoje só `perdeu-kazaa.mp3`) |
| `maximo-<lutador>.mp3` | fala do SUPER MÁXIMO (opcional; sem ela o narrador fala "Super máximo!" e o nome do golpe). Todos os lutadores têm um |
| `vs-<lutador1>-<lutador2>.mp3` | "<lutador 1> contra <lutador 2>!" (opcional) |

## Como o jogo toca as falas

- **Uma de cada vez:** as falas entram numa fila e nunca tocam uma por cima da outra. O silêncio no fim
  do arquivo é ignorado, então ele não atrasa a fala seguinte.
- **Volume:** o jogo iguala o volume sozinho (todas as falas ficam com a fala em cerca de −16 dB).
  Mesmo assim, gravar no mesmo volume deixa o som mais limpo.
- **Entre rounds:** a fala `venceu-<lutador>` só toca se terminar antes do "Round 2" (2,4 s depois
  do fim do round). Depois de um nocaute sobra cerca de 1,4 s, porque "Levou uma pisa!" vem antes.
  Se não couber, o jogo tenta "<nome> vence o round!" com a voz do aparelho e, se nem isso couber,
  fica só o letreiro.
- **Fim da luta:** toca `venceu-<lutador>` inteiro e depois `perdeu-<lutador>` de quem perdeu.
- **Supers:** a fala do super só toca se o locutor estiver livre em até 1,2 s; senão é pulada.
- **Duração recomendada:** supers até 2 s; vitória e derrota até 3 s (uma vitória de até 1,3 s também
  toca entre rounds depois de nocaute).
