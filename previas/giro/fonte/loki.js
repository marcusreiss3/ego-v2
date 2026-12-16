// Mundo do Loki (mítica): arrebenta as correntes, o tempo para, ele ultrapassa o raio, sai da tela e volta antes do trovão.
// Um plano só, sem corte: a câmera recua na largada, segue a corrida, espera vazia e fecha nele quando ele cruza os braços.
import * as THREE from "three";
import { W, H, clamp, lerp, p, ease, rnd, tresD, raios, foco, brilho, fagulhas, velocidade, por, silhueta } from "./motor.js";
const ACORDA = 0.34, PUXA = 0.56, TENSA = 0.68, ROMPE = 0.8, CRUZA = 0.84, ARMA = 1.12, LARGA = 1.24, SAI = 2.6, FORA = 2.76, RET = 3.02, D = 4.72;
const OURO = ["#fff3c4", "#f5c542", "#ff9d2e"], AZUL = "#5b4bff", U = 720 / (2 * 10 * Math.tan((25 * Math.PI) / 180)), mx = (x) => (x - W / 2) / U, my = (y) => (H / 2 - y) / U;
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 200), elos = [], gotas = []; let metal, quente;
cena.add(new THREE.HemisphereLight("#8fb0ff", "#1a1230", 1.1)); for (const [c, f, x, y, z] of [["#ffd98a", 5, -4, 6, 6], ["#6f7bff", 4, 6, -2, 3], ["#ffffff", 2, 0, 3, 8]]) { const l = new THREE.DirectionalLight(c, f); l.position.set(x, y, z); cena.add(l); }
// ---------- correntes: corda de verdade (verlet), desenhada elo por elo ----------
const PASSO = 27, CHAO0 = 692, CORPO = 700;
// juntas em cada pose (fração do desenho): pulso esquerdo, pulso direito, tornozelo esquerdo, tornozelo direito
const JUNTAS = [[[0.284, 0.443], [0.716, 0.443], [0.365, 0.865], [0.635, 0.865]], [[0.284, 0.443], [0.716, 0.443], [0.365, 0.865], [0.635, 0.865]], [[0.36, 0.4], [0.642, 0.4], [0.36, 0.865], [0.64, 0.865]], [[0.436, 0.3], [0.564, 0.3], [0.365, 0.865], [0.635, 0.865]], [[0.44, 0.31], [0.56, 0.31], [0.365, 0.865], [0.635, 0.865]]];
const poseEm = (t) => (t < ACORDA ? 0 : t < PUXA ? 1 : t < TENSA ? 2 : t < CRUZA ? 3 : 4);
/** pulso entre uma pose e outra: a corrente sente um puxão contínuo, não um degrau */
function junta(i, t) { const n = poseEm(t), ini = [0, ACORDA, PUXA, TENSA, CRUZA][n], k = ease.out(p(t, ini, ini + 0.09)), a = JUNTAS[Math.max(0, n - 1)][i], b = JUNTAS[n][i]; return [W / 2 + (lerp(a[0], b[0], k) - 0.5) * CORPO, CHAO0 + (lerp(a[1], b[1], k) - 0.967) * CORPO]; }
const CORRENTES = [[0, -70, 60, 5, 0], [1, 1350, 60, 5, 0.02], [0, -80, 560, 4, 0.03], [1, 1360, 560, 4, 0.01], [2, 60, 790, 3, 0.05], [3, 1220, 790, 3, 0.04]]; // [junta, âncora x, y, elos que sobram no corpo, atraso]
/** simula do zero até t (poucos nós): o resultado é sempre o mesmo para o mesmo quadro */
function cordas(t) {
  const fim = Math.min(t, LARGA), dt = 1 / 120; return CORRENTES.map(([j, ax, ay, resto, at], c) => {
    const [x0, y0] = junta(j, 0), L = Math.hypot(x0 - ax, y0 - ay) * 1.035, n = Math.round(L / PASSO), seg = L / n, N = Array.from({ length: n + 1 }, (_, i) => { const k = i / n, x = lerp(ax, x0, k), y = lerp(ay, y0, k) + Math.sin(k * Math.PI) * 26; return { x, y, px: x, py: y }; }), corte = n - resto, rompe = ROMPE + at; let solta = false;
    for (let s = 0; s < fim; s += dt) {
      if (!solta && s >= rompe) { solta = true; const dx = N[corte - 1].x - N[corte].x, dy = N[corte - 1].y - N[corte].y, d = Math.hypot(dx, dy) || 1; for (let i = 1; i < corte; i++) { const f = (i / corte) ** 2 * 15; N[i].px -= (dx / d) * f + Math.sin(i * 0.9 + c) * f * 0.35; N[i].py -= (dy / d) * f * 0.8 - Math.cos(i * 0.7 + c) * f * 0.4; } }
      for (let i = 1; i <= n; i++) { const a = N[i], vx = (a.x - a.px) * 0.988, vy = (a.y - a.py) * 0.988; a.px = a.x; a.py = a.y; a.x += vx; a.y += vy + 2300 * dt * dt; if (a.y > 712) { a.y = 712; a.px = a.x - vx * 0.6; } }
      const [jx, jy] = junta(j, s), largou = s > ARMA; for (let r = 0; r < 26; r++) { N[0].x = ax; N[0].y = ay; if (!largou) { N[n].x = jx; N[n].y = jy; } for (let i = 0; i < n; i++) { if (solta && i === corte - 1) continue; const a = N[i], b = N[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = ((d - seg) / d) * 0.5; if (d < seg && !solta) continue; a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f; } }
    }
    const [jx, jy] = junta(j, Math.min(fim, ARMA)); if (fim <= ARMA) { N[n].x = jx; N[n].y = jy; } return { N, corte, solta, seg };
  });
}
function prepara() {
  metal = new THREE.MeshStandardMaterial({ color: "#c9963e", metalness: 0.55, roughness: 0.32, emissive: "#5a3208", emissiveIntensity: 0.55 }); quente = [0.5, 1, 1.7].map((e, i) => new THREE.MeshStandardMaterial({ color: "#ffd98a", emissive: ["#c4550a", "#ff8a1e", "#ffc45a"][i], emissiveIntensity: e }));
  const elo = new THREE.TorusGeometry(0.5, 0.15, 10, 22); elo.scale(1.42, 0.9, 1); for (let i = 0; i < 240; i++) { const m = new THREE.Mesh(elo, metal); m.rotation.order = "ZXY"; elos.push(m); cena.add(m); }
  const q = rnd(7), gm = new THREE.SphereGeometry(0.04, 8, 8), ga = new THREE.MeshStandardMaterial({ color: "#cfe4ff", emissive: "#4f86e0", emissiveIntensity: 0.75, roughness: 0.1 }); for (let i = 0; i < 420; i++) { const m = new THREE.Mesh(gm, ga); m.scale.set(0.7, 1.7 + q() * 2.2, 0.7); m.userData.p = new THREE.Vector3((q() - 0.5) * 34, (q() - 0.5) * 12, -10 + q() * 17); gotas.push(m); cena.add(m); }
}
function pinta(g, camx = 0) { cam.position.set(camx, 0, 10); cam.lookAt(camx, 0, 0); g.drawImage(tresD(cena, cam), 0, 0); }
/** desenha as cordas; calor = quanto os elos perto do rompimento esquentaram; dx e esc acompanham a câmera */
function correntes(g, cs, calor, proj, a = 1) { if (a <= 0) return; for (const m of gotas) m.visible = false; let k = 0; for (const { N, corte, solta } of cs) for (let i = 0; i < N.length - 1 && k < elos.length; i++) { if (solta && i === corte - 1) continue; const m = elos[k++], [x0, y0] = proj(N[i].x, N[i].y), [x1, y1] = proj(N[i + 1].x, N[i + 1].y), e = proj.e; m.visible = true; m.position.set(mx((x0 + x1) / 2), my((y0 + y1) / 2), 0.2); m.rotation.set(i % 2 ? 1.35 : 0.22, 0, Math.atan2(-(y1 - y0), x1 - x0)); m.scale.setScalar((PASSO / U) * 1.03 * e); const h = calor * Math.exp(-Math.abs(i - corte) * 0.3); m.material = h > 0.66 ? quente[2] : h > 0.36 ? quente[1] : h > 0.15 ? quente[0] : metal; } for (; k < elos.length; k++) elos[k].visible = false; g.save(); g.globalAlpha = a; pinta(g); g.restore(); }
/** pingos parados no ar, com profundidade de verdade */
function pingos(g, x, frente, a = 1) { if (a <= 0) return; for (const m of elos) m.visible = false; for (const m of gotas) { const d = m.userData.p, dx = ((d.x - x + 17) % 34 + 34) % 34 - 17; m.position.set(x + dx, d.y, d.z); m.visible = frente ? d.z > 1.2 && Math.abs(d.y) > 2.6 : d.z <= 1.2; } g.save(); g.globalAlpha = a; pinta(g, x); g.restore(); }
// ---------- céu e raios (desenhados, somando luz) ----------
function chuva(g, t, n, a = 0.5) { const q = rnd(3); g.save(); g.strokeStyle = "#a9c6ff"; g.lineCap = "round"; for (let i = 0; i < n; i++) { const z = 0.4 + q() * 1.1, x = q() * (W + 200) - 100, y = (q() * H * 1.3 + t * 1700 * z) % (H * 1.3) - 100; g.globalAlpha = a * z * 0.6; g.lineWidth = 1.6 * z; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7 * z, y + 46 * z); g.stroke(); } g.restore(); }
function ceu(g, A, o = {}) { const im = A.ceu, w = W * (o.z ?? 1.25), h = (w * im.height) / im.width; por(g, im, W / 2 + (o.x ?? 0), (o.hz ?? 508) - (0.665 - 0.5) * h, w, { filtro: o.filtro ?? "none" }); }
/** um raio no horizonte, com a claridade dele nas nuvens e no gramado molhado */
function caiRaio(g, A, n, x, larg, a, o = {}) {
  if (a <= 0.01) return; const im = A["raio" + n], hz = o.hz ?? 505, topo = -40, h = (hz - topo) * 1.13; brilho(g, x, 30, 460, "#5a5cff", 0.55 * a); g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = a; g.drawImage(im, x - larg / 2, topo, larg, h); g.restore();
  // onde ele toca o chão: luz espalhada no horizonte e descendo no gramado molhado
  const px = x + (n === 2 ? -0.02 : 0) * larg; for (const [rx, ry, dy, al] of [[210, 26, 4, 0.95], [70, 60, 0, 0.9], [60, 190, 70, 0.4]]) { g.save(); g.translate(px, hz + dy); g.scale(1, ry / rx); brilho(g, 0, 0, rx, "#8f8bff", al * a); g.restore(); }
}
/** clarão de um raio: acende, pisca uma vez e apaga */
const pisca = (s) => (s < 0 ? 0 : s < 0.05 ? 1 : s < 0.09 ? 0.35 : Math.exp(-(s - 0.09) * 6.5) * 0.95);
/** halo da carta: anéis e raios de ouro */
function halo(g, x, y, k, t) { if (k <= 0) return; const e = ease.back(clamp(k)); g.save(); g.translate(x, y); g.scale(e, e); const v0 = g.createRadialGradient(0, 0, 90, 0, 0, 430); v0.addColorStop(0, "rgba(40,16,4,.9)"); v0.addColorStop(0.55, "rgba(60,26,6,.62)"); v0.addColorStop(1, "rgba(20,8,20,0)"); g.fillStyle = v0; g.fillRect(-430, -430, 860, 860); g.globalAlpha = 0.6; g.globalCompositeOperation = "lighter"; brilhoSuave(g, 300); g.globalCompositeOperation = "source-over"; g.shadowColor = "#ff9d2e"; g.shadowBlur = 16; for (const [r, w, v, n] of [[172, 7, 0.25, 0], [204, 2.4, -0.4, 60], [236, 4, 0.18, 0], [262, 1.8, -0.2, 90]]) { g.strokeStyle = "#ffb52e"; g.globalAlpha = 0.5; g.lineWidth = w * 2.6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.strokeStyle = "#ffe08a"; g.globalAlpha = 1; g.lineWidth = w * 0.8; if (n) g.setLineDash([r * 0.06, r * 0.045]); g.lineDashOffset = t * 60 * v; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.setLineDash([]); } for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283 + t * 0.12, l = i % 4 ? 290 + (i % 2) * 26 : 400 + Math.sin(t * 5 + i) * 22; g.globalAlpha = 0.85; g.fillStyle = i % 4 ? "#f5b03a" : "#ffe9a8"; g.beginPath(); g.moveTo(Math.cos(a - 0.018) * 268, Math.sin(a - 0.018) * 268); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.lineTo(Math.cos(a + 0.018) * 268, Math.sin(a + 0.018) * 268); g.fill(); } g.restore(); }
const brilhoSuave = (g, r) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.5); q.addColorStop(0, "rgba(255,200,90,.75)"); q.addColorStop(0.5, "rgba(255,140,30,.28)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3); };
/** risco de luz que ele deixa */
function rastro(g, x0, x1, y, h, a) { if (a <= 0) return; g.save(); g.globalCompositeOperation = "lighter"; const q = rnd(12); for (let i = 0; i < 26; i++) { const yy = y + (q() - 0.5) * h, gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.75, i % 3 ? AZUL : "#b28cff"); gr.addColorStop(1, i % 4 ? "#dcd6ff" : "#ffe9a8"); g.globalAlpha = a * (0.3 + q() * 0.6); g.fillStyle = gr; g.fillRect(x0 + q() * 200, yy, x1 - x0 - 200, 1.5 + q() * 6); } g.restore(); }
const POUSO = [0.967, 0.967, 0.967, 0.967, 0.967, 0.965], PE = { chega: [0.96, 0.953, 0.955, 0.967, 0.969, 0.975], para: [0.973, 0.973, 0.969, 0.975, 0.975, 0.975] };
// volta: [duração, desenho, quanto falta andar em larguras do corpo]; pé plantado não escorrega
const VOLTA = [[0.08, "corre1", -3.05], [0.08, "corre2", -2.45], [0.08, "corre3", -1.9], [0.085, "chega1", -1.36], [0.095, "chega2", -0.82], [0.115, "chega3", -0.42], [0.14, "chega4", -0.17], [0.12, "chega5", -0.036], [0.1, "chega6", 0.019], [0.1, "para1", -0.035], [0.1, "para2", -0.01], [0.09, "para3", -0.001], [0.09, "para4", -0.042], [0.09, "para5", -0.013], [9, "para6", 0]];
export default {
  mitica: true, nome: "LOKI", sub: "MÍTICA", tam: 235, fim: 2.45, metal: ["#ffffff", "#7be9ff", "#ff6fc6", "#fff0fa"], corSub: "#5fe6ff", entraDe: 0.72,
  hero: { x: 908, y: 548, w: 700, rosto: [0.5, 0.19, 0.2], olhos: [[0.441, 0.193], [0.556, 0.193]], corOlho: "#ffb52e", luzFim: 0.3, aura: [["#ff9d2e", 0, 1.025]], foco: [908, 260], forca: 0.35 }, brilhoFim: 0.12, brilhoIni: 0.2,
  olho: { x: 0.297, x2: 0.7, y: 0.583, esc: 0.9, centro: 0.499, alto: 40, raio: 46, brilho: 0.05, luz: "#ffc04a", faisca: ["#ffe9a8", "#8f7bff"], linhas: "#e6e0ff", flash: "#e9e4ff" }, D, flashFim: "#fff6dc", explode: ["#fff3c4", "#f5c542", "#8f7bff"],
  arte: ["ceu", "raioh", "raio1", "raio2", "raio3", ...[1, 2, 3, 4, 5, 6].flatMap((i) => ["corre" + i, "solta" + i, "chega" + i, "para" + i])], prepara,
  /** o olho não espera o mergulho: ele arranca para a direita e a câmera corre atrás */
  foge(g, A, t1, t, f, o) {
    const s = t1 - 0.8, arma = p(s, 0, 0.1), vai = ease.in(p(s, 0.1, 0.22)), cy = H / 2 + o.dy; g.fillStyle = "#03030c"; g.fillRect(0, 0, W, H); const resto = p(s, 0.14, 0.45);
    if (vai < 1) { const x = o.x - arma * 46 + vai * 2600; for (let i = 5; i > 0 && vai > 0; i--) por(g, o.im, x - i * 260 * vai, cy, o.w, { a: 0.22, modo: "lighter", ex: 1 + vai }); por(g, o.im, x, cy, o.w, { ex: 1 + vai * 1.4, ey: 1 - vai * 0.12 }); }
    if (vai > 0) { rastro(g, -200, W + 200, H / 2, 560, 1 - resto * 0.75); const sh = (A.olhoSombra ??= silhueta(o.im, AZUL)); por(g, sh, o.x + 40, cy, o.w, { a: 0.16 * (1 - resto), modo: "lighter" }); velocidade(g, f, { a: 0.7, n: 54, cor: "#c9c0ff", modo: "lighter", h: 6 }); }
    return { t, tremor: vai > 0 ? 0.8 * Math.exp(-(s - 0.1) * 7) : 0, flash: ease.in(p(s, 0.36, 0.45)), flashCor: "#e9e4ff", zoom: vai * 0.12, brilho: 0.16, vinheta: 0.6, ca: 0.002 + vai * 0.01 };
  },
  mundo(g, A, t2, t, f) {
    const gelo = ease.out(p(t2, LARGA - 0.04, LARGA + 0.12)), recua = ease.io(p(t2, LARGA - 0.05, LARGA + 0.42)), s = t2 - LARGA, sai = ease.in(p(t2, SAI, FORA)), vazio = t2 >= FORA;
    // quanto a câmera andou (em unidades 3D): acelera, acompanha, e para quando ele some
    const corre = Math.max(0, s), anda = corre <= 0 ? 0 : t2 < SAI ? 8.4 * (corre - 0.22 * (1 - Math.exp(-corre / 0.22))) : 8.4 * (SAI - LARGA - 0.22) + 8.4 * 0.24 * (1 - Math.exp(-(t2 - SAI) / 0.24));
    const fecha = ease.io(p(t2, RET + 0.5, D - 0.16)), soco = ease.in(p(t2, D - 0.17, D)), z = 1 + fecha * 0.34 + soco * 1.15;
    g.save(); g.translate(908, 300); g.scale(z, z); g.translate(-lerp(908, 908, fecha), -300);
    ceu(g, A, { z: lerp(1.25, 1.34, recua) + Math.min(t2, LARGA) * 0.02, hz: lerp(508, 488, recua), x: lerp(0, 70, recua) - anda * 5.5, filtro: `saturate(${lerp(1, 0.68, gelo)}) brightness(${lerp(1, 1.06, gelo)})` });
    if (gelo) { g.save(); g.globalAlpha = 0.14 * gelo; g.fillStyle = "#1a1f7a"; g.fillRect(-W, -H, W * 3, H * 3); g.restore(); }
    // um raio cai ao longe enquanto ele está preso; outro fica parado no meio do caminho
    caiRaio(g, A, 1, 1010 - anda * 22, 210, t2 < LARGA ? pisca(t2 - 0.12) * 0.8 : 0); const px0 = 1400 - anda * 76; if (gelo) { caiRaio(g, A, 2, px0, 560, 0.85 * gelo, { hz: 488 }); caiRaio(g, A, 3, px0 + 700 + anda * 18, 190, 0.45 * gelo, { hz: 488 }); }
    const chao = lerp(CHAO0, 628, recua), w = lerp(CORPO, 560, recua);
    if (t2 < LARGA) { // correntes: arrebentam, caem e se desfazem em faísca antes da largada
      const cs = cordas(t2), e = lerp(1, 0.8, recua), proj = (x, y) => [W / 2 + (x - W / 2) * e - anda * U * 0.8, chao + (y - CHAO0) * e]; proj.e = e; const calor = ease.in(p(t2, PUXA, ROMPE)) * (t2 > ROMPE ? Math.exp(-(t2 - ROMPE) * 5) : 1);
      if (t2 < ARMA) { const n = poseEm(t2) + 1, x = W / 2, esf = n === 3 || n === 4 ? Math.sin(f * 2.6) * 2.4 * calor : 0, ini = [0, ACORDA, PUXA, TENSA, CRUZA][n - 1], m = Math.exp(-(t2 - ini) * 16); if (calor > 0.2 && t2 < ROMPE + 0.3) { raios(g, x, 300, t, { cor: "#ffb52e", a: 0.3 * calor, n: 18 }); brilho(g, x, 330, 420, "#ffae3a", 0.35 * calor); } g.save(); g.globalAlpha = 0.3; g.translate(x, chao + 0.467 * w * 0.5); g.scale(1, -0.5); g.filter = "blur(5px)"; g.drawImage(A["solta" + n], -w / 2, -w / 2, w, w); g.restore(); por(g, A["solta" + n], x + esf, chao - 0.467 * w, w, { ey: 1 - m * 0.012 * (n > 2 ? 1 : 0), ex: 1 + m * 0.012 * (n > 2 ? 1 : 0) }); }
      else if (t2 < LARGA) por(g, A.solta6, W / 2 + 0.05 * w - 14 * ease.out(p(t2, ARMA, LARGA)), chao - 0.465 * w, w, { ey: 1 - 0.03 * Math.sin(p(t2, ARMA, LARGA) * 3.14) });
      const some = p(t2, ARMA - 0.12, LARGA - 0.03); correntes(g, cs, Math.max(calor, some), proj, 1 - some * some); if (some > 0) { const q = rnd(41); g.save(); g.globalCompositeOperation = "lighter"; cs.forEach(({ N }) => N.forEach((v, i) => { for (let j = 0; j < 2; j++) { const [x, y] = proj(v.x, v.y), dx = (q() - 0.5) * 60, dy = -q() * 46, r = 1.4 + q() * 2.6; g.globalAlpha = Math.sin(some * 3.14) * 0.95; g.fillStyle = OURO[(i + j) % 3]; g.beginPath(); g.arc(x + dx * some, y + dy * some, r, 0, 7); g.fill(); } })); g.restore(); } cs.forEach((c, i) => { const q = t2 - ROMPE - CORRENTES[i][4]; if (q > 0 && q < 0.7 && t2 < LARGA) { const [x, y] = proj(c.N[c.corte].x, c.N[c.corte].y); brilho(g, x, y, 150 * Math.exp(-q * 12) + 6, "#ffe0a0", Math.exp(-q * 7)); fagulhas(g, q, { tipo: "explode", x, y, n: 16, v: 420, s: 20 + i, cores: OURO }); } });
    }
    if (t2 < LARGA) chuva(g, t2, 130, 0.45); pingos(g, anda, false, gelo);
    // o raio que vai na frente, e ele passa
    const k = p(s, 0.02, SAI - LARGA), ponta = 1330 - 1760 * Math.pow(k, 1.7), lh = 1900, hh = (lh * A.raioh.height) / A.raioh.width, yr = 262; if (s > 0 && ponta > -700) { g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = ease.out(p(s, 0, 0.1)); g.drawImage(A.raioh, ponta - 0.922 * lh, yr - 0.497 * hh, lh, hh); g.restore(); brilho(g, ponta - 30, yr, 120 + Math.sin(f * 1.9) * 12, "#ffdf8f", 0.8); brilho(g, ponta - 60, chao + 40, 260, "#c98a2e", 0.28); }
    const sombra = (im, x, base) => { g.save(); g.globalAlpha = 0.28; g.translate(x, chao + (base - 0.5) * w * 0.5); g.scale(1, -0.5); g.filter = "blur(5px)"; g.drawImage(im, -w / 2, -w / 2, w, w); g.restore(); };
    if (s >= 0 && !vazio) {
      const i = Math.floor(s * 12.5) % 6, n = i + 1, px = W / 2 + 0.05 * w - 14 + Math.sin(p(s, 0, SAI - LARGA) * 3.14) * -40 + sai * 1250, cy = chao - 0.455 * w; rastro(g, -260, px + 20, cy + 10, 320, Math.min(0.6, s * 2) + sai * 0.4);
      for (let j = 4; j > 0; j--) { const m = ((i - j + 12) % 6) + 1; if (s > j * 0.08) por(g, (A["sc" + m] ??= silhueta(A["corre" + m], j % 2 ? AZUL : "#9a6bff")), px - j * (72 + sai * 240), cy, w, { a: 0.42 - j * 0.075, modo: "lighter" }); } sombra(A["corre" + n], px, 0.955); por(g, A["corre" + n], px, cy, w, { ex: 1 + sai * 0.8, ey: 1 - sai * 0.14 });
    }
    // volta: desacelera, para, vira e cruza os braços
    const v = t2 - RET; if (v >= 0) {
      let ac = 0, i = 0; while (v >= ac + VOLTA[i][0]) ac += VOLTA[i++][0]; const [dur, nome, pos] = VOLTA[i], prox = VOLTA[i + 1]?.[2] ?? pos, kk = p(v - ac, 0, dur), x = 908 + 0.017 * w + (i < 6 ? lerp(pos, prox, kk) : pos) * w, n = Number(nome.at(-1)), base = nome.startsWith("corre") ? 0.955 : PE[nome.slice(0, -1)][n - 1], cy = chao - (base - 0.5) * w, vel = clamp(1 - v / 0.62);
      if (vel > 0) { rastro(g, -300, x, cy + 10, 320, 0.75 * vel); for (let j = 3; j > 0; j--) por(g, (A["s" + nome] ??= silhueta(A[nome], AZUL)), x - j * 80 * vel, cy, w, { a: (0.4 - j * 0.09) * vel, modo: "lighter" }); } sombra(A[nome], x, base); por(g, A[nome], x, cy, w);
      const fr = v - 0.5; if (fr > 0 && fr < 0.7) { g.save(); const q = rnd(6); for (let j = 0; j < 34; j++) { const a = -0.15 - q() * 1.1, sp = 160 + q() * 420, X = x + 0.2 * w + Math.cos(a) * sp * fr, Y = chao + Math.sin(a) * sp * fr + 900 * fr * fr; if (Y > chao + 8) continue; g.globalAlpha = clamp(1.2 - fr * 1.6); g.fillStyle = "#cfe0ff"; g.beginPath(); g.ellipse(X, Y, 1.6 + q() * 2.6, 2.4 + q() * 4, a, 0, 7); g.fill(); } g.restore(); }
    }
    pingos(g, anda, true, gelo); g.restore();
    if (t2 > FORA - 0.05) { // passou reto pela borda e trincou o canto da imagem
      const q0 = t2 - FORA + 0.05, e = ease.out(clamp(q0 / 0.12)), q = rnd(9), some = 1 - p(t2, RET - 0.06, RET + 0.16); rastro(g, 0, W, 420, 300, Math.exp(-q0 * 6)); brilho(g, W, 420, 330 * Math.exp(-q0 * 7) + 12, "#e9e4ff", Math.exp(-q0 * 5)); if (some > 0) { g.save(); g.globalAlpha = some; g.strokeStyle = "#f3f0ff"; g.shadowColor = AZUL; g.shadowBlur = 12; for (let i = 0; i < 11; i++) { let a = Math.PI / 2 + 0.15 + (i / 10) * 2.85, x = W + 4, y = 420; g.lineWidth = 1 + q() * 2.6; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { a += (q() - 0.5) * 0.6; const l = (18 + q() * 40) * e; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); } g.stroke(); } g.restore(); } }
    foco(g, W / 2, H / 2, f, { a: 0.28 * (1 - p(t2, 0, 0.45)), r: 430, cor: "#dcd6ff", n: 60 });
    const rp = t2 - ROMPE, estouro = rp >= 0 ? Math.exp(-rp * 8) : 0, fim = t2 > FORA ? Math.exp(-(t2 - FORA) * 9) : 0, larga = s >= 0 ? Math.exp(-s * 7) : 0;
    return { flash: Math.exp(-t2 * 13) + pisca(t2 - 0.12) * (t2 < LARGA ? 0.14 : 0) + estouro * 0.3 + soco, flashCor: soco ? "#fff6dc" : "#f3efff", tremor: estouro * 0.75 + p(t2, PUXA, ROMPE) * (rp < 0 ? 0.24 : 0) + larga * 0.45 + fim * 0.5, zoom: larga * 0.1 + sai * (vazio ? 0 : 0.14) + soco * 0.4, cx: soco ? 0.71 : 0.5, cy: 0.45, brilho: 0.13, sat: vazio ? lerp(1, 0.6, p(t2, FORA, FORA + 0.25)) + 0.4 * p(v, 0, 0.3) : 1, ca: 0.0015 + sai * (vazio ? 0 : 0.008) + estouro * 0.005, vinheta: 0.55 };
  },
  fundo(g, A, u, t) {
    const L = [[2, 330, 560, 0], [3, 1200, 230, 0.07], [1, 640, 230, 0.62], [2, 1130, 520, 1.12], [3, 250, 250, 1.6]], claro = Math.max(...L.map((r) => pisca(u - r[3]))); ceu(g, A, { z: 1.46 + u * 0.02, x: 110, hz: 560, filtro: `brightness(${0.95 + claro * 0.45}) saturate(1.2)` });
    for (const [n, x, w, at] of L) caiRaio(g, A, n, x, w, pisca(u - at), { hz: 560 }); raios(g, 908, 235, t, { cor: "#ffb52e", a: 0.34 * ease.out(p(u, 0, 0.5)), n: 22 }); halo(g, 908, 222, p(u, 0.02, 0.4), t); chuva(g, t, 90, 0.35);
  },
  frente(g, A, u, t) { chuva(g, t + 5, 34, 0.5); fagulhas(g, u, { n: 34, cores: OURO }); },
};
