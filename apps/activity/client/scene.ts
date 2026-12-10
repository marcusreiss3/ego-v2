import * as THREE from "three";
import { FLOW_EFFECT_COLORS, STAMINA, auraColors, getCosmetic, type ModeConfig } from "@ego/content";
import type { Cell, MatchState, PlayerState, StatusId, Team } from "@ego/rules";
import { iconImage, STATUS_ICON } from "./icons";
import { makePortrait } from "./portrait";

const S = 2; // tamanho de uma casa em unidades do mundo

// dimensões do campo atual (mudam com o modo)
let W = 15, H = 11;
let GOAL_ROWS = [4, 5, 6];

export const TEAM_COLOR: Record<Team, string> = { A: "#3b6cff", B: "#ff4d5e" };
const KEEPER_COLOR: Record<Team, string> = { A: "#f5c542", B: "#35d07f" };

export function cellToWorld(c: Cell, y = 0): THREE.Vector3 {
  return new THREE.Vector3((c.x - (W - 1) / 2) * S, y, (c.y - (H - 1) / 2) * S);
}

export function worldToCell(v: THREE.Vector3): Cell | null {
  const x = Math.round(v.x / S + (W - 1) / 2);
  const y = Math.round(v.z / S + (H - 1) / 2);
  return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
}

// ---------- tweens ----------

type Tween = { start: number; dur: number; fn: (t: number) => void; done: () => void };
const tweens: Tween[] = [];
export function tween(ms: number, fn: (t: number) => void): Promise<void> {
  return new Promise((done) => tweens.push({ start: performance.now(), dur: Math.max(1, ms), fn, done }));
}
export const wait = (ms: number) => tween(ms, () => {});
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// ---------- texturas desenhadas em canvas ----------

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function fieldTexture(m: ModeConfig): THREE.CanvasTexture {
  const P = 100; // px por casa
  const M = 60; // margem fora das linhas
  const Wp = m.width * P + M * 2;
  const Hp = m.height * P + M * 2;
  return canvasTex(Wp, Hp, (ctx) => {
    for (let i = 0; i < m.width + 2; i++) {
      ctx.fillStyle = i % 2 ? "#2f8a3e" : "#348f43";
      ctx.fillRect(M + (i - 1) * P, 0, P, Hp);
    }
    for (let i = 0; i < 14000; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * Wp, Math.random() * Hp, 2, 2);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 2;
    for (let x = 1; x < m.width; x++) {
      ctx.beginPath(); ctx.moveTo(M + x * P, M); ctx.lineTo(M + x * P, M + m.height * P); ctx.stroke();
    }
    for (let y = 1; y < m.height; y++) {
      ctx.beginPath(); ctx.moveTo(M, M + y * P); ctx.lineTo(M + m.width * P, M + y * P); ctx.stroke();
    }
    // faixas de ponta (onde dá para cruzar), bem discretas
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    ctx.fillRect(M, M, m.width * P, m.wingLanes * P);
    ctx.fillRect(M, M + (m.height - m.wingLanes) * P, m.width * P, m.wingLanes * P);
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 6;
    ctx.strokeRect(M, M, m.width * P, m.height * P);
    const cx = M + (m.width * P) / 2, cy = M + (m.height * P) / 2;
    ctx.beginPath(); ctx.moveTo(cx, M); ctx.lineTo(cx, M + m.height * P); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, P * 1.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "white";
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
    const ay = M + m.areaRows[0] * P, ah = (m.areaRows[1] - m.areaRows[0] + 1) * P;
    ctx.strokeRect(M, ay, m.areaDepth * P, ah);
    ctx.strokeRect(M + (m.width - m.areaDepth) * P, ay, m.areaDepth * P, ah);
    ctx.beginPath(); ctx.arc(M + m.areaDepth * P, cy, P * 0.9, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(M + (m.width - m.areaDepth) * P, cy, P * 0.9, Math.PI / 2, (3 * Math.PI) / 2); ctx.stroke();
    for (const [x, y, a] of [[M, M, 0], [M + m.width * P, M, Math.PI / 2], [M + m.width * P, M + m.height * P, Math.PI], [M, M + m.height * P, -Math.PI / 2]] as const) {
      ctx.beginPath(); ctx.arc(x, y, P * 0.3, a, a + Math.PI / 2); ctx.stroke();
    }
  });
}

function netTexture(): THREE.CanvasTexture {
  const t = canvasTex(128, 128, (ctx) => {
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= 128; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i); ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function ballTexture(): THREE.CanvasTexture {
  return canvasTex(256, 128, (ctx) => {
    ctx.fillStyle = "#f4f4f4";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#1b1b1b";
    const spots = [[32, 30], [96, 64], [160, 30], [224, 64], [32, 100], [160, 100], [96, 8], [224, 8], [96, 122], [224, 122]];
    for (const [x, y] of spots) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 12);
      }
      ctx.fill();
    }
  });
}

