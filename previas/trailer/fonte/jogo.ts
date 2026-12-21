// Primeira metade: abertura, arenas e a partida.
import * as THREE from "three";
import type { Area } from "@ego/content";
import { cellToWorld } from "/scene.ts";
import { W, H, lerp, p, ease, tresD, por, cobre, raios, foco, velocidade, brilho, fagulhas, silhueta } from "./motor.js";
import { Palco, V, trilho, d20 } from "./campo";
import { BRANCO, CIANO, I, OURO, batida, cheio, g, limpa, quadroDe, sombra, titulo, type Pos } from "./base";

export const P = {} as Record<Area, Palco>;
export const nomes = {} as Record<Area, THREE.Object3D>;

// ========== abertura ==========
const OLHOS: [string, number, number][] = [["barou", 28, 43], ["nagi", 28, 43], ["kaiser", 28, 43], ["sae", 59, 74]];
export async function sOlhos(t: number): Promise<Pos> {
  const n = Math.min(3, Math.floor(t / 0.6246)), s = t - n * 0.6246, [k, a, z] = OLHOS[n];
  limpa("#000");
  cobre(g, await quadroDe(k, lerp(a, z, ease.out(p(s, 0.04, 0.5)))), { z: 1.06 + s * 0.09 + n * 0.03 });
  g.fillStyle = `rgba(0,0,0,${p(s, 0.5, 0.6246)})`;
  g.fillRect(0, 0, W, H);
  return { tremor: batida(s, 10) * 0.35, vinheta: 0.7, sat: 0.75, con: 1.1, flash: batida(s, 26) * 0.25, t };
}
const sil: Record<string, HTMLCanvasElement> = {};
export async function sCostas(t: number): Promise<Pos> {
  limpa();
  cobre(g, I.corredor, { z: 1.25 - t * 0.06, a: 0.9 });
  brilho(g, W / 2, 190, 420, "#2b63ff", 0.5);
  const w = 430 + t * 30;
  por(g, (sil.camisa ??= silhueta(I.camisa, "#060b1e")), W / 2, 470 - t * 6, w);
  por(g, I.camisa, W / 2, 470 - t * 6, w, { a: 0.8 * p(t, 0.1, 0.8) });
  sombra(0.92, 0.45);
  titulo(t - 0.1, "TODO MUNDO QUER", { y: 560, tam: 84, fim: 1.4 });
  titulo(t - 0.3, "SER O MELHOR", { y: 672, tam: 112, fim: 1.2, lado: -1, cores: CIANO });
  return { t, tremor: 0.05, brilho: 0.35, vinheta: 0.6, flash: batida(t, 12) * 0.3, flashCor: "#8fc4ff" };
}
export async function sPortao(t: number, d: number): Promise<Pos> {
  const z = ease.in(p(t, 1.3, d));
  limpa();
  cobre(g, I.portao, { z: 1.02 + t * 0.05 + z * 9, y: z * 160 + 20 });
  brilho(g, W / 2, 418 - z * 40, 130 + t * 60 + z * 1500, "#22d3ee", 0.35 + t * 0.12 + z * 0.5);
  raios(g, W / 2, 410, t, { cor: "#22d3ee", a: 0.1 + z * 0.5, n: 14, v: 0.12 });
  fagulhas(g, t, { n: 46, cores: ["#8ff1ff", "#3b6cff"], a: 0.5 });
  sombra(0.75 * (1 - z), 0.55);
  titulo(t - 0.15, "SÓ UM VAI SER", { y: 660, tam: 124, fim: 1.8 });
  if (z > 0.05) foco(g, W / 2, 400, Math.round(t * 24), { a: z * 0.7, cor: "#bff4ff", r: 330 });
  return { t, zoom: z * 0.5, tremor: z * 0.55, brilho: 0.35 + z * 0.4, ca: 0.0015 + z * 0.01, flash: ease.in(p(t, d - 0.16, d)) + batida(t, 9) * 0.3, flashCor: "#eaffff", cy: 0.57, vinheta: 0.5 };
}
export async function sEgo(t: number, d: number): Promise<Pos> {
  const pu = batida(t % 0.6246, 7), z = ease.in(p(t, d - 0.3, d)), sc = lerp(2.4, 1, ease.outExpo(p(t, 0, 0.3))) * (1 + t * 0.03);
  limpa("#040a24");
  cobre(g, I.estadio, { z: 1.1 + t * 0.04 });
  raios(g, W / 2, 400, t, { cor: "#2f6bff", a: 0.55 + pu * 0.35, n: 20, v: 0.35 });
  brilho(g, W / 2, 400, 620 + pu * 160, "#2455ff", 0.6);
  foco(g, W / 2, 380, Math.round(t * 24), { a: 0.22, cor: "#9fd8ff", r: 520 });
  g.save();
  g.translate(W / 2, 360);
  g.scale(sc, sc);
  g.translate(-W / 2, -360);
  titulo(t + 0.06, "EGO", { y: 510, tam: 440, larg: 1200, cores: BRANCO });
  g.restore();
  const e = ease.outExpo(p(t, 0.28, 0.7));
  g.save();
  g.shadowColor = "#22d3ee";
  g.shadowBlur = 40;
  por(g, I.chute, lerp(-500, 660, e) + t * 14, 400, 500, { a: e, r: -0.05 });
  g.restore();
  fagulhas(g, t, { tipo: "explode", x: W / 2, y: 380, n: 130, v: 1300, cores: ["#ffffff", "#22d3ee", "#3b6cff"] });
  return { t, tremor: batida(t, 5) * 0.95 + pu * 0.12, zoom: 0.35 * batida(t, 7) + z * 0.5, z: 1 + z * 0.6, flash: batida(t) + z * 0.6, flashCor: "#eaffff", brilho: 0.35, ca: 0.002 + batida(t, 4) * 0.012 };
}

