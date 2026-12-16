// Motor de motion: composição 2D por quadro + WebGL para deformar o personagem, cenas 3D e o acabamento da imagem.
import * as THREE from "three";
export const W = 1280, H = 720, FPS = 24;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** progresso 0..1 de t entre a e b */
export const p = (t, a, b) => clamp((t - a) / (b - a));
export const ease = {
  out: (x) => 1 - Math.pow(1 - x, 3), outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)), in: (x) => x * x * x, inExpo: (x) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10)),
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), back: (x) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2),
};
export const rnd = (s) => { let a = s * 2654435761 >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const novo = (w = W, h = H) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; return g; };
export const carrega = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { console.warn("falta", src); ok(null); }; i.src = src; });

// ---------- deformação do personagem (vento no cabelo e na roupa, respiração) ----------
const gl = (w, h) => { const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true }); r.setSize(w, h, false); r.setClearColor(0, 0); r.outputColorSpace = THREE.LinearSRGBColorSpace; return r; };
const quad = (frag, uniforms) => { const s = new THREE.Scene(); const m = new THREE.ShaderMaterial({ uniforms, transparent: true, depthTest: false, premultipliedAlpha: true, blending: THREE.NoBlending, vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy*2.,0.,1.);}", fragmentShader: frag }); const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.frustumCulled = false; s.add(q); return { s, m, c: new THREE.Camera() }; };
const texs = new Map();
export const tex = (img) => { if (!texs.has(img)) { const t = new THREE.Texture(img); t.needsUpdate = true; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.premultiplyAlpha = true; texs.set(img, t); } return texs.get(img); };
let wr, wq;
/** @param o { t, forca, rosto:[x,y,raio] em uv (y para baixo), respira, sopro } */
export function deforma(img, o) {
  const w = img.width > img.height ? 1400 : 900, h = Math.round(w * img.height / img.width);
  wr ??= gl(w, h);
  wq ??= quad(`varying vec2 v;uniform sampler2D a;uniform float t,f,resp;uniform vec3 r;uniform vec2 asp;
  void main(){vec2 u=v;vec2 d=(u-vec2(r.x,1.-r.y))*asp;float k=smoothstep(r.z*.75,r.z*2.3,length(d));
  float cima=smoothstep(1.-r.y-.02,1.,u.y);float fora=abs(d.x);
  float onda=sin(u.y*17.-t*9.+u.x*6.)*.6+sin(u.y*31.+u.x*13.-t*14.)*.4;
  float peso=k*(cima*.9+smoothstep(.1,.5,fora)*.35+smoothstep(.5,.0,u.y)*.45);
  u.x+=onda*peso*.012*f;u.y+=cos(u.x*19.-t*11.)*peso*.007*f;
  u.y+=(u.y-.0)*resp;u.x+=(u.x-.5)*resp*.6;
  gl_FragColor=texture2D(a,u);}`, { a: { value: null }, t: { value: 0 }, f: { value: 1 }, resp: { value: 0 }, r: { value: new THREE.Vector3() }, asp: { value: new THREE.Vector2() } });
  wr.setSize(w, h, false);
  const u = wq.m.uniforms;
  u.a.value = tex(img); u.t.value = o.t; u.f.value = o.forca ?? 1; u.r.value.set(...o.rosto); u.asp.value.set(1, img.height / img.width); u.resp.value = Math.sin(o.t * 2.4) * 0.006 * (o.respira ?? 1);
  wr.clear(); wr.render(wq.s, wq.c);
  return wr.domElement;
}

// ---------- 3D ----------
let r3;
export function tresD(cena, cam) { r3 ??= gl(W, H); r3.outputColorSpace = THREE.SRGBColorSpace; r3.clear(); r3.render(cena, cam); return r3.domElement; }

// ---------- acabamento: brilho, tremor, aberração, zoom borrado, inversão, vinheta ----------
let fr, fq, ft, bt; const bl = novo(320, 180), bl2 = novo(320, 180);
export function acaba(canvas, o = {}) {
  fr ??= gl(W, H);
  if (!fq) {
    ft = new THREE.CanvasTexture(canvas); bt = new THREE.CanvasTexture(bl2.canvas);
    for (const x of [ft, bt]) { x.minFilter = THREE.LinearFilter; x.generateMipmaps = false; x.wrapS = x.wrapT = THREE.MirroredRepeatWrapping; }
    fq = quad(`varying vec2 v;uniform sampler2D a,b;uniform vec2 o,c;uniform float rot,z,ca,zoom,br,inv,vin,fl,sat,con;uniform vec3 fc;
    vec3 pega(vec2 u){vec2 d=u-c;vec3 s=vec3(0.);float n=0.;int N=zoom>.001?14:1;for(int i=0;i<14;i++){if(i>=N)break;float k=1.-zoom*float(i)/14.;vec2 q=c+d*k;vec2 e=(q-.5)*ca;s+=vec3(texture2D(a,q+e).r,texture2D(a,q).g,texture2D(a,q-e).b);n+=1.;}return s/n;}
    void main(){vec2 u=v-.5;u.x*=1.7778;float s=sin(rot),k=cos(rot);u=mat2(k,-s,s,k)*u;u.x/=1.7778;u=u/z+.5+o;
    vec3 x=pega(u)+texture2D(b,u).rgb*br;float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,sat);x=(x-.5)*con+.5;x=mix(x,1.-x,inv);
    float q=length((v-.5)*vec2(1.2,1.));x*=1.-vin*smoothstep(.35,.85,q);x=mix(x,fc,fl);gl_FragColor=vec4(clamp(x,0.,1.),1.);}`,
      { a: { value: ft }, b: { value: bt }, o: { value: new THREE.Vector2() }, c: { value: new THREE.Vector2() }, rot: { value: 0 }, z: { value: 1 }, ca: { value: 0 }, zoom: { value: 0 }, br: { value: 0 }, inv: { value: 0 }, vin: { value: 0 }, fl: { value: 0 }, sat: { value: 1 }, con: { value: 1 }, fc: { value: new THREE.Color(1, 1, 1) } });
  }
  bl.globalCompositeOperation = "copy"; bl.filter = "brightness(0.95) contrast(2.6)"; bl.drawImage(canvas, 0, 0, 320, 180);
  bl2.globalCompositeOperation = "copy"; bl2.filter = "blur(9px)"; bl2.drawImage(bl.canvas, 0, 0);
  ft.image = canvas; ft.needsUpdate = bt.needsUpdate = true;
  const u = fq.m.uniforms, tr = (o.tremor ?? 0) ** 2, t = o.t ?? 0;
  u.o.value.set(Math.sin(t * 61) * 0.03 * tr, Math.sin(t * 83 + 1) * 0.04 * tr); u.rot.value = Math.sin(t * 47) * 0.035 * tr + (o.gira ?? 0); u.z.value = (o.z ?? 1) * (1 + tr * 0.06);
  u.c.value.set(o.cx ?? 0.5, 1 - (o.cy ?? 0.5)); u.ca.value = (o.ca ?? 0.0015) + tr * 0.012; u.zoom.value = o.zoom ?? 0; u.br.value = o.brilho ?? 0.3; u.inv.value = o.inv ?? 0; u.vin.value = o.vinheta ?? 0.45; u.fl.value = clamp(o.flash ?? 0); u.fc.value.set(o.flashCor ?? "#ffffff").convertLinearToSRGB(); u.sat.value = o.sat ?? 1; u.con.value = o.con ?? 1;
  fr.render(fq.s, fq.c);
  return fr.domElement;
}

// ---------- desenho ----------
export function por(g, img, cx, cy, w, o = {}) { if (!img) return; const h = w * img.height / img.width; g.save(); g.globalAlpha = o.a ?? 1; if (o.modo) g.globalCompositeOperation = o.modo; if (o.filtro) g.filter = o.filtro; g.translate(cx, cy); if (o.r) g.rotate(o.r); g.scale((o.ex ?? 1) * (o.vira ? -1 : 1), o.ey ?? 1); g.drawImage(img, -w / 2, -h / 2, w, h); g.restore(); }
export function cobre(g, img, o = {}) { const k = Math.max(W / img.width, H / img.height) * (o.z ?? 1); por(g, img, W / 2 + (o.x ?? 0), H / 2 + (o.y ?? 0), img.width * k, o); }
export function raios(g, cx, cy, t, o = {}) { const n = o.n ?? 22; g.save(); g.globalCompositeOperation = o.modo ?? "lighter"; g.translate(cx, cy); g.rotate(t * (o.v ?? 0.25)); const q = rnd(o.s ?? 4); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + q() * 0.2, l = (0.05 + q() * 0.13) * (o.larg ?? 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1100); gr.addColorStop(0, o.cor ?? "#f5c542"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = (o.a ?? 0.5) * (0.5 + q() * 0.5); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - l) * 1100, Math.sin(a - l) * 1100); g.lineTo(Math.cos(a + l) * 1100, Math.sin(a + l) * 1100); g.fill(); } g.restore(); }
/** linhas de foco (mangá): mudam a cada 2 quadros */
export function foco(g, cx, cy, f, o = {}) { const q = rnd(77 + Math.floor(f / 2)); g.save(); g.fillStyle = o.cor ?? "#fff"; g.globalAlpha = o.a ?? 0.8; for (let i = 0; i < (o.n ?? 90); i++) { const a = q() * 6.283, r0 = (o.r ?? 300) * (0.85 + q() * 0.7), l = 0.004 + q() * 0.016; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0 * 1.25, cy + Math.sin(a) * r0 * 0.8); g.lineTo(cx + Math.cos(a - l) * 1500, cy + Math.sin(a - l) * 1500); g.lineTo(cx + Math.cos(a + l) * 1500, cy + Math.sin(a + l) * 1500); g.fill(); } g.restore(); }
export function velocidade(g, f, o = {}) { const q = rnd(31 + Math.floor(f / (o.passo ?? 1))); g.save(); g.globalAlpha = o.a ?? 0.6; if (o.modo) g.globalCompositeOperation = o.modo; for (let i = 0; i < (o.n ?? 40); i++) { const y = q() * H, l = 200 + q() * 700, x = q() * (W + l) - l, h = 1 + q() * (o.h ?? 5); const gr = g.createLinearGradient(x, 0, x + l, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, o.cor ?? "#fff"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(x, y, l, h); } g.restore(); }
export function brilho(g, x, y, r, cor, a = 1) { g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = clamp(a); const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "#fff"); q.addColorStop(0.18, cor); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
/** fagulhas subindo ou explodindo, com rastro */
export function fagulhas(g, t, o = {}) { const q = rnd(o.s ?? 9); g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round"; for (let i = 0; i < (o.n ?? 60); i++) { const a = q() * 6.283, v = 0.3 + q(), b = q(), c = q(); let x, y, dx, dy, al; if (o.tipo === "explode") { const d = (o.v ?? 900) * v * ease.out(clamp(t / 1.1)); x = o.x + Math.cos(a) * d; y = o.y + Math.sin(a) * d + 240 * t * t; dx = Math.cos(a) * 40 * v * clamp(1 - t); dy = Math.sin(a) * 40 * v * clamp(1 - t); al = clamp(1.25 - t); } else { const k = (b + t * 0.22 * v) % 1; x = c * W + Math.sin(t * 2 + a) * 22; y = H * 1.05 - k * H * 1.15; dx = 0; dy = 10 + v * 10; al = Math.sin(k * 3.14); } g.globalAlpha = al * (o.a ?? 0.9); g.strokeStyle = (o.cores ?? ["#ffe9a8", "#f5c542"])[i % (o.cores?.length ?? 2)]; g.lineWidth = 1.5 + b * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx, y - dy); g.stroke(); } g.restore(); }
export const silhueta = (img, cor) => { const g = novo(img.width, img.height); g.drawImage(img, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = cor; g.fillRect(0, 0, img.width, img.height); return g.canvas; };
/** quebra a imagem em cacos 3D (grade irregular com centro no impacto) */
export function cacos(img, cx, cy, semente = 5) {
  const q = rnd(semente), g = new THREE.Group(), N = 15, R = [0, 70, 170, 320, 540, 900], pts = R.map((r, i) => Array.from({ length: N }, (_, k) => { const a = ((k + (i % 2) * 0.5 + (q() - 0.5) * 0.5) / N) * 6.283, rr = r * (0.85 + q() * 0.3); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }));
  const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(img), side: THREE.DoubleSide, transparent: true }); m.map.colorSpace = THREE.SRGBColorSpace; m.toneMapped = false;
  const borda = new THREE.LineBasicMaterial({ color: "#dff6ff", transparent: true, opacity: 0.8 });
  const faz = (t3) => { const c = [0, 1].map((k) => t3.reduce((s, x) => s + x[k], 0) / 3), geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(t3.flatMap(([x, y]) => [x - c[0], -(y - c[1]), 0]), 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(t3.flatMap(([x, y]) => [x / W, 1 - y / H]), 2)); const o = new THREE.Mesh(geo, m); o.add(new THREE.LineLoop(geo, borda)); o.position.set(c[0] - W / 2, H / 2 - c[1], 0); const d = Math.hypot(c[0] - cx, c[1] - cy); o.userData = { p: o.position.clone(), d, vx: ((c[0] - cx) / (d + 60)) * (500 + q() * 700), vy: (-(c[1] - cy) / (d + 60)) * (400 + q() * 500) + 120, vz: 300 + q() * 1100, rx: (q() - 0.5) * 9, ry: (q() - 0.5) * 9 }; g.add(o); };
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < N; k++) { const a = pts[i][k], b = pts[i][(k + 1) % N], c = pts[i + 1][k], d = pts[i + 1][(k + 1) % N]; if (i) faz([a, b, c]); faz([b, d, c]); }
  const cena = new THREE.Scene(); cena.add(g); const cam = new THREE.PerspectiveCamera(50, W / H, 1, 6000); cam.position.z = H / 2 / Math.tan((25 * Math.PI) / 180);
  return (t) => { for (const o of g.children) { const u = o.userData, k = Math.max(0, t - u.d / 5200); o.position.set(u.p.x + u.vx * k, u.p.y + u.vy * k - 900 * k * k, u.vz * k); o.rotation.set(u.rx * k, u.ry * k, 0); } m.opacity = clamp(1.35 - t * 1.7); borda.opacity = m.opacity * 0.8; return tresD(cena, cam); };
}
/** nome do personagem e raridade */
export function letreiro(g, t, o) {
  const e = ease.outExpo(p(t, 0, 0.45)), x = o.x, y = o.y, tam = o.tam ?? 190;
  g.save(); g.translate(x + (1 - e) * (o.dx ?? -500), y); g.transform(1, 0, -0.14, 1, 0, 0); g.globalAlpha = clamp(t / 0.08);
  g.font = `${tam}px Anton`; g.textBaseline = "alphabetic"; g.textAlign = o.lado ?? "left"; g.lineJoin = "round";
  g.lineWidth = tam * 0.13; g.strokeStyle = o.contorno ?? "#060a18"; g.strokeText(o.nome, 0, 0);
  const gr = g.createLinearGradient(0, -tam, 0, 0); (o.metal ?? ["#fffbe6", "#ffd75e", "#c98a12", "#ffeaa0"]).forEach((c, i, a) => gr.addColorStop([0.05, 0.45, 0.62, 1][i] ?? i / (a.length - 1), c)); g.fillStyle = gr; g.fillText(o.nome, 0, 0);
  // reflexo passando
  const w = g.measureText(o.nome).width, k = p(t, 0.5, 0.95); if (k > 0 && k < 1) { const c = novo(Math.ceil(w) + 80, Math.ceil(tam * 1.3)); c.font = g.font; c.fillText(o.nome, 20, tam); c.globalCompositeOperation = "source-in"; const xx = lerp(-200, w + 200, k), q = c.createLinearGradient(xx - 90, 0, xx + 90, 60); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.5, "#fff"); q.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = q; c.fillRect(0, 0, 4000, 900); g.drawImage(c.canvas, (o.lado === "right" ? -w : o.lado === "center" ? -w / 2 : 0) - 20, -tam); }
  g.restore();
  const e2 = ease.outExpo(p(t, 0.14, 0.55)); if (e2 > 0) { g.save(); g.translate(x + (1 - e2) * (o.dx ?? -500) * 0.6, y + tam * 0.42); g.globalAlpha = e2; g.font = `${tam * 0.3}px Barlow`; g.textAlign = o.lado ?? "left"; g.letterSpacing = "7px"; g.lineWidth = 9; g.lineJoin = "round"; g.strokeStyle = "#060a18"; g.strokeText(o.sub, 0, 0); g.fillStyle = o.corSub ?? "#fff"; g.fillText(o.sub, 0, 0); g.restore(); }
}
/** abertura comum: a carta treme e a luz sobe de raridade até parar na que saiu */
const DEGRAUS = ["#aab2c0", "#3b82f6", "#a855f7", "#f5c542"];
export const ABRE = 1.25;
export function abertura(g, t, f, A, o = {}) {
  const passo = [0, 0.3, 0.52, 0.74], n = passo.filter((x) => t >= x).length - 1, cor = DEGRAUS[n], dt = t - passo[n], pulso = Math.exp(-dt * 9), ouro = n === 3;
  g.fillStyle = "#04060f"; g.fillRect(0, 0, W, H); cobre(g, A.fundoGiro, { a: 0.4, z: 1.05 + t * 0.05 });
  brilho(g, W / 2, H / 2, 420 + n * 110 + pulso * 160, cor, 0.5 + pulso * 0.5);
  raios(g, W / 2, H / 2, t, { cor, a: 0.12 + n * 0.12 + pulso * 0.3, n: 14 + n * 5, v: 0.5 });
  const entra = ease.outExpo(p(t, 0, 0.26)), gira = Math.cos((1 - entra) * Math.PI * 3), suga = ease.inExpo(p(t, ABRE - 0.2, ABRE)), treme = (0.5 + n) * 2.2 * (1 + (ouro ? 1.2 : 0));
  const w = (292 + pulso * 26) * lerp(1.7, 1, entra) * (1 - 0.16 * p(t, 0.95, 1.05) + suga * 3.4), dx = Math.sin(f * 2.7) * treme, dy = Math.cos(f * 3.9) * treme;
  g.save(); g.shadowColor = cor; g.shadowBlur = 40 + n * 16; por(g, A.verso, W / 2 + dx, H / 2 + dy, w, { ex: Math.max(0.04, Math.abs(gira)), r: Math.sin(f * 1.9) * 0.006 * treme }); g.restore();
  // rachaduras de luz
  if (n > 0) { const q = rnd(12); g.save(); g.translate(W / 2 + dx, H / 2 + dy); g.beginPath(); g.rect(-w * 0.46, -w * 0.7, w * 0.92, w * 1.4); g.clip(); g.globalCompositeOperation = "lighter"; g.strokeStyle = "#fff"; g.shadowColor = cor; g.shadowBlur = 24; for (let i = 0; i < 3 + n * 3; i++) { let a = (i / (3 + n * 3)) * 6.283 + q() * 0.6, x = 0, y = 0; g.lineWidth = 1 + n * 1.2 + q() * 2; g.beginPath(); g.moveTo(0, 0); for (let k = 0; k < 2 + n; k++) { a += (k % 2 ? 1 : -1) * (0.3 + q() * 0.6); const L = 26 + q() * 46; x += Math.cos(a) * L; y += Math.sin(a) * L; g.lineTo(x, y); } g.stroke(); } g.restore(); }
  if (ouro) fagulhas(g, dt, { tipo: "explode", x: W / 2, y: H / 2, n: 70, v: 620 });
  return { tremor: 0.12 + n * 0.1 + pulso * 0.35, brilho: 0.35 + n * 0.1, zoom: suga * 0.5, flash: pulso * (n ? 0.35 : 0) + ease.in(p(t, ABRE - 0.12, ABRE)), flashCor: t > ABRE - 0.12 ? (o.fimCor ?? "#fff6d8") : cor, t };
}

