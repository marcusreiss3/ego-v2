// Mundo do Barou: o leão de fogo caça na savana, salta na câmera e três garras rasgam a tela; atrás do rasgo, o rei.
import { W, H, clamp, lerp, p, ease, rnd, novo, raios, foco, brilho, fagulhas, velocidade, por, cobre } from "./motor.js";
const D = 2.2, SALTA = 0.98, BOTE = 1.6, GARRA = [1.68, 1.75, 1.82], HORIZ = 0.684, INC = 0.5, CORTES = [340, 640, 940];
const FOGO = ["#ffd27a", "#ff7a1f", "#ff3b1a"];
let tela; // último quadro antes do rasgo
const xCorte = (i, y) => CORTES[i] + (H / 2 - y) * INC;
/** chão correndo: a parte de baixo do cenário passa rápido e borrada, a lua fica */
function savana(g, A, corre, vel, z = 1) {
  const im = A.ceu, w = W * 1.12 * z, h = (w * im.height) / im.width, hy = 500, top = hy - h * HORIZ; g.drawImage(im, W / 2 - w / 2 - corre * 0.01, top, w, h);
  if (!vel) return; g.save(); g.beginPath(); g.rect(0, hy + 4, W, H); g.clip(); const gw = w * 1.5, gh = h * 1.5, gy = hy - gh * HORIZ;
  for (let i = 0; i < 6; i++) { g.globalAlpha = 1 / (i + 1); const x = -((((corre + i * vel) % (gw * 2)) + gw * 2) % (gw * 2)); for (let k = 0; k < 3; k++) { g.save(); g.translate(x + k * gw + (k % 2 ? gw : 0), 0); g.scale(k % 2 ? -1 : 1, 1); g.drawImage(im, 0, gy, gw + 1, gh); g.restore(); } } g.restore();
}
/** labaredas no chão, cada uma com seu tamanho e ritmo */
function labaredas(g, A, t, y, n, s, esc = 1, a = 1) { const q = rnd(s); for (let i = 0; i < n; i++) { const c = [1, 6, 6, 4, 1][i % 5], x = (i + 0.5) * (W / n) + (q() - 0.5) * 70, f = q() * 6, k = Math.floor(t * 12) / 12, h = (0.7 + q() * 0.6) * esc, w = 250 * h; por(g, A["chama" + c], x, y - w * 0.22 + Math.sin(k * 9 + f) * 6, w, { ex: 1 + Math.sin(k * 11 + f) * 0.08, ey: 1 + Math.sin(k * 14 + f * 2) * 0.16, vira: Math.floor(k * 6 + f) % 2 === 0, a }); } }
/** rasgo de garra: lasca curva, fina nas pontas */
function garra(g, i, k, a) {
  if (k <= 0 || a <= 0) return; const y0 = -60, y1 = lerp(-60, H + 60, ease.out(clamp(k))); g.save(); g.globalCompositeOperation = "lighter";
  for (const [cor, e, al] of [["#ff2a0c", 64, 0.4], ["#ff8a2a", 32, 0.8], ["#fffbe8", 13, 1]]) { g.globalAlpha = al * a; g.fillStyle = cor; g.beginPath(); for (const l of [-1, 1]) for (let j = 0; j <= 20; j++) { const q = l < 0 ? j / 20 : 1 - j / 20, y = lerp(y0, y1, q), m = Math.sin(q * Math.PI) ** 0.7 * e * 0.5; g.lineTo(xCorte(i, y) + l * m, y); } g.fill(); } g.restore();
}
export default {
  nome: "BAROU", tam: 205, hero: { x: 925, y: 566, w: 770, rosto: [0.447, 0.286, 0.2], olhos: [[0.409, 0.294], [0.492, 0.284]], corOlho: "#ff5a26", luzFim: 0.3, aura: [["#ff2a12", -10, 1.035], ["#ffae2e", 10, 1.02]], foco: [900, 320], forca: 0.22 }, brilhoFim: 0.16, flashIni: 0.25, atraso: 0.16,
  olho: { x: 0.297, x2: 0.701, y: 0.635, esc: 1.05, centro: 0.499, alto: 20, raio: 50, brilho: 0.06, luz: "#ff4a1a", faisca: ["#ffb24a", "#ff4a1a"], linhas: "#ff8a6a", flash: "#ffd2a0" }, D, flashFim: "#ffb27a", explode: FOGO,
  arte: ["ceu", "salto", ...[1, 2, 3, 4, 5, 6].flatMap((i) => ["leao" + i, "chama" + i])],
  mundo(g, A, t2, t, f) {
    const k = p(t2, 0, 0.45);
    if (t2 < SALTA) { // galope de lado, câmera correndo junto
      const prep = ease.in(p(t2, 0.8, SALTA)), x = lerp(-240, 600, ease.out(p(t2, 0, 0.5))) + prep * 420, w = 800, n = (Math.floor(t2 * 15) % 6) + 1, pulo = [0, -6, -22, -8, 0, -2][n - 1] - prep * 190, cy = 640 - 0.32 * w + pulo;
      savana(g, A, t2 * 3000, 30); g.save(); g.globalAlpha = 0.5; g.filter = "blur(9px)"; g.fillStyle = "#120204"; g.beginPath(); g.ellipse(x, 644, 270, 20, 0, 0, 7); g.fill(); g.restore(); brilho(g, x, cy, 430, "#ff3a12", 0.4);
      for (let i = 4; i > 0; i--) { const q = rnd(i + Math.floor(t2 * 12) * 7); por(g, A["chama" + (i % 2 ? 2 : 5)], x - 170 - i * 105, cy + 20 + (q() - 0.5) * 90, 330 - i * 28, { a: 0.9 - i * 0.17, ey: 0.7 + q() * 0.5, r: i % 2 ? 0 : 1.1 + q() * 0.5 }); }
      por(g, A["leao" + n], x, cy, w, { r: -prep * 0.22 }); if (n === 4 || n === 6) for (const dx of [180, 60]) por(g, A.chama6, x + dx, 628, 190, { a: 0.9 });
      velocidade(g, f, { a: 0.4, n: 26, cor: "#ff9a5a", modo: "lighter" }); fagulhas(g, t2 * 3, { n: 46, cores: FOGO });
      foco(g, W / 2, H / 2, f, { a: 0.3 * (1 - k), r: 430, cor: "#ffd0a8", n: 60 });
      return { zoom: 0.22 * (1 - k) + prep * 0.3, tremor: 0.18 + (n === 4 ? 0.2 : 0), brilho: 0.3, flash: Math.exp(-t2 * 14) + ease.in(p(t2, SALTA - 0.07, SALTA)) * 0.8 };
    }
    // salto de frente: chega, o tempo estica no ar, e ataca
    const s = t2 - SALTA, chega = ease.outExpo(p(s, 0, 0.34)), ataca = ease.in(p(t2, BOTE, GARRA[0] + 0.04)), w = lerp(260, 900, chega) + s * 90 + ataca * 620, y = lerp(560, 372, chega) + ataca * 30, tr = Math.sin(f * 2.7) * 5 * (1 - ataca * 0.5);
    savana(g, A, 2900, 0, 1.25 + s * 0.1); brilho(g, W / 2, 300, 640, "#ff2a0c", 0.5); raios(g, W / 2, 330, t, { cor: "#ff6a24", a: 0.45, n: 24 }); foco(g, W / 2, 350, f, { a: 0.75, r: 400, cor: "#ffc79a", n: 90 });
    labaredas(g, A, t, H + 10, 9, 3, 1.25); for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 0.7; por(g, A["chama" + (i % 2 ? 3 : 5)], W / 2 + Math.cos(a) * w * 0.52, y - 40 + Math.sin(a) * w * 0.3, 260 * chega, { r: a + 1.4, a: 0.85 }); }
    por(g, A.salto, W / 2 + tr, y, w, { ey: 1 + Math.sin(t * 22) * 0.008 }); for (const l of [-1, 1]) brilho(g, W / 2 + tr + l * w * 0.063, y - w * 0.099, w * 0.07, "#ff4a12", 0.8); brilho(g, W / 2 + tr, y + w * 0.065, w * 0.12, "#ff6a1a", 0.5); fagulhas(g, s, { tipo: "explode", x: W / 2, y: 360, n: 80, v: 1200, cores: FOGO });
    let bate = 0; GARRA.forEach((q, i) => { const d = t2 - q; if (d > 0) { garra(g, i, d / 0.09, 1); bate = Math.max(bate, Math.exp(-d * 12)); } });
    if (t2 > GARRA[2] + 0.1) { tela ??= novo(); tela.globalCompositeOperation = "copy"; tela.drawImage(g.canvas, 0, 0); }
    return { tremor: 0.2 + Math.exp(-s * 8) * 0.5 + bate * 0.6, zoom: Math.exp(-s * 9) * 0.35, brilho: 0.26, ca: 0.0015 + bate * 0.008, flash: Math.exp(-s * 16) * 0.8 + bate * 0.34, flashCor: s < 0.4 ? "#ff9a5a" : "#fff0d0", sat: 1, cy: 0.5 };
  },
  fundo(g, A, u, t) {
    const im = A.ceu, w = 1720 + u * 20, h = (w * im.height) / im.width; g.drawImage(im, 890 - w * 0.5, 285 - h * 0.26, w, h); brilho(g, 890, 280, 560, "#ff2a10", 0.5); raios(g, 890, 280, t, { cor: "#ff5a22", a: 0.3, n: 22 }); raios(g, 890, 280, -t, { cor: "#f5c542", a: 0.2, n: 12, s: 8 });
    por(g, A.salto, 890, 330 + Math.sin(t * 1.8) * 5, 1400 * (1 + Math.sin(t * 2) * 0.006), { a: 0.62, filtro: "brightness(0.8)" }); labaredas(g, A, t, H - 20, 8, 6, 1.35); fagulhas(g, u, { n: 60, cores: FOGO });
  },
  frente(g, A, u, t) {
    labaredas(g, A, u + 0.4, H + 62, 9, 14, 0.95, 0.95); fagulhas(g, u * 1.4 + 3, { n: 26, cores: FOGO, s: 31 });
    // a cena anterior, cortada em quatro tiras, escorrega para fora
    const e = Math.pow(p(u, 0.02, 0.42), 2.1) + p(u, 0, 0.1) * 0.02; if (!tela || u > 0.42) return; const n = Math.hypot(INC, 1), dx = -INC / n, dy = 1 / n;
    for (let j = 0; j < 4; j++) { const s = j % 2 ? -1 : 1, lado = [-1.35, -1, 1, 1.35][j], ox = s * dx * e * 210 + lado * (9 * p(u, 0, 0.06) + e * 1250), oy = s * dy * e * 210, b = (i, l) => [[xCorte(i, -H) + l, -H], [xCorte(i, 2 * H) + l, 2 * H]], L = j ? b(j - 1, 0) : [[-W, -H], [-W, 2 * H]], R = j < 3 ? b(j, 0) : [[2 * W, -H], [2 * W, 2 * H]];
      g.save(); g.translate(ox, oy); g.beginPath(); g.moveTo(...L[0]); g.lineTo(...R[0]); g.lineTo(...R[1]); g.lineTo(...L[1]); g.closePath(); g.save(); g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 30; g.fillStyle = "#200"; g.fill(); g.restore(); g.save(); g.clip(); for (const ky of [-1, 0, 1]) for (const kx of [-1, 0, 1]) { g.save(); g.translate(kx ? (kx < 0 ? 0 : 2 * W) : 0, ky ? (ky < 0 ? 0 : 2 * H) : 0); g.scale(kx ? -1 : 1, ky ? -1 : 1); g.drawImage(tela.canvas, 0, 0); g.restore(); } g.restore(); // espelhada em volta: a tira não mostra a beira da imagem
      g.globalCompositeOperation = "lighter"; g.lineWidth = 7; g.strokeStyle = "#ff7a2a"; g.shadowColor = "#ff3a0a"; g.shadowBlur = 22; for (const P of [j ? L : null, j < 3 ? R : null]) if (P) { g.beginPath(); g.moveTo(...P[0]); g.lineTo(...P[1]); g.stroke(); } g.restore(); }
  },
};
