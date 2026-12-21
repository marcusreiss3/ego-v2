// Segunda metade: giro, cartas, árvore, despertar, técnicas, telas, torneio e fim.
import * as THREE from "three";
import { allLineages } from "@ego/content";
import { W, H, lerp, p, ease, tresD, por, cobre, raios, foco, velocidade, brilho, fagulhas, silhueta } from "./motor.js";
import { V } from "./campo";
import { BAR, CIANO, FORA, I, OURO, basico, batida, cheio, g, halo, limpa, mira, quadroDe, sombra, titulo, tx, type Pos } from "./base";

// ========== giro e cartas ==========
const COR_RAR: Record<string, string> = { comum: "#9ca3af", rara: "#3b82f6", epica: "#a855f7", lendaria: "#f5c542", mitica: "#22d3ee" };
let cartas: { cena: THREE.Scene; ms: THREE.Mesh[] };
export function montaCartas() {
  const cena = new THREE.Scene(), ord = ["comum", "rara", "epica", "lendaria", "mitica"];
  const ms = allLineages().slice().sort((a, c) => ord.indexOf(a.rarity) - ord.indexOf(c.rarity)).map((l) => {
    const c = document.createElement("canvas"), x = c.getContext("2d")!, im = I["ca:" + l.id], k = Math.max(424 / im.width, 560 / im.height);
    c.width = 480;
    c.height = 720;
    x.save();
    x.beginPath();
    x.rect(34, 46, 412, 628);
    x.clip();
    x.drawImage(im, 240 - (im.width * k) / 2, 40, im.width * k, im.height * k);
    const q = x.createLinearGradient(0, 520, 0, 596);
    q.addColorStop(0, "rgba(6,10,30,0)");
    q.addColorStop(1, "#060a1e");
    x.fillStyle = q;
    x.fillRect(30, 520, 420, 170);
    x.restore();
    x.drawImage(I["mo:" + l.rarity], 0, 0, 480, 720);
    const nm = l.name.toUpperCase();
    x.font = "44px Dela";
    x.font = `${Math.min(44, (44 * 330) / x.measureText(nm).width)}px Dela`;
    x.textAlign = "center";
    x.fillStyle = "#fff";
    x.fillText(nm, 240, 650);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), basico({ map: tx(c), transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
    const h = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), basico({ map: halo(), color: COR_RAR[l.rarity], transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
    h.position.z = -0.06;
    m.add(h);
    cena.add(m);
    return m;
  });
  cartas = { cena, ms };
  return ms.length;
}
export async function sCarta(t: number, d: number): Promise<Pos> {
  limpa();
  cobre(g, await quadroDe("loki", lerp(20, 55, p(t, 0, d))), { z: 1.02 });
  return { t, tremor: 0.1 + p(t, d * 0.5, d) * 0.25, flash: ease.in(p(t, d - 0.15, d)) + batida(t, 10) * 0.8, flashCor: "#f3d9ff", brilho: 0.2, ca: 0.002 };
}
export async function sCartas(t: number, d: number): Promise<Pos> {
  const { cena, ms } = cartas, N = ms.length, k = p(t, 0, d), some = ease.in(p(t, d - 0.45, d)), gira = -1.1 * ease.out(k) * Math.PI - t * 0.12;
  ms.forEach((m, i) => {
    const e = ease.back(p(t, i * 0.022, 0.5 + i * 0.022)), a = (i / N) * Math.PI * 4 + gira, r = lerp(0.5, 7.2, e) + some * 16;
    m.position.set(Math.cos(a) * r, lerp(-3.4, 3.4, i / (N - 1)) * e + Math.sin(t * 2 + i) * 0.08, Math.sin(a) * r);
    m.rotation.set(0, -a + Math.PI / 2 + (1 - e) * 5, 0);
    m.scale.setScalar(Math.max(0.01, e) * 1.18);
  });
  limpa("#050418");
  cobre(g, I.giro, { z: 1.12, a: 0.55 });
  raios(g, W / 2, H / 2, t, { cor: "#6d3bff", a: 0.5, n: 20 });
  brilho(g, W / 2, H / 2, 420, "#4b7dff", 0.5);
  cheio(tresD(cena, mira(V(0, lerp(-4.2, 2.6, ease.io(k)), 13.6 - k * 2.2), V(0, lerp(-0.8, 0.5, k), 0), 50, lerp(0.14, -0.08, k))));
  fagulhas(g, t, { n: 70, cores: ["#f5c542", "#22d3ee", "#ff5fc4", "#ffffff"] });
  titulo(t - 0.55, "21 LINHAGENS", { y: 668, tam: 124, fim: 2.6 });
  const e = batida(t, 7);
  return { t, flash: e * 0.9 + some * 0.5, flashCor: "#f3e6ff", tremor: e * 0.6, zoom: e * 0.4 + some * 0.5, brilho: 0.25, ca: 0.002 + e * 0.012 };
}

// ========== árvore ==========
type No = { id: string; x: number; z: number; em: number; r: number; de?: number };
const NOS: No[] = [];
["leitura_espaco", "finalizacao_direta", "reorganizar"].forEach((id, l) => {
  for (let c = 0; c < 3; c++) NOS.push({ id, x: [-11, -4, 3][c], z: [-5.6, 0, 5.6][l], em: 0.2 + c * 1.05 + [0.12, 0, 0.24][l], r: c ? 1.05 : 1.45, de: c ? NOS.length - 1 : undefined });
});
NOS.push({ id: "visao_total", x: 11.6, z: 0, em: 4, r: 2.1 });
const redonda = (im: HTMLImageElement) => { const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d")!; x.beginPath(); x.arc(256, 256, 252, 0, 7); x.clip(); x.drawImage(im, -20, -20, 552, 552); return c; };
type Liga = { m: THREE.Mesh; a: number; z: number; n: number; c: THREE.Curve<THREE.Vector3>; ponta: THREE.Mesh };
let arv: { cena: THREE.Scene; nos: THREE.Group[]; liga: Liga[] };
export function montaArvore() {
  const cena = new THREE.Scene(), nos: THREE.Group[] = [], liga: Liga[] = [], deita = (m: THREE.Object3D, y: number) => { m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
  cena.background = FORA;
  cena.fog = new THREE.Fog("#02040c", 18, 50);
  cena.add(deita(new THREE.Mesh(new THREE.PlaneGeometry(33, 22), basico({ map: tx(I.campo), color: "#ffffff" })), 0));
  const gr = new THREE.GridHelper(120, 80, "#1b3fae", "#0d1f5c");
  gr.position.y = -0.05;
  cena.add(gr);
  const soma = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;
  for (const n of NOS) {
    const u = n.id === "visao_total", o = new THREE.Group(), im = I["sk:isagi-" + n.id], q = u ? 4.9 : n.de === undefined ? 2.8 : 1.9;
    o.position.set(n.x, 0.12, n.z);
    const disco = deita(new THREE.Mesh(new THREE.CircleGeometry(n.r, 64), basico({ map: tx(redonda(im)), transparent: true })), 0.06);
    disco.rotation.z = -Math.PI / 2;
    const aro = deita(new THREE.Mesh(new THREE.TorusGeometry(n.r + 0.1, 0.1, 12, 72), basico({ color: "#f5c542" })), 0.08);
    const onda = deita(new THREE.Mesh(new THREE.RingGeometry(n.r, n.r + 0.18, 72), basico({ color: u ? "#22d3ee" : "#ffe89a", ...soma })), 0.1);
    const luz = new THREE.Mesh(new THREE.CylinderGeometry(n.r * 0.9, n.r * 1.05, 5, 48, 1, true), basico({ color: u ? "#22d3ee" : "#f5c542", ...soma }));
    luz.position.y = 2.5;
    const holo = new THREE.Group(), arte = new THREE.Mesh(new THREE.PlaneGeometry(q, q), basico({ map: tx(im) }));
    arte.position.z = 0.02;
    holo.add(new THREE.Mesh(new THREE.PlaneGeometry(q * 1.07, q * 1.07), basico({ color: u ? "#22d3ee" : "#f5c542" })), arte);
    o.add(disco, aro, onda, luz, holo);
    cena.add(o);
    nos.push(o);
  }
  const une = (a: number, z: number) => {
    const A = NOS[a], Z = NOS[z], c = new THREE.CubicBezierCurve3(V(A.x + A.r, 0.16, A.z), V(lerp(A.x, Z.x, 0.55), 0.16, A.z), V(lerp(A.x, Z.x, 0.5), 0.16, Z.z), V(Z.x - Z.r, 0.16, Z.z));
    const ge = new THREE.TubeGeometry(c, 90, 0.07, 8), m = new THREE.Mesh(ge, basico({ color: "#22d3ee" })), ponta = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), basico({ color: "#eaffff" }));
    cena.add(m, ponta);
    liga.push({ m, a: A.em + 0.15, z: Z.em, n: ge.index!.count, c, ponta });
  };
  NOS.forEach((n, i) => n.de !== undefined && une(n.de, i));
  for (const i of [2, 5, 8]) une(i, 9);
  arv = { cena, nos, liga };
}
export async function sArvore(t: number, d: number): Promise<Pos> {
  const { cena, nos, liga } = arv, u = (t / d) * 5, BT = d / 5, olho = ease.io(p(t, 0, d)), dF = ease.in(p(u, 4.1, 5)), cx = lerp(-19.5, 0.2, olho);
  liga.forEach((l) => {
    const k = p(u, l.a, l.z);
    l.m.geometry.setDrawRange(0, Math.floor((k * l.n) / 48) * 48);
    l.ponta.visible = k > 0 && k < 1;
    l.ponta.position.copy(l.c.getPoint(k));
  });
  const de = V(cx + dF * 3, lerp(5.6, 4.2, p(u, 0, 2.5)) + Math.sin(olho * 3.1) * 1.4 - dF * 0.6, lerp(5.5, -1.5, ease.io(p(u, 0, 3))) * (1 - p(u, 3.3, 4.2)));
  const ol = V(cx + lerp(8, 11, olho), lerp(0.4, 2.4, p(u, 3.4, 4.4)), 0);
  nos.forEach((o, i) => {
    const n = NOS[i], ult = n.id === "visao_total", s = (u - n.em) * BT, ac = p(s, 0, 0.18), f = batida(s, 3.2), [disco, aro, onda, luz, holo] = o.children as any[];
    disco.material.color.setScalar(lerp(0.42, 1.08, ac));
    aro.material.color.set(ult ? "#22d3ee" : "#f5c542").multiplyScalar(lerp(0.45, 1.15, ac));
    o.scale.setScalar(1 + f * 0.25);
    onda.scale.setScalar(1 + p(s, 0, 0.7) * 2.6);
    onda.material.opacity = s > 0 ? 1 - p(s, 0, 0.7) : 0;
    luz.material.opacity = f * 0.34 + ac * 0.05;
    holo.visible = s > 0 && n.x > de.x + 4.2;
    if (!holo.visible) return;
    const e = ease.back(p(s, 0.02, 0.4));
    holo.position.y = lerp(0.2, ult ? 3.8 : n.de === undefined ? 2.6 : 1.9, e);
    holo.scale.setScalar(Math.max(0.01, e));
    holo.quaternion.copy(mira(de, ol, 52).quaternion);
  });
  limpa("#02040c");
  cheio(tresD(cena, mira(de, ol, 52, lerp(0.14, 0, olho))));
  fagulhas(g, t, { n: 50, cores: ["#8ff1ff", "#f5c542"], a: 0.6 });
  titulo(t - 0.25, "MONTE SUA BUILD", { y: 670, tam: 100, fim: 3.1 });
  const f = NOS.reduce((a, n) => Math.max(a, batida((u - n.em) * BT)), 0), z = ease.in(p(t, d - 0.5, d));
  if (z > 0) foco(g, W / 2, 330, Math.round(t * 24), { a: z * 0.8, cor: "#bff4ff", r: 420 });
  return { t, tremor: f * 0.22 + z * 0.6, brilho: 0.4 + z * 0.4, zoom: z * 0.45, flash: ease.in(p(t, d - 0.14, d)) + batida(t, 9) * 0.6, flashCor: "#eaffff", vinheta: 0.5, ca: 0.0015 + z * 0.012 };
}

// ========== despertar: um golpe por meio compasso ==========
export const GOLPES: [string, number, number, string][] = [["loki", 100, 118, "#ffd75e"], ["loki", 126, 150, "#9ed0ff"], ["barou", 74, 87, "#ff3b2f"], ["barou", 88, 112, "#ff3b2f"], ["kaiser", 70, 100, "#3b6cff"], ["nagi", 86, 112, "#bfe6ff"], ["gagamaru", 84, 104, "#5ff0d8"], ["lorenzo", 108, 124, "#c14bff"], ["lavinho", 118, 168, "#ff8f2a"], ["sae", 184, 200, "#ff4d86"]];
export async function sGolpe(t: number, d: number, n: number): Promise<Pos> {
  const [k, a, z, cor] = GOLPES[n], e = batida(t, 9);
  limpa();
  cobre(g, await quadroDe(k, lerp(a, z, p(t, 0, d))), { z: 1.04 + e * 0.14 + t * 0.05 });
  if (e > 0.1) foco(g, W / 2, H / 2, Math.round(t * 24), { a: e * 0.8, r: 400 });
  titulo(n * (BAR / 2) + t - 0.05, "DESPERTE", { y: 450, tam: 230, cores: CIANO, fim: 0.95 });
  return { t: t + n, tremor: e * 0.75, zoom: e * 0.28, flash: n ? e * 0.6 : batida(t, 5), flashCor: n ? cor : "#ffffff", brilho: 0.2, con: 1.08, sat: 1.1, ca: 0.002 + e * 0.014, inv: n % 4 === 3 && t < 0.05 ? 1 : 0 };
}

// ========== técnicas ==========
let sk: { cena: THREE.Scene; ms: THREE.Mesh[] };
export function montaSkills() {
  const cena = new THREE.Scene();
  cena.background = FORA;
  cena.fog = new THREE.Fog("#02040c", 14, 56);
  const ms = Object.keys(I).filter((k) => k.startsWith("sk:")).map((k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), basico({ map: tx(I[k]), side: THREE.DoubleSide })); cena.add(m); return m; });
  sk = { cena, ms };
  return ms.length;
}
export async function sSkills(t: number, d: number): Promise<Pos> {
  const { cena, ms } = sk, meio = d * 0.5;
  limpa();
  if (t < meio) {
    const k = t / meio, cz = -lerp(0, 46, Math.pow(k, 1.25));
    ms.forEach((m, i) => { const a = i * 0.83 + t * 0.35; m.position.set(Math.cos(a) * 4.1, Math.sin(a) * 2.95, -4 - i * 0.92); m.lookAt(0, 0, m.position.z + 5.5); });
    cheio(tresD(cena, mira(V(Math.sin(t * 1.6) * 0.5, 0, cz + 4), V(0, 0, cz - 8), lerp(62, 92, k), t * 0.25)));
  } else {
    const s = t - meio, k = ease.outExpo(p(s, 0, d - meio));
    ms.forEach((m, i) => { const c = i % 11, l = Math.floor(i / 11), n = l === 5 ? ms.length - 55 : 11; m.position.set((c - (n - 1) / 2) * 2.72, (2.5 - l) * 2.72, Math.sin(s * 5 - Math.hypot(c - 5, l - 2.5) * 0.9) * 0.4); m.rotation.set(0, 0, 0); });
    cheio(tresD(cena, mira(V(lerp(0.8, -4.5, k), lerp(0, -3.4, k), lerp(2.2, 13.5, k)), V(lerp(0, -0.6, k), 0, 0), 56, lerp(0.35, -0.1, k))));
  }
  titulo(t - 0.15, "62 TÉCNICAS", { y: 440, tam: 190, fim: meio - 0.3 });
  const e = batida(t), m = t > meio ? batida(t - meio) : ease.in(p(t, meio - 0.15, meio)) * 0.8, z = ease.in(p(t, d - 0.15, d));
  return { t, flash: e * 0.8 + m * 0.6 + z * 0.5, flashCor: "#dffaff", zoom: (t < meio ? 0.035 : 0) + m * 0.3 + z * 0.3, tremor: e * 0.5 + m * 0.4, brilho: 0.2, ca: 0.002 + m * 0.01 };
}

