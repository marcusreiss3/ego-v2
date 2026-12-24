<!-- Pedido para o Codex: artes do jornal da TV Japão sobre a 2ª rodada dos Jogos Regionais (apps/bot/scripts/jornal-rodada-2.py).
Branch: claude/jornal-rodada-2. O Codex grava em apps/bot/assets/art/jornal-rodada-2/ (essa pasta vai para o Git; output/ não vai).
Depois de pronto:
  python3 apps/bot/scripts/jornal-rodada-2.py --montar   (corta no tamanho e escreve selo, falas e título)
  python3 apps/bot/scripts/jornal-rodada-2.py --adm      (prévia no chat adm)
  python3 apps/bot/scripts/jornal-rodada-2.py --postar   (só com o ok do dono)
As artes vêm SEM texto de propósito: o script escreve por cima, para os acentos saírem certos.
Referências em docs/codex/refs-jornal-rodada-2/: fichas aprovadas dos jogadores e artes da edição da 1ª rodada (edicao1-*). -->

Generate 9 images with your built-in image generation tool, one at a time, and save them in the project folder `apps/bot/assets/art/jornal-rodada-2/` (create it if needed) with the exact file names below. Do not modify any other file in the project. If you cannot produce real raster images, stop and tell me: never replace them with SVG or code-drawn shapes.

These are the photos of a fictional TV sports news show about a Japanese high school football tournament. They continue a first edition that already exists, so the new images must look like the same collection.

## Step 1: open the references

All of them are in `docs/codex/refs-jornal-rodada-2/`. Open every file before generating anything.

**Style and kits** (first edition): `edicao1-karla-seven.webp`, `edicao1-romba-raul.webp`, `edicao1-dybala.webp`, `edicao1-daruma.webp`, `edicao1-nagito.webp`, `edicao1-aomori.webp`, `edicao1-gabzera.webp`. Match their line work, cel shading, light and level of detail. They contain a red "TV JAPÃO" tag and quote bars: do NOT draw those, they are added later by a script.

**Characters:**

| character | reference | school | keep |
|---|---|---|---|
| Karla | `edicao1-karla-seven.webp` (left) | Hakuho | girl, short messy green hair, magenta marks on the face, gray mechanical arms |
| Seven | `edicao1-karla-seven.webp` (right) | Hakuho | boy, voluminous messy dark hair |
| Noketsu | `noketsu.webp` | Ikarigaoka | boy, reddish-brown hair swept back with one long lock falling beside the face, brown eyes, confident grin |
| Tia Romba | `edicao1-romba-raul.webp` (left) | Ikarigaoka | girl, short pink hair in two small pigtails with dark red ribbons, red hair clip, pink eyes |
| Ryusei Arakami | `ryusei.webp` | Akudo | boy, thick silver-gray hair over the brow, pale glowing eyes, cold face |
| Brayan | `brayan.webp` | Akudo | boy, short straight dark navy hair, big blue eyes, friendly face |
| Lydia | `lydia.webp` | Matsukaze | girl, black hair tied in a messy bun with loose strands, ear piercings, half-closed eyes, small smirk |
| Dante | `dante.webp` | Matsukaze | boy, long pale blond hair parted in the middle, beaded side strands, rectangular glasses, calm face |
| Nagito | `edicao1-nagito.webp` | Ichigan | boy, long wild white hair |
| Ren | `ren.webp` | Ichigan | boy, short soft silver-white hair, light blue eyes, quiet face |
| Jv | `edicao1-aomori.webp` (left) | Aomori | boy, chin-length hair split between blond and dark red, blue eyes |
| GABZERA | `edicao1-gabzera.webp` | Kanau | boy, messy light brown hair |

Leonardo Lorenzi Jr (image 04) has no reference on purpose: he appears only from behind.

**Kits:** Hakuho navy with white and gold. Ikarigaoka dark green with white mountain shapes. Akudo black with red and gold. Daruma red with white and black. Ichigan beige with deep red. Aomori white and blue with green. Kanau navy with gold and light blue. Matsukaze vertical dark green and white stripes with gold trim. Every kit is a normal loose football shirt and shorts. Use the crest that appears in the first edition; for Matsukaze look at `assets/icons/escola-matsukaze.png`. If a crest does not come out clean, leave the chest plain.

