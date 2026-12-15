// Junta as folhas de torcedores do Codex num atlas só: client/public/arenas/torcida.webp (12 colunas × 2 linhas;
// linha de baixo = assistindo, linha de cima = comemorando). Cada folha traz 6 pessoas em fundo verde #00FF00:
// a1/b1 assistindo e a2/b2 as mesmas pessoas comemorando, na mesma escala.
// Uso (de apps/activity): node --import tsx scripts/montar-torcida.ts <pasta-bruta>
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const bruta = process.argv[2];
if (!bruta) throw new Error("Diga a pasta das folhas.");
const OUT = fileURLToPath(new URL("../client/public/arenas/torcida.webp", import.meta.url));
const CW = 160, CH = 256, N = 6;

interface Pessoa { png: Buffer; w: number; h: number }

async function folha(nome: string): Promise<Pessoa[]> {
  const { data, info } = await sharp(`${bruta}/${nome}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    let a = 1 - Math.max(0, g - Math.max(r, b)) / 255;
    a = a < 0.45 ? 0 : a > 0.9 ? 1 : a;
    if (a > 0) data[i + 1] = Math.min(g, Math.max(r, b) + 6);
    data[i + 3] = Math.round(a * 255);
  }
  // Vizinhos às vezes se encostam nos braços, mas as pernas ficam sempre afastadas: cada pessoa nasce no trecho das
  // pernas (perto do pé do recorte) e cresce pelos pixels ligados; quem se encosta é dividido no ponto de contato.
  const cheio = (p: number) => data[p * 4 + 3] >= 40;
  const vizinhos = (p: number) => [p % w > 0 ? p - 1 : -1, p % w < w - 1 ? p + 1 : -1, p - w, p + w].filter((q) => q >= 0 && q < w * h);
  let base = h - 1;
  const ocupada = (y: number) => { let n = 0; for (let x = 0; x < w; x++) if (cheio(y * w + x)) n++; return n; };
  while (base > 0 && ocupada(base) < w * 0.2) base--;
  base -= 6;
  const dono = new Int32Array(w * h);
  const ids: number[] = [];
  let onda: number[] = [];
  for (let x = 0, ultimo = -99; x < w; x++) {
    const p = base * w + x;
    if (!cheio(p)) continue;
    if (x - ultimo > 24) ids.push(ids.length + 1);
    ultimo = x;
    dono[p] = ids.length;
    onda.push(p);
  }
  if (ids.length !== N) throw new Error(`${nome}: achei ${ids.length} pessoas, esperava ${N}`);
  while (onda.length) {
    const nova: number[] = [];
    for (const p of onda) for (const q of vizinhos(p)) if (cheio(q) && !dono[q]) { dono[q] = dono[p]; nova.push(q); }
    onda = nova;
  }
  const pessoas = ids.map((id) => ({ id, x0: w, x1: 0, y0: h, y1: 0 }));
  for (let p = 0; p < w * h; p++) {
    const m = pessoas[ids.indexOf(dono[p])];
    if (!m) continue;
    const x = p % w, y = (p - x) / w;
    m.x0 = Math.min(m.x0, x); m.x1 = Math.max(m.x1, x); m.y0 = Math.min(m.y0, y); m.y1 = Math.max(m.y1, y);
  }
  pessoas.sort((a, b) => a.x0 - b.x0);
  return Promise.all(pessoas.map(async (m) => {
    const cw = m.x1 - m.x0 + 1, ch = m.y1 - m.y0 + 1, out = Buffer.alloc(cw * ch * 4);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const p = (m.y0 + y) * w + m.x0 + x;
      if (dono[p] === m.id) data.copy(out, (y * cw + x) * 4, p * 4, p * 4 + 4);
    }
    return { png: await sharp(out, { raw: { width: cw, height: ch, channels: 4 } }).png().toBuffer(), w: cw, h: ch };
  }));
}

const [a1, b1, a2, b2] = await Promise.all(["a1", "b1", "a2", "b2"].map(folha));
const pares = [...a1.map((p, i) => [p, a2[i]] as const), ...b1.map((p, i) => [p, b2[i]] as const)];
const partes: sharp.OverlayOptions[] = [];
for (const [i, [quieto, festa]] of pares.entries()) {
  // a mesma escala nas duas poses: cabe a comemoração (braços para cima) na altura e na largura da célula
  const k = Math.min((CH - 6) / Math.max(festa.h, quieto.h), (CW - 6) / Math.max(festa.w, quieto.w));
  for (const [linha, p] of [[1, quieto], [0, festa]] as const) {
    const w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k));
    partes.push({ input: await sharp(p.png).resize(w, h, { fit: "fill" }).png().toBuffer(), left: i * CW + Math.round((CW - w) / 2), top: (linha + 1) * CH - h });
  }
}
const info = await sharp({ create: { width: CW * N * 2, height: CH * 2, channels: 4, background: { r: 20, g: 20, b: 30, alpha: 0 } } }).composite(partes).webp({ quality: 84, alphaQuality: 90 }).toFile(OUT);
console.log(`torcida.webp ${info.width}×${info.height} ${(info.size / 1024).toFixed(0)} KB`);
