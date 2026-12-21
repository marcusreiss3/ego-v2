// Efeitos dos visuais no campo (Aura, Trilha, Entrada e Comemoração): só aparência, nada muda na partida.
//
// Peças:
// - Particulas: nuvem de pontos na GPU (um desenho para milhares de partículas), cada uma com cor que muda ao longo
//   da vida, tamanho, transparência, gravidade, arrasto e, para auras, órbita em volta do jogador.
// - Fita: rastro contínuo que afina e apaga (Trilha Cometa) e o raio que estala (Trilha Relâmpago).
// - Decalques no gramado (brilho, anel, raios de luz), feixe de luz volumétrico e a coroa modelada.
// Os desenhos seguem o mesmo traço das cartas da vitrine do site (vitrine.ts): luz aditiva, núcleo claro e borda na
// cor do item.

import * as THREE from "three";

// ---------- texturas ----------

function tex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let _tx: Record<"luz" | "halo" | "estrela" | "fumaca" | "anel" | "raios" | "coroa" | "eclipse", THREE.Texture> | null = null;
export function texturas() {
  if (_tx) return _tx;
  const luz = tex(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.22, "rgba(255,255,255,.75)");
    r.addColorStop(0.55, "rgba(255,255,255,.18)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  // miolo largo (o centro fica embaixo do disco do jogador): sombra e brilho no gramado
  const halo = tex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.45, "rgba(255,255,255,.9)");
    r.addColorStop(0.75, "rgba(255,255,255,.35)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  const estrela = tex(64, (g, s) => {
    const c = s / 2;
    const r = g.createRadialGradient(c, c, 0, c, c, c * 0.5);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#fff";
    for (const [w, l] of [[3, c], [2, c * 0.6]] as const) {
      g.save();
      g.translate(c, c);
      if (l < c) g.rotate(Math.PI / 4);
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2);
        g.beginPath();
        g.moveTo(-w, 0);
        g.lineTo(0, -l);
        g.lineTo(w, 0);
        g.fill();
      }
      g.restore();
    }
  });
  const fumaca = tex(64, (g, s) => {
    for (let i = 0; i < 7; i++) {
      const x = s / 2 + Math.cos(i * 2.3) * s * 0.14, y = s / 2 + Math.sin(i * 1.7) * s * 0.14;
      const r = g.createRadialGradient(x, y, 0, x, y, s * 0.32);
      r.addColorStop(0, "rgba(255,255,255,.32)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    }
  });
  const anel = tex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, s * 0.32, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(255,255,255,0)");
    r.addColorStop(0.55, "rgba(255,255,255,1)");
    r.addColorStop(0.7, "rgba(255,255,255,.35)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  const raios = tex(256, (g, s) => {
    g.translate(s / 2, s / 2);
    for (let i = 0; i < 16; i++) {
      g.rotate((Math.PI * 2) / 16);
      const gr = g.createLinearGradient(0, 0, 0, -s / 2);
      gr.addColorStop(0, "rgba(255,255,255,.9)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      const w = i % 2 ? 0.05 : 0.09;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-s * w, -s / 2);
      g.lineTo(s * w, -s / 2);
      g.fill();
    }
  });
  // coroa de luz com espinhos (eclipse e brilho atrás da coroa)
  const coroa = tex(256, (g, s) => {
    const c = s / 2;
    g.translate(c, c);
    for (let i = 0; i < 48; i++) {
      g.rotate((Math.PI * 2) / 48);
      const l = c * (0.62 + ((i * 37) % 11) / 30);
      const gr = g.createLinearGradient(0, -c * 0.5, 0, -l);
      gr.addColorStop(0, "rgba(255,255,255,.9)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.strokeStyle = gr;
      g.lineWidth = 2 + (i % 3);
      g.beginPath();
      g.moveTo(0, -c * 0.5);
      g.lineTo(0, -l);
      g.stroke();
    }
    const r = g.createRadialGradient(0, 0, c * 0.44, 0, 0, c * 0.62);
    r.addColorStop(0, "rgba(255,255,255,0)");
    r.addColorStop(0.35, "rgba(255,255,255,1)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(-c, -c, s, s);
  });
  // disco escuro do eclipse (mistura normal)
  const eclipse = tex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(3,1,10,1)");
    r.addColorStop(0.42, "rgba(3,1,10,.97)");
    r.addColorStop(0.5, "rgba(3,1,10,0)");
    r.addColorStop(1, "rgba(3,1,10,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  _tx = { luz, halo, estrela, fumaca, anel, raios, coroa, eclipse };
  return _tx;
}

/** Escala do tamanho dos pontos (altura da tela em pixels / tan do campo de visão): atualizada no resize. */
export const escalaPontos = { value: 600 };
export function ajustarEscala(alturaPx: number, fovGraus: number) {
  escalaPontos.value = alturaPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovGraus) / 2));
}

// ---------- partículas ----------

const VERT = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor; attribute float aRot;
uniform float uScale;
varying float vA; varying vec3 vC; varying float vR;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
  vA = aAlpha; vC = aColor; vR = aRot;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying float vA; varying vec3 vC; varying float vR;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vR), s = sin(vR);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
  vec4 t = texture2D(uMap, p);
  gl_FragColor = vec4(vC * t.rgb, t.a * vA);
}`;

export type Emissao = {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  vida: number;
  tam: [number, number];
  cor: [THREE.ColorRepresentation, THREE.ColorRepresentation];
  alfa?: number;
  grav?: number;
  arrasto?: number;
  /** Gira a textura (rad/s). */
  giro?: number;
  /** Pisca (estrelas). */
  pisca?: boolean;
  /** Órbita em volta de um ponto que se move (aura): raio, ângulo, velocidades. */
  orbita?: { centro: THREE.Vector3; r: number; a: number; va: number; vr: number; vy: number; inclina?: number };
  /** Ao subir, quica no gramado. */
  quica?: boolean;
};

type Part = {
  vivo: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; idade: number; vida: number;
  t0: number; t1: number; c0: THREE.Color; c1: THREE.Color; a: number; g: number; arr: number; rot: number; vrot: number;
  pisca: boolean; seed: number; orb: Emissao["orbita"] | null; quica: boolean;
};

export class Particulas {
  pontos: THREE.Points;
  private ps: Part[] = [];
  private livre: number[] = [];
  private pos: Float32Array;
  private cor: Float32Array;
  private tam: Float32Array;
  private alf: Float32Array;
  private rot: Float32Array;
  private geo = new THREE.BufferGeometry();
  private tmp = new THREE.Color();

  constructor(private cap: number, mapa: THREE.Texture, aditivo = true) {
    this.pos = new Float32Array(cap * 3);
    this.cor = new Float32Array(cap * 3);
    this.tam = new Float32Array(cap);
    this.alf = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(this.cor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aSize", new THREE.BufferAttribute(this.tam, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alf, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aRot", new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: mapa }, uScale: escalaPontos },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.pontos = new THREE.Points(this.geo, mat);
    this.pontos.frustumCulled = false;
    this.pontos.renderOrder = aditivo ? 7 : 6;
  }

  emitir(e: Emissao) {
    let i = this.livre.pop();
    if (i === undefined) {
      if (this.ps.length >= this.cap) return;
      i = this.ps.length;
      this.ps.push({ vivo: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, idade: 0, vida: 1, t0: 0, t1: 0, c0: new THREE.Color(), c1: new THREE.Color(), a: 1, g: 0, arr: 0, rot: 0, vrot: 0, pisca: false, seed: 0, orb: null, quica: false });
    }
    const p = this.ps[i];
    p.vivo = true;
    p.x = e.x; p.y = e.y; p.z = e.z;
    p.vx = e.vx ?? 0; p.vy = e.vy ?? 0; p.vz = e.vz ?? 0;
    p.idade = 0; p.vida = e.vida;
    p.t0 = e.tam[0]; p.t1 = e.tam[1];
    p.c0.set(e.cor[0]); p.c1.set(e.cor[1]);
    p.a = e.alfa ?? 1; p.g = e.grav ?? 0; p.arr = e.arrasto ?? 0;
    p.rot = Math.random() * Math.PI * 2; p.vrot = e.giro ?? 0;
    p.pisca = !!e.pisca; p.seed = Math.random() * 10;
    p.orb = e.orbita ? { ...e.orbita } : null;
    p.quica = !!e.quica;
  }

  atualizar(dt: number) {
    let n = 0;
    for (let i = 0; i < this.ps.length; i++) {
      const p = this.ps[i];
      if (!p.vivo) continue;
      p.idade += dt;
      if (p.idade >= p.vida) {
        p.vivo = false;
        this.livre.push(i);
        continue;
      }
      const k = p.idade / p.vida;
      if (p.orb) {
        const o = p.orb;
        o.a += o.va * dt;
        o.r = Math.max(0.02, o.r + o.vr * dt);
        p.y += o.vy * dt;
        const inc = o.inclina ?? 0;
        p.x = o.centro.x + Math.cos(o.a) * o.r;
        p.z = o.centro.z + Math.sin(o.a) * o.r;
        if (inc) p.y += Math.sin(o.a) * inc * dt * o.va;
      } else {
        const f = 1 - Math.min(1, p.arr * dt);
        p.vx *= f; p.vy *= f; p.vz *= f;
        p.vy -= p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.quica && p.y < 0.04) { p.y = 0.04; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.6; p.vz *= 0.6; }
      }
      p.rot += p.vrot * dt;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.tmp.copy(p.c0).lerp(p.c1, k);
      this.cor[n * 3] = this.tmp.r; this.cor[n * 3 + 1] = this.tmp.g; this.cor[n * 3 + 2] = this.tmp.b;
      this.tam[n] = p.t0 + (p.t1 - p.t0) * k;
      // entra rápido, sai devagar
      let a = p.a * Math.min(1, k * 10) * (1 - k * k);
      if (p.pisca) a *= 0.45 + 0.55 * Math.abs(Math.sin(p.idade * 9 + p.seed));
      this.alf[n] = a;
      this.rot[n] = p.rot;
      n++;
    }
    this.geo.setDrawRange(0, n);
    for (const nome of ["position", "aColor", "aSize", "aAlpha", "aRot"]) {
      const at = this.geo.getAttribute(nome) as THREE.BufferAttribute;
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * at.itemSize);
      at.needsUpdate = true;
    }
  }

  limpar() {
    for (let i = 0; i < this.ps.length; i++) if (this.ps[i].vivo) { this.ps[i].vivo = false; this.livre.push(i); }
    this.geo.setDrawRange(0, 0);
  }
}

// ---------- decalques e luzes ----------

/** Plano deitado no gramado com uma textura (aditivo, sem gravar profundidade). */
export function decalque(mapa: THREE.Texture, tamanho: number, cor: THREE.ColorRepresentation, opac = 1, y = 0.05, aditivo = true) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(tamanho, tamanho),
    new THREE.MeshBasicMaterial({ map: mapa, color: cor, transparent: true, opacity: opac, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = 5;
  return m;
}

/** Placa de frente para a câmera (raios atrás da coroa, eclipse). */
export function placa(mapa: THREE.Texture, tamanho: number, cor: THREE.ColorRepresentation, opac = 1, aditivo = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapa, color: cor, transparent: true, opacity: opac, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }));
  s.scale.set(tamanho, tamanho, 1);
  s.renderOrder = 6;
  return s;
}

/** Feixe de luz: cilindro aberto que some para cima e nas bordas (volume falso), com faixas que correm. */
export function feixe(rBaixo: number, rCima: number, altura: number, cor: THREE.ColorRepresentation, corte: THREE.ColorRepresentation) {
  const geo = new THREE.CylinderGeometry(rCima, rBaixo, altura, 48, 1, true);
  geo.translate(0, altura / 2, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCor: { value: new THREE.Color(cor) }, uCorte: { value: new THREE.Color(corte) }, uOp: { value: 1 }, uT: { value: 0 }, uFaixas: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vBorda;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vBorda = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCor; uniform vec3 uCorte; uniform float uOp; uniform float uT; uniform float uFaixas;
      varying vec2 vUv; varying float vBorda;
      void main() {
        float sobe = pow(1.0 - vUv.y, 1.6);
        float faixa = 0.75 + 0.25 * sin(vUv.y * 26.0 - uT * 9.0 + vUv.x * 6.2832 * 3.0) * uFaixas;
        float borda = pow(vBorda, 1.4);
        vec3 c = mix(uCor, uCorte, borda * 0.8);
        gl_FragColor = vec4(c, sobe * borda * faixa * uOp);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 6;
  return m;
}

// ---------- fita (rastro contínuo e raio) ----------

/** Fita que segue pontos: largura deitada no gramado e em pé ao mesmo tempo (vista bem de cima e de lado). */
export class Fita {
  malha: THREE.Mesh;
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private alf: Float32Array;
  private lado: Float32Array;
  constructor(private max: number, cor: THREE.ColorRepresentation, nucleo: THREE.ColorRepresentation) {
    // 2 faixas (deitada e em pé) × 2 vértices por ponto
    this.pos = new Float32Array(max * 4 * 3);
    this.alf = new Float32Array(max * 4);
    this.lado = new Float32Array(max * 4);
    const idx: number[] = [];
    for (let f = 0; f < 2; f++)
      for (let i = 0; i < max - 1; i++) {
        const a = f * max * 2 + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    this.geo.setIndex(idx);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aA", new THREE.BufferAttribute(this.alf, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aL", new THREE.BufferAttribute(this.lado, 1));
    for (let f = 0; f < 2; f++) for (let i = 0; i < max; i++) { this.lado[f * max * 2 + i * 2] = -1; this.lado[f * max * 2 + i * 2 + 1] = 1; }
    const mat = new THREE.ShaderMaterial({
      uniforms: { uCor: { value: new THREE.Color(cor) }, uNucleo: { value: new THREE.Color(nucleo) }, uOp: { value: 1 } },
      vertexShader: /* glsl */ `attribute float aA; attribute float aL; varying float vA; varying float vL;
        void main() { vA = aA; vL = aL; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uCor; uniform vec3 uNucleo; uniform float uOp; varying float vA; varying float vL;
        void main() {
          float d = abs(vL);
          float miolo = 1.0 - smoothstep(0.0, 0.35, d);
          float corpo = 1.0 - smoothstep(0.2, 1.0, d);
          vec3 c = mix(uCor, uNucleo, miolo * vA);
          gl_FragColor = vec4(c, corpo * vA * uOp);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.malha = new THREE.Mesh(this.geo, mat);
    this.malha.frustumCulled = false;
    this.malha.renderOrder = 7;
  }
  get material() {
    return this.malha.material as THREE.ShaderMaterial;
  }
  /** pts do mais novo ao mais velho; largura(k) e alfa(k), k = 0 (novo) a 1 (velho). */
  desenhar(pts: THREE.Vector3[], largura: (k: number) => number, alfa: (k: number) => number) {
    const n = Math.min(pts.length, this.max);
    const dir = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[Math.min(n - 1, i + 1)];
      const o = pts[Math.max(0, i - 1)];
      dir.subVectors(o, q).setY(0);
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
      dir.normalize();
      const k = n > 1 ? i / (n - 1) : 0;
      const w = largura(k);
      const a = alfa(k);
      // deitada: lado perpendicular no chão
      const lx = -dir.z * w, lz = dir.x * w;
      let b = i * 2;
      this.pos.set([p.x - lx, p.y, p.z - lz, p.x + lx, p.y, p.z + lz], b * 3);
      this.alf[b] = this.alf[b + 1] = a;
      // em pé
      b = this.max * 2 + i * 2;
      this.pos.set([p.x, p.y - w * 0.8, p.z, p.x, p.y + w * 0.8, p.z], b * 3);
      this.alf[b] = this.alf[b + 1] = a;
    }
    // o resto da fita some (largura zero)
    for (let i = n; i < this.max; i++) {
      const p = pts[n - 1] ?? new THREE.Vector3();
      for (const b of [i * 2, this.max * 2 + i * 2]) {
        this.pos.set([p.x, p.y, p.z, p.x, p.y, p.z], b * 3);
        this.alf[b] = this.alf[b + 1] = 0;
      }
    }
    (this.geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute("aA") as THREE.BufferAttribute).needsUpdate = true;
  }
  descartar() {
    this.geo.dispose();
    this.material.dispose();
  }
}