function crowdTexture(): THREE.CanvasTexture {
  const t = canvasTex(512, 128, (ctx) => {
    ctx.fillStyle = "#1a1d2a";
    ctx.fillRect(0, 0, 512, 128);
    const cols = ["#3b6cff", "#ff4d5e", "#e8eaf0", "#f5c542", "#2b2f3d", "#5a6078"];
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
      ctx.globalAlpha = 0.35 + Math.random() * 0.5;
      ctx.fillRect(Math.random() * 512, Math.random() * 128, 3, 4);
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function textSprite(text: string, opts: { color?: string; bg?: string; size?: number } = {}): THREE.Sprite {
  const size = opts.size ?? 40;
  const font = `700 ${size}px system-ui, sans-serif`;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;
  const w = Math.ceil(measure.measureText(text).width) + 28;
  const h = size + 20;
  const tex = canvasTex(w, h, (ctx) => {
    if (opts.bg) {
      ctx.fillStyle = opts.bg;
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, h / 2);
      ctx.fill();
    }
    ctx.font = font;
    ctx.fillStyle = opts.color ?? "white";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const s = new THREE.Sprite(mat);
  const k = 0.0075;
  s.scale.set(w * k, h * k, 1);
  s.renderOrder = 10;
  return s;
}

/** Linha de ícones de estado sobre o token (texto curto quando falta o ícone). */
function statusSprite(ids: (StatusId | "cansado")[]): THREE.Sprite {
  const S2 = 72, pad = 8;
  const w = ids.length * S2 + pad * 2, h = S2 + pad * 2;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(15,17,23,0.78)";
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, h / 2);
    ctx.fill();
    ids.forEach((id, i) => {
      const name = STATUS_ICON[id];
      const img = name ? images[name] : null;
      const x = pad + i * S2;
      if (img?.complete && img.naturalWidth) ctx.drawImage(img, x + 2, pad + 2, S2 - 4, S2 - 4);
      else {
        const s = STATUS_SHORT[id as StatusId] ?? { t: id, c: "#e8eaf0" };
        ctx.fillStyle = s.c;
        ctx.font = "700 22px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(s.t.slice(0, 6), x + S2 / 2, h / 2);
      }
    });
    tex.needsUpdate = true;
  };
  const images: Record<string, HTMLImageElement> = {};
  for (const id of ids) {
    const name = STATUS_ICON[id];
    if (name) images[name] = iconImage(name, draw);
  }
  draw();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  const k = 0.0075;
  s.scale.set(w * k, h * k, 1);
  s.renderOrder = 11;
  return s;
}

const STATUS_SHORT: Partial<Record<StatusId | "cansado", { t: string; c: string }>> = {
  cansado: { t: "Cansado", c: "#ffb86b" },
  caido: { t: "Caído", c: "#ff7a85" },
  desequilibrado: { t: "Deseq.", c: "#ffb86b" },
  fora_posicao: { t: "Fora", c: "#ffb86b" },
  marcado: { t: "Marcado", c: "#c9a2ff" },
  humilhado: { t: "Humilh.", c: "#ff7a85" },
  embalado: { t: "Embalado", c: "#4ade80" },
  em_fluxo: { t: "FLUXO", c: "#22d3ee" },
  protegendo: { t: "Protege", c: "#93c5fd" },
  pedindo: { t: "Pede!", c: "#e8eaf0" },
};

// ---------- token do jogador ----------

export class Token {
  group = new THREE.Group();
  figure = new THREE.Group();
  hit: THREE.Mesh;
  label: THREE.Sprite | null = null;
  labelKey = "";
  statusSprite: THREE.Sprite | null = null;
  statusKey = "";
  facing = new THREE.Vector3(1, 0, 0);
  down = false;
  /** Gira o retrato pra ficar de pé pra câmera. */
  spin = new THREE.Group();
  faceMat: THREE.MeshPhysicalMaterial;
  portraitKey = "";

  constructor(public p: PlayerState) {
    const color = new THREE.Color(p.keeper ? KEEPER_COLOR[p.team] : TEAM_COLOR[p.team]);
    const R = 0.82, Hh = 0.34;
    const plastic = new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 });
    const darker = new THREE.MeshPhysicalMaterial({ color: color.clone().multiplyScalar(0.45), roughness: 0.4, clearcoat: 0.6 });
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.86, R * 0.8, 0.08, 56), darker);
    foot.position.y = 0.04;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.9, Hh, 56), plastic);
    body.position.y = 0.08 + Hh / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.06, 0.07, 14, 56), plastic);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.08 + Hh;
    const cap = new THREE.Mesh(new THREE.CircleGeometry(R - 0.06, 56), darker);
    cap.rotation.x = -Math.PI / 2;
    cap.position.y = 0.08 + Hh + 0.005;
    for (const m of [foot, body, rim]) m.castShadow = m.receiveShadow = true;

    this.faceMat = new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.setPortrait(p);
    const face = new THREE.Mesh(new THREE.CircleGeometry(R - 0.12, 56), this.faceMat);
    face.rotation.x = -Math.PI / 2;
    this.spin.position.y = 0.08 + Hh + 0.012;
    this.spin.add(face);

    this.figure.add(foot, body, rim, cap, this.spin);
    this.group.add(this.figure);

    this.hit = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.2, 12), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.y = 0.6;
    this.hit.userData.playerId = p.id;
    this.group.add(this.hit);
  }

  /** Refaz o retrato quando muda quem ocupa o lugar (humano entra/sai, foto da ficha, bot da escola). */
  setPortrait(p: PlayerState) {
    const key = `${p.human ?? ""}|${p.portrait ?? ""}|${p.number}`;
    if (key === this.portraitKey) return;
    this.portraitKey = key;
    const old = this.faceMat.map;
    const tex = new THREE.CanvasTexture(makePortrait(p, TEAM_COLOR[p.team], () => (tex.needsUpdate = true)));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.faceMat.map = tex;
    this.faceMat.needsUpdate = true;
    old?.dispose();
  }

  setLabel(text: string, you: boolean) {
    const key = text + you;
    if (key === this.labelKey) return;
    this.labelKey = key;
    if (this.label) this.group.remove(this.label);
    this.label = textSprite(text, { bg: you ? "rgba(245,197,66,0.95)" : "rgba(15,17,23,0.7)", color: you ? "#111" : "white", size: 34 });
    this.label.position.y = 1.25;
    this.group.add(this.label);
  }

  setStatuses(ids: (StatusId | "cansado")[]) {
    const shown = ids.filter((id) => STATUS_ICON[id] || STATUS_SHORT[id as StatusId]);
    const key = shown.join("|");
    if (key === this.statusKey) return;
    this.statusKey = key;
    if (this.statusSprite) this.group.remove(this.statusSprite);
    this.statusSprite = null;
    if (!shown.length) return;
    this.statusSprite = statusSprite(shown);
    this.statusSprite.position.y = 1.78;
    this.group.add(this.statusSprite);
  }

  /** Brilho dourado no aro quando o jogador usa item lendário (seção 8). */
  setLegendary(on: boolean) {
    if (on === !!this.glow) return;
    if (this.glow) { this.figure.remove(this.glow); this.glow = null; return; }
    this.glow = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.05, 10, 56), new THREE.MeshBasicMaterial({ color: "#f5c542", transparent: true, opacity: 0.9 }));
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.y = 0.43;
    this.figure.add(this.glow);
  }
  glow: THREE.Mesh | null = null;

  // ---------- visuais equipados (só aparência) ----------
  // Aura e Flow são DOIS efeitos independentes: a Aura fica sempre em volta do jogador (parado ou correndo); o Flow
  // tem a animação dele (anel e coluna de luz ciano) por cima, e ativar/encerrar o Flow não mexe na Aura.

  /** Aura equipada: sempre visível enquanto o jogador está em campo. */
  setAura(auraId: string | null) {
    const key = auraId && auraColors(auraId) ? auraId : "";
    if (key === this.auraKey) return;
    this.auraKey = key;
    if (this.aura) { this.group.remove(this.aura); disposeTree(this.aura); this.aura = null; }
    if (!key) return;
    this.aura = buildAura(key);
    this.group.add(this.aura);
  }
  aura: THREE.Group | null = null;
  auraKey = "";

  /** Efeito do Flow ativo (cores fixas; não depende da Aura). */
  setFlow(on: boolean) {
    if (on === !!this.flowFx) return;
    if (this.flowFx) { this.group.remove(this.flowFx); disposeTree(this.flowFx); this.flowFx = null; return; }
    this.flowFx = buildFlowFx();
    this.group.add(this.flowFx);
  }
  flowFx: THREE.Group | null = null;

  /** Anima Aura e Flow (chamado a cada quadro). */
  tick(now: number) {
    const t = now / 1000;
    if (this.aura) animateAura(this.aura, this.auraKey, t);
    if (this.flowFx) {
      const g = this.flowFx;
      g.children[0].rotation.y = t * 1.6;
      ((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(t * 6) * 0.07;
      g.children.slice(2).forEach((m, i) => {
        const k = (t * 0.9 + i / 6) % 1;
        m.position.y = 0.2 + k * 2.2;
        ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      });
    }
  }

  face(dir: THREE.Vector3) {
    if (dir.lengthSq() < 1e-6) return;
    this.facing.copy(dir).setY(0).normalize();
  }

  static readonly DOWN_TILT = 1.05;
  setDown(down: boolean) {
    this.down = down;
    this.figure.rotation.z = down ? Token.DOWN_TILT : 0;
    this.figure.position.y = down ? 0.45 : 0;
  }

  feet(): THREE.Vector3 {
    return this.group.position.clone().add(this.facing.clone().multiplyScalar(1.08)).setY(0.22);
  }
}

// ---------- construção dos efeitos ----------

function disposeTree(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((y) => y.dispose());
    else mat?.dispose();
  });
}

