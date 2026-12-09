---
name: banner-discord
description: Gera banners de topo (imagem 1200x300) para as mensagens do bot de RP de Blue Lock — fundo azul-noite com retícula de mangá e linhas de velocidade, moldura de cantos cortados, rastro de luz ciano, número gigante de ranking ou camisa, título em Anton inclinado e texto em Barlow — usando sharp, sem canvas nem navegador. Usar quando pedirem banner, cabeçalho, capa ou "imagem com título" para ranking, perfil, seleção, eliminação, partida, treino, loja, anúncios ou qualquer tela do bot.
---

# Banner de topo (Blue Lock)

Técnica: **SVG para o fundo + texto renderizado pelo sharp com fonte própria + `composite`** das camadas. Só depende de `sharp`.

**No EGO:** hoje existe só `apps/bot/scripts/banner.ts`, que gera um PNG fixo (`apps/bot/assets/ficha-banner.png`)
com fonte do sistema. Para banners novos, copie o molde para `apps/bot/src/banner.ts` (TypeScript: só tipar os
parâmetros), os `.ttf` de [fonte/](fonte/) para `apps/bot/assets/fonts/`, e rode o bot de `apps/bot` (o molde procura
`assets/` a partir da pasta atual; `corepack pnpm bot` já roda de lá). O `sharp` já está no `apps/bot`.

O molde pronto está em [banner.js](banner.js) nesta pasta, e [amostra.png](amostra.png) mostra três exemplos (ranking,
perfil com retrato, eliminação). Copie o molde para o projeto (ex.: `src/ui/banner.ts`) e ajuste; não reescreva do zero.
Cores e motivos saem de `.claude/tema-visual.md`.

## Fontes

Copie os `.ttf` da pasta [fonte/](fonte/) para `assets/fonts/` do projeto (todas OFL, do Google Fonts):
`Anton-Regular.ttf` (título: condensada e pesada, cara de pôster esportivo), `BarlowSemiCondensed-SemiBold.ttf`
(rótulo), `Barlow-SemiBold.ttf` e `Barlow-Regular.ttf` (texto).

- O sharp (Pango) **não lê `.woff2`**: só `.ttf`/`.otf`. Sem o arquivo, ele cai numa fonte do sistema sem avisar.
- O `font:` do Pango tem de bater com o nome interno: `Anton` e `Barlow` funcionam; famílias com peso no nome
  precisam de vírgula: **`Barlow SemiBold,`** e **`Barlow Semi Condensed SemiBold,`**.
- Anton tem um peso só e não tem itálico: a inclinação do título é feita por `affine` (constante `INCLINA`).
- Se o texto sair numa fonte errada, gere um PNG e abra com `Read`: o erro não aparece em log nenhum.
- Quer trocar a fonte do título? Boas alternativas OFL: Bebas Neue, Oswald, Teko, Saira Condensed. **Nunca** a fonte
  do logo oficial do anime.

## Camadas, de baixo para cima

1. **Fundo** (`fundo(cor)`): gradiente azul-noite, retícula de mangá que aparece à direita, linhas de velocidade
   ciano, faixa diagonal na cor do banner atrás do ícone, rastro de luz ciano com brilho, moldura de cantos cortados
   na cor do banner e fios ciano nos cantos (cara de HUD de transmissão).
2. **Número gigante** (opcional, `numero`): Anton inclinado, apagado, à direita. Use para posição no ranking, número
   de camisa, rodada ou placar. É o elemento mais "Blue Lock" do banner.
3. **Ícone** (opcional) à esquerda:
   - `arte`: um PNG em `assets/` (um emoji do projeto em 512 px funciona bem);
   - `retrato`: um `Buffer` (avatar, aparência da ficha) recortado em **hexágono** com aro na cor do banner e fio ciano;
   - sem ícone: o texto começa mais à esquerda.
4. **Texto**: `rotulo` (maiúsculo, ciano, espaçado), `titulo` (maiúsculo, branco-gelo, Anton inclinado) e `resumo`
   (cinza-azulado, Barlow). Bloco centralizado na altura.
5. Saída `webp` (qualidade 90).

## Cor

- Padrão: `BRAND` (`#3B6CFF`). A `cor` do banner é a mesma do `card(cor, …)` da tela.
- **`BAD` (`#FF4D5E`) só para eliminação, derrota e erro.** `OK` (`#4ADE80`) para vitória e aprovação.
  `RARITY_COLOR[r]` para item, giro e drop de uma raridade (lendária `#F5C542` para 1º lugar e prêmio).

## Pontos que dão problema (já resolvidos no molde)

- **Escapar** `& < >` no texto (é markup Pango).
- **Texto comprido**: `caber()` desenha uma vez, mede e redesenha menor se passar da largura. Com `numero`, a largura
  útil diminui 120 px para o texto não cobrir o número.
- **Sem emoji no banner**: as fontes não têm os glifos. O emoji fica no texto do cartão.
- **Falha não derruba a mensagem**: `bannerEmCache` e `bannerNaHora` devolvem `null` em erro; a tela mostra o título em texto.
- **Cache**: banners fixos (ranking geral, loja, regras) em `Map` por chave guardando a *Promise*; banners que mudam
  (perfil, resultado de partida) desenham na hora.
- `BANNER_ASSETS` (variável de ambiente) troca a pasta de assets; útil para testar fora do projeto.

## Uso no EGO (peças de `apps/bot/src/ui.ts`)

```ts
import { AttachmentBuilder } from "discord.js";
import { BRAND, card, gallery, text, view } from "./ui";
import { bannerNaHora } from "./banner";

const buf = await bannerNaHora({ rotulo: "Perfil do jogador", titulo: c.name,
  resumo: `Nível ${nivel} · ${linhagem}`, numero: posicao, retrato: avatarBuf });
const parts = [buf ? gallery("attachment://banner.webp") : text(`## ${c.name}`), /* ... */];
const files = buf ? [new AttachmentBuilder(buf, { name: "banner.webp" })] : [];
await interaction.reply({ ...view(card(BRAND, parts)), files });
```

Ao editar uma mensagem com banner novo, mande `attachments: []` junto do `edit(...)`, senão o banner antigo fica.
Depois de ligar numa tela, rode `node --import tsx scripts/check-screens.ts` (de `apps/bot`) para conferir os limites.

- Com banner, tire o título em texto que só repetiria o banner.
- O banner conta como um componente na mensagem V2 (teto de 40 componentes, contando o container).

## Adaptar

- Cores em `TEMA` no topo do molde (as de `.claude/tema-visual.md`).
- Tamanho: `L`, `A`, `ICONE`, `MARGEM`, `CORTE`. 1200x300 (4:1) aparece bem no desktop e no celular.
- Teste visual antes de ligar no comando: gere um arquivo com `sharp(buf).toFile("banner-teste.webp")` num script e
  abra a imagem com `Read`. Confira em especial: ícone escuro sumindo no fundo azul-noite, título longo encolhendo
  demais, número gigante brigando com o texto.
