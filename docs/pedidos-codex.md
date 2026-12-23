# Pedidos de arte para o Codex

Cada pedido abaixo pode ser colado direto no Codex. Siga sempre o guia da seção 16 do `docs/PLANO.md`.

## Blue Lock (entregue em 22/12/2026)

Capas dos dias, emblemas dos times e retratos: [`codex/pedido-blue-lock.md`](codex/pedido-blue-lock.md).

## Jornal da 1ª rodada (pedido em 23/12/2026, pendente)

Fotos dos jogadores para o jornal da TV Japão: [`codex/pedido-jornal-rodada-1.md`](codex/pedido-jornal-rodada-1.md).

## `estado-batido` (pedido em 20/12/2026, pendente)

**Para que serve:** estado "Batido" do motor. O jogador fica assim quando perde a bola (num desarme sofrido ou num drible que falhou) ou quando um adversário passa por ele num drible. Ele fica parado (não anda, não desarma, não corta passe) até quem passou por ele jogar de novo. O ícone aparece sobre o jogador no campo 3D, no lugar do texto laranja "Batido". O código já está ligado e passa a usar o ícone quando o arquivo existir.

**Texto para colar no Codex:**

> Gere o ícone `assets/icons/estado-batido.png` seguindo a seção 16 do `docs/PLANO.md`. Use `assets/icons/bola.png` como referência de estilo e mantenha a família dos outros ícones `estado-*` (`estado-desequilibrado`, `estado-humilhado`, `estado-embalado`).
>
> O ícone deve mostrar uma bola de futebol passando rápido por cima de uma pequena silhueta de cone ou de um marcador caído para trás, com rastros de velocidade, e uma seta curva laranja `#FFB86B` indicando que ela "passou". A ideia é "ficou para trás" ou "foi driblado". O laranja deve ser a cor dominante do destaque.
>
> Formato: PNG 512 × 512, RGBA, fundo 100% transparente, objeto ocupando ~84% da área. Contorno escuro grosso (~6%), cores chapadas, sombra em 2 tons, 1 brilho pequeno, luz do canto superior esquerdo. Sem texto, sem moldura, sem círculo de fundo, sem rostos.
>
> Se a ferramenta não gerar transparência, gere sobre magenta puro `#FF00FF`, remova o fundo com script (Pillow, tolerância baixa, borda suavizada de 1 px) e apague o arquivo com magenta. Confira: canto (0,0) com alfa 0 e nenhum pixel magenta sobrando.
>
> Ao terminar, acrescente em `assets/icons/LISTA.md` a linha: `` - `estado-batido.png` — bola passando por um marcador que ficou para trás. ``

**Depois que o arquivo chegar:**
- Activity: nada a fazer. `apps/activity/scripts/icons.ts` gera a versão leve sozinho no próximo build.
- Bot: rode `corepack pnpm emojis` se quiser o emoji `:estado_batido:`.
