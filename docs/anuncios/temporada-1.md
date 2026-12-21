# Rascunho para o próximo Patch Note: Temporada 1 do Passe + Vitrine Secreta

Guardado para a próxima nota (skill `patch-note`, script `apps/bot/scripts/patch-note.ts`). Ainda **não postado**.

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

## Imagem (opcional)

O script da nota só leva **vídeo** na galeria (`VIDEO`), não imagem. Se quiser uma capa para postar junto ou para
outro anúncio, o pedido para o Codex é este. Formato 4:1 (ex.: 2400×600), sem texto. Salve como
`assets/art/anuncio-temporada-1.webp`.

```text
4:1 edge-to-edge sports anime illustration, announcement cover for the launch of "Season 1" of a football roleplay
battle pass. An original young footballer seen from behind and slightly in profile, face turned away and partly cut by
the frame (no identifiable face), in a plain dark navy training kit with no number or crest, standing on the left
third at the mouth of a tunnel, looking right into a dark indoor stadium, fists loose, shoulders squared like a
challenger. 2D anime art in the style of a modern high-intensity football anime: bold controlled ink lines,
hard-edged cel shadows, very high contrast, subtle manga halftone and speed lines in the background.

Around the player rises a spiral of solid, sharp-edged sparks and flame shapes in pass violet (#7C5CFF) and gold
(#F5C542), climbing from the boots up past the shoulders and lighting his right edge in violet and gold. At the top
right, high above the pitch, floats a single angular square portrait frame with two diagonally cut corners
(top-left and bottom-right), its band running from violet (#7C5CFF) to cyan (#22D3EE) with a thin gold trim and one
sharp gold four-point star on its top-right corner; the frame is empty and glows softly onto the stands below. Between
the player and the frame, a few faint golden sparks drift across the dark air like a trail of rewards. The setting is
a futuristic enclosed football facility at night: concrete, glass and blue LED strips, blurred empty stands, in deep
navy and brand blue (#0F1A3D, #3B6CFF) with cyan accents (#22D3EE). The highest contrast is on the violet-gold
spiral around the player. The center and lower right stay dark and calm, a broad shadowed pitch with low contrast,
to hold text later.

Deliver only the continuous painting. No text, letters, numbers, logos, watermarks, UI frames, icons, badges, real club
crests or official anime logo. Not a recognizable character from any existing anime.
```

Conferir: em miniatura, jogador e espiral continuam legíveis; o centro e a parte de baixo à direita ficam escuros;
nada de texto, número ou escudo; a moldura no alto não pode ter rosto dentro nem parecer interface.
