// Mundo do Isagi: peças 3D do campo se encaixam (Metavisão).
import * as THREE from "three";
import { W, H, lerp, p, ease, rnd, novo, tresD, raios, foco, brilho, fagulhas } from "./motor.js";
const NX = 12, NY = 8, cena3 = new THREE.Scene(), cam3 = new THREE.PerspectiveCamera(58, W / H, 0.1, 200), pecas = [];
export function prepara() {
  const c = novo(1536, 1024), w = 1536, h = 1024;
  for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? "#0c7a5c" : "#0a6750"; c.fillRect((i * w) / 12, 0, w / 12, h); }
  const gr = c.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 900); gr.addColorStop(0, "rgba(60,255,200,.45)"); gr.addColorStop(1, "rgba(0,20,90,.65)"); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#e9fffb"; c.shadowColor = "#39e6ff"; c.shadowBlur = 22; c.lineWidth = 9;
  for (let k = 0; k < 2; k++) { c.strokeRect(40, 40, w - 80, h - 80); c.beginPath(); c.moveTo(w / 2, 40); c.lineTo(w / 2, h - 40); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 130, 0, 7); c.stroke(); for (const s of [0, 1]) { const x = s ? w - 40 : 40, d = s ? -1 : 1; c.strokeRect(x, h / 2 - 260, 230 * d, 520); c.strokeRect(x, h / 2 - 120, 90 * d, 240); } }
  const mapa = new THREE.CanvasTexture(c.canvas); mapa.colorSpace = THREE.SRGBColorSpace; mapa.anisotropy = 8;
  const face = new THREE.MeshBasicMaterial({ map: mapa }), lado = new THREE.MeshBasicMaterial({ color: "#7df9ff" }), q = rnd(3), sg = (a, b) => ((a * 7 + b * 13) % 3 ? 1 : -1);
  const aresta = (s, x0, y0, x1, y1, k) => { if (!k) return s.lineTo(x1, y1); const dx = x1 - x0, dy = y1 - y0, nx = dy * k, ny = -dx * k, P = (a, b) => [x0 + dx * a + nx * b, y0 + dy * a + ny * b]; s.lineTo(...P(0.37, 0)); s.bezierCurveTo(...P(0.47, 0.06), ...P(0.28, 0.24), ...P(0.5, 0.25)); s.bezierCurveTo(...P(0.72, 0.24), ...P(0.53, 0.06), ...P(0.63, 0)); s.lineTo(x1, y1); };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const s = new THREE.Shape(); s.moveTo(0, 0);
    aresta(s, 0, 0, 1, 0, j ? -sg(i, j) : 0); aresta(s, 1, 0, 1, 1, i < NX - 1 ? sg(i + 20, j) : 0); aresta(s, 1, 1, 0, 1, j < NY - 1 ? sg(i, j + 1) : 0); aresta(s, 0, 1, 0, 0, i ? -sg(i + 19, j) : 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 6 }), uv = geo.attributes.uv, ps = geo.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (ps.getX(k) + i) / NX, (ps.getY(k) + j) / NY);
    geo.translate(-0.5, -0.5, 0);
    const m = new THREE.Mesh(geo, [face, lado]), fim = new THREE.Vector3(i + 0.5 - NX / 2, j + 0.5 - NY / 2, 0), a = q() * 6.283, R = 2 + q() * 5, dist = fim.length();
    m.userData = { fim, ini: new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R * 0.7, 6 + q() * 26), rx: (q() - 0.5) * 12, ry: (q() - 0.5) * 12, rz: (q() - 0.5) * 8, at: 0.08 + (dist / 7.5) * 0.45 + q() * 0.12, a, R, q: q(), centro: i === 6 && j === 4 };
    m.userData.fora = fim.clone().multiplyScalar(1.1).add(new THREE.Vector3(Math.cos(a) * (3 + R), Math.sin(a) * (2 + R * 0.6), -6 + m.userData.q * 15)); pecas.push(m); cena3.add(m);
  }
}
function monta(t, dur) { // câmera atravessa a chuva de peças e elas fecham o campo
  const k = ease.io(p(t, 0, dur)); cam3.position.set(Math.sin(t * 1.4) * 1.4, lerp(-1, -7.4, k), lerp(26, 8.2, k)); cam3.up.set(0, 1, 0); cam3.lookAt(0, lerp(0, 0.2, k), 0);
  for (const m of pecas) { const u = m.userData, at = u.centro ? dur - 0.2 : u.at * dur, e = u.centro ? ease.in(p(t, at, dur)) : ease.out(p(t, at, at + dur * 0.36)); m.position.lerpVectors(u.ini, u.fim, e); if (u.centro) { m.position.set(u.fim.x, u.fim.y, lerp(4.5, 0, e)); } const r = 1 - e; m.rotation.set(u.rx * r, u.ry * r, u.rz * r); m.scale.setScalar(1); m.visible = true; }
  return tresD(cena3, cam3);
}
function flutua(t, frente) {
  cam3.position.set(0, 0, 13); cam3.lookAt(0, 0, 0); const e = ease.outExpo(p(t, 0, 0.9));
  for (const m of pecas) { const u = m.userData, f = u.fora.z > 4.5; m.visible = f === frente && (!frente || u.q > 0.55); m.position.copy(u.fim).lerp(u.fora, e); m.position.x -= t * 0.16; m.position.y += Math.sin(t * 1.3 + u.a) * 0.15; m.rotation.set(u.rx * 0.2 * e + t * 0.5 * (u.q - 0.5), u.ry * 0.14 * e + t * 0.6 * (u.q - 0.3), u.rz * 0.2 * e); m.scale.setScalar(frente ? 0.8 : 1); }
  return tresD(cena3, cam3);
}

