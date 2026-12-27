<!-- Pedido para o Codex: artes do jornal da TV Japão sobre a 3ª rodada dos Jogos Regionais (apps/bot/scripts/jornal-rodada-3.py).
Branch: claude/eloquent-thompson-5u74eu. O Codex grava em apps/bot/assets/art/jornal-rodada-3/ (essa pasta vai para o Git; output/ não vai).
Depois de pronto:
  python3 apps/bot/scripts/jornal-rodada-3.py --montar   (corta no tamanho e escreve selo, falas e título)
  python3 apps/bot/scripts/jornal-rodada-3.py --adm      (prévia no chat adm)
  python3 apps/bot/scripts/jornal-rodada-3.py --postar   (só com o ok do dono)
As artes vêm SEM texto de propósito: o script escreve por cima, para os acentos saírem certos.
Referências em docs/codex/refs-jornal-rodada-3/: fichas aprovadas dos jogadores e artes das edições anteriores (edicao1-* e edicao2-*). -->

Generate 9 images with your built-in image generation tool, one at a time, and save them in the project folder `apps/bot/assets/art/jornal-rodada-3/` (create it if needed) with the exact file names below. Do not modify any other file in the project. If you cannot produce real raster images, stop and tell me: never replace them with SVG or code-drawn shapes.

These are the photos of a fictional TV sports news show about a Japanese high school football tournament. They continue two editions that already exist, so the new images must look like the same collection.

## Step 1: open the references

All of them are in `docs/codex/refs-jornal-rodada-3/`. Open every file before generating anything.

**Style and kits** (previous editions): every `edicao1-*.webp` and `edicao2-*.webp`. Match their line work, cel shading, light and level of detail. They contain a red "TV JAPÃO" tag, quote bars and titles: do NOT draw those, they are added later by a script.

**Characters:**

| character | reference | school | keep |
|---|---|---|---|
| Karla | `edicao2-karla-seven.webp` (left) | Hakuho | girl, short messy green hair, magenta marks on the face, gray mechanical arms |
| Marc Snuffy | `marc-snuffy.webp` | Hakuho | boy, brown hair under a dark blue beanie, long pointed nose, bright yellow-green eyes, sly smile. Redraw him in normal stadium light, without the green glow |
| Raúl Portillo | `edicao1-romba-raul.webp` (right) | Ikarigaoka | girl, very long light brown hair in a high ponytail with a big white bow, green eyes |
| Noketsu | `edicao2-noketsu-romba.webp` (front) | Ikarigaoka | boy, reddish-brown hair swept back with one long lock beside the face, brown eyes, confident grin |
| Nagito | `edicao2-nagito-ren.webp` (left) | Ichigan | boy, long wild white hair |
| Abe | `abe.webp` | Ichigan | girl, crimson red hair in two short, thick spiral drill pigtails, one loose strand on top, red eyes |
| Atsushi | `atsushi.webp` | Akudo | boy, goalkeeper, short black hair under a plain red cap with no letter, serious dark eyes |
| Ryusei Arakami | `edicao2-ryusei-brayan.webp` (left) | Akudo | boy, thick silver-gray hair over the brow, pale glowing eyes, cold face |
| Lavinho | `lavinho.webp` | Daruma | boy, tanned skin, spiky white-blond hair swept up with darker sides, sharp eyebrows, wide fierce grin. The reference is black and white: redraw it in color |
| Kuro Kyō | `edicao1-daruma.webp` (right) | Daruma | boy, blond hair with blue tips, blue eyes, blue rose tattoo on the neck |
| Lydia | `edicao2-lydia-dante.webp` (right) | Matsukaze | girl, black hair tied in a messy bun with loose strands, ear piercings, half-closed eyes |
| Rax | `rax.webp` | Matsukaze | boy, short black hair swept back with a few loose strands, brown eyes, sincere face |
| Jv | `edicao2-jv-karla.webp` (left) | Aomori | boy, chin-length hair split between blond and dark red, blue eyes |
| GABZERA | `edicao2-gabzera.webp` | Kanau | boy, messy light brown hair |
| Roxy | `roxy.webp` | Kanau | girl, short turquoise hair with a small ponytail on top, black headband, round glasses, red eyes, pointed ears |

Ignore the clothes, logos and brands of the character references: everyone wears the school kit.

**Kits:** Hakuho navy with white and gold. Ikarigaoka dark green with white mountain shapes. Ichigan beige with deep red. Akudo black with red and gold. Daruma red with white and black. Matsukaze vertical dark green and white stripes with gold trim. Aomori white and blue with green. Kanau navy with gold and light blue. Every kit is a normal loose football shirt and shorts. The crest of each school is in `assets/icons/escola-<school>.png`. If a crest does not come out clean, leave the chest plain.

