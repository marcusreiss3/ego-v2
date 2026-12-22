// Moldura de perfil: a mesma peça no Perfil, na prévia "no seu jogador", nas miniaturas e na vitrine.
// Com `def.arte`, a moldura é uma imagem com silhueta própria (arte do Codex); as outras são desenhadas em CSS.

import type { CosmeticDef } from "@ego/content";

/** Geometria de toda arte (scripts/molduras.ts): imagem inteira e a abertura da foto. */
export const MOLDURA_GEO = { w: 520, h: 640, x: 60, y: 70, fw: 400, fh: 500 } as const;

export const molduraUrl = (def: CosmeticDef) => `/molduras/${def.id}.webp`;

/** Classe e cores para o elemento que segura a foto. */
export const molduraClasse = (def?: CosmeticDef) => (def ? `cframe fx-${def.fx}${def.arte ? " com-arte" : ""}` : "");
export const molduraCores = (def?: CosmeticDef) => (def ? `--c1:${def.preview.colors[0]};--c2:${def.preview.colors[1]}` : "");

/** Camadas extras da Moldura Prisma (clarão, reflexo na foto e brilho nas pontas); as outras molduras são só o contorno. */
const brilhoMoldura = (fx?: string) => (fx === "prisma" ? `<i class="pz-luz"></i><i class="pz-vidro"></i>${["a", "b", "c", "d"].map((k) => `<i class="pz-est ${k}"></i>`).join("")}` : "");

/**
 * Peça da arte que cresce e volta (estrela da Desafiante, ponta da Ouro): centro e contorno na geometria acima. É uma
 * cópia recortada por cima da própria arte e nunca fica menor que ela, então a moldura não precisa de um furo embaixo.
 */
export const MOLDURA_PECA: Record<string, { cx: number; cy: number; forma: [number, number][]; cresce: number }> = {
  "moldura-desafiante": { cx: 470.4, cy: 54, cresce: 0.7, forma: [[0, -19], [5, -5], [16, 0], [5, 5], [0, 20], [-5, 5], [-16, 0], [-5, -5]] },
  "moldura-ouro": { cx: 260, cy: 56.5, cresce: 0.35, forma: [[0, -19], [8, -8], [18, -7], [15, 0], [10, 8], [0, 21], [-10, 8], [-15, 0], [-18, -7], [-8, -8]] },
};

const pc = (v: number, total: number) => `${((v / total) * 100).toFixed(2)}%`;
function peca(id: string) {
  const p = MOLDURA_PECA[id];
  if (!p) return "";
  const { w, h } = MOLDURA_GEO;
  return `<b style="--o:${pc(p.cx, w)} ${pc(p.cy, h)};--k:${1 + p.cresce};clip-path:polygon(${p.forma.map(([x, y]) => `${pc(p.cx + x, w)} ${pc(p.cy + y, h)}`).join(",")})"></b>`;
}

/** A arte por cima da foto, com a luz que corre só pela moldura e a peça que se mexe. Sem arte: as camadas da Prisma, ou nada. */
export const molduraArte = (def?: CosmeticDef) =>
  def?.arte ? `<span class="mold ${def.id}" style="--arte:url(${molduraUrl(def)})" aria-hidden="true"><img src="${molduraUrl(def)}" alt="" draggable="false"><i></i>${peca(def.id)}</span>` : brilhoMoldura(def?.fx);
