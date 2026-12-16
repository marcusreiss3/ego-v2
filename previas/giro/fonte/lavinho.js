// Mundo do Lavinho (mítica): campo apagado e a bola sozinha. Uma borboleta pousa nela e, a cada batida de asa, um pedaço
// da festa acende; no silêncio a bola acende por dentro e vira uma revoada. Ele só aparece na reverência.
import * as THREE from "three";
import { W, H, clamp, lerp, p, ease, rnd, novo, tresD, raios, foco, brilho, fagulhas, por, silhueta } from "./motor.js";
const B = 0.46, B0 = 0.95, CALA = B0 + 3 * B, VOO = CALA + 0.62, D = VOO + 0.88; // batida, primeira batida, silêncio, revoada
const CHAO = 610, DB = 214, U = 720 / (2 * 10 * Math.tan((25 * Math.PI) / 180)), OURO = ["#fff3c4", "#f5c542", "#c77dff", "#5fe6ff"];
// ---------- borboletas 3D ----------
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 100), MAX = 1500, asas = []; cam.position.z = 10; cam.lookAt(0, 0, 0);
function prepara(A) {
  for (let k = 1; k <= 4; k++) { const im = A["borboleta" + k], c = novo(256, 342); c.drawImage(im, im.width / 2, 0, im.height * 0.75, im.height, 0, 0, 256, 342); const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
    const g = new THREE.PlaneGeometry(0.75, 1); g.translate(0.375, 0, 0); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, alphaTest: 0.35, toneMapped: false }), MAX); m.frustumCulled = false; asas.push(m); cena.add(m); }
}
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _f = new THREE.Matrix4(), _e = new THREE.Euler(), _c = new THREE.Color();
/** desenha uma nuvem: cada item é { x, y (px), z, s (px), giro, deita, bate (fase), cor } */
function nuvem(g, L, a = 1) {
  if (!L.length || a <= 0) return; const n = [0, 0, 0, 0]; for (const b of L) { const m = asas[b.cor]; if (n[b.cor] + 2 > MAX) continue; const e = (10 - b.z) / 10, s = (b.s / U) * e, ab = 0.18 + (Math.sin(b.bate) * 0.5 + 0.5) * 1.2; _r.makeRotationFromEuler(_e.set(-(b.deita ?? 0.7), 0, b.giro ?? 0, "ZXY")); _m.makeTranslation(((b.x - W / 2) / U) * e, ((H / 2 - b.y) / U) * e, b.z).multiply(_r); for (const l of [1, -1]) { _f.makeRotationY(-ab * l).scale(new THREE.Vector3(l * s, s, s)); const i = n[b.cor]++; m.setMatrixAt(i, _f.premultiply(_m)); m.setColorAt(i, _c.setScalar(0.72 + 0.6 * Math.cos(ab) * (l > 0 ? 1 : 0.86))); } }
  asas.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); g.save(); g.globalAlpha = a; g.drawImage(tresD(cena, cam), 0, 0); g.restore();
}
/** borboletas nascendo de uma silhueta e subindo em espiral */
function nasce(t, x, y, w, h, n, s, o = {}) { const q = rnd(s), L = []; for (let i = 0; i < n; i++) { const a = q(), b = q(), at = q() * (o.espalha ?? 0.16), k = t - at, v = 0.5 + q(), ang = q() * 6.283, c = q(), f = q(); if (k <= 0) continue; const ab = ease.out(clamp(k / 0.5)), px = x + (a - 0.5) * w + Math.cos(ang) * (90 + 250 * v) * ab + Math.sin(k * 3 * v + ang) * 46 + (o.vx ?? 0) * k, py = y + (b - 0.5) * h + Math.sin(ang) * 120 * ab - k * k * 130 * v - k * 190 * v; L.push({ x: px, y: py, z: (f - 0.4) * 5 * ab, s: (o.s ?? 46) * (0.5 + c) * clamp(k / 0.12), giro: Math.sin(ang + k * 2.4 * v) * 0.9, deita: 0.5 + f * 0.6, bate: k * (19 + 9 * v) + ang, cor: c < 0.45 ? 0 : c < 0.72 ? 1 : c < 0.9 ? 2 : 3 }); } return L; }
// ---------- cenário ----------
let luz; const mascara = () => (luz ??= novo());
/** campo apagado; por cima, só o pedaço que a música já acendeu */
function festa(g, A, pan, r, forca = 1) {
  const w = 1960, h = (w * A.ceu.height) / A.ceu.width, x = W / 2 - w / 2 - pan, y = 418 - 0.567 * h; g.drawImage(A.ceu0, x, y, w, h); if (r <= 0 || forca <= 0) return;
  if (r > 1500) { g.save(); g.globalAlpha = forca; g.drawImage(A.ceu, x, y, w, h); g.restore(); return; }
  const m = mascara(); m.globalCompositeOperation = "source-over"; m.clearRect(0, 0, W, H); const q = m.createRadialGradient(W / 2, CHAO - 120, r * 0.55, W / 2, CHAO - 120, r); q.addColorStop(0, "#000"); q.addColorStop(1, "rgba(0,0,0,0)"); m.fillStyle = q; m.fillRect(0, 0, W, H); m.globalCompositeOperation = "source-in"; m.drawImage(A.ceu, x, y, w, h); g.save(); g.globalAlpha = forca; g.drawImage(m.canvas, 0, 0); g.restore();
}
/** anel de luz no gramado a cada batida */
function anel(g, x, y, s, cor, forca = 1) { if (s < 0 || s > 0.9) return; g.save(); g.globalCompositeOperation = "lighter"; const e = ease.out(clamp(s / 0.8)); for (const [c, w, a] of [[cor, 22, 0.35], [cor, 8, 0.8], ["#fff8e0", 2.6, 1]]) { g.strokeStyle = c; g.globalAlpha = a * forca * (1 - s / 0.9) ** 1.3; g.lineWidth = w * (1 - e * 0.6); g.beginPath(); g.ellipse(x, y, 50 + e * 900, (50 + e * 900) * 0.2, 0, 0, 7); g.stroke(); } g.restore(); }
export default {
  mitica: true, nome: "LAVINHO", sub: "MÍTICA", tam: 176, fim: 2.45, metal: ["#ffffff", "#7be9ff", "#ff6fc6", "#fff0fa"], corSub: "#5fe6ff", entraDe: 1.16,
  hero: { x: 762, y: 378, w: 1150, rosto: [0.715, 0.29, 0.12], olhos: [[0.744, 0.309], [0.679, 0.277]], corOlho: "#b46bff", luzFim: 0.2, aura: [["#ffb52e", 0, 1.012]], foco: [1000, 230], forca: 0.5 }, brilhoFim: 0.12, brilhoIni: 0.12, flashIni: 0.7,
  olho: { x: 0.3265, x2: 0.686, y: 0.652, esc: 1.04, centro: 0.506, alto: 10, raio: 44, brilho: 0.05, luz: "#c48bff", faisca: ["#ffe9a8", "#c48bff"], linhas: "#ffe9a8", flash: "#ffe9b0" }, D, flashFim: "#ffe9a8", explode: OURO,
  arte: ["ceu", "ceu0", "asas", ...[1, 2, 3, 4].flatMap((i) => ["borboleta" + i, "fita" + i]), "bola"], prepara,
  mundo(g, A, t2, t, f) {
    const nb = Math.floor((t2 - B0) / B), bat = t2 >= B0 && t2 < CALA ? (t2 - B0 - nb * B) / B : 1, golpe = t2 >= B0 && t2 < CALA ? Math.exp(-bat * 5.5) : 0, mudo = ease.io(p(t2, CALA - 0.06, CALA + 0.14)) * (1 - p(t2, VOO - 0.05, VOO + 0.06)), v = t2 - VOO;
    const aceso = t2 < B0 ? 0 : t2 < CALA ? [330, 700, 1500][Math.min(2, nb)] * lerp(nb ? 0.55 : 0, 1, ease.back(clamp(bat * 2))) : 9999, zoom = 1.02 + t2 * 0.045 + golpe * 0.014 + ease.io(p(t2, CALA, VOO)) * 0.16, X = W / 2;
    g.save(); g.translate(X, CHAO - 120); g.scale(zoom, zoom); g.translate(-X, -(CHAO - 120)); festa(g, A, 0, aceso, 1 - mudo * 0.7);
    for (let i = 0; i < 3; i++) if (t2 >= B0 + i * B) anel(g, X, CHAO, t2 - B0 - i * B, i === 1 ? "#b45bff" : "#ffb52e", 1);
    // a bola: pulsa na batida, flutua no silêncio e acende por dentro
    const sobe = ease.io(p(t2, CALA + 0.04, VOO)), racha = p(t2, CALA + 0.16, VOO), tr = racha * racha * 5, bx = X + Math.sin(f * 2.7) * tr, by = CHAO - DB / 2 - sobe * 74 + Math.cos(f * 3.3) * tr, d = DB * (1 + golpe * 0.035), luz = t2 < B0 ? 0.55 : 0.8 + golpe * 0.25;
    g.save(); g.globalAlpha = 0.6 - sobe * 0.3; g.filter = "blur(9px)"; g.fillStyle = "#03010c"; g.beginPath(); g.ellipse(X, CHAO + 2, 112 - sobe * 22, 17, 0, 0, 7); g.fill(); g.restore();
    brilho(g, bx, by, 330, "#ffb03a", 0.12 + golpe * 0.4 + racha * 0.75); if (racha) raios(g, bx, by, t * 1.6, { cor: "#ffcf6a", a: 0.65 * racha, n: 24 });
    // uma fita de luz abraça a bola quando a festa pega
    for (const [n, at, w, dy, r, vira] of [[1, B0 + B, 760, -20, -0.12, false]]) { const q = t2 - at, e = ease.outExpo(p(q, 0, 0.6)), a = e * (1 - p(t2, CALA - 0.02, CALA + 0.2)); if (a > 0) por(g, A["fita" + n], X, by + dy, w * (0.5 + 0.5 * e), { r: r + Math.sin(t * 1.4 + n) * 0.03, a, vira }); }
    if (v < 0.04) { por(g, A.bola, bx, by, d, { r: 0.18 + sobe * 0.5, ex: 1 + golpe * 0.02, ey: 1 - golpe * 0.02, filtro: `grayscale(1) brightness(${luz})` }); if (racha) { por(g, (A.bolaLuz ??= silhueta(A.bola, "#ffd98a")), bx, by, d, { modo: "lighter", a: racha * 0.85 }); brilho(g, bx, by, d * (0.5 + racha * 0.5), "#ffe9b0", racha * racha); } }
    // uma borboleta só: chega planando no escuro, pousa e bate a asa junto com a música
    if (t2 < VOO) { const e = ease.io(p(t2, 0.04, 0.82)), pousa = p(t2, 0.7, 0.84), vai = ease.in(p(t2, CALA + 0.05, VOO)), px = lerp(1120, X + 4, e) + Math.sin(t2 * 6.5) * 46 * (1 - e) + Math.sin(vai * 5) * 60, py = lerp(120, CHAO - DB - 12, e) - Math.sin(e * 3.14) * 90 + Math.sin(t2 * 11) * 12 * (1 - pousa) - golpe * 5 - vai * 330, abre = t2 < 0.82 || vai > 0 ? t2 * 21 : t2 < B0 ? -1.57 : t2 < CALA ? 1.57 - ease.out(clamp(bat * 1.5)) * 3.14 : -1.57 + p(t2, CALA, CALA + 0.05); brilho(g, px, py, 150, "#ffc04a", 0.5 + golpe * 0.4); nuvem(g, [{ x: px, y: py, z: 0.5, s: lerp(120, 168, e) + golpe * 10, giro: lerp(0.9, 0.12, e) + Math.sin(t2 * 5) * 0.2 * (1 - pousa), deita: lerp(0.5, 0.62, e), bate: abre, cor: 0 }]); const q = rnd(6); g.save(); g.globalCompositeOperation = "lighter"; for (let i = 0; i < 22; i++) { const k = (t2 * 0.9 + i / 22) % 1, r = 1 + q() * 2.4; g.globalAlpha = (1 - k) * 0.8; g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(px + (q() - 0.5) * 90 + k * 24, py + 20 + k * 110, r, 0, 7); g.fill(); } g.restore(); }
    g.restore();
    // a revoada
    if (v > -0.02) {
      const cx = X, cy = (CHAO - 180 - (CHAO - 120)) * zoom + CHAO - 120, vv = Math.max(0, v); brilho(g, cx, cy, 620 * Math.exp(-vv * 4) + 40, "#ffd98a", Math.exp(-vv * 3)); anel(g, X, CHAO + 20, v, "#ffb52e", 1); raios(g, cx, cy, t, { cor: "#ffcf6a", a: 0.5 * Math.exp(-vv * 1.4), n: 24 });
      const M = nasce(v, cx, cy, 120, 120, 150, 71, { s: 62, espalha: 0.06 }), q = rnd(99), cheia = ease.in(p(v, 0.12, D - VOO)); for (let i = 0; i < 1250; i++) { const a = q(), b = q(), c = q(), fz = q(), tom = q(), ym = q(), k = v - 0.01 - b * 0.34; if (k <= 0) continue; const ang = a * 6.283, e = ease.out(clamp(k / 0.5)), z = -6 + fz * 9 + cheia * 5.2 * fz; M.push({ x: lerp(cx, (c - 0.5) * W * 1.7 + W / 2, e) + Math.sin(k * 4 + ang) * 60 * e, y: lerp(cy, lerp(-60, H + 40, ym), e) - k * 26, z, s: (44 + 46 * a) * (0.25 + 0.75 * e) * (1 + cheia * 2.9 * fz), giro: Math.sin(ang + k * 3) * 1.1, deita: 0.3 + fz * 0.6, bate: k * (20 + 10 * a) + ang, cor: tom < 0.5 ? 0 : tom < 0.74 ? 1 : tom < 0.9 ? 2 : 3 }); }
      nuvem(g, M); }
    foco(g, W / 2, H / 2, f, { a: 0.2 * (1 - p(t2, 0, 0.4)), r: 430, cor: "#cfd8ff", n: 50 });
    return { flash: Math.exp(-t2 * 13) + golpe * 0.05 + (v > 0 ? Math.exp(-v * 11) * 0.6 : 0) + ease.in(p(t2, D - 0.2, D)), flashCor: "#ffe9a8", tremor: golpe * 0.16 + (v > 0 ? 0.6 * Math.exp(-v * 5) : 0), brilho: 0.14 + golpe * 0.06, sat: 1 - mudo * 0.4, ca: 0.0012, vinheta: 0.5 + mudo * 0.2, zoom: v > 0 ? ease.in(p(v, 0.5, D - VOO)) * 0.16 : 0, cx: 0.5, cy: 0.5 };
  },
  fundo(g, A, u, t) {
    const bat = Math.exp(-(((u + 0.02) % B) / B) * 5); festa(g, A, 190, 9999); g.save(); g.globalAlpha = 0.36; g.fillStyle = "#0a0326"; g.fillRect(0, 0, W, H); g.restore(); raios(g, 950, 300, t, { cor: "#ffb52e", a: 0.26 + bat * 0.08, n: 22 }); brilho(g, 950, 320, 620, "#8a2be0", 0.4);
    // as borboletas se juntam e formam as asas
    const k = ease.back(p(u, 0.1, 0.75)), abre = k * (1 + Math.sin(Math.max(0, u - 0.75) * 3.2) * 0.045), im = A.asas, w = 1340, h = (w * im.height) / im.width, cx = 950, cy = 345; g.save(); const es = g.createRadialGradient(cx, cy, 60, cx, cy, 640); es.addColorStop(0, "rgba(6,2,20,.92)"); es.addColorStop(0.6, "rgba(6,2,22,.72)"); es.addColorStop(1, "rgba(6,2,22,0)"); g.globalAlpha = p(u, 0.02, 0.3); g.fillStyle = es; g.fillRect(0, 0, W, H); g.restore(); for (const l of [0, 1]) { g.save(); g.globalCompositeOperation = "lighter"; g.translate(cx, cy); g.scale(abre, 0.82 + 0.18 * k); g.globalAlpha = clamp(p(u, 0.06, 0.4) * (0.86 + bat * 0.14)); g.drawImage(im, (l * im.width) / 2, 0, im.width / 2, im.height, l ? 0 : -w / 2, -h / 2, w / 2, h); g.restore(); }
    nuvem(g, revoada(u).filter((b) => b.z < -0.5)); fagulhas(g, u, { n: 18, cores: OURO });
  },
  frente(g, A, u, t) { nuvem(g, revoada(u).filter((b) => b.z >= -0.5)); },
};
/** abre a cortina de borboletas: saem do centro para fora e umas poucas ficam passeando */
function revoada(u) { const q = rnd(99), L = []; for (let i = 0; i < 620; i++) { const a = q(), b = q(), c = q(), fz = q(), ang = a * 6.283, fica = i % 12 === 0, v = 0.6 + b, e = ease.out(clamp(u / 0.85)), d = fica ? 260 + 420 * b + u * 14 : 60 + 520 * b + e * 1250 * v; if (!fica && u > 1) continue; const x = 780 + Math.cos(ang + (fica ? u * 0.25 : u * 0.6)) * d * 1.15, y = 330 + Math.sin(ang + (fica ? u * 0.25 : u * 0.6)) * d * 0.7 + Math.sin(u * 2 + ang) * 14, z = fica ? -4 + fz * 2.5 : -2 + fz * 8; L.push({ x, y, z, s: (fica ? 40 : 70) * (0.6 + c) * (fica ? 1 : 1 + fz * 1.4 * (1 - e * 0.4)), giro: ang - 1.57 + Math.sin(u * 3 + ang) * 0.4, deita: 0.45 + fz * 0.6, bate: u * (16 + 9 * b) + ang, cor: c < 0.5 ? 0 : c < 0.74 ? 1 : c < 0.9 ? 2 : 3 }); } return L; }
