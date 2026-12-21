// Peças comuns do trailer: tela, imagens, letreiro fatiado e 3D avulso.
import * as THREE from "three";
import { W, H, K, clamp, lerp, p, ease, novo, carrega, cobre, silhueta } from "./motor.js";

export const RAIZ = "/@fs/D:/Mudado-do-C/Desktop/ego-v2/";
const Q = RAIZ + "output/_tmp/rascunho-giro/giro2/q/";
export const D0 = 7.5, BAR = 1.3846, b = (k: number) => D0 + k * BAR, FIM = b(43) + 5.2;
export type Pos = Record<string, unknown>;
export const I: Record<string, HTMLImageElement> = {};
export const pega = async (n: string, src: string) => { const i = (await carrega(src)) as any; if (!i) throw new Error("falta " + src); await i.decode().catch(() => {}); I[n] = i; };
export const g: CanvasRenderingContext2D = novo();
export const limpa = (cor = "#03050d") => { g.setTransform(K, 0, 0, K, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none"; g.fillStyle = cor; g.fillRect(0, 0, W, H); };
export const cheio = (c: CanvasImageSource) => g.drawImage(c, 0, 0, W, H);
export const sombra = (a: number, y0 = 0.5) => { const q = g.createLinearGradient(0, H * y0, 0, H); q.addColorStop(0, "rgba(3,5,13,0)"); q.addColorStop(1, `rgba(3,5,13,${a})`); g.fillStyle = q; g.fillRect(0, 0, W, H); };

// quadros já prontos das animações das linhagens (24 por segundo)
const qs = new Map<string, HTMLImageElement>();
export async function quadroDe(k: string, f: number) {
  const n = `${k}/${String(Math.max(0, Math.round(f))).padStart(3, "0")}`;
  let i = qs.get(n);
  if (!i) {
    i = (await carrega(Q + n + ".png")) as any;
    if (!i) throw new Error("falta " + n);
    await i!.decode();
    qs.set(n, i!);
    if (qs.size > 40) qs.delete(qs.keys().next().value!);
  }
  return i!;
}
export const mostraQuadro = (im: HTMLImageElement, z: number) => cobre(g, im, { z });

// ---------- letreiro: três lâminas que chegam de lados opostos e encaixam tortas ----------
export const BRANCO = ["#ffffff", "#ffffff", "#b9ccff"], OURO = ["#fffbe6", "#ffd75e", "#e09a12"], CIANO = ["#ffffff", "#8ff1ff", "#1fb6e8"];
const txts = new Map<string, HTMLCanvasElement>();
const medida = novo(8, 8) as CanvasRenderingContext2D;
function forma(txt: string, tam: number, cores: string[]) {
  const k = txt + tam + cores;
  if (txts.has(k)) return txts.get(k)!;
  medida.font = `${tam}px Dela`;
  const w = medida.measureText(txt).width, pad = tam * 0.35, c = document.createElement("canvas");
  c.width = Math.ceil((w + pad * 2) * K);
  c.height = Math.ceil(tam * 1.7 * K);
  const x = c.getContext("2d")!;
  x.scale(K, K);
  x.font = `${tam}px Dela`;
  x.lineJoin = "miter";
  x.miterLimit = 3;
  x.lineWidth = tam * 0.13;
  x.strokeStyle = "#050818";
  x.strokeText(txt, pad, tam * 1.2);
  const gr = x.createLinearGradient(0, tam * 0.35, 0, tam * 1.2);
  cores.forEach((y, i) => gr.addColorStop(i / (cores.length - 1), y));
  x.fillStyle = gr;
  x.fillText(txt, pad, tam * 1.2);
  txts.set(k, c);
  return c;
}
const tintas = new Map<HTMLCanvasElement, Record<string, HTMLCanvasElement>>();
const tinta = (c: HTMLCanvasElement, cor: string) => { const r = tintas.get(c) ?? {}; tintas.set(c, r); return (r[cor] ??= silhueta(c, cor)); };
const bg = document.createElement("canvas");
function reflexo(c: HTMLCanvasElement, l: number) {
  bg.width = c.width;
  bg.height = c.height;
  const x = bg.getContext("2d")!, xx = lerp(-200, c.width + 200, l), q = x.createLinearGradient(xx - 160, 0, xx + 160, 90);
  q.addColorStop(0, "rgba(255,255,255,0)");
  q.addColorStop(0.5, "#9fe8ff");
  q.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = q;
  x.fillRect(0, 0, bg.width, bg.height);
  x.globalCompositeOperation = "destination-in";
  x.drawImage(c, 0, 0);
  return bg;
}
export function titulo(t: number, txt: string, o: { x?: number; y: number; tam: number; cores?: string[]; fim?: number; lado?: number; larg?: number }) {
  if (t < 0 || (o.fim !== undefined && t > o.fim + 0.22)) return;
  let tam = o.tam;
  medida.font = `${tam}px Dela`;
  const lw = medida.measureText(txt).width, max = o.larg ?? 1180;
  if (lw > max) tam *= max / lw;
  tam = Math.round(tam);
  const c = forma(txt, tam, o.cores ?? BRANCO), w = c.width / K, h = c.height / K, s = o.lado ?? 1;
  const x = (o.x ?? W / 2) - w / 2, y = o.y - tam * 1.2, sai = o.fim === undefined ? 0 : ease.in(p(t, o.fim, o.fim + 0.2)), vivo = 1 + t * 0.012;
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.transform(1, 0, -0.1, 1, 0, 0);
  g.scale(vivo, vivo);
  g.translate(-w / 2, -h / 2);
  const cortes = [-0.2, 0.46, 0.63, 1.3], inc = tam * 0.14;
  for (let i = 0; i < 3; i++) {
    const e = ease.outExpo(p(t, i * 0.035, 0.34 + i * 0.035));
    if (e <= 0) continue;
    const dir = (i % 2 ? -1 : 1) * s, dx = (1 - e) * dir * 1100 - sai * dir * 1500 + [0, -0.035, 0.03][i] * tam * e;
    const y0 = h * cortes[i], y1 = h * cortes[i + 1];
    const clip = () => { g.beginPath(); g.moveTo(-60, y0 + inc); g.lineTo(w + 60, y0 - inc); g.lineTo(w + 60, y1 - inc - 1.5); g.lineTo(-60, y1 + inc - 1.5); g.closePath(); g.clip(); };
    const vel = (1 - e) * 60 + sai * 60;
    if (vel > 1)
      for (const [cor, d] of [["#22d3ee", -1], ["#ff4d5e", 1]] as const) {
        g.save();
        g.translate(dx + d * vel, 0);
        clip();
        g.globalAlpha = 0.55;
        g.globalCompositeOperation = "lighter";
        g.drawImage(tinta(c, cor), 0, 0, w, h);
        g.restore();
      }
    g.save();
    g.translate(dx, 0);
    clip();
    g.drawImage(c, 0, 0, w, h);
    const l = p(t, 0.5, 1.0);
    if (l > 0 && l < 1) { g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.5 * Math.sin(l * Math.PI); g.drawImage(reflexo(c, l), 0, 0, w, h); }
    g.restore();
  }
  g.restore();
}

// ---------- 3D avulso (cartas, árvore, telas) ----------
export const tx = (i: CanvasImageSource) => { const t = new THREE.Texture(i as any); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const basico = (o: THREE.MeshBasicMaterialParameters) => { const m = new THREE.MeshBasicMaterial(o); m.toneMapped = false; return m; };
const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 400);
export const mira = (de: THREE.Vector3, o: THREE.Vector3, fov = 45, giro = 0) => { cam.fov = fov; cam.up.set(Math.sin(giro), Math.cos(giro), 0); cam.position.copy(de); cam.lookAt(o); cam.updateProjectionMatrix(); return cam; };
export const FORA = new THREE.Color("#02040c");
let hl: THREE.Texture | null = null;
export function halo() {
  if (hl) return hl;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!, q = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  q.addColorStop(0, "#fff");
  q.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = q;
  x.fillRect(0, 0, 128, 128);
  return (hl = tx(c));
}
export const batida = (t: number, f = 8) => (t < 0 ? 0 : Math.exp(-t * f));
export { clamp };
