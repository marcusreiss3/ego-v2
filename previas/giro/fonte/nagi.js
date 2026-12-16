// Mundo do Nagi: gravidade zero. A bola despenca, ele mata no ar e o tempo para; da tinta levanta o monstro.
import * as THREE from "three";
import { W, H, clamp, lerp, p, ease, rnd, tresD, raios, foco, brilho, fagulhas, por, cobre } from "./motor.js";
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 100), cristais = [];
const PARA = 0.6, TINTA = 1.02, SOBE = 1.08, RUGE = 1.6, BOTE = 1.98, D = 2.2, BX = W / 2, BY = 372;
function prepara() {
  cena.add(new THREE.HemisphereLight("#eaf6ff", "#1a2c55", 1.6)); const l = new THREE.DirectionalLight("#ffffff", 3.2); l.position.set(-3, 5, 4); cena.add(l); const az = new THREE.DirectionalLight("#4aa8ff", 2.4); az.position.set(5, -2, 2); cena.add(az);
  const vidro = new THREE.MeshPhongMaterial({ color: "#a9c8ee", specular: "#ffffff", shininess: 90, flatShading: true, transparent: true, opacity: 0.88 }), agua = new THREE.MeshPhongMaterial({ color: "#7fb6e8", specular: "#ffffff", shininess: 160, transparent: true, opacity: 0.8 }), oc = new THREE.OctahedronGeometry(0.5, 0), es = new THREE.SphereGeometry(0.28, 20, 14), q = rnd(23);
  for (let i = 0; i < 110; i++) { const gota = i % 3 === 0, m = new THREE.Mesh(gota ? es : oc, gota ? agua : vidro), s = 0.14 + q() * 0.4; m.scale.set(gota ? s : s * 0.45, gota ? s * (1 + q() * 0.3) : s * (1 + q() * 1.5), gota ? s : s * 0.3); m.userData = { x: (q() - 0.5) * 15, y: (q() - 0.5) * 10, z: -5 + q() * 11, v: 0.25 + q() * 0.8, rx: q() * 6, ry: q() * 6, w: (q() - 0.5) * 2.4, a: q() * 6.283, r: 2 + q() * 4, q: q() }; cristais.push(m); cena.add(m); }
}
/** tempo interno: corre, congela quando a bola para e volta torto com a tinta */
function chuva(tt, puxa) {
  cam.position.set(0, 0, 8); cam.lookAt(0, 0, 0);
  for (const m of cristais) { const u = m.userData, y = ((u.y + tt * u.v * 1.6 + 5) % 10 + 10) % 10 - 5, a = u.a + puxa * 3.2 * (0.6 + u.q), R = u.r * (1 - puxa * 0.25); m.visible = true; m.position.set(lerp(u.x, Math.cos(a) * R * 1.5, puxa), lerp(y, Math.sin(a) * R, puxa), u.z * (1 - puxa * 0.6)); m.rotation.set(u.rx + tt * u.w, u.ry + tt * u.w * 1.3 + puxa * 4, 0); }
  return tresD(cena, cam);
}
function solta(u, frente) {
  cam.position.set(0, 0, 8); cam.lookAt(0, 0, 0); const e = ease.outExpo(p(u, 0, 1));
  for (const m of cristais) { const d = m.userData, perto = d.q > 0.84; m.visible = perto === frente; const a = d.a + u * 0.06, R = (0.8 + d.r) * e; m.position.set(Math.cos(a) * R * 1.35 + 1.7, Math.sin(a) * R * 0.95 + u * 0.22 * d.v, perto ? 3 + d.q * 1.5 : -2 + d.q * 2); m.rotation.set(d.rx + u * d.w * 0.6, d.ry + u * d.w, 0); }
  return tresD(cena, cam);
}
function monstro(g, A, n, x, y, w, o = {}) { por(g, A["monstro" + n], x, y, w, o); const h = w / 0.75, ey = n === 1 ? 0.308 : 0.237, dx = (n === 1 ? 0.05 : 0.047) * w, k = o.olhos ?? 1; for (const s of [-1, 1]) brilho(g, x + s * dx, y + (ey - 0.5) * h, w * 0.085 * k, "#6fcbff", 0.85 * (o.a ?? 1)); if (n === 2) brilho(g, x, y + (0.335 - 0.5) * h, w * 0.2 * k, "#3aa0ff", 0.6 * (o.a ?? 1)); }
/** jatos de tinta saindo de um ponto, cada um com seu desenho e atraso */
function jatos(g, A, t, x, y, raio, n, s, abre = 0) { const q = rnd(s); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + q() * 0.5, at = q() * 0.14, e = ease.outExpo(p(t, at, at + 0.4)), w = raio * (0.75 + q() * 0.6) * e; if (e > 0.01) por(g, A["tinta" + ((i % 6) + 1)], x + Math.cos(a) * (w * 0.5 + abre * e), y + Math.sin(a) * (w * 0.45 + abre * 0.55 * e), w, { r: a + (q() - 0.5) * 0.8 + t * 0.12, vira: q() > 0.5 }); } }
const ondas = (g, t, x, y, cor, n, v) => { g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = cor; for (let i = 0; i < n; i++) { const k = t - i * 0.07; if (k <= 0) continue; g.globalAlpha = clamp(1 - k / 0.55); g.lineWidth = 7 * clamp(1 - k / 0.5) + 1; g.beginPath(); g.ellipse(x, y, 60 + k * v, (60 + k * v) * 0.9, 0, 0, 7); g.stroke(); } g.restore(); };
const heroiW = (u) => 640 * lerp(1.75, 1, ease.outExpo(p(u, 0, 0.42))) * (1 + u * 0.012);
export default {
  nome: "NAGI", tam: 225, hero: { x: 885, y: 508, w: 640, rosto: [0.52, 0.22, 0.17], olhos: [[0.423, 0.198], [0.558, 0.201]], corOlho: "#8fd8ff", aura: [["#4ab4ff", -10, 1.035], ["#dff3ff", 9, 1.02]], foco: [885, 270], forca: 1.5 }, brilhoFim: 0.16,
  olho: { x: 0.239, x2: 0.761, y: 0.59, esc: 0.8, centro: 0.5, alto: 70, raio: 90, brilho: 0.05, luz: "#7fd0ff", faisca: ["#bfe8ff", "#ffffff"], linhas: "#cfe6ff", flash: "#e6f6ff" }, D, flashFim: "#e3f4ff", explode: ["#ffffff", "#7fd0ff"],
  arte: ["ceu", "bola", "monstro1", "monstro2", ...[1, 2, 3, 4, 5, 6].map((i) => "tinta" + i)], prepara,
  mundo(g, A, t2, t, f) {
    const gelo = t2 >= PARA && t2 < TINTA, tt = t2 < PARA ? t2 : PARA, puxa = ease.io(p(t2, TINTA, RUGE + 0.2)), k = p(t2, 0, 0.45), pos = t2 - PARA, treva = p(t2, TINTA, RUGE), ruge = t2 >= RUGE, rp = t2 - RUGE;
    cobre(g, A.ceu, { z: 1.16 + Math.min(t2, PARA) * 0.06 + puxa * 0.1 }); if (treva) { g.save(); g.globalAlpha = treva * 0.32; g.fillStyle = "#01030b"; g.fillRect(0, 0, W, H); g.restore(); }
    // o monstro levanta da água, atrás da bola
    const sobe = ease.out(p(t2, SOBE, SOBE + 0.4)), bote = ease.in(p(t2, BOTE, D)), mw = lerp(690, 760, ease.outExpo(p(t2, RUGE, RUGE + 0.2))), mh = mw / 0.75, boca = (ruge ? 0.335 : 0.36) - 0.5, my = lerp(H + mh * 0.55, 250 - boca * mh, sobe) + Math.sin(t2 * 8) * 5;
    if (sobe > 0) { { brilho(g, BX, 250, 520, "#4aa6ee", 0.75 * sobe); } if (ruge) raios(g, BX, 250, t * 2, { cor: "#8fd8ff", a: 0.5, n: 24 }); }
    if (t2 > TINTA) jatos(g, A, t2 - TINTA, BX, BY, 560, 9, 5, 150);
    if (sobe > 0 && !bote) monstro(g, A, ruge ? 2 : 1, BX + (ruge ? Math.sin(f * 2.6) * 5 : 0), my, mw, { olhos: ruge ? 1.5 + Math.exp(-rp * 6) : 0.6 + sobe * 0.5 });
    g.drawImage(chuva(tt, puxa), 0, 0);
    // a bola: cai girando, para seca
    const cai = p(t2, 0.16, PARA), desce = ease.io(p(t2, TINTA + 0.05, TINTA + 0.35)), come = ease.in(p(t2, BOTE - 0.2, BOTE)), by = t2 < PARA ? lerp(-260, BY, Math.pow(cai, 2.2)) : lerp(BY + desce * 150, 262, come), trem = treva * 5 * (1 - come), d = 190 * (1 - 0.2 * desce) * (1 - come * 0.72), bx = BX + Math.sin(f * 3.1) * trem, gira = Math.min(t2, PARA) * 17 + puxa * 2 + come * 9;
    if (t2 < PARA) { for (let i = 5; i > 0; i--) por(g, A.bola, bx, by - i * 52 * cai, d * (1 - i * 0.05), { a: 0.13, r: gira, modo: "lighter" }); }
    if (!bote) { brilho(g, bx, by, d * (gelo ? 1.35 : 1), "#9fdcff", 0.5); por(g, A.bola, bx, by, d, { r: gira, ey: t2 >= PARA ? 1 - Math.exp(-pos * 18) * 0.2 : 1 + cai * 0.14 }); }
    if (t2 >= PARA) ondas(g, pos, BX, BY, "#dff4ff", 4, 1500);
    if (ruge) { ondas(g, rp, BX, 250, "#8fd8ff", 5, 2600); foco(g, BX, 260, f, { a: 0.7, r: 360, cor: "#dff4ff", n: 90 }); }
    if (bote) { const z = 1 + bote * 4.2, w = mw * z, h = w / 0.75; g.fillStyle = "#01030b"; g.globalAlpha = bote * 0.6; g.fillRect(0, 0, W, H); g.globalAlpha = 1; monstro(g, A, 2, BX, lerp(250, H / 2, bote) - (0.335 - 0.5) * h, w, { olhos: 1.2 }); }
    foco(g, W / 2, H / 2, f, { a: 0.3 * (1 - k), r: 430, cor: "#dff1ff", n: 60 });
    const parou = gelo ? 1 - ease.in(p(t2, TINTA - 0.1, TINTA)) : 0;
    return { zoom: 0.22 * (1 - k) + bote * 0.35, cy: t2 > BOTE ? 0.5 : undefined, tremor: gelo ? 0.75 * Math.exp(-pos * 14) : ruge ? 0.35 + 0.5 * Math.exp(-rp * 5) : 0.06 + treva * 0.2, brilho: 0.28, sat: 1 - parou * 0.9, con: 1 + parou * 0.25, inv: gelo && pos < 0.07 ? 1 : 0, ca: ruge ? 0.006 : 0.0015 };
  },
  fundo(g, A, u, t) {
    cobre(g, A.ceu, { z: 1.3 + u * 0.02, x: 245 - 0 * u, y: 30 }); g.save(); g.globalAlpha = 0.25; g.fillStyle = "#01040f"; g.fillRect(0, 0, W, H); g.restore(); raios(g, 885, 270, t, { cor: "#8fd0ff", a: 0.22, n: 22 });
    const e = ease.outExpo(p(u, 0, 0.6)); brilho(g, 885, 280, 620, "#3f93dc", 0.6); g.save(); g.globalAlpha = 1; jatos(g, A, u + 0.05, 885, 400, 520, 7, 9, 190); g.restore(); monstro(g, A, 1, 885 + Math.sin(t * 1.3) * 6, 400 + (1 - e) * 120, 1120 * (1 + Math.sin(t * 2) * 0.008), { a: 0.5, olhos: 0 });
    g.drawImage(solta(u, false), 0, 0); fagulhas(g, u, { n: 40, cores: ["#dff4ff", "#7fc8ff"] });
  },
  frente(g, A, u) { // bola pairando sobre a mão
    const w = heroiW(u), x = 885 + u * 5 + 0.385 * w, y = 508 + (0.225 - 0.5) * w * 1.5 + Math.sin(u * 3.4) * 7; brilho(g, x, y, w * 0.2, "#7fd0ff", 0.55); por(g, A.bola, x, y, w * 0.19, { r: u * 1.6 });
    g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = "#bfeaff"; for (let i = 0; i < 3; i++) { g.globalAlpha = 0.55 - i * 0.14; g.lineWidth = 3 - i * 0.6; const a = u * (3 + i) + i * 2; g.beginPath(); g.ellipse(x, y, w * (0.125 + i * 0.016), w * (0.036 + i * 0.01), -0.35 + i * 0.4, a, a + 4.2); g.stroke(); } g.restore();
    g.save(); g.filter = "blur(2.5px)"; g.drawImage(solta(u, true), 0, 0); g.restore();
  },
};
