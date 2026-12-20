// Corta os assets do HUD da partida (placas e pictogramas feitos pelo Codex) em arquivos separados para a Activity.
// Lê output/hud/fonte (placas em fundo magenta, folhas de pictogramas 3x2 em fundo preto) e escreve client/public/hud.
// Uso: corepack pnpm --filter @ego/activity hud
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const src = fileURLToPath(new URL("../../../output/hud/fonte", import.meta.url));
const out = fileURLToPath(new URL("../client/public/hud", import.meta.url));
mkdirSync(out, { recursive: true });

/** Folhas de pictogramas, na ordem das células. */
const FOLHAS: Record<string, string[]> = {
  g1: ["passe", "chute", "drible", "proteger", "cruzamento", "tecnica"],
  g2: ["desarme", "marcar", "pedir", "ficar", "repor", "comandar"],
  g3: ["ler", "corrida", "apoio", "reacao", "fluxo", "despertar"],
  g4: ["alto", "espaco", "confirmar", "fechar", "recentrar", "tempo"],
  g5: ["corte", "finta", "caneta", "chapeu", "arrancada", "giro"],
};
/** Placas: arquivo → nomes das peças (de cima para baixo ou da esquerda para a direita) e a largura final. */
const PLACAS: Record<string, { pecas: string[]; lado?: "x" | "y"; w: number }> = {
  "p-placar": { pecas: ["placar"], w: 900 },
  "p-botao": { pecas: ["botao", "botao-on"], lado: "x", w: 260 },
  "p-mini": { pecas: ["mini", "mini-on"], lado: "y", w: 420 },
  "p-confirmar": { pecas: ["confirmar"], w: 460 },
  "p-jogador": { pecas: ["jogador"], w: 640 },
};

type Raw = { data: Buffer; width: number; height: number };
const ler = async (f: string): Promise<Raw> => {
  const { data, info } = await sharp(join(src, `${f}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

/** Área ocupada dentro de um retângulo. Linha ou coluna com menos de 6 px opacos é sujeira da imagem e não conta. */
function caixa(r: Raw, x0: number, y0: number, x1: number, y1: number) {
  const col = new Array<number>(x1 - x0).fill(0), lin = new Array<number>(y1 - y0).fill(0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (r.data[(y * r.width + x) * 4 + 3] > 40) { col[x - x0]++; lin[y - y0]++; }
  const faixa = (a: number[]) => [a.findIndex((n) => n >= 6), a.length - 1 - [...a].reverse().findIndex((n) => n >= 6)];
  const [a, c] = faixa(col), [b, d] = faixa(lin);
  return { left: x0 + a, top: y0 + b, width: c - a + 1, height: d - b + 1 };
}

const pronta = (r: Raw) => sharp(r.data, { raw: { width: r.width, height: r.height, channels: 4 } });

for (const [folha, nomes] of Object.entries(FOLHAS)) {
  const r = await ler(folha);
  // fundo preto vira transparência: o canal mais claro é o alfa, e a cor volta ao tom cheio
  for (let i = 0; i < r.data.length; i += 4) {
    const m = Math.max(r.data[i], r.data[i + 1], r.data[i + 2]);
    const alfa = m < 24 ? 0 : m;
    for (let k = 0; k < 3; k++) r.data[i + k] = m ? Math.min(255, Math.round((r.data[i + k] * 255) / m)) : 0;
    r.data[i + 3] = alfa;
  }
  const cw = Math.floor(r.width / 3), ch = Math.floor(r.height / 2);
  for (const [n, nome] of nomes.entries()) {
    const x = (n % 3) * cw, y = Math.floor(n / 3) * ch;
    const b = caixa(r, x, y, x + cw, y + ch);
    await pronta(r).extract(b).resize(184, 184, { fit: "contain", background: "#0000" }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: "#0000" }).webp({ quality: 92, alphaQuality: 100 }).toFile(join(out, `i-${nome}.webp`));
  }
}

for (const [arq, { pecas, lado, w }] of Object.entries(PLACAS)) {
  const r = await ler(arq);
  // magenta vira transparência; na borda, tira o magenta que sobrou na cor
  for (let i = 0; i < r.data.length; i += 4) {
    const [R, G, B] = [r.data[i], r.data[i + 1], r.data[i + 2]];
    const mag = Math.max(0, Math.min(R, B) - G) / 255;
    if (R > 90 && mag > 0.12 && R > G * 1.35) {
      const alfa = Math.max(0, 1 - mag * 1.08);
      r.data[i + 3] = Math.round(alfa * 255);
      const g = Math.min(255, G / Math.max(0.15, alfa));
      r.data[i] = Math.round(g * 0.75);
      r.data[i + 1] = Math.round(g * 0.85);
      r.data[i + 2] = Math.round(Math.min(255, g * 1.2));
    }
  }
  // peças na mesma folha: separa na metade
  const n = pecas.length;
  for (const [k, nome] of pecas.entries()) {
    const x0 = lado === "x" ? Math.floor((r.width * k) / n) : 0, x1 = lado === "x" ? Math.floor((r.width * (k + 1)) / n) : r.width;
    const y0 = lado === "y" ? Math.floor((r.height * k) / n) : 0, y1 = lado === "y" ? Math.floor((r.height * (k + 1)) / n) : r.height;
    const info = await pronta(r).extract(caixa(r, x0, y0, x1, y1)).resize(w).webp({ quality: 92, alphaQuality: 100 }).toFile(join(out, `${nome}.webp`));
    console.log(nome, `${info.width}x${info.height}`);
  }
}
console.log(`HUD em ${out}`);