/** abertura das míticas: a luz para no dourado como lendária, o tempo trava, e o dourado quebra em prisma */
export const ABRE_M = 2.35;
export const PRISMA = ["#22d3ee", "#ff5fc4", "#a78bfa", "#ffffff"];
let telaOuro, quebraOuro;
export function prisma(g, cx, cy, t, a = 1) { g.save(); g.globalAlpha = a; const c = g.createConicGradient(t * 0.9, cx, cy), cs = ["#0aa5c9", "#5b2bd6", "#d6248f", "#ff8fd8", "#12c6e6", "#1b2a8f", "#b41fa0", "#0aa5c9"]; cs.forEach((x, i) => c.addColorStop(i / (cs.length - 1), x)); g.fillStyle = c; g.fillRect(0, 0, W, H); const v = g.createRadialGradient(cx, cy, 40, cx, cy, 820); v.addColorStop(0, "rgba(255,255,255,.55)"); v.addColorStop(0.25, "rgba(20,8,50,.25)"); v.addColorStop(1, "rgba(5,3,20,.94)"); g.fillStyle = v; g.fillRect(0, 0, W, H); g.restore(); }
export function aberturaMitica(g, t, f, A) {
  const TRAVA = 1.0, QUEBRA = 1.5;
  if (t < TRAVA) return abertura(g, t, f, A);
  if (t < QUEBRA) { // silêncio: tudo parado, a cor esvai e uma fenda atravessa a tela
    const s = t - TRAVA, k = p(s, 0.14, QUEBRA - TRAVA); abertura(g, TRAVA - 0.001, Math.round(TRAVA * FPS), A); g.save(); g.globalAlpha = 0.45 * p(s, 0, 0.2); g.fillStyle = "#03030a"; g.fillRect(0, 0, W, H); g.restore();
    const q = rnd(8), pts = []; for (let i = 0; i <= 22; i++) pts.push([lerp(-30, W + 30, i / 22), H / 2 - lerp(150, -150, i / 22) + (q() - 0.5) * 54]); const n = 11 * ease.out(k); g.save(); g.lineJoin = "round"; g.shadowColor = "#22d3ee"; g.shadowBlur = 26; for (const [cor, w, o] of [["#22d3ee", 9, -4], ["#ff5fc4", 9, 4], ["#ffffff", 4, 0]]) { g.strokeStyle = cor; g.lineWidth = w * (0.4 + k); g.beginPath(); pts.slice(Math.round(11 - n), Math.round(12 + n)).forEach(([x, y]) => g.lineTo(x, y + o)); g.stroke(); } g.restore();
    telaOuro ??= novo(); telaOuro.globalCompositeOperation = "copy"; telaOuro.drawImage(g.canvas, 0, 0); return { t: 0, tremor: 0, sat: lerp(1, 0.25, p(s, 0, 0.18)), brilho: 0.15 + k * 0.25, vinheta: 0.6, ca: 0.001 + k * 0.004 };
  }
  const s = t - QUEBRA, suga = ease.inExpo(p(t, ABRE_M - 0.24, ABRE_M)), pulso = Math.exp(-s * 5);
  prisma(g, W / 2, H / 2, t * 2.2); raios(g, W / 2, H / 2, t * 1.6, { cor: "#22d3ee", a: 0.6, n: 20 }); raios(g, W / 2, H / 2, -t * 1.3, { cor: "#ff5fc4", a: 0.55, n: 16, s: 9 }); brilho(g, W / 2, H / 2, 460, "#c9b6ff", 0.75);
  const w = (312 + pulso * 70) * (1 + suga * 4), y = H / 2 + Math.sin(s * 5) * 7; g.save(); g.shadowColor = "#ffffff"; g.shadowBlur = 60; for (const [cor, dx] of [["#22d3ee", -9], ["#ff5fc4", 9]]) por(g, (A["v" + cor] ??= silhueta(A.verso, cor)), W / 2 + dx, y, w * 1.03, { modo: "lighter", a: 0.8 }); por(g, A.verso, W / 2, y, w, { filtro: `hue-rotate(${Math.sin(s * 5) * 45 + 42}deg) brightness(1.25)` }); g.restore();
  // faixa de luz correndo pela carta
  const k = (s * 1.5) % 1, h = w * 1.5; g.save(); g.beginPath(); g.rect(W / 2 - w * 0.46, y - h * 0.46, w * 0.92, h * 0.92); g.clip(); g.globalCompositeOperation = "lighter"; const xx = lerp(-w, w * 1.4, k), q = g.createLinearGradient(W / 2 + xx - 120, 0, W / 2 + xx + 120, 90); ["rgba(0,0,0,0)", "#22d3ee", "#ffffff", "#ff5fc4", "rgba(0,0,0,0)"].forEach((c, i) => q.addColorStop(i / 4, c)); g.globalAlpha = 0.55; g.fillStyle = q; g.fillRect(0, 0, W, H); g.restore();
  fagulhas(g, s, { tipo: "explode", x: W / 2, y: H / 2, n: 130, v: 1300, cores: PRISMA }); if (telaOuro && s < 0.8) { quebraOuro ??= cacos(telaOuro.canvas, W / 2, H / 2, 11); g.drawImage(quebraOuro(s * 1.15), 0, 0); }
  return { t, tremor: 0.95 * Math.exp(-s * 5) + 0.14, brilho: 0.3 + pulso * 0.3, zoom: 0.3 * Math.exp(-s * 9) + suga * 0.5, flash: Math.exp(-s * 13) * 0.9 + ease.in(p(t, ABRE_M - 0.12, ABRE_M)), flashCor: s < 0.4 ? "#eafcff" : "#05040f", ca: 0.004 + pulso * 0.012 };
}
