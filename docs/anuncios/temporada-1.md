# Rascunho para o próximo Patch Note: Temporada 1 do Passe + Vitrine Secreta

**Postado** no Patch Note 1.1 (#update-logs, 21/12/2026). O texto final está em `apps/bot/scripts/patch-note.ts` (histórico do git).

Antes de postar:
- confira no log da Square `[lançamento] temporada-1: temporada importada, temporada publicada, Vitrine Secreta aberta`
  e, no Discord, `/passe` e `/passeadm status`;
- junte com o resto da nota: `git log --oneline <DESDE>..HEAD`, o `DESDE` está no script;
- siga a skill: confirmar a lista com o usuário, medir com `DRY=2`, postar, anotar `POSTADO`.

Datas da temporada: **21/12/2026 → 15/02/2027** (`<t:1802660400:D>` é o fim). Preço do Premium: **550 Ego Shards**.
Todos os `{ícones}` abaixo já existem em `assets/icons/` e no app. Os dois ícones novos dos exclusivos
(`cosmetico-moldura-desafiante`, `cosmetico-aura-desafiante`) **ainda não subiram como emoji do app**: para usá-los no
texto, rode antes `corepack pnpm emojis` na sua máquina.

## Sugestão de subtítulo

`Temporada 1 do Passe de Batalha, a Vitrine Secreta aberta e o regiro de traço.`

## Seções (colar em `SECOES`, no topo da nota)

```ts
  { icone: "passe-temporada", titulo: "Passe de Batalha · Temporada 1", linhas: [
    "[+] **A Temporada 1 está no ar**: **50 níveis**, com as trilhas **Gratuita** e **Premium** subindo juntas, até <t:1802660400:D> (<t:1802660400:R>).",
    "[+] XP de passe sai de **partidas, treinos, missões, mensagens de RP e eventos**. Ele não tira nada do XP do personagem.",
    "[+] Trilha Gratuita: giros grátis de **linhagem**, **Flow** e **traço**, equipamentos raros e épicos e um {raridade-lendaria} **lendário no nível 50**.",
    "[+] Premium por {moeda-premium} **550 Ego Shards**: **Moldura Desafiante** no nível 1, **Aura do Desafiante** no nível 50 e o {fluxo} **Flow Coroa do Campeão** no 45, os três exclusivos do passe.",
    "[+] No Premium também entram mais giros, equipamentos épico e lendário, {essencia-lendaria} essências até lendária e 4 visuais da loja.",
    "[~] Comprou o Premium no meio da temporada? Tudo o que você já passou **fica pronto para resgatar na hora**.",
    "[~] Os exclusivos do passe **não aparecem na Vitrine nem no giro**.",
    "[~] Onde: `/passe` ou no portal, em **Perfil → Passe de Batalha**.",
  ] },
  { icone: "loja", titulo: "Vitrine Secreta", linhas: [
    "[+] **A Vitrine Secreta abriu**: toda semana, **5 cartas viradas só para você**, sorteadas entre os visuais que você ainda não tem.",
    "[~] A cor do verso mostra a raridade. O preço fica **fixo até a próxima troca**, e às vezes vem com desconto.",
    "[~] Auras, molduras, trilhas, entradas e comemorações. **Só aparência**: nenhum visual muda nada em campo.",
    "[~] Onde: portal, em **Shards → Vitrine Secreta**, ou `/loja-premium`.",
  ] },
  { icone: "ficha-traco", titulo: "Traços", linhas: [
    "[+] **Regirar traço**: no portal, aba Traços, escolha um traço seu e toque em **Regirar** ({moeda-premium} **150 Ego Shards**). O traço sorteado entra no lugar desse.",
    "[~] Pode sair um traço pior: o portal pede confirmação antes.",
    "[~] Os giros de traço grátis (código, boost e agora o passe) **continuam valendo** e não são gastos pela compra.",
  ] },
  { icone: "giro", titulo: "Giros grátis", linhas: [
    "[~] Os giros grátis do passe ficam guardados até você usar: linhagem no `/giro`, Flow no portal (a partir do **nível 15**) e traço no `/perfil` ou no portal.",
  ] },
```

## Capa

Pronta: **`apps/bot/assets/art/anuncio-temporada-1.webp`** (2000×500). No script, `CAPA = "assets/art/anuncio-temporada-1.webp"`
(caminho a partir de `apps/bot`): entra logo abaixo do título da primeira mensagem, também no modo `REST=1`.

## Imagem da Vitrine Secreta (pedido ao Codex)

A seção da Vitrine sai numa **mensagem própria** com esta imagem no topo (`capa` da seção no script). Salvar como
**`apps/bot/assets/art/anuncio-vitrine.webp`** (4:1, ex.: 2400×600). Sem ela o script não posta: ou gere a imagem,
ou tire o `capa:` da seção. Colar no Codex:

```text
4:1 edge-to-edge sports anime illustration, announcement art for the opening of the "Secret Showcase", a weekly shop
of cosmetic effects in a football roleplay game. Same world and style as a modern high-intensity football anime:
bold controlled ink lines, hard-edged cel shadows, very high contrast, subtle manga halftone and speed lines.

On the left third, an original young footballer seen from behind and slightly in profile (face turned away, no
identifiable face), in a plain dark navy training kit with no number or crest, reaching one open hand toward the
cards. Across the upper center and right, five large playing cards float in a gentle arc, all face down, each card
back a different rarity color with a sharp angular emblem: steel grey (#9CA3AF), blue (#3B82F6), purple (#A855F7),
gold (#F5C542) and cyan-to-pink (#22D3EE, #F472B6). The gold card in the middle is mid-flip, tilted toward the
viewer, bursting with solid sharp-edged golden light rays and a holographic sheen on its edge; the others shimmer
softly with thin holographic streaks. A few small sparks in the card colors drift down toward the player and light
his shoulder and hand in gold. The setting is a dark futuristic showroom inside a football facility at night:
polished concrete floor reflecting the cards, glass panels and thin blue LED strips, deep navy and brand blue
(#0F1A3D, #3B6CFF) with cyan accents (#22D3EE). The highest contrast is on the flipping gold card. The lower right
stays dark and calm, a broad reflective floor with low contrast.

Deliver only the continuous painting. No text, letters, numbers, prices, logos, watermarks, UI frames, icons,
badges, real club crests or official anime logo. The cards show no artwork or faces, only their colored backs.
Not a recognizable character from any existing anime.
```

Conferir: as 5 cartas legíveis em miniatura, cada uma numa cor; a dourada claramente virando; nada de texto, preço ou
rosto nas cartas; o jogador sem rosto, no mesmo uniforme da capa do passe.
