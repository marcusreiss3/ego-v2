# Identidade visual do projeto EGO (Blue Lock RP)

Este arquivo é a **fonte única** do visual. As skills `pedir-emoji`, `banner-discord`, `container-discord` e
`fundo-de-jogador` leem daqui. Mudou uma cor: mude aqui e em `apps/bot/src/ui.ts` (constantes `BRAND`, `OK`, `BAD`,
`RARITY_COLOR`) juntos.

## O clima em uma frase

Futebol de alta pressão num centro de treinamento fechado e futurista: ranking o tempo todo, ego, instinto de
predador. **Esporte + jogo mobile premium.** Azul dominante, escuro no fundo, brilhante nos objetos. Nada de fantasia
medieval, magia, ninja ou pirata.

## Paleta (as cores que o código já usa)

| papel | hex | onde |
|---|---|---|
| **marca** | `#3B6CFF` | `BRAND` em `ui.ts`, banner da ficha |
| sucesso / vitória | `#4ADE80` | `OK` |
| erro / derrota / eliminação | `#FF4D5E` | `BAD` |
| raridade comum · rara · épica · lendária · mítica | `#9CA3AF` · `#3B82F6` · `#A855F7` · `#F5C542` · `#22D3EE` | `RARITY_COLOR` |
| fundo escuro (banner) | `#070B1A` → `#0F1A3D` → `#1B2F7A` | `apps/bot/scripts/banner.ts` |
| texto claro / suave (banner) | `#FFFFFF` · `#8FA6E8` | idem |
| contorno dos ícones | `#0A0F24` | `assets/icons/` |
| ciano de brilho | `#22D3EE` | ícones de fluxo e energia |

- Azul domina. Vermelho só para erro, eliminação, cartão vermelho, marcação. Dourado só para 1º lugar, estrela, lendário.

## Motivos visuais (o que faz parecer Blue Lock sem copiar)

- **Ranking e números**: posição grande, número de camisa, placar. Número é personagem visual.
- **Velocidade**: linhas diagonais, rastros atrás da bola, cortes em ângulo.
- **Fluxo e despertar**: chama azul em espiral, olho brilhante com raios (ícones `fluxo`, `despertar`).
- **Cadeado e áreas trancadas** (`area-trancada`), sempre com desenho original, nunca o logo oficial.
- **Futebol**: bola, chuteira, caneleira, meião, faixa de capitão, apito, cartões, cones, pódio, troféus.
- Raridade por gema colorida; materiais por objeto (couro, travas, tecido, cristal).

## Cartas de linhagem (exceção, pedida em 15/12/2026)

As cartas do giro (`apps/bot/assets/art/carta-<linhagem>.webp`) mostram **o personagem de verdade**, gerado com imagens oficiais de
referência (`-i`), sem descrever o personagem no pedido. Comum: pose parada e fundo padrão; rara: ação e fundo azul padrão; épica:
aura própria (Aiku e a serpente verde); lendária e mítica: cena única. Fora das cartas continua valendo a lista abaixo.

## Cenas das academias (exceção, pedida em 21/12/2026)

As cenas da história das academias (`bg-cena-<escola>.webp`) mostram **os personagens dos jogadores do RP** com a aparência que eles usavam no
Regional de junho, tirada das artes da TV Japão no jornal (`docs/codex/refs-academias/`). Só os cinco citados no pedido; o resto é anônimo.

## Nunca

- Arte gerada por IA de personagem reconhecível do anime (Isagi, Bachira, Rin, Nagi...). Jogador gerado é original,
  em silhueta ou só uma parte do corpo. (Os retratos que já existem em `apps/activity/client/public/portraits/` não
  são referência para geração.)
- O logo oficial "BLUE LOCK" nem a fonte dele. Escudo, uniforme ou patrocínio de time real.
- Texto, letras e números legíveis dentro de imagem gerada por IA. Texto entra por código (banner, container).

## Vocabulário e onde mora no código

- Projeto: **EGO**. Monorepo pnpm: `apps/bot` (discord.js), `apps/activity` (Activity 3D + site), `packages/content`,
  `packages/db`, `packages/rules`.
- Moedas: `moeda-jogo` e `moeda-premium`. Itens: chuteira, caneleira, meião, munhequeira, faixa, luvas
  (`packages/content/src/items.ts`). Linhagens: `packages/content/src/lineages/`. Técnicas, treino, missões,
  progressão: `packages/content/src/`.
- Telas do bot: `apps/bot/src/screens.ts`, `progress-screens.ts`, `ficha.ts`; peças em `apps/bot/src/ui.ts`.
- Ícones: `assets/icons/` (+ `LISTA.md`); cópias da Activity em `apps/activity/client/public/icons/`.
