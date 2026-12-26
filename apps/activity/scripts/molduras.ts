// Encaixa as artes de moldura de perfil feitas pelo Codex: client/public/molduras/<id>.webp. Este script não desenha
// nada, só recorta e posiciona. Uso (de apps/activity): npm run molduras
//
// Lê output/molduras/<id>.png (raiz do projeto; pedido em docs/codex/pedido-molduras.md): moldura com fundo e miolo em
// magenta #FF00FF ou transparentes. Acha a abertura da foto e leva para a geometria única de site/moldura.ts
// (520 x 640, com a foto 4:5 em x 60, y 70, 400 x 500). Depois, ligue `arte: true` no item em content/premium.ts.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { MOLDURA_GEO as G } from "../client/site/moldura";

const ESC = 2;
const saida = fileURLToPath(new URL("../client/public/molduras/", import.meta.url));
const entrada = fileURLToPath(new URL("../../../output/molduras/", import.meta.url));

/** Arte vinda do Codex: tira o magenta, acha a abertura a partir do centro e encaixa. */
async function encaixar(arq: string) {
  const { data, info } = await sharp(arq).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  for (let i = 0; i < W * H * 4; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    // quanto de magenta puro há no pixel; o violeta da arte tem vermelho bem abaixo do azul e não entra
    const m = Math.min(r, b) - g;
    if (m > 150 && Math.abs(r - b) < 60) {
      const k = Math.min(1, (m - 150) / 70);
      data[i + 3] = Math.round(data[i + 3] * (1 - k));
      data[i] = Math.min(r, g + 60);
      data[i + 2] = Math.min(b, g + 60);
    }
  }
  const vazio = (p: number) => data[p * 4 + 3] < 40;
  const meio = (H >> 1) * W + (W >> 1);
  if (!vazio(meio)) throw new Error("o centro não está vazio: a abertura da foto precisa ser magenta ou transparente");
  const visto = new Uint8Array(W * H), fila = [meio];
  visto[meio] = 1;
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  while (fila.length) {
    const p = fila.pop()!, x = p % W, y = (p / W) | 0;
    if (!x || !y || x === W - 1 || y === H - 1) throw new Error("a abertura vaza para o fundo: há uma falha na moldura");
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    for (const q of [p - 1, p + 1, p - W, p + W]) if (!visto[q] && vazio(q)) { visto[q] = 1; fila.push(q); }
  }
  const kx = (G.fw * ESC) / (x1 - x0 + 1), ky = (G.fh * ESC) / (y1 - y0 + 1);
  if (Math.abs(kx / ky - 1) > 0.12) throw new Error(`a abertura não é 4:5 (${x1 - x0 + 1} x ${y1 - y0 + 1})`);
  return posicionar(await sharp(data, { raw: { width: W, height: H, channels: 4 } }).resize(Math.round(W * kx), Math.round(H * ky), { fit: "fill", kernel: "lanczos3" }).png().toBuffer(), x0 * kx, y0 * ky);
}

/** Corta a imagem para a abertura cair no lugar da foto. */
async function posicionar(img: Buffer, ax: number, ay: number) {
  const m = 400;
  const folga = await sharp(img).extend({ top: m, left: m, bottom: m, right: m, background: "#0000" }).png().toBuffer();
  const left = m + Math.round(ax - G.x * ESC), top = m + Math.round(ay - G.y * ESC);
  const t = await sharp(folga).trim({ background: "#0000", threshold: 1 }).toBuffer({ resolveWithObject: true });
  const tx = -(t.info.trimOffsetLeft ?? 0), ty = -(t.info.trimOffsetTop ?? 0);
  const sobra = Math.max(left - tx, top - ty, tx + t.info.width - left - G.w * ESC, ty + t.info.height - top - G.h * ESC);
  if (sobra > 6) console.warn(`  aviso: ${Math.round(sobra)} px da arte passam da área e foram cortados`);
  return sharp(folga).extract({ left, top, width: G.w * ESC, height: G.h * ESC }).png().toBuffer();
}

// o cartão do /perfil no Discord usa a mesma arte
const saidaBot = fileURLToPath(new URL("../../bot/assets/art/perfil/", import.meta.url));
mkdirSync(saida, { recursive: true });
mkdirSync(saidaBot, { recursive: true });
const novas = existsSync(entrada) ? readdirSync(entrada).filter((f) => /^moldura-[\w-]+\.png$/.test(f)).map((f) => f.slice(0, -4)) : [];
const grava = async (id: string, arte: Buffer) => {
  const { size } = await sharp(arte).webp({ quality: 88, alphaQuality: 95 }).toFile(`${saida}${id}.webp`);
  copyFileSync(`${saida}${id}.webp`, `${saidaBot}${id}.webp`);
  console.log(`${id}: ${Math.round(size / 1024)} KB`);
};
for (const id of novas) {
  try {
    await grava(id, await encaixar(`${entrada}${id}.png`));
  } catch (e) {
    console.error(`${id}: ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
if (!novas.length) console.log(`nada em ${entrada}`);
