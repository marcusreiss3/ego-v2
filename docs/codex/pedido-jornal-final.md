<!-- Pedido para o Codex: artes do jornal da TV Japão sobre a final dos Jogos Regionais (apps/bot/scripts/jornal-final.py).
Branch: claude/happy-dirac-hwlisx. O Codex grava em apps/bot/assets/art/jornal-final/ (essa pasta vai para o Git; output/ não vai).
Depois de pronto:
  python3 apps/bot/scripts/jornal-final.py --montar   (corta no tamanho e escreve selo, falas e título)
  python3 apps/bot/scripts/jornal-final.py --adm      (prévia no chat adm)
  python3 apps/bot/scripts/jornal-final.py --postar   (só com o ok do dono)
As artes vêm SEM texto de propósito: o script escreve por cima, para os acentos saírem certos.
Os jogadores são desenhos originais, em enquadramentos que quase não mostram rosto: não copiar as aparências das fichas,
que são de personagens de outras obras. -->

Generate 8 images with your built-in image generation tool, one at a time, and save them in the project folder `apps/bot/assets/art/jornal-final/` (create it if needed) with the exact file names below. Do not modify any other file in the project. If you cannot produce real raster images, stop and tell me: never replace them with SVG or code-drawn shapes.

These are the photos of a fictional TV sports news show about a Japanese high school football tournament. This edition covers the final: the dark green school, Ikarigaoka, beat the black and red school, Akudo, 7 to 0 and won its first cup.

## Step 1: open the style references

`docs/codex/refs-jornal-final/semifinal-banner.webp`, `docs/codex/refs-jornal-final/semifinal-estadio.webp`, `apps/bot/assets/art/banner-final.webp`, `apps/bot/assets/art/bg-vestiario.webp` and `apps/bot/assets/art/bg-estadio.webp`. Match their line work, cel shading and light. Ignore any tag, title or text in them: a script adds those later. Open `assets/icons/escola-ikarigaoka.png` and `assets/icons/escola-akudo.png` only for the colors; if a crest does not come out clean, leave the chest plain.

**Characters:** every player is an ORIGINAL design. No one may look like a character from an existing anime, game or comic. Frame them as described (from behind, in silhouette, in close-up of hands, or with the face in shadow), so the story is told by pose, hair color and kit.

**Kits:** Ikarigaoka dark green with white mountain shapes. Akudo black with red and gold. Normal loose football shirt and shorts, no numbers, no sponsors.

**Style for all 8:** 2D modern high-intensity football anime, bold controlled ink lines, hard-edged cel shadows, high contrast, dramatic light, deep navy shadows. The players are young teenage students: keep them clearly teenage and sporty, with natural athletic poses.

**Format:** PNG, opaque, edge to edge. Images 01 to 07 are landscape 5:4 (at least 1400x1120). If your tool only makes 3:2, keep everything important inside the central 80% of the width, because the sides will be cropped. They will be seen small on a phone: large, clear shapes.
**Free areas in 01 to 07:** no face, hand or ball in the top left corner (first 15% of the width, first 8% of the height). In every image except 03, also keep the bottom 14% free of faces, hands, balls and other key details: a quote goes there.

## Step 2: images to generate

0. `00-banner.png`. Very wide banner, final crop 20:7 (2400x840): if your tool cannot make that ratio, generate the widest one it has and keep the subject inside the middle half of the height. The LEFT HALF is almost empty, dark navy, calm: the title goes there. On the RIGHT HALF, a golden championship cup held high by several gloved and bare hands, green and white light, a dark green flag behind, falling confetti, floodlights. No faces.
1. `01-cinco-gols.png`. Five goals in the final. Seen from behind and slightly below, a young Ikarigaoka winger with short pink hair stands before the roaring crowd with one arm raised and the open hand showing five fingers. In the background, the goal with a ball resting in the net. Night stadium, confetti.
2. `02-muralha.png`. A clean sheet. An Ikarigaoka goalkeeper (black shirt with green details, short reddish-brown hair), seen from behind, stretches up toward the stand railing and bumps his gloved fist against a supporter's gray mechanical hand reaching down from above. Only the supporter's arm and hand are visible. Stadium lights, happy mood.
3. `03-taca.png`. The champions. Low angle, six Ikarigaoka players shoulder to shoulder on the pitch lift the golden cup, all strongly backlit by floodlights so that faces are in shadow and hair outlines glow in different colors (pink, light brown, purple, reddish brown, black, coral). Heavy confetti, dark green flags. Triumphant.
4. `04-balde.png`. Champions' shower. In a changing room, seen from behind the culprit, a short black-haired player empties a metal bucket of water and ice cubes over the goalkeeper, who raises both arms and hunches his shoulders, face hidden by the splash. Benches, open lockers, a gold medal swinging. Comic and energetic, nobody is hurt.
5. `05-promessa.png`. Two teammates seen from behind, sitting side by side on a changing room bench in their green kits, gold medal ribbons around their necks, touching fists between them. One has long light brown hair, the other long straight purple hair. Warm evening light from a high window. Quiet, friendly mood.
6. `06-ryusei.png`. The defeat. An Akudo player with thick silver-gray hair sits alone on the bench beside the pitch at night, elbows on knees, a ball between his feet, head lowered so the hair shadows the face, a silver medal hanging from one hand. One red floodlight, empty stands, green confetti on the grass.
7. `07-carta.png`. An invitation arrives. Close-up of a hand holding up a plain dark envelope with a blank blue wax seal and a letter coming out of it, the sheet completely blank. Behind, out of focus, players in green kits turn around to look. Changing room, a thin blue light coming from the letter.

In all 8: no text, letters, numbers, quote bars, TV tags, watermarks, logos, real brands, real club crests or real people.

**Check each one before finishing:** correct kit colors; five fingers on each hand; two arms and two legs per player; round footballs; free areas respected; no writing on shirts, medals, envelope, letter, lockers or flags; no character recognizable from another work. If one fails, generate it again.

**MANDATORY: finish the whole list.** Do not stop or send a partial report until all 8 files exist in `apps/bot/assets/art/jornal-final/`. If the image tool answers that the usage limit was reached, stop and list what is missing. If you are working on a Git checkout, commit only these 8 files and push them to the branch `claude/happy-dirac-hwlisx`, never to `main`. At the end, list the 8 file names.
