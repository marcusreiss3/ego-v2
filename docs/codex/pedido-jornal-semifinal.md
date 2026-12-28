<!-- Pedido para o Codex: artes do jornal da TV Japão sobre as semifinais dos Jogos Regionais (apps/bot/scripts/jornal-semifinal.py).
Branch: claude/eloquent-goldberg-va5cah. O Codex grava em apps/bot/assets/art/jornal-semifinal/ (essa pasta vai para o Git; output/ não vai).
Depois de pronto:
  python3 apps/bot/scripts/jornal-semifinal.py --montar   (corta no tamanho e escreve selo, falas e título)
  python3 apps/bot/scripts/jornal-semifinal.py --adm      (prévia no chat adm)
  python3 apps/bot/scripts/jornal-semifinal.py --postar   (só com o ok do dono)
As artes vêm SEM texto de propósito: o script escreve por cima, para os acentos saírem certos.
Referências em docs/codex/refs-jornal-semifinal/: fichas aprovadas dos jogadores e artes das edições anteriores (edicao1-* e edicao3-*). -->

Generate 9 images with your built-in image generation tool, one at a time, and save them in the project folder `apps/bot/assets/art/jornal-semifinal/` (create it if needed) with the exact file names below. Do not modify any other file in the project. If you cannot produce real raster images, stop and tell me: never replace them with SVG or code-drawn shapes.

These are the photos of a fictional TV sports news show about a Japanese high school football tournament, now in the semifinals. They continue three editions that already exist, so the new images must look like the same collection.

## Step 1: open the references

All of them are in `docs/codex/refs-jornal-semifinal/`. Open every file before generating anything.

**Style and kits** (previous editions): every `edicao1-*.webp` and `edicao3-*.webp`. Match their line work, cel shading, light and level of detail. They contain a red "TV JAPÃO" tag, quote bars and titles: do NOT draw those, they are added later by a script.

**Characters:**

| character | reference | school | keep |
|---|---|---|---|
| Ryusei Arakami | `ryusei.webp` (face), `edicao3-ryusei-atsushi.webp` (left, in the collection style) | Akudo | boy, thick silver-gray hair over the brow, pale glowing eyes, cold face |
| Gowden | `gowden.webp` | Akudo | boy, wild spiky green hair with black tips and undercut, large green eyes, thick dark eyebrows |
| Karla | `edicao3-karla-snuffy.webp` (left) | Hakuho | girl, short messy green hair, magenta marks on the face, gray mechanical arms |
| Marc Snuffy | `edicao3-karla-snuffy.webp` (right), `marc-snuffy.webp` (profile) | Hakuho | boy, brown hair under a dark blue beanie, long pointed nose, bright yellow-green eyes, sly smile |
| Raul Lucca | `raul-lucca.webp` | Hakuho | boy, short messy gray hair with a few orange strands in front, yellow-green eyes, serious look |
| Gal | `gal.webp` | Hakuho | boy, tousled white hair, yellow-green eyes, small scar on the forehead, orange hooded scarf |
| Raúl Portillo | `edicao1-romba-portillo.webp` (right), `edicao3-portillo-noketsu.webp` (left) | Ikarigaoka | girl, very long light brown hair in a high ponytail with a big white bow, green eyes |
| Tia Romba | `edicao1-romba-portillo.webp` (left) | Ikarigaoka | girl, short pink hair with two small side tufts tied with red ribbons, red hair clip, pink eyes |
| Shia | `shia.webp` | Ikarigaoka | girl, very long straight purple hair with a small hair clip, purple eyes, shy blushing face |
| Noketsu | `edicao3-portillo-noketsu.webp` (right) | Ikarigaoka | boy, reddish-brown hair swept back with one long lock beside the face, brown eyes, confident grin |
| Donk | `edicao1-donk.webp` (right) | Ikarigaoka | boy, short straight black hair, purple spiral eyes, small earrings, pointed teeth |
| Nagito | `edicao3-nagito.webp` (center) | Ichigan | boy, long wild white hair |
| Karata | `karata.webp` | Ichigan | girl, very long wild black hair with purple highlights, bright purple eyes. The reference is dark: redraw her in normal stadium light |

Raul Lucca (boy, Hakuho) and Raúl Portillo (girl, Ikarigaoka) are two different people. Do not mix them.

Ignore the clothes, logos and brands of the character references: everyone wears the school kit, except where a scene says otherwise.

**Kits:** Akudo black with red and gold. Hakuho navy with white and gold. Ikarigaoka dark green with white mountain shapes. Ichigan beige with deep red. Every kit is a normal loose football shirt and shorts. The crest of each school is in `assets/icons/escola-<school>.png`. If a crest does not come out clean, leave the chest plain.

**Style for all 9:** 2D modern high-intensity football anime, bold controlled ink lines, hard-edged cel shadows, high contrast, dramatic stadium light, deep navy shadows. The characters are young teenage students, 13 to 16 years old: keep them clearly teenage and sporty, with natural athletic poses.

