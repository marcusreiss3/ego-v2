// Mundo do Gagamaru: mata sob a lua, o chute vem como meteoro, ele se estica inteiro e a luva agarra a bola na cara da câmera.
import { W, H, clamp, lerp, p, ease, rnd, raios, foco, brilho, fagulhas, velocidade, por, cobre, silhueta } from "./motor.js";
const D = 2.35, VOA = 0.62, PEGA0 = 1.24, AGARRA = 1.42, PALMA = 1.92, GELO = ["#e9fffb", "#8ff0e6", "#ffffff"], LUA = [0.505, 0.385];
/** cenário com a lua num ponto da tela */
function mata(g, A, z, x, y, o = {}) { const im = A.ceu, w = W * z, h = (w * im.height) / im.width; por(g, im, x + (0.5 - LUA[0]) * w, y + (0.5 - LUA[1]) * h, w, o); }
/** vagalumes */
function vagalumes(g, t, n, s) { const q = rnd(s); for (let i = 0; i < n; i++) { const x = q() * W + Math.sin(t * (0.6 + q()) + i) * 40, y = H * (0.35 + q() * 0.6) - t * 20 * q() + Math.cos(t * 1.3 + i * 2) * 18; brilho(g, x, y, 10 + q() * 16, "#b8ffd9", 0.35 + 0.5 * Math.abs(Math.sin(t * 2.2 + i * 1.7))); } }
/** bola em chamas brancas: o cometa aponta para longe do destino */
function cometa(g, A, x, y, d, ang, f, forca = 1) { g.save(); g.translate(x, y); g.rotate(ang); g.globalCompositeOperation = "lighter"; const q = rnd(Math.floor(f) + 3); for (let i = 0; i < 16; i++) { const l = d * (1.6 + q() * 3.4) * forca, e = (q() - 0.5) * d * 0.95, gr = g.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, i % 3 ? "rgba(140,245,235,.75)" : "rgba(255,255,255,.95)"); gr.addColorStop(1, "rgba(20,90,110,0)"); g.fillStyle = gr; g.beginPath(); g.moveTo(0, e - d * 0.09); g.lineTo(l, e * 1.5); g.lineTo(0, e + d * 0.09); g.fill(); } g.restore(); brilho(g, x, y, d * 1.25, "#7df0e4", 0.7); por(g, A.bola, x, y, d, { r: f * 0.6, filtro: "grayscale(1)" }); }
const aneis = (g, t, x, y, n, v, cor = "#dffffa") => { g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = cor; for (let i = 0; i < n; i++) { const k = t - i * 0.05; if (k <= 0) continue; g.globalAlpha = clamp(1 - k / 0.5); g.lineWidth = 16 * clamp(1 - k / 0.45) + 1; g.beginPath(); g.ellipse(x, y, 90 + k * v, 80 + k * v * 0.86, 0, 0, 7); g.stroke(); } g.restore(); };
/** folhas arrancadas pelo vento do impacto */
function folhas(g, t, x, y, n, s) { const q = rnd(s); g.save(); for (let i = 0; i < n; i++) { const a = q() * 6.283, v = 300 + q() * 1100, e = ease.out(clamp(t / 0.9)), tam = 7 + q() * 15; g.save(); g.translate(x + Math.cos(a) * v * e, y + Math.sin(a) * v * 0.7 * e + 160 * t * t); g.rotate(a + t * 9 * (q() - 0.5)); g.scale(1, 0.35 + Math.abs(Math.sin(t * 7 + i)) * 0.5); g.globalAlpha = clamp(t * 20) * clamp(1.5 - t); g.fillStyle = i % 4 ? "#06272c" : "#2c8f83"; g.beginPath(); g.moveTo(-tam, 0); g.quadraticCurveTo(0, -tam * 0.8, tam, 0); g.quadraticCurveTo(0, tam * 0.8, -tam, 0); g.fill(); g.restore(); } g.restore(); }
export default {
  nome: "GAGAMARU", tam: 148, hero: { x: 935, y: 542, w: 770, rosto: [0.494, 0.26, 0.15], olhos: [], aura: [["#3fe0d2", -10, 1.03], ["#e9fffb", 9, 1.018]], foco: [925, 250], forca: 0.55 }, brilhoFim: 0.1, brilhoIni: 0.04, flashIni: 0.1, atraso: 0.14,
  olho: { x: 0.2765, x2: 0.7255, y: 0.574, esc: 0.75, centro: 0.5, alto: 110, raio: 46, brilho: 0.06, luz: "#49efe0", faisca: ["#b8ffd9", "#8ff0e6"], linhas: "#c8fff6", flash: "#c9fff6" }, D, flashFim: "#d8fff8", explode: GELO,
  arte: ["ceu", "bola", "fera", "galhos", "palma", "luva1", "luva2", "defesa1", "defesa2", "defesa3", "defesa4"],
  mundo(g, A, t2, t, f) {
    const k = p(t2, 0, 0.45);
    if (t2 < VOA) { // atravessa a mata; na lua, o chute
      const chute = p(t2, 0.3, VOA), e = ease.in(chute); mata(g, A, 1.2 + t2 * 0.35, W / 2, 300); vagalumes(g, t, 16, 4);
      if (chute) { raios(g, W / 2, 300, t * 2, { cor: "#3fb8ae", a: 0.4 * chute, n: 20 }); cometa(g, A, W / 2 + Math.sin(chute * 5) * 46 * (1 - e), 300 + e * 40, lerp(8, 170, e), -1.2 + chute * 0.3, f, 0.5 + e); }
      const z = 1.05 + ease.in(p(t2, 0, 0.5)) * 2.2; por(g, A.galhos, W / 2, H / 2, W * z, { a: clamp(1 - p(t2, 0.38, 0.52)) }); foco(g, W / 2, 300, f, { a: 0.25 + chute * 0.45, r: 430, cor: "#dffffa", n: 70 });
      return { zoom: 0.22 * (1 - k) + e * 0.25, cy: 0.42, tremor: 0.06 + e * 0.35, brilho: 0.08, flash: Math.exp(-t2 * 14) + Math.exp(-Math.abs(t2 - 0.31) * 40) * 0.5 };
    }
    if (t2 < PEGA0) { // de lado: encolhe como mola e se estica inteiro
      const s = t2 - VOA, mola = p(s, 0, 0.17), n = s < 0.19 ? 1 : s < 0.27 ? 2 : s < 0.41 ? 3 : 4, voo = p(s, 0.19, PEGA0 - VOA), ev = ease.out(voo), w = 900, estica = n === 1 ? 0 : Math.exp(-(s - 0.19) * 9), x = n === 1 ? 390 : lerp(400, 720, ev), y = n === 1 ? 430 + mola * 14 : lerp(420, 330, ev);
      mata(g, A, 1.75, W * 0.62 - s * 520, 250, { filtro: n > 1 ? "blur(5px)" : "none" }); g.save(); g.globalAlpha = 0.35; g.fillStyle = "#01161c"; g.fillRect(0, 0, W, H); g.restore(); vagalumes(g, t, 8, 4);
      if (n > 1) { velocidade(g, f, { a: 0.65, n: 44, cor: "#bffff5", modo: "lighter" }); por(g, A.fera, x - 150 + voo * 60, y + 10 + Math.sin(t * 9) * 8, 1180 * lerp(0.6, 1, ease.out(p(s, 0.19, 0.4))), { vira: true, a: 0.92 * p(s, 0.2, 0.3), r: -0.08 }); brilho(g, x, y, 420, "#39d6c8", 0.3); }
      else { brilho(g, x - 10, y + 110, 120 + mola * 220, "#57efe0", 0.55 * mola); for (let i = 0; i < 18; i++) { const q = rnd(i + 2), a = q() * 6.28, d = (1 - ((s * 4 + q()) % 1)) * 330; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = mola; g.strokeStyle = "#bffff5"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + Math.cos(a) * d, y + 60 + Math.sin(a) * d * 0.7); g.lineTo(x + Math.cos(a) * (d + 40), y + 60 + Math.sin(a) * (d + 40) * 0.7); g.stroke(); g.restore(); } }
      const im = A["defesa" + n]; if (n > 1) for (let i = 3; i > 0; i--) por(g, (A["sd" + n] ??= silhueta(im, "#49efe0")), x - i * 62, y + i * 12, w, { a: 0.26 / i, modo: "lighter", ex: 1 + estica * 0.45 });
      por(g, im, x, y, w, n === 1 ? { ex: 1 + mola * 0.07, ey: 1 - mola * 0.13 } : { ex: 1 + estica * 0.45, ey: 1 - estica * 0.2 });
      if (n === 2) folhas(g, s - 0.19, 260, 620, 24, 6); if (s > 0.3) { const c = ease.in(p(s, 0.3, PEGA0 - VOA)); cometa(g, A, lerp(1420, 1215, c), lerp(20, 130, c), 112, -0.7, f, 0.9); }
      return { tremor: n === 1 ? mola * 0.35 : 0.25 + estica * 0.5, zoom: estica * 0.18, brilho: 0.16, cx: x / W, cy: y / H, flash: Math.exp(-s * 18) * 0.5 + (n === 2 ? 0.2 : 0) };
    }
    // a luva entra na frente da lente e mata o chute
    const s = t2 - PEGA0, pos = t2 - AGARRA, pegou = pos >= 0, vem = p(t2, PEGA0, AGARRA), BX = 690, BY = 330; mata(g, A, 1.35 + s * 0.06, W / 2, 300, { filtro: "blur(3px) brightness(0.8)" }); raios(g, BX, BY, t * 2, { cor: "#7df0e4", a: pegou ? 0.5 : 0.3, n: 24 }); foco(g, BX, BY, f, { a: 0.8, r: pegou ? 430 : 330, cor: "#e9fffb", n: 110 });
    const forca = pegou ? Math.exp(-pos * 5) : 0, recuo = forca * 60, lw = 860 * (pegou ? 1 + Math.exp(-pos * 14) * 0.12 + pos * 0.05 : lerp(0.78, 1, ease.out(vem))), tr = forca * 13;
    // no desenho, a bola agarrada fica em (0.535, 0.43) da luva
    const gx = BX - (0.535 - 0.5) * lw, gy = BY - (0.43 - 0.5) * lw * (1024 / 768);
    if (!pegou) { const e = ease.in(vem); cometa(g, A, lerp(560, BX, e), lerp(170, BY, e), lerp(120, 430, e), -2.1, f, 1); const ent = ease.out(vem); por(g, A.luva1, gx - (1 - ent) * 620, gy + (1 - ent) * 560, lw, { r: (1 - ent) * -0.25 }); }
    else { brilho(g, BX, BY, 520, "#7df0e4", 0.4 + forca * 0.5); por(g, A.luva2, gx + Math.sin(f * 2.9) * tr + recuo * 0.5, gy + Math.cos(f * 3.7) * tr + recuo * 0.4, lw); aneis(g, pos, BX, BY, 4, 2300); folhas(g, pos, BX, BY, 46, 8); fagulhas(g, pos, { tipo: "explode", x: BX, y: BY, n: 110, v: 1300, cores: GELO }); brilho(g, BX, BY, 460, "#ffffff", Math.exp(-pos * 11)); }
    // e a palma vem tapar a tela
    const tapa = p(t2, PALMA, D - 0.04); if (tapa) { const e = ease.in(tapa), w = lerp(1000, 3300, e); g.save(); g.globalAlpha = 0.5 * e; g.fillStyle = "#01161c"; g.fillRect(0, 0, W, H); g.restore(); por(g, A.palma, W / 2 + lerp(160, 0, e), lerp(H + 800, H / 2 - 0.06 * w, ease.out(tapa)), w, { r: lerp(0.22, 0, e) }); }
    return { tremor: pegou ? 0.95 * Math.exp(-pos * 5) + 0.06 + tapa * 0.2 : 0.25, zoom: pegou ? 0.35 * Math.exp(-pos * 9) : vem * 0.16, brilho: tapa ? 0.05 : 0.18, cx: BX / W, cy: BY / H, ca: 0.0015 + forca * 0.006, flash: pegou ? Math.exp(-pos * 15) * 0.75 : Math.exp(-s * 20) * 0.3, flashCor: "#e9fffb" };
  },
  fundo(g, A, u, t) {
    mata(g, A, 1.55 + u * 0.015, 925, 250); brilho(g, 925, 250, 560, "#49d8c8", 0.4); raios(g, 925, 250, t, { cor: "#8ff0e6", a: 0.2, n: 22 }); vagalumes(g, t, 18, 7);
    const e = ease.outExpo(p(u, 0.1, 0.9)); por(g, A.fera, 640 + (1 - e) * 260 + Math.sin(t * 1.5) * 8, 235 + Math.sin(t * 1.9) * 9, 1180, { a: 0.9 * p(u, 0.1, 0.3), r: Math.sin(t * 1.3) * 0.012 }); fagulhas(g, u, { n: 30, cores: GELO });
  },
  frente(g, A, u, t) {
    por(g, A.galhos, W / 2, H / 2, W * (1.3 + u * 0.02), { filtro: "blur(3px)", a: 0.95 });
    // a palma sai da frente
    const e = p(u, 0, 0.4); if (e < 1) { const k = Math.pow(e, 1.5), w = lerp(3300, 1150, k); por(g, A.palma, W / 2 - k * 900, H / 2 - 0.06 * w + k * 820, w, { r: -k * 0.7 }); }
  },
};
