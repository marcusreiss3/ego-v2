// Recorta os emojis gerados: tudo que o contorno escuro nao cerca vira transparente.
// uso, da raiz do projeto: node recortar.cjs <pasta-origem> <pasta-destino> [chave ...]
const sharp = require(require.resolve("sharp", { paths: [process.cwd()] }));
const fs = require("fs");
const path = require("path");

const [, , ORIG, DEST, ...SO] = process.argv;
const SAIDA = 512;
const MARGEM = 0.06; // 6% de respiro em cada lado

async function recortar(arq, destino) {
  const { data, info } = await sharp(arq).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const a = (i) => data[i * 4 + 3];
  // Alfa real: a moldura de 1 px da imagem e quase toda transparente.
  let bordaT = 0, borda = 0;
  for (let x = 0; x < W; x++) for (const y of [0, H - 1]) { borda++; if (a(y * W + x) < 20) bordaT++; }
  for (let y = 0; y < H; y++) for (const x of [0, W - 1]) { borda++; if (a(y * W + x) < 20) bordaT++; }
  const alfaReal = bordaT / borda > 0.9;
  const lum = (i) => 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  // Barreira: o contorno de tinta (escuro e visivel).
  const barreira = new Uint8Array(N);
  // Tambem e barreira o que tem cor de verdade: a sobra de xadrez e sempre cinza/branca sem cor.
  const sat = (i) => { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; const mx = Math.max(r, g, b); return mx ? (mx - Math.min(r, g, b)) / mx : 0; };
  for (let i = 0; i < N; i++) if (a(i) > 90 && (lum(i) < 95 || sat(i) > 0.12)) barreira[i] = 1;

  // Engrossa o contorno (so para o flood) para fechar falhas pequenas do traco.
  const R = Math.max(3, Math.round(W / 300));
  const grossa = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!barreira[y * W + x]) continue;
    for (let dy = -R; dy <= R; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue;
      for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx < 0 || xx >= W || dx * dx + dy * dy > R * R) continue; grossa[yy * W + xx] = 1; } }
  }
  // 1) Flood a partir da borda por tudo que nao e contorno: isso e fundo.
  const fundo = new Uint8Array(N);
  const fila = new Int32Array(N);
  let ini = 0, fim = 0;
  let bar = grossa;
  const empurra = (i) => { if (!fundo[i] && !bar[i]) { fundo[i] = 1; fila[fim++] = i; } };
  for (let x = 0; x < W; x++) { empurra(x); empurra((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { empurra(y * W); empurra(y * W + W - 1); }
  while (ini < fim) {
    const i = fila[ini++], x = i % W, y = (i / W) | 0;
    if (x > 0) empurra(i - 1);
    if (x < W - 1) empurra(i + 1);
    if (y > 0) empurra(i - W);
    if (y < H - 1) empurra(i + W);
  }
  // Devolve ao fundo a faixa de R px que a barreira grossa escondeu (sem atravessar o traco real).
  bar = barreira;
  for (let passo = 0; passo < R; passo++) {
    const novos = [];
    for (let i = 0; i < N; i++) {
      if (fundo[i] || barreira[i]) continue;
      const x = i % W, y = (i / W) | 0;
      if ((x > 0 && fundo[i - 1]) || (x < W - 1 && fundo[i + 1]) || (y > 0 && fundo[i - W]) || (y < H - 1 && fundo[i + W])) novos.push(i);
    }
    for (const i of novos) fundo[i] = 1;
  }
  // Buracos por dentro do objeto (entre colunas, dentro de argolas): areas fechadas pelo traco
  // que sao so xadrez cinza ou transparencia viram fundo tambem.
  const regiao = new Int32Array(N).fill(-1);
  let nreg = 0;
  for (let s0 = 0; s0 < N; s0++) {
    if (fundo[s0] || barreira[s0] || regiao[s0] !== -1) continue;
    const membros = []; ini = 0; fim = 0; fila[fim++] = s0; regiao[s0] = nreg;
    while (ini < fim) {
      const i = fila[ini++]; membros.push(i); const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1])
        if (j >= 0 && regiao[j] === -1 && !fundo[j] && !barreira[j]) { regiao[j] = nreg; fila[fim++] = j; }
    }
    nreg++;
    // Xadrez desenhado = cinza neutro em dois tons (claro e branco), ambos presentes.
    let transp = 0, claro = 0, branco = 0, opacos = 0;
    for (const i of membros) {
      if (a(i) < 20) { transp++; continue; }
      opacos++;
      if (sat(i) > 0.05) continue;
      const L = lum(i);
      if (L >= 240) branco++; else if (L >= 175) claro++;
    }
    const n = membros.length;
    // Imagem que ja veio com alfa de verdade nao tem xadrez pintado: o branco/cinza fechado pelo traco e dente, olho ou roupa (15/11/2026: apagava dentes e olhos).
    const xadrez = !alfaReal && opacos > 0 && claro / opacos > 0.15 && branco / opacos > 0.15 && (claro + branco) / opacos > 0.8;
    const vazio = n > N * 0.0005 && (transp / n > 0.6 || xadrez);
    if (vazio) for (const i of membros) fundo[i] = 1;
  }
  for (let i = 0; i < N; i++) if (fundo[i]) data[i * 4 + 3] = 0;

  // 2) Remove pedacinhos soltos (sobras de xadrez/ruido): componentes pequenos.
  const visto = new Int32Array(N).fill(-1);
  const comps = [];
  for (let s = 0; s < N; s++) {
    if (a(s) <= 20 || visto[s] !== -1) continue;
    const id = comps.length; let tam = 0; ini = 0; fim = 0;
    fila[fim++] = s; visto[s] = id;
    const membros = [];
    while (ini < fim) {
      const i = fila[ini++]; tam++; membros.push(i);
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j >= 0 && visto[j] === -1 && a(j) > 20) { visto[j] = id; fila[fim++] = j; }
      }
    }
    comps.push({ tam, membros });
  }
  const minimo = N * 0.0004; // ~630 px num quadro de 1254
  for (const c of comps) if (c.tam < minimo) for (const i of c.membros) data[i * 4 + 3] = 0;

  // 3) Enquadra: corta no objeto e centraliza com a mesma margem em todos.
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < N; i++) if (a(i) > 20) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const larg = x1 - x0 + 1, alt = y1 - y0 + 1;
  const util = Math.round(SAIDA * (1 - 2 * MARGEM));
  const obj = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: x0, top: y0, width: larg, height: alt })
    .resize(util, util, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png().toBuffer();
  const pad = Math.round((SAIDA - util) / 2);
  await sharp({ create: { width: SAIDA, height: SAIDA, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: obj, left: pad, top: pad }]).png({ compressionLevel: 9 }).toFile(destino);
}

(async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const arqs = fs.readdirSync(ORIG).filter((f) => f.endsWith(".png") && fs.statSync(path.join(ORIG, f)).size > 1000)
    .filter((f) => !SO.length || SO.includes(f.replace(".png", "")));
  for (const f of arqs) await recortar(path.join(ORIG, f), path.join(DEST, f));
  console.log(ORIG, "->", arqs.length);
})();
