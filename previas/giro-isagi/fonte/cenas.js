import * as THREE from "three";
import { W, H, FPS, clamp, lerp, p, ease, rnd, novo, carrega, deforma, tresD, acaba, por, cobre, raios, foco, velocidade, brilho, fagulhas, silhueta, cacos, letreiro, abertura, ABRE } from "./motor.js";
const v = new URLSearchParams(location.search).get("v") ?? "a", A = {};
const nomes = ["heroi-a", "heroi-b", "heroi-c", "bola", "impacto", "manga-olho", "manga-pe", "manga-costas", ...[1, 2, 3, 4].map((i) => "olho" + i), ...[1, 2, 3, 4, 5, 6].map((i) => "chute" + i)];
await Promise.all([...nomes.map(async (n) => (A[n] = await carrega(`/art/${n}.webp`))), carrega("/bot/carta-verso.webp").then((i) => (A.verso = i)), carrega("/bot/bg-giro.webp").then((i) => (A.fundoGiro = i)), carrega("/art/gramado.webp").then((i) => (A.estadio = i)), document.fonts.load("80px Anton"), document.fonts.load("80px Barlow")]);
const g = novo(), NOME = "ISAGI", SUB = "LENDÁRIA";

/** herói deformado pelo vento, com rastro de luz nos olhos */
function heroi(nome, t, cx, cy, w, o) {
  const im = A[nome], t2 = Math.floor(t * 12) / 12, c = deforma(im, { t: t2, rosto: o.rosto, forca: o.forca ?? 1, respira: 1 });
  if (o.aura) { g.save(); g.globalCompositeOperation = "lighter"; g.filter = "blur(26px)"; for (const [cor, dx, esc] of o.aura) { g.globalAlpha = 0.5 + Math.sin(t * 9 + dx) * 0.1; const s = (A["s" + nome + cor] ??= silhueta(im, cor)); por(g, s, cx + dx, cy - 8, w * esc, { modo: "lighter", filtro: "blur(26px)", a: g.globalAlpha }); } g.restore(); }
  por(g, c, cx, cy, w, { filtro: o.filtro });
  const h = w * im.height / im.width;
  for (const [ex, ey] of o.olhos ?? []) { const x = cx + (ex - 0.5) * w, y = cy + (ey - 0.5) * h, k = o.luzOlho ?? 1; brilho(g, x, y, (34 + Math.sin(t * 13) * 5) * k, o.corOlho ?? "#22c8ff", 0.75 * Math.min(1, k)); g.save(); g.globalCompositeOperation = "lighter"; const L = 190 * k, q = g.createLinearGradient(x - L, 0, x + L, 0); q.addColorStop(0, "rgba(0,0,0,0)"); q.addColorStop(0.5, o.corOlho ?? "#22c8ff"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.globalAlpha = 0.7 * Math.min(1, k); g.fillRect(x - L, y - 1.6, L * 2, 3.2); g.restore(); }
}

// ======================= A · Metavisão =======================
const NX = 12, NY = 8, cena3 = new THREE.Scene(), cam3 = new THREE.PerspectiveCamera(58, W / H, 0.1, 200), pecas = [];
if (v === "a") {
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
function varA(f) {
  const t = f / FPS; if (t < ABRE) return abertura(g, t, f, A, { fimCor: "#05070f" });
  const t1 = t - ABRE;
  if (t1 < 1.25) { // olho: calma, meio aberto, aberto, em chamas, mergulho na íris
    const n = t1 < 0.32 ? 1 : t1 < 0.42 ? 2 : t1 < 0.62 ? 3 : 4, z = ease.in(p(t1, 0.72, 1.25)), abre = ease.outExpo(p(t1, 0.32, 0.55)), im = A["olho" + n], esc = lerp(1.22, 1.32, t1) + z * 15, h = 330 + abre * 110 + z * 600;
    g.fillStyle = "#020308"; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(0, H / 2 - h / 2, W, h); g.clip();
    const w = 1536 * 1.18 * esc, px = 0.345, py = 0.5, tx = lerp(W / 2 + (px - 0.5) * 1536 * 1.18 * 1.3, W / 2, ease.io(p(t1, 0.7, 1.02))); por(g, im, tx - (px - 0.5) * w, H / 2 - (py - 0.5) * w * im.height / im.width, w); g.restore();
    if (n === 4) { const ox = tx, oy = H / 2; brilho(g, ox, oy, 120 + z * 500, "#1fd5ff", 0.5 + z * 0.5); if (z < 0.2) brilho(g, tx + 0.332 * w, oy, 120, "#1fd5ff", 0.5); fagulhas(g, t1, { n: 26, cores: ["#7df9ff", "#4dffc3"], a: 0.7 }); }
    if (n === 3) foco(g, W / 2, H / 2, f, { a: 0.25, r: 620, cor: "#9fe8ff" });
    return { t, tremor: n === 4 ? 0.35 * Math.exp(-(t1 - 0.62) * 6) + z * 0.3 : 0, flash: n === 4 ? Math.exp(-(t1 - 0.62) * 22) * 0.55 + ease.in(p(t1, 1.15, 1.25)) : n === 2 ? 0.0 : 0, flashCor: "#b9fbff", zoom: z * 0.5, brilho: 0.25 + (n === 4 ? 0.25 : 0), vinheta: 0.7 };
  }
  const t2 = t1 - 1.25, D = 1.35;
  if (t2 < D) { const gr = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 800); gr.addColorStop(0, "#0b5d8f"); gr.addColorStop(0.5, "#06235c"); gr.addColorStop(1, "#02040f"); g.fillStyle = gr; g.fillRect(0, 0, W, H); raios(g, W / 2, H / 2, t, { cor: "#17d4ff", a: 0.3, n: 26, v: -0.5 }); g.drawImage(monta(t2, D), 0, 0); const k = p(t2, 0, 0.6); foco(g, W / 2, H / 2, f, { a: 0.35 * (1 - k), r: 430, cor: "#aef6ff", n: 60 }); if (t2 > D - 0.24) brilho(g, W / 2 + 30, H / 2 - 10, 260 * p(t2, D - 0.24, D) + 60, "#ffd75e", 0.8);
    return { t, flash: Math.exp(-t2 * 14) + ease.in(p(t2, D - 0.06, D)), flashCor: t2 > 0.5 ? "#fff3c4" : "#b9fbff", zoom: 0.22 * (1 - k), tremor: 0.1, brilho: 0.45 }; }
  const u = t2 - D, sl = ease.outExpo(p(u, 0, 0.42)), gr = g.createRadialGradient(820, 300, 20, 820, 330, 900); gr.addColorStop(0, "#16a7c9"); gr.addColorStop(0.35, "#0a3f9a"); gr.addColorStop(1, "#030512"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  raios(g, 820, 300, t, { cor: "#2be3ff", a: 0.35, n: 24 }); raios(g, 820, 300, -t, { cor: "#f5c542", a: 0.22, n: 12, s: 8 });
  g.drawImage(flutua(u, false), 0, 0); fagulhas(g, u, { n: 40, cores: ["#7df9ff", "#ffe08a"] });
  heroi("heroi-a", t, 850 + u * 5, 500, 640 * lerp(1.75, 1, sl) * (1 + u * 0.012), { rosto: [0.5, 0.28, 0.2], olhos: [[0.463, 0.275], [0.58, 0.273]], luzOlho: 0.55 + Math.exp(-u * 4) * 1.6, aura: [["#19c8ff", -8, 1.04], ["#2dffb0", 10, 1.02]], forca: 1.3 });
  g.save(); g.filter = "blur(3px)"; g.drawImage(flutua(u, true), 0, 0); g.restore(); fagulhas(g, u, { tipo: "explode", x: 850, y: 330, n: 90, v: 1000, cores: ["#ffe9a8", "#7df9ff"] });
  const s = g.createLinearGradient(0, 0, 640, 0); s.addColorStop(0, "rgba(2,4,14,.82)"); s.addColorStop(1, "rgba(2,4,14,0)"); g.fillStyle = s; g.globalAlpha = p(u, 0.1, 0.4); g.fillRect(0, 0, 640, H); g.globalAlpha = 1;
  letreiro(g, u - 0.22, { nome: NOME, sub: SUB, x: 70, y: 560, tam: 215, corSub: "#ffd75e" });
  return { t, flash: Math.exp(-u * 9), flashCor: "#fff3c4", tremor: 0.85 * Math.exp(-u * 5), zoom: 0.35 * Math.exp(-u * 8), brilho: 0.3 + 0.4 * Math.exp(-u * 4), cx: 0.65, cy: 0.42 };
}

// ======================= B · Chute direto =======================
const preto = {}, branco = {}; let quebra;
const chao = (g, x, esc = 1, borra = 0) => { for (let i = 0, n = borra ? 7 : 1; i < n; i++) { g.globalAlpha = 1 / (i + 1); const w = W * 1.5 * esc, dx = -(((x + i * borra) % w) + w) % w; for (const k of [0, 1]) { g.save(); g.translate(dx + k * w + (k ? w : 0), 0); g.scale(k ? -1 : 1, 1); g.drawImage(A.estadio, 0, H / 2 - (w * A.estadio.height) / A.estadio.width / 2, w + 2, (w * A.estadio.height) / A.estadio.width); g.restore(); } } g.globalAlpha = 1; };
function chutador(n, x, y, w, o = {}) { const im = A["chute" + n]; if (o.sombra !== 0) { g.save(); g.globalAlpha = 0.5; g.filter = "blur(7px)"; g.fillStyle = "#000"; g.beginPath(); g.ellipse(x, y + w * 0.475, w * 0.26, w * 0.028, 0, 0, 7); g.fill(); g.restore(); } for (let i = o.rastro ?? 0; i > 0; i--) por(g, (A["sc" + n] ??= silhueta(im, "#2f6bff")), x - i * (o.passo ?? 46), y, w, { a: 0.34 / i, modo: "lighter" }); por(g, im, x, y, w, { r: o.r }); }
function arco(x, y, r, a0, a1, a, cor = "#ffe08a") { g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = a; for (const [c, e, al] of [[cor, 92, 0.35], ["#8fd0ff", 58, 0.6], ["#ffffff", 24, 1]]) { g.globalAlpha = a * al; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, a0, a1); for (let i = 0; i <= 24; i++) { const k = i / 24, an = lerp(a1, a0, k), rr = r - e * Math.sin(k * 1.57) ** 1.5 * (1 - k * 0.25); g.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } g.fill(); } g.restore(); }
function varB(f) {
  const t = f / FPS; if (t < ABRE) return abertura(g, t, f, A, { fimCor: "#dfe9ff" });
  const u = t - ABRE, w = 700, X = 560, Y = 352, noite = (a) => { g.fillStyle = `rgba(3,8,30,${a})`; g.fillRect(0, 0, W, H); };
  if (u < 0.62) { const n = Math.floor(f / 3) % 2 ? 1 : 2, b = Math.floor(f / 3) % 2 ? -14 : 6; chao(g, u * 2600, 1.15, 34); noite(0.12); velocidade(g, f, { a: 0.5, n: 34, cor: "#bfe0ff" }); chutador(n, lerp(120, X - 40, ease.out(p(u, 0, 0.55))), Y + b, w, { rastro: 3 }); return { t, flash: Math.exp(-u * 16), tremor: 0.22, brilho: 0.35 }; }
  const bx = X + 200, by = Y + 296; // bola esperando no chão
  if (u < 1.32) { const plant = u < 0.78, s = u - 0.62, z = ease.io(p(u, 0.78, 1.32)), n = plant ? 3 : 4, pu = p(u, 0.82, 1.32); chao(g, 1612 + s * 60, 1.15); noite(0.15 + pu * 0.42); if (!plant) { raios(g, X - 222, Y - 40, t * 3, { cor: "#2f7bff", a: 0.5 * pu, n: 18 }); foco(g, X, Y, f, { a: 0.3 * pu, r: 560, cor: "#9fd0ff", n: 70 }); }
    por(g, A.bola, bx, by, 84, { r: 0.4 }); chutador(n, X, Y + (plant ? 4 : 0), w); if (plant) fagulhas(g, s, { tipo: "explode", x: X + 30, y: Y + 350, n: 34, v: 420, cores: ["#4f9a4a", "#b9e0a0"] }); else { const fx = X - 222, fy = Y - 40; brilho(g, fx, fy, 60 + pu * 150 + Math.sin(f * 2) * 14, "#3b8cff", 0.5 + pu * 0.5); for (let i = 0; i < 16; i++) { const q = rnd(i + 5), a = q() * 6.28, d = (1 - ((s * 2.2 + q()) % 1)) * 260; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = pu; g.strokeStyle = i % 3 ? "#7fc4ff" : "#ffe08a"; g.lineWidth = 3; g.beginPath(); g.moveTo(fx + Math.cos(a) * d, fy + Math.sin(a) * d); g.lineTo(fx + Math.cos(a) * (d + 34), fy + Math.sin(a) * (d + 34)); g.stroke(); g.restore(); } }
    return { t, z: 1 + z * 0.09, cx: 0.4, tremor: plant ? 0.4 * Math.exp(-s * 9) : 0.1 + pu * 0.28, sat: 1 - pu * 0.45, brilho: 0.3 + pu * 0.2, vinheta: 0.5 + pu * 0.35, gira: -z * 0.03 }; }
  const i0 = f - Math.ceil((ABRE + 1.32) * FPS), s5 = (cor) => (A["i5" + cor] ??= silhueta(A.chute5, cor)); // quadros de impacto
  if (i0 < 2) { chao(g, 1660, 1.3, 20); noite(0.3); arco(X - 88, Y - 18, 415, 0.5, i0 ? 2.1 : 2.75, 0.9); por(g, A.bola, bx, by, 84, { r: 0.4 }); chutador(5, X, Y, w * 1.04); return { t, tremor: 0.5, brilho: 0.4, z: 1.05, cx: 0.45 }; }
  if (i0 < 8) { const m = [0, 0, 1, 2, 2, 3][i0 - 2]; const fundo = ["#ffffff", "#000000", "#f5c542", "#ffffff"][m], tinta = ["#000000", "#ffffff", "#0a0f2c", "#000000"][m]; g.fillStyle = fundo; g.fillRect(0, 0, W, H); if (m < 2) { foco(g, bx, by - 30, f * 2, { cor: tinta, a: 1, r: 150, n: 120 }); por(g, s5(tinta), X - 10, Y, w * 1.06); por(g, (A["bo" + tinta] ??= silhueta(A.bola, tinta)), bx + 10, by - 10, 120); } else { cobre(g, A.impacto, { z: 1.25, filtro: "grayscale(1) contrast(5) brightness(1.15)" }); if (m === 2) { g.globalCompositeOperation = "multiply"; g.fillStyle = fundo; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; } } return { t, tremor: 0.45, brilho: 0, vinheta: 0, inv: m === 3 ? 1 : 0, ca: 0.004 }; }
  const k = u - 1.32 - 8 / FPS;
  if (k < 0.5) { cobre(g, A.impacto, { z: 1.2 - k * 0.12, x: -k * 46 }); fagulhas(g, k, { tipo: "explode", x: 730, y: 400, n: 110, v: 1100 }); velocidade(g, f, { a: 0.4, n: 22, modo: "lighter", cor: "#9fd0ff" }); brilho(g, 720, 400, 420 * Math.exp(-k * 5), "#ffc84a", 1); return { t, tremor: 0.95 * Math.exp(-k * 3.2), zoom: 0.4 * Math.exp(-k * 7) + ease.in(p(k, 0.34, 0.5)) * 0.4, cx: 0.57, cy: 0.55, flash: Math.exp(-k * 18), brilho: 0.35 }; }
  const b = k - 0.5, DB = 0.5;
  if (b < DB + 0.13) { const e = ease.in(p(b, 0, DB)), bate = b >= DB; g.fillStyle = "#030818"; g.fillRect(0, 0, W, H); const gr = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 760); gr.addColorStop(0, "#3aa0ff"); gr.addColorStop(0.4, "#0b2f8f"); gr.addColorStop(1, "#02040f"); g.fillStyle = gr; g.fillRect(0, 0, W, H); raios(g, W / 2, H / 2, t * 2, { cor: "#63c3ff", a: 0.55, n: 30 }); foco(g, W / 2, H / 2, f * 2, { a: 0.8, r: 230 + e * 300, cor: "#dff2ff", n: 110 });
    const d = lerp(70, 1080, e), x = W / 2 + Math.sin(b * 9) * 120 * (1 - e), y = H / 2 + (1 - e) * 70; if (!bate) for (let i = 4; i > 0; i--) por(g, A.bola, x - Math.sin(b * 9) * i * 14, y + i * 10, d * (1 - i * 0.12), { a: 0.18, r: b * 22 - i * 0.2, modo: "lighter" }); brilho(g, x, y, d * 0.95, "#ffb52e", 0.55); por(g, A.bola, x, y, d, { r: bate ? DB * 22 : b * 22, ex: bate ? 1.07 : 1, ey: bate ? 0.95 : 1 });
    if (bate) { const q = rnd(8); g.save(); g.strokeStyle = "#fff"; g.shadowColor = "#7fdcff"; g.shadowBlur = 14; for (let i = 0; i < 20; i++) { let a = (i / 20) * 6.283 + q() * 0.2, xx = W / 2, yy = H / 2; g.lineWidth = 1.5 + q() * 5; g.beginPath(); g.moveTo(xx, yy); for (let j = 0; j < 6; j++) { a += (q() - 0.5) * 0.5; xx += Math.cos(a) * 130; yy += Math.sin(a) * 130; g.lineTo(xx, yy); } g.stroke(); } for (const r of [110, 230, 390]) { g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 22; i++) { const a = (i / 22) * 6.283, rr = r * (0.85 + rnd(i % 22 + r)() * 0.3); g.lineTo(W / 2 + Math.cos(a) * rr, H / 2 + Math.sin(a) * rr); } g.stroke(); } g.restore(); if (!quebra) { const c = novo(); c.drawImage(g.canvas, 0, 0); quebra = cacos(c.canvas, W / 2, H / 2); } }
    return { t, zoom: 0.25 * (1 - e), tremor: bate ? 0.8 : 0.2 + e * 0.3, flash: bate && b < DB + 0.05 ? 0.45 : Math.exp(-b * 20) * 0.6, brilho: 0.25 }; }
  if (!quebra) { quadro(f - 1); }
  const z = b - DB - 0.13, sl = ease.outExpo(p(z, 0, 0.5)), gr = g.createRadialGradient(470, 320, 20, 470, 340, 950); gr.addColorStop(0, "#ffdf7a"); gr.addColorStop(0.22, "#d98b16"); gr.addColorStop(0.55, "#1c3fae"); gr.addColorStop(1, "#040820"); g.fillStyle = gr; g.fillRect(0, 0, W, H); por(g, A.estadio, W / 2, H / 2 + 60, W * 1.25, { a: 0.3, modo: "screen" });
  raios(g, 470, 320, t, { cor: "#ffe08a", a: 0.6, n: 26 }); fagulhas(g, z, { n: 46 });
  heroi("heroi-b", t, 440 - z * 5, 500, 650 * lerp(0.72, 1, sl) * (1 + z * 0.014), { rosto: [0.57, 0.26, 0.21], olhos: [[0.5, 0.262], [0.655, 0.25]], luzOlho: 0.4 + Math.exp(-z * 4), aura: [["#ffb52e", 10, 1.04], ["#2f7bff", -14, 1.03]], forca: 1.4 });
  fagulhas(g, z, { tipo: "explode", x: 470, y: 340, n: 110, v: 1100 });
  if (z < 1.2) g.drawImage(quebra(z), 0, 0);
  const s = g.createLinearGradient(W, 0, 640, 0); s.addColorStop(0, "rgba(3,6,22,.8)"); s.addColorStop(1, "rgba(3,6,22,0)"); g.fillStyle = s; g.globalAlpha = p(z, 0.1, 0.4); g.fillRect(640, 0, 640, H); g.globalAlpha = 1;
  letreiro(g, z - 0.4, { nome: NOME, sub: SUB, x: 1215, y: 560, tam: 215, lado: "right", dx: 500, corSub: "#ffd75e" });
  return { t, flash: Math.exp(-z * 10) * 0.9, tremor: 0.9 * Math.exp(-z * 4), brilho: 0.28 + 0.3 * Math.exp(-z * 3), cx: 0.37, cy: 0.45 };
}

