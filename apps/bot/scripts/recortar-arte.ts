// Prepara a arte bruta do Codex para as telas do bot: tira o verde (#00FF00), apara, reduz e grava.
// Uso (de apps/bot): node --import tsx scripts/recortar-arte.ts <pasta-bruta>
//   bg-*.png               → assets/art/*.webp (cenário, opaco)
//   moldura-*.png          → assets/art/*.webp (mesmo corte para as cinco, senão as janelas não batem)
//   pose-*, carta-*, podio, emblema-* → assets/art/*.webp
//   o resto                → assets/icons/*.png (ícone 512×512, vira emoji com `corepack pnpm emojis`); não sobrescreve
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const bruta = process.argv[2];
if (!bruta) throw new Error("Diga a pasta da arte bruta.");
const ART = fileURLToPath(new URL("../assets/art/", import.meta.url));
const ICONS = fileURLToPath(new URL("../../../assets/icons/", import.meta.url));
mkdirSync(ART, { recursive: true });

interface Recorte { data: Buffer; w: number; h: number; box: { left: number; top: number; width: number; height: number } }

/** Verde puro vira transparente; borda misturada perde só a parte verde. */
async function semVerde(file: string): Promise<Recorte> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const verde = Math.max(0, g - Math.max(r, b)) / 255;
    let a = 1 - verde;
    if (a < 0.14) a = 0;
    else if (a > 0.92) a = 1;
    if (a > 0 && a < 1) {
      data[i] = Math.min(255, r / a);
      data[i + 1] = Math.max(0, Math.min(255, (g - (1 - a) * 255) / a));
      data[i + 2] = Math.min(255, b / a);
    }
    data[i + 3] = Math.round((data[i + 3] * a));
    if (data[i + 3] > 40) {
      const x = p % w, y = (p - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { data, w, h, box: { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 } };
}
const abrir = (r: Recorte, box = r.box) => sharp(r.data, { raw: { width: r.w, height: r.h, channels: 4 } }).extract(box);

const files = readdirSync(bruta).filter((f) => f.endsWith(".png"));
const nome = (f: string) => f.slice(0, -4);
const de = (f: string) => path.join(bruta, f);

for (const f of files.filter((x) => x.startsWith("bg-"))) await sharp(de(f)).resize(1500, 1000, { fit: "cover" }).webp({ quality: 80 }).toFile(`${ART}${nome(f)}.webp`);

const molduras = await Promise.all(files.filter((x) => x.startsWith("moldura-")).map(async (f) => ({ f, r: await semVerde(de(f)) })));
if (molduras.length) {
  const l = Math.min(...molduras.map((m) => m.r.box.left)), t = Math.min(...molduras.map((m) => m.r.box.top));
  const box = { left: l, top: t, width: Math.max(...molduras.map((m) => m.r.box.left + m.r.box.width)) - l, height: Math.max(...molduras.map((m) => m.r.box.top + m.r.box.height)) - t };
  for (const m of molduras) await abrir(m.r, box).resize(480, 720, { fit: "fill" }).webp({ quality: 88 }).toFile(`${ART}${nome(m.f)}.webp`);
}
for (const f of files.filter((x) => /^(pose-|carta-|podio|emblema-)/.test(x))) {
  const img = abrir(await semVerde(de(f)));
  await (f.startsWith("carta-") ? img.resize(480, 720, { fit: "fill" }) : img.resize(900, 900, { fit: "inside" })).webp({ quality: 86 }).toFile(`${ART}${nome(f)}.webp`);
}
// poses deitadas: versão em pé para a carta (corta o lado sem ação e clareia, senão some no fundo)
for (const [f, corte] of [["pose-defesa.png", 0.17], ["pose-reflexo.png", 0.3]] as const) {
  if (!files.includes(f)) continue;
  const r = await semVerde(de(f));
  const tira = Math.round(r.box.width * corte);
  const img = await abrir(r, { ...r.box, left: r.box.left + tira, width: r.box.width - tira }).modulate({ brightness: 1.35 }).png().toBuffer();
  const m = await sharp(img).metadata();
  const alto = Math.round(m.width! * 1.29);
  const cima = Math.max(0, Math.round((alto - m.height!) * (f.includes("defesa") ? 0.72 : 0.5)));
  await sharp(img).extend({ top: cima, bottom: Math.max(0, alto - m.height! - cima), background: { r: 0, g: 0, b: 0, alpha: 0 } }).resize({ width: 600 }).webp({ quality: 86 }).toFile(`${ART}${nome(f)}-carta.webp`);
}
let novos = 0;
for (const f of files.filter((x) => !/^(bg-|moldura-|pose-|carta-|podio|emblema-)/.test(x))) {
  if (existsSync(ICONS + f)) continue;
  const miolo = await abrir(await semVerde(de(f))).resize(480, 480, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(miolo).extend({ top: 16, bottom: 16, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toFile(ICONS + f);
  novos++;
}
console.log(`${files.length} brutas · ${novos} ícones novos`);
