// Arenas da Activity: um campo por campeonato (Liga Nacional, Blue Lock, Liga Neo e Copa do Mundo).
// Só aparência: casas, linhas, gol e regras são os mesmos em todas. A geometria é montada aqui; céu, paredes e
// emblemas são arte do Codex em client/public/arenas/. Sem as imagens, a arena continua inteira (cores lisas).
//
// A câmera pode ficar atrás da arquibancada: tudo em volta do campo tem face só para dentro (as costas não são
// desenhadas) e a torcida some pelo mesmo critério no shader. Nada fora do gramado recebe clique.

import * as THREE from "three";
import { CAMPO_INFO, type Area, type ModeConfig } from "@ego/content";

/** Tamanho de uma casa em unidades do mundo (o mesmo de scene.ts). */
const S = 2;
const toque = matchMedia("(pointer: coarse)").matches;

interface Tema {
  fundo: string;
  nevoa: [string, number, number];
  hemi: [string, string, number];
  sol: { cor: string; forca: number; pos: [number, number, number] };
  exposicao: number;
  grama: { a: string; b: string; padrao: "listras" | "placas" | "diagonal" | "circulos"; linha: string; brilho?: string; beira: string; fora: string };
  trave: { cor: string; luz?: string };
  rede: string;
  led: { fundo: string; letra: string; detalhe: string };
  ceu?: string;
  parede?: string;
  /** Tom da luz sobre a torcida (sem ele, o campo não tem público). */
  torcida?: string;
}

const TEMAS: Record<Area, Tema> = {
  regional: {
    fundo: "#5f8fc4",
    nevoa: ["#c9a88a", 70, 190],
    hemi: ["#f3e6d6", "#3f6b34", 1.0],
    sol: { cor: "#ffe2b8", forca: 2.6, pos: [-22, 24, 16] },
    exposicao: 1.0,
    grama: { a: "#2f8a3c", b: "#3b9b47", padrao: "listras", linha: "rgba(255,255,255,0.95)", beira: "#2b7d38", fora: "#8f8a80" },
    trave: { cor: "#ffffff" },
    rede: "rgba(255,255,255,0.8)",
    led: { fundo: "#12306e", letra: "#ffffff", detalhe: "#f5c542" },
    ceu: "ceu-regional",
    torcida: "#fff0dc",
  },
  bluelock: {
    fundo: "#050914",
    nevoa: ["#071127", 48, 130],
    hemi: ["#b9d4ff", "#12324a", 1.05],
    sol: { cor: "#dcebff", forca: 1.9, pos: [-5, 32, 6] },
    exposicao: 1.08,
    grama: { a: "#1f7a52", b: "#23855a", padrao: "placas", linha: "rgba(255,255,255,0.95)", beira: "#1b6b49", fora: "#131d36" },
    trave: { cor: "#eaf4ff", luz: "#3b6cff" },
    rede: "rgba(190,215,255,0.75)",
    led: { fundo: "#050d24", letra: "#8fd8ff", detalhe: "#3b6cff" },
    parede: "parede-bluelock",
  },
  liganeo: {
    fundo: "#06050f",
    nevoa: ["#0d0a22", 52, 140],
    hemi: ["#cfd2ff", "#1b2a4a", 1.0],
    sol: { cor: "#e9e6ff", forca: 2.0, pos: [-5, 32, 6] },
    exposicao: 1.1,
    grama: { a: "#15694f", b: "#1b7a5a", padrao: "diagonal", linha: "#dffcff", brilho: "#22d3ee", beira: "#125a45", fora: "#12102a" },
    trave: { cor: "#f2fbff", luz: "#22d3ee" },
    rede: "rgba(170,240,255,0.75)",
    led: { fundo: "#0b0620", letra: "#e6fbff", detalhe: "#b44dff" },
    parede: "parede-neo",
  },
  copa: {
    fundo: "#070b1f",
    nevoa: ["#131636", 80, 210],
    hemi: ["#cdd8ff", "#2c5a33", 0.85],
    sol: { cor: "#fff3dc", forca: 2.1, pos: [-12, 34, 12] },
    exposicao: 1.08,
    grama: { a: "#24853a", b: "#2e9a45", padrao: "circulos", linha: "#ffffff", beira: "#237537", fora: "#2a3054" },
    trave: { cor: "#ffffff" },
    rede: "rgba(255,255,255,0.85)",
    led: { fundo: "#1a1030", letra: "#ffe9a8", detalhe: "#f5c542" },
    ceu: "ceu-copa",
    torcida: "#d8dcf5",
  },
};

// ---------- utilidades ----------