**Style for all 9:** 2D modern high-intensity football anime, bold controlled ink lines, hard-edged cel shadows, high contrast, dramatic stadium light, deep navy shadows. The characters are 13 to 16 years old: keep them clearly teenage and sporty, with natural athletic poses.

**Format:** PNG, opaque, edge to edge. Images 01 to 08 are landscape 5:4 (at least 1400x1120). If your tool only makes 3:2, keep everything important inside the central 80% of the width, because the sides will be cropped.
**Free areas in 01 to 08:** no face, hand or ball in the top left corner (first 15% of the width, first 8% of the height). In 01, 02 and 04 also keep the bottom 14% free of faces, hands and balls: a quote goes there.

## Step 2: images to generate

0. `00-banner.png`. Very wide banner, final crop 20:7 (2400x840): if your tool cannot make that ratio, generate the widest one it has and keep the subject inside the middle half of the height. The LEFT HALF is almost empty, dark navy, calm: the title goes there. On the RIGHT HALF, a golden boot trophy on a pedestal under blue stadium light and falling confetti, with two player silhouettes back to back beside it, one with short messy hair and one with two small pigtails, each with a ball under one foot. Silhouettes only, no faces.
1. `01-karla-seven.png`. Right after a 7-2 win. **Karla** in the foreground, waist up, stares straight at the viewer with a daring smile and points one mechanical finger forward, like a warning to the next opponent. **Seven** behind her shoulder, laughing with a raised fist. Navy and white crowd, night floodlights.
2. `02-noketsu-romba.png`. The goalkeeper starts the attack. **Noketsu**, in a black goalkeeper shirt with green details and gloves, has just thrown the ball hard from the penalty area, body stretched, sure of himself. Farther ahead, smaller but clear, **Tia Romba** in the dark green kit is already sprinting and looks back at the ball in the air.
3. `03-ryusei-brayan.png`. Goal celebration near the corner flag. **Ryusei Arakami**, fierce and proud, clenches his fist; **Brayan** jumps on his side with one arm around his shoulders, laughing. Red smoke and black and red flags behind.
4. `04-leonardo.png`. The self-proclaimed king. **Leonardo Lorenzi Jr**, seen strictly from behind (short dark hair, red Daruma kit, no face visible, no tattoos), stands with open arms in the changing room doorway, light bursting in front of him. The floor is a large chessboard pattern, and his long shadow on it has the shape of a chess king. A few Daruma teammates sit on the benches as dark silhouettes, unimpressed.
5. `05-lydia-dante.png`. Player of the hat-trick. **Lydia** in the striped Matsukaze kit holds the match ball against her hip and shows three fingers with the other hand, with her small smirk. Behind her, **Dante** in the same kit, calm, hands joined in front of the chest. Golden late-afternoon light, pine needles carried by the wind.
6. `06-nagito-ren.png`. A first goal, even in a defeat. **Nagito** shouts with joy, arms open, white hair flying, ball in the net behind him. **Ren** walks up beside him with a small smile and one hand raised for a high five. Beige and red crowd.
7. `07-jv-karla.png`. A challenge after the match, in the stadium tunnel. **Jv** on the left in the Aomori kit, muddy and tired, stares at **Karla** on the right in the Hakuho kit, who smiles back, relaxed, ball under her arm. Profile view, a clear distance between them, cold blue light on his side and gold light on hers. A sports rivalry, no aggression.
8. `08-gabzera.png`. **GABZERA** sits on the floor of an empty changing room in the Kanau kit, back against the lockers, knees up, a towel over his shoulders, eyes wet but looking up. Through a high window, one bright star and a beam of golden light reach the ball beside his foot. Sad, with a little hope.

In all 9: no text, letters, numbers, quote bars, TV tags, watermarks, real brands, real club crests or real people. Nobody appears beyond the characters described, except crowds and silhouettes.

**Check each one before finishing:** hair color and shape match the reference; correct kit for the school; five fingers on each hand (Lydia shows exactly three); two arms and two legs per player; round footballs; free areas respected; no writing on shirts, walls or flags. If one fails, generate it again.

**MANDATORY: finish the whole list.** Do not stop or send a partial report until all 9 files exist in `apps/bot/assets/art/jornal-rodada-2/`. If the image tool answers that the usage limit was reached, stop and list what is missing. If you are working on a Git checkout, commit only these 9 files and push them to the branch `claude/jornal-rodada-2`, never to `main`. At the end, list the 9 file names.
