# Pedido de arte: Blue Lock

**Entregue em 22/12/2026**: 7 capas, 7 emblemas e 12 retratos. O texto fica como referência para refazer alguma.

Cole tudo no Codex de uma vez, ou uma parte por vez. **Nada disto trava o jogo**: sem o arquivo, o bot e a Activity usam uma versão
desenhada por código. Quando o arquivo chega com o nome certo, ele entra sozinho no próximo deploy.

**Ordem de importância:** 1) capas de Teste de Entrada, 1ª Seleção e final; 2) emblemas dos times; 3) o resto.

---

## Parte 1: capas dos dias (7 imagens)

**Destino:** `apps/bot/assets/art/<nome>.webp`, **1500 × 1000 px** (3:2), WebP qualidade 88, sem transparência.
**Referência de estilo:** `apps/bot/assets/art/banner-bluelock.webp` e `apps/bot/assets/art/banner-final.webp`. Têm de parecer da mesma coleção.

Texto para colar, trocando `[CENA]` pela descrição de cada arquivo:

> Landscape 3:2 edge-to-edge sports anime illustration, cover art for a football elimination program. [CENA]
> 2D anime art in the style of a modern high-intensity football anime: bold controlled ink lines, hard-edged cel shadows, very high contrast, subtle manga halftone and speed lines in the background. Palette: deep navy and brand blue (#0F1A3D, #3B6CFF) with cyan accents (#22D3EE); one warm accent only where described.
> Composition: the action and the highest contrast stay in the upper 60% of the frame. The lower 40% falls into dark, calm, low-contrast navy, because the bot writes a large title there.
> All players are original, anonymous characters: seen from behind, in silhouette or with the face cut by the frame, wearing plain dark blue training kits. Not a recognizable character from any existing anime.
> Deliver only the continuous painting. No text, letters, numbers, logos, watermarks, UI frames, icons, badges, real club crests or official anime logo.

| Arquivo | `[CENA]` |
| --- | --- |
| `bl-entrada.webp` | `Inside a closed square concrete training room with blue LED strips, twelve players scatter in every direction while one of them, at the center, winds up to strike a glowing football at the others. The ball leaves a red-orange trail, the only warm color. Seen from slightly above.` |
| `bl-s1.webp` | `Five lines of players stand face to face on an indoor artificial pitch, each line lit from above by a differently tinted beam: crimson, cyan, amber, green, violet. A lone football rests on the center spot under a white light. Low camera at grass level.` |
| `bl-prova.webp` | `A single player alone in a huge dark room, about to shoot at a goal made of light, facing a translucent hologram goalkeeper built of cyan triangles. Dozens of footballs already lie behind him. The loneliness of the space is the subject.` |
| `bl-rivais.webp` | `Two trios confront each other on a small enclosed pitch split by a vertical crack of light. One player from the losing side already walks across the crack toward the other trio, half of his body lit in cyan and half in dark amber.` |
| `bl-s3.webp` | `Split scene: above, on a bright balcony, a few chosen players look down with their backs to the viewer; below, in a dark corridor, one battered player pushes open a heavy steel door and white light bursts through the gap.` |
| `bl-final.webp` | `A packed night stadium seen from the tunnel: eleven silhouettes in dark blue walk out toward the pitch, and on the far side another team in white waits under the floodlights. Blue flares and confetti in the air.` |
| `bl-vitoria.webp` | `The winning goal has just gone in: silhouettes in dark blue pile up in celebration in front of a bulging net, the crowd explodes behind them, gold confetti fills the upper frame. Gold is the warm accent.` |

| `bl-derrota.webp` (**pedido em 22/12/2026**; hoje há uma provisória, feita a partir da `bl-final`) | `The final whistle of a lost final, in heavy cold rain. In the foreground one player in a dark blue kit is on his knees on the soaked pitch, seen from behind, head down, one fist closed on the grass; two teammates stand apart with a hand over their face, another lies on his back. Far behind, out of focus and small, a team in white celebrates under the only warm light of the scene. The ball lies forgotten in a puddle. Desaturated blue-gray palette, almost no cyan, a feeling of silence and emptiness.` |

**Confira em cada uma:** 1500 × 1000; sem letras nem números (olhe camisas, telas e faixas da torcida); parte de baixo escura e calma; ninguém
reconhecível do anime.

---

## Parte 2: emblemas (7 imagens)

**Destino:** `assets/icons/<nome>.png`, **512 × 512**, RGBA, fundo 100% transparente, objeto em ~84% da área.
**Referência de estilo:** `assets/icons/escola-akudo.png` e `assets/icons/trofeu-bluelock.png`. Siga a seção 16 do `docs/PLANO.md`.

Texto para colar, trocando `[EMBLEMA]`:

> Gere o ícone `assets/icons/[NOME].png` seguindo a seção 16 do `docs/PLANO.md`, na mesma família dos escudos `escola-*.png`.
> [EMBLEMA]
> Contorno escuro grosso (~6%), cores chapadas, sombra em 2 tons, 1 brilho pequeno, luz do canto superior esquerdo. Sem rostos, sem escudo de time real e sem o logo oficial do anime.
> Se a ferramenta não gerar transparência, gere sobre magenta puro `#FF00FF`, remova o fundo com script (Pillow, tolerância baixa, borda suavizada de 1 px) e apague o arquivo com magenta. Confira: canto (0,0) com alfa 0 e nenhum pixel magenta sobrando. Tem de ler bem em 24 px.

| Arquivo | `[EMBLEMA]` |
| --- | --- |
| `time-v.png` | `Pentágono de bordas cortadas, azul-noite com borda carmesim #E11D48. No centro, só a letra V, grande, angular e inclinada, em carmesim com brilho claro.` |
| `time-w.png` | `O mesmo pentágono, borda ciano #22D3EE e a letra W em ciano.` |
| `time-x.png` | `O mesmo pentágono, borda âmbar #F59E0B e a letra X em âmbar.` |
| `time-y.png` | `O mesmo pentágono, borda verde #22C55E e a letra Y em verde.` |
| `time-z.png` | `O mesmo pentágono, borda violeta #8B5CF6 e a letra Z em violeta.` |
| `selecao-sub20.png` | `Escudo branco com borda azul-escura, um sol vermelho nascendo atrás de uma bola de futebol e um raminho de cerejeira embaixo. Sem letras.` |
| `cinco-do-mundo.png` | `Globo dourado com cinco estrelas em arco por cima e uma bola de futebol encaixada na frente. Borda dourada #F5C542. Sem letras.` |

Ao terminar, acrescente uma linha para cada arquivo em `assets/icons/LISTA.md`.

**Depois que os emblemas chegarem:** `corepack pnpm emojis` sobe os novos como emoji do bot. A Activity gera a versão leve sozinha no build.

---

## Parte 3: retratos dos adversários (12 imagens, opcional)

Já existem retratos simples desenhados por código em `apps/activity/client/public/bots/` (`mundo-1` a `mundo-6` e `sub20-1` a `sub20-6`).
Se quiser versões melhores, mantenha nome, formato (**256 × 256**, WebP) e os traços do retrato atual (cabelo, pele, olhos e detalhe).

> Redesenhe `apps/activity/client/public/bots/[NOME].webp` (256 × 256, WebP) como retrato de busto em estilo anime de futebol, usando o arquivo atual como referência de cabelo, pele, olhos, detalhe e cor de camisa. Personagem original: não pode lembrar jogador real nem personagem de anime. Fundo com degradê da cor do time, olhar de desafio, contorno escuro grosso. Sem texto nem logo; o número da camisa pode ficar.
