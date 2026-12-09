You are helping me build custom icon images for {{TEMA}}.

## Your job
Generate the {{QUANTOS}} listed in "ICONS TO GENERATE" below, one image file per icon, using your built-in image generation tool (image_gen).
Save them in the project folder `{{PASTA}}` with the exact file name given for each icon.

## Step 1 - learn the style from what already exists
Before generating anything, open and look at the reference images: {{REFERENCIAS}}.
Every new icon must look like it belongs to the same family (same outline, same simplicity, same palette, same lighting).
{{NAO_USAR}}
Do not redraw or overwrite any existing file.

## Style rules (apply to every icon)
- Cartoon game icon: a single subject centered, filling about 80% of a square 1:1 canvas. Never realistic or photographic.
- Thick ink outline, almost black (#1a1a1a), with slight brush-like width variation (thicker on curves and shadows, thinner at tips), the SAME average thickness on every icon, CLOSED all around the object (no gaps).
- Hard two-tone cel shading (no gradients) and one small, sharp highlight. No glow, no airbrush, no soft blur.
- Firm, slightly angular shapes with diagonals and a sense of motion. Nothing puffy, cute or inflated. Flames, smoke and energy are solid, sharp-edged shapes with an outline.
- Few, large shapes: no tiny details or noisy textures. It must read at 32 px with a strong silhouette.
- Palette: {{PALETA}}. Other colors only when the subject demands it.
- No large pure-white areas (use a light cream tint).
- No text, letters, numbers or watermark. No light "sticker" border around the icon.
- Do not draw recognizable characters unless the icon description below (or the project profile) asks for one; never copy any official logo or symbol exactly.
- Transparent background (PNG with real alpha): no color, gradient, shadow, floor or frame behind it.
- NEVER paint a transparency checkerboard into the image: the background must be real alpha transparency, also inside holes of the object.
{{ESTILO}}

## Rules for the work
1. ONE image per icon, with ONE single icon in it. Never a sheet, a grid or several variations.
2. Generate them one at a time. After each one, look at it and check: same style as the references, nothing cropped, readable when small, and clearly different from the icons next to it. If it fails, regenerate it.
3. Output: {{FORMATO}}
   HOW TO SAVE: your image tool ALSO writes the PNG under `$CODEX_HOME/generated_images/<session>/`. After EACH image, copy the newest PNG of that folder to `{{PASTA}}/<file name>` with a shell copy command and check the copied file is over 100 KB. NEVER write the image from base64 inside a command. If the image tool answers usage_limit_reached, stop and list what is missing.
4. Only write inside `{{PASTA}}`. Do not modify, move or delete any other file in the project.
5. If you cannot produce real raster images with an image generation tool, STOP and tell me. Do not replace the images with SVG, emoji characters or code-drawn shapes.
6. When done, list the files you created and anything you were not happy with. A painted checkerboard background is cleaned up afterwards by a script: do not spend retries only on that.

## ICONS TO GENERATE (file name: the single subject to draw)

Quality bar: an icon is NOT done if it could be a default phone emoji or stock clip art. Each one needs a distinct silhouette and a motif of the project's theme.

{{ICONES}}

## MANDATORY: finish the whole list
Generate ALL {{TOTAL}} icons in this single run. Do NOT end your turn or write a final report until all {{TOTAL}} files exist in the folder. Stopping early with a progress summary counts as failure. The only valid reason to stop is the image tool answering usage_limit_reached.
