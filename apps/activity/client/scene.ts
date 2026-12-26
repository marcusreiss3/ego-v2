import * as THREE from "three";
import { FLOW_EFFECT_COLORS, STAMINA, auraColors, getCosmetic, type Area, type ModeConfig } from "@ego/content";
import type { Cell, MatchEvent, MatchState, PlayerState, StatusId, Team } from "@ego/rules";
import { Arena, type Placar } from "./arena";
import { iconImage, STATUS_ICON } from "./icons";
import { makePortrait } from "./portrait";
import { ENTRADA_MS, PENALTI_MS, PEN_BALL_MS, PEN_RUN_MS } from "./timing";
import { Fita, Particulas, ajustarEscala, coroa, decalque, feixe, placa, texturas } from "./fx3d";

const S = 2; // tamanho de uma casa em unidades do mundo

// dimensões do campo atual (mudam com o modo)
let W = 15, H = 11;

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
  batido: { t: "Batido", c: "#ffb86b" },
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
  /** Contadores de emissão da aura (fração que sobra de um quadro para o outro). */
  fxA = { acc: 0 };
  fxB = { acc: 0 };
  fxS: { acc: number }[] = [];

  /** Efeito do Flow ativo (cores fixas; não depende da Aura). */
  setFlow(on: boolean) {
    if (on === !!this.flowFx) return;
    if (this.flowFx) { this.group.remove(this.flowFx); disposeTree(this.flowFx); this.flowFx = null; return; }
    this.flowFx = buildFlowFx();
    this.group.add(this.flowFx);
  }
  flowFx: THREE.Group | null = null;

  /** Anima Aura e Flow (chamado a cada quadro). */
  tick(now: number, cam: THREE.Vector3 | null = null) {
    const t = now / 1000;
    if (this.aura) animateAura(this.aura, t, this.group.position, cam);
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

/** Estilo do efeito de um visual (o desenho); as cores vêm do item. */
const fxOf = (id: string | null | undefined) => getCosmetic(id)?.fx;
const colorsOf = (id: string): [string, string] => getCosmetic(id)?.preview.colors ?? ["#ffffff", "#ffffff"];

/** Cor misturada com branco (0 = a cor, 1 = branco): núcleo quente das chamas, brilho das gotas. */
const claro = (c: string, k: number) => "#" + new THREE.Color(c).lerp(new THREE.Color("#ffffff"), k).getHexString();
/** Cor viva para brilho (um preto do item vira a outra cor). */
const viva = (a: string, b: string) => { const c = new THREE.Color(a); return c.r + c.g + c.b < 0.5 ? b : a; };

/**
 * Peças fixas de cada aura (brilho e desenhos no gramado, coluna de luz, eclipse). As partículas saem a cada quadro
 * em Stage.auraEmit, no mundo, e por isso ficam para trás quando o jogador corre.
 */
function buildAura(id: string): THREE.Group {
  const [c1, c2] = auraColors(id)!;
  const fx = fxOf(id);
  const tx = texturas();
  const g = new THREE.Group();
  g.renderOrder = 4;
  // acima das linhas e do escudo pintados no gramado
  g.position.y = 0.03;
  const forte = viva(c1, c2);
  // sombra suave embaixo: no gramado claro a luz somada viraria amarelo; no escuro a cor do item aparece
  g.add(decalque(tx.halo, 4.8, "#000000", 0.8, 0.048, false));
  if (fx === "chamas") {
    g.add(decalque(tx.halo, 3.4, forte, 0.5), decalque(tx.anel, 2.5, c2, 0.45, 0.055));
  } else if (fx === "agua") {
    g.add(decalque(tx.halo, 3.2, c2, 0.35));
    for (let i = 0; i < 3; i++) { const o = decalque(tx.anel, 2.2, c2, 0.6, 0.055 + i * 0.002); o.userData.onda = i / 3; g.add(o); }
  } else if (fx === "faiscas-ouro") {
    const r = decalque(tx.raios, 4.6, c1, 0.4, 0.05);
    r.userData.gira = 0.25;
    const col = feixe(0.95, 0.7, 2.8, c1, c2);
    col.userData.coluna = true;
    (col.material as THREE.ShaderMaterial).uniforms.uOp.value = 0.32;
    g.add(r, decalque(tx.halo, 3.2, c1, 0.4, 0.052), col);
  } else if (fx === "vortice") {
    const anel = decalque(tx.anel, 2.8, c2, 0.95, 0.056);
    anel.userData.pulsa = true;
    g.add(decalque(tx.halo, 3.8, c1, 0.35), decalque(tx.eclipse, 2.7, "#ffffff", 0.95, 0.054, false), anel);
  } else {
    // eclipse: disco escuro no chão, coroa clara girando e um eclipse em pé atrás do jogador
    const chao = decalque(tx.coroa, 3.8, c2, 0.85, 0.056);
    chao.userData.gira = -0.2;
    const atras = new THREE.Group();
    atras.userData.atras = true;
    const brilho = placa(tx.coroa, 3, c2, 0.75);
    brilho.userData.gira = 0.3;
    atras.add(brilho);
    g.add(decalque(tx.eclipse, 3, "#ffffff", 0.9, 0.054, false), chao, atras);
  }
  return g;
}

function animateAura(g: THREE.Group, t: number, onde: THREE.Vector3, cam: THREE.Vector3 | null) {
  for (const m of g.children) {
    const u = m.userData;
    const mat = (m as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (u.gira) m.rotation.z = t * u.gira;
    if (u.onda !== undefined && mat) {
      const k = (t * 0.6 + u.onda) % 1;
      m.scale.setScalar(0.7 + k * 1.1);
      mat.opacity = 0.65 * (1 - k);
    }
    if (u.pulsa && mat) mat.opacity = 0.75 + Math.sin(t * 5) * 0.2;
    if (u.coluna) ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uT.value = t;
    if (u.atras && cam) {
      // fica sempre atrás do jogador, do ponto de vista da câmera
      const d = onde.clone().sub(cam).setY(0);
      if (d.lengthSq() > 1e-6) d.normalize();
      m.position.set(d.x * 0.9, 1.15, d.z * 0.9);
      for (const s of m.children) if (s.userData.gira) ((s as THREE.Sprite).material as THREE.SpriteMaterial).rotation = t * s.userData.gira;
    }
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
  arena: Arena | null = null;
  private hemi = new THREE.HemisphereLight();
  private sun = new THREE.DirectionalLight();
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
  /** Câmera emprestada por um instante a um jogador (entrada, comemoração); depois volta sozinha ao foco normal. */
  private vitrine: { id: string; ate: number } | null = null;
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
    // cor, força e posição das luzes vêm da arena (Arena.ilumina)
    const sun = this.sun;
    sun.castShadow = true;
    const shadowRes = Stage.touch ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    const sh = sun.shadow.camera;
    sh.left = -26; sh.right = 26; sh.top = 18; sh.bottom = -18; sh.near = 1; sh.far = 80;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    sc.add(this.hemi, sun);

    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 18), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.4 }));
    this.ball.castShadow = true;
    sc.add(this.ball);

    this.activeRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 48), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }));
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.position.y = 0.03;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    arrow.rotation.x = Math.PI;
    this.activeArrow = arrow;
    sc.add(this.activeRing, this.activeArrow, this.markers, this.luz.pontos, this.brilho.pontos, this.poeira.pontos);

    this.resize();
    addEventListener("resize", () => this.resize());
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  /** Monta a arena do campeonato no tamanho do modo (só reconstrói se mudou). */
  setMode(m: ModeConfig, campo: Area = "regional") {
    if (this.modeId === `${m.id}|${campo}`) return;
    this.modeId = `${m.id}|${campo}`;
    W = m.width;
    H = m.height;
    for (const t of this.tokens.values()) this.scene.remove(t.group);
    this.tokens.clear();
    if (this.arena) {
      this.scene.remove(this.arena.grupo);
      this.arena.dispose();
    }
    this.arena = new Arena(campo, m);
    this.arena.ilumina(this.scene, this.hemi, this.sun, this.renderer);
    this.field = this.arena.gramado;
    this.scene.add(this.arena.grupo);
  }

  setPlacar(p: Placar) {
    this.arena?.setPlacar(p);
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.portrait = h > w;
    this.camera.fov = this.portrait ? 62 : 52;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    ajustarEscala(h * this.renderer.getPixelRatio(), this.camera.fov);
  }

  // ---------- estado ----------

  /** Tira todos os tokens (partida nova). */
  resetTokens() {
    for (const f of this.fx) { this.scene.remove(f.obj); disposeTree(f.obj); }
    this.fx = [];
    for (const r of this.rastros.values()) if (r.fita) { this.scene.remove(r.fita.malha); r.fita.descartar(); }
    this.rastros.clear();
    this.luz.limpar();
    this.brilho.limpar();
    this.poeira.limpar();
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

  /** Mostra este jogador por `ms`, sem mexer no foco que já estava valendo. */
  apresentar(id: string, ms: number) {
    this.vitrine = { id, ate: performance.now() + ms };
  }
  /** Volta já ao foco normal (o jogador tocou no campo ou uma jogada começou). */
  pararApresentacao() {
    this.vitrine = null;
  }

  // ---------- animações ----------

  async moveToken(id: string, path: Cell[], withBall: boolean, stepMs: number) {
    const t = this.tokens.get(id);
    if (!t) return;
    if (withBall) this.ballHolder = id;
    for (const c of path) {
      const from = t.group.position.clone();
      const to = cellToWorld(c);
      t.face(to.clone().sub(from));
      await tween(stepMs, (k) => {
        t.group.position.lerpVectors(from, to, k);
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

  // ---------- pênaltis ----------

  /** Câmera baixa atrás do batedor durante a disputa; volta ao normal no fim. */
  camPenalti(on: boolean) {
    this.yawOffset = 0;
    this.zoom = 1;
    this.pitch = on ? 0.36 : 0.62;
  }

  /** Enquadra o batedor e o gol inteiro. */
  focusPenalti(shooter: string | null) {
    this.followBall = false;
    const t = shooter ? this.tokens.get(shooter) : null;
    if (t) {
      // na disputa os dois times batem no gol da direita; na falta em jogo, cada um no que ataca
      const dir = Math.sign(cellToWorld(t.p.pos).x) || 1;
      this.focusTarget.set(dir * cellToWorld({ x: W - 3, y: 0 }).x, 0, 0);
      t.face(new THREE.Vector3(dir, 0, 0));
    }
    this.distTarget = 10;
  }

  /** Corrida, chute e pulo do goleiro. A bola sai na mesma hora em que ele pula. */
  async penalti(e: Extract<MatchEvent, { t: "penalti" }>) {
    const k = this.tokens.get(e.shooter), g = this.tokens.get(e.keeper);
    if (!k || !g) return wait(PENALTI_MS);
    // ponto do gol de cada zona (3 casas de largura, trave a 2,3 de altura)
    // `dir`: lado do gol. Esquerda e direita são as de quem bate
    const dir = Math.sign(g.group.position.x) || 1;
    const ponto = (z: number) => ({ y: z < 3 ? 1.75 : 0.35, z: dir * ((z % 3) - 1) * 2.15 });
    const alvo = ponto(e.zone), pulo = ponto(e.guess);
    const linha = (W * S) / 2;
    const fora = e.result === "fora";
    const fim = new THREE.Vector3(dir * (linha + 0.9), alvo.y, alvo.z);
    if (fora) {
      // baixo no canto passa ao lado da trave; o resto sobe demais
      if (e.zone === 3 || e.zone === 5) fim.z = Math.sign(alvo.z) * 4;
      else fim.y = 3.5;
      fim.x += dir * 1.2;
    }
    if (e.result === "defesa") fim.x = dir * (linha - 1.6);

    const casa = k.group.position.clone();
    k.face(new THREE.Vector3(dir, 0, 0));
    this.ballHolder = null;
    this.ballFlying = true;
    const bola = casa.clone().add(new THREE.Vector3(dir * 1.08, 0.22, 0));
    this.ball.position.copy(bola);
    await tween(PEN_RUN_MS, (t) => { k.group.position.x = casa.x + dir * (t < 0.45 ? -1.5 * ease(t / 0.45) : -1.5 + 1.75 * ease((t - 0.45) / 0.55)); });

    // na defesa ele alcança a bola; no gol pelo mesmo canto, chega atrasado
    const de = g.group.position.clone();
    const vai = e.result === "defesa" ? alvo : pulo;
    const alcance = e.result !== "defesa" && e.guess === e.zone ? 0.55 : 1;
    await tween(PEN_BALL_MS, (t) => {
      this.ball.position.lerpVectors(bola, fim, t);
      this.ball.position.y += Math.sin(t * Math.PI) * 0.25;
      this.ball.rotation.z -= 0.4;
      const d = ease(t);
      g.group.position.z = de.z + (vai.z - de.z) * d * alcance;
      g.figure.position.y = (vai.y > 1 ? 1.15 : 0.5) * d;
      g.figure.rotation.z = dir * 1.2 * d;
    });
    const rebote = this.ball.position.clone();
    const lado = Math.sign(alvo.z) || 1;
    await tween(PENALTI_MS - PEN_RUN_MS - PEN_BALL_MS, (t) => {
      if (e.result === "defesa") this.ball.position.set(rebote.x - dir * 2.2 * t, Math.max(0.22, rebote.y * (1 - t) + Math.sin(t * Math.PI) * 0.5), rebote.z + lado * 1.4 * t);
      else if (!fora) this.ball.position.y = Math.max(0.22, rebote.y * (1 - t * t));
      else this.ball.position.x = rebote.x + dir * 2.5 * t;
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

  // ---------- efeitos de visual (aura, trilha, entrada, comemoração) ----------

  private fx: { obj: THREE.Object3D; born: number; life: number; step: (k: number, obj: THREE.Object3D) => void }[] = [];
  private addFx(obj: THREE.Object3D, life: number, step: (k: number, obj: THREE.Object3D) => void) {
    this.scene.add(obj);
    this.fx.push({ obj, born: performance.now(), life, step });
  }

  /** Partículas do mundo: luz (aditiva), estrelas (aditiva) e poeira (normal). Um desenho cada. */
  luz = new Particulas(4000, texturas().luz);
  brilho = new Particulas(1600, texturas().estrela);
  poeira = new Particulas(500, texturas().fumaca, false);

  /** Rastro de cada jogador com Trilha: onde passou, fita do cometa e tempo do próximo raio. */
  private rastros = new Map<string, { ultimo: THREE.Vector3; hist: { p: THREE.Vector3; t: number }[]; fita: Fita | null; raio: number; acc: number; vel: number }>();

  /** Quantas partículas soltar neste quadro para uma taxa por segundo (sem perder a fração). */
  private quantas(o: { acc: number }, taxa: number, dt: number) {
    o.acc += taxa * dt;
    const n = Math.floor(o.acc);
    o.acc -= n;
    return n;
  }

  /** Partículas da Aura: saem em volta do jogador a cada quadro. */
  private auraEmit(t: Token, dt: number, tempo: number) {
    const id = t.auraKey;
    if (!id) return;
    const [c1, c2] = colorsOf(id);
    const fx = fxOf(id);
    const c = t.group.position;
    const R = Math.random;
    if (fx === "chamas") {
      for (let i = this.quantas(t.fxA, 95, dt); i > 0; i--) {
        const a = R() * Math.PI * 2, r = 0.78 + R() * 0.2;
        this.luz.emitir({ x: c.x + Math.cos(a) * r, y: 0.12 + R() * 0.15, z: c.z + Math.sin(a) * r, vx: -Math.cos(a) * 0.3, vy: 1.6 + R() * 1.6, vz: -Math.sin(a) * 0.3, vida: 0.5 + R() * 0.45, tam: [0.85 + R() * 0.35, 0.18], cor: [claro(c2, 0.2), c1], alfa: 0.6, grav: -2.2, arrasto: 0.7 });
      }
      for (let i = this.quantas(t.fxB, 9, dt); i > 0; i--) {
        const a = R() * Math.PI * 2;
        this.brilho.emitir({ x: c.x + Math.cos(a) * 0.8, y: 0.3, z: c.z + Math.sin(a) * 0.8, vx: (R() - 0.5) * 0.6, vy: 1.8 + R() * 1.4, vz: (R() - 0.5) * 0.6, vida: 1 + R() * 0.5, tam: [0.16, 0.06], cor: [claro(c2, 0.6), c1], giro: 4 });
      }
    } else if (fx === "agua") {
      // três correntes de água em órbitas inclinadas, deixando rastro
      for (let s = 0; s < 3; s++) {
        const o = t.fxS[s] ?? (t.fxS[s] = { acc: 0 });
        const va = (s % 2 ? -1 : 1) * (2 + s * 0.35);
        const a = tempo * va + s * 2.1;
        const r = 1.02 + s * 0.08;
        for (let i = this.quantas(o, 55, dt); i > 0; i--)
          this.luz.emitir({ x: c.x + Math.cos(a) * r, y: 0.42 + Math.sin(a + s) * 0.3 + s * 0.12, z: c.z + Math.sin(a) * r, vy: 0.05, vida: 0.55, tam: [0.4, 0.06], cor: [claro(c2, 0.55), c1], alfa: 0.85 });
      }
      for (let i = this.quantas(t.fxB, 6, dt); i > 0; i--) {
        const a = R() * Math.PI * 2;
        this.brilho.emitir({ x: c.x + Math.cos(a) * 1.05, y: 0.7, z: c.z + Math.sin(a) * 1.05, vx: Math.cos(a) * 0.4, vy: 0.9, vz: Math.sin(a) * 0.4, vida: 0.8, tam: [0.12, 0.05], cor: ["#ffffff", c2], grav: 3, quica: true });
      }
    } else if (fx === "faiscas-ouro") {
      for (let i = this.quantas(t.fxA, 16, dt); i > 0; i--) {
        const a = R() * Math.PI * 2, r = R() * 1.05;
        this.brilho.emitir({ x: c.x + Math.cos(a) * r, y: 0.1 + R() * 0.5, z: c.z + Math.sin(a) * r, vx: (R() - 0.5) * 0.2, vy: 0.45 + R() * 0.5, vz: (R() - 0.5) * 0.2, vida: 1.4 + R() * 0.8, tam: [0.45, 0.16], cor: ["#fffbe8", c1], pisca: true, giro: 1.2 });
      }
      for (let i = this.quantas(t.fxB, 22, dt); i > 0; i--) {
        const a = R() * Math.PI * 2, r = 0.9 + R() * 0.2;
        this.luz.emitir({ x: c.x + Math.cos(a) * r, y: 0.08, z: c.z + Math.sin(a) * r, vy: 0.9 + R() * 0.8, vida: 1.1, tam: [0.22, 0.05], cor: [c2, c1], alfa: 0.7 });
      }
    } else if (fx === "vortice") {
      for (let i = this.quantas(t.fxA, 75, dt); i > 0; i--) {
        const s = R() < 0.5;
        this.luz.emitir({ x: c.x, y: 0.06, z: c.z, vida: 1.5, tam: [0.32, 0.08], cor: s ? [claro(c2, 0.35), c1] : [claro(c1, 0.35), c2], alfa: 0.95, orbita: { centro: c, r: 1.25 + R() * 0.1, a: R() * Math.PI * 2, va: 3.4, vr: -0.62, vy: 1.15 } });
      }
      for (let i = this.quantas(t.fxB, 5, dt); i > 0; i--)
        this.brilho.emitir({ x: c.x, y: 0.1, z: c.z, vida: 1.2, tam: [0.2, 0.08], cor: ["#ffffff", c2], orbita: { centro: c, r: 1.1, a: R() * Math.PI * 2, va: 4, vr: -0.7, vy: 1.4 } });
    } else {
      // eclipse: poeira de luz puxada para o anel
      for (let i = this.quantas(t.fxA, 30, dt); i > 0; i--)
        this.luz.emitir({ x: c.x, y: 0.1 + R() * 0.3, z: c.z, vida: 1.6, tam: [0.26, 0.06], cor: [claro(c2, 0.45), c1], alfa: 0.9, orbita: { centro: c, r: 1.6 + R() * 0.3, a: R() * Math.PI * 2, va: 1.3, vr: -0.25, vy: 0.3 } });
    }
  }

  /** Trilha: segue o jogador e solta o efeito enquanto ele se move (qualquer movimento, não só a corrida). */
  private trilhaTick(t: Token, dt: number, tempo: number) {
    const id = t.p.cosmetics?.trilha;
    if (!id || !getCosmetic(id)) return;
    const fx = fxOf(id);
    const [c1, c2] = colorsOf(id);
    let r = this.rastros.get(t.p.id);
    if (!r) this.rastros.set(t.p.id, (r = { ultimo: t.group.position.clone(), hist: [], fita: null, raio: 0, acc: 0, vel: 0 }));
    const p = t.group.position;
    const d = p.distanceTo(r.ultimo);
    const v = d / Math.max(dt, 1e-3);
    r.vel += (v - r.vel) * Math.min(1, dt * 12);
    r.ultimo.copy(p);
    const corre = r.vel > 1.2;
    const atras = p.clone().sub(t.facing.clone().multiplyScalar(0.62));
    const lado = new THREE.Vector3(-t.facing.z, 0, t.facing.x);
    const R = Math.random;
    // um ponto a cada 12 cm andados (independe dos quadros por segundo)
    if (!r.hist.length || r.hist[0].p.distanceTo(p) > 0.12) r.hist.unshift({ p: p.clone(), t: tempo });
    while (r.hist.length && tempo - r.hist[r.hist.length - 1].t > 0.75) r.hist.pop();

    if (fx === "cometa") {
      if (!r.fita) { r.fita = new Fita(48, c1, "#ffffff"); this.scene.add(r.fita.malha); }
      const pts = r.hist.map((h) => h.p.clone().setY(0.48));
      if (pts.length) pts[0] = atras.clone().setY(0.48);
      r.fita.desenhar(pts, (k) => 0.62 * Math.pow(1 - k, 0.9), (k) => Math.pow(1 - k, 1.2));
      if (corre) {
        this.luz.emitir({ x: atras.x, y: 0.48, z: atras.z, vida: 0.12, tam: [1.6, 1.2], cor: [c1, c1], alfa: 0.7 });
        for (let i = this.quantas(r, 30, dt); i > 0; i--) {
          const h = r.hist[Math.floor(R() * r.hist.length)];
          if (h) this.brilho.emitir({ x: h.p.x + (R() - 0.5) * 0.3, y: 0.4 + R() * 0.2, z: h.p.z + (R() - 0.5) * 0.3, vy: -0.25, vida: 0.6 + R() * 0.5, tam: [0.32, 0.08], cor: ["#ffffff", c1], pisca: true });
        }
      }
      return;
    }
    if (!corre) return;
    if (fx === "raio") {
      this.luz.emitir({ x: atras.x, y: 0.4, z: atras.z, vida: 0.1, tam: [1, 0.8], cor: [c2, c2], alfa: 0.5 });
      r.raio -= dt;
      if (r.raio <= 0 && r.hist.length > 3) {
        r.raio = 0.055 + R() * 0.04;
        // um raio novo, quebrado, pelo caminho recente; apaga em 0,18 s piscando
        const pts: THREE.Vector3[] = [atras.clone().setY(0.42)];
        const passo = Math.max(1, Math.floor(r.hist.length / 9));
        for (let i = passo; i < r.hist.length; i += passo) {
          const h = r.hist[i].p;
          const j = (R() - 0.5) * 0.55;
          pts.push(new THREE.Vector3(h.x + lado.x * j, 0.3 + R() * 0.35, h.z + lado.z * j));
        }
        const cor = R() < 0.5 ? c1 : c2;
        for (const [largura, nucleo] of [[0.34, cor], [0.1, "#ffffff"]] as const) {
          const f = new Fita(pts.length, cor, nucleo);
          f.desenhar(pts, () => largura, (k) => 1 - k * 0.5);
          this.addFx(f.malha, 180, (k) => (f.material.uniforms.uOp.value = (1 - k) * (0.6 + R() * 0.4)));
        }
        const fim = pts[pts.length - 1];
        for (let i = 0; i < 4; i++) this.brilho.emitir({ x: fim.x, y: fim.y, z: fim.z, vx: (R() - 0.5) * 3, vy: R() * 2, vz: (R() - 0.5) * 3, vida: 0.25, tam: [0.2, 0.05], cor: ["#ffffff", cor], grav: 6 });
      }
      return;
    }
    // faíscas: brasas que voam para trás e quicam, e a poeira do gramado
    for (let i = this.quantas(r, 120, dt); i > 0; i--) {
      const s = (R() - 0.5) * 2;
      this.luz.emitir({ x: atras.x + lado.x * s * 0.3, y: 0.12, z: atras.z + lado.z * s * 0.3, vx: -t.facing.x * (1 + R() * 2) + lado.x * s * 0.8, vy: 1 + R() * 2.4, vz: -t.facing.z * (1 + R() * 2) + lado.z * s * 0.8, vida: 0.55 + R() * 0.5, tam: [0.34, 0.08], cor: [claro(c1, 0.5), c2], grav: 7, quica: true });
    }
    for (let i = this.quantas(t.fxB, 40, dt); i > 0; i--) this.poeira.emitir({ x: atras.x + (R() - 0.5) * 0.4, y: 0.15, z: atras.z + (R() - 0.5) * 0.4, vx: -t.facing.x * 0.8, vy: 0.4, vz: -t.facing.z * 0.8, vida: 0.9, tam: [0.6, 1.7], cor: [c2, c1], alfa: 0.65, arrasto: 1.5, giro: 1 });
  }

  /** Entrada "pilar": o gramado racha de luz, uma coluna de fogo sobe com brasas e se desfaz. */
  private firePillar(t: { group: THREE.Group }, c1: string, c2: string) {
    const tx = texturas();
    const g = new THREE.Group();
    const col = feixe(1.05, 0.75, 7.5, c1, claro(c2, 0.4));
    const nucleo = feixe(0.5, 0.35, 7.5, c2, claro(c2, 0.4));
    const sombra = decalque(tx.halo, 5.5, "#000000", 0.75, 0.05, false);
    const chao = decalque(tx.halo, 3.6, c1, 0.6, 0.055);
    const ondas = [decalque(tx.anel, 2.4, c2, 1, 0.06), decalque(tx.anel, 2.4, c1, 1, 0.062)];
    g.add(sombra, col, nucleo, chao, ...ondas);
    g.position.copy(t.group.position);
    let antes = 0;
    const R = Math.random;
    g.userData.acc = 0;
    this.addFx(g, 2700, (k) => {
      const dt = (k - antes) * 2.7;
      antes = k;
      const c = t.group.position;
      g.position.copy(c);
      const sobe = 1 - Math.pow(1 - Math.min(1, k / 0.16), 3);
      const apaga = k < 0.55 ? 1 : Math.max(0, 1 - (k - 0.55) / 0.35);
      for (const m of [col, nucleo]) {
        m.scale.set(1 + (1 - sobe) * 0.6, sobe, 1 + (1 - sobe) * 0.6);
        const u = (m.material as THREE.ShaderMaterial).uniforms;
        u.uT.value = k * 6;
        u.uOp.value = apaga * (m === col ? 0.7 : 0.55);
      }
      (chao.material as THREE.MeshBasicMaterial).opacity = apaga * 0.6;
      (sombra.material as THREE.MeshBasicMaterial).opacity = apaga * 0.75;
      ondas.forEach((o, i) => {
        const q = Math.max(0, Math.min(1, (k - i * 0.08) / 0.4));
        o.scale.setScalar(0.6 + q * 2.8);
        (o.material as THREE.MeshBasicMaterial).opacity = q > 0 ? 1 - q : 0;
      });
      if (k < 0.5)
        for (let i = this.quantas(g.userData as { acc: number }, 220, dt); i > 0; i--) {
          const a = R() * Math.PI * 2, r = R() * 0.75;
          this.luz.emitir({ x: c.x + Math.cos(a) * r, y: 0.1, z: c.z + Math.sin(a) * r, vx: Math.cos(a) * 0.4, vy: 5 + R() * 5, vz: Math.sin(a) * 0.4, vida: 0.55 + R() * 0.4, tam: [0.8 + R() * 0.35, 0.2], cor: [c2, c1], alfa: 0.42, arrasto: 1.2 });
        }
      if (k < 0.8 && R() < dt * 60) {
        const a = R() * Math.PI * 2;
        this.brilho.emitir({ x: c.x + Math.cos(a) * 0.6, y: 0.5 + R() * 2, z: c.z + Math.sin(a) * 0.6, vx: Math.cos(a) * 1.5, vy: 2 + R() * 2, vz: Math.sin(a) * 1.5, vida: 1.2, tam: [0.2, 0.06], cor: [claro(c2, 0.6), c1], grav: 2.5, giro: 5 });
      }
    });
  }

  /** Entrada "holofote": o feixe entra varrendo de lado, trava no jogador, o chão acende e estoura em estrelas. */
  private spotlight(t: { group: THREE.Group }, c1: string, c2: string) {
    const tx = texturas();
    const g = new THREE.Group();
    const H = 9;
    const pivo = new THREE.Group();
    pivo.position.y = H;
    const cone = feixe(1.5, 0.1, H, claro(c1, 0.2), c2);
    cone.position.y = -H;
    (cone.material as THREE.ShaderMaterial).uniforms.uFaixas.value = 0.4;
    pivo.add(cone);
    const sombra = decalque(tx.halo, 7, "#000000", 0, 0.05, false);
    const poca = decalque(tx.halo, 3.6, claro(c1, 0.3), 0, 0.055);
    const onda = decalque(tx.anel, 2.4, c2, 0, 0.06);
    g.add(sombra, pivo, poca, onda);
    let antes = 0, estourou = false;
    const R = Math.random;
    this.addFx(g, 2900, (k) => {
      const dt = (k - antes) * 2.9;
      antes = k;
      const c = t.group.position;
      g.position.copy(c);
      const varre = Math.min(1, k / 0.26);
      const e = 1 - Math.pow(1 - varre, 3);
      pivo.rotation.z = (1 - e) * 0.75;
      pivo.rotation.x = (1 - e) * -0.2;
      const apaga = k < 0.72 ? 1 : Math.max(0, 1 - (k - 0.72) / 0.28);
      const u = (cone.material as THREE.ShaderMaterial).uniforms;
      u.uOp.value = Math.min(1, k * 8) * apaga * 1.6;
      (sombra.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * 6) * apaga * 0.6;
      u.uT.value = k * 3;
      (poca.material as THREE.MeshBasicMaterial).opacity = e * apaga * 0.75;
      const q = Math.max(0, (k - 0.26) / 0.35);
      onda.scale.setScalar(0.5 + Math.min(1, q) * 3);
      (onda.material as THREE.MeshBasicMaterial).opacity = q > 0 && q < 1 ? 1 - q : 0;
      if (!estourou && k > 0.26) {
        estourou = true;
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          this.brilho.emitir({ x: c.x, y: 0.4, z: c.z, vx: Math.cos(a) * (2 + R() * 2), vy: 1.5 + R() * 2.5, vz: Math.sin(a) * (2 + R() * 2), vida: 0.9, tam: [0.28, 0.06], cor: ["#ffffff", c2], grav: 4, arrasto: 1.5, giro: 3 });
        }
        this.luz.emitir({ x: c.x, y: 0.5, z: c.z, vida: 0.35, tam: [4, 5], cor: [claro(c1, 0.5), c1], alfa: 0.8 });
      }
      // poeira de luz dentro do feixe
      if (k > 0.2 && k < 0.8 && R() < dt * 40) {
        const a = R() * Math.PI * 2, r = R() * 1.1, y = R() * 3.5;
        this.luz.emitir({ x: c.x + Math.cos(a) * r * (1 - y / H), y, z: c.z + Math.sin(a) * r * (1 - y / H), vx: (R() - 0.5) * 0.2, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.2, vida: 1.2, tam: [0.1, 0.1], cor: ["#ffffff", c1], alfa: 0.9 });
      }
    });
  }

  /** Comemoração "confete": um canhão de papéis nas cores do item, que sobem, viram e caem flutuando. */
  private confettiCelebration(t: { group: THREE.Group }, c1: string, c2: string) {
    const N = 150;
    const cols = [c1, c2, "#ffffff", "#ff4d5e", "#4ade80", "#f5c542"].map((c) => new THREE.Color(c));
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false }), N);
    m.frustumCulled = false;
    m.renderOrder = 8;
    const R = Math.random;
    const ps = Array.from({ length: N }, (_, i) => {
      m.setColorAt(i, cols[i % cols.length]);
      const a = R() * Math.PI * 2, v = 1.2 + R() * 2.6;
      return { p: new THREE.Vector3(0, 0.6, 0), v: new THREE.Vector3(Math.cos(a) * v, 6.5 + R() * 4, Math.sin(a) * v), r: new THREE.Euler(R() * 6, R() * 6, R() * 6), w: new THREE.Vector3((R() - 0.5) * 16, (R() - 0.5) * 16, (R() - 0.5) * 6), f: R() * 6 };
    });
    const c0 = t.group.position.clone();
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    let antes = 0;
    this.luz.emitir({ x: c0.x, y: 0.6, z: c0.z, vida: 0.4, tam: [3.5, 5], cor: ["#ffffff", c1], alfa: 0.9 });
    for (let i = 0; i < 30; i++) {
      const a = R() * Math.PI * 2;
      this.brilho.emitir({ x: c0.x, y: 0.7, z: c0.z, vx: Math.cos(a) * 3, vy: 3 + R() * 3, vz: Math.sin(a) * 3, vida: 0.9, tam: [0.3, 0.06], cor: ["#ffffff", c2], grav: 6, arrasto: 1.2 });
    }
    this.addFx(m, 3000, (k) => {
      const dt = Math.min(0.05, (k - antes) * 3);
      antes = k;
      const fade = k > 0.82 ? (1 - k) / 0.18 : 1;
      (m.material as THREE.MeshBasicMaterial).opacity = fade;
      ps.forEach((x, i) => {
        x.v.y -= 9 * dt;
        // caindo, o papel plana: velocidade limitada e balanço de lado
        if (x.v.y < -1.1) x.v.y = -1.1;
        x.v.x *= 1 - dt * 1.2;
        x.v.z *= 1 - dt * 1.2;
        x.p.addScaledVector(x.v, dt);
        if (x.v.y < 0) { x.p.x += Math.sin(k * 14 + x.f) * dt * 0.8; x.p.z += Math.cos(k * 12 + x.f) * dt * 0.8; }
        if (x.p.y < 0.03) { x.p.y = 0.03; x.v.set(0, 0, 0); x.w.multiplyScalar(0.9); }
        x.r.x += x.w.x * dt; x.r.y += x.w.y * dt; x.r.z += x.w.z * dt;
        q.setFromEuler(x.r);
        mx.compose(new THREE.Vector3(c0.x + x.p.x, x.p.y, c0.z + x.p.z), q, s);
        m.setMatrixAt(i, mx);
      });
      m.instanceMatrix.needsUpdate = true;
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  /** Animação de entrada no início da partida (para quem tem uma equipada). */
  playEntrances(you: string | null = null, actor: string | null = null) {
    const tem = (id: string | null) => !!id && !!getCosmetic(this.tokens.get(id)?.p.cosmetics?.entrada);
    // a câmera abre em quem entra: primeiro o próprio jogador, depois quem começa jogando, depois os outros
    const quem = [you, actor, ...this.tokens.keys()].find(tem);
    if (quem) this.apresentar(quem, ENTRADA_MS);
    for (const t of this.tokens.values()) {
      const id = t.p.cosmetics?.entrada;
      if (!id || !getCosmetic(id)) continue;
      const [c1, c2] = colorsOf(id);
      if (fxOf(id) === "pilar") this.firePillar(t, c1, c2);
      else this.spotlight(t, c1, c2);
    }
  }

  /** Comemoração depois de um gol do jogador (se ele tiver uma equipada). */
  celebrate(playerId: string) {
    const t = this.tokens.get(playerId);
    const cid = t?.p.cosmetics?.comemoracao;
    if (!t || !cid || !getCosmetic(cid)) return;
    // sem isto a câmera fica na bola, dentro do gol, e o chute de longe esconde a comemoração
    this.apresentar(playerId, 2700);
    const [k1, k2] = colorsOf(cid);
    if (fxOf(cid) === "confete") { this.confettiCelebration(t, k1, k2); return; }
    // coroa: cai do alto, quica, assenta brilhando com raios atrás e estrelas em volta, e some
    const tx = texturas();
    const g = new THREE.Group();
    const cr = coroa(k1, k2);
    cr.scale.setScalar(1.3);
    const raios = placa(tx.raios, 3.6, k1, 0.8);
    raios.position.y = 0.25;
    const halo = placa(tx.luz, 2.6, k1, 0.7);
    halo.position.y = 0.25;
    // fundo escuro atrás dos raios: sem ele o dourado some no gramado
    const fundo = placa(tx.halo, 3.2, "#000000", 0.55, false);
    fundo.renderOrder = 5;
    g.add(fundo, raios, halo, cr);
    const onda = decalque(tx.anel, 2.4, k1, 0, 0.06);
    g.add(onda);
    let pousou = false, antes = 0;
    const R = Math.random;
    const ALTO = 2.15;
    this.addFx(g, 3200, (k) => {
      const dt = (k - antes) * 3.2;
      antes = k;
      const c = t.group.position;
      g.position.set(c.x, 0, c.z);
      // queda com mola (amortecida): passa um pouco do ponto, volta e assenta
      const q = Math.min(1, k / 0.32);
      const mola = 1 - Math.cos(q * Math.PI * 2.4) * Math.exp(-q * 5.5);
      const y = ALTO + (1 - mola) * 2.6;
      const some = k > 0.86 ? (1 - k) / 0.14 : 1;
      cr.position.y = y + (q >= 1 ? Math.sin(k * 14) * 0.04 : 0);
      cr.rotation.y = k * Math.PI * 1.6;
      cr.scale.setScalar(1.3 * Math.max(0.001, some));
      raios.position.y = halo.position.y = fundo.position.y = y + 0.25;
      (fundo.material as THREE.SpriteMaterial).opacity = 0.55 * some * Math.min(1, q * 1.5);
      (raios.material as THREE.SpriteMaterial).rotation = k * 2;
      (raios.material as THREE.SpriteMaterial).opacity = 0.75 * some * Math.min(1, q * 1.5);
      (halo.material as THREE.SpriteMaterial).opacity = 0.6 * some;
      onda.position.y = 0.06;
      if (!pousou && q > 0.42) {
        pousou = true;
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          this.brilho.emitir({ x: c.x + Math.cos(a) * 0.5, y: ALTO + 0.2, z: c.z + Math.sin(a) * 0.5, vx: Math.cos(a) * 2.2, vy: R() * 1.5, vz: Math.sin(a) * 2.2, vida: 0.8, tam: [0.3, 0.05], cor: ["#ffffff", k1], arrasto: 2, giro: 4 });
        }
      }
      const oq = pousou ? Math.min(1, (k - 0.15) / 0.4) : 0;
      onda.scale.setScalar(0.5 + oq * 2.6);
      (onda.material as THREE.MeshBasicMaterial).opacity = pousou ? (1 - oq) * 0.9 : 0;
      if (q >= 1 && k < 0.86 && R() < dt * 22)
        this.brilho.emitir({ x: c.x, y: ALTO + 0.3, z: c.z, vida: 1, tam: [0.22, 0.08], cor: ["#fffbe8", k2], pisca: true, orbita: { centro: g.position.clone().setY(0), r: 0.75 + R() * 0.2, a: R() * Math.PI * 2, va: 2.2, vr: 0, vy: -0.25 } });
    });
  }

  burst(team: Team) {
    this.arena?.vibra();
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

  /** Etiqueta que sobe e some sobre o jogador (ex.: "Batido!" quando fica para trás num drible). */
  popTag(id: string, text: string, color: string) {
    const t = this.tokens.get(id);
    if (!t) return;
    const tag = textSprite(text, { bg: color, color: "#111", size: 38 });
    tag.renderOrder = 12;
    const base = tag.scale.clone();
    this.addFx(tag, 1300, (k) => {
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : k < 0.2 ? 1.15 - ((k - 0.12) / 0.08) * 0.15 : 1;
      tag.scale.set(base.x * pop, base.y * pop, 1);
      tag.position.copy(t.group.position).setY(2.6 + k * 0.9);
      (tag.material as THREE.SpriteMaterial).opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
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

  /** Casa onde o drible termina se der certo, com o nome do drible em cima. */
  landing(c: Cell, text: string) {
    this.tile(c, "#f5c542", 0.6);
    const label = textSprite(text, { bg: "#f5c542", color: "#111", size: 36 });
    label.position.copy(cellToWorld(c, 1));
    this.markers.add(label);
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
    const tempo = now / 1000;
    for (const t of this.tokens.values()) {
      t.spin.rotation.y = spinY;
      t.tick(now, this.camera.position);
      this.auraEmit(t, dt, tempo);
      this.trilhaTick(t, dt, tempo);
    }
    this.luz.atualizar(dt);
    this.brilho.atualizar(dt);
    this.poeira.atualizar(dt);
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      const k = Math.min(1, (performance.now() - f.born) / f.life);
      f.step(k, f.obj);
      if (k >= 1) { this.scene.remove(f.obj); disposeTree(f.obj); this.fx.splice(i, 1); }
    }

    this.arena?.tick(now);
    if (this.followBall) this.focusTarget.copy(this.ball.position).setY(0);
    if (this.vitrine && now > this.vitrine.ate) this.vitrine = null;
    const alvo = (this.vitrine && this.tokens.get(this.vitrine.id)?.group.position) || this.focusTarget;
    this.focus.lerp(alvo, 1 - Math.exp(-dt * 4));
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