// ======================= C · Mangá vivo =======================
const mancha = (c, x, y, r, s, cor = "#0a0a0c") => { const q = rnd(s); c.save(); c.fillStyle = cor; const P = Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * 6.283, rr = r * (i % 2 ? 0.5 + q() * 0.14 : q() > 0.55 ? 0.8 + q() * 0.75 : 0.6 + q() * 0.16); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr]; }); c.beginPath(); P.forEach((a, i) => { const b = P[(i + 1) % 44], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? c.quadraticCurveTo(...a, ...m) : c.moveTo(...m); }); c.quadraticCurveTo(...P[0], (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2); c.fill(); for (let i = 0; i < 26; i++) { const a = q() * 6.283, d = r * (0.8 + q() * 1.7); c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.02 + q() * r * 0.09, 0, 7); c.fill(); } c.restore(); };
const Q = [ // quadros da página: polígono, imagem, entrada
  { im: "manga-olho", pl: [[34, 30], [836, 30], [790, 318], [34, 372]], em: 0.06, de: [-900, -60], c: [430, 190], w: 900 },
  { im: "manga-pe", pl: [[34, 396], [786, 344], [738, 690], [34, 690]], em: 0.42, de: [-200, 800], c: [400, 520], w: 860 },
  { im: "manga-costas", pl: [[862, 30], [1246, 30], [1246, 690], [764, 690]], em: 0.78, de: [800, 0], c: [1010, 360], w: 560 },
];
const traco = (c, pl) => { c.beginPath(); pl.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); };
let papel;
function pagina(c, u, f) {
  if (!papel) { papel = novo(); papel.fillStyle = "#f3efe4"; papel.fillRect(0, 0, W, H); const q = rnd(2); for (let i = 0; i < 9000; i++) { papel.fillStyle = `rgba(${q() < 0.5 ? "90,70,40" : "255,255,255"},${q() * 0.07})`; papel.fillRect(q() * W, q() * H, 1 + q() * 3, 1 + q() * 2); } }
  c.drawImage(papel.canvas, 0, 0);
  Q.forEach((o, i) => { const k = u - o.em; if (k < 0) return; const e = ease.outExpo(p(k, 0, 0.24)), bate = Math.exp(-k * 11); c.save(); c.translate(o.de[0] * (1 - e), o.de[1] * (1 - e)); const z = 1 + bate * 0.1; c.translate(o.c[0], o.c[1]); c.scale(z, z); c.rotate((1 - e) * (i - 1) * 0.16); c.translate(-o.c[0], -o.c[1]);
    c.save(); traco(c, o.pl); c.clip(); c.fillStyle = "#fff"; c.fill(); const im = A[o.im]; por(c, im, o.c[0] + [k * 26, -k * 34, 0][i], o.c[1] + [0, 0, -k * 12][i], o.w * (1.05 + k * [0.09, 0.05, 0.12][i])); if (i === 1) { c.globalCompositeOperation = "multiply"; } c.restore(); traco(c, o.pl); c.lineWidth = 9; c.strokeStyle = "#08080a"; c.lineJoin = "miter"; c.stroke(); c.restore(); if (k > 0.06) mancha(c, ...[[812, 350, 46, 3], [52, 384, 40, 9], [770, 668, 52, 14]][i]); });
}
function tensao(c, u, f) { // ゴゴゴ: a página treme
  const k = p(u, 1.12, 1.5); if (!k) return; c.save(); c.font = "900 150px 'Yu Gothic','Meiryo',sans-serif"; c.textAlign = "center"; c.lineJoin = "round"; [[700, 215, 1, -0.2], [655, 385, 0.82, 0.12], [560, 520, 0.66, -0.1]].forEach(([x, y, z, r], i) => { const a = ease.outExpo(p(u, 1.12 + i * 0.08, 1.3 + i * 0.08)); if (!a) return; c.save(); c.translate(x + Math.sin(f * 2.1 + i) * 5, y + Math.cos(f * 2.9 + i) * 5); c.rotate(r); c.scale(z * lerp(2, 1, a), z * lerp(2, 1, a) * 1.12); c.globalAlpha = a; c.lineWidth = 26; c.strokeStyle = "#fff"; c.strokeText("ゴ", 0, 50); c.fillStyle = "#0a0a0c"; c.fillText("ゴ", 0, 50); c.restore(); }); c.restore();
}
const rasgo = (() => { const q = rnd(21), o = []; for (let i = 0; i <= 26; i++) o.push([lerp(800, 470, i / 26) + (q() - 0.5) * 74, (i / 26) * (H + 40) - 20]); return o; })();
let pag;
function varC(f) {
  const t = f / FPS; if (t < ABRE) return abertura(g, t, f, A, { fimCor: "#ffffff" });
  const u = t - ABRE, R0 = 1.75;
  if (u < R0) { pagina(g, u, f); tensao(g, u, f); const k = p(u, 1.3, R0), ult = [0.06, 0.42, 0.78].filter((x) => u >= x + 0.08).pop() ?? -9, gol = Math.exp(-(u - ult - 0.08) * 10);
    if (k) { g.save(); g.shadowColor = "#1fb6ff"; g.shadowBlur = 34; g.strokeStyle = "#c9f4ff"; g.lineWidth = 3 + k * 10 + Math.sin(f * 3) * 2; g.beginPath(); const m = Math.round(13 * k); rasgo.slice(13 - m, 14 + m).forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); g.stroke(); g.restore(); raios(g, 635, 360, t * 2, { cor: "#35c9ff", a: 0.5 * k, n: 16 }); }
    return { t, flash: Math.exp(-u * 14) + ease.in(p(u, R0 - 0.07, R0)), tremor: 0.45 * gol + k * 0.5, brilho: k * 0.22, vinheta: 0.2, ca: 0.001, z: 1 + k * 0.05 }; }
  const z = u - R0; if (!pag) { const c = novo(); pagina(c, R0, 0); tensao(c, R0, 0); pag = [-1, 1].map((l) => { const n = novo(); n.save(); n.beginPath(); rasgo.forEach((q) => n.lineTo(q[0] + l * 2, q[1])); n.lineTo(l < 0 ? -99 : W + 99, H + 40); n.lineTo(l < 0 ? -99 : W + 99, -40); n.closePath(); n.clip(); n.drawImage(c.canvas, 0, 0); n.lineWidth = 30; n.strokeStyle = "#fffdf6"; n.lineJoin = "round"; n.beginPath(); rasgo.forEach(([x, y], i) => n.lineTo(x + (i % 2) * 5 * l, y)); n.stroke(); n.restore(); return n.canvas; }); }
  const cor = ease.io(p(z, 0.3, 0.72)), sl = ease.outExpo(p(z, 0, 0.5)), gr = g.createRadialGradient(800, 300, 30, 800, 340, 900); gr.addColorStop(0, "#5fe3ff"); gr.addColorStop(0.35, "#1668f0"); gr.addColorStop(1, "#07123f"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // retícula e tinta
  g.save(); g.fillStyle = "#030a2e"; for (let y = 0; y < H + 20; y += 20) for (let x = (y / 20) % 2 ? 10 : 0; x < W + 20; x += 20) { const r = clamp((Math.hypot(x - 800, (y - 320) * 1.2) - 260) / 620) * 11; if (r > 0.6) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } } g.restore();
  foco(g, 800, 330, f, { cor: "#eafaff", a: 0.75, r: 420, n: 80 }); const tinta = ease.outExpo(p(z, 0.28, 0.7)); if (tinta) { mancha(g, 1060, 190, 210 * tinta, 31, "#ffd028"); mancha(g, 560, 560, 230 * tinta, 44, "#12e0c0"); mancha(g, 1130, 590, 170 * tinta, 52, "#7a5cff"); mancha(g, 600, 130, 130 * tinta, 63, "#f7fbff"); }
  // sai em preto e branco e a cor toma conta a partir do olho
  const hx = 820, hy = 505, hw = 650 * lerp(0.35, 1, sl) * (1 + z * 0.016), o = { rosto: [0.54, 0.29, 0.21], forca: 1.5 };
  g.save(); g.lineJoin = "round"; por(g, (A.hcB ??= silhueta(A["heroi-c"], "#ffffff")), hx - 7, hy - 5, hw * 1.03); por(g, A.hcB, hx + 8, hy + 4, hw * 1.03); g.restore();
  if (cor < 1) heroi("heroi-c", t, hx, hy, hw, { ...o, filtro: "grayscale(1) brightness(1.75) contrast(1.5)" });
  if (cor > 0) { g.save(); const ox = hx - 0.02 * hw, oy = hy - 0.2 * hw * 1.5; g.beginPath(); const q = rnd(6); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.283, r = cor * 1150 * (0.82 + q() * 0.3); g.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r); } g.clip(); heroi("heroi-c", t, hx, hy, hw, { ...o, olhos: [[0.47, 0.295], [0.622, 0.295]], luzOlho: 0.12 + Math.exp(-(z - 0.3) * 4) * 1.4 }); g.restore(); }
  fagulhas(g, z - 0.28, { n: z > 0.28 ? 90 : 0, tipo: "explode", x: 800, y: 340, v: 1000, cores: ["#ffd028", "#ffffff", "#7df9ff"] });
  const ab = ease.out(p(z, 0.02, 0.75)); if (ab < 1) pag.forEach((c, i) => { const l = i ? 1 : -1; g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 40; g.translate(W / 2 + l * ab * 1100, H / 2 + ab * ab * 260); g.rotate(l * ab * 0.42); g.scale(1 + ab * 0.25, 1 + ab * 0.25); g.drawImage(c, -W / 2, -H / 2); g.restore(); });
  if (z > 0.35) { const e = ease.outExpo(p(z, 0.35, 0.7)); g.save(); g.translate(0, 430); g.transform(1, -0.07, 0, 1, 0, 0); g.fillStyle = "#08080c"; g.fillRect(-20, 0, 560 * e, 190); g.fillStyle = "#ffd028"; g.fillRect(-20, 190, 525 * e, 12); g.restore(); }
  g.save(); g.translate(64, 596); g.rotate(-0.07); letreiro(g, z - 0.42, { nome: NOME, sub: "", x: 0, y: 0, tam: 178, metal: ["#ffffff", "#ffffff", "#ffd028", "#ffd028"] }); const s2 = ease.outExpo(p(z, 0.62, 0.95)); if (s2) { g.globalAlpha = s2; g.font = "54px Barlow"; g.letterSpacing = "8px"; g.lineWidth = 12; g.strokeStyle = "#08080c"; g.lineJoin = "round"; g.strokeText(SUB, 2, 88); g.fillStyle = "#ffd028"; g.fillText(SUB, 2, 88); } g.restore();
  return { t, flash: Math.exp(-z * 10), tremor: 0.8 * Math.exp(-z * 4) + (z > 0.3 ? 0.5 * Math.exp(-(z - 0.3) * 6) : 0), brilho: 0.14, vinheta: 0.3, cx: 0.63, cy: 0.42, zoom: 0.25 * Math.exp(-z * 7) };
}

const CENA = { a: [varA, 6.1], b: [varB, 6.0], c: [varC, 5.3] }[v];
window.quadro = (f) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none"; const o = CENA[0](f); return acaba(g.canvas, o).toDataURL("image/png"); };
window.pronto = Math.round(CENA[1] * FPS);