// ========== arenas ==========
type Voo = { campo: Area; de: (k: number) => THREE.Vector3; olha: (k: number) => THREE.Vector3; fov: [number, number]; giro: [number, number]; ry: number };
const VOOS: Voo[] = [
  { campo: "regional", de: trilho([-15.5, 0.5, 7], [-13.5, 0.8, 4.5], [-11.5, 1.4, 1.5], [-10, 2.6, -1.5]), olha: trilho([0, 2, 0], [0, 2.1, 0], [0, 2.2, 0], [0, 2.3, 0]), fov: [66, 58], giro: [0.16, 0], ry: -Math.PI / 2 },
  { campo: "bluelock", de: trilho([13, 9.5, 8], [7, 6.5, 10], [-2, 3.4, 10], [-8, 1.5, 8]), olha: trilho([0, 1, 0], [0, 1.8, 0], [0, 2.2, 0], [0.5, 2.4, 0]), fov: [52, 48], giro: [-0.2, 0], ry: 0 },
  { campo: "liganeo", de: trilho([-14, 0.45, 1], [-11.5, 0.6, 1.2], [-9.5, 1.2, 3], [-8, 2.4, 5.5]), olha: trilho([0, 2.2, 0], [0, 2.2, 0], [0.3, 2.3, 0], [0.5, 2.4, 0]), fov: [74, 56], giro: [0, 0.1], ry: -Math.PI / 2 + 0.2 },
  { campo: "copa", de: trilho([-2, 0.8, 9.5], [-6, 2.2, 10], [-10, 5, 8.5], [-13, 8.5, 6]), olha: trilho([0, 2.6, 0], [0, 2.6, 0], [0.4, 2.4, 0], [1, 2.2, 0]), fov: [60, 56], giro: [0.12, 0], ry: -0.45 },
];
const CORES: Record<string, string> = { regional: "#ff9a3c", bluelock: "#3b6cff", liganeo: "#c14bff", copa: "#ffc531" };
export async function sArena(t: number, d: number, n: number): Promise<Pos> {
  const o = VOOS[n], P0 = P[o.campo], k = p(t, 0, d), kk = lerp(k, ease.io(k), 0.5), nm = nomes[o.campo];
  P0.limpa();
  P0.esconde(true);
  P0.extra.add(nm);
  nm.rotation.y = o.ry;
  nm.children.forEach((c, i) => c.scale.set(1, Math.max(0.001, ease.back(p(t, 0.02 + i * 0.07, 0.42 + i * 0.07))), 1)); // as letras sobem do gramado
  limpa();
  cheio(P0.filma(30 + t * 1.1, { de: o.de(kk), olha: o.olha(kk), fov: lerp(o.fov[0], o.fov[1], kk), giro: lerp(o.giro[0], o.giro[1], kk) }, 0.75));
  const z = ease.in(p(t, d - 0.16, d)), en = batida(t, 9);
  velocidade(g, Math.round(t * 30), { n: 16, a: en * 0.7 + z * 0.8, h: 4 });
  return { t, zoom: en * 0.35 + z * 0.35, tremor: en * 0.45, flash: en * 0.55 + z * 0.35, flashCor: CORES[o.campo], brilho: 0.2, vinheta: 0.4, con: 1.06, sat: 1.12, ca: 0.0015 + en * 0.01 };
}

