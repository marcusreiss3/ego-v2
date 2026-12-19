// Animação da espera do giro (assets/art/giro.gif): três cartas virando com a cor das raridades passando por trás.
// Uso (de apps/bot): node --import tsx scripts/giro-animado.ts
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { COR, ESCALA, RAR, Tela } from "../src/art/kit";

const W = 800, H = 360, FRAMES = 20;
const cores = ["comum", "rara", "epica", "lendaria", "mitica"].map((r) => RAR[r]);
const frames: Buffer[] = [];
for (let f = 0; f < FRAMES; f++) {
  const t = new Tela(W, H, COR.ouro).cenario("bg-giro", { escuro: 0.35 });
  for (let k = 0; k < 3; k++) {
    const fase = (f / FRAMES + k / 3) % 1;
    const larg = Math.abs(Math.cos(fase * Math.PI * 2));
    const w = Math.max(10, Math.round(164 * larg)), h = 246;
    const cx = 190 + k * 210, y = 57 + Math.sin(fase * Math.PI * 2) * 8;
    const cor = cores[Math.floor(fase * 5) % 5];
    t.svg(`<defs><radialGradient id="r${k}"><stop offset="0" stop-color="${cor}" stop-opacity="0.75"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${cx}" cy="180" rx="150" ry="170" fill="url(#r${k})"/>`);
    const verso = await sharp(fileURLToPath(new URL("../assets/art/carta-verso.webp", import.meta.url))).resize(Math.round(w * ESCALA), Math.round(h * ESCALA), { fit: "fill" }).modulate({ brightness: 0.6 + larg * 0.45 }).png().toBuffer();
    t.buf(verso, cx - w / 2, y);
  }
  frames.push(await sharp((await t.render())[0]).flatten({ background: "#313338" }).resize(640).png().toBuffer());
}
const out = fileURLToPath(new URL("../assets/art/giro.gif", import.meta.url));
const info = await sharp(frames, { join: { animated: true } }).gif({ delay: Array(FRAMES).fill(70), loop: 0, colours: 96, dither: 0.4, interFrameMaxError: 6 }).toFile(out);
console.log(`giro.gif ${(info.size / 1024).toFixed(0)} KB`);