const carregador = new THREE.TextureLoader();
function imagem(nome: string, pronto?: (t: THREE.Texture) => void): THREE.Texture {
  const t = carregador.load(`/arenas/${nome}.webp`, pronto, undefined, () => console.warn(`arena: sem a imagem ${nome}`));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function tela(w: number, h: number, desenho: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  desenho(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const luz = (cor: THREE.ColorRepresentation, op = 1) => new THREE.MeshBasicMaterial({ color: cor, transparent: op < 1, opacity: op, toneMapped: false });
/** Feixe de luz: forte na lâmpada e transparente no fim (v = 1 é a ponta do cone). */
const facho = (cor: THREE.ColorRepresentation, op: number) => new THREE.MeshBasicMaterial({ color: cor, map: rampa(), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });

/** Sorteio com semente: a arena sai igual para todo mundo. */
function sorteio(semente: number) {
  let s = semente;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

interface Ponto { x: number; z: number; nx: number; nz: number; s: number }

/** Contorno de retângulo arredondado, com a normal para fora e a distância percorrida. */
function contorno(hw: number, hh: number, r: number, passo = 2.4): Ponto[] {
  const out: Ponto[] = [];
  const add = (x: number, z: number, nx: number, nz: number) => {
    const u = out.at(-1);
    out.push({ x, z, nx, nz, s: u ? u.s + Math.hypot(x - u.x, z - u.z) : 0 });
  };
  const reta = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / passo));
    for (let i = 0; i <= n; i++) add(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, nx, nz);
  };
  const arco = (cx: number, cz: number, a0: number) => {
    for (let i = 1; i < 7; i++) {
      const a = a0 + (i / 7) * (Math.PI / 2);
      add(cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
  };
  const a = hw - r, b = hh - r;
  reta(hw, -b, hw, b, 1, 0);
  arco(a, b, 0);
  reta(a, hh, -a, hh, 0, 1);
  arco(-a, b, Math.PI / 2);
  reta(-hw, b, -hw, -b, -1, 0);
  arco(-a, -b, Math.PI);
  reta(-a, -hh, a, -hh, 0, -1);
  arco(a, -b, -Math.PI / 2);
  add(hw, -b, 1, 0);
  return out;
}

/**
 * Extruda um perfil (distância para fora, altura) ao longo do contorno. As faces olham para dentro/cima. `u` corre
 * pelo contorno a cada `du` unidades e `v` pelo perfil a cada `dv`.
 */
function loft(path: Ponto[], perfil: [number, number][], mat: THREE.Material, o: { du?: number; dv?: number; vira?: boolean } = {}): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let v = 0;
  perfil.forEach(([d, h], j) => {
    if (j) v += Math.hypot(d - perfil[j - 1][0], h - perfil[j - 1][1]);
    for (const p of path) {
      pos.push(p.x + p.nx * d, h, p.z + p.nz * d);
      uv.push(p.s / (o.du ?? 8), v / (o.dv ?? 8));
    }
  });
  const n = path.length;
  for (let j = 0; j < perfil.length - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (o.vira) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

/** Perfil em degraus de uma arquibancada. */
function degraus(d0: number, h0: number, filas: number, fundo: number, alto: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < filas; i++) {
    out.push([d0 + i * fundo, h0 + i * alto], [d0 + i * fundo, h0 + (i + 1) * alto]);
  }
  out.push([d0 + filas * fundo, h0 + filas * alto]);
  return out;
}

/** Um degrau com a fileira de cadeiras. Use `dv` = piso + espelho para repetir a cada degrau. */
function cadeiras(cor: string, concreto: string, fundo: number, alto: number): THREE.MeshLambertMaterial {
  const h = 128, corte = Math.round((alto / (fundo + alto)) * h); // o espelho é a 1ª parte do perfil (v baixo = base da imagem)
  const tex = tela(256, h, (c) => {
    c.fillStyle = concreto;
    c.fillRect(0, 0, 256, h);
    c.fillStyle = "rgba(0,0,0,0.28)";
    c.fillRect(0, h - 10, 256, 10);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = cor;
      c.beginPath(); c.roundRect(i * 64 + 7, h - corte + 2, 50, corte - 10, 9); c.fill();
      c.fillStyle = "rgba(255,255,255,0.16)";
      c.beginPath(); c.roundRect(i * 64 + 12, h - corte + 6, 40, 8, 4); c.fill();
    }
    c.fillStyle = "rgba(0,0,0,0.18)";
    c.fillRect(0, 0, 256, 12);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshLambertMaterial({ map: tex });
}

// ---------- gramado ----------

const P = 100; // px por casa
const MARGEM = 60; // fora das linhas

function pintaGrama(c: CanvasRenderingContext2D, w: number, h: number, t: Tema, m: ModeConfig | null) {
  const { a, b, padrao } = t.grama;
  c.fillStyle = a;
  c.fillRect(0, 0, w, h);
  c.fillStyle = b;
  if (padrao === "listras") {
    for (let i = -1; i < w / P + 1; i += 2) c.fillRect(MARGEM + i * P, 0, P, h);
    c.globalAlpha = 0.22;
    for (let j = -1; j < h / P + 1; j += 2) c.fillRect(0, MARGEM + j * P, w, P);
    c.globalAlpha = 1;
  } else if (padrao === "diagonal") {
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(-Math.PI / 5);
    for (let i = -30; i < 30; i += 2) c.fillRect(i * P * 0.9, -w, P * 0.9, w * 2);
    c.restore();
  } else if (padrao === "circulos") {
    for (let i = 14; i > 0; i--) {
      c.fillStyle = i % 2 ? a : b;
      c.beginPath();
      c.arc(w / 2, h / 2, i * P * 0.95, 0, Math.PI * 2);
      c.fill();
    }
  } else {
    // placas de gramado sintético, com a emenda bem discreta
    for (let x = -1; x < w / (P * 2) + 1; x++) for (let y = -1; y < h / (P * 2) + 1; y++) if ((x + y) % 2) c.fillRect(MARGEM + x * P * 2, MARGEM + y * P * 2, P * 2, P * 2);
    c.strokeStyle = "rgba(120,200,255,0.10)";
    c.lineWidth = 3;
    for (let x = 0; x < w / (P * 2) + 1; x++) { c.beginPath(); c.moveTo(MARGEM + x * P * 2, 0); c.lineTo(MARGEM + x * P * 2, h); c.stroke(); }
  }
  // folhas: traços curtos claros e escuros, tiram a cara de plástico
  const r = sorteio(11);
  const n = Math.round((w * h) / (toque ? 110 : 55));
  c.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, q = r();
    c.strokeStyle = q < 0.5 ? `rgba(6,40,14,${0.04 + r() * 0.09})` : `rgba(205,255,170,${0.02 + r() * 0.06})`;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 3);
    c.stroke();
  }
  // manchas largas de uso e luz
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * h, raio = 80 + r() * 220;
    const g = c.createRadialGradient(x, y, 0, x, y, raio);
    g.addColorStop(0, r() < 0.5 ? "rgba(0,25,5,0.10)" : "rgba(235,255,190,0.07)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - raio, y - raio, raio * 2, raio * 2);
  }
  // gramado natural fica gasto na frente dos gols e no meio
  if (m && (padrao === "listras" || padrao === "circulos")) {
    for (const x of [MARGEM + P * 0.8, w / 2, w - MARGEM - P * 0.8]) {
      const raio = x === w / 2 ? P * 0.8 : P * 1.3;
      const g = c.createRadialGradient(x, h / 2, 0, x, h / 2, raio);
      g.addColorStop(0, "rgba(150,130,70,0.17)");
      g.addColorStop(1, "rgba(150,130,70,0)");
      c.fillStyle = g;
      c.fillRect(x - raio, h / 2 - raio, raio * 2, raio * 2);
    }
  }
}

function linhas(c: CanvasRenderingContext2D, m: ModeConfig, t: Tema) {
  const M = MARGEM, w = m.width * P, h = m.height * P;
  // casas do tabuleiro
  c.strokeStyle = "rgba(255,255,255,0.15)";
  c.lineWidth = 2;
  for (let x = 1; x < m.width; x++) { c.beginPath(); c.moveTo(M + x * P, M); c.lineTo(M + x * P, M + h); c.stroke(); }
  for (let y = 1; y < m.height; y++) { c.beginPath(); c.moveTo(M, M + y * P); c.lineTo(M + w, M + y * P); c.stroke(); }
  // faixas de ponta (onde dá para cruzar), bem discretas
  c.fillStyle = "rgba(255,255,255,0.035)";
  c.fillRect(M, M, w, m.wingLanes * P);
  c.fillRect(M, M + (m.height - m.wingLanes) * P, w, m.wingLanes * P);
  if (t.grama.brilho) {
    c.shadowColor = t.grama.brilho;
    c.shadowBlur = 22;
  }
  c.strokeStyle = t.grama.linha;
  c.fillStyle = t.grama.linha;
  c.lineWidth = 7;
  const cx = M + w / 2, cy = M + h / 2;
  const ay = M + m.areaRows[0] * P, ah = (m.areaRows[1] - m.areaRows[0] + 1) * P;
  const gy = M + m.goalRows[0] * P, gh = m.goalRows.length * P;
  const passadas = t.grama.brilho ? 2 : 1; // a segunda reforça o brilho do neon
  for (let k = 0; k < passadas; k++) {
    c.strokeRect(M, M, w, h);
    c.beginPath(); c.moveTo(cx, M); c.lineTo(cx, M + h); c.stroke();
    c.beginPath(); c.arc(cx, cy, P * 1.5, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(cx, cy, 9, 0, Math.PI * 2); c.fill();
    for (const e of [0, 1]) {
      const lado = e ? -1 : 1, x0 = e ? M + w : M, prof = m.areaDepth * P * lado;
      c.strokeRect(x0, ay, prof, ah);
      c.strokeRect(x0, gy, P * 0.8 * lado, gh); // pequena área
      c.beginPath(); c.arc(x0 + prof - P * 0.5 * lado, cy, 7, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x0 + prof, cy, P * 0.9, e ? Math.PI / 2 : -Math.PI / 2, e ? (3 * Math.PI) / 2 : Math.PI / 2); c.stroke();
    }
    for (const [x, y, q] of [[M, M, 0], [M + w, M, Math.PI / 2], [M + w, M + h, Math.PI], [M, M + h, -Math.PI / 2]] as const) {
      c.beginPath(); c.arc(x, y, P * 0.3, q, q + Math.PI / 2); c.stroke();
    }
  }
  c.shadowBlur = 0;
}

function gramado(m: ModeConfig, t: Tema, campo: Area): THREE.MeshStandardMaterial {
  const w = m.width * P + MARGEM * 2, h = m.height * P + MARGEM * 2;
  const tex = tela(w, h, (c) => { pintaGrama(c, w, h, t, m); linhas(c, m, t); });
  // emblema do campeonato pintado no círculo central (entra quando a imagem chega)
  const img = new Image();
  img.onload = () => {
    const c = (tex.image as HTMLCanvasElement).getContext("2d")!;
    const d = P * 2.1;
    c.globalAlpha = 0.34;
    // de pé para quem ataca para a direita
    c.translate(w / 2, h / 2);
    c.rotate(Math.PI / 2);
    c.drawImage(img, -d / 2, -d / 2, d, d);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    tex.needsUpdate = true;
  };
  img.src = `/arenas/emblema-${campo}.webp`;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94 });
}

// ---------- torcida ----------

interface Lugar { x: number; y: number; z: number; nx: number; nz: number }

const TIPOS = 12; // pessoas diferentes no atlas torcida.webp (embaixo assistindo, em cima comemorando)

/**
 * Torcida em recortes desenhados (estilo anime), numa malha instanciada só: 2 triângulos por pessoa e uma chamada de
 * desenho por estádio. Trocar de pose, pular e sumir atrás da câmera acontecem no shader.
 */
class Torcida {
  malha: THREE.InstancedMesh;
  private u = { uT: { value: 0 }, uE: { value: 0 } };
  constructor(lugares: Lugar[], tom: string, semente: number) {
    const r = sorteio(semente);
    const g = new THREE.PlaneGeometry(1.16, 1.86);
    g.translate(0, 0.83, 0);
    const tipo = new Float32Array(lugares.length);
    const mat = new THREE.MeshBasicMaterial({ map: imagem("torcida"), alphaTest: 0.4 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aTipo; uniform float uT; uniform float uE;")
        .replace(
          "#include <uv_vertex>",
          `#include <uv_vertex>
          vec3 ip = instanceMatrix[3].xyz;
          float fase = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
          // quase todos assistem; de tempo em tempo alguns vibram, e no gol quase todo mundo
          float vez = fract(fase * 7.13 + floor(uT * 0.4 + fase * 5.0) * 0.618);
          float festa = step(0.965 - uE * 0.9, vez);
          float espelho = step(0.5, fract(fase * 31.7));
          float ux = mix(uv.x, 1.0 - uv.x, espelho);
          vMapUv = vec2((aTipo + 0.01 + ux * 0.98) / ${TIPOS}.0, (uv.y * 0.985 + 0.005 + festa) * 0.5);`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          transformed.y += festa * abs(sin(uT * 7.0 + fase * 6.2831)) * 0.22;
          transformed.x += sin(uT * 1.3 + fase * 6.2831) * 0.03 * position.y;
          // some quando a câmera está atrás da fila ou colada nela (não tampa o campo)
          vec2 dentro = normalize((instanceMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xz);
          if (dot(cameraPosition.xz - ip.xz, dentro) < 4.0 || distance(cameraPosition, ip) < 12.0) transformed *= 0.0;`,
        );
    };
    const m = new THREE.InstancedMesh(g, mat, lugares.length);
    const o = new THREE.Object3D(), base = new THREE.Color(tom), cor = new THREE.Color();
    lugares.forEach((l, i) => {
      tipo[i] = Math.floor(r() * TIPOS);
      o.position.set(l.x, l.y - 0.1, l.z);
      o.rotation.set(0, Math.atan2(-l.nx, -l.nz) + (r() - 0.5) * 0.3, 0);
      o.scale.setScalar(0.92 + r() * 0.18);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, cor.copy(base).multiplyScalar(0.78 + r() * 0.24));
    });
    g.setAttribute("aTipo", new THREE.InstancedBufferAttribute(tipo, 1));
    m.frustumCulled = false;
    this.malha = m;
  }
  tick(t: number, animo: number) {
    this.u.uT.value = t;
    this.u.uE.value = animo;
  }
}

/** Lugares de uma arquibancada em degraus. `vao(p)` deixa livre túnel, telão etc. */
function lugares(path: Ponto[], d0: number, h0: number, filas: number, fundo: number, alto: number, r: () => number, o: { esp?: number; cheio?: number; vao?: (p: Ponto) => boolean } = {}): Lugar[] {
  const out: Lugar[] = [];
  const esp = (o.esp ?? 0.7) * (toque ? 1.5 : 1);
  const total = path.at(-1)!.s;
  for (let f = 0; f < filas; f++) {
    const d = d0 + f * fundo + fundo * 0.45, y = h0 + (f + 1) * alto;
    const k = 1 + d / (total / (Math.PI * 2)) / 2; // filas de trás são mais compridas
    let i = 0;
    for (let s = r() * esp; s < total; s += esp / k) {
      while (i < path.length - 2 && path[i + 1].s < s) i++;
      const a = path[i], b = path[i + 1], q = (s - a.s) / Math.max(1e-6, b.s - a.s);
      const p: Ponto = { x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q, nx: a.nx + (b.nx - a.nx) * q, nz: a.nz + (b.nz - a.nz) * q, s };
      // escadas a cada 11 unidades e alguns lugares vazios
      if (s % 11 < 0.9 || r() > (o.cheio ?? 0.93) || o.vao?.(p)) continue;
      const n = Math.hypot(p.nx, p.nz) || 1;
      out.push({ x: p.x + (p.nx / n) * d, y, z: p.z + (p.nz / n) * d, nx: p.nx / n, nz: p.nz / n });
    }
  }
  return out;
}

// ---------- arena ----------

export interface Placar { a: string; b: string; corA: string; corB: string; golsA: number; golsB: number; tempo: string }

export class Arena {
  grupo = new THREE.Group();
  gramado!: THREE.Mesh;
  readonly tema: Tema;
  private torcidas: Torcida[] = [];
  private animo = 0;
  private passos: ((t: number, animo: number) => void)[] = [];
  private telao!: THREE.CanvasTexture;
  private emblema: HTMLImageElement | null = null;
  private placar: Placar = { a: "AZUL", b: "VERMELHO", corA: "#3b6cff", corB: "#ff4d5e", golsA: 0, golsB: 0, tempo: "" };
  private r = sorteio(91);
  private fw: number;
  private fh: number;

  constructor(readonly campo: Area, private m: ModeConfig) {
    this.tema = TEMAS[campo];
    const margem = 0.6 * S;
    this.fw = m.width * S + margem * 2;
    this.fh = m.height * S + margem * 2;
    this.criaTelao();
    this.chao();
    this.gols();
    this.cantos();
    if (campo === "regional") this.nacional();
    else if (campo === "copa") this.copa();
    else this.complexo(campo === "liganeo");
  }

  /** Luz, névoa e fundo da cena. */
  ilumina(cena: THREE.Scene, hemi: THREE.HemisphereLight, sol: THREE.DirectionalLight, renderer: THREE.WebGLRenderer) {
    const t = this.tema;
    cena.background = new THREE.Color(t.fundo);
    cena.fog = new THREE.Fog(...t.nevoa);
    hemi.color.set(t.hemi[0]);
    hemi.groundColor.set(t.hemi[1]);
    hemi.intensity = t.hemi[2];
    sol.color.set(t.sol.cor);
    sol.intensity = t.sol.forca;
    sol.position.set(...t.sol.pos);
    renderer.toneMappingExposure = t.exposicao;
  }

  tick(agora: number) {
    const t = agora / 1000;
    this.animo *= 0.992;
    for (const c of this.torcidas) c.tick(t, this.animo);
    for (const f of this.passos) f(t, this.animo);
  }

  /** Gol: a torcida levanta por alguns segundos. */
  vibra() {
    this.animo = 1;
  }

  setPlacar(p: Placar) {
    if (JSON.stringify(p) === JSON.stringify(this.placar)) return;
    this.placar = p;
    this.desenhaTelao();
  }

  dispose() {
    this.grupo.traverse((o) => {
      const x = o as THREE.Mesh;
      x.geometry?.dispose();
      for (const mt of x.material ? (Array.isArray(x.material) ? x.material : [x.material]) : []) {
        (mt as THREE.MeshStandardMaterial).map?.dispose();
        mt.dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }

  // ---------- comum ----------

  private chao() {
    const t = this.tema;
    // chão em peças de uma casa: em dois triângulos gigantes, o que passa por trás da câmera saía torto ou apagado no celular
    const plano = (w: number, h: number) => new THREE.PlaneGeometry(w, h, Math.ceil(w / S), Math.ceil(h / S));
    this.gramado = new THREE.Mesh(plano(this.fw, this.fh), gramado(this.m, t, this.campo));
    this.gramado.rotation.x = -Math.PI / 2;
    this.gramado.receiveShadow = true;
    const fora = new THREE.Mesh(plano(this.fw + 60, this.fh + 60), new THREE.MeshStandardMaterial({ color: t.grama.fora, roughness: 1 }));
    fora.rotation.x = -Math.PI / 2;
    fora.position.y = -0.03;
    fora.receiveShadow = true;
    // sobra de gramado entre a linha e as placas
    const beira = new THREE.Mesh(plano(this.fw + 5.6, this.fh + 5.6), new THREE.MeshStandardMaterial({ color: t.grama.beira, roughness: 1 }));
    beira.rotation.x = -Math.PI / 2;
    beira.position.y = -0.015;
    beira.receiveShadow = true;
    this.grupo.add(this.gramado, beira, fora);
  }

  private gols() {
    const t = this.tema;
    const X = (this.m.width * S) / 2, Z = (this.m.goalRows.length * S) / 2, A = 2.3, R = 0.09;
    const metal = new THREE.MeshStandardMaterial({ color: t.trave.cor, roughness: 0.28, metalness: 0.25, ...(t.trave.luz ? { emissive: t.trave.luz, emissiveIntensity: 0.45 } : {}) });
    const fino = new THREE.MeshStandardMaterial({ color: "#9aa4b8", roughness: 0.5, metalness: 0.5 });
    const malha = tela(128, 128, (c) => {
      c.strokeStyle = t.rede;
      c.lineWidth = 3.2;
      // losangos, como rede de verdade
      for (let i = -128; i <= 128; i += 32) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.stroke();
        c.beginPath(); c.moveTo(i + 128, 0); c.lineTo(i, 128); c.stroke();
      }
    });
    malha.wrapS = malha.wrapT = THREE.RepeatWrapping;
    const redeMat = new THREE.MeshBasicMaterial({ map: malha, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const tubo = (a: THREE.Vector3, b: THREE.Vector3, raio: number, mat: THREE.Material) => {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, a.distanceTo(b), 12), mat);
      o.position.copy(a).lerp(b, 0.5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      o.castShadow = true;
      return o;
    };
    const painel = (p: THREE.Vector3[]) => {
      const g = new THREE.BufferGeometry().setFromPoints([p[0], p[1], p[2], p[0], p[2], p[3]]);
      const w = p[0].distanceTo(p[1]) / 0.9, h = p[1].distanceTo(p[2]) / 0.9;
      g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, w, 0, w, h, 0, 0, w, h, 0, h], 2));
      return new THREE.Mesh(g, redeMat);
    };
    for (const lado of [-1, 1]) {
      const x = lado * X, topo = x + lado * 0.8, base = x + lado * 1.9;
      const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
      const g = new THREE.Group();
      g.add(tubo(v(x, 0, -Z), v(x, A, -Z), R, metal), tubo(v(x, 0, Z), v(x, A, Z), R, metal), tubo(v(x, A, -Z - R), v(x, A, Z + R), R, metal));
      for (const z of [-Z, Z]) g.add(tubo(v(x, A, z), v(topo, A, z), 0.035, fino), tubo(v(topo, A, z), v(base, 0.03, z), 0.035, fino), tubo(v(x, 0.03, z), v(base, 0.03, z), 0.035, fino));
      g.add(tubo(v(base, 0.03, -Z), v(base, 0.03, Z), 0.035, fino));
      g.add(painel([v(topo, A, -Z), v(topo, A, Z), v(base, 0, Z), v(base, 0, -Z)]), painel([v(x, A, -Z), v(x, A, Z), v(topo, A, Z), v(topo, A, -Z)]));
      for (const z of [-Z, Z]) g.add(painel([v(x, 0, z), v(base, 0, z), v(topo, A, z), v(x, A, z)]));
      this.grupo.add(g);
    }
  }

  /** Bandeirinhas de escanteio. */
  private cantos() {
    const X = (this.m.width * S) / 2, Z = (this.m.height * S) / 2;
    const haste = new THREE.MeshStandardMaterial({ color: "#f4f4f4", roughness: 0.5 });
    const pano = new THREE.MeshStandardMaterial({ color: this.tema.led.detalhe, roughness: 0.8, side: THREE.DoubleSide });
    for (const x of [-X, X]) for (const z of [-Z, Z]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8), haste);
      p.position.set(x, 0.65, z);
      p.castShadow = true;
      const b = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), pano);
      b.position.set(x + 0.26, 1.13, z);
      this.grupo.add(p, b);
    }
  }

  /** Placas de publicidade de LED em volta do campo, com o texto correndo. */
  private placas(d: number, alto = 0.95) {
    const t = this.tema, nome = CAMPO_INFO[this.campo].nome.toUpperCase();
    const w = 2048, h = 96;
    /** Desenha e devolve a largura real do texto (em px da altura da placa), para não esticar nem cortar. */
    const desenha = (c: CanvasRenderingContext2D, escala = 1): number => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, t.led.fundo);
      g.addColorStop(1, "#02040c");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.textBaseline = "middle";
      c.setTransform(escala, 0, 0, 1, 0, 0);
      c.font = `64px Anton, Impact, sans-serif`;
      let x = 30;
      for (const [tx, cor] of [[nome, t.led.letra], ["EGO", t.led.detalhe], [CAMPO_INFO[this.campo].lema.toUpperCase(), t.led.letra], ["EGO", t.led.detalhe]] as const) {
        c.fillStyle = cor;
        c.fillText(tx, x, h / 2 + 4);
        x += c.measureText(tx).width + 46;
        c.fillStyle = t.led.detalhe;
        c.beginPath(); c.moveTo(x, 20); c.lineTo(x + 20, 20); c.lineTo(x + 4, h - 20); c.lineTo(x - 16, h - 20); c.fill();
        x += 60;
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      // pontos do painel de LED
      c.fillStyle = "rgba(0,0,0,0.28)";
      for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 1.6);
      return x - 30;
    };
    const path = contorno(this.fw / 2 + d, this.fh / 2 + d, 2.2), volta = path.at(-1)!.s;
    const tex = tela(w, h, () => {});
    const ajusta = () => {
      const c = (tex.image as HTMLCanvasElement).getContext("2d")!;
      const larg = desenha(c);
      desenha(c, w / larg);
      tex.repeat.x = Math.max(1, Math.round((volta * h) / (larg * alto))) / volta; // voltas inteiras: sem emenda no canto
      tex.needsUpdate = true;
    };
    ajusta();
    tex.wrapS = THREE.RepeatWrapping;
    void document.fonts?.load("64px Anton").then(ajusta).catch(() => {});
    const placa = loft(path, [[0, 0.06], [0.18, alto]], new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), { du: 1, dv: alto });
    const topo = loft(path, [[0.18, alto], [0.5, alto]], new THREE.MeshLambertMaterial({ color: "#1a2036" }));
    this.grupo.add(placa, topo);
    this.passos.push((s) => (tex.offset.x = (s * 0.025) % 1));
  }

  private ceu() {
    if (!this.tema.ceu) return;
    const raio = 118, alto = 92;
    const tex = imagem(this.tema.ceu);
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.repeat.set(4, 1);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, alto, 48, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, toneMapped: false }));
    c.position.y = alto / 2 - alto * 0.28 + 3; // o horizonte da pintura fica a 28% da base
    this.grupo.add(c);
  }

  // ---------- telão ----------

  private criaTelao() {
    this.telao = tela(1024, 512, () => {});
    this.desenhaTelao();
    const img = new Image();
    img.onload = () => { this.emblema = img; this.desenhaTelao(); };
    img.src = `/arenas/emblema-${this.campo}.webp`;
    void document.fonts?.load("200px Anton").then(() => this.desenhaTelao()).catch(() => {});
  }

  private desenhaTelao() {
    const c = (this.telao.image as HTMLCanvasElement).getContext("2d")!, t = this.tema, p = this.placar;
    const g = c.createLinearGradient(0, 0, 1024, 512);
    g.addColorStop(0, "#060b1c");
    g.addColorStop(1, t.led.fundo);
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (const [x, cor] of [[0, p.corA], [1024, p.corB]] as const) {
      const q = c.createLinearGradient(x, 0, x ? 600 : 424, 0);
      q.addColorStop(0, cor);
      q.addColorStop(1, "rgba(0,0,0,0)");
      c.globalAlpha = 0.55;
      c.fillStyle = q;
      c.fillRect(0, 0, 1024, 512);
      c.globalAlpha = 1;
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = t.led.detalhe;
    c.font = "46px Anton, Impact, sans-serif";
    c.fillText(CAMPO_INFO[this.campo].nome.toUpperCase(), 512, 46);
    if (this.emblema) c.drawImage(this.emblema, 432, 92, 160, 160);
    c.fillStyle = "#fff";
    c.font = "250px Anton, Impact, sans-serif";
    c.fillText(String(p.golsA), 232, 262);
    c.fillText(String(p.golsB), 792, 262);
    c.font = "62px Anton, Impact, sans-serif";
    c.fillText(p.a.toUpperCase(), 232, 440, 400);
    c.fillText(p.b.toUpperCase(), 792, 440, 400);
    c.font = "40px Anton, Impact, sans-serif";
    c.fillStyle = t.led.letra;
    c.fillText(p.tempo, 512, 330, 300);
    c.fillStyle = "rgba(0,0,0,0.22)";
    for (let y = 0; y < 512; y += 5) c.fillRect(0, y, 1024, 1.5);
    c.strokeStyle = t.led.detalhe;
    c.lineWidth = 10;
    c.strokeRect(5, 5, 1014, 502);
    this.telao.needsUpdate = true;
  }

  /** Telão virado para dentro. `giro`: 0 = parede do fundo (x+), em quartos de volta. */
  private poeTelao(x: number, y: number, z: number, w: number, giro: number, inclina = 0.12) {
    const g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), new THREE.MeshBasicMaterial({ map: this.telao, toneMapped: false, fog: false }));
    const moldura = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.7, w / 2 + 0.7), new THREE.MeshLambertMaterial({ color: "#151a2c" }));
    moldura.position.z = -0.06;
    g.add(face, moldura);
    g.rotation.order = "YXZ";
    g.rotation.set(inclina, giro, 0);
    g.position.set(x, y, z);
    this.grupo.add(g);
  }

  private gente(l: Lugar[], semente: number) {
    const t = new Torcida(l, this.tema.torcida!, semente);
    this.torcidas.push(t);
    this.grupo.add(t.malha);
  }

  /** Bancos de reservas cobertos, num dos lados compridos. */
  private bancos(z: number) {
    const casca = new THREE.MeshStandardMaterial({ color: "#dfe9f7", roughness: 0.2, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    const base = new THREE.MeshStandardMaterial({ color: "#1d2740", roughness: 0.7 });
    for (const lado of [-1, 1]) {
      const g = new THREE.Group();
      const teto = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 6, 18, 1, true, -Math.PI * 0.05, Math.PI * 0.6), casca);
      teto.rotation.z = Math.PI / 2;
      teto.rotation.y = Math.PI;
      teto.position.y = 0.35;
      const banco = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 0.7), base);
      banco.position.set(0, 0.25, 0.5);
      g.add(teto, banco);
      const assento = new THREE.MeshLambertMaterial({ color: lado < 0 ? "#3b6cff" : "#ff4d5e" }), encosto = new THREE.BoxGeometry(0.8, 0.8, 0.14);
      for (let i = 0; i < 5; i++) {
        const q = new THREE.Mesh(encosto, assento);
        q.position.set(-2.2 + i * 1.1, 0.95, 0.2);
        g.add(q);
      }
      g.position.set(lado * 6, 0, z);
      this.grupo.add(g);
    }
  }

  /** Torre de refletores: mastro, painel de lâmpadas e o halo. */
  private refletor(x: number, z: number, alto: number, cor: string, comFacho: boolean) {
    const aco = new THREE.MeshStandardMaterial({ color: "#55607a", metalness: 0.5, roughness: 0.5 });
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, alto, 8), aco);
    p.position.set(x, alto / 2, z);
    const painel = new THREE.Group();
    const placa = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.4, 0.3), aco);
    painel.add(placa);
    const lamp = new THREE.CircleGeometry(0.52, 14), mat = luz(cor);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const l = new THREE.Mesh(lamp, mat);
      l.position.set(-2.5 + i * 1.25, -1.1 + j * 1.1, 0.18);
      painel.add(l);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilho(), color: cor, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    halo.scale.set(19, 12, 1);
    halo.position.z = 0.6;
    painel.add(halo);
    painel.position.set(x, alto, z);
    painel.lookAt(0, 0, 0);
    this.grupo.add(p, painel);
    if (comFacho) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(9, alto * 1.5, 24, 1, true), facho(cor, 0.035));
      c.geometry.translate(0, -alto * 0.75, 0);
      c.position.set(x, alto, z);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-x, -alto, -z).normalize());
      this.grupo.add(c);
    }
  }

  /** Flashes de câmera na arquibancada. */
  private flashes(l: Lugar[], n: number) {
    const pos = new Float32Array(n * 3), cor = new Float32Array(n * 3), prox = Float32Array.from({ length: n }, () => Math.random() * 5);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(cor, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, map: brilho(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false;
    this.grupo.add(pts);
    this.passos.push((t, animo) => {
      for (let i = 0; i < n; i++) {
        if (t > prox[i]) {
          const a = l[Math.floor(Math.random() * l.length)];
          pos.set([a.x - a.nx * 0.4, a.y + 0.9, a.z - a.nz * 0.4], i * 3);
          prox[i] = t + 0.12 + Math.random() * (animo > 0.3 ? 1 : 5);
          cor.fill(1, i * 3, i * 3 + 3);
        } else for (let k = 0; k < 3; k++) cor[i * 3 + k] *= 0.82;
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    });
  }

  // ---------- Liga Nacional: estádio aberto no fim da tarde ----------

  private nacional() {
    this.ceu();
    const path = contorno(this.fw / 2 + 6.6, this.fh / 2 + 6.2, 6);
    const azul = new THREE.MeshLambertMaterial({ color: "#2b5cae" });
    // pista e mureta
    const pista = loft(path, [[-3.6, 0.0], [0, 0.0]], new THREE.MeshLambertMaterial({ color: "#b4583c" }));
    pista.position.y = 0.005;
    this.grupo.add(pista, loft(path, [[0, 0], [0, 1.5], [0.35, 1.5]], azul));
    const filas = 9, fundo = 1.25, alto = 0.72, h0 = 1.5;
    this.grupo.add(loft(path, degraus(0.35, h0, filas, fundo, alto), cadeiras("#2b5cae", "#8d8a86", fundo, alto), { du: 2.6, dv: fundo + alto }));
    const topoD = 0.35 + filas * fundo, topoH = h0 + filas * alto;
    this.grupo.add(loft(path, [[topoD, topoH], [topoD, topoH + 1.4]], azul));
    const l = lugares(path, 0.35, h0, filas, fundo, alto, this.r, { cheio: 0.9 });
    this.gente(l, 7);
    // cobertura só nos lados compridos
    const aco = new THREE.MeshLambertMaterial({ color: "#eef2f7" });
    for (const lado of [-1, 1]) {
      const reto = path.filter((p) => p.nz === lado);
      this.grupo.add(loft(reto, [[topoD + 0.6, topoH + 5.4], [topoD - 8.5, topoH + 6.8]], aco, { vira: true }), loft(reto, [[topoD - 8.5, topoH + 6.8], [topoD - 8.5, topoH + 7.5]], azul, { vira: true }));
      for (let i = 1; i < reto.length - 1; i += 3) {
        const p = reto[i], m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.6, 8), aco);
        m.position.set(p.x, topoH + 2.7, p.z + p.nz * (topoD + 0.2));
        this.grupo.add(m);
      }
    }
    this.placas(2.6);
    this.bancos(-(this.fh / 2 + 4.4));
    for (const s of [-1, 1]) this.poeTelao(s * (this.fw / 2 + 6.6 + topoD + 0.6), topoH + 5.2, 0, 13, -s * (Math.PI / 2));
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.refletor(x * (this.fw / 2 + 20), z * (this.fh / 2 + 19), 24, "#fff1cf", false);
    this.bandeiras(path, topoD, topoH + 1.4);
  }

  /** Bandeiras tremulando no alto da arquibancada. */
  private bandeiras(path: Ponto[], d: number, h: number) {
    const cores = ["#2456c7", "#f5c542", "#e0482f", "#ffffff"];
    const haste = new THREE.MeshLambertMaterial({ color: "#e8e8e8" });
    const panos: { g: THREE.PlaneGeometry; fase: number }[] = [];
    path.filter((_, i) => i % 5 === 2).forEach((p, i) => {
      const x = p.x + p.nx * d, z = p.z + p.nz * d;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), haste);
      m.position.set(x, h + 1.6, z);
      const g = new THREE.PlaneGeometry(2.2, 1.3, 8, 2);
      g.translate(1.1, 0, 0);
      const f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: cores[i % cores.length], side: THREE.DoubleSide }));
      f.position.set(x, h + 2.5, z);
      f.rotation.y = 0.5;
      panos.push({ g, fase: i * 1.3 });
      this.grupo.add(m, f);
    });
    this.passos.push((t) => {
      for (const { g, fase } of panos) {
        const a = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 2.4 - t * 5 + fase) * 0.16 * a.getX(i));
        a.needsUpdate = true;
      }
    });
  }

  // ---------- Copa do Mundo: três anéis à noite ----------

  private copa() {
    this.ceu();
    const path = contorno(this.fw / 2 + 6.6, this.fh / 2 + 6.2, 7);
    const escuro = new THREE.MeshLambertMaterial({ color: "#1b2040" }), ouro = luz("#f5c542");
    this.grupo.add(loft(path, [[0, 0], [0, 1.6], [0.35, 1.6]], escuro));
    const todos: Lugar[] = [];
    let d = 0.35, h = 1.6;
    [7, 7, 8].forEach((filas, k) => {
      const fundo = 1.2, alto = 0.74 + k * 0.1;
      this.grupo.add(loft(path, degraus(d, h, filas, fundo, alto), cadeiras(["#7a2436", "#3a4390", "#7a2436"][k], "#4a5080", fundo, alto), { du: 2.6, dv: fundo + alto }));
      todos.push(...lugares(path, d, h, filas, fundo, alto, this.r, { cheio: 0.97 }));
      d += filas * fundo;
      h += filas * alto;
      if (k < 2) {
        // fundo do anel, camarotes acesos e a fita dourada do balcão de cima
        this.grupo.add(loft(path, [[d, h], [d, h + 1.1]], escuro), loft(path, [[d - 0.2, h + 1.1], [d - 0.2, h + 1.75]], luz("#ffe2a0", 0.85)), loft(path, [[d - 1.4, h + 1.75], [d - 1.4, h + 2.5]], escuro));
        const fita = loft(path, [[d - 1.45, h + 2.0], [d - 1.45, h + 2.25]], ouro);
        this.grupo.add(fita);
        d -= 1.4;
        h += 2.5;
      }
    });
    this.gente(todos, 23);
    this.flashes(todos, toque ? 14 : 34);
    // cobertura em anel com a borda iluminada
    this.grupo.add(
      loft(path, [[d + 0.6, h + 4.6], [d - 12.5, h + 8.2]], new THREE.MeshLambertMaterial({ color: "#2a3058" }), { vira: true }),
      loft(path, [[d - 12.5, h + 8.2], [d - 12.5, h + 9.4]], escuro, { vira: true }),
      loft(path, [[d - 12.4, h + 8.1], [d - 11.6, h + 7.9]], luz("#fff3d0"), { vira: true }),
      loft(path, [[d + 0.2, h], [d + 0.2, h + 4.6]], new THREE.MeshLambertMaterial({ color: "#232850" })),
    );
    path.filter((_, i) => i % 4 === 0).forEach((p) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 13.4), escuro);
      b.position.set(p.x + p.nx * (d - 6), h + 6.0, p.z + p.nz * (d - 6));
      b.rotation.order = "YXZ";
      b.rotation.set(0.27, Math.atan2(p.nx, p.nz), 0);
      this.grupo.add(b);
    });
    this.placas(2.6, 1.05);
    this.bancos(-(this.fh / 2 + 4.4));
    for (const s of [-1, 1]) this.poeTelao(s * (this.fw / 2 + 6.6 + d - 5), h + 3.4, 0, 17, -s * (Math.PI / 2), 0.22);
    // fachos girando devagar sobre o campo
    const fachos: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const c = new THREE.Mesh(new THREE.ConeGeometry(2.6, 46, 20, 1, true), facho(i % 2 ? "#9fc4ff" : "#ffe2a0", 0.16));
      c.geometry.translate(0, -23, 0);
      c.position.set(Math.cos(a) * (this.fw / 2 + 12), h + 8, Math.sin(a) * (this.fh / 2 + 10));
      c.userData.a = a;
      fachos.push(c);
      this.grupo.add(c);
    }
    const baixo = new THREE.Vector3(0, -1, 0), alvo = new THREE.Vector3();
    this.passos.push((t, animo) => {
      for (const c of fachos) {
        const a = c.userData.a as number, v = t * (0.25 + animo * 0.2) + a * 3;
        alvo.set(Math.cos(v) * 13, 0, Math.sin(v * 1.3) * 9).sub(c.position).normalize();
        c.quaternion.setFromUnitVectors(baixo, alvo);
      }
    });
    this.papelPicado();
  }

  /** Papel dourado caindo sem parar (pouco), e muito depois de um gol. */
  private papelPicado() {
    const n = toque ? 90 : 220, x = this.fw / 2 + 4, z = this.fh / 2 + 4;
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.22), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    const o = new THREE.Object3D(), c = new THREE.Color();
    const ps = Array.from({ length: n }, (_, i) => {
      m.setColorAt(i, c.set(["#f5c542", "#ffe9a8", "#ffffff"][i % 3]));
      return { x: (Math.random() * 2 - 1) * x, z: (Math.random() * 2 - 1) * z, y: Math.random() * 16, v: 0.5 + Math.random() * 0.7, f: Math.random() * 6 };
    });
    m.frustumCulled = false;
    this.grupo.add(m);
    this.passos.push((t, animo) => {
      m.count = Math.round(n * (0.22 + animo * 0.78));
      for (let i = 0; i < m.count; i++) {
        const p = ps[i];
        o.position.set(p.x + Math.sin(t + p.f) * 0.8, 16 - ((p.y + t * p.v) % 16), p.z + Math.cos(t * 0.8 + p.f) * 0.8);
        o.rotation.set(t * 3 + p.f, t * 2, p.f);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- Blue Lock e Liga Neo: a instalação fechada ----------

  private complexo(neo: boolean) {
    const t = this.tema, led = neo ? "#22d3ee" : "#3b6cff", led2 = neo ? "#b44dff" : "#7fb4ff";
    const path = contorno(this.fw / 2 + 6.8, this.fh / 2 + 6.4, 3.2);
    this.grupo.add(loft(path, [[-2.2, 0.02], [-2.05, 0.02]], luz(led)));
    const tex = imagem(t.parede!);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const muro = new THREE.MeshBasicMaterial({ map: tex, color: neo ? "#b9b6d8" : "#a9b8da" });
    const teto = 21;
    // paredão de LED, vidro da sala de comando e telões: ninguém assiste além do projeto
    const vidroDe = neo ? 7.2 : 8.6, vidroAte = neo ? 12.6 : 13;
    this.grupo.add(
      loft(path, [[0, 0], [0, vidroDe]], muro, { du: 13, dv: 8.6 }),
      loft(path, [[0, vidroDe], [1.2, vidroDe + 0.6], [1.2, vidroAte - 0.6], [0, vidroAte]], vidro(neo ? "#4a2a9c" : "#1d4f9c"), { du: 5, dv: 4 }),
      loft(path, [[0, vidroAte], [0, teto]], muro, { du: 13, dv: 8.6 }),
    );
    for (const [y, e, c] of [[0.35, 0.16, led], [vidroDe, 0.22, neo ? led2 : led], [vidroAte, 0.22, led]] as const) this.grupo.add(loft(path, [[-0.05, y], [-0.05, y + e]], luz(c)));
    // colunas de luz na parede
    const b = contorno(this.fw / 2 + 6.8, this.fh / 2 + 6.4, 3.2, 1.2).filter((p, i) => i % (neo ? 5 : 7) === 3 && (p.nx === 0 || p.nz === 0));
    const alturaT = vidroDe - 1.2;
    const tiras = new THREE.InstancedMesh(new THREE.PlaneGeometry(neo ? 0.2 : 0.14, alturaT), luz("#ffffff", 0.9), b.length), o = new THREE.Object3D(), cor = new THREE.Color();
    b.forEach((p, i) => {
      o.position.set(p.x - p.nx * 0.07, 0.6 + alturaT / 2, p.z - p.nz * 0.07);
      o.rotation.y = Math.atan2(-p.nx, -p.nz);
      o.updateMatrix();
      tiras.setMatrixAt(i, o.matrix);
      tiras.setColorAt(i, cor.set(neo && i % 2 ? led : led2));
    });
    this.grupo.add(tiras);
    // teto com barras de luz (só aparece olhando de baixo)
    const tetoM = new THREE.Mesh(new THREE.PlaneGeometry(this.fw + 60, this.fh + 60), new THREE.MeshLambertMaterial({ color: neo ? "#0b0920" : "#0a1226" }));
    tetoM.rotation.x = Math.PI / 2;
    tetoM.position.y = teto + 2;
    this.grupo.add(tetoM);
    const barra = new THREE.PlaneGeometry(this.fw * 0.86, 0.5), bm = luz("#eaf3ff");
    for (let i = -3; i <= 3; i++) {
      const q = new THREE.Mesh(barra, bm);
      q.rotation.x = Math.PI / 2;
      q.position.set(0, teto + 1.9, i * (this.fh / 7));
      this.grupo.add(q);
    }
    this.placas(2.6);
    const X = this.fw / 2 + 6.55, Z = this.fh / 2 + 6.15, y = neo ? 4.6 : 6.4;
    for (const s of [-1, 1]) {
      this.poeTelao(s * X, 16.4, 0, 15, -s * (Math.PI / 2), 0.2);
      this.poeTelao(-this.fw * 0.24, y, s * Z, neo ? 8 : 9.5, s > 0 ? Math.PI : 0, 0);
      this.poeTelao(this.fw * 0.24, y, s * Z, neo ? 8 : 9.5, s > 0 ? Math.PI : 0, 0);
    }
    if (neo) this.hologramas(led, led2);
    this.porta(led);
    // placar ao lado do portão, na altura dos olhos de quem joga
    const lado = Math.min(this.fh / 2 - 1, 9.6);
    for (const s of [-1, 1]) for (const z of [-1, 1]) this.poeTelao(s * X, 4.6, z * lado, 7.4, -s * (Math.PI / 2), 0);
  }

  /** Portão de aço no fundo, com o emblema. */
  private porta(led: string) {
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      const folha = new THREE.MeshBasicMaterial({
        map: tela(128, 256, (c) => {
          const q = c.createLinearGradient(0, 0, 128, 0);
          q.addColorStop(0, "#1c2b4d"); q.addColorStop(0.5, "#3c5384"); q.addColorStop(1, "#1c2b4d");
          c.fillStyle = q;
          c.fillRect(0, 0, 128, 256);
          for (let y = 14; y < 256; y += 40) { c.fillStyle = "rgba(0,0,0,0.35)"; c.fillRect(0, y, 128, 5); c.fillStyle = "rgba(170,205,255,0.25)"; c.fillRect(0, y + 5, 128, 2); }
        }),
      });
      for (const k of [-1, 1]) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6), folha);
        f.position.set(k * 2.15, 3, 0);
        const tr = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 6), luz(led));
        tr.position.set(k * 4.35, 3, 0.02);
        g.add(f, tr);
      }
      const meio = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 6), luz("#bfe0ff")), topo = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 0.14), luz(led));
      meio.position.set(0, 3, 0.02);
      topo.position.set(0, 6.05, 0.02);
      const em = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: imagem(`emblema-${this.campo}`), transparent: true, toneMapped: false }));
      em.position.set(0, 3.5, 0.05);
      g.add(meio, topo, em);
      g.position.set(s * (this.fw / 2 + 6.7), 0, 0);
      g.rotation.y = -s * (Math.PI / 2);
      this.grupo.add(g);
    }
  }

  /** Liga Neo: emblemas holográficos girando nos quatro cantos e anéis de luz sobre o campo. */
  private hologramas(led: string, led2: string) {
    const tex = imagem("emblema-liganeo");
    const holos: THREE.Group[] = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const g = new THREE.Group();
      const em = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      em.position.y = 4.2;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 24, 1, true), facho(led, 0.3));
      cone.rotation.x = Math.PI;
      cone.position.y = 1.9;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.25, 24), luz(led2));
      base.position.y = 0.13;
      g.add(em, cone, base);
      g.position.set(x * (this.fw / 2 + 4.3), 0, z * (this.fh / 2 + 4));
      holos.push(g);
      this.grupo.add(g);
    }
    const aneis = [0, 1].map((i) => {
      const a = new THREE.Mesh(new THREE.TorusGeometry(9 + i * 3.4, 0.16, 8, 72), luz(i ? led2 : led));
      a.rotation.x = Math.PI / 2;
      a.position.y = 17 + i * 1.6;
      this.grupo.add(a);
      return a;
    });
    this.passos.push((t) => {
      holos.forEach((g, i) => { g.children[0].rotation.y = t * 0.8 + i; g.children[0].position.y = 4.2 + Math.sin(t * 1.4 + i) * 0.18; });
      aneis.forEach((a, i) => (a.position.y = 17 + i * 1.6 + Math.sin(t * 0.7 + i * 2) * 0.4));
    });
  }
}

/** Vidro com caixilhos e reflexo (sala de comando). */
function vidro(cor: string): THREE.MeshBasicMaterial {
  const tex = tela(512, 384, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, "#0b1a3a");
    g.addColorStop(0.5, cor);
    g.addColorStop(1, "#0b1a3a");
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 384);
    c.fillStyle = "#0a1226";
    for (let x = 0; x <= 512; x += 256) c.fillRect(x - 7, 0, 14, 384);
    c.fillRect(0, 0, 512, 22);
    c.fillRect(0, 362, 512, 22);
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.beginPath(); c.moveTo(60, 0); c.lineTo(150, 0); c.lineTo(20, 384); c.lineTo(-70, 384); c.fill();
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshBasicMaterial({ map: tex });
}

let rampaTex: THREE.CanvasTexture | null = null;
function rampa(): THREE.CanvasTexture {
  rampaTex ??= tela(4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.35, "#777");
    g.addColorStop(0.85, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  return rampaTex;
}

let haloTex: THREE.CanvasTexture | null = null;
function brilho(): THREE.CanvasTexture {
  haloTex ??= tela(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  return haloTex;
}