const glowMat = (color: THREE.ColorRepresentation, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

function flatRing(r1: number, r2: number, mat: THREE.Material, y = 0.05) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 64), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

/** Estilo do efeito de um visual (o desenho); as cores vêm do item. */
const fxOf = (id: string | null | undefined) => getCosmetic(id)?.fx;
const colorsOf = (id: string): [string, string] => getCosmetic(id)?.preview.colors ?? ["#ffffff", "#ffffff"];

/** Cada estilo de aura tem desenho e movimento próprios; as cores são as do item. */
function buildAura(id: string): THREE.Group {
  const [c1, c2] = auraColors(id)!;
  const fx = fxOf(id);
  const g = new THREE.Group();
  g.renderOrder = 4;
  if (fx === "chamas") {
    // chamas vermelhas e laranja
    g.add(flatRing(0.86, 1.22, glowMat(c1, 0.45)));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.7, 8, 1, true), glowMat(i % 2 ? c1 : c2, 0.8));
      f.position.set(Math.cos(a) * 1.04, 0.38, Math.sin(a) * 1.04);
      f.userData.phase = i * 1.7;
      g.add(f);
    }
  } else if (fx === "agua") {
    // azul profundo com brilho ciano, como água em movimento
    g.add(flatRing(0.84, 1.3, glowMat(c1, 0.55)));
    for (let i = 0; i < 18; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), glowMat(i % 3 ? c2 : "#f0fbff", 0.85));
      d.userData.a = (i / 18) * Math.PI * 2;
      g.add(d);
    }
  } else if (fx === "faiscas-ouro") {
    // brilho dourado pulsando e faíscas subindo
    g.add(flatRing(0.8, 1.26, glowMat(c1, 0.5)));
    g.add(flatRing(1.26, 1.36, glowMat(c2, 0.7), 0.06));
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), glowMat(i % 2 ? c1 : c2, 0.9));
      sp.userData.a = (i / 10) * Math.PI * 2;
      sp.userData.phase = i / 10;
      g.add(sp);
    }
  } else if (fx === "vortice") {
    // singularidade: disco escuro no centro, anel claro e partículas em espiral subindo
    const core = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.2, 64), new THREE.MeshBasicMaterial({ color: "#05010f", transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
    core.rotation.x = -Math.PI / 2;
    core.position.y = 0.04;
    g.add(core, flatRing(1.18, 1.28, glowMat(c2, 0.9), 0.05));
    for (let i = 0; i < 24; i++) {
      const pt = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glowMat(i % 2 ? c1 : c2, 0.95));
      pt.userData.a = (i / 24) * Math.PI * 2;
      pt.userData.phase = (i % 6) / 6;
      g.add(pt);
    }
  } else {
    // eclipse: violeta escuro com borda clara
    const dark = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.24, 64), new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    dark.rotation.x = -Math.PI / 2;
    dark.position.y = 0.045;
    g.add(dark, flatRing(1.24, 1.32, glowMat(c2, 0.95), 0.05));
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.035, 8, 64, Math.PI * 1.2), glowMat(c2, 0.9));
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = 0.42;
    g.add(arc);
  }
  return g;
}