// ========== partida ==========
const cel = (x: number, y: number, a = 0.3): THREE.Vector3 => cellToWorld({ x, y } as any, a);
function elenco(P0: Palco, t: number) {
  const s = (n: number) => Math.sin(t * 1.4 + n) * 0.12;
  P0.esconde(false);
  P0.poe("AG", 0.1, 5); P0.poe("A2", 7 + s(1), 2 + s(2)); P0.poe("A3", 8 + s(3), 8 + s(1)); P0.poe("A4", 3 + s(4), 7);
  P0.poe("BG", 13.9, 5); P0.poe("B1", 6 + s(5), 8.6); P0.poe("B2", 9.6, 1.6 + s(2)); P0.poe("B3", 10 + s(2), 7.2); P0.poe("B4", 11.2, 4.2 + s(6));
  P0.tok("A1").setFlow(false);
}
/** Visão tática: as casas acendem em onda e ele corre até a bola. */
export async function sLeitura(t: number, d: number): Promise<Pos> {
  const P0 = P.bluelock, k = ease.io(p(t, 0.55, 1.35)), x = lerp(4, 7, k);
  P0.limpa();
  elenco(P0, t);
  P0.poe("A1", x, 5, 0, Math.sin(k * 3.14) * 0.15);
  for (let dx = -4; dx <= 4; dx++)
    for (let dy = -4; dy <= 4; dy++) {
      const r = Math.max(Math.abs(dx), Math.abs(dy)), a = p(t, r * 0.055, r * 0.055 + 0.16);
      if (!r || a <= 0) continue;
      const alvo = dx === 3 && !dy;
      P0.st.tile({ x: 4 + dx, y: 5 + dy }, alvo ? "#f5c542" : "#22d3ee", (alvo ? 0.95 : 0.6) * a * (1 - p(t, 1.2, 1.5) * 0.8)).scale.setScalar(lerp(0.2, 1, ease.out(a)));
    }
  P0.bola(() => (k < 0.98 ? cel(7.4, 5) : cel(x + 0.5, 5)), t);
  P0.st.ball.rotation.set(0, 0, 0);
  const q = p(t, 0, d);
  limpa();
  cheio(P0.filma(10 + t, { de: V(lerp(-15, -13, q), lerp(11.5, 6, ease.io(p(t, 0.2, d))), lerp(4, 6, q)), olha: V(lerp(-7, -3.2, k), 0, 0), fov: 50, giro: lerp(0.12, 0, q) }));
  titulo(t - 0.1, "LEIA O CAMPO", { y: 670, tam: 104, fim: d - 0.35 });
  const e = batida(t, 9);
  return { t, flash: e * 0.5, flashCor: "#22d3ee", zoom: e * 0.3, brilho: 0.25, vinheta: 0.5, sat: 1.1 };
}
/** Duelo: cara a cara, o dado decide. */
export async function sDado(t: number): Promise<Pos> {
  const P0 = P.bluelock, cai = 0.95, vai = ease.outExpo(p(t, cai + 0.12, cai + 0.6)), l = p(t, 0, cai);
  P0.limpa();
  elenco(P0, t);
  P0.poe("A1", lerp(8, 11.4, vai), lerp(5, 4.2, Math.sin(vai * 3.14)));
  P0.poe("B4", 9.3, 5, 0, 0.45 * vai, 0.9 * vai);
  P0.poe("B3", 11, 8);
  P0.bola((q) => { const z = ease.outExpo(p(q, cai + 0.12, cai + 0.6)); return cel(lerp(8.55, 11.95, z), lerp(5, 4.2, Math.sin(z * 3.14))); }, t, vai > 0 && vai < 0.98 ? 1 : 0);
  limpa();
  cheio(P0.filma(12 + t * (t < cai ? 0.4 : 1), { de: V(lerp(-1.6, 0.2, l) + vai * 1.2, lerp(3.6, 3, l) + vai * 1.2, lerp(6, 4.6, l) + vai * 1.6), olha: V(3.2 + vai * 2.6, 0.5, 0), fov: lerp(50, 40, l) + vai * 12, giro: lerp(-0.14, -0.04, l) }));
  if (t < cai + 0.5) {
    const some = p(t, cai + 0.34, cai + 0.5), s = 1 - some, z = 1 + some * 1.4;
    g.fillStyle = `rgba(3,6,20,${0.5 * p(t, 0, 0.2) * s})`;
    g.fillRect(0, 0, W, H);
    if (t > cai) { raios(g, W / 2, 330, t * 2, { cor: "#f5c542", a: 0.8 * s, n: 18 }); brilho(g, W / 2, 330, 520, "#f5a012", 0.8 * s); }
    g.save();
    g.globalAlpha = s;
    g.translate(W / 2, 345);
    g.scale(z, z);
    g.translate(-W / 2, -360);
    cheio(d20(t, cai, tresD));
    g.restore();
    if (t > cai) fagulhas(g, t - cai, { tipo: "explode", x: W / 2, y: 340, n: 90, v: 1000 });
  }
  const bt = batida(t - cai), en = batida(t, 9);
  return { t, tremor: bt * 0.8, flash: bt * 0.75 + en * 0.4, flashCor: t > cai ? "#ffe9a8" : "#8fd8ff", zoom: (bt + en) * 0.3, brilho: 0.25, vinheta: 0.55, ca: 0.0015 + bt * 0.012 };
}
/** Corte de técnica: três lâminas com a arte das habilidades. */
export async function sTecnica(t: number, d: number): Promise<Pos> {
  const L: [string, number][] = [["sk:isagi-leitura_espaco", 0], ["sk:isagi-reorganizar", 0.312], ["sk:isagi-finalizacao_direta", 0.6246]];
  limpa("#050b22");
  raios(g, 900, 360, t, { cor: "#3b6cff", a: 0.6, n: 18 });
  L.forEach(([n, a], i) => {
    const e = ease.outExpo(p(t, a, a + 0.28));
    if (e <= 0) return;
    const x = [190, 640, 1090][i];
    const faixa = () => { g.beginPath(); g.moveTo(x - 140, -40); g.lineTo(x + 290, -40); g.lineTo(x + 140, 760); g.lineTo(x - 290, 760); g.closePath(); };
    g.save();
    g.translate(0, (1 - e) * 800 * (i % 2 ? -1 : 1));
    faixa();
    g.save();
    g.clip();
    por(g, I[n], x, 360, 860 * (1.12 - (t - a) * 0.07));
    if (t - a < 0.25) { g.globalCompositeOperation = "lighter"; g.globalAlpha = 1 - (t - a) / 0.25; g.fillStyle = "#bff4ff"; g.fillRect(0, -50, W, 900); }
    g.restore();
    faixa();
    g.lineWidth = 9;
    g.strokeStyle = "#eafcff";
    g.shadowColor = "#22d3ee";
    g.shadowBlur = 30;
    g.stroke();
    g.restore();
  });
  velocidade(g, Math.round(t * 24), { n: 12, a: 0.35 });
  const bt = batida(Math.min(...L.map(([, a]) => (t >= a ? t - a : 9))), 9), z = ease.in(p(t, d - 0.18, d));
  return { t, tremor: bt * 0.5, zoom: bt * 0.15 + z * 0.5, z: 1 + z * 0.4, flash: z * 0.8, flashCor: "#eaffff", brilho: 0.25, ca: 0.002 + bt * 0.01 };
}
/** Chute: câmera lenta no toque, a bola rasga o campo, rede. */
export async function sGol(t: number, d: number): Promise<Pos> {
  const P0 = P.copa, CH = 0.6923, GOL = 1.46, mg = ease.out(p(t, CH + 0.35, GOL)), vb = p(t, CH, GOL), g2 = Math.max(0, t - GOL);
  P0.limpa();
  elenco(P0, t * 0.5);
  P0.tok("A1").setFlow(true);
  P0.poe("A1", lerp(8.2, 9.1, ease.in(p(t, 0.2, CH))), 5.3);
  P0.poe("B4", 11.6, 6.8);
  P0.poe("B3", 11, 2.8);
  P0.poe("BG", 13.9, lerp(5, 6.5, mg), mg * 1.1, mg * 0.9);
  const ini = cel(9.75, 5.3), fim = V(16.2, 1.6, -1.6);
  P0.bola((q) => {
    if (q < CH) return ini.clone();
    const k = Math.pow(p(q, CH, GOL), 0.82), z = ini.clone().lerp(fim, k);
    z.y += Math.sin(k * Math.PI) * 1.5;
    z.z += Math.sin(k * Math.PI) * 1.9;
    if (q > GOL) z.y = Math.max(0.3, fim.y - (q - GOL) * 2.2);
    return z;
  }, t, t > CH && t < GOL + 0.25 ? 1 : 0);
  const bl = (P0.st.ball.position as THREE.Vector3).clone(), u = p(t, 0, CH);
  P0.confete(V(12.5, 0.5, 0), g2);
  const c = t < CH
    ? { de: V(lerp(-0.6, 1.0, u), lerp(2.7, 2.1, u), lerp(4.6, 3.4, u)), olha: V(5, 0.35, 0.5), fov: 42, giro: -0.1 }
    : t < GOL
      ? { de: bl.clone().add(V(-4.4 + vb * 0.8, 1 + vb * 0.3, 1.3 - vb)), olha: bl.clone().add(V(4, 0.2, 0)), fov: lerp(62, 76, vb), giro: lerp(0.12, -0.1, vb) }
      : { de: V(7 - g2 * 1.6, 2 + g2 * 1.8, 3 - g2 * 1.2), olha: V(14, 2.2 + g2 * 0.5, 0), fov: 58, giro: 0 };
  limpa();
  cheio(P0.filma(20 + t, c, t > GOL ? 1 : 0.3));
  const to = batida(t - CH, 9), go = batida(t - GOL, 6), en = batida(t, 9);
  if (t > CH && t < GOL) { foco(g, W / 2, 340, Math.round(t * 30), { a: 0.35, r: 420, cor: "#dffaff" }); velocidade(g, Math.round(t * 30), { n: 10, a: 0.3 }); }
  titulo(t - GOL - 0.06, "GOOOL", { y: 480, tam: 330, cores: OURO, fim: d - GOL - 0.35 });
  return { t, tremor: to * 0.6 + go * 0.95, flash: to * 0.5 + go * 0.95 + en * 0.6, flashCor: "#ffffff", zoom: to * 0.3 + go * 0.35, brilho: 0.22, vinheta: 0.45, sat: 1.1, con: 1.05, ca: 0.0015 + (to + go) * 0.012 };
}