**Style for all 9:** 2D modern high-intensity football anime, bold controlled ink lines, hard-edged cel shadows, high contrast, dramatic stadium light, deep navy shadows. The characters are young teenage students, 13 to 16 years old: keep them clearly teenage and sporty, with natural athletic poses.

**Format:** PNG, opaque, edge to edge. Images 01 to 08 are landscape 5:4 (at least 1400x1120). If your tool only makes 3:2, keep everything important inside the central 80% of the width, because the sides will be cropped. They will be seen small on a phone: large characters, clear faces.
**Free areas in 01 to 08:** no face, hand or ball in the top left corner (first 15% of the width, first 8% of the height). In 01, 02, 03 and 05 also keep the bottom 14% free of faces, hands and balls: a quote goes there.

## Step 2: images to generate

0. `00-banner.png`. Very wide banner, final crop 20:7 (2400x840): if your tool cannot make that ratio, generate the widest one it has and keep the subject inside the middle half of the height. The LEFT HALF is almost empty, dark navy, calm: the title goes there. On the RIGHT HALF, a golden championship cup on a pedestal under blue stadium light and falling confetti, with four player silhouettes walking toward it, two from each side. Silhouettes only, no faces. Four plain flags wave far behind them: navy, dark green, beige and black.
1. `01-karla-snuffy.png`. Right after a 6-5 win. **Karla** in the foreground, waist up, laughs with both fists closed in front of her chest, looking at the viewer. **Marc Snuffy** beside her adjusts his beanie with one hand and shows two fingers with the other, with his sly smile. Navy and white crowd, night floodlights.
2. `02-raul-noketsu.png`. Four goals and still not satisfied. In the changing room tunnel, **Raúl Portillo** in the dark green kit has just kicked a metal trash can, which is tipping over with crumpled paper in the air. She pouts, furious in a funny way, arms thrown open. **Noketsu**, in a black goalkeeper shirt with green details and gloves, leans on the wall and laughs. Comic mood, nobody is hurt.
3. `03-nagito-abe.png`. The goal that led to the semifinal. **Nagito** in the foreground dribbles past a diving goalkeeper with a dancing feint, ball close to his foot, eyes wide, half afraid and half thrilled. The goalkeeper wears a plain gray shirt and is seen from behind, no face. **Abe**, a few steps behind, sprints into the box, ready for the rebound. Beige and red crowd. Keep the ball above the bottom 14%.
4. `04-atsushi-ryusei.png`. A goalless draw and a mystery. **Atsushi**, in a black goalkeeper shirt with red and gold details and green gloves, makes a flying save with both hands on the ball. At the edge of the field, clear but smaller, **Ryusei Arakami** wears a black Akudo track jacket and stands still, holding a closed plain white envelope and watching with a cold half smile. Red smoke and dark shadows around him.
5. `05-lavinho-kuro.png`. A hat-trick in a defeat. **Lavinho** in the foreground, waist up, sweaty and proud, points at himself with one thumb and shows three fingers with the other hand, posing for the camera like a star. Behind him, **Kuro Kyō** crosses his arms and looks away, tired and unimpressed, with grass stains on his shirt from tackling. Red and white crowd, camera flashes.
6. `06-lydia-rax.png`. Five goals were not enough. **Lydia** sits on the grass after the final whistle, the match ball in her lap, looking down with a tired small smile. **Rax** crouches beside her with one hand on her shoulder, encouraging her. Golden late-afternoon light, pine needles carried by the wind, empty goal behind.
7. `07-jv.png`. **Jv** walks away from the field toward the tunnel, seen from the side, wearing a plain white training T-shirt and the blue Aomori shorts, jaw tight and eyes on the ground. In the foreground, the white and blue Aomori shirt lies crumpled on the wet grass. Cold blue light, light snow. Nobody else in the scene.
8. `08-gabzera-roxy.png`. The first point. **GABZERA** and **Roxy** in the Kanau kit celebrate on the field with a jumping high five, he with a relieved, teary smile, she smiling with her glasses slightly crooked. Navy and gold crowd, one bright star in the night sky above the stadium.

In all 9: no text, letters, numbers, quote bars, TV tags, watermarks, real brands, real club crests or real people. Nobody appears beyond the characters described, except crowds and silhouettes.

**Check each one before finishing:** hair color and shape match the reference; correct kit for the school; five fingers on each hand (Marc Snuffy shows exactly two, Lavinho exactly three); two arms and two legs per player; round footballs; free areas respected; no writing on shirts, caps, walls, flags or the envelope. If one fails, generate it again.

**MANDATORY: finish the whole list.** Do not stop or send a partial report until all 9 files exist in `apps/bot/assets/art/jornal-rodada-3/`. If the image tool answers that the usage limit was reached, stop and list what is missing. If you are working on a Git checkout, commit only these 9 files and push them to the branch `claude/eloquent-thompson-5u74eu`, never to `main`. At the end, list the 9 file names.
