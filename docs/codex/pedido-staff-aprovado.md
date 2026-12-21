<!-- Pedido para o Codex: artes da DM de quem foi aprovado na staff (apps/bot/src/staff-boas-vindas.ts).
Depois de pronto, de apps/bot: node --import tsx scripts/recortar-arte.ts ../../output/arte/staff
O código já procura bg-staff.webp e pose-staff.webp em apps/bot/assets/art/; sem eles usa bg-vestiario e pose-camisa. -->

Generate 2 images with your built-in image generation tool, one at a time, and save them in the project folder `output/arte/staff/` (create it if needed) with the exact file names below. Do not modify any other file in the project. If you cannot produce real raster images, stop and tell me: never replace them with SVG or code-drawn shapes.

First open and look at the style references `apps/bot/assets/art/bg-vestiario.webp` and `apps/bot/assets/art/pose-camisa.webp`. Both new images must belong to the same family: 2D modern high-intensity football anime, bold controlled ink lines, hard-edged cel shadows, very high contrast.

**1. `bg-staff.png`** (landscape 3:2, 1536x1024, opaque, edge to edge). The empty staff control room of a closed, futuristic football training facility at night: concrete walls, a long glass window overlooking a dark indoor pitch, a wall of blue-lit monitors showing only abstract pitch diagrams and light traces, a tactics table. Deep navy and brand blue (#070B1A, #0F1A3D, #3B6CFF) with cyan accents (#22D3EE) and a restrained green light (#4ADE80) coming from the right side, meaning "approved". IMPORTANT: only the central horizontal strip (the middle 40% of the height) will be visible, so put the window and monitors inside that strip and keep the top and bottom as plain wall and floor. The left two thirds of the strip must stay dark and calm, because UI text goes there. No people.

**2. `pose-staff.png`** (portrait 2:3, 1024x1536, on a flat pure green #00FF00 background with no shadow or glow on it). One original anonymous adult staff member seen from the thighs up, three-quarter view, body turned to the LEFT of the image: plain navy training jacket with thin cyan piping, a silver whistle on a cord around the neck, an earpiece, a clipboard held against the chest in one arm, the other hand held out to the left in a welcoming handshake gesture. The face is hidden by the shadow of a plain navy cap, only a confident smile is visible. Cyan rim light on the back edge. It will be shown small (about 280 px tall), so keep a strong readable silhouette and few details. Do not use any green on the character.

In both: no text, letters, numbers, logos, watermarks, UI frames, badges, real club crests or official anime logo. Not a recognizable character from any existing anime.

Check each one before finishing: five fingers on each hand, nothing important cropped, no fake text on the monitors or clipboard, background of `pose-staff` fully flat green. Do not stop until both files exist.