function animateAura(g: THREE.Group, id: string, t: number) {
  const mat = (o: THREE.Object3D) => (o as THREE.Mesh).material as THREE.MeshBasicMaterial;
  const fx = fxOf(id);
  if (fx === "chamas") {
    g.children.forEach((m, i) => {
      if (!i) { mat(m).opacity = 0.4 + Math.sin(t * 7) * 0.08; return; }
      const k = 0.75 + Math.abs(Math.sin(t * 6 + m.userData.phase)) * 0.55;
      m.scale.set(1, k, 1);
      m.position.y = 0.35 * k;
    });
  } else if (fx === "agua") {
    g.children.forEach((m, i) => {
      if (!i) { m.rotation.z = t * 0.4; return; }
      const a = m.userData.a + t * 0.9;
      m.position.set(Math.cos(a) * 1.08, 0.18 + Math.sin(a * 3 + t * 3) * 0.14, Math.sin(a) * 1.08);
    });
  } else if (fx === "faiscas-ouro") {
    g.children.forEach((m, i) => {
      if (i < 2) { mat(m).opacity = (i ? 0.6 : 0.4) + Math.sin(t * 3) * 0.15; return; }
      const k = (t * 0.6 + m.userData.phase) % 1;
      const a = m.userData.a + t * 0.5;
      m.position.set(Math.cos(a) * 1.05, 0.1 + k * 1.3, Math.sin(a) * 1.05);
      m.rotation.y = t * 4;
      mat(m).opacity = 0.95 * (1 - k);
    });
  } else if (fx === "vortice") {
    mat(g.children[1]).opacity = 0.7 + Math.sin(t * 4) * 0.25;
    g.children.forEach((m, i) => {
      if (i < 2) return;
      // espiral: sobe e fecha em direção ao centro, depois recomeça embaixo
      const k = (t * 0.45 + m.userData.phase) % 1;
      const a = m.userData.a + t * 2.2 + k * 4;
      const r = 1.15 - k * 0.75;
      m.position.set(Math.cos(a) * r, 0.08 + k * 1.5, Math.sin(a) * r);
      mat(m).opacity = 0.95 * Math.sin(k * Math.PI);
    });
  } else {
    if (g.children[2]) g.children[2].rotation.z = t * 0.8;
    mat(g.children[1]).opacity = 0.75 + Math.sin(t * 2.5) * 0.2;
  }
}

/** Flow: anel girando, coluna de luz e faixas subindo (ciano fixo, igual para todos). */
function buildFlowFx(): THREE.Group {
  const [c1, c2] = FLOW_EFFECT_COLORS;
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 8, 48, Math.PI * 1.6), glowMat(c1, 0.95));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.55;
  const spin = new THREE.Group();
  spin.add(ring);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 2.6, 32, 1, true), glowMat(c1, 0.26));
  col.position.y = 1.3;
  g.add(spin, col);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.5), glowMat(c2, 0.9));
    st.position.set(Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8);
    st.lookAt(0, 0.5, 0);
    g.add(st);
  }
  g.renderOrder = 6;
  return g;
}

/** O Flow equipado está valendo agora (buff do Flow ainda não gasto ou casas extras do Flow de Velocidade)? */
function flowActive(p: PlayerState): boolean {
  return (p.flags?.flowMoveTurns ?? 0) > 0 || (p.buffs ?? []).some((b) => b.label?.startsWith("Flow:"));
}

// ---------- palco ----------

