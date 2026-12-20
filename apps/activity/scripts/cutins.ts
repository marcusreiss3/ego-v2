// Prepara as artes de cut-in das linhagens (olhar do personagem, feitas pelo Codex) para a Activity.
// Lê <linhagem>.png (1536x1024, fundo azul-noite liso à direita) e escreve client/public/cutins/<linhagem>.webp + cutins.json.
// Uso: corepack pnpm --filter @ego/activity cutins [pasta-com-os-png]   (padrão: output/cutins)
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getLineage } from "@ego/content";
import sharp from "sharp";

const raiz = fileURLToPath(new URL("../../..", import.meta.url));
const src = resolve(raiz, process.argv[2] ?? "output/cutins");
const out = fileURLToPath(new URL("../client/public/cutins", import.meta.url));
mkdirSync(join(out, "rosto"), { recursive: true });

const W = 1200, H = 800;
/** Artes em que o rosto saiu mais longe: [esquerda, topo, largura] do recorte 3:2, em px do original, para o olhar ficar do mesmo tamanho. */
const RECORTE: Record<string, [number, number, number]> = {
  kuon: [170, 60, 1230],
  aryu: [170, 20, 1230],
  chigiri: [170, 90, 1260],
  lorenzo: [130, 0, 1290],
};
// A borda direita some aos poucos, para o fundo da arte emendar com o da faixa sem linha visível.
const mascara = Buffer.from(
  `<svg width="${W}" height="${H}"><defs><linearGradient id="g"><stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
);

for (const f of readdirSync(src).filter((x) => x.endsWith(".png"))) {
  const id = f.replace(/\.png$/, "");
  if (!getLineage(id)) { console.warn(`${f}: não existe linhagem "${id}", pulei`); continue; }
  const r = RECORTE[id];
  const base = sharp(join(src, f));
  if (r) base.extract({ left: r[0], top: r[1], width: r[2], height: Math.round((r[2] * 2) / 3) });
  const { size } = await base.resize(W, H, { fit: "cover" }).ensureAlpha().composite([{ input: mascara, blend: "dest-in" }]).webp({ quality: 86 }).toFile(join(out, `${id}.webp`));
  // miniatura do olhar para a placa do jogador no HUD
  await sharp(join(out, `${id}.webp`)).extract({ left: 250, top: 60, width: 720, height: 600 }).flatten({ background: "#01071e" }).resize(216, 180).webp({ quality: 88 }).toFile(join(out, "rosto", `${id}.webp`));
  console.log(`${id}.webp  ${Math.round(size / 1024)} KB`);
}
const lista = readdirSync(out).filter((x) => x.endsWith(".webp")).sort();
writeFileSync(join(out, "cutins.json"), JSON.stringify(Object.fromEntries(lista.map((f) => [f.replace(/\.webp$/, ""), f])), null, 1) + "\n");
console.log(`${lista.length} cut-ins em ${out}`);
