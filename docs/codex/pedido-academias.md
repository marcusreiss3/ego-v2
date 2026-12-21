<!-- Pedido para o Codex: artes das fichas das 8 academias no fórum 🏫・academias (apps/bot/src/academias.ts).
Depois de pronto, de apps/bot:
  node --import tsx scripts/recortar-arte.ts ../../output/arte/academias
  DRY=1 node --import tsx scripts/academias.ts <pasta>        (salva as imagens finais para conferir)
  node --env-file-if-exists=../../.env --import tsx scripts/academias.ts   (atualiza os tópicos que já existem)
O código procura bg-academia-<id>.webp (capa) e bg-cena-<id>.webp (cena no meio da história). Sem a capa usa bg-estadio;
sem a cena, a ficha sai sem ela.
Personagens: refs em docs/codex/refs-academias/, recortadas das artes da TV Japão no jornal (junho). Pela linha de comando, passe-as com -i.
Quem não está ali aparece anônimo de propósito. Pode entregar aos poucos: cada imagem entra sozinha. Prioridade: as 8 capas. -->

Generate 16 images with your built-in image generation tool, one at a time, and save them in the project folder `output/arte/academias/` (create it if needed) with the exact file names below. Do not modify any other file in the project. If you cannot produce real raster images, stop and tell me: never replace them with SVG or code-drawn shapes.

First open and look at the style references `apps/bot/assets/art/banner-final.webp`, `apps/bot/assets/art/bg-vestiario.webp` and `apps/bot/assets/art/bg-estadio.webp`. For each school also open its crest, `assets/icons/escola-<id>.png`, ONLY to understand its colors and theme: never draw the crest itself in the image.

Five characters have their own reference in `docs/codex/refs-academias/`. Open all five before starting part 2:

| file | character | school | keep |
|---|---|---|---|
| `shoei-sion.png` | Shoei Sion, striker | Akudo | tall and muscular, black hair in tall sharp spikes swept up, narrow cold eyes, small X-shaped scar on the forehead |
| `okita.png` | Okita, playmaker | Akudo | slim, chin-length straight pale blond hair with bangs, large dark eyes, calm serious face |
| `matheus-messi.png` | Matheus Messi, forward | Matsukaze | purple hair tied in a small high ponytail, long loose strands framing the face, violet eyes |
| `akai.png` | Akai | Aomori | long straight crimson hair falling over the eyes and past the shoulders, sharp stare |
| `tatsuki.png` | Tatsuki | Daruma | messy medium-length black hair covering the brow, pale skin, green eyes |

The references define hair, face and build. Do not copy their crests, writing, numbers or backgrounds.