export default {
  nome: "ISAGI", tam: 215, hero: { x: 850, y: 500, w: 640, rosto: [0.5, 0.28, 0.2], olhos: [[0.463, 0.275], [0.58, 0.273]], aura: [["#19c8ff", -8, 1.04], ["#2dffb0", 10, 1.02]], foco: [850, 330] },
  olho: { x: 0.345, x2: 0.677, y: 0.5, esc: 1.18, centro: 0.5, luz: "#1fd5ff", faisca: ["#7df9ff", "#4dffc3"], linhas: "#9fe8ff", flash: "#b9fbff" }, D: 1.35, flashFim: "#fff3c4", explode: ["#ffe9a8", "#7df9ff"],
  prepara,
  mundo(g, A, t2, t, f, D) {
    const gr = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 800); gr.addColorStop(0, "#0b5d8f"); gr.addColorStop(0.5, "#06235c"); gr.addColorStop(1, "#02040f"); g.fillStyle = gr; g.fillRect(0, 0, W, H); raios(g, W / 2, H / 2, t, { cor: "#17d4ff", a: 0.3, n: 26, v: -0.5 }); g.drawImage(monta(t2, D), 0, 0); const k = p(t2, 0, 0.6); foco(g, W / 2, H / 2, f, { a: 0.35 * (1 - k), r: 430, cor: "#aef6ff", n: 60 }); if (t2 > D - 0.24) brilho(g, W / 2 + 30, H / 2 - 10, 260 * p(t2, D - 0.24, D) + 60, "#ffd75e", 0.8);
    return { zoom: 0.22 * (1 - k), tremor: 0.1, brilho: 0.45 };
  },
  fundo(g, A, u, t) {
    const gr = g.createRadialGradient(820, 300, 20, 820, 330, 900); gr.addColorStop(0, "#16a7c9"); gr.addColorStop(0.35, "#0a3f9a"); gr.addColorStop(1, "#030512"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    raios(g, 820, 300, t, { cor: "#2be3ff", a: 0.35, n: 24 }); raios(g, 820, 300, -t, { cor: "#f5c542", a: 0.22, n: 12, s: 8 }); g.drawImage(flutua(u, false), 0, 0); fagulhas(g, u, { n: 40, cores: ["#7df9ff", "#ffe08a"] });
  },
  frente(g, A, u) { g.save(); g.filter = "blur(3px)"; g.drawImage(flutua(u, true), 0, 0); g.restore(); },
};
