<!-- Pedido para o Codex: artes das molduras de perfil Ouro e Desafiante (portal). A Prisma NÃO muda.
Anexar: assets/icons/cosmetico-moldura-desafiante.png e assets/icons/visual-moldura.png.
Depois de pronto (arquivos em output/molduras/): `corepack pnpm --filter @ego/activity molduras` encaixa as artes no
portal; na Ouro, ligar `arte: true` em packages/content/src/premium.ts. -->

You are helping me build custom profile-frame art for the EGO project, a football (soccer) roleplay game inspired by the
Blue Lock anime. Do NOT draw recognizable anime characters, official logos or real club crests.

## Your job
Generate the 2 images listed below, one file per image, using your built-in image generation tool (image_gen).
Save them in the project folder `output/molduras` with the exact file names given.

## Step 1 - learn the style
Open and look at `assets/icons/cosmetico-moldura-desafiante.png` (the MAIN reference: this exact level of finish) and
`assets/icons/visual-moldura.png`. Same thick dark navy outline (#0A0F24), glossy faceted cel shading, crisp highlights,
thin double gold trim around the opening. Do not overwrite any existing file.

## Rules for both frames
- These are real FRAMES that go on top of a player's photo, not icons. NOBODY inside: no silhouette, no person, no picture.
- Seen perfectly straight on. No tilt, no perspective.
- The opening is a PORTRAIT rectangle, 4 wide by 5 tall, centered in the image, with small diagonal cuts at its corners.
  It must be completely closed by the frame on all four sides.
- Canvas: portrait, at least 1024 x 1536. The opening is about 53% of the frame's total width. Ornaments may extend outside
  the band, at most 40% of the opening's width on the left and right and 35% of its height above and below.
- Nothing touches or is cropped by the edges of the canvas. Ornaments may overlap the opening by only a few pixels.
- The SILHOUETTE is what makes each frame special: strong outer shape, readable at 90 px tall. Not a plain rectangle with a
  gradient, not a rainbow, not just glow.
- Fill BOTH the background outside the frame AND the opening with flat pure magenta #FF00FF, no shadow, no gradient, no
  checkerboard. Do not use magenta or hot pink anywhere in the frame itself.
- No text, letters, numbers or watermark.

## IMAGES TO GENERATE
1. `moldura-desafiante.png` - EPIC, season-pass exclusive. The same frame as the main reference, redrawn as a tall 4:5
   portrait frame in high resolution: violet (#7C5CFF) sharp flames sweeping from the top-left corner, faceted violet band
   turning cyan (#22D3EE) toward the bottom-right, cyan/violet/gold flames at the bottom-right corner, gold four-point star
   on the top-right corner, gold winged pentagon badge with a football at the bottom center. Keep that design; only remove
   the person and change the proportions.
2. `moldura-ouro.png` - EPIC, champion's gold frame. Same family and same finish, but clearly different silhouette: a thick
   faceted gold band (#F5C542 light, #B8860B shadow) with deep navy inlays, solid laurel branches climbing both sides from
   the bottom, sharp angular gold wing plates at the top corners, a trophy cup rising at the top center and a gold badge with
   a football at the bottom center. Majestic and symmetrical, like a championship trophy turned into a frame. No flames, no
   four-point star (those belong to the other frame).

## Rules for the work
- One image at a time. After each one, look at it and check: opening empty and closed, 4:5, straight on, nothing cropped,
  same quality as the main reference. If it fails, regenerate it.
- HOW TO SAVE: your image tool also writes the PNG under `$CODEX_HOME/generated_images/<session>/`. After EACH image, copy the
  newest PNG to `output/molduras/<file name>` and check it is over 100 KB. Only write inside `output/molduras`.
- If you cannot produce real raster images with an image generation tool, STOP and tell me. NEVER replace them with SVG or
  code-drawn shapes.
- Finish BOTH images in this run. The only valid reason to stop is the image tool answering usage_limit_reached.
