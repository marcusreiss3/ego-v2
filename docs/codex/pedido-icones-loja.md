You are helping me build custom icon images for A Discord bot and 3D Discord Activity for a football (soccer) roleplay inspired by the Blue Lock anime: a 5v5 grid football game, player sheets, lineages, rankings, training, missions, gacha items and seasons. Vocabulary: footballs, boots, shin guards, socks, wristbands, captain armbands, goalkeeper gloves, whistles, yellow/red cards, cones, podiums, trophies, padlocks, rarity gems, essence flasks, crystal shards, a blue "flow" flame, an awakening eye with rays, coins, tickets, chests, clipboards. Do NOT draw recognizable anime characters, do NOT copy the official "BLUE LOCK" logo or any real club crest or kit, and nothing medieval, magical-fantasy, ninja or pirate.

## Your job
Generate the 3 icons listed in "ICONS TO GENERATE" below, one image file per icon, using your built-in image generation tool (image_gen).
Save them in the project folder `output/emojis/bruto/lote-loja/` with the exact file name given for each icon.

## Step 1 - learn the style from what already exists
Before generating anything, open and look at the reference images: `assets/icons/pacote-bolsa.png`, `assets/icons/moeda-premium.png`, `assets/icons/ficha-traco.png`, `assets/icons/area-trancada.png`.
Every new icon must look like it belongs to the same family (same outline, same simplicity, same palette, same lighting).
Do not use the portraits in `apps/activity/client/public/portraits/` or default Discord emojis as reference.
Do not redraw or overwrite any existing file.

## Style rules (apply to every icon)
- Cartoon game icon: a single subject centered, filling about 80% of a square 1:1 canvas. Never realistic or photographic.
- Thick ink outline, almost black (#1a1a1a), with slight brush-like width variation (thicker on curves and shadows, thinner at tips), the SAME average thickness on every icon, CLOSED all around the object (no gaps).
- Hard two-tone cel shading (no gradients) and one small, sharp highlight. No glow, no airbrush, no soft blur.
- Firm, slightly angular shapes with diagonals and a sense of motion. Nothing puffy, cute or inflated. Flames, smoke and energy are solid, sharp-edged shapes with an outline.
- Few, large shapes: no tiny details or noisy textures. It must read at 32 px with a strong silhouette.
- Palette: Very dark navy outline #0A0F24, deep navy #1A2A6C, royal blue #1F4FBF, bright brand blue #3B6CFF, cyan accents and glows #22D3EE, off-white #F0F0F0 (football panels, never pure white), gold #F5C542 (stars, first place, legendary), silver grey #9CA3AF. Rarity colors when the icon has a rarity: common grey #9CA3AF, rare blue #3B82F6, epic purple #A855F7, legendary gold #F5C542, mythic cyan-pink #22D3EE. Red #FF4D5E only for danger, marking, red card, defeat. Other colors only when the subject demands it.
- No large pure-white areas (use a light cream tint).
- No text, letters, numbers or watermark. No light "sticker" border around the icon.
- Do not draw recognizable characters unless the icon description below (or the project profile) asks for one; never copy any official logo or symbol exactly.
- Transparent background (PNG with real alpha): no color, gradient, shadow, floor or frame behind it.
- NEVER paint a transparency checkerboard into the image: the background must be real alpha transparency, also inside holes of the object.
- Clean premium mobile-game icon: thick, even, very dark navy outline; glossy cel shading with one or two crisp white highlight streaks; rounded but firm shapes. Not gritty, not sketchy, not chibi.
- Blue is the house color: objects without a natural color become royal/brand blue with cyan details (padlock, coin, trophy).
- Football motifs go INSIDE objects when it helps (a ball engraved on a coin, on a trophy, on a shop bag).
- Energy, flow and speed are solid sharp-edged flame/streak shapes in cyan-blue (or gold for momentum), with an outline, wrapping or trailing the object. Never soft airbrush glow.
- States (`estado-*`) are the football ball plus one symbol (sweat drop, target, red band, aura): keep the ball identical between them.

## Rules for the work
1. ONE image per icon, with ONE single icon in it. Never a sheet, a grid or several variations.
2. Generate them one at a time. After each one, look at it and check: same style as the references, nothing cropped, readable when small, and clearly different from the icons next to it. If it fails, regenerate it.
3. Output: Square PNG, at least 1024x1024, with real alpha transparency.
   HOW TO SAVE: your image tool ALSO writes the PNG under `$CODEX_HOME/generated_images/<session>/`. After EACH image, copy the newest PNG of that folder to `output/emojis/bruto/lote-loja/<file name>` with a shell copy command and check the copied file is over 100 KB. NEVER write the image from base64 inside a command. If the image tool answers usage_limit_reached, stop and list what is missing.
4. Only write inside `output/emojis/bruto/lote-loja/`. Do not modify, move or delete any other file in the project.
5. If you cannot produce real raster images with an image generation tool, STOP and tell me. Do not replace the images with SVG, emoji characters or code-drawn shapes.
6. When done, list the files you created and anything you were not happy with. A painted checkerboard background is cleaned up afterwards by a script: do not spend retries only on that.

## ICONS TO GENERATE (file name: the single subject to draw)

Quality bar: an icon is NOT done if it could be a default phone emoji or stock clip art. Each one needs a distinct silhouette and a motif of the project's theme.

These three appear together on the shop message of the bot, next to `assets/icons/pacote-bolsa.png`, `assets/icons/moeda-premium.png` and `assets/icons/ficha-traco.png`. They must not be confused with those.

1. `pagamento-pix.png`: instant phone payment. A chunky royal-blue smartphone, tilted diagonally, seen from the front; on its dark navy screen, one big solid cyan lightning bolt that breaks out of the screen edge. A small gold coin engraved with a football overlaps the lower corner of the phone. Do NOT draw the official Pix logo, a QR code, letters or numbers.
2. `pagamento-cartao.png`: card payment. Two thick bank cards fanned out diagonally: the front one royal blue with a gold chip and a football engraved in the corner, the back one dark navy with a cyan edge. Landscape card shape with rounded corners, clearly NOT a red/yellow referee card and NOT a playing card. No letters, numbers or bank/brand logos.
3. `espaco-traco.png`: buying an extra trait slot. An empty hexagonal metal socket (dark navy inside, thick royal-blue frame with cyan inner edge) with a big solid gold plus sign in the center, and two short sharp cyan energy streaks coming out of the frame. The plus sign is a plain shape, not text.

## MANDATORY: finish the whole list
Generate ALL 3 icons in this single run. Do NOT end your turn or write a final report until all 3 files exist in the folder. Stopping early with a progress summary counts as failure. The only valid reason to stop is the image tool answering usage_limit_reached.
