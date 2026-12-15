// Prepara a segunda leva de arte do Codex. Uso (de apps/bot): node --import tsx scripts/recortar-cartas.ts <pasta>
//   <pasta>/cartas/<linhagem>.png  → assets/art/carta-<linhagem>.webp (recorte da janela da moldura)
//   <pasta>/escudos/<escola>.png   → assets/icons/escola-<escola>.png (fundo magenta #FF00FF removido; SOBRESCREVE)
//   <pasta>/banners/<nome>.png     → assets/art/banner-<nome>.webp
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const raiz = process.argv[2];
if (!raiz) throw new Error("Diga a pasta da arte bruta.");
const ART = fileURLToPath(new URL("../assets/art/", import.meta.url));
const ICONS = fileURLToPath(new URL("../../../assets/icons/", import.meta.url));
const lista = (d: string) => (existsSync(`${raiz}/${d}`) ? readdirSync(`${raiz}/${d}`).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)) : []);

// janela da moldura: 90% da largura por 75% da altura de uma carta 2:3
const CW = 640, CH = Math.round((CW / 0.9) * 1.5 * 0.75), K = 46;
const mascara = Buffer.from(`<svg width="${CW}" height="${CH}" xmlns="http://www.w3.org/2000/svg"><path d="M${K},0 L${CW - K},0 L${CW},${K} L${CW},${CH} L0,${CH} L0,${K} Z" fill="#fff"/></svg>`);
for (const id of lista("cartas")) {
  const img = await sharp(`${raiz}/cartas/${id}.png`).resize(CW, CH, { fit: "cover", position: "top" }).ensureAlpha().png().toBuffer();
  await sharp(img).composite([{ input: mascara, blend: "dest-in" }]).webp({ quality: 84 }).toFile(`${ART}carta-${id}.webp`);
}

for (const id of lista("escudos")) {
  const { data, info } = await sharp(`${raiz}/escudos/${id}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  // só o magenta ligado à borda é fundo: carmim e vinho de dentro do escudo ficam
  const fundo = new Uint8Array(w * h);
  const fila: number[] = [];
  const entra = (p: number) => {
    if (fundo[p]) return;
    const r = data[p * 4], g = data[p * 4 + 1], b = data[p * 4 + 2];
    if (r > 150 && b > 150 && g < 120 && Math.abs(r - b) < 90) { fundo[p] = 1; fila.push(p); }
  };
  for (let x = 0; x < w; x++) { entra(x); entra((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { entra(y * w); entra(y * w + w - 1); }
  while (fila.length) {
    const p = fila.pop()!, x = p % w;
    if (x) entra(p - 1);
    if (x < w - 1) entra(p + 1);
    if (p >= w) entra(p - w);
    if (p < w * (h - 1)) entra(p + w);
  }
  // franja: até 3 px do fundo, tira a mistura de magenta
  let perto = fundo.slice();
  for (let n = 0; n < 3; n++) {
    const prox = perto.slice();
    for (let p = w; p < w * (h - 1); p++) if (!perto[p] && (perto[p - 1] || perto[p + 1] || perto[p - w] || perto[p + w])) prox[p] = 1;
    perto = prox;
  }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (fundo[p]) { data[i + 3] = 0; continue; }
    if (!perto[p]) continue;
    const mag = Math.max(0, Math.min(data[i], data[i + 2]) - data[i + 1]) / 255;
    const a = Math.max(0.02, 1 - mag);
    data[i] = Math.max(0, Math.min(255, (data[i] - 255 * mag) / a));
    data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] - 255 * mag) / a));
    data[i + 1] = Math.min(255, data[i + 1] / a);
    data[i + 3] = Math.round(255 * a);
  }
  const solto = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const miolo = await sharp(solto).trim({ threshold: 20 }).resize(492, 492, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(miolo).extend({ top: 10, bottom: 10, left: 10, right: 10, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toFile(`${ICONS}escola-${id}.png`);
}

for (const id of lista("banners")) await sharp(`${raiz}/banners/${id}.png`).resize(1500, 1000, { fit: "cover" }).webp({ quality: 84 }).toFile(`${ART}banner-${id}.webp`);
console.log(`${lista("cartas").length} cartas · ${lista("escudos").length} escudos · ${lista("banners").length} banners`);
