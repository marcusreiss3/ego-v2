// Moldura de perfil: a mesma peça no Perfil, na prévia "no seu jogador", nas miniaturas e na vitrine.
// Com `def.arte`, a moldura é uma imagem com silhueta própria (arte do Codex); as outras são desenhadas em CSS.

import type { CosmeticDef } from "@ego/content";

/** Geometria de toda arte (scripts/molduras.ts): imagem inteira e a abertura da foto. */
export const MOLDURA_GEO = { w: 600, h: 690, x: 140, y: 145, fw: 320, fh: 400 } as const;

export const molduraUrl = (def: CosmeticDef) => `/molduras/${def.id}.webp`;

/** Classe e cores para o elemento que segura a foto. */
export const molduraClasse = (def?: CosmeticDef) => (def ? `cframe fx-${def.fx}${def.arte ? " com-arte" : ""}` : "");
export const molduraCores = (def?: CosmeticDef) => (def ? `--c1:${def.preview.colors[0]};--c2:${def.preview.colors[1]}` : "");

/** Camadas extras da Moldura Prisma (clarão, reflexo na foto e brilho nas pontas); as outras molduras são só o contorno. */
const brilhoMoldura = (fx?: string) => (fx === "prisma" ? `<i class="pz-luz"></i><i class="pz-vidro"></i>${["a", "b", "c", "d"].map((k) => `<i class="pz-est ${k}"></i>`).join("")}` : "");

/** A arte por cima da foto, com um reflexo que passa só pela moldura. Sem arte: as camadas da Prisma, ou nada. */
export const molduraArte = (def?: CosmeticDef) =>
  def?.arte ? `<span class="mold" style="--arte:url(${molduraUrl(def)})" aria-hidden="true"><img src="${molduraUrl(def)}" alt="" draggable="false"><i></i></span>` : brilhoMoldura(def?.fx);