// ========== telas ==========
let telas: THREE.Scene;
const PAR: { m: THREE.Object3D; c: number; a: number; y: number }[] = [];
const cantos = (im: HTMLImageElement, r: number, borda: number) => {
  const c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = im.width + borda * 2;
  c.height = im.height + borda * 2;
  x.fillStyle = "#0a0f22";
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, r + borda);
  x.fill();
  if (borda) { x.lineWidth = 5; x.strokeStyle = "#6f8dff"; x.beginPath(); x.roundRect(3, 3, c.width - 6, c.height - 6, r + borda - 3); x.stroke(); }
  x.beginPath();
  x.roundRect(borda, borda, im.width, im.height, r);
  x.clip();
  x.drawImage(im, borda, borda);
  return c;
};
export function montaTelas() {
  telas = new THREE.Scene();
  const painel = (n: string, larg: number, x: number, y: number, z: number, ry: number, para: number, at: number, tipo: "site" | "fone" | "bot" = "site") => {
    const im = I[n], c = tipo === "bot" ? im : cantos(im, tipo === "fone" ? 60 : 26, tipo === "fone" ? 26 : 0), h = (larg * c.height) / c.width, o = new THREE.Group(), t = tx(c);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(larg, h), basico({ map: t, transparent: true }));
    const hh = new THREE.Mesh(new THREE.PlaneGeometry(larg * 1.5, h * 1.6), basico({ map: halo(), color: "#2f5cff", transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }));
    hh.position.z = -0.12;
    hh.renderOrder = -1;
    o.add(hh, m);
    if (tipo !== "bot") { const r = new THREE.Mesh(m.geometry, basico({ map: t, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); r.scale.y = -1; r.position.y = -h - 0.12; o.add(r); }
    o.position.set(x, y, z);
    o.rotation.y = ry;
    telas.add(o);
    PAR.push({ m: o, c: para, a: at, y });
  };
  const X = [0, 24, 48, 72];
  painel("pc-inicio", 8.6, X[0], 0.5, 0, 0, 0, 0); painel("pc-perfil", 6.6, X[0] - 8, 0.4, -2.6, 0.5, 0, 0.12); painel("pc-missoes", 6.6, X[0] + 8, 0.4, -2.6, -0.5, 0, 0.2);
  painel("pc-mochila", 8.2, X[1] - 3.2, 0.5, 0.4, 0.2, 1, 0); painel("pc-flow", 7.2, X[1] + 5, 0.2, -1.4, -0.3, 1, 0.12); painel("pc-tracos", 6, X[1] + 11, 0.4, -4.4, -0.5, 1, 0.2);
  painel("cel-inicio", 2.75, X[2], 0.5, 1.2, 0, 2, 0, "fone"); painel("cel-arvore", 2.5, X[2] - 3.5, 0.4, 0, 0.34, 2, 0.1, "fone"); painel("cel-linhagens", 2.5, X[2] + 3.5, 0.4, 0, -0.34, 2, 0.16, "fone"); painel("cel-mochila", 2.3, X[2] - 6.8, 0.4, -1.8, 0.5, 2, 0.2, "fone");
  painel("b:giro10", 5.6, X[3] - 0.6, 1.1, 1, 0.05, 3, 0, "bot"); painel("b:ev-rodada", 4.6, X[3] + 5.4, 1.2, 0, -0.3, 3, 0.08, "bot"); painel("b:treino", 4.8, X[3] - 6.6, 1.9, -0.6, 0.36, 3, 0.14, "bot"); painel("b:giro1", 4.6, X[3] - 6, -1.3, 0.4, 0.3, 3, 0.2, "bot"); painel("b:item", 4, X[3] + 5, -1.9, 0.9, -0.22, 3, 0.26, "bot");
}
export async function sTelas(t: number, d: number): Promise<Pos> {
  const pas = d / 4, n = Math.min(3, Math.floor(t / pas)), s = t - n * pas, w = n < 3 ? ease.io(p(s, pas - 0.3, pas)) : 0, x = (n + w) * 24, D = [8.3, 9.6, 9.2, 9.8], lado = n % 2 ? -1 : 1, f = [I.corredor, I.vestiario, I.linhagens, I.ranking];
  for (const o of PAR) {
    const tt = t - (o.c ? o.c * pas - 0.24 : 0) - o.a, e = ease.outExpo(p(tt, 0, 0.55));
    o.m.visible = tt > 0;
    o.m.scale.setScalar(Math.max(0.01, lerp(0.5, 1, e)));
    o.m.position.y = o.y + (1 - e) * -3 + Math.sin(t * 1.7 + o.a * 30 + o.c) * 0.06;
  }
  limpa();
  cobre(g, f[n], { z: 1.2 + s * 0.05, a: 1, x: -s * 20 });
  if (w > 0) cobre(g, f[n + 1], { z: 1.2, a: w * 0.75 });
  cheio(tresD(telas, mira(V(x + lerp(1.6, -1.2, s / pas) * lado, 0.7, lerp(D[n], D[Math.min(3, n + 1)], w) - s * 0.5), V(x, -0.2, 0), 46, lerp(0.05, -0.03, s / pas) * lado)));
  sombra(0.9, 0.6);
  titulo(s - 0.04, ["SEU PORTAL", "SEU ESTILO", "NO CELULAR", "DIRETO NO DISCORD"][n], { y: 682, tam: 92, fim: pas - 0.24, lado });
  if (w > 0.02 && w < 0.98) velocidade(g, Math.round(t * 30), { n: 30, a: 0.7 * Math.sin(w * Math.PI), h: 7 });
  const e = batida(t), q = Math.sin(w * Math.PI);
  return { t, flash: e * 0.7, flashCor: "#cfe4ff", zoom: q * 0.18, tremor: e * 0.3, brilho: 0.12, ca: 0.001 + q * 0.01, vinheta: 0.35 };
}

// ========== torneio e fim ==========
export const ESC = ["akudo", "aomori", "daruma", "hakuho", "ichigan", "ikarigaoka", "kanau", "matsukaze"];
export async function sEscolas(t: number, d: number): Promise<Pos> {
  limpa();
  cobre(g, I.regional, { z: 1.08 + t * 0.06, y: 10 });
  g.fillStyle = "rgba(4,8,28,.5)";
  g.fillRect(0, 0, W, H);
  raios(g, W / 2, 250, t, { cor: "#3b82f6", a: 0.35, n: 16 });
  ESC.forEach((n, i) => {
    const s = t - 0.08 - i * 0.1, k = ease.back(p(s, 0, 0.3)), x = 260 + (i % 4) * 253, y = 155 + Math.floor(i / 4) * 235;
    if (s <= 0) return;
    g.save();
    g.shadowColor = "#22d3ee";
    g.shadowBlur = 30;
    por(g, I["es:" + n], x, y, 200 * lerp(2.6, 1, k) * (1 + Math.sin(t * 3 + i) * 0.012), { a: p(s, 0, 0.08), r: (1 - k) * 0.6 });
    g.restore();
    if (s < 0.2) brilho(g, x, y, 210, "#bfe6ff", 1 - s / 0.2);
  });
  sombra(0.9, 0.6);
  titulo(t - 0.5, "OITO ESCOLAS", { y: 682, tam: 124, fim: d - 0.75 });
  const e = batida(t);
  return { t, flash: e * 0.6, tremor: e * 0.4 + (t < 0.9 ? batida(Math.max(0, t - 0.08) % 0.1, 30) * 0.2 : 0), zoom: e * 0.3, brilho: 0.22 };
}
export async function sFinal(t: number, d: number): Promise<Pos> {
  limpa();
  cobre(g, I.final, { z: 1.32 - ease.out(p(t, 0, d)) * 0.24, y: 60 });
  brilho(g, W / 2, 360, 330 + Math.sin(t * 5) * 20, "#ffb52e", 0.45);
  raios(g, W / 2, 350, t, { cor: "#f5c542", a: 0.28, n: 16, v: 0.15 });
  fagulhas(g, t, { n: 90 });
  sombra(0.9, 0.55);
  titulo(t - 0.2, "UMA TAÇA", { y: 670, tam: 168, cores: OURO, fim: d - 0.45, lado: -1 });
  const e = batida(t, 7), z = ease.in(p(t, d - 0.25, d));
  return { t, flash: e * 0.8 + z, flashCor: t < 0.6 ? "#ffe9a8" : "#ffffff", zoom: e * 0.3 + z * 0.5, tremor: e * 0.5, brilho: 0.25 };
}
export const TIME: [string, number, number, number][] = [["lorenzo", 105, 400, 300], ["gagamaru", 1175, 440, 330], ["loki", 285, 385, 330], ["sae", 1010, 385, 325], ["barou", 170, 520, 350], ["kaiser", 850, 350, 330], ["nagi", 440, 350, 335], ["lavinho", 1120, 560, 560], ["isagi", 642, 400, 440]];
const sil: Record<string, HTMLCanvasElement> = {};
export async function sFim(t: number, d: number): Promise<Pos> {
  const LOGO = BAR * 1.5, q = t - LOGO, es = p(t, LOGO - 0.1, LOGO + 0.15);
  limpa("#040a24");
  cobre(g, I.estadio, { z: 1.15 + t * 0.02 });
  raios(g, W / 2, 360, t, { cor: "#2f6bff", a: 0.5, n: 22, v: 0.2 });
  brilho(g, W / 2, 330, 640, "#2455ff", 0.5);
  TIME.forEach(([n, x, y, w], i) => {
    const s = t - i * 0.12, k = ease.outExpo(p(s, 0, 0.35)), im = I["he:" + n];
    if (s <= 0) return;
    const xx = x + (x < W / 2 ? -1 : 1) * (1 - k) * 260 + (x - W / 2) * t * 0.012;
    por(g, (sil[n] ??= silhueta(im, "#dff6ff")), xx, y, w * 1.02, { a: 1 - p(s, 0.05, 0.3) });
    g.save();
    g.shadowColor = "#0a1a5c";
    g.shadowBlur = 26;
    por(g, im, xx, y, w, { a: p(s, 0.04, 0.22) });
    g.restore();
  });
  if (es > 0) { g.fillStyle = `rgba(3,6,20,${0.6 * es})`; g.fillRect(0, 0, W, H); sombra(0.95 * es, 0.35); }
  if (q > 0) {
    const sc = lerp(1.9, 1, ease.outExpo(p(q, 0, 0.3)));
    g.save();
    g.translate(W / 2, 470);
    g.scale(sc, sc);
    g.translate(-W / 2, -470);
    titulo(q + 0.05, "EGO PROJECT", { y: 400, tam: 128, larg: 1100 });
    g.restore();
    fagulhas(g, q, { tipo: "explode", x: W / 2, y: 480, n: 130, v: 1200, cores: ["#ffffff", "#22d3ee", "#f5c542"] });
    titulo(q - 0.55, "LANÇAMENTO", { y: 476, tam: 50, cores: CIANO, lado: -1 });
    const dt = q - BAR / 2, sd = lerp(1.7, 1, ease.outExpo(p(dt, 0, 0.3)));
    if (dt > 0) {
      brilho(g, W / 2, 585, 420, "#f5a012", 0.25 + batida(dt, 4) * 0.5);
      g.save();
      g.translate(W / 2, 590);
      g.scale(sd, sd);
      g.translate(-W / 2, -590);
      titulo(dt + 0.05, "19/12 ÀS 14:30", { y: 640, tam: 170, larg: 1180, cores: OURO });
      g.restore();
      fagulhas(g, dt, { tipo: "explode", x: W / 2, y: 590, n: 110, v: 1100 });
    }
  }
  const e = batida(t, 6), l = batida(q, 5) + batida(q - BAR / 2, 5) * 0.8, sai = p(t, d - 0.9, d - 0.1);
  if (sai > 0) { g.fillStyle = `rgba(0,0,0,${sai})`; g.fillRect(0, 0, W, H); }
  return { t, flash: (e + l) * 0.85, flashCor: "#ffffff", tremor: e * 0.5 + l * 0.9 + (t < 1.1 ? batida(t % 0.12, 28) * 0.18 : 0), zoom: l * 0.35, brilho: 0.25 * (1 - sai), ca: 0.0015 + l * 0.014 };
}
