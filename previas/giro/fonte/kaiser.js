// Mundo do Kaiser: tempestade de pétalas azuis vira a rosa, e a coroa de espinhos desce sobre ela.
import * as THREE from "three";
import { W, H, clamp, lerp, p, ease, rnd, tresD, raios, foco, brilho, fagulhas, por, cobre, silhueta, velocidade } from "./motor.js";
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, W / H, 0.1, 100), pet = [];
function prepara(A) {
  const mats = [1, 2, 3, 4, 5, 6].map((i) => { const t = new THREE.Texture(A["petala" + i]); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, alphaTest: 0.35 }); });
  const geo = new THREE.PlaneGeometry(1, 1, 8, 8), ps = geo.attributes.position; for (let i = 0; i < ps.count; i++) ps.setZ(i, Math.cos(ps.getX(i) * 2.4) * 0.22 + ps.getY(i) ** 2 * 0.35); // pétala curva, não um cartão
  const q = rnd(17);
  for (let i = 0; i < 150; i++) { const m = new THREE.Mesh(geo, mats[i % 6]); m.userData = { a: q() * 6.283, r: 2.2 + q() * 5.5, z: -4 + q() * 13, at: q() * 0.62, s: 0.45 + q() * 0.75, rx: (q() - 0.5) * 14, ry: (q() - 0.5) * 14, rz: q() * 6, v: 0.7 + q() * 0.8, q: q() }; pet.push(m); cena.add(m); }
}
/** espiral: giram em volta da câmera e são sugadas para a flor */
function vortice(t, D) {
  cam.position.set(0, 0, lerp(9.5, 8.5, t / D)); cam.lookAt(0, 0, 0);
  for (const m of pet) { const u = m.userData, e = ease.in(p(t, u.at * D * 0.8, u.at * D * 0.8 + D * 0.42)), r = u.r * (1 - e), a = u.a + t * 2.6 * u.v + e * 4.5; m.visible = e < 0.97; m.position.set(Math.cos(a) * r * 1.25, Math.sin(a) * r, lerp(u.z * 0.75, 0, e)); m.rotation.set(u.rx * t * 0.5, u.ry * t * 0.5, u.rz + a); m.scale.setScalar(u.s * (1 - e * 0.6)); }
  return tresD(cena, cam);
}
/** depois da explosão: voam para fora e ficam caindo devagar */
function solta(u, frente) {
  cam.position.set(0, 0, 9); cam.lookAt(0, 0, 0); const e = ease.outExpo(p(u, 0, 1.1));
  for (const m of pet) { const d = m.userData, perto = d.q > 0.86; m.visible = perto === frente && d.q > 0.3; const R = (1.2 + d.r * 0.95) * e, a = d.a + u * 0.1 * d.v; m.position.set(Math.cos(a) * R * 1.45 + 1.6 + Math.sin(u * 1.4 + d.rz) * 0.2, Math.sin(a) * R - u * 0.28 * d.v, perto ? 3.2 + d.q * 2 : -3 + d.q * 2); m.rotation.set(d.rx * 0.3 + u * d.v * 1.2, d.ry * 0.3 + u * 0.9, d.rz + u * 0.5); m.scale.setScalar(d.s * (perto ? 0.6 : 0.75)); }
  return tresD(cena, cam);
}
/** flor abrindo: um desenho funde no seguinte, com um pulo a cada troca */
function rosa(g, A, k, x, y, w, gira = 0, a = 1, amassa = 0) { g.save(); g.translate(x, y + w * 0.45); g.scale(1 + amassa * 0.6, 1 - amassa); g.translate(-x, -y - w * 0.45); const i = clamp(k, 0, 1) * 5, n = Math.floor(i), fr = i - n, pulo = 1 + Math.sin(clamp(fr * 2.2) * 3.14) * 0.05; por(g, A["rosa" + (n + 1)], x, y, w * pulo, { r: gira, a }); if (n < 5 && fr > 0.5) por(g, A["rosa" + (n + 2)], x, y, w * pulo, { r: gira, a: a * (fr - 0.5) * 2 }); g.restore(); }
/** risco azul do chute dele cortando o quadro */
function risco(g, k, x0, y0, x1, y1, w) { if (k <= 0 || k >= 1) return; const a = ease.out(clamp(k * 1.8)), b = ease.in(clamp(k * 1.5 - 0.5)), X = (q) => lerp(x0, x1, q), Y = (q) => lerp(y0, y1, q); g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round"; for (const [cor, e, al] of [["#123dff", 5, 0.35], ["#3f8cff", 2.4, 0.7], ["#ffffff", 0.8, 1]]) { g.strokeStyle = cor; g.globalAlpha = al; g.lineWidth = w * e * (1 - b * 0.7); g.beginPath(); g.moveTo(X(b), Y(b)); g.lineTo(X(a), Y(a)); g.stroke(); } g.restore(); }
export default {
  nome: "KAISER", tam: 196, hero: { x: 905, y: 505, w: 650, rosto: [0.64, 0.23, 0.27], olhos: [[0.586, 0.188], [0.703, 0.211]], corOlho: "#3f9dff", aura: [["#1c4dff", -10, 1.04], ["#ffb52e", 12, 1.025]], foco: [890, 300], forca: 1.25 },
  olho: { x: 0.282, x2: 0.72, y: 0.555, esc: 0.8, centro: 0.501, alto: 60, raio: 60, brilho: 0.06, luz: "#2f6dff", faisca: ["#6fa8ff", "#ffd75e"], linhas: "#ff6a7a", flash: "#c9dcff" }, D: 1.95, brilhoFim: 0.1, flashFim: "#ffedb8", explode: ["#ffe9a8", "#5f9bff"],
  arte: ["ceu", "coroa", ...[1, 2, 3, 4, 5, 6].flatMap((i) => ["petala" + i, "rosa" + i])],
  prepara,
  mundo(g, A, t2, t, f, D) {
    // tempos: flor abre → coroa entra e paira → solta e assenta no topo da flor
    const T = { entra: D - 0.95, solta: D - 0.51, bate: D - 0.42 }, abre = p(t2, 0.4, D - 0.93), bate = t2 >= T.bate, pos = t2 - T.bate, k = p(t2, 0, 0.5), vaga = ease.io(p(t2, T.entra - 0.22, T.entra + 0.2));
    const ry = lerp(H / 2 + 30, 486, vaga), rw = lerp(620, 520, vaga), topo = ry - rw * 0.4, cw = 350, assento = topo + 22 - cw * 0.285; // a base da coroa fica a 0,285 da largura abaixo do centro do desenho
    cobre(g, A.ceu, { z: 1.25 + t2 * 0.1, r: -t2 * 0.16 }); brilho(g, W / 2, ry, 330 + abre * 190, "#1d49ff", 0.35 + abre * 0.4);
    raios(g, W / 2, ry, t, { cor: "#2f62ff", a: 0.25 + abre * 0.3, n: 22, v: -0.7 });
    const mola = bate ? Math.exp(-pos * 11) * Math.cos(pos * 34) : 0, cede = mola * 0.07;
    if (t2 > 0.32) rosa(g, A, abre, W / 2, ry, rw * ease.back(p(t2, 0.32, 0.6)), Math.min(t2, T.solta) * 0.5, 1, cede);
    g.drawImage(vortice(t2, 1.5), 0, 0);
    if (t2 > T.entra) {
      const paira = assento - 96 + Math.sin(t2 * 9) * 5, y = bate ? assento + cede * rw * 0.85 : t2 < T.solta ? lerp(-cw * 0.6, paira, ease.out(p(t2, T.entra, T.entra + 0.36))) : lerp(paira, assento, ease.in(p(t2, T.solta, T.bate))), perto = p(t2, T.entra, T.bate);
      raios(g, W / 2, y, -t, { cor: "#ffc84a", a: 0.28 * perto, n: 14, s: 6 }); brilho(g, W / 2, y + 20, 250, "#ffb52e", 0.3 * perto * (bate ? 1 : 0.8));
      // sombra da coroa nas pétalas: some com a distância, firma quando encosta
      g.save(); g.globalAlpha = bate ? 0.6 : 0.4 * p(y, -50, assento); g.filter = "blur(9px)"; g.fillStyle = "#020a3a"; g.beginPath(); g.ellipse(W / 2, topo + 40, cw * 0.4, 20, 0, 0, 7); g.fill(); g.restore();
      por(g, A.coroa, W / 2, y, cw, { r: bate ? mola * 0.02 : Math.sin(t2 * 7) * 0.03 * (1 - p(t2, T.solta, T.bate)) });
      if (bate) {
        const cy = topo + 18; brilho(g, W / 2, cy, 380, "#ffc84a", 0.85 * Math.exp(-pos * 7));
        g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = "#ffe08a"; g.globalAlpha = clamp(1 - pos / 0.26); g.lineWidth = 12 * (1 - p(pos, 0, 0.24)) + 1; g.beginPath(); g.ellipse(W / 2, cy, 190 + pos * 2900, 34 + pos * 620, 0, 0, 7); g.stroke(); g.restore();
        const q = rnd(40); for (let i = 0; i < 20; i++) { const a = q() * 6.283, v = 260 + q() * 520, e = ease.out(clamp(pos / 0.5)); if (Math.sin(a) < -0.35) continue; por(g, A["petala" + ((i % 6) + 1)], W / 2 + Math.cos(a) * (150 + v * e), ry - 60 + Math.sin(a) * (110 + v * 0.62 * e), 44 + q() * 70, { r: a + pos * 7 * (q() - 0.5), ey: 0.5 + q() * 0.5, a: clamp(pos * 20) }); }
        fagulhas(g, pos, { tipo: "explode", x: W / 2, y: cy, n: 80, v: 1200 });
      }
    }
    foco(g, W / 2, H / 2, f, { a: 0.3 * (1 - k), r: 430, cor: "#b9ccff", n: 60 });
    return { zoom: 0.22 * (1 - k) + (bate ? 0.1 * Math.exp(-pos * 16) : 0), tremor: 0.1 + (bate ? 0.65 * Math.exp(-pos * 9) : 0), brilho: 0.34 };
  },
  fundo(g, A, u, t) {
    cobre(g, A.ceu, { z: 1.18 + u * 0.02, x: 60 - u * 9 }); brilho(g, 890, 320, 620, "#2046ff", 0.55); raios(g, 890, 300, t, { cor: "#3f74ff", a: 0.28, n: 22 }); raios(g, 890, 300, -t, { cor: "#f5c542", a: 0.3, n: 12, s: 8 });
    const e = ease.outExpo(p(u, 0, 0.7)); rosa(g, A, 1, 890, 330, 860 * lerp(0.5, 1, e), 0.35 + u * 0.07, 0.8); g.drawImage(solta(u, false), 0, 0); fagulhas(g, u, { n: 44, cores: ["#ffe08a", "#7fb0ff"] });
    risco(g, p(u, 0.05, 0.5), -80, 640, 1380, 120, 9);
  },
  frente(g, A, u) { risco(g, p(u, 0.12, 0.55), 1380, 690, -80, 470, 7); g.save(); g.filter = "blur(3px)"; g.drawImage(solta(u, true), 0, 0); g.restore(); },
};