**Format:** PNG, opaque, edge to edge. Images 01 to 08 are landscape 5:4 (at least 1400x1120). If your tool only makes 3:2, keep everything important inside the central 80% of the width, because the sides will be cropped. They will be seen small on a phone: large characters, clear faces.
**Free areas in 01 to 08:** no face, hand or ball in the top left corner (first 15% of the width, first 8% of the height). In every image except 06, also keep the bottom 14% free of faces, hands and balls: a quote goes there.

## Step 2: images to generate

0. `00-banner.png`. Very wide banner, final crop 20:7 (2400x840): if your tool cannot make that ratio, generate the widest one it has and keep the subject inside the middle half of the height. The LEFT HALF is almost empty, dark navy, calm: the title goes there. On the RIGHT HALF, a golden championship cup on a pedestal in the center of that half, with two player silhouettes facing each other across it: one rimmed in red and gold light, the other rimmed in green and white light. Silhouettes only, no faces. Behind each one, a plain flag of the same side: black on one, dark green on the other. Floodlights and falling confetti.
1. `01-ryusei-gowden.png`. Six goals in one match. **Ryusei Arakami** in the foreground, waist up, in the Akudo kit, looks down at the viewer with a cold half smile, the match ball held under one arm. **Gowden**, a step behind him, shouts in celebration with one fist raised. Red smoke, black and red crowd, night floodlights. Ryusei should feel like the villain of the story.
2. `02-raul-karla.png`. Four goals and still out. Hakuho changing room after the match, cold light. **Raul Lucca** stands in the foreground, fists clenched, jaw tight, looking down with angry eyes. His sports bag lies on the floor against the wall, with a boot and a towel spilling out. **Karla** stands beside him with one mechanical hand on his shoulder, a sad, supportive look. Nobody else in the room.
3. `03-portillo-romba.png`. Teammates and rivals for the top scorer trophy. **Raúl Portillo** and **Tia Romba** stand side by side on the pitch, waist up, shoulders pressing against each other, staring each other down with competitive grins, small sparks between their eyes. Raúl Portillo shows five fingers with one open hand. Tia Romba shows four fingers, thumb folded. Dark green and white crowd, confetti. Playful mood.
4. `04-shia-noketsu.png`. A clean sheet. **Shia**, wearing a plain white captain armband on her left arm, stands in front of the goal with both hands over her heart, blushing, with a big relieved smile. **Noketsu**, in a black goalkeeper shirt with green details and gloves, hangs from the crossbar behind her with one hand and gives a thumbs up with the other, grinning. The net behind them is empty and untouched. Night floodlights.
5. `05-donk-snuffy.png`. A comic wake-up call. In the Ikarigaoka changing room in the morning, **Donk** sits on a big green beanbag with a blanket over his legs, hair messy, one eye half open, sleepy and confused, pointing at the visitor. **Marc Snuffy**, in the navy Hakuho kit, leans over him with a sly smile, holding an empty metal cafeteria tray. His long pointed nose is clearly visible in profile. Nobody is hurt, no cigarettes.
6. `06-apagao.png`. Blackout in the semifinal. Wide view of a football stadium at night right after every floodlight went out. On the pitch, eight players as dark silhouettes, stopped and looking up at the dead floodlights, the ball still in the center circle. In the stands, hundreds of small phone lights. One last floodlight flickers with electric sparks. Deep blue moonlight, mysterious mood. No faces.
7. `07-nagito-karata.png`. After a heavy defeat. **Nagito** kneels on the grass in the foreground, in the beige Ichigan kit, one hand in his wild white hair, eyes wide, with a broken, intense smile, as if he had just understood something. **Karata** stands behind him with her back half turned, looking over her shoulder with bright purple eyes, a few black feathers carried by the wind. Empty beige and red stands, cold light.
8. `08-gal-karla.png`. The goalkeeper who signed for snacks. In a sunny school courtyard, **Gal**, in casual clothes with his orange hooded scarf, holds a small cup of vanilla ice cream in one hand and shakes **Karla**'s mechanical hand with the other, eyes shining, huge smile. **Karla**, in the Hakuho kit, grins like someone who has just closed a great deal. On a bench beside them, two golden fried pastries on a plate and two plain red cans without any label.

In all 9: no text, letters, numbers, quote bars, TV tags, watermarks, real brands, real club crests or real people. Nobody appears beyond the characters described, except crowds and silhouettes.

**Check each one before finishing:** hair color and shape match the reference; correct kit for the school; five fingers on each hand (Raúl Portillo shows exactly five, Tia Romba exactly four); two arms and two legs per player; round footballs; free areas respected; no writing on shirts, armband, bags, tray, cans, walls or flags. If one fails, generate it again.

**MANDATORY: finish the whole list.** Do not stop or send a partial report until all 9 files exist in `apps/bot/assets/art/jornal-semifinal/`. If the image tool answers that the usage limit was reached, stop and list what is missing. If you are working on a Git checkout, commit only these 9 files and push them to the branch `claude/eloquent-goldberg-va5cah`, never to `main`. At the end, list the 9 file names.
