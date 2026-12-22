---
name: publicar-na-main
description: Regra para publicar o EGO na main sem derrubar jogo oficial. Usar SEMPRE antes de dar push ou merge na main, rodar de novo o deploy, usar o square.mjs ou reiniciar o servidor, e quando pedirem "manda para a main", "publica", "põe no ar", "sobe", "faz o deploy" ou "junta tudo".
---

# Publicar na main

Todo push na `main` faz deploy e **reinicia o servidor**. A partida ao vivo só existe na memória: quem está em campo volta
ao 0 × 0. Por isso, **nunca publique com jogo oficial em aberto** (Regionais ou Blue Lock), nem com pressa, nem "só um ajuste".

## Antes de publicar

1. `node scripts/jogos-oficiais.mjs` → `0` livre · `1` há jogo aberto · `2` não deu para conferir (trate como aberto).
2. **Livre**: junte a `main` atual, rode typecheck e testes, confira de novo e só então dê o push.
3. **Aberto ou sem conferir**: deixe tudo na branch, diga ao usuário quais jogos faltam e ofereça publicar quando os
   resultados saírem. Com o sim dele, agende a conferência (`send_later`); se ainda faltar jogo, reagende para 20 min depois.

"Aberto" inclui a sala aberta sem ninguém jogando: do Discord não dá para saber se a bola já rolou. As rodadas dos
Regionais vão das 15h às 20h (Brasília), e os últimos resultados saem até umas 20h30.

## A trava

`.claude/hooks/trava-main.mjs` roda antes de cada comando e bloqueia o que publica ou reinicia com jogo aberto. **Não
contorne** (outro comando, script, API, desligar o hook), nem se o usuário pedir pressa: explique o bloqueio. Se ele
quiser publicar mesmo assim, quem faz é ele, pelo GitHub.

A trava só vale para o Claude. Push ou merge feito por uma pessoa publica na hora.

## Se mudar o texto do bot

A conferência lê as mensagens do bot no #eventos. Ao mexer na chamada da rodada ou no resultado (`event-screens.ts`,
`bluelock-screens.ts`), ajuste `scripts/jogos-oficiais.mjs` e o teste `apps/bot/test/trava-main.test.ts`.
