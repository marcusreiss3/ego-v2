# Perfil de ícones do projeto EGO (lido pela skill pedir-emoji)

> Estilo **aprovado**: o dos 67 ícones que já existem em `assets/icons/` (lista em `assets/icons/LISTA.md`).
> Use-os como referência (`-i`) em todo pedido novo.

## Tema
A Discord bot and 3D Discord Activity for a football (soccer) roleplay inspired by the Blue Lock anime: a 5v5 grid
football game, player sheets, lineages, rankings, training, missions, gacha items and seasons. Vocabulary: footballs,
boots, shin guards, socks, wristbands, captain armbands, goalkeeper gloves, whistles, yellow/red cards, cones, podiums,
trophies, padlocks, rarity gems, essence flasks, crystal shards, a blue "flow" flame, an awakening eye with rays,
coins, tickets, chests, clipboards. Do NOT draw recognizable anime characters, do NOT copy the official "BLUE LOCK"
logo or any real club crest or kit, and nothing medieval, magical-fantasy, ninja or pirate.

## Pasta e nomes
- Geração bruta: `output/emojis/bruto/lote-N/` (fora do git: confira se `output/` está no `.gitignore`; hoje não está)
- Versão recortada, aprovada: **`assets/icons/<nome>.png`**. É a pasta que os scripts do projeto leem.
- Nome dos arquivos: **kebab-case**, por grupo, como os existentes: `acao-<x>`, `estado-<x>`, `raridade-<x>`,
  `essencia-<x>`, `material-<x>`, `trofeu-<x>`, e soltos (`bola`, `apito`, `ranking`...). O emoji no Discord vira o
  mesmo nome com `_` (`acao-chute.png` → `:acao_chute:`).
- Todo ícone novo ganha uma linha em `assets/icons/LISTA.md` (`- \`nome.png\` — o que é.`).
- Pedidos ficam em: `output/emojis/pedido-<assunto>.md`
- Folha de revisão: `output/emojis/_revisao_<assunto>.png`

## Paleta (em inglês, preenche {{PALETA}})
Very dark navy outline #0A0F24, deep navy #1A2A6C, royal blue #1F4FBF, bright brand blue #3B6CFF, cyan accents and
glows #22D3EE, off-white #F0F0F0 (football panels, never pure white), gold #F5C542 (stars, first place, legendary),
silver grey #9CA3AF. Rarity colors when the icon has a rarity: common grey #9CA3AF, rare blue #3B82F6, epic purple
#A855F7, legendary gold #F5C542, mythic cyan-pink #22D3EE. Red #FF4D5E only for danger, marking, red card, defeat.

## Estilo (em inglês, preenche {{ESTILO}})
O pedido já traz o estilo padrão: traço grosso, sombreado duro, formas firmes, legível em 32 px, sem texto.
Próprio deste projeto (tirado dos ícones existentes):
- Clean premium mobile-game icon: thick, even, very dark navy outline; glossy cel shading with one or two crisp white highlight streaks; rounded but firm shapes. Not gritty, not sketchy, not chibi.
- Blue is the house color: objects without a natural color become royal/brand blue with cyan details (padlock, coin, trophy).
- Football motifs go INSIDE objects when it helps (a ball engraved on a coin, on a trophy, on a shop bag).
- Energy, flow and speed are solid sharp-edged flame/streak shapes in cyan-blue (or gold for momentum), with an outline, wrapping or trailing the object. Never soft airbrush glow.
- States (`estado-*`) are the football ball plus one symbol (sweat drop, target, red band, aura): keep the ball identical between them.

## Referências
- Usar como referência (2 a 4 por pedido, escolha os mais próximos do assunto): `assets/icons/bola.png`,
  `acao-chute.png` (movimento), `estado-em-fluxo.png` (energia), `area-trancada.png` (objeto azul),
  `trofeu-bluelock.png`, `moeda-jogo.png`, `raridade-lendaria.png` (dourado), `ranking.png`.
- NÃO usar como referência: os retratos em `apps/activity/client/public/portraits/`, ícones de outros projetos, emojis padrão do Discord.

## Formato
Square PNG, at least 1024x1024, with real alpha transparency.

Como salvar: o gerador grava em `%USERPROFILE%\.codex\generated_images\<sessão>\`. Depois de cada imagem, copiar o
arquivo mais novo dessa pasta para `<pasta>/<nome>.png` e conferir que passou de 100 KB. Nunca gravar a imagem a
partir do base64 num comando. Ao receber `usage_limit_reached`, parar e listar o que faltou.

## Enviar e ligar no código
- Recortar com `.claude/skills/pedir-emoji/recortar.cjs output/emojis/bruto/lote-N assets/icons <nomes>` (passe os
  nomes para não tocar nos existentes) e acrescentar as linhas em `assets/icons/LISTA.md`.
- **Envio: o script do próprio projeto**, só com o ok do usuário: `corepack pnpm emojis` (na raiz). Ele sobe só os
  que faltam, usando `DISCORD_TOKEN` e `DISCORD_CLIENT_ID` do `.env`. `-- --update` apaga e sobe de novo **todos** os
  que já existem (os IDs mudam): só use se o usuário pedir, e lembre que mensagens fixas antigas perdem o emoji.
- Activity: `corepack pnpm --filter @ego/activity icons` gera as cópias WebP de 128 px em `apps/activity/client/public/icons/`.
- No bot: os IDs são carregados na hora (`loadEmojis` em `apps/bot/src/ui.ts`), sem mapa para colar. Use
  `e("nome")` no texto, `emo("nome")` em botão/menu (ou `btn(..., { icon: "nome" })`) e `emojiUrl("nome")` para
  miniatura. Sem o emoji, `e()` devolve vazio: a tela não quebra, mas confira o resultado.
- Depois: `corepack pnpm typecheck` e, se a tela mudou, `node --import tsx apps/bot/scripts/check-screens.ts` (da pasta `apps/bot`).

## Histórico de lotes
- Lote original: 67 ícones de `assets/icons/LISTA.md`.
- 15/12/2026, telas do bot: 20 ícones (`ficha-*`, `concluido`, `recusado`, `aviso`, `presente`, `premium`, `relogio`, `guia`, `portal`, `lixeira`, `editar`, `trocar`, `anterior`, `proxima`), pedidos em fundo verde #00FF00 e recortados por `apps/bot/scripts/recortar-arte.ts`. Enquanto não subirem com `corepack pnpm emojis`, `ou()` e `emoOu()` (`ui.ts`) mostram o emoji genérico.
- 16/12/2026, portal novo: 36 ícones `traco-<id>` (um por traço, sem cor de raridade; a raridade é da interface), pedidos em fundo verde #00FF00 (`output/emojis/pedido-tracos.md`).
- 16/12/2026, portal novo: 23 ícones `flow-<id>` (um por Flow) e 5 `visual-<tipo>` (visuais da loja), mesmo método dos traços (`output/emojis/pedido-flow.md`), e 4 `pacote-*` para os pacotes de Shards.