// ---------- coroa ----------

/** Coroa modelada: aro com cinco pontas e esferas nas pontas, ouro com brilho e gemas na cor do item. */
export function coroa(ouro: THREE.ColorRepresentation, gema: THREE.ColorRepresentation) {
  const g = new THREE.Group();
  const N = 160, R = 0.44, H0 = 0.2, PONTA = 0.26;
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const alt = (u: number) => {
    // perfil de cima: cinco pontas com vale arredondado
    const f = (u * 5) % 1;
    const tri = 1 - Math.abs(f - 0.5) * 2;
    return H0 + PONTA * Math.pow(tri, 1.6);
  };
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = u * Math.PI * 2;
    const cx = Math.cos(a), cz = Math.sin(a);
    const r = R + 0.02 * Math.sin(a * 5);
    // fora (abre um pouco para cima) e dentro
    pos.push(cx * r, 0, cz * r, cx * (r + 0.05), alt(u), cz * (r + 0.05));
    nor.push(cx, 0.15, cz, cx, 0.15, cz);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  // sem mapa de ambiente na cena, metal puro fica preto: pouco metal, verniz e luz própria fazem o ouro
  const metal = new THREE.MeshPhysicalMaterial({ color: ouro, metalness: 0.3, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, emissive: ouro, emissiveIntensity: 0.6, sheen: 1, sheenColor: new THREE.Color("#fff3c4"), side: THREE.FrontSide });
  // o lado de dentro não pega a luz do sol: ouro aceso
  const dentro = new THREE.MeshBasicMaterial({ color: new THREE.Color(ouro).multiplyScalar(0.8), side: THREE.BackSide });
  g.add(new THREE.Mesh(geo, metal), new THREE.Mesh(geo, dentro));
  // faixa de baixo, mais grossa
  const faixa = new THREE.Mesh(new THREE.TorusGeometry(R + 0.01, 0.035, 10, 80), metal);
  faixa.rotation.x = Math.PI / 2;
  faixa.position.y = 0.02;
  g.add(faixa);
  const pedra = new THREE.MeshPhysicalMaterial({ color: gema, emissive: gema, emissiveIntensity: 0.9, roughness: 0.05, transmission: 0.2, clearcoat: 1 });
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * Math.PI * 2;
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), metal);
    bola.position.set(Math.cos(a) * (R + 0.05), H0 + PONTA + 0.03, Math.sin(a) * (R + 0.05));
    const pd = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), pedra);
    pd.position.set(Math.cos(a) * (R + 0.04), 0.09, Math.sin(a) * (R + 0.04));
    pd.scale.set(1, 1.3, 0.6);
    pd.lookAt(0, 0.09, 0);
    g.add(bola, pd);
  }
  return g;
}