export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
  tokens = new Map<string, Token>();
  ball: THREE.Mesh;
  ballHolder: string | null = null;
  ballFlying = false;
  field: THREE.Mesh | null = null;
  arena = new THREE.Group();
  markers = new THREE.Group();
  activeRing: THREE.Mesh;
  activeArrow: THREE.Mesh;
  activeId: string | null = null;
  confetti: THREE.Points | null = null;
  modeId = "";

  focus = new THREE.Vector3();
  focusTarget = new THREE.Vector3();
  baseYaw = 0;
  yawOffset = 0;
  pitch = 0.62;
  dist = 10;
  distTarget = 10;
  zoom = 1;
  portrait = false;
  followBall = false;
  static touch = matchMedia("(pointer: coarse)").matches;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, Stage.touch ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);

    const sc = this.scene;
    sc.background = new THREE.Color("#0b1020");
    sc.fog = new THREE.Fog("#0b1020", 45, 120);
    sc.add(new THREE.HemisphereLight("#cfe0ff", "#1d3b22", 0.9));
    const sun = new THREE.DirectionalLight("#fff4e0", 2.2);
    sun.position.set(-14, 30, 12);
    sun.castShadow = true;
    const shadowRes = Stage.touch ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    const sh = sun.shadow.camera;
    sh.left = -26; sh.right = 26; sh.top = 18; sh.bottom = -18; sh.near = 1; sh.far = 80;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    sc.add(sun, this.arena);

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 18), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.4 }));
    this.ball.castShadow = true;
    sc.add(this.ball);

    this.activeRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 48), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }));
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.position.y = 0.03;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    arrow.rotation.x = Math.PI;
    this.activeArrow = arrow;
    sc.add(this.activeRing, this.activeArrow, this.markers);

    this.resize();
    addEventListener("resize", () => this.resize());
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  /** Monta o campo do modo (só reconstrói se mudou). */
  setMode(m: ModeConfig) {
    if (this.modeId === m.id) return;
    this.modeId = m.id;
    W = m.width;
    H = m.height;
    GOAL_ROWS = m.goalRows;
    for (const c of [...this.arena.children]) this.arena.remove(c);
    for (const t of this.tokens.values()) this.scene.remove(t.group);
    this.tokens.clear();
    const margin = 0.6 * S;
    const fw = W * S + margin * 2, fh = H * S + margin * 2;
    this.field = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: fieldTexture(m), roughness: 0.95 }));
    this.field.rotation.x = -Math.PI / 2;
    this.field.receiveShadow = true;
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(fw + 16, fh + 16), new THREE.MeshStandardMaterial({ color: "#1f5c2a", roughness: 1 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    apron.receiveShadow = true;
    this.arena.add(this.field, apron);
    this.buildGoals();
    this.buildStands(fw + 16, fh + 16);
  }

  private buildGoals() {
    const HALF_W = (W * S) / 2;
    const GOAL_HALF = (GOAL_ROWS.length * S) / 2;
    const postMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, metalness: 0.2 });
    const netMat = new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const Hg = 2.2, D = 1.6, R = 0.08;
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      const x0 = side * HALF_W;
      for (const z of [-GOAL_HALF, GOAL_HALF]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Hg, 12), postMat);
        post.position.set(x0, Hg / 2, z);
        post.castShadow = true;
        g.add(post);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(R, R, GOAL_HALF * 2 + R * 2, 12), postMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(x0, Hg, 0);
      bar.castShadow = true;
      g.add(bar);
      const net = (w: number, h: number) => {
        const mm = netMat.clone();
        mm.map = netMat.map!.clone();
        mm.map.repeat.set(w / 0.5, h / 0.5);
        mm.map.needsUpdate = true;
        return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mm);
      };
      const back = net(GOAL_HALF * 2, Hg);
      back.position.set(x0 + side * D, Hg / 2, 0);
      back.rotation.y = Math.PI / 2;
      const top = net(D, GOAL_HALF * 2);
      top.position.set(x0 + (side * D) / 2, Hg, 0);
      top.rotation.x = -Math.PI / 2;
      g.add(back, top);
      for (const z of [-GOAL_HALF, GOAL_HALF]) {
        const sn = net(D, Hg);
        sn.position.set(x0 + (side * D) / 2, Hg / 2, z);
        g.add(sn);
      }
      this.arena.add(g);
    }
  }

  private buildStands(w: number, h: number) {
    const crowd = crowdTexture();
    const mat = (rep: number) => {
      const t = crowd.clone();
      t.repeat.set(rep, 1);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
    };
    const mk = (len: number, x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 2.2), mat(len / 8));
        step.position.set(0, 0.6 + i * 1.2, i * 2.2);
        step.receiveShadow = true;
        g.add(step);
      }
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      this.arena.add(g);
    };
    mk(w, 0, -h / 2 - 1, Math.PI);
    mk(w, 0, h / 2 + 1, 0);
    mk(h, -w / 2 - 1, 0, -Math.PI / 2);
    mk(h, w / 2 + 1, 0, Math.PI / 2);
    const poleMat = new THREE.MeshStandardMaterial({ color: "#3a3f52", metalness: 0.6, roughness: 0.4 });
    const lampMat = new THREE.MeshBasicMaterial({ color: "#fff7d6" });
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 22, 10), poleMat);
      pole.position.set(x * (w / 2 + 6), 11, z * (h / 2 + 6));
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.4), lampMat);
      lamp.position.set(x * (w / 2 + 6), 22.5, z * (h / 2 + 6));
      lamp.lookAt(0, 0, 0);
      this.arena.add(pole, lamp);
    }
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.portrait = h > w;
    this.camera.fov = this.portrait ? 62 : 52;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- estado ----------

  /** Tira todos os tokens (partida nova). */
  resetTokens() {
    for (const f of this.fx) { this.scene.remove(f.obj); disposeTree(f.obj); }
    this.fx = [];
    for (const t of this.tokens.values()) this.scene.remove(t.group);
    this.tokens.clear();
    this.activeId = null;
  }

  sync(s: MatchState, you: string | null) {
    for (const p of s.players) {
      let t = this.tokens.get(p.id);
      if (!t) {
        t = new Token(p);
        this.tokens.set(p.id, t);
        this.scene.add(t.group);
        t.group.position.copy(cellToWorld(p.pos));
        t.face(new THREE.Vector3(p.team === "A" ? 1 : -1, 0, 0));
      }
      t.p = p;
      t.setPortrait(p);
      t.setLabel(p.human || /\(BOT\)$/.test(p.name) ? p.name : `${p.name} · bot`, p.id === you);
      t.setDown(p.statuses.some((x) => x.id === "caido"));
      const ids: (StatusId | "cansado")[] = p.statuses.map((x) => x.id).filter((id) => id !== "caido" && id !== "tabela" && id !== "reposicao" && id !== "comandado");
      if (p.folego < (p.folegoMax || STAMINA.max) * STAMINA.tiredRatio) ids.push("cansado");
      t.setStatuses(ids);
      t.setLegendary(!!p.gearFx?.uniques?.length);
      t.setAura(p.cosmetics?.aura ?? null);
      t.setFlow(flowActive(p));
    }
  }

  async settle(s: MatchState, ms = 250) {
    const moves = s.players
      .map((p) => {
        const t = this.tokens.get(p.id)!;
        return { t, from: t.group.position.clone(), to: cellToWorld(p.pos) };
      })
      .filter((m) => m.from.distanceToSquared(m.to) > 1e-4);
    this.ballHolder = s.ball.holder;
    if (moves.length && ms > 0) await tween(ms, (k) => { for (const m of moves) m.t.group.position.lerpVectors(m.from, m.to, ease(k)); });
    else for (const m of moves) m.t.group.position.copy(m.to);
    if (!s.ball.holder) this.ball.position.copy(cellToWorld(s.ball.pos, 0.22));
  }

  setActive(id: string | null, mine: boolean) {
    this.activeId = id;
    const col = mine ? "#f5c542" : "#ffffff";
    (this.activeRing.material as THREE.MeshBasicMaterial).color.set(col);
    (this.activeArrow.material as THREE.MeshBasicMaterial).color.set(col);
  }

  setViewTeam(team: Team) {
    this.baseYaw = team === "A" ? 0 : Math.PI;
  }

  focusOn(id: string | null, close = false) {
    this.followBall = false;
    const t = id ? this.tokens.get(id) : null;
    if (t) this.focusTarget.copy(t.group.position);
    this.distTarget = close ? 11 : 13;
  }

  // ---------- animações ----------

  async moveToken(id: string, path: Cell[], withBall: boolean, stepMs: number) {
    const t = this.tokens.get(id);
    if (!t) return;
    if (withBall) this.ballHolder = id;
    const trail = t.p.cosmetics?.trilha ?? null;
    let lastDrop = 0;
    for (const c of path) {
      const from = t.group.position.clone();
      const to = cellToWorld(c);
      t.face(to.clone().sub(from));
      await tween(stepMs, (k) => {
        t.group.position.lerpVectors(from, to, k);
        const nowMs = performance.now();
        if (trail && nowMs - lastDrop > 45) { lastDrop = nowMs; this.dropTrail(trail, t.group.position, t.facing); }
        t.figure.position.y = t.down ? 0.45 : Math.sin(k * Math.PI) * 0.04;
        if (this.activeId === id) this.focusTarget.copy(t.group.position);
      });
    }
    t.figure.position.y = t.down ? 0.45 : 0;
  }

  async flyBall(to: Cell, arc: number, dur: number) {
    this.ballHolder = null;
    this.ballFlying = true;
    this.followBall = true;
    const a = this.ball.position.clone();
    const b = cellToWorld(to, 0.22);
    if (to.x < 0 || to.x > W - 1) b.y = 0.9;
    const h = arc * 1.6;
    await tween(dur, (k) => {
      this.ball.position.lerpVectors(a, b, k);
      this.ball.position.y += Math.sin(k * Math.PI) * h;
      this.ball.rotation.z -= 0.35;
      this.ball.rotation.x += 0.12;
    });
    this.ballFlying = false;
  }

  giveBall(id: string | null, pos: Cell) {
    this.ballHolder = id;
    if (!id) this.ball.position.copy(cellToWorld(pos, 0.22));
    const t = id ? this.tokens.get(id) : null;
    if (t) t.face(new THREE.Vector3(t.p.team === "A" ? 1 : -1, 0, 0));
  }

  async fall(id: string) {
    const t = this.tokens.get(id);
    if (!t || t.down) return;
    await tween(300, (k) => {
      t.figure.rotation.z = Token.DOWN_TILT * ease(k);
      t.figure.position.y = 0.45 * ease(k);
    });
    t.down = true;
  }

  // ---------- efeitos de visual (trilha, entrada, comemoração) ----------

  private fx: { obj: THREE.Object3D; born: number; life: number; step: (k: number, obj: THREE.Object3D) => void }[] = [];
  private addFx(obj: THREE.Object3D, life: number, step: (k: number, obj: THREE.Object3D) => void) {
    this.scene.add(obj);
    this.fx.push({ obj, born: performance.now(), life, step });
  }

  /** Rastro atrás do jogador durante a corrida. */
  private dropTrail(id: string, pos: THREE.Vector3, facing: THREE.Vector3) {
    const back = pos.clone().sub(facing.clone().multiplyScalar(0.7));
    const fx = fxOf(id);
    const [c1, c2] = colorsOf(id);
    if (fx === "raio") {
      // raio: linha em zigue-zague azul que pisca e some
      const pts: THREE.Vector3[] = [];
      const side = new THREE.Vector3(-facing.z, 0, facing.x);
      for (let i = 0; i < 5; i++) pts.push(back.clone().add(facing.clone().multiplyScalar(-i * 0.22)).add(side.clone().multiplyScalar((Math.random() - 0.5) * 0.5)).setY(0.25 + Math.random() * 0.35));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: Math.random() < 0.5 ? c1 : c2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.addFx(line, 380, (k, o) => (((o as THREE.Line).material as THREE.LineBasicMaterial).opacity = (1 - k) * (k < 0.5 ? 1 : 0.6 + Math.random() * 0.4)));
    } else if (fx === "faiscas") {
      // faíscas laranja que sobem e apagam
      for (let i = 0; i < 3; i++) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.05 + Math.random() * 0.04, 6, 5), glowMat(Math.random() < 0.5 ? c1 : c2, 1));
        sp.position.copy(back).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.15 + Math.random() * 0.2, (Math.random() - 0.5) * 0.6));
        const vy = 0.6 + Math.random() * 0.8;
        const y0 = sp.position.y;
        this.addFx(sp, 650, (k, o) => { o.position.y = y0 + vy * k; ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k; });
      }
    } else if (fx === "cometa") {
      // cauda contínua: esferas que encolhem e apagam, com um brilho mais forte no centro
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat(c2, 0.9));
      head.position.copy(back).setY(0.45);
      this.addFx(head, 520, (k, o) => { o.scale.setScalar(Math.max(0.01, 1 - k)); ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); });
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), glowMat(c1, 0.35));
      halo.position.copy(head.position);
      this.addFx(halo, 700, (k, o) => { o.scale.setScalar(Math.max(0.01, 1 - k * 0.8)); ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - k); });
    }
  }

  /** Entrada "pilar": coluna de fogo que sobe do gramado, com brasas subindo, e apaga. */
  private firePillar(t: { group: THREE.Group }, c1: string, c2: string) {
    const g = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 6, 32, 1, true), glowMat(c1, 0.4));
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 6, 24, 1, true), glowMat(c2, 0.55));
    const base = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.4, 48), glowMat(c1, 0.8));
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.06;
    const embers: THREE.Mesh[] = [];
    for (let i = 0; i < 16; i++) {
      const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), glowMat(i % 2 ? c1 : c2, 1));
      e.userData.a = Math.random() * Math.PI * 2;
      e.userData.r = 0.3 + Math.random() * 0.8;
      e.userData.phase = Math.random();
      embers.push(e);
    }
    g.add(col, inner, base, ...embers);
    g.position.copy(t.group.position);
    this.addFx(g, 2600, (k) => {
      const grow = Math.min(1, k * 3.5);
      const fade = k < 0.7 ? 1 : (1 - k) / 0.3;
      for (const m of [col, inner]) { m.scale.set(1, grow, 1); m.position.y = 3 * grow; m.rotation.y = k * 6; }
      (col.material as THREE.MeshBasicMaterial).opacity = 0.4 * fade * (0.85 + Math.sin(k * 60) * 0.15);
      (inner.material as THREE.MeshBasicMaterial).opacity = 0.55 * fade;
      base.scale.setScalar(1 + k * 1.2);
      (base.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      for (const e of embers) {
        const q = (k * 1.8 + e.userData.phase) % 1;
        e.position.set(Math.cos(e.userData.a + k * 5) * e.userData.r, q * 5, Math.sin(e.userData.a + k * 5) * e.userData.r);
        (e.material as THREE.MeshBasicMaterial).opacity = fade * (1 - q);
      }
      g.position.copy(t.group.position);
    });
  }

  /** Comemoração "confete": chuva de papeizinhos nas cores do item caindo em volta do jogador. */
  private confettiCelebration(t: { group: THREE.Group }, c1: string, c2: string) {
    const cols = [c1, c2, "#ffffff", "#ff4d5e", "#4ade80"];
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.2), new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.4;
      const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
      const y0 = 3 + Math.random() * 1.5;
      const spin = (Math.random() - 0.5) * 18;
      const delay = Math.random() * 0.25;
      this.addFx(m, 2400, (k, o) => {
        const q = Math.max(0, (k - delay) / (1 - delay));
        o.position.copy(t.group.position).add(new THREE.Vector3(x0 + Math.sin(q * 9 + a) * 0.25, Math.max(0.05, y0 - q * y0), z0));
        o.rotation.set(q * spin, q * spin * 0.7, 0);
        ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = q === 0 ? 0 : k > 0.8 ? (1 - k) / 0.2 : 1;
      });
    }
  }

  /** Animação de entrada no início da partida (para quem tem uma equipada). */
  playEntrances() {
    for (const t of this.tokens.values()) {
      const id = t.p.cosmetics?.entrada;
      if (!id || !getCosmetic(id)) continue;
      const [c1, c2] = colorsOf(id);
      if (fxOf(id) === "pilar") { this.firePillar(t, c1, c2); continue; }
      // holofote: cone de luz descendo sobre o jogador e anel que abre no chão
      const g = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 7, 40, 1, true), glowMat(c1, 0.32));
      cone.position.y = 3.5;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 48), glowMat(c2, 0.9));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      const spot = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), glowMat(c1, 0.45));
      spot.rotation.x = -Math.PI / 2;
      spot.position.y = 0.04;
      g.add(cone, ring, spot);
      g.position.copy(t.group.position);
      this.addFx(g, 2600, (k) => {
        const appear = Math.min(1, k * 4);
        cone.scale.set(1, appear, 1);
        cone.position.y = 7 - 3.5 * appear;
        (cone.material as THREE.MeshBasicMaterial).opacity = 0.34 * (k < 0.75 ? 1 : (1 - k) / 0.25);
        ring.scale.setScalar(1 + k * 1.6);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
        (spot.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k);
        g.position.copy(t.group.position);
      });
    }
  }

  /** Comemoração depois de um gol do jogador (se ele tiver uma equipada). */
  celebrate(playerId: string) {
    const t = this.tokens.get(playerId);
    const cid = t?.p.cosmetics?.comemoracao;
    if (!t || !cid || !getCosmetic(cid)) return;
    const [k1, k2] = colorsOf(cid);
    if (fxOf(cid) === "confete") { this.confettiCelebration(t, k1, k2); return; }
    // coroa dourada com gemas violeta surgindo sobre o jogador
    const crown = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: k1, metalness: 0.85, roughness: 0.25, emissive: k1, emissiveIntensity: 0.25 });
    crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.2, 32, 1, true), gold));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 8), gold);
      spike.position.set(Math.cos(a) * 0.42, 0.25, Math.sin(a) * 0.42);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshBasicMaterial({ color: k2 }));
      gem.position.set(Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45);
      crown.add(spike, gem);
    }
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 40), glowMat(k2, 0.7));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.1;
    crown.add(halo);
    this.addFx(crown, 2800, (k) => {
      const s = k < 0.15 ? (k / 0.15) * 1.15 : k > 0.85 ? (1 - k) / 0.15 : 1 + Math.sin(k * 20) * 0.03;
      crown.scale.setScalar(Math.max(0.001, s));
      crown.position.copy(t.group.position).setY(2.25 + Math.sin(k * Math.PI * 4) * 0.08);
      crown.rotation.y = k * Math.PI * 3;
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
    });
  }

  burst(team: Team) {
    if (this.confetti) this.scene.remove(this.confetti);
    const n = 400;
    const pos = new Float32Array(n * 3), vel: THREE.Vector3[] = [], col = new Float32Array(n * 3);
    const c1 = new THREE.Color(TEAM_COLOR[team]), c2 = new THREE.Color("#ffffff");
    const origin = this.ball.position.clone();
    for (let i = 0; i < n; i++) {
      pos.set([origin.x, origin.y + 1, origin.z], i * 3);
      vel.push(new THREE.Vector3((Math.random() - 0.5) * 10, 6 + Math.random() * 8, (Math.random() - 0.5) * 10));
      const c = Math.random() < 0.6 ? c1 : c2;
      col.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.25, vertexColors: true }));
    this.confetti = pts;
    this.scene.add(pts);
    void tween(2200, () => {
      const p = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        vel[i].y -= 0.25;
        p.setXYZ(i, p.getX(i) + vel[i].x * 0.016, Math.max(0.05, p.getY(i) + vel[i].y * 0.016), p.getZ(i) + vel[i].z * 0.016);
      }
      p.needsUpdate = true;
    }).then(() => {
      this.scene.remove(pts);
      if (this.confetti === pts) this.confetti = null;
    });
  }

  shake(ms = 350, amp = 0.35) {
    const base = this.yawOffset;
    void tween(ms, (k) => { this.yawOffset = base + Math.sin(k * 40) * amp * 0.05 * (1 - k); }).then(() => (this.yawOffset = base));
  }

  // ---------- marcadores ----------

  clearMarkers() {
    for (const c of [...this.markers.children]) this.markers.remove(c);
  }

  tile(c: Cell, color: string, opacity = 0.45): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.9, S * 0.9), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(cellToWorld(c, 0.025));
    m.userData.cell = c;
    this.markers.add(m);
    return m;
  }

  targetMarker(id: string, text: string, color: string) {
    const t = this.tokens.get(id);
    if (!t) return;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.15, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(t.group.position).setY(0.04);
    ring.userData.pulse = true;
    const label = textSprite(text, { bg: color, color: "#111", size: 36 });
    label.position.copy(t.group.position).setY(2.15);
    this.markers.add(ring, label);
  }

  /** Fantasma do jogador na casa de destino planejada. */
  ghost(c: Cell, color: string) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
    g.position.copy(cellToWorld(c, 0.16));
    this.markers.add(g);
  }

  // ---------- picking ----------

  private ray = new THREE.Raycaster();
  pick(clientX: number, clientY: number): { playerId: string | null; cell: Cell | null } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hits = this.ray.intersectObjects([...this.tokens.values()].map((t) => t.hit), false);
    const playerId = (hits[0]?.object.userData.playerId as string) ?? null;
    const fh = this.field ? this.ray.intersectObject(this.field, false)[0] : undefined;
    return { playerId, cell: fh ? worldToCell(fh.point) : null };
  }

  // ---------- loop ----------

  private last = 0;
  private frame(now: number) {
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min(1, (performance.now() - tw.start) / tw.dur);
      tw.fn(k);
      if (k >= 1) {
        tweens.splice(i, 1);
        tw.done();
      }
    }
    if (this.ballHolder && !this.ballFlying) {
      const t = this.tokens.get(this.ballHolder);
      if (t) {
        const target = t.feet();
        this.ball.position.lerp(target, 1 - Math.exp(-dt * 18));
        this.ball.rotation.z -= this.ball.position.distanceTo(target) * 0.5;
      }
    }
    const at = this.activeId ? this.tokens.get(this.activeId) : null;
    this.activeRing.visible = this.activeArrow.visible = !!at;
    if (at) {
      this.activeRing.position.set(at.group.position.x, 0.03, at.group.position.z);
      const s = 1 + Math.sin(now / 250) * 0.06;
      this.activeRing.scale.set(s, s, s);
      this.activeArrow.position.set(at.group.position.x, 2.0 + Math.sin(now / 300) * 0.15, at.group.position.z);
      this.activeArrow.rotation.y += dt * 2;
    }
    for (const m of this.markers.children) if (m.userData.pulse) m.scale.setScalar(1 + Math.sin(now / 200) * 0.07);
    const spinY = this.baseYaw + this.yawOffset - Math.PI / 2;
    for (const t of this.tokens.values()) { t.spin.rotation.y = spinY; t.tick(now); }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      const k = Math.min(1, (performance.now() - f.born) / f.life);
      f.step(k, f.obj);
      if (k >= 1) { this.scene.remove(f.obj); disposeTree(f.obj); this.fx.splice(i, 1); }
    }

    if (this.followBall) this.focusTarget.copy(this.ball.position).setY(0);
    this.focus.lerp(this.focusTarget, 1 - Math.exp(-dt * 4));
    const want = this.distTarget * this.zoom * (this.portrait ? 1.45 : 1);
    this.dist += (want - this.dist) * (1 - Math.exp(-dt * 3));
    const yaw = this.baseYaw + this.yawOffset;
    const horiz = Math.cos(this.pitch) * this.dist;
    const cam = new THREE.Vector3(this.focus.x - Math.cos(yaw) * horiz, Math.sin(this.pitch) * this.dist + 0.5, this.focus.z - Math.sin(yaw) * horiz);
    this.camera.position.lerp(cam, 1 - Math.exp(-dt * 6));
    this.camera.lookAt(this.focus.x + Math.cos(yaw) * 3, 1, this.focus.z + Math.sin(yaw) * 3);
    this.renderer.render(this.scene, this.camera);
  }
}
