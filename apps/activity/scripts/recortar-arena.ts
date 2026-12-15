// Prepara a arte das arenas (gerada no Codex) para a Activity: client/public/arenas/*.webp.
// emblema-*.png vêm em fundo magenta #FF00FF (vira transparente); o resto é cenário ou textura, só reduz.
// Uso (de apps/activity): node --import tsx scripts/recortar-arena.ts <pasta-bruta>
import { mkdirSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const bruta = process.argv[2];
if (!bruta) throw new Error("Diga a pasta da arte bruta.");
const OUT = fileURLToPath(new URL("../client/public/arenas/", import.meta.url));
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(bruta).filter((x) => x.endsWith(".png"))) {
  const nome = f.slice(0, -4);
  if (nome === "emblema-bluelock") continue; // a logo oficial vem do emblema-bluelock.svg
  if (!nome.startsWith("emblema-")) {
    await sharp(`${bruta}/${f}`).resize(nome.startsWith("ceu-") ? 1536 : 1024).webp({ quality: 80 }).toFile(`${OUT}${nome}.webp`);
    continue;
  }
  const { data, info } = await sharp(`${bruta}/${f}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    // só o que puxa para o magenta puro (violeta e vermelho do desenho ficam)
    const mag = Math.max(0, Math.min(r, b) - g) / 255;
    if (Math.abs(r - b) > 70 || mag < 0.3) continue;
    const a = Math.max(0, 1 - mag);
    data[i + 3] = a < 0.15 ? 0 : Math.round(a * 255);
    if (data[i + 3]) for (const [k, fundo] of [[0, 255], [1, 0], [2, 255]]) data[i + k] = Math.max(0, Math.min(255, (data[i + k] - fundo * (1 - a)) / a));
  }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 10 }).resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toFile(`${OUT}${nome}.webp`);
}
console.log("arenas prontas");
