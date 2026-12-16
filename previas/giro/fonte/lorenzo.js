// Mundo do Lorenzo: pântano no estádio, ele levanta desossado como marionete; a cada apagão está mais perto.
import { W, H, clamp, lerp, p, ease, rnd, raios, foco, brilho, fagulhas, por } from "./motor.js";
const D = 2.5, AGUA = 462, CHAO = 606, ESTALO = 1.12, SUSTO = 1.86, OURO = ["#ffe9a8", "#f5c542", "#c77dff"];
const LAMP = [[0.095, 0.1], [0.235, 0.205], [0.755, 0.2], [0.935, 0.085]];
// apagões: [apaga, acende]; entre um e outro ele anda
const APAGA = [[1.34, 1.44], [1.56, 1.67], [1.77, SUSTO]], escuro = (t) => APAGA.some(([a, b]) => t >= a && t < b);
function pantano(g, A, z, x, y, t, luz = 1) {
  const im = A.ceu, w = W * z, h = (w * im.height) / im.width, cy = AGUA + y - (0.6 - 0.5) * h; por(g, im, W / 2 + x, cy, w); for (const [lx, ly] of LAMP) brilho(g, W / 2 + x + (lx - 0.5) * w, cy + (ly - 0.5) * h, 130, "#8fe9ff", 0.55 * luz);
  // névoa passando
  for (let i = 0; i < 5; i++) { g.save(); g.globalCompositeOperation = "lighter"; const nx = ((i * 330 + t * (30 + i * 12)) % (W + 700)) - 350, ny = AGUA + 20 + i * 46, r = 300, q = g.createRadialGradient(nx, ny * 4, 0, nx, ny * 4, r); q.addColorStop(0, "rgba(150,70,220,.17)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.scale(1, 0.25); g.fillStyle = q; g.fillRect(nx - r, ny * 4 - r, r * 2, r * 2); g.restore(); }
}
/** mão brotando da água: [x, linha da água, tamanho, desenho, atraso] */
const MAOS = (() => { const q = rnd(19), o = []; for (let i = 0; i < 16; i++) { const f = i / 15, y = lerp(AGUA + 22, H + 30, f ** 1.3), s = lerp(0.35, 1.35, f), lado = i % 2 ? 1 : -1; o.push([W / 2 + lado * Math.max(345 + f * 45, lerp(190, 560, q()) * lerp(0.8, 1.1, f)), y, 230 * s, 1 + Math.floor(q() * 6), q() * 0.45, q() * 6, q() > 0.5]); } return o; })();
function maos(g, A, t, de, ate, forca = 1) { for (const [x, y, w, n, at, fase, vira] of MAOS.slice(de, ate)) { const e = ease.back(p(t, at, at + 0.4)) * forca; if (e <= 0) continue; g.save(); g.beginPath(); g.rect(0, -50, W, y + 50); g.clip(); por(g, A["mao" + n], x + Math.sin(t * 2.2 + fase) * 5, y - w / 2 + (1 - e) * w, w, { vira, r: Math.sin(t * 2.6 + fase) * 0.06 }); g.restore(); g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = "#c98bff"; for (let k = 0; k < 2; k++) { const c = (t * 0.9 + fase + k * 0.5) % 1; g.globalAlpha = (1 - c) * 0.6; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y, w * (0.14 + c * 0.32), w * (0.03 + c * 0.07), 0, 0, 7); g.stroke(); } g.restore(); } }
// juntas em cada pose (fração do desenho): cotovelo e ombro esquerdos, costas, ombro e cotovelo direitos
const JUNTAS = { 1: [[0.12, 0.905], [0.29, 0.822], [0.48, 0.768], [0.515, 0.82], [0.655, 0.922]], 2: [[0.222, 0.778], [0.345, 0.642], [0.515, 0.544], [0.605, 0.6], [0.638, 0.83]], 3: [[0.362, 0.585], [0.368, 0.365], [0.51, 0.288], [0.612, 0.365], [0.602, 0.575]], 4: [[0.412, 0.4], [0.428, 0.195], [0.552, 0.102], [0.63, 0.17], [0.642, 0.39]] };
const TOPO = [-250, -105, 10, 120, 265]; // de onde cada fio desce, fora da tela
/** posição das juntas na tela, com a mesma inclinação e esticada do corpo */
function juntas(n, x, y, w, o = {}) { const c = Math.cos(o.r ?? 0), k = Math.sin(o.r ?? 0); return JUNTAS[n].map(([a, b]) => { const u = (a - 0.5) * w * (o.ex ?? 1), v = (b - 0.5) * w * (o.ey ?? 1); return [x + u * c - v * k, y + u * k + v * c]; }); }
/** fios esticados até as juntas; vibram a cada puxão e terminam num nó */
function fios(g, js, a, puxao, t) { g.save(); g.lineCap = "round"; js.forEach(([x, y], i) => { const x0 = W / 2 + TOPO[i], m = Math.sin(t * 95 + i * 2) * 16 * puxao; g.beginPath(); g.moveTo(x0, -20); g.quadraticCurveTo((x0 + x) / 2 + m, (y - 20) / 2, x, y); g.globalAlpha = 0.5 * a; g.strokeStyle = "#8a2bff"; g.lineWidth = 6; g.stroke(); g.globalAlpha = a; g.strokeStyle = "#f3e6ff"; g.lineWidth = 2.2; g.stroke(); g.fillStyle = "#f3e6ff"; g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill(); g.strokeStyle = "#5a1aa8"; g.lineWidth = 1.6; g.stroke(); }); g.restore(); }
/** depois do estalo: cada fio recolhe para cima, enrolando a ponta solta */
function fiosSoltos(g, js, t) { const k = ease.out(p(t, 0, 0.34)); if (k >= 1) return; g.save(); g.lineCap = "round"; g.strokeStyle = "#f3e6ff"; g.lineWidth = 2.2; g.globalAlpha = 1 - k * 0.5; js.forEach(([x, y], i) => { const x0 = W / 2 + TOPO[i], px = lerp(x, x0, k), py = lerp(y, -60, k), s = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(x0, -20); g.bezierCurveTo(x0 + s * 50 * k, py * 0.4, px - s * 90 * Math.sin(k * 3.1), py * 0.75, px, py); g.quadraticCurveTo(px + s * 34 * k, py + 30 * k, px + s * 46 * k, py - 6); g.stroke(); }); g.restore(); }
/** o corpo, com reflexo na água e fios de marionete */
function corpo(g, A, n, x, chao, w, o = {}) {
  const base = n <= 3 ? 0.945 : 0.95, y = chao - (base - 0.5) * w, im = A["zumbi" + n]; g.save(); g.globalAlpha = 0.3; g.translate(x, chao + (base - 0.5) * w * 0.6); g.scale(o.vira ? -1 : 1, -0.6); g.filter = "blur(4px)"; g.drawImage(im, -w / 2, -w / 2, w, w); g.restore();
  por(g, im, x, y, w, { vira: o.vira, r: o.r, ex: o.ex, ey: o.ey });
  if (o.fios) fios(g, juntas(n, x, y, w, o), o.fios, o.puxao ?? 0, o.t ?? 0);
}
/** faísca de ouro no dente */
function brilhoDente(g, x, y, k, tam) { if (k <= 0 || k >= 1) return; const s = Math.sin(k * Math.PI) * tam; brilho(g, x, y, s * 0.9, "#ffd75e", 0.9); g.save(); g.globalCompositeOperation = "lighter"; g.fillStyle = "#fffbe8"; g.translate(x, y); g.rotate(k * 0.9); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, -s * 0.07); g.lineTo(s * (i % 2 ? 0.8 : 1.25), 0); g.lineTo(0, s * 0.07); g.fill(); } g.restore(); }
export default {
  nome: "LORENZO", tam: 176, hero: { x: 925, y: 596, w: 720, rosto: [0.44, 0.12, 0.1], olhos: [[0.391, 0.134], [0.484, 0.1]], corOlho: "#b44dff", luzFim: 0.28, aura: [["#8a2bff", -10, 1.025], ["#ffc84a", 10, 1.015]], foco: [885, 210], forca: 1.1 }, brilhoFim: 0.1,
  olho: { x: 0.287, x2: 0.716, y: 0.55, esc: 0.82, centro: 0.501, alto: 70, raio: 46, brilho: 0.05, luz: "#b44dff", faisca: ["#d9a6ff", "#ffd75e"], linhas: "#d9b3ff", flash: "#ffe9b0" }, D, flashFim: "#ffe08a", explode: OURO,
  arte: ["ceu", "rosto", ...[1, 2, 3, 4, 5, 6].flatMap((i) => ["zumbi" + i, "mao" + i])],
  mundo(g, A, t2, t, f) {
    const k = p(t2, 0, 0.45);
    if (t2 >= SUSTO) { // colado na lente
      const s = t2 - SUSTO, e = ease.outExpo(p(s, 0, 0.16)), w = W * (lerp(1.7, 1.04, e) + s * 0.05), tr = 10 * Math.exp(-s * 5) + 2.5, x = W / 2 + Math.sin(f * 2.7) * tr, y = H / 2 + 46 + Math.cos(f * 3.3) * tr, h = w * 0.6667; por(g, A.rosto, x, y, w, { r: Math.sin(t * 3) * 0.012 });
      const X = (a) => x + (a - 0.5) * w, Y = (b) => y + (b - 0.5) * h; for (const [a, b] of [[0.395, 0.345], [0.625, 0.265]]) brilho(g, X(a), Y(b), 60, "#a83dff", 0.5 + 0.2 * Math.sin(t * 20));
      brilhoDente(g, X(0.475), Y(0.57), p(s, 0.1, 0.36), 130); brilhoDente(g, X(0.64), Y(0.545), p(s, 0.22, 0.46), 110); brilhoDente(g, X(0.555), Y(0.545), p(s, 0.34, 0.9), 420);
      return { tremor: 0.85 * Math.exp(-s * 7) + 0.12, zoom: 0.4 * Math.exp(-s * 12) + ease.in(p(s, 0.42, D - SUSTO)) * 0.35, cx: 0.55, cy: 0.5, brilho: 0.14, ca: 0.002 + 0.01 * Math.exp(-s * 6), flash: Math.exp(-s * 22) * 0.5 + ease.in(p(t2, D - 0.12, D)), flashCor: s < 0.2 ? "#c98bff" : "#ffe08a" };
    }
    const preto = escuro(t2), zoom = 1.12 + t2 * 0.06; pantano(g, A, zoom, 0, 0, t, preto ? 0 : 1 - 0.5 * Math.max(0, Math.sin(t2 * 60)) * p(t2, 1.2, 1.34)); maos(g, A, t2 + 0.05, 0, 8);
    // levanta puxado por fios
    const n = t2 < 0.42 ? 1 : t2 < 0.62 ? 2 : t2 < 0.82 ? 3 : t2 < ESTALO ? 4 : t2 < 1.44 ? 5 : 6, ini = [0, 0, 0.42, 0.62, 0.82, ESTALO, 1.44][n], d = t2 - ini, puxao = Math.exp(-d * 13), estalo = t2 >= ESTALO ? Math.exp(-(t2 - ESTALO) * 9) : 0;
    const passo = t2 < 1.44 ? [W / 2, CHAO, 560, false] : t2 < 1.67 ? [W / 2 - 150, 704, 690, false] : [W / 2 + 130, 1050, 1080, true];
    brilho(g, passo[0], CHAO - 170, 380, "#7a2be0", 0.4); corpo(g, A, n, passo[0] + (n === 5 ? Math.sin(f * 2.9) * 9 * estalo : 0), passo[1], passo[2], { vira: passo[3], fios: n <= 4 ? clamp(t2 / 0.2) : 0, puxao: n > 1 ? puxao : 0, t: t2, ey: n === 6 ? 1 : 1 + puxao * 0.1 * (n > 1 ? 1 : 0), ex: n === 6 ? 1 : 1 - puxao * 0.05 * (n > 1 ? 1 : 0), r: n <= 4 ? Math.sin(t2 * 7) * 0.02 : 0 });
    if (n === 5) { const w = passo[2], x = passo[0] - 0.005 * w, y = CHAO - 0.45 * w - 0.395 * w; brilhoDente(g, x, y, p(t2, ESTALO + 0.04, ESTALO + 0.2), 58); fiosSoltos(g, juntas(4, W / 2, CHAO - 0.45 * w, w), t2 - ESTALO); }
    maos(g, A, t2 + 0.05, 8, 16);
    if (preto) { // só os olhos no escuro, já no próximo lugar
      g.fillStyle = "#020108"; g.fillRect(0, 0, W, H); const i = APAGA.findIndex(([a, b]) => t2 >= a && t2 < b), [x, y, s] = [[W / 2 - 145, 150, 24], [W / 2 + 122, 190, 44], [W / 2, 300, 150]][i]; for (const l of [-1, 1]) { const ex = x + l * s * 1.15, ey = y + l * s * 0.12; brilho(g, ex, ey, s * 1.5, "#8a2bff", 0.8); g.save(); for (const [r, c] of [[0.62, "#b44dff"], [0.46, "#12041f"], [0.33, "#b44dff"], [0.2, "#12041f"], [0.1, "#ffd75e"]]) { g.fillStyle = c; g.beginPath(); g.arc(ex, ey, s * r, 0, 7); g.fill(); } g.restore(); }
    }
    foco(g, W / 2, H / 2, f, { a: 0.28 * (1 - k), r: 430, cor: "#e0bfff", n: 60 }); const acende = APAGA.slice(0, 2).reduce((m, [, b]) => Math.max(m, t2 >= b ? Math.exp(-(t2 - b) * 16) : 0), 0);
    return { zoom: 0.22 * (1 - k) + (preto ? 0 : acende * 0.2), tremor: 0.04 + (n > 1 && n < 5 ? puxao * 0.3 : 0) + estalo * 0.55 + acende * 0.5, brilho: preto ? 0.3 : 0.12, ca: 0.0015 + (estalo + acende) * 0.006, sat: 1, vinheta: 0.6, flash: Math.exp(-t2 * 14) };
  },
  fundo(g, A, u, t) {
    pantano(g, A, 1.35 + u * 0.015, 0, 20, t, 0.75 + 0.25 * Math.sin(t * 17) * Math.sin(t * 5)); brilho(g, 890, 260, 620, "#7a22e0", 0.5); raios(g, 890, 220, t, { cor: "#a04dff", a: 0.24, n: 22 }); raios(g, 890, 220, -t, { cor: "#f5c542", a: 0.2, n: 12, s: 8 });
    const q = rnd(44); for (let i = 0; i < 9; i++) { const x = 560 + i * 92 + (q() - 0.5) * 40, w = 330 + q() * 170, e = ease.back(p(u, 0.05 + q() * 0.2, 0.6)); por(g, A["mao" + (1 + (i * 5) % 6)], x + Math.sin(t * 2 + i) * 7, 640 - w * 0.28 + (1 - e) * 500 + Math.abs(i - 4) * 16, w, { vira: i % 2 === 0, r: (i - 4) * 0.07 + Math.sin(t * 1.7 + i * 2) * 0.05, filtro: "brightness(0.72)" }); } fagulhas(g, u, { n: 46, cores: OURO });
  },
  frente(g, A, u, t) {
    const w = 720 * (1 + u * 0.012), x = 925 + u * 5 + (0.452 - 0.5) * w, y = 596 + (0.157 - 0.5) * w * 1.5; brilhoDente(g, x, y, p(u, 0.25, 0.7), 260); brilhoDente(g, x + 18, y - 6, p(u, 1.35, 1.75), 150);
  },
};
