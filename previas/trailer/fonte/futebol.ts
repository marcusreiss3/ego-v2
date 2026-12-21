// Pontapé inicial e os lances: uma pose por meio compasso, com a arena de verdade ao fundo e o verbo atrás do jogador.
import type { Area } from "@ego/content";
import { W, H, lerp, p, ease, por, foco, velocidade, brilho, silhueta } from "./motor.js";
import { V } from "./campo";
import { CIANO, I, OURO, batida, cheio, g, limpa, sombra, titulo, type Pos } from "./base";
import { P } from "./jogo";

export async function sApito(t: number, d: number): Promise<Pos> { // bola no centro, cara a cara, o juiz apita e ela rola
  const P0 = P.copa, sai = ease.in(p(t, d - 0.42, d)), k = p(t, 0, d);
  P0.limpa();
  P0.esconde(false);
  for (const [id, x, y] of [["AG", 0, 5], ["A1", 6.1, 5], ["A2", 5, 2.2], ["A3", 5, 7.8], ["A4", 3, 5], ["BG", 14, 5], ["B1", 8.3, 5], ["B2", 10, 2.2], ["B3", 10, 7.8], ["B4", 11.5, 5]] as [string, number, number][]) P0.poe(id, x + (id === "A1" ? sai * 0.5 : 0), y);
  P0.tok("A1").setFlow(false);
  P0.bola((q) => V(lerp(0, 9, ease.in(p(q, d - 0.3, d + 0.25))), 0.3, 0), t, sai);
  limpa();
  cheio(P0.filma(40 + t, { de: V(lerp(-4.6, -3, k), lerp(0.9, 1.5, k), lerp(4.8, 3.6, k)), olha: V(0.3 + sai * 2, 0.5, 0), fov: lerp(46, 36, ease.io(k)) + sai * 16, giro: lerp(0.1, -0.03, k) }, 1));
  const e = batida(t, 7);
  return { t, flash: e * 0.7, flashCor: "#ffffff", zoom: e * 0.25 + sai * 0.3, tremor: 0.12 + e * 0.4 + sai * 0.4, brilho: 0.22, vinheta: 0.6, con: 1.06, sat: 1.1 };
}

type Lance = { campo: Area; pose: string; verbo: string; alt: number; de: [number, number]; y?: number; r?: number; cam: [number, number, number]; olha: [number, number, number]; ouro?: boolean };
export const LANCES: Lance[] = [
  { campo: "regional", pose: "velocidade", verbo: "CORRA", alt: 660, de: [-130, 70], cam: [-11, 1.2, 5], olha: [4, 2.4, -3] },
  { campo: "regional", pose: "passe-mulher", verbo: "PASSE", alt: 690, de: [110, -40], cam: [-4, 1, 7], olha: [6, 2.6, -4] },
  { campo: "bluelock", pose: "drible", verbo: "DRIBLE", alt: 680, de: [-90, 60], cam: [-9, 0.9, -4], olha: [6, 2.4, 2] },
  { campo: "bluelock", pose: "defesa-mulher", verbo: "DIVIDA", alt: 520, de: [-190, 50], y: 430, cam: [2, 0.6, 7], olha: [-2, 2, -6] },
  { campo: "liganeo", pose: "fisico", verbo: "PROTEJA", alt: 680, de: [80, -50], cam: [-7, 1, 6], olha: [5, 2.6, -3] },
  { campo: "copa", pose: "finalizacao-mulher", verbo: "CHUTE", alt: 700, de: [-140, 40], cam: [2, 0.8, 5], olha: [15, 2.2, -1], ouro: true },
  { campo: "copa", pose: "reflexo", verbo: "DEFENDA", alt: 540, de: [-230, 90], y: 350, r: -0.05, cam: [7, 1, 3.5], olha: [15.5, 2, 0] },
];
const sil: Record<string, HTMLCanvasElement> = {};
export async function sLance(t: number, d: number, i: number): Promise<Pos> {
  const o = LANCES[i], P0 = P[o.campo], im = I["po:" + o.pose], w = (o.alt * im.width) / im.height, k = p(t, 0, d), e = ease.outExpo(p(t, 0.06, 0.34)), s = Math.sign(o.de[1] - o.de[0]);
  P0.limpa();
  P0.esconde(true);
  limpa();
  g.save();
  g.filter = "blur(2.5px)";
  const a = t * 1.6 * s;
  cheio(P0.filma(60 + i * 3 + t, { de: V(o.cam[0] + a, o.cam[1], o.cam[2]), olha: V(o.olha[0] + a * 0.4, o.olha[1], o.olha[2]), fov: lerp(60, 52, k), giro: 0.06 * s }, 0.95));
  g.restore();
  g.fillStyle = "rgba(4,8,28,.42)";
  g.fillRect(0, 0, W, H);
  titulo(t + 0.06, o.verbo, { y: 500, tam: 360, larg: 1230, cores: o.ouro ? OURO : CIANO, lado: s });
  const x = W / 2 + lerp(o.de[0] * 5, o.de[0], e) + (o.de[1] - o.de[0]) * k * 0.75, y = o.y ?? 372;
  brilho(g, x, y, 420, "#2b63ff", 0.45);
  for (let n = 4; n > 0; n--) por(g, (sil[o.pose] ??= silhueta(im, "#22d3ee")), x - s * n * (26 + (1 - e) * 120), y, w, { a: 0.13 * (5 - n) * 0.6, r: o.r, modo: "lighter" });
  g.save();
  g.shadowColor = "#050818";
  g.shadowBlur = 34;
  por(g, im, x, y, w * lerp(1.22, 1, e) * (1 + k * 0.05), { r: o.r, a: p(t, 0.06, 0.1) });
  g.restore();
  sombra(0.55, 0.72);
  velocidade(g, Math.round(t * 30), { n: 12, a: 0.45, h: 5 });
  const b = batida(t, 9);
  if (b > 0.15) foco(g, x, y, Math.round(t * 24), { a: b * 0.6, r: 430 });
  return { t: t + i, tremor: b * 0.55, zoom: b * 0.22, flash: b * 0.55, flashCor: "#eaffff", brilho: 0.2, vinheta: 0.45, con: 1.07, sat: 1.1, ca: 0.0018 + b * 0.012 };
}
