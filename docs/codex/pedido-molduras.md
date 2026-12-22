<!-- Pedido para o Codex: artes das molduras de perfil Desafiante e Ouro, planejadas para o portal. A Prisma NÃO muda.
Anexar: docs/codex/refs-molduras/perfil.png, docs/codex/refs-molduras/gabarito.png e
assets/icons/cosmetico-moldura-desafiante.png (este só pelas cores e pelo tema).
Depois de pronto (arquivos em output/molduras/): `corepack pnpm --filter @ego/activity molduras` encaixa as artes e
`arte: true` em packages/content/src/premium.ts liga cada uma. -->

You are helping me design two profile-photo FRAMES for a website: EGO, a football (soccer) roleplay game inspired by the
Blue Lock anime. Do NOT draw recognizable anime characters, official logos or real club crests.

## Your job
Generate the 2 images listed below, one file per image, using your built-in image generation tool (image_gen).
Save them in the project folder `output/molduras` with the exact file names given.

## Step 1 - look at the attached images first
1. `docs/codex/refs-molduras/perfil.png`: WHERE the frame is used. The player's photo on the left is the star of the screen;
   the frame goes around it. It is about 310 px wide on desktop and 130 px on a phone.
2. `docs/codex/refs-molduras/gabarito.png`: the LAYOUT to follow, measurements only, not a style. Magenta center = the photo
   opening. Blue = the frame band and its real thickness. Yellow = the only places where ornaments may grow.
3. `assets/icons/cosmetico-moldura-desafiante.png`: ONLY for the color palette and theme. It is a small ICON: thick outline,
   chunky band, oversized pieces. Do NOT copy its proportions, line weight or composition. A previous attempt reused it as
   the frame and was rejected for being too thick and looking like an icon.

## What makes a good frame here
- THIN and elegant. The band is about 5% of the opening's width on every side, never more than 7%. The photo must keep
  nearly all the space.
- Think of a premium avatar border from a modern competitive game: slim layered metal, precise bevels, fine engraved lines,
  small gaps and cut-outs in the band. Refined detail, not big chunky shapes.
- Thin dark navy edge (#0A0F24), about 1/5 of the band thickness. No heavy cartoon outline.
- The detail is concentrated in the corners, plus one small piece at top center or bottom center. The long sides stay
  slim and almost straight, with only subtle breaks and engraving.
- The outer silhouette still has to be distinctive, through angular corner pieces that taper into the band. Ornaments extend
  outward at most 12% of the opening's width, and cover at most 3% of the photo. They flow out of the band; they never look
  like stickers placed on top.
- Sharp, angular, sporty and futuristic. Not medieval, not baroque, not cute, no rainbow, no glow or blur.

## Technical rules
- Seen perfectly straight on. No tilt, no perspective.
- The opening is EMPTY (no person, no silhouette, no picture) and is a PORTRAIT rectangle, 4 wide by 5 tall, centered, fully
  closed by the frame. Small diagonal cuts at its corners are allowed.
- Portrait canvas, at least 1024 x 1536. The opening takes about 75% of the canvas width. Nothing touches the canvas edges.
- Fill BOTH the background outside AND the opening with flat pure magenta #FF00FF: no shadow, gradient or checkerboard. No
  magenta or hot pink in the frame itself.
- No text, letters, numbers or watermark.

## IMAGES TO GENERATE
1. `moldura-desafiante.png` - EPIC, exclusive to the season pass "Challenger". Asymmetrical, on the diagonal: slim violet
   metal (#7C5CFF) on the top and left turns into cyan (#22D3EE) on the right and bottom, with a hairline gold (#F5C542) inner
   trim. The top-left corner breaks into three or four slender blade-like shards swept backward, as if the frame were moving
   fast; the bottom-right corner answers with a smaller set in cyan. The other two corners are clean diagonal cuts. A tiny
   four-point gold star sits on the top-right cut. No football badge, no wings, no big flames.
2. `moldura-ouro.png` - EPIC, the champion's frame. Perfectly symmetrical and calm: a slim two-layer brushed-gold band (#F5C542
   light, #B8860B shadow) with a hairline deep navy inlay. From the two bottom corners, slender laurel branches of small
   flat metal leaves hug the band and climb about a third of each side. The top corners are angular stepped plates. One
   small faceted gold crest, like the tip of a trophy, sits at top center. No crown, no jewels, no big wings.

The two must look like the same collection (same thickness, same line weight, same finish) with clearly different silhouettes.

## Rules for the work
- One image at a time. After each one, shrink it to 310 px and to 130 px wide and check: does the band look slim? does the
  photo dominate? are the corners still readable? is the opening empty, closed and 4:5? If the band is thicker than in the
  layout image, or if it looks like an icon, regenerate it.
- HOW TO SAVE: your image tool also writes the PNG under `$CODEX_HOME/generated_images/<session>/`. After EACH image, copy the
  newest PNG to `output/molduras/<file name>` and check it is over 100 KB. Only write inside `output/molduras`.
- If you cannot produce real raster images with an image generation tool, STOP and tell me. NEVER replace them with SVG or
  code-drawn shapes.
- Finish BOTH images in this run. The only valid reason to stop is the image tool answering usage_limit_reached.