**Style for all 16:** 2D modern high-intensity football anime, bold controlled ink lines, hard-edged cel shadows, very high contrast, dramatic light, deep navy shadows (#070B1A, #0F1A3D). Each school has its own dominant light color. Japanese high school football, present day. All 16 must look like one collection.

**Format for all 16:** landscape 3:2, 1536x1024, opaque, edge to edge.

## Part 1: covers (8 images)

Each cover is the background of a wide banner. Only the central horizontal strip (the middle 60% of the height) will be visible, so keep everything important inside it. The LEFT TWO THIRDS must stay dark and calm, with soft low-contrast shapes: the crest and the school name go there. The subject sits in the RIGHT THIRD. No people, except where a distant silhouette is described.

1. `bg-academia-akudo.png` (red #E11D48, black, gold). A school that manufactures players. A cold, spotless training laboratory: a lone football held by a mechanical measuring rig, thin red laser lines scanning it, dark glass behind.
2. `bg-academia-aomori.png` (blue #2563EB, icy white). A snow-covered school pitch at night under one floodlight, heavy snow falling, a goal with ice hanging from the crossbar, a single line of footprints leading to it.
3. `bg-academia-daruma.png` (red #DC2626, warm gold). The school entrance at dusk: a large traditional red daruma doll on a wooden pedestal, its viewer-left eye painted black and its viewer-right eye completely blank white, lantern light on it, a paint brush resting beside it.
4. `bg-academia-hakuho.png` (white, silver, pale gold). An old, prestigious trophy hall: tall windows, moonlight, polished wood, glass cabinets with plain silver cups, one worn football on a stand in the light.
5. `bg-academia-ichigan.png` (beige #D9BFA3 with deep red). A dark video analysis room: a wall of screens with abstract pitch diagrams and passing lines, and their glow forming the shape of one huge watching eye with a red iris.
6. `bg-academia-ikarigaoka.png` (green #2E9E5B, storm gray). A worn dirt pitch on top of a steep hill, rough mountains behind, green lightning splitting the storm clouds, a simple old goal standing firm in the wind.
7. `bg-academia-kanau.png` (gold #E0B04A, navy). A perfect pitch at night seen from slightly above, golden lines of light linking points on the grass like a constellation, one bright star over the stadium.
8. `bg-academia-matsukaze.png` (olive green #8FAE3B, soft gold). A pitch beside old Japanese pine trees bent by strong wind, pine needles and leaves flying in curved streams, golden late-afternoon light.

## Part 2: story scenes (8 images)

Each scene illustrates one moment and has no text over it, so the whole frame can be detailed. The top and bottom 12% will be cropped. The named characters must match their reference file and be recognizable at a glance, with the face visible. Everyone else is original and anonymous: seen from behind, in silhouette, or with the face hidden by shadow or framing. Plain kits in the school colors, with no numbers, crests or sponsors.

1. `bg-cena-akudo.png`. The winning goal of the final. **Shoei Sion** (`shoei-sion.png`), in a black kit with red and gold details, shields the ball between TWO anonymous defenders in dark green and white and is already turning to shoot, eyes locked on the goal. Farther back, smaller but clear, **Okita** (`okita.png`) in the same black kit watches the play, sure of the result. Red light, roaring stadium.
2. `bg-cena-aomori.png`. The penalty shootout. **Akai** (`akai.png`), in a blue and white kit, walks alone from the halfway line toward the penalty spot, three-quarter front view, crimson hair moving in the wind, breath visible in the cold air. Anonymous teammates stand arm in arm in the distance.
3. `bg-cena-daruma.png`. The ritual before the match. **Tatsuki** (`tatsuki.png`), in a red and white kit, lays one hand on the red daruma doll in the school entrance, face in profile, focused. A line of anonymous teammates waits behind. The doll has its viewer-left eye painted black and its viewer-right eye blank white.
4. `bg-cena-hakuho.png`. The same shot a thousand times: a solitary player in white and navy striking a ball at night on an empty pitch, dozens of balls already in the net, perfect form, moonlight.
5. `bg-cena-ichigan.png`. Seen from high above: a team in beige and red moves as one compact shape, thin light lines joining the players and closing every space around a single opponent in black and red.
6. `bg-cena-ikarigaoka.png`. An old locker room: one plain silver medal hanging at eye level from a nail, sharp and shining in the foreground, while players in green tie their boots behind it, out of focus.
7. `bg-cena-kanau.png`. A midfielder in navy and gold, calm in the center circle with the ball under the sole of the boot, golden passing lanes opening in every direction while exhausted opponents chase in the background.
8. `bg-cena-matsukaze.png`. **Matheus Messi** (`matheus-messi.png`), in a black and green striped kit, bursts from midfield with the ball at his feet, purple ponytail whipping back, wind and pine needles trailing behind like a jet stream. Anonymous defenders in blue and white are left off balance.

In all 16: no text, letters, numbers, logos, watermarks, UI frames, badges, school crests, real club crests or official anime logo. Apart from the five referenced characters, no one may look like a character from an existing anime.

**Check each one before finishing:** five fingers on each hand; round footballs; two arms and two legs per player; the five referenced characters match their file (hair color and shape first) and appear only in their own scene; no fake writing on screens, cups, walls or shirts; the covers keep the left two thirds dark and calm; the daruma doll has exactly one painted eye, the same one in both images.

**MANDATORY: finish the whole list.** Do not stop or send a partial report until all 16 files exist in `output/arte/academias/`. At the end, list the 16 file names.
